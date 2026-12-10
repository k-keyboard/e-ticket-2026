import type { RowDataPacket } from 'mysql2'
import { requireAccountAdmin } from '../../../../utils/accountAuth'
import { writeAdminAudit } from '../../../../utils/adminAudit'
import { parseTicketDetailId, validateTicketInclusions } from '../../../../../shared/ticketInclusions'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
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

        const [previous] = await connection.query<RowDataPacket[]>(
            'SELECT title, description FROM ticket_inclusions WHERE ticket_id = ? ORDER BY sort_order ASC FOR UPDATE', [id])
        const changedPositions: number[] = []
        for (let index = 0; index < Math.max(previous.length, inclusions.length); index++) {
            if (previous[index]?.title !== inclusions[index]?.title || previous[index]?.description !== inclusions[index]?.description) {
                changedPositions.push(index + 1)
            }
        }
        if (!changedPositions.length) {
            await connection.commit()
            return { inclusions }
        }

        await connection.query('DELETE FROM ticket_inclusions WHERE ticket_id = ?', [id])
        if (inclusions.length) {
            await connection.query('INSERT INTO ticket_inclusions (ticket_id, sort_order, title, description) VALUES ?', [
                inclusions.map((item, index) => [id, index, item.title, item.description]),
            ])
        }
        await writeAdminAudit(connection, actor, { action: 'ticket_inclusions_updated', targetId: id, details: {
            beforeCount: previous.length, afterCount: inclusions.length, changedPositions,
        } })
        await connection.commit()
        return { inclusions }
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
})