import type { RowDataPacket } from "mysql2"

export default defineEventHandler(async () => {
  const [rows] = await db.query<RowDataPacket[]>("SELECT id, question, answer, answer_format FROM faqs WHERE is_published = 1 ORDER BY sort_order ASC, id ASC")
  return rows
})
