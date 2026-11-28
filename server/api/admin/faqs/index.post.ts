import type { ResultSetHeader } from "mysql2"

export default defineEventHandler(async (event) => {
  await requireFaqAdmin(event)
  const data = validateFaq(await readBody(event))
  const [result] = await db.query<ResultSetHeader>("INSERT INTO faqs (question, answer, sort_order, is_published) VALUES (?, ?, ?, ?)", [data.question, data.answer, data.sort_order, data.is_published])
  setResponseStatus(event, 201)
  return { success: true, id: result.insertId }
})
