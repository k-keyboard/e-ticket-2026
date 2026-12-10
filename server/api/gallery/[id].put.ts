import type { RowDataPacket } from 'mysql2'
import { withAdminAuditTransaction, writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = validateGalleryId(getRouterParam(event, 'id'))
    const body = await readBody(event)
    const year = validateGalleryYear(body?.event_year)
    await requireGalleryYear(year)
    const caption = validateGalleryCaption(body?.caption)
    await withAdminAuditTransaction(db, async connection => {
        const [[prior]] = await connection.query<RowDataPacket[]>('SELECT event_year, caption FROM gallery WHERE id = ? FOR UPDATE', [id])
        if (!prior) throw createError({ statusCode: 404, message: 'Image not found' })
        const changes = []
        if (Number(prior.event_year) !== year) changes.push({ label: 'ปีแกลอรี่', before: prior.event_year, after: year })
        if ((prior.caption ?? '') !== caption) changes.push({ label: 'คำบรรยาย' })
        if (!changes.length) return
        await connection.query('UPDATE gallery SET event_year = ?, caption = ? WHERE id = ?', [year, caption, id])
        await writeAdminAudit(connection, actor, { action: 'gallery_updated', targetId: id, details: { changes } })
    })
    return { success: true }
})