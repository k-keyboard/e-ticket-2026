import { writeAdminAudit } from '../../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = Number(getRouterParam(event, 'id'))
    const { published } = await readBody(event)
    if (!Number.isSafeInteger(id) || id < 1 || typeof published !== 'boolean') {
        throw createError({ statusCode: 400, message: 'Invalid edition status' })
    }
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [settings]: any = await connection.query('SELECT event_edition_id FROM event_sales_settings WHERE id = 1 FOR UPDATE')
        if (!settings.length) throw createError({ statusCode: 503, message: 'ไม่พบการตั้งค่างาน กรุณาตรวจ migration' })
        const [rows]: any = await connection.query('SELECT status, starts_on, ends_on FROM event_editions WHERE id = ? FOR UPDATE', [id])
        const edition = rows[0]
        if (!edition) throw createError({ statusCode: 404, message: 'ไม่พบงาน' })
        if (!published && Number(settings[0].event_edition_id) === id) {
            throw createError({ statusCode: 409, message: 'กรุณาหยุดขายหรือเลือกงานอื่นก่อนปิดเผยแพร่' })
        }
        if (published && (!edition.starts_on || !edition.ends_on || edition.ends_on < edition.starts_on)) {
            throw createError({ statusCode: 409, message: 'กรุณาระบุวันจัดงานให้ครบและถูกต้องก่อนเผยแพร่' })
        }
        // Preserve closed when already off; switching on explicitly republishes it.
        const status = published ? 'published' : edition.status === 'closed' ? 'closed' : 'draft'
        if (edition.status !== status) {
            await connection.query('UPDATE event_editions SET status = ? WHERE id = ?', [status, id])
            await writeAdminAudit(connection, actor, { action: 'edition_status_updated', targetId: id, details: { changes: [{ label: 'สถานะ', before: edition.status, after: status }] } })
        }
        await connection.commit()
        return { success: true, status }
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
})