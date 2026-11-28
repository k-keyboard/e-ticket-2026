import type { ResultSetHeader } from 'mysql2'

export default defineEventHandler(async (event) => {
    await requireGalleryAdmin(event)
    const year = validateGalleryYear(getRouterParam(event, 'year'))
    try {
        const [result] = await db.query<ResultSetHeader>('DELETE FROM gallery_years WHERE year = ?', [year])
        if (!result.affectedRows) throw createError({ statusCode: 404, message: 'ไม่พบปีนี้' })
    } catch (error: any) {
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            throw createError({ statusCode: 409, message: 'ปีนี้ยังมีรูปอยู่ กรุณาย้ายรูปไปปีอื่นก่อน' })
        }
        throw error
    }
    return { success: true }
})