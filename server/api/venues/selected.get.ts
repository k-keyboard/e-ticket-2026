import { validateVenue } from '../../../shared/venue'
import { venueDatabaseError } from '../../utils/venueError'
import { listVenuePhotos } from '../../utils/venuePhotos'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    let rows: any
    try {
        ;[rows] = await db.query(`SELECT v.event_edition_id, v.name, v.address, v.atmosphere, v.map_embed_url,
            e.event_year FROM event_sales_settings s
            JOIN event_editions e ON e.id = s.event_edition_id
            JOIN event_venues v ON v.event_edition_id = e.id
            WHERE s.id = 1 AND e.status = 'published' AND v.is_published = 1`)
    } catch (error) { throw venueDatabaseError(error) }
    if (!rows.length) return null
    // Revalidate persisted URLs before exposing an iframe, including manual DB edits.
    let venue
    try { venue = validateVenue({ ...rows[0], is_published: true }) } catch {
        throw createError({ statusCode: 503, message: 'Venue configuration is invalid; please contact the organizer' })
    }
    const { event_edition_id, event_year } = rows[0]
    try { return { ...venue, event_edition_id, event_year, photos: await listVenuePhotos(event_edition_id) } }
    catch (error) { throw venueDatabaseError(error) }
})