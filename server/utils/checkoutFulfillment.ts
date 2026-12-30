import { createHash, randomBytes } from 'node:crypto'
import { createError } from 'h3'
import type Stripe from 'stripe'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { getCheckoutCustomerName } from './stripeCustomer.ts'
import { parseTicketMetadata } from './ticketMetadata.ts'
import { parseEventSnapshot } from '../../shared/eventEdition.ts'
import { readTicketInclusionsSnapshot } from '../../shared/ticketInclusions.ts'
import { normalizeAccountEmail } from '../../shared/accountPolicy.ts'
import { consumeCheckoutReservation } from './checkoutReservations.ts'

type Confirmation = {
    email: string
    orderId: number
    customerName: string
    items: { event_year: number | null }[]
    ticketAccessUrl?: string
    setupPasswordUrl?: string
}

type Dependencies = {
    stripe: Stripe
    db: Pool
    sendConfirmationEmail: (data: Confirmation) => Promise<unknown>
}

export const fulfillCheckoutSession = async ({ stripe, db, sendConfirmationEmail }: Dependencies, sessionId: string) => {
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    if (session.mode !== 'payment' || session.payment_status !== 'paid') {
        throw createError({ statusCode: 402, message: 'Payment is not completed' })
    }
    // This application sells THB tickets; do not silently divide zero/three-decimal currencies by 100.
    if (session.currency !== 'thb' || !Number.isSafeInteger(session.amount_total) || session.amount_total! <= 0) {
        throw createError({ statusCode: 409, message: 'Unsupported payment currency or amount; manual review required' })
    }
    const customerName = getCheckoutCustomerName(session)
    const email = session.customer_details?.email
    if (!email) throw createError({ statusCode: 409, message: 'Paid session has no customer email; manual review required' })

    // Fetch every line page; webhook payloads do not contain a complete cart.
    const items: Stripe.LineItem[] = []
    for await (const item of stripe.checkout.sessions.listLineItems(sessionId, { limit: 100 })) items.push(item)
    // Current checkout deliberately sells exactly one unit, not a general shopping cart.
    if (items.length !== 1 || items[0]!.quantity !== 1 || !items[0]!.price?.id) {
        throw createError({ statusCode: 409, message: 'Unexpected ticket quantity or price; manual review required' })
    }
    const item = items[0]!
    const connection = await db.getConnection()
    let orderId: number
    try {
        await connection.beginTransaction()
        // Concurrent INSERTs on the same PK wait for the first transaction to finish.
        await connection.query('INSERT INTO checkout_fulfillments (session_id) VALUES (?) ON DUPLICATE KEY UPDATE session_id = VALUES(session_id)', [session.id])
        const [claims]: any = await connection.query('SELECT order_id FROM checkout_fulfillments WHERE session_id = ? FOR UPDATE', [session.id])
        if (claims[0].order_id) {
            orderId = Number(claims[0].order_id)
        } else {
            const [existing]: any = await connection.query('SELECT id FROM orders WHERE stripe_session_id = ?', [session.id])
            if (existing.length) {
                // Old writes may be partially fulfilled; never blindly recreate/decrement them.
                throw createError({ statusCode: 409, message: 'Legacy order requires reconciliation before fulfillment' })
            }
            // Trust the ticket ID and price recorded at session creation, not the current
            // catalog price or sale state: both can change while a customer is paying.
            const ticketId = Number(session.metadata?.ticket_id)
            if (!Number.isSafeInteger(ticketId) || ticketId < 1 ||
                session.metadata?.ticket_id !== String(ticketId) || session.metadata?.stripe_price_id !== item.price!.id) {
                throw createError({ statusCode: 409, message: 'Session lacks a trusted ticket snapshot; manual review required' })
            }
            const reservationId = session.metadata?.checkout_reservation_id
            // Match the release path's lock order: reservation before ticket.
            if (reservationId !== undefined) await consumeCheckoutReservation(connection, reservationId, ticketId, session.id)
            const [tickets]: any = await connection.query('SELECT id, name, stripe_product_id, stock_quantity FROM tickets WHERE id = ? FOR UPDATE', [ticketId])
            const ticket = tickets[0]
            const productId = typeof item.price!.product === 'string' ? item.price!.product : item.price!.product?.id
            if (tickets.length !== 1 || !productId || ticket.stripe_product_id !== productId) {
                throw createError({ statusCode: 409, message: 'Paid session has no matching ticket package; manual review required' })
            }
            const metadata = parseTicketMetadata(session.metadata)
            let edition
            try { edition = parseEventSnapshot(session.metadata || {}) } catch {
                throw createError({ statusCode: 409, message: 'Missing valid event dates snapshot; manual review required' })
            }
            const eventYear = metadata.event_year
            let inclusionsSnapshot: string | null = null
            const snapshotKey = session.metadata?.inclusions_snapshot_key
            if (snapshotKey !== undefined) {
                try {
                    if (!/^[a-f0-9]{64}$/.test(snapshotKey)) throw new Error('Invalid snapshot key')
                    const [snapshots] = await connection.query<RowDataPacket[]>(`SELECT inclusions
                        FROM checkout_ticket_inclusion_snapshots WHERE snapshot_key = ? AND ticket_id = ?`, [snapshotKey, ticketId])
                    inclusionsSnapshot = JSON.stringify(readTicketInclusionsSnapshot(snapshots[0]?.inclusions))
                } catch {
                    throw createError({ statusCode: 409, message: 'Package inclusions snapshot unavailable; manual review required' })
                }
            }
            if (reservationId === undefined) {
                // Pre-deployment sessions did not reserve a unit.
                const [stock]: any = await connection.query('UPDATE tickets SET stock_quantity = stock_quantity - 1 WHERE id = ? AND stock_quantity >= 1', [ticket.id])
                if (stock.affectedRows !== 1) throw createError({ statusCode: 409, message: 'Paid ticket has insufficient stock; manual review/refund required' })
            }
            const accountId = session.metadata?.customer_user_id
            let customerUserId: number | null = null
            if (accountId) {
                if (!/^[1-9]\d*$/.test(accountId) || !Number.isSafeInteger(Number(accountId))) {
                    throw createError({ statusCode: 409, message: 'Invalid account snapshot; manual review required' })
                }
                const [accounts]: any = await connection.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [Number(accountId)])
                if (!accounts.length) throw createError({ statusCode: 409, message: 'Purchased account is missing; manual review required' })
                customerUserId = Number(accountId)
            } else {
                const normalizedEmail = normalizeAccountEmail(email)
                const [accounts]: any = await connection.query('SELECT id, status FROM users WHERE email = ? FOR UPDATE', [normalizedEmail])
                if (accounts.length > 0) {
                    customerUserId = Number(accounts[0].id)
                } else {
                    const [created]: any = await connection.query('INSERT INTO users (email, role, status) VALUES (?, "traveler", "pending")', [normalizedEmail])
                    customerUserId = Number(created.insertId)
                }
            }
            const [order]: any = await connection.query(`INSERT INTO orders
                (stripe_session_id, customer_name, customer_email, customer_phone, total_amount, status, payment_status, currency, created_at)
                VALUES (?, ?, ?, ?, ?, 'paid', 'paid', 'THB', NOW())`, [
                session.id, customerName, email, session.customer_details?.phone || null, session.amount_total! / 100,
            ])
            orderId = order.insertId
            if (customerUserId) await connection.query('UPDATE orders SET customer_user_id = ? WHERE id = ?', [customerUserId, orderId])
            const code = `YP${eventYear}-${orderId}-${randomBytes(16).toString('hex').toUpperCase()}`
            await connection.query(`INSERT INTO order_tickets
                (order_id, ticket_id, ticket_code, is_used, event_code, event_year, ticket_type, ticket_name_snapshot,
                 event_edition_id, event_name_snapshot, event_starts_on, event_ends_on, inclusions_snapshot)
                VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                orderId, ticket.id, code, metadata.event_code, eventYear, metadata.ticket_type,
                session.metadata!.ticket_name || ticket.name,
                edition.id, edition.name, edition.starts_on, edition.ends_on, inclusionsSnapshot,
            ])
            await connection.query('UPDATE checkout_fulfillments SET order_id = ? WHERE session_id = ?', [orderId, session.id])
        }
        await connection.commit()
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }

    // Retry failed emails without issuing tickets again. An atomic claim prevents
    // simultaneous webhook/landing requests from sending the same email concurrently.
    const [mailClaim]: any = await db.query(`UPDATE checkout_fulfillments SET email_status = 'sending', email_updated_at = NOW()
        WHERE session_id = ? AND email_status IN ('pending', 'failed')`, [session.id])
    if (mailClaim.affectedRows === 1) {
        try {
            const [orders] = await db.query<(RowDataPacket & { customer_name: string })[]>(
                'SELECT customer_name FROM orders WHERE id = ?', [orderId],
            )
            const savedOrder = orders[0]
            if (!savedOrder) throw new Error('Fulfilled order not found')
            const [snapshots]: any = await db.query(`SELECT id, event_year, event_name_snapshot,
                DATE_FORMAT(event_starts_on, '%Y-%m-%d') AS event_starts_on,
                DATE_FORMAT(event_ends_on, '%Y-%m-%d') AS event_ends_on FROM order_tickets WHERE order_id = ?`, [orderId])
            const siteUrl = process.env.PUBLIC_SITE_URL?.replace(/\/$/, '')
            let ticketAccessUrl: string | undefined
            let setupPasswordUrl: string | undefined
            if (siteUrl && snapshots[0]?.id) {
                const rawAccessToken = randomBytes(32).toString('hex')
                const accessTokenHash = createHash('sha256').update(rawAccessToken).digest('hex')
                await db.query(`INSERT INTO ticket_access_tokens (order_id, issued_ticket_id, token_hash)
                    VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE token_hash = VALUES(token_hash)`,
                [orderId, snapshots[0].id, accessTokenHash])
                ticketAccessUrl = `${siteUrl}/tickets/access?token=${rawAccessToken}`
            }
            if (siteUrl) {
                const normalizedEmail = normalizeAccountEmail(email)
                const [userRows]: any = await db.query('SELECT id, status FROM users WHERE email = ? LIMIT 1', [normalizedEmail])
                if (userRows[0]?.status === 'pending') {
                    const setupToken = randomBytes(32).toString('hex')
                    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
                    await db.query('DELETE FROM verification_tokens WHERE email = ?', [normalizedEmail])
                    await db.query('INSERT INTO verification_tokens (email, token, expires_at) VALUES (?, ?, ?)',
                        [normalizedEmail, setupToken, expiresAt])
                    setupPasswordUrl = `${siteUrl}/setup-password?token=${setupToken}`
                }
            }
            await sendConfirmationEmail({
                email,
                orderId,
                customerName: savedOrder.customer_name,
                items: snapshots,
                ticketAccessUrl,
                setupPasswordUrl,
            })
            await db.query("UPDATE checkout_fulfillments SET email_status = 'sent', email_updated_at = NOW() WHERE session_id = ?", [session.id])
        } catch {
            await db.query("UPDATE checkout_fulfillments SET email_status = 'failed', email_updated_at = NOW() WHERE session_id = ?", [session.id])
            throw createError({ statusCode: 503, message: 'Tickets saved but confirmation email failed; retry is safe' })
        }
    }
    const [eventSnapshots]: any = await db.query(`SELECT event_year, event_name_snapshot,
        DATE_FORMAT(event_starts_on, '%Y-%m-%d') AS event_starts_on,
        DATE_FORMAT(event_ends_on, '%Y-%m-%d') AS event_ends_on FROM order_tickets WHERE order_id = ?`, [orderId])
    return { success: true, order_id: orderId, customer_name: customerName, total: session.amount_total! / 100, events: eventSnapshots }
}