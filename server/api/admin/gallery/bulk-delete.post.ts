import { unlink } from 'node:fs/promises'
import type { RowDataPacket } from 'mysql2'

export default defineEventHandler(async (event) => {
    await requireGalleryAdmin(event)
    const body = await readBody(event)
    const ids = validateGalleryIds(body?.ids)
    const connection = await db.getConnection()
    let rows: RowDataPacket[] = []
    try {
        await connection.beginTransaction()
        const [images] = await connection.query<RowDataPacket[]>(
            `SELECT id, image_name FROM gallery WHERE id IN (${ids.map(() => '?').join(',')}) FOR UPDATE`, ids
        )
        rows = images
        if (rows.length !== ids.length) throw createError({ statusCode: 409, message: 'รายการรูปเปลี่ยนไป กรุณารีเฟรชก่อนลบ' })
        // Validate all paths before deleting database records.
        rows.forEach(row => getUploadPath(event, 'gallery', row.image_name))
        await connection.query(`DELETE FROM gallery WHERE id IN (${ids.map(() => '?').join(',')})`, ids)
        await connection.commit()
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
    let cleanupFailures = 0
    for (const row of rows) {
        try { await unlink(getUploadPath(event, 'gallery', row.image_name)) }
        catch (error: any) {
            if (error.code !== 'ENOENT') {
                cleanupFailures++
                console.error('Gallery file cleanup failed for image ID', row.id, error.code)
            }
        }
    }
    return { success: true, deleted: rows.length, cleanupFailures }
})