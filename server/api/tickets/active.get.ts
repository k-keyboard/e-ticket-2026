import { requireActiveTicketEvent } from '../../../shared/activeTicket'

export default defineEventHandler(async (event) => {
  try {
    setResponseHeaders(event, {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
      'X-Ticket-Event-Contract': '1',
    })

    const [rows]: any = await db.query(`
      SELECT 
        t.id, t.name, t.stripe_price_id AS priceId, t.image, t.price, t.currency, t.stock_quantity,
        e.id AS event_edition_id, e.name AS event_name, e.event_code, e.event_year,
        DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS event_starts_on,
        DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS event_ends_on
      FROM tickets t
      JOIN event_editions e ON e.id = t.event_edition_id
      JOIN event_sales_settings s ON s.id = 1 AND s.event_edition_id = e.id
      WHERE t.is_active = 'active' AND t.deleted_at IS NULL AND t.stripe_missing_at IS NULL
      AND e.status = 'published' AND e.starts_on IS NOT NULL AND e.ends_on IS NOT NULL
      ORDER BY t.stock_quantity DESC, t.id DESC
      LIMIT 1
    `)

    return requireActiveTicketEvent(rows?.[0] || null)

  } catch (error: any) {
    console.error(error)
    throw createError({
      statusCode: 500,
      message: error.message
    })
  }
})
