import type { RowDataPacket } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../../utils/adminAudit'
import { articleIdParam } from '../../../../utils/readArticle'

export default defineEventHandler(async event => {
    const actor = await requireAccountAdmin(event)
    const id = articleIdParam(event)
    const status = (await readBody(event))?.status
    if (status !== 'draft' && status !== 'published') throw createError({ statusCode: 400, message: 'Invalid article status' })
    return withAdminAuditTransaction(db, async connection => {
        const [[prior]] = await connection.query<RowDataPacket[]>('SELECT status, title FROM articles WHERE id = ? FOR UPDATE', [id])
        if (!prior) throw createError({ statusCode: 404, message: 'Article not found' })
        if (prior.status !== status) {
            await connection.query('UPDATE articles SET status = ? WHERE id = ?', [status, id])
            await writeAdminAudit(connection, actor, { action: 'article_updated', targetId: id, details: { title: prior.title.slice(0, 255), fields: ['status'] } })
        }
        return { status }
    })
})