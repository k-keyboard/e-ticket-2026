import type { ResultSetHeader } from "mysql2"
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const id = validateFaqId(getRouterParam(event, "id"))
  return withAdminAuditTransaction(db, async connection => {
    const [result] = await connection.query<ResultSetHeader>("DELETE FROM faqs WHERE id = ?", [id])
    if (!result.affectedRows) throw createError({ statusCode: 404, message: "FAQ not found" })
    await writeAdminAudit(connection, actor, { action: 'faq_deleted', targetId: id })
    return { success: true }
  })
})
