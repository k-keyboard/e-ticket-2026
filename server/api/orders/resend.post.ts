import { writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const { orderId } = await readBody(event)

  if (!orderId) {
      throw createError({ statusCode: 400, message: 'Missing Order ID' })
  }

  try {
      // ดึงข้อมูลคำสั่งซื้อพร้อมรหัสตั๋วจาก Database
      const [rows] = await db.query(`
          SELECT o.customer_name, o.customer_email, ot.ticket_code, ot.event_year, ot.event_name_snapshot,
                 DATE_FORMAT(ot.event_starts_on, '%Y-%m-%d') AS event_starts_on,
                 DATE_FORMAT(ot.event_ends_on, '%Y-%m-%d') AS event_ends_on
          FROM orders o
          JOIN order_tickets ot ON o.id = ot.order_id
          WHERE o.id = ?
      `, [orderId])

      const order = (rows as any)[0]

      if (!order) {
          throw createError({ statusCode: 404, message: 'Order not found' })
      }

      // เรียกใช้ Mailer Utility ที่เราสร้างไว้ (Celestial Lanna Template)
      for (const ticket of rows as any[]) {
          await sendTicketEmail(ticket.customer_email, {
              customerName: ticket.customer_name,
              orderId: ticket.ticket_code,
              eventYear: ticket.event_year,
              eventName: ticket.event_name_snapshot,
              startsOn: ticket.event_starts_on,
              endsOn: ticket.event_ends_on,
          })
      }

      await writeAdminAudit(db, actor, { action: 'order_email_resent', targetId: String(orderId), details: { changes: [{ label: 'จำนวนอีเมล', after: (rows as any[]).length }] } })
      return {
          success: true, 
          message: 'Email has been resent' 
      }
  } catch (error: any) {
      if (error?.statusCode && error.statusCode < 500) throw error
      console.error('Order email resend error:', error?.message)
      throw createError({
          statusCode: 500,
          message: 'Unable to resend confirmation email',
      })
  }
})