import type { RowDataPacket } from "mysql2"
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const id = validateFaqId(getRouterParam(event, "id"))
  const data = validateFaq(await readBody(event))
  return withAdminAuditTransaction(db, async connection => {
    const [[prior]] = await connection.query<RowDataPacket[]>('SELECT question, answer, answer_format, sort_order, is_published FROM faqs WHERE id = ? FOR UPDATE', [id])
    if (!prior) throw createError({ statusCode: 404, message: 'FAQ not found' })
    const changes = (['question', 'answer', 'answer_format', 'sort_order', 'is_published'] as const)
      .filter(key => prior[key] !== (key === 'is_published' ? Number(data[key]) : data[key])).map(label => ({ label }))
    if (changes.length) {
      await connection.query('UPDATE faqs SET question = ?, answer = ?, answer_format = ?, sort_order = ?, is_published = ? WHERE id = ?', [data.question, data.answer, data.answer_format, data.sort_order, data.is_published, id])
      await writeAdminAudit(connection, actor, { action: 'faq_updated', targetId: id, details: { changes } })
    }
    return { success: true }
  })
})
