import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = validateAnnouncementId(getRouterParam(event, 'id'))
    const data = validateAnnouncement(await readBody(event))
    return await withAdminAuditTransaction(db, async (connection) => {
        const [existing] = await connection.query<RowDataPacket[]>(`
            SELECT title, body, body_format, image_filename, cta_label, cta_url, priority, is_active,
                   DATE_FORMAT(starts_at, '%Y-%m-%d %H:%i:%s') AS starts_at,
                   DATE_FORMAT(ends_at, '%Y-%m-%d %H:%i:%s') AS ends_at
            FROM announcements WHERE id = ? FOR UPDATE
        `, [id])
        const before = existing[0]
        if (!before) throw createError({ statusCode: 404, message: 'Announcement not found' })
        const [result] = await connection.query<ResultSetHeader>(`
            UPDATE announcements
            SET title = ?, body = ?, body_format = ?, image_filename = ?, cta_label = ?, cta_url = ?,
                priority = ?, is_active = ?, starts_at = ?, ends_at = ?
            WHERE id = ?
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
            id,
        ])
        if (!result.affectedRows) throw createError({ statusCode: 404, message: 'Announcement not found' })
        const keys = ['title', 'body', 'body_format', 'image_filename', 'cta_label', 'cta_url', 'priority', 'starts_at', 'ends_at'] as const
        const changes: { label: string, before?: string | number | null, after?: string | number | null }[] = keys
            .filter(key => (before[key] ?? null) !== (data[key] ?? null))
            .map(key => ({ label: key }))
        if (Boolean(before.is_active) !== data.is_active) {
            changes.push({ label: 'is_active', before: Boolean(before.is_active) ? 1 : 0, after: data.is_active ? 1 : 0 })
        }
        await writeAdminAudit(connection, actor, { action: 'announcement_updated', targetId: id, details: { changes } })
        return {
            id,
            ...data,
            image_url: data.image_filename ? `/api/announcements/image/${data.image_filename}` : null,
        }
    })
})
