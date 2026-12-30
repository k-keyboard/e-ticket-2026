import type { ResultSetHeader, RowDataPacket } from "mysql2"
import { nextFaqOrder } from '../../../../shared/faqAnswer'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const body = await readBody(event)
  const data = validateFaq(body, 1)
  const id = await withAdminAuditTransaction(db, async connection => {
    if (body.sort_order === undefined) {
      const [[highest]] = await connection.query<RowDataPacket[]>('SELECT sort_order FROM faqs ORDER BY sort_order DESC, id DESC LIMIT 1 FOR UPDATE')
      data.sort_order = validateFaq(body, nextFaqOrder(highest?.sort_order ?? null)).sort_order
    }
    const [result] = await connection.query<ResultSetHeader>("INSERT INTO faqs (question, answer, answer_format, sort_order, is_published) VALUES (?, ?, ?, ?, ?)", [data.question, data.answer, data.answer_format, data.sort_order, data.is_published])
    await writeAdminAudit(connection, actor, { action: 'faq_created', targetId: result.insertId })
    return result.insertId
  })
  setResponseStatus(event, 201)
  return { success: true, id }
})
