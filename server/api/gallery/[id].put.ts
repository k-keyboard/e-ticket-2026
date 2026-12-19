import type { RowDataPacket } from 'mysql2'
import { withAdminAuditTransaction, writeAdminAudit } from '../../utils/adminAudit'
import { assertGalleryPhotosNotAttached } from '../../utils/venuePhotos'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = validateGalleryId(getRouterParam(event, 'id'))
    const body = await readBody(event)
    const year = validateGalleryEditYear(body?.event_year)
    if (year !== null) await requireGalleryYear(year)
    const caption = body?.caption === undefined ? undefined : validateGalleryCaption(body.caption)
    await withAdminAuditTransaction(db, async connection => {
        const [[prior]] = await connection.query<RowDataPacket[]>('SELECT event_year, caption FROM gallery WHERE id = ? FOR UPDATE', [id])
        if (!prior) throw createError({ statusCode: 404, message: 'Image not found' })
        const changes = []
        const priorYear = prior.event_year === null ? null : Number(prior.event_year)
        if (priorYear !== year) {
            if (year !== null) await assertGalleryPhotosNotAttached(connection, [id])
            changes.push({ label: 'ปีแกลอรี่', before: prior.event_year, after: year })
        }
        const nextCaption = caption === undefined ? prior.caption : caption
        if ((prior.caption ?? null) !== (nextCaption ?? null)) changes.push({ label: 'คำบรรยาย' })
        if (!changes.length) return
        await connection.query('UPDATE gallery SET event_year = ?, caption = ? WHERE id = ?', [year, nextCaption, id])
        await writeAdminAudit(connection, actor, { action: 'gallery_updated', targetId: id, details: { changes } })
    })
    return { success: true }
})