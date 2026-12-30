import { createHash } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'
import { useServerStripe } from '#stripe/server'
import { parseTicketMetadata } from '../../utils/ticketMetadata'
import { parseEventSnapshot } from '../../../shared/eventEdition'
import { validateTicketInclusions } from '../../../shared/ticketInclusions'
import { normalizeAccountEmail } from '../../../shared/accountPolicy'
import { attachCheckoutSession, releaseStaleUnattachedCheckouts, releaseUnattachedCheckout, reserveCheckoutTicket } from '../../utils/checkoutReservations'

export default defineEventHandler(async (event) => {
    const hasAuthHeader = Boolean(getHeader(event, 'authorization'))
    const user = hasAuthHeader ? await requireAccount(event) : null
    if (!user) await limitAccountAction(event, 'guest-checkout')
    const body = await readBody(event)
    if (body?.acceptedBookingTerms !== true) {
        throw createError({ statusCode: 400, message: 'Accept the ticket booking terms before proceeding to checkout.' })
    }
    const stripe = await useServerStripe(event)

    const siteUrl = process.env.PUBLIC_SITE_URL

    if (!siteUrl) throw createError({ statusCode: 503, message: 'Site URL is not configured' })
    if (typeof body?.priceId !== 'string') {
        throw createError({ statusCode: 400, message: 'Valid ticket price is required' })
    }
    let customerEmail: string
    if (user) {
        customerEmail = user.email
    } else {
        try {
            customerEmail = normalizeAccountEmail(body?.email)
        } catch {
            throw createError({ statusCode: 400, message: 'Please enter a valid email address' })
        }
        let confirmEmail: string
        try {
            confirmEmail = normalizeAccountEmail(body?.confirmEmail)
        } catch {
            throw createError({ statusCode: 400, message: 'Please confirm your email address' })
        }
        if (customerEmail !== confirmEmail) {
            throw createError({ statusCode: 400, message: 'Email addresses do not match' })
        }
    }
    await releaseStaleUnattachedCheckouts(db)
    const [rows]: any = await db.query(`SELECT t.id, t.name, t.stripe_product_id, t.stock_quantity, t.ticket_type,
        e.id AS event_edition_id, e.name AS event_name, e.event_code, e.event_year,
        DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS event_starts_on, DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS event_ends_on
        FROM tickets t JOIN event_editions e ON e.id = t.event_edition_id
        JOIN event_sales_settings s ON s.id = 1 AND s.event_edition_id = e.id
        WHERE t.stripe_price_id = ? AND t.is_active = 'active' AND t.deleted_at IS NULL
            AND t.stripe_missing_at IS NULL AND e.status = 'published'`, [body.priceId])
    if (rows.length !== 1 || rows[0].stock_quantity < 1) {
        throw createError({ statusCode: 409, message: 'Ticket is unavailable or temporarily reserved' })
    }
    const ticket = rows[0]
    if (body.eventEditionId !== ticket.event_edition_id) {
        throw createError({ statusCode: 409, message: 'The event on sale has changed. Please refresh before purchasing.' })
    }
    const price = await stripe.prices.retrieve(body.priceId, { expand: ['product'] })
    const product = price.product
    if (!price.active || price.type !== 'one_time' || price.currency !== 'thb' || !price.unit_amount ||
        typeof product === 'string' || product.deleted || !product.active || product.id !== ticket.stripe_product_id) {
        throw createError({ statusCode: 409, message: 'Ticket price or product is unavailable' })
    }
    const snapshot = {
        event_edition_id: String(ticket.event_edition_id), event_name: ticket.event_name,
        event_code: ticket.event_code, event_year: String(ticket.event_year),
        event_starts_on: ticket.event_starts_on, event_ends_on: ticket.event_ends_on,
    }
    parseEventSnapshot(snapshot)
    const metadata = parseTicketMetadata({ ...snapshot, ticket_type: ticket.ticket_type })

    const [inclusionRows] = await db.query<RowDataPacket[]>(`SELECT title, description FROM ticket_inclusions
        WHERE ticket_id = ? ORDER BY sort_order`, [ticket.id])
    const inclusions = JSON.stringify(validateTicketInclusions(inclusionRows))
    const inclusionsSnapshotKey = createHash('sha256').update(`${ticket.id}:${inclusions}`).digest('hex')
    // Persist before Stripe can reference it. Identical package versions share a row.
    await db.query(`INSERT INTO checkout_ticket_inclusion_snapshots (snapshot_key, ticket_id, inclusions)
        VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE snapshot_key = snapshot_key`, [inclusionsSnapshotKey, ticket.id, inclusions])
    const reservation = await reserveCheckoutTicket(db, { id: ticket.id, editionId: ticket.event_edition_id, priceId: price.id })
    try {
        const session = await stripe.checkout.sessions.create({
            customer_email: customerEmail,
            expires_at: reservation.expiresAt,
            after_expiration: { recovery: { enabled: false } },
            consent_collection: { terms_of_service: 'required' },
            custom_text: {
                terms_of_service_acceptance: {
                    message: 'All ticket sales are final and non-refundable for customer-initiated cancellations. A full refund will only be issued if the event is cancelled by the organizer. Tickets are valid for one-time entry only, and attendees must present their E-Ticket together with an original ID or passport at check-in.',
                },
                submit: {
                    message: `Your E-Ticket will be sent to: ${customerEmail}`,
                },
            },
            metadata: {
                ...metadata,
                ...snapshot,
                ...(user ? { customer_user_id: String(user.id) } : {}),
                event_year: String(metadata.event_year),
                ticket_id: String(ticket.id),
                stripe_price_id: price.id,
                ticket_name: product.name.slice(0, 255),
                inclusions_snapshot_key: inclusionsSnapshotKey,
                checkout_reservation_id: reservation.id,
            },
            name_collection: {
                individual: {
                    enabled: true,
                    optional: false,
                },
            },
            phone_number_collection: {
                enabled: true,
            },
            line_items: [
                {
                    price: body.priceId,
                    quantity: 1,
                },
            ],
            mode: 'payment',
            success_url: `${siteUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${siteUrl}/#ticket`,
        }, { idempotencyKey: `ticket-checkout-${reservation.id}` })

        if (!session.url) throw new Error('Stripe Checkout session has no URL')
        await attachCheckoutSession(db, reservation.id, session.id)
        return { url: session.url }
    } catch (error) {
        // No URL was returned. An unattached session cannot be used by the customer.
        try {
            await releaseUnattachedCheckout(db, reservation.id)
        } catch (releaseError) {
            console.error('Could not return unattached checkout reservation', reservation.id, releaseError)
        }
        throw createError({ statusCode: 503, message: 'Could not start checkout. Please try again.', cause: error })
    }
})