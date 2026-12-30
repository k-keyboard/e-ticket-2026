import type { RowDataPacket } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT id, title, body, body_format, image_filename, cta_label, cta_url, priority,
               DATE_FORMAT(starts_at, '%Y-%m-%d %H:%i:%s') AS starts_at,
               DATE_FORMAT(ends_at, '%Y-%m-%d %H:%i:%s') AS ends_at,
               DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at,
               DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updated_at
        FROM announcements
        WHERE is_active = 1
          AND (starts_at IS NULL OR starts_at <= NOW())
          AND (ends_at IS NULL OR ends_at >= NOW())
        ORDER BY FIELD(priority, 'urgent', 'normal'), created_at ASC, id ASC
    `)
    return rows.map(row => ({
        id: Number(row.id),
        title: row.title as string,
        body: row.body as string,
        body_format: row.body_format as 'text' | 'markdown',
        image_url: row.image_filename ? `/api/announcements/image/${row.image_filename}` : null,
        cta_label: (row.cta_label as string | null) ?? null,
        cta_url: (row.cta_url as string | null) ?? null,
        priority: row.priority as 'normal' | 'urgent',
        starts_at: (row.starts_at as string | null) ?? null,
        ends_at: (row.ends_at as string | null) ?? null,
        created_at: row.created_at as string,
        updated_at: row.updated_at as string,
    }))
})
