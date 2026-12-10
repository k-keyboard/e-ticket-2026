import { validateVenue, validateVenueEditionId } from '../../../../shared/venue'
import { venueDatabaseError } from '../../../utils/venueError'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'
import type { RowDataPacket } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const body = await readBody(event)
    let id, venue
    try {
        id = validateVenueEditionId(getRouterParam(event, 'id'))
        venue = validateVenue(body)
    } catch (error: any) { throw createError({ statusCode: 400, message: error.message }) }
    try {
        await withAdminAuditTransaction(db, async connection => {
            const [[edition]] = await connection.query<RowDataPacket[]>('SELECT id FROM event_editions WHERE id = ? FOR UPDATE', [id])
            if (!edition) throw createError({ statusCode: 404, message: 'ไม่พบปีงาน' })
            const [[prior]] = await connection.query<RowDataPacket[]>('SELECT name, address, atmosphere, map_embed_url, is_published FROM event_venues WHERE event_edition_id = ? FOR UPDATE', [id])
            const changes = Object.entries(venue).filter(([key, value]) => !prior || prior[key] !== (typeof value === 'boolean' ? Number(value) : value)).map(([label]) => ({ label }))
            if (!changes.length) return
            await connection.query(`INSERT INTO event_venues
                (event_edition_id, name, address, atmosphere, map_embed_url, is_published)
                VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
                name = VALUES(name), address = VALUES(address), atmosphere = VALUES(atmosphere),
                map_embed_url = VALUES(map_embed_url), is_published = VALUES(is_published)`,
                [id, venue.name, venue.address, venue.atmosphere, venue.map_embed_url, venue.is_published])
            await writeAdminAudit(connection, actor, { action: 'venue_updated', targetId: id, details: { changes } })
        })
    } catch (error: any) {
        if (error.statusCode) throw error
        if (error.code === 'ER_NO_REFERENCED_ROW_2') throw createError({ statusCode: 404, message: 'ไม่พบปีงาน' })
        throw venueDatabaseError(error)
    }
    return { success: true }
})