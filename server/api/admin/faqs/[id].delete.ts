import type { ResultSetHeader } from "mysql2"

export default defineEventHandler(async (event) => {
  await requireFaqAdmin(event)
  const id = validateFaqId(getRouterParam(event, "id"))
  const [result] = await db.query<ResultSetHeader>("DELETE FROM faqs WHERE id = ?", [id])
  if (!result.affectedRows) throw createError({ statusCode: 404, message: "FAQ not found" })
  return { success: true }
})
