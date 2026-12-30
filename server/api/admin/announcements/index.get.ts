import type { RowDataPacket } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT id, title, body, body_format, image_filename, cta_label, cta_url, priority, is_active,
               DATE_FORMAT(starts_at, '%Y-%m-%d %H:%i:%s') AS starts_at,
               DATE_FORMAT(ends_at, '%Y-%m-%d %H:%i:%s') AS ends_at,
               created_at, updated_at
        FROM announcements
        ORDER BY FIELD(priority, 'urgent', 'normal'), is_active DESC, updated_at DESC, id DESC
    `)
    return rows.map(row => ({
        ...row,
        id: Number(row.id),
        is_active: Boolean(row.is_active),
        image_url: row.image_filename ? `/api/announcements/image/${row.image_filename}` : null,
    }))
})
