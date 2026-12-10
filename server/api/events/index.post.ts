import { withAdminAuditTransaction, writeAdminAudit } from '../../utils/adminAudit'
import type { ResultSetHeader } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const body = await readBody(event)
  const { event_time, title, description, sort_order } = body

  return withAdminAuditTransaction(db, async connection => {
    const [result] = await connection.query<ResultSetHeader>(
      'INSERT INTO events (event_time, title, description, sort_order) VALUES (?, ?, ?, ?)',
      [event_time, title, description, sort_order || 0]
    )
    await writeAdminAudit(connection, actor, { action: 'event_created', targetId: result.insertId })
    return { id: result.insertId, message: 'Event created successfully' }
  })
})