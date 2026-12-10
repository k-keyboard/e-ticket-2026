export default defineEventHandler(async (event) => {
    await requireFaqAdmin(event)
    const { ticket_id, event_edition_id, ticket_type } = await readBody(event)
    if (![ticket_id, event_edition_id].every(id => Number.isSafeInteger(id) && id > 0) ||
        typeof ticket_type !== 'string' || !/^[a-z0-9_-]{1,100}$/i.test(ticket_type)) {
        throw createError({ statusCode: 400, message: 'กรุณาเลือกตั๋ว งาน และประเภทตั๋วให้ถูกต้อง' })
    }
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [editions]: any = await connection.query('SELECT id FROM event_editions WHERE id = ? FOR UPDATE', [event_edition_id])
        const [tickets]: any = await connection.query('SELECT event_edition_id FROM tickets WHERE id = ? AND deleted_at IS NULL AND stripe_missing_at IS NULL FOR UPDATE', [ticket_id])
        if (!editions.length || !tickets.length) throw createError({ statusCode: 404, message: 'ไม่พบงานหรือตั๋ว' })
        if (tickets[0].event_edition_id && tickets[0].event_edition_id !== event_edition_id) {
            throw createError({ statusCode: 409, message: 'ตั๋วนี้ผูกกับงานอื่นแล้ว กรุณาสร้างสินค้า Stripe ใหม่สำหรับงานปีใหม่' })
        }
        await connection.query('UPDATE tickets SET event_edition_id = ?, ticket_type = ? WHERE id = ?', [event_edition_id, ticket_type, ticket_id])
        await connection.commit()
        return { success: true }
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
})