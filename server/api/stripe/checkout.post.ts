import { useServerStripe } from '#stripe/server'
import { parseTicketMetadata } from '../../utils/ticketMetadata'
import { parseEventSnapshot } from '../../../shared/eventEdition'

export default defineEventHandler(async (event) => {
    const user = await requireAccount(event)
    const stripe = await useServerStripe(event)
    const body = await readBody(event)

    const siteUrl = process.env.PUBLIC_SITE_URL

    if (!siteUrl) throw createError({ statusCode: 503, message: 'Site URL is not configured' })
    if (typeof body?.priceId !== 'string' || typeof body?.email !== 'string' || !body.email.includes('@')) {
        throw createError({ statusCode: 400, message: 'Valid ticket price and customer email are required' })
    }
    const [rows]: any = await db.query(`SELECT t.id, t.name, t.stripe_product_id, t.stock_quantity, t.ticket_type,
        e.id AS event_edition_id, e.name AS event_name, e.event_code, e.event_year,
        DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS event_starts_on, DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS event_ends_on
        FROM tickets t JOIN event_editions e ON e.id = t.event_edition_id
        JOIN event_sales_settings s ON s.id = 1 AND s.event_edition_id = e.id
        WHERE t.stripe_price_id = ? AND t.is_active = 'active' AND t.deleted_at IS NULL
            AND t.stripe_missing_at IS NULL AND e.status = 'published'`, [body.priceId])
    if (rows.length !== 1 || rows[0].stock_quantity < 1) {
        throw createError({ statusCode: 409, message: 'Ticket is unavailable' })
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

    try {
        const session = await stripe.checkout.sessions.create({
            customer_email: user.email,
            metadata: {
                ...metadata,
                ...snapshot,
                customer_user_id: String(user.id),
                event_year: String(metadata.event_year),
                ticket_id: String(ticket.id),
                stripe_price_id: price.id,
                ticket_name: product.name.slice(0, 255),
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
        })

        return { url: session.url }
    } catch (error: any) {
        throw createError({ 
            statusCode: 500, 
            message: `Stripe Error: ${error.message}` 
        })
    }
})