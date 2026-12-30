import { createHash } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    await limitAccountAction(event, 'ticket-access-reveal')
    const body = await readBody(event)
    const rawToken = body?.token
    if (typeof rawToken !== 'string' || !/^[a-f0-9]{64}$/.test(rawToken)) {
        throw createError({ statusCode: 404, message: 'Ticket not found' })
    }
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT ot.ticket_code, ot.is_used
        FROM ticket_access_tokens tat
        JOIN order_tickets ot ON ot.id = tat.issued_ticket_id AND ot.order_id = tat.order_id
        JOIN orders o ON o.id = ot.order_id
        WHERE tat.token_hash = ? AND (o.status = 'paid' OR o.payment_status = 'paid')
        LIMIT 1
    `, [tokenHash])
    const ticket = rows[0]
    if (!ticket) throw createError({ statusCode: 404, message: 'Ticket not found' })
    if (Number(ticket.is_used) !== 0) throw createError({ statusCode: 409, message: 'Ticket already used' })
    return { ticket_code: ticket.ticket_code as string }
})
