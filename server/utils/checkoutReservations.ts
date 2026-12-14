import { randomUUID } from 'node:crypto'
import { createError } from 'h3'
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import type Stripe from 'stripe'

interface Reservation extends RowDataPacket {
    ticket_id: number | string
    session_id: string | null
    status: 'held' | 'consumed' | 'released'
}

const withinTransaction = async <T>(db: Pool, run: (connection: PoolConnection) => Promise<T>): Promise<T> => {
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const result = await run(connection)
        await connection.commit()
        return result
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
}

export const reserveCheckoutTicket = async (db: Pool, ticket: { id: number, editionId: number, priceId: string }) => {
    const id = randomUUID()
    // Leave a small buffer above Stripe's 30-minute minimum for request latency.
    const expiresAt = Math.floor(Date.now() / 1000) + 35 * 60
    await withinTransaction(db, async (connection) => {
        const [stock] = await connection.query<ResultSetHeader>(`UPDATE tickets t
            JOIN event_editions e ON e.id = t.event_edition_id
            JOIN event_sales_settings s ON s.id = 1 AND s.event_edition_id = e.id
            SET t.stock_quantity = t.stock_quantity - 1
            WHERE t.id = ? AND e.id = ? AND t.stripe_price_id = ? AND t.stock_quantity >= 1
                AND t.is_active = 'active' AND t.deleted_at IS NULL AND t.stripe_missing_at IS NULL
                AND e.status = 'published'`, [ticket.id, ticket.editionId, ticket.priceId])
        if (stock.affectedRows !== 1) throw createError({ statusCode: 409, message: 'Ticket is unavailable or temporarily reserved' })
        await connection.query(`INSERT INTO checkout_reservations (reservation_id, ticket_id, expires_at)
            VALUES (?, ?, ?)`, [id, ticket.id, expiresAt])
    })
    return { id, expiresAt }
}

export const attachCheckoutSession = async (db: Pool, id: string, sessionId: string) => {
    const [result] = await db.query<ResultSetHeader>(`UPDATE checkout_reservations SET session_id = ?
        WHERE reservation_id = ? AND status = 'held' AND session_id IS NULL`, [sessionId, id])
    if (result.affectedRows !== 1) throw createError({ statusCode: 503, message: 'Checkout reservation is no longer available' })
}

const lockReservation = async (connection: PoolConnection, id: string) => {
    const [rows] = await connection.query<Reservation[]>(`SELECT ticket_id, session_id, status
        FROM checkout_reservations WHERE reservation_id = ? FOR UPDATE`, [id])
    return rows[0]
}

const reservationMismatch = () => createError({ statusCode: 409, message: 'Checkout reservation mismatch; manual review required' })

// Called within the order transaction. The stock was already deducted when held.
export const consumeCheckoutReservation = async (connection: PoolConnection, id: string, ticketId: number, sessionId: string) => {
    const row = await lockReservation(connection, id)
    if (!row || row.status !== 'held' || String(row.ticket_id) !== String(ticketId) || row.session_id !== sessionId) {
        throw reservationMismatch()
    }
    await connection.query("UPDATE checkout_reservations SET status = 'consumed' WHERE reservation_id = ?", [id])
}

const releaseReservation = async (db: Pool, id: string, session?: Stripe.Checkout.Session) =>
    withinTransaction(db, async (connection) => {
        const row = await lockReservation(connection, id)
        if (!row || (session && (String(row.ticket_id) !== session.metadata?.ticket_id ||
            (row.session_id !== null && row.session_id !== session.id)))) throw reservationMismatch()
        if (row.status !== 'held' || (!session && row.session_id !== null)) return
        const [stock] = await connection.query<ResultSetHeader>(`UPDATE tickets SET stock_quantity = stock_quantity + 1
            WHERE id = ?`, [row.ticket_id])
        if (stock.affectedRows !== 1) throw reservationMismatch()
        await connection.query(`UPDATE checkout_reservations SET status = 'released', session_id = ?
            WHERE reservation_id = ?`, [session?.id ?? null, id])
    })

// The caller has not published a Checkout URL. Release only if no session was attached.
export const releaseUnattachedCheckout = (db: Pool, id: string) => releaseReservation(db, id)

export const releaseStaleUnattachedCheckouts = async (db: Pool) => {
    const [rows] = await db.query<(RowDataPacket & { reservation_id: string })[]>(`SELECT reservation_id
        FROM checkout_reservations WHERE status = 'held' AND session_id IS NULL AND expires_at <= UNIX_TIMESTAMP()
        ORDER BY expires_at LIMIT 10`)
    // An attach racing this sweep is checked again under the row lock.
    for (const row of rows) await releaseUnattachedCheckout(db, row.reservation_id)
}

export const releaseTerminalCheckout = async (db: Pool, stripe: Stripe, type: string, eventSession: Stripe.Checkout.Session) => {
    const id = eventSession.metadata?.checkout_reservation_id
    if (!id || !['checkout.session.expired', 'checkout.session.async_payment_failed'].includes(type)) return
    // Re-read status so a stale delivery cannot return stock from a paid session.
    const session = await stripe.checkout.sessions.retrieve(eventSession.id, { expand: ['payment_intent'] })
    if (session.metadata?.checkout_reservation_id !== id) throw reservationMismatch()
    if (session.payment_status !== 'unpaid') return
    const intent = session.payment_intent
    if (type === 'checkout.session.expired') {
        if (session.status !== 'expired' || (intent && (typeof intent === 'string' ||
            !['canceled', 'requires_payment_method'].includes(intent.status)))) return
    } else {
        if (session.status !== 'complete' || !intent || typeof intent === 'string' ||
            !['requires_payment_method', 'canceled'].includes(intent.status)) return
    }
    await releaseReservation(db, id, session)
}