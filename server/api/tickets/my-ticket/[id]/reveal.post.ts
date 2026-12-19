import type { RowDataPacket } from 'mysql2/promise'
import { parseTicketDetailId } from '../../../../../shared/ticketInclusions'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    const account = await requireAccount(event)
    let id: number
    try { id = parseTicketDetailId(getRouterParam(event, 'id')) }
    catch { throw createError({ statusCode: 404, message: 'Ticket not found' }) }

    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT ot.ticket_code, ot.is_used
        FROM order_tickets ot JOIN orders o ON o.id = ot.order_id
        WHERE ot.id = ? AND o.customer_user_id = ? AND (o.status = 'paid' OR o.payment_status = 'paid')
        LIMIT 1
    `, [id, account.id])
    const ticket = rows[0]
    if (!ticket) throw createError({ statusCode: 404, message: 'Ticket not found' })
    if (Number(ticket.is_used) !== 0) throw createError({ statusCode: 409, message: 'Ticket already used' })
    return { ticket_code: ticket.ticket_code as string }
})