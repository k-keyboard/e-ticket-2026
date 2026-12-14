import type { RowDataPacket } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'
import { assertGalleryPhotosNotAttached } from '../../../utils/venuePhotos'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const body = await readBody(event)
    const ids = validateGalleryIds(body?.ids)
    const year = validateGalleryEditYear(body?.event_year)
    if (year !== null) await requireGalleryYear(year)
    await withAdminAuditTransaction(db, async connection => {
        const placeholders = ids.map(() => '?').join(',')
        const [rows] = await connection.query<RowDataPacket[]>(`SELECT id, event_year FROM gallery WHERE id IN (${placeholders}) FOR UPDATE`, ids)
        const changed = rows.filter(row => (row.event_year === null ? null : Number(row.event_year)) !== year)
        if (!changed.length) return
        if (year !== null) await assertGalleryPhotosNotAttached(connection, changed.map(row => Number(row.id)))
        await connection.query(`UPDATE gallery SET event_year = ? WHERE id IN (${changed.map(() => '?').join(',')})`, [year, ...changed.map(row => row.id)])
        for (const row of changed) await writeAdminAudit(connection, actor, { action: 'gallery_updated', targetId: row.id,
            details: { changes: [{ label: 'ปีแกลอรี่', before: row.event_year, after: year }] } })
    })
    return { success: true }
})