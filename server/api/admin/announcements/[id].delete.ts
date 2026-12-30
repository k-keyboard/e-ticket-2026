import type { ResultSetHeader } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const id = validateAnnouncementId(getRouterParam(event, 'id'))
    const [result] = await db.query<ResultSetHeader>('DELETE FROM announcements WHERE id = ?', [id])
    if (!result.affectedRows) throw createError({ statusCode: 404, message: 'Announcement not found' })
    return { success: true }
})
