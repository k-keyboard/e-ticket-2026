import { createError } from "h3"

export const validateFaq = (body: unknown) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw createError({ statusCode: 400, message: "Invalid FAQ data" })
  const input = body as Record<string, unknown>
  const question = typeof input.question === "string" ? input.question.trim() : ""
  const answer = typeof input.answer === "string" ? input.answer.trim() : ""
  if (!question || question.length > 500) throw createError({ statusCode: 400, message: "Question must contain 1–500 characters" })
  if (!answer || answer.length > 10000) throw createError({ statusCode: 400, message: "Answer must contain 1–10000 characters" })
  if (typeof input.sort_order !== "number" || !Number.isInteger(input.sort_order) || input.sort_order < 0 || input.sort_order > 1000000) throw createError({ statusCode: 400, message: "Invalid display order" })
  if (typeof input.is_published !== "boolean") throw createError({ statusCode: 400, message: "Invalid publication status" })
  return { question, answer, sort_order: input.sort_order, is_published: input.is_published }
}

export const validateFaqId = (value: unknown) => {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > 4294967295) throw createError({ statusCode: 400, message: "Invalid FAQ ID" })
  return Number(value)
}
