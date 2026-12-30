import type { RowDataPacket } from 'mysql2/promise'
import { venueDatabaseError } from '../../../utils/venueError'

export default defineEventHandler(async event => {
    await requireAccountAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    try {
        const [rows] = await db.query<RowDataPacket[]>('SELECT event_edition_id, is_published FROM event_venues')
        return rows.map(row => ({ event_edition_id: row.event_edition_id, is_published: Boolean(row.is_published) }))
    } catch (error) { throw venueDatabaseError(error) }
})