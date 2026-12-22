import type { RowDataPacket } from "mysql2"

export default defineEventHandler(async (event) => {
  await requireFaqAdmin(event)
  setResponseHeader(event, "Cache-Control", "no-store")
  const [rows] = await db.query<RowDataPacket[]>("SELECT id, question, answer, answer_format, sort_order, is_published, created_at, updated_at FROM faqs ORDER BY sort_order ASC, id ASC")
  return rows.map(row => ({ ...row, is_published: Boolean(row.is_published) }))
})
