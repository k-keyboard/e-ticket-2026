import { validateVenue, validateVenueEditionId } from '../../../../shared/venue'
import { venueDatabaseError } from '../../../utils/venueError'

export default defineEventHandler(async (event) => {
    await requireFaqAdmin(event)
    const body = await readBody(event)
    let id, venue
    try {
        id = validateVenueEditionId(getRouterParam(event, 'id'))
        venue = validateVenue(body)
    } catch (error: any) { throw createError({ statusCode: 400, message: error.message }) }
    try {
        await db.query(`INSERT INTO event_venues
            (event_edition_id, name, address, atmosphere, map_embed_url, is_published)
            VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
            name = VALUES(name), address = VALUES(address), atmosphere = VALUES(atmosphere),
            map_embed_url = VALUES(map_embed_url), is_published = VALUES(is_published)`,
        [id, venue.name, venue.address, venue.atmosphere, venue.map_embed_url, venue.is_published])
    } catch (error: any) {
        if (error.code === 'ER_NO_REFERENCED_ROW_2') throw createError({ statusCode: 404, message: 'ไม่พบปีงาน' })
        throw venueDatabaseError(error)
    }
    return { success: true }
})