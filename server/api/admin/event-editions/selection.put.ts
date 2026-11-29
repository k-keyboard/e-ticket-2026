export default defineEventHandler(async (event) => {
    await requireFaqAdmin(event)
    const { event_edition_id: id } = await readBody(event)
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw createError({ statusCode: 400, message: 'Invalid edition ID' })
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        await connection.query('SELECT id FROM event_sales_settings WHERE id = 1 FOR UPDATE')
        if (id !== null) {
            const [editions]: any = await connection.query("SELECT id FROM event_editions WHERE id = ? AND status = 'published' AND starts_on IS NOT NULL AND ends_on IS NOT NULL FOR UPDATE", [id])
            if (!editions.length) throw createError({ statusCode: 409, message: 'ต้องเผยแพร่งานและระบุวันจัดงานก่อนเลือกเปิดขาย' })
        }
        await connection.query('UPDATE event_sales_settings SET event_edition_id = ? WHERE id = 1', [id])
        await connection.commit()
        return { success: true }
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
})