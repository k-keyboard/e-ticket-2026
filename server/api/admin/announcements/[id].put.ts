import type { ResultSetHeader } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const id = validateAnnouncementId(getRouterParam(event, 'id'))
    const data = validateAnnouncement(await readBody(event))
    const [result] = await db.query<ResultSetHeader>(`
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
    return {
        id,
        ...data,
        image_url: data.image_filename ? `/api/announcements/image/${data.image_filename}` : null,
    }
})
