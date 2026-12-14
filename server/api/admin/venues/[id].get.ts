import { validateVenueEditionId } from '../../../../shared/venue'
import { venueDatabaseError } from '../../../utils/venueError'
import { listVenuePhotos } from '../../../utils/venuePhotos'

export default defineEventHandler(async (event) => {
    await requireFaqAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    let id
    try { id = validateVenueEditionId(getRouterParam(event, 'id')) } catch (error: any) {
        throw createError({ statusCode: 400, message: error.message })
    }
    let editions: any, venues: any
    try {
        ;[editions] = await db.query('SELECT id FROM event_editions WHERE id = ?', [id])
        ;[venues] = await db.query('SELECT name, address, atmosphere, map_embed_url, is_published FROM event_venues WHERE event_edition_id = ?', [id])
        if (!editions.length) throw createError({ statusCode: 404, message: 'ไม่พบปีงาน' })
        return { venue: venues[0] ? { ...venues[0], is_published: Boolean(venues[0].is_published), photos: await listVenuePhotos(id, true) } : null }
    } catch (error) {
        if ((error as { statusCode?: number }).statusCode) throw error
        throw venueDatabaseError(error)
    }
})