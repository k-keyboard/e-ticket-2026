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
              o.currency,
              o.payment_status,
              p.payment_method_type,
              p.fee_minor,
              p.net_minor,
              (o.currency = 'thb' AND COALESCE(LEFT(o.stripe_session_id, 3) = 'cs_', 0)) AS stripe_syncable,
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
          LEFT JOIN order_stripe_payment_details p ON p.order_id = o.id AND o.currency = 'thb' AND o.payment_status = 'paid'
          ORDER BY o.created_at DESC
      `)
      
      return { 
          success: true, 
          data: rows 
      }
  } catch (error: any) {
      console.error('Orders load error:', error?.message)
      throw createError({
          statusCode: 500,
          message: 'Unable to load orders',
      })
  }
})