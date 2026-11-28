import type { ResultSetHeader, RowDataPacket } from 'mysql2'

export default defineEventHandler(async (event) => {
    await requireGalleryAdmin(event)
    const id = validateGalleryId(getRouterParam(event, 'id'))
    const body = await readBody(event)
    const year = validateGalleryYear(body?.event_year)
    await requireGalleryYear(year)
    const caption = validateGalleryCaption(body?.caption)
    const [rows] = await db.query<RowDataPacket[]>('SELECT id FROM gallery WHERE id = ?', [id])
    if (!rows.length) throw createError({ statusCode: 404, message: 'Image not found' })
    await db.query<ResultSetHeader>('UPDATE gallery SET event_year = ?, caption = ? WHERE id = ?', [year, caption, id])
    return { success: true }
})