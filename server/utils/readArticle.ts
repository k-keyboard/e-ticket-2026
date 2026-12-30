import type { RowDataPacket } from 'mysql2/promise'
import type { H3Event } from 'h3'

export const articleIdParam = (event: H3Event) => {
    const id = Number(getRouterParam(event, 'id'))
    if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400, message: 'Invalid article ID' })
    return id
}

export async function readArticle(id: number, admin = false) {
    const query = 'SELECT id, title, content, meta_title, meta_description, status, created_at FROM articles WHERE id = ?'
    const [[article]] = await db.query<RowDataPacket[]>(admin ? query : `${query} AND status = 'published'`, [id])
    if (!article) throw createError({ statusCode: 404, message: 'ไม่พบบทความ' })
    const [images] = await db.query<RowDataPacket[]>('SELECT id, image_url AS url FROM article_images WHERE article_id = ?', [id])
    return { success: true, data: { ...article, images } }
}

export async function listArticles(limit: number, admin = false) {
    const query = `SELECT a.id, a.title, a.meta_description, a.status, a.created_at,
        (SELECT image_url FROM article_images WHERE article_id = a.id LIMIT 1) AS main_image FROM articles a`
    const [rows] = await db.query<RowDataPacket[]>(`${query}${admin ? '' : " WHERE a.status = 'published'"} ORDER BY a.created_at DESC LIMIT ?`, [limit])
    return rows.map(({ main_image, ...row }) => ({ ...row, images: main_image ? [{ image_url: main_image }] : [] }))
}