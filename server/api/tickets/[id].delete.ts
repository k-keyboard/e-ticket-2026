import type { RowDataPacket } from 'mysql2/promise'
import { writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = Number(getRouterParam(event, 'id'))
    if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400, message: 'Invalid ticket ID' })

    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        // Fulfillment also locks the package row before issuing a ticket.
        const [tickets] = await connection.query<RowDataPacket[]>(
            'SELECT stripe_missing_at, deleted_at FROM tickets WHERE id = ? FOR UPDATE', [id],
        )
        if (!tickets.length) throw createError({ statusCode: 404, message: 'Ticket not found' })
        const [issued] = await connection.query<RowDataPacket[]>(
            'SELECT id FROM order_tickets WHERE ticket_id = ? LIMIT 1 FOR UPDATE', [id],
        )
        if (issued.length) throw createError({ statusCode: 409, message: 'แพ็กเกจนี้เคยออกตั๋วแล้ว ไม่สามารถลบได้' })
        if (!tickets[0].stripe_missing_at) {
            throw createError({ statusCode: 409, message: 'ลบได้เฉพาะแพ็กเกจที่ไม่พร้อมขายใน Stripe' })
        }
        if (!tickets[0].deleted_at) {
        await connection.query(
            "UPDATE tickets SET deleted_at = COALESCE(deleted_at, NOW()), is_active = 'suspended' WHERE id = ?", [id],
        )
        await writeAdminAudit(connection, actor, { action: 'ticket_hidden', targetId: id })
        }
        await connection.commit()
        return { success: true }
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
})