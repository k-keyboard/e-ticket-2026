import { resolvePurchasedTicketEvent } from '../../../shared/purchasedTicketEvent'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { email } = getQuery(event)
  
  if (!email) {
      return []
  }

  try {
      // 1. ดึงข้อมูล Orders ที่ชำระเงินแล้วของ Email นี้
      // ใช้ ORDER BY เพื่อให้ออเดอร์ล่าสุดอยู่ด้านบน
      const [orders]: any = await db.query(`
          SELECT id, total_amount, status, created_at 
          FROM orders 
          WHERE customer_email = ? AND (status = 'paid' OR payment_status = 'paid')
          ORDER BY created_at DESC
      `, [email])

      // 2. วนลูปเพื่อดึงรายการตั๋วในแต่ละออเดอร์
      for (const order of orders) {
          const [tickets]: any = await db.query(`
              SELECT 
                  ot.ticket_code, 
                  ot.is_used, 
                   ot.event_edition_id, ot.event_code, ot.event_year, ot.ticket_type,
                   ot.event_name_snapshot,
                   DATE_FORMAT(ot.event_starts_on, '%Y-%m-%d') AS event_starts_on,
                   DATE_FORMAT(ot.event_ends_on, '%Y-%m-%d') AS event_ends_on,
                   COALESCE(ot.ticket_name_snapshot, t.name) as ticket_name,
                  t.description as ticket_description,
                  e.id AS linked_edition_id, e.name AS linked_event_name,
                  e.event_year AS linked_event_year, e.event_code AS linked_event_code,
                  DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS linked_starts_on,
                  DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS linked_ends_on
              FROM order_tickets ot
              LEFT JOIN tickets t ON ot.ticket_id = t.id
              LEFT JOIN event_editions e ON e.id = COALESCE(ot.event_edition_id, t.event_edition_id)
              WHERE ot.order_id = ?
          `, [order.id])
          
          order.tickets = tickets.map((row: any) => {
              const { linked_edition_id, linked_event_name, linked_event_year, linked_event_code,
                  linked_starts_on, linked_ends_on, ...ticket } = row
              const resolved = resolvePurchasedTicketEvent({
                  event_edition_id: ticket.event_edition_id, event_code: ticket.event_code,
                  event_year: ticket.event_year, event_name_snapshot: ticket.event_name_snapshot,
                  event_starts_on: ticket.event_starts_on, event_ends_on: ticket.event_ends_on,
              }, linked_edition_id ? {
                  event_edition_id: linked_edition_id, event_name_snapshot: linked_event_name,
                  event_year: linked_event_year, event_code: linked_event_code,
                  event_starts_on: linked_starts_on, event_ends_on: linked_ends_on,
              } : null)
              return { ...ticket, ...resolved }
          })
      }

      return orders

  } catch (error: any) {
      throw createError({
          statusCode: 500,
          statusMessage: 'ไม่สามารถดึงข้อมูลตั๋วได้: ' + error.message
      })
  }
})