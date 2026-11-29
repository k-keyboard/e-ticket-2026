import { validateEventEdition } from '../../../../shared/eventEdition'

export default defineEventHandler(async (event) => {
    await requireFaqAdmin(event)
    const id = Number(getRouterParam(event, 'id'))
    if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400, message: 'Invalid edition ID' })
    const body = await readBody(event)
    let data
    try { data = validateEventEdition(body) } catch (error: any) {
        throw createError({ statusCode: 400, message: error.message })
    }
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        // Serialize edits and selection changes; archived editions are not deleted.
        const [settings]: any = await connection.query('SELECT event_edition_id FROM event_sales_settings WHERE id = 1 FOR UPDATE')
        const [existing]: any = await connection.query('SELECT id FROM event_editions WHERE id = ? FOR UPDATE', [id])
        if (!existing.length) throw createError({ statusCode: 404, message: 'ไม่พบงาน' })
        if (Number(settings[0]?.event_edition_id) === id && data.status !== 'published') {
            throw createError({ statusCode: 409, message: 'กรุณาหยุดขายหรือเลือกงานอื่นก่อนปิดงานนี้' })
        }
        await connection.query(`UPDATE event_editions SET name = ?, event_code = ?, event_year = ?, starts_on = ?, ends_on = ?, status = ? WHERE id = ?`,
        [data.name, data.event_code, data.event_year, data.starts_on, data.ends_on, data.status, id])
        await connection.commit()
        return { success: true }
    } catch (error: any) {
        await connection.rollback()
        if (error.code === 'ER_DUP_ENTRY') throw createError({ statusCode: 409, message: 'รหัสงานและปีนี้มีอยู่แล้ว' })
        throw error
    } finally { connection.release() }
})