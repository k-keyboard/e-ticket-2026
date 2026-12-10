import type { RowDataPacket } from 'mysql2'
import { requireAccountAdmin } from '../../../../utils/accountAuth'
import { parseTicketDetailId } from '../../../../../shared/ticketInclusions'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    await requireAccountAdmin(event)
    let id: number
    try { id = parseTicketDetailId(getRouterParam(event, 'id')) }
    catch { throw createError({ statusCode: 400, message: 'Invalid ticket ID' }) }

    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT i.title, i.description FROM tickets t
        LEFT JOIN ticket_inclusions i ON i.ticket_id = t.id
        WHERE t.id = ? AND t.deleted_at IS NULL AND t.stripe_missing_at IS NULL
        ORDER BY i.sort_order ASC
    `, [id])
    if (!rows.length) throw createError({ statusCode: 404, message: 'Ticket not found' })
    return { inclusions: rows.filter(row => row.title !== null).map(row => ({ title: row.title, description: row.description })) }
})