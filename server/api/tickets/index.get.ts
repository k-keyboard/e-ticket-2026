import type { RowDataPacket } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
  await requireAccountAdmin(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  try {
    const [rows] = await db.query<RowDataPacket[]>(`
      SELECT t.*, e.name AS bound_event_name, e.event_year AS bound_event_year,
             DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS bound_event_starts_on,
             DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS bound_event_ends_on,
             EXISTS (SELECT 1 FROM order_tickets ot WHERE ot.ticket_id = t.id) AS has_issued_tickets
      FROM tickets t LEFT JOIN event_editions e ON e.id = t.event_edition_id
      HAVING deleted_at IS NULL OR has_issued_tickets = 1
      ORDER BY t.id DESC
    `)

    return rows.map(row => ({ ...row, has_issued_tickets: Boolean(row.has_issued_tickets) }))
  } catch {
    throw createError({
      statusCode: 500,
      statusMessage: 'Unable to load the ticket catalog',
    })
  }
})
