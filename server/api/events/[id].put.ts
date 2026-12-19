import { withAdminAuditTransaction, writeAdminAudit } from '../../utils/adminAudit'
import type { RowDataPacket } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
  const actor = await requireAccountAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400 })
  const body = await readBody(event)
  const { event_time, title, description, sort_order } = body

  return withAdminAuditTransaction(db, async connection => {
    const [[prior]] = await connection.query<RowDataPacket[]>('SELECT event_time, title, description, sort_order FROM events WHERE id = ? FOR UPDATE', [id])
    if (!prior) throw createError({ statusCode: 404, message: 'Event not found' })
    const changes = Object.entries({ event_time, title, description, sort_order }).filter(([key, value]) => {
      if (key === 'event_time') return String(prior[key]) !== String(value).replace(/^(\d{2}:\d{2})$/, '$1:00')
      return String(prior[key] ?? '') !== String(value ?? '')
    }).map(([label]) => ({ label }))
    if (!changes.length) return { message: 'Event updated successfully' }
    await connection.query(
      'UPDATE events SET event_time = ?, title = ?, description = ?, sort_order = ? WHERE id = ?',
      [event_time, title, description, sort_order, id]
    )
    await writeAdminAudit(connection, actor, { action: 'event_updated', targetId: id, details: { changes } })
    return { message: 'Event updated successfully' }
  })
})