import type { ResultSetHeader } from "mysql2"

export default defineEventHandler(async (event) => {
  await requireFaqAdmin(event)
  const id = validateFaqId(getRouterParam(event, "id"))
  const data = validateFaq(await readBody(event))
  const [result] = await db.query<ResultSetHeader>("UPDATE faqs SET question = ?, answer = ?, sort_order = ?, is_published = ? WHERE id = ?", [data.question, data.answer, data.sort_order, data.is_published, id])
  if (!result.affectedRows) throw createError({ statusCode: 404, message: "FAQ not found" })
  return { success: true }
})
