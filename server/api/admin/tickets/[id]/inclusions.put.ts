import type { RowDataPacket } from 'mysql2'
import { requireAccountAdmin } from '../../../../utils/accountAuth'
import { parseTicketDetailId, validateTicketInclusions } from '../../../../../shared/ticketInclusions'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    let id: number
    let inclusions
    try {
        id = parseTicketDetailId(getRouterParam(event, 'id'))
        inclusions = validateTicketInclusions((await readBody(event))?.inclusions)
    } catch (error) {
        throw createError({ statusCode: 400, message: error instanceof Error ? error.message : 'Invalid ticket details' })
    }

    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [rows] = await connection.query<RowDataPacket[]>('SELECT id FROM tickets WHERE id = ? AND deleted_at IS NULL AND stripe_missing_at IS NULL FOR UPDATE', [id])
        if (!rows.length) throw createError({ statusCode: 404, message: 'Ticket not found' })

        await connection.query('DELETE FROM ticket_inclusions WHERE ticket_id = ?', [id])
        if (inclusions.length) {
            await connection.query('INSERT INTO ticket_inclusions (ticket_id, sort_order, title, description) VALUES ?', [
                inclusions.map((item, index) => [id, index, item.title, item.description]),
            ])
        }
        await connection.commit()
        return { inclusions }
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
})