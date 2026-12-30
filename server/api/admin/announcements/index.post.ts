import type { ResultSetHeader } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const data = validateAnnouncement(await readBody(event))
    return await withAdminAuditTransaction(db, async (connection) => {
        const [result] = await connection.query<ResultSetHeader>(`
            INSERT INTO announcements
                (title, body, body_format, image_filename, cta_label, cta_url, priority, is_active, starts_at, ends_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            data.title,
            data.body,
            data.body_format,
            data.image_filename,
            data.cta_label,
            data.cta_url,
            data.priority,
            data.is_active ? 1 : 0,
            data.starts_at,
            data.ends_at,
        ])
        await writeAdminAudit(connection, actor, { action: 'announcement_created', targetId: result.insertId })
        return {
            id: result.insertId,
            ...data,
            image_url: data.image_filename ? `/api/announcements/image/${data.image_filename}` : null,
        }
    })
})
