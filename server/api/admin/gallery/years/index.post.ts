import { withAdminAuditTransaction, writeAdminAudit } from '../../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const body = await readBody(event)
    const year = validateGalleryYear(body?.year)
    try {
        await withAdminAuditTransaction(db, async connection => {
            await connection.query('INSERT INTO gallery_years (year) VALUES (?)', [year])
            await writeAdminAudit(connection, actor, { action: 'gallery_year_created', targetId: year })
        })
    } catch (error: any) {
        if (error.code === 'ER_DUP_ENTRY') throw createError({ statusCode: 409, message: 'มีปีนี้อยู่แล้ว' })
        throw error
    }
    return { success: true, year }
})