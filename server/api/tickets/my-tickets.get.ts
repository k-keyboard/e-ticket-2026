import { resolvePurchasedTicketEvent } from '../../../shared/purchasedTicketEvent'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const user = await requireAccount(event)

  try {
      // 1. ดึงคำสั่งซื้อที่ชำระเงินแล้วและผูกกับบัญชีนี้
      // ใช้ ORDER BY เพื่อให้ออเดอร์ล่าสุดอยู่ด้านบน
      const [orders]: any = await db.query(`
          SELECT id, total_amount, status, created_at 
          FROM orders 
          WHERE customer_user_id = ? AND (status = 'paid' OR payment_status = 'paid')
          ORDER BY created_at DESC
      `, [user.id])

      // 2. วนลูปเพื่อดึงรายการตั๋วในแต่ละออเดอร์
      for (const order of orders) {
          const [tickets]: any = await db.query(`
              SELECT 
                  ot.id AS issued_ticket_id,
                  ot.is_used, o.customer_name AS attendee_name,
                   ot.event_edition_id, ot.event_code, ot.event_year, ot.ticket_type,
                   ot.event_name_snapshot,
                   DATE_FORMAT(ot.event_starts_on, '%Y-%m-%d') AS event_starts_on,
                   DATE_FORMAT(ot.event_ends_on, '%Y-%m-%d') AS event_ends_on,
                   COALESCE(t.name, ot.ticket_name_snapshot, 'Ticket') as ticket_name,
                  t.description as ticket_description, t.image as image,
                  e.id AS linked_edition_id, e.name AS linked_event_name,
                  e.event_year AS linked_event_year, e.event_code AS linked_event_code,
                  DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS linked_starts_on,
                  DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS linked_ends_on
              FROM order_tickets ot
              JOIN orders o ON o.id = ot.order_id
              LEFT JOIN tickets t ON ot.ticket_id = t.id AND (
                  ot.event_edition_id IS NULL OR t.event_edition_id IS NULL OR t.event_edition_id = ot.event_edition_id
              )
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