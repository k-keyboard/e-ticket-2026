import type { RowDataPacket } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../../utils/adminAudit'

export default defineEventHandler(async event => {
    const actor = await requireAccountAdmin(event)
    const id = validateFaqId(getRouterParam(event, 'id'))
    const published = (await readBody(event))?.is_published
    if (typeof published !== 'boolean') throw createError({ statusCode: 400, message: 'Invalid publication status' })
    return withAdminAuditTransaction(db, async connection => {
        const [[prior]] = await connection.query<RowDataPacket[]>('SELECT is_published FROM faqs WHERE id = ? FOR UPDATE', [id])
        if (!prior) throw createError({ statusCode: 404, message: 'FAQ not found' })
        if (Boolean(prior.is_published) !== published) {
            await connection.query('UPDATE faqs SET is_published = ? WHERE id = ?', [published, id])
            await writeAdminAudit(connection, actor, { action: 'faq_updated', targetId: id, details: { changes: [{ label: 'is_published' }] } })
        }
        return { is_published: published }
    })
})