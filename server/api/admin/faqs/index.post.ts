import type { ResultSetHeader } from "mysql2"
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const data = validateFaq(await readBody(event))
  const id = await withAdminAuditTransaction(db, async connection => {
    const [result] = await connection.query<ResultSetHeader>("INSERT INTO faqs (question, answer, answer_format, sort_order, is_published) VALUES (?, ?, ?, ?, ?)", [data.question, data.answer, data.answer_format, data.sort_order, data.is_published])
    await writeAdminAudit(connection, actor, { action: 'faq_created', targetId: result.insertId })
    return result.insertId
  })
  setResponseStatus(event, 201)
  return { success: true, id }
})
