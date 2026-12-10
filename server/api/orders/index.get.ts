export default defineEventHandler(async (event) => {
  await requireAccountAdmin(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  try {
      const [rows] = await db.query(`
          SELECT 
              o.id,
              o.customer_name,
              o.customer_email,
              o.customer_phone,
              o.total_amount,
              o.payment_status,
              o.created_at,
              ot.ticket_code,
              ot.is_used,
              COALESCE(ot.ticket_name_snapshot, t.name, 'Ticket') as ticket_type,
              ot.event_year, ot.event_code, ot.event_name_snapshot,
              DATE_FORMAT(ot.event_starts_on, '%Y-%m-%d') AS event_starts_on,
              DATE_FORMAT(ot.event_ends_on, '%Y-%m-%d') AS event_ends_on
          FROM orders o
          JOIN order_tickets ot ON o.id = ot.order_id
          LEFT JOIN tickets t ON ot.ticket_id = t.id
          ORDER BY o.created_at DESC
      `)
      
      return { 
          success: true, 
          data: rows 
      }
  } catch (error: any) {
      throw createError({ 
          statusCode: 500, 
          message: `Database Error: ${error.message}` 
      })
  }
})