import { writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const { ticket_id, event_edition_id, ticket_type } = await readBody(event)
    if (![ticket_id, event_edition_id].every(id => Number.isSafeInteger(id) && id > 0) ||
        typeof ticket_type !== 'string' || !/^[a-z0-9_-]{1,100}$/i.test(ticket_type)) {
        throw createError({ statusCode: 400, message: 'กรุณาเลือกตั๋ว งาน และประเภทตั๋วให้ถูกต้อง' })
    }
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [editions]: any = await connection.query('SELECT id FROM event_editions WHERE id = ? FOR UPDATE', [event_edition_id])
        const [tickets]: any = await connection.query('SELECT event_edition_id, ticket_type FROM tickets WHERE id = ? AND deleted_at IS NULL AND stripe_missing_at IS NULL FOR UPDATE', [ticket_id])
        if (!editions.length || !tickets.length) throw createError({ statusCode: 404, message: 'ไม่พบงานหรือตั๋ว' })
        if (tickets[0].event_edition_id && tickets[0].event_edition_id !== event_edition_id) {
            throw createError({ statusCode: 409, message: 'ตั๋วนี้ผูกกับงานอื่นแล้ว กรุณาสร้างสินค้า Stripe ใหม่สำหรับงานปีใหม่' })
        }
        if (tickets[0].event_edition_id !== event_edition_id || tickets[0].ticket_type !== ticket_type) {
            await connection.query('UPDATE tickets SET event_edition_id = ?, ticket_type = ? WHERE id = ?', [event_edition_id, ticket_type, ticket_id])
            await writeAdminAudit(connection, actor, { action: 'edition_ticket_bound', targetId: ticket_id, details: { changes: [
                { label: 'รหัสปีงาน', before: tickets[0].event_edition_id, after: event_edition_id },
                { label: 'ประเภทตั๋ว', before: tickets[0].ticket_type, after: ticket_type },
            ] } })
        }
        await connection.commit()
        return { success: true }
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
})