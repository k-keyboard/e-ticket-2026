import type { ResultSetHeader } from 'mysql2'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const year = validateGalleryYear(getRouterParam(event, 'year'))
    try {
        await withAdminAuditTransaction(db, async connection => {
            const [result] = await connection.query<ResultSetHeader>('DELETE FROM gallery_years WHERE year = ?', [year])
            if (!result.affectedRows) throw createError({ statusCode: 404, message: 'ไม่พบปีนี้' })
            await writeAdminAudit(connection, actor, { action: 'gallery_year_deleted', targetId: year })
        })
    } catch (error: any) {
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            throw createError({ statusCode: 409, message: 'ปีนี้ยังมีรูปอยู่ กรุณาย้ายรูปไปปีอื่นก่อน' })
        }
        throw error
    }
    return { success: true }
})