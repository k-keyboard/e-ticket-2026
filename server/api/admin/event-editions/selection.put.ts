import { writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const { event_edition_id: id } = await readBody(event)
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw createError({ statusCode: 400, message: 'Invalid edition ID' })
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [settings]: any = await connection.query('SELECT event_edition_id FROM event_sales_settings WHERE id = 1 FOR UPDATE')
        if (!settings[0]) throw createError({ statusCode: 503, message: 'Sales settings not configured' })
        if (id !== null) {
            const [editions]: any = await connection.query("SELECT id FROM event_editions WHERE id = ? AND status = 'published' AND starts_on IS NOT NULL AND ends_on IS NOT NULL FOR UPDATE", [id])
            if (!editions.length) throw createError({ statusCode: 409, message: 'ต้องเผยแพร่งานและระบุวันจัดงานก่อนเลือกเปิดขาย' })
        }
        const before = settings[0].event_edition_id == null ? null : Number(settings[0].event_edition_id)
        if (before !== id) {
            await connection.query('UPDATE event_sales_settings SET event_edition_id = ? WHERE id = 1', [id])
            await writeAdminAudit(connection, actor, { action: 'edition_selected', targetId: id, details: { changes: [{ label: 'รหัสปีงาน', before, after: id }] } })
        }
        await connection.commit()
        return { success: true }
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
})