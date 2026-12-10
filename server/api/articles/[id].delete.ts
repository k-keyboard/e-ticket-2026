import type { RowDataPacket } from 'mysql2/promise'
import { writeAdminAudit, withAdminAuditTransaction } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = Number(getRouterParam(event, 'id'))
    if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400, message: 'Invalid article ID' })

    return withAdminAuditTransaction(db, async (connection) => {
        const [articles] = await connection.query<RowDataPacket[]>('SELECT title FROM articles WHERE id = ? FOR UPDATE', [id])
        if (!articles[0]) throw createError({ statusCode: 404, message: 'Article not found' })
        await connection.query('DELETE FROM article_images WHERE article_id = ?', [id])
        await connection.query('DELETE FROM articles WHERE id = ?', [id])
        await writeAdminAudit(connection, actor, {
            action: 'article_deleted', targetId: id, details: { title: String(articles[0].title).slice(0, 255), fields: [] },
        })
        return { success: true }
    })
})