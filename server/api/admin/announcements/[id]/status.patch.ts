import type { ResultSetHeader } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const id = validateAnnouncementId(getRouterParam(event, 'id'))
    const body = await readBody(event)
    if (typeof body?.is_active !== 'boolean') {
        throw createError({ statusCode: 400, message: 'Invalid active status' })
    }
    const [result] = await db.query<ResultSetHeader>(
        'UPDATE announcements SET is_active = ? WHERE id = ?',
        [body.is_active ? 1 : 0, id],
    )
    if (!result.affectedRows) throw createError({ statusCode: 404, message: 'Announcement not found' })
    return { id, is_active: body.is_active }
})
