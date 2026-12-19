import { withAdminAuditTransaction, writeAdminAudit } from '../../utils/adminAudit'
import type { ResultSetHeader } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400 })

  return withAdminAuditTransaction(db, async connection => {
    const [result] = await connection.query<ResultSetHeader>('DELETE FROM events WHERE id = ?', [id])
    if (!result.affectedRows) throw createError({ statusCode: 404, message: 'Event not found' })
    await writeAdminAudit(connection, actor, { action: 'event_deleted', targetId: id })
    return { message: 'Event deleted successfully' }
  })
})