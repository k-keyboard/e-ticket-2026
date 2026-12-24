import type { RowDataPacket } from 'mysql2/promise'
import { validateVenue, validateVenueEditionId } from '../../../../../shared/venue'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../../utils/adminAudit'
import { venueDatabaseError } from '../../../../utils/venueError'

export default defineEventHandler(async event => {
    const actor = await requireAccountAdmin(event)
    const published = (await readBody(event))?.is_published
    let id: number
    try { id = validateVenueEditionId(getRouterParam(event, 'id')) } catch (error) {
        throw createError({ statusCode: 400, message: (error as Error).message })
    }
    if (typeof published !== 'boolean') throw createError({ statusCode: 400, message: 'Invalid publication status' })
    try {
        return await withAdminAuditTransaction(db, async connection => {
            const [[prior]] = await connection.query<RowDataPacket[]>('SELECT name, address, atmosphere, map_embed_url, is_published FROM event_venues WHERE event_edition_id = ? FOR UPDATE', [id])
            if (!prior) throw createError({ statusCode: 404, message: 'กรุณาบันทึกข้อมูลสถานที่ก่อนเผยแพร่' })
            if (published) {
                try { validateVenue({ ...prior, is_published: true }) } catch (error) {
                    throw createError({ statusCode: 400, message: (error as Error).message })
                }
            }
            if (Boolean(prior.is_published) !== published) {
                await connection.query('UPDATE event_venues SET is_published = ? WHERE event_edition_id = ?', [published, id])
                await writeAdminAudit(connection, actor, { action: 'venue_updated', targetId: id, details: { changes: [{ label: 'is_published' }] } })
            }
            return { is_published: published }
        })
    } catch (error) {
        if ((error as { statusCode?: number }).statusCode) throw error
        throw venueDatabaseError(error)
    }
})