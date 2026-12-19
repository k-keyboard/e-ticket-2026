import fs from 'node:fs'
import { withAdminAuditTransaction, writeAdminAudit } from '../../utils/adminAudit'
import { assertGalleryPhotosNotAttached } from '../../utils/venuePhotos'

export default defineEventHandler(async (event) => {
    // 1. รับ ID จาก URL Parameter
    const actor = await requireAccountAdmin(event)
    const id = validateGalleryId(getRouterParam(event, 'id'))

    try {
        // 2. ดึงข้อมูลชื่อไฟล์จาก Database มาเก็บไว้ก่อนลบ
        const filePath = await withAdminAuditTransaction(db, async connection => {
        const [rows]: any = await connection.query(
            'SELECT image_name FROM gallery WHERE id = ? FOR UPDATE',
            [id]
        )

        if (rows.length === 0) {
            throw createError({
                statusCode: 404,
                statusMessage: 'Image not found in database'
            })
        }

        await assertGalleryPhotosNotAttached(connection, [id])
        const fileName = rows[0].image_name
        const filePath = getUploadPath(event, 'gallery', fileName)

        // 3. ลบข้อมูลใน Database
        await connection.query('DELETE FROM gallery WHERE id = ?', [id])
        await writeAdminAudit(connection, actor, { action: 'gallery_deleted', targetId: id })
        return filePath
        })

        // 4. ตรวจสอบและลบไฟล์จริงออกจาก Disk
        try { fs.unlinkSync(filePath) }
        catch (error: any) { if (error.code !== 'ENOENT') console.error('Gallery file cleanup failed for image ID', id, error.code) }

        return {
            success: true,
            message: 'Image deleted successfully'
        }

    } catch (error: any) {
        if (error.statusCode) throw error
        throw createError({
            statusCode: 500,
            statusMessage: error.message || 'Failed to delete image'
        })
    }
})