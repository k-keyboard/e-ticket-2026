import { createError } from "h3"
import { FAQ_ANSWER_LIMIT, hasFaqAnswerText } from "../../shared/faqAnswer.ts"

export const validateFaq = (body: unknown) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw createError({ statusCode: 400, message: "Invalid FAQ data" })
  const input = body as Record<string, unknown>
  const question = typeof input.question === "string" ? input.question.trim() : ""
  const answer_format = input.answer_format === undefined ? "text" : input.answer_format
  if (answer_format !== "text" && answer_format !== "markdown") throw createError({ statusCode: 400, message: "Invalid answer format" })
  const answer = typeof input.answer === "string" ? (answer_format === "text" ? input.answer.trim() : input.answer) : ""
  if (!question || question.length > 500) throw createError({ statusCode: 400, message: "Question must contain 1–500 characters" })
  if (answer.length > FAQ_ANSWER_LIMIT || !hasFaqAnswerText(answer, answer_format)) throw createError({ statusCode: 400, message: "Answer must contain 1–10000 characters" })
  if (typeof input.sort_order !== "number" || !Number.isInteger(input.sort_order) || input.sort_order < 0 || input.sort_order > 1000000) throw createError({ statusCode: 400, message: "Invalid display order" })
  if (typeof input.is_published !== "boolean") throw createError({ statusCode: 400, message: "Invalid publication status" })
  return { question, answer, answer_format, sort_order: input.sort_order, is_published: input.is_published }
}

export const validateFaqId = (value: unknown) => {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > 4294967295) throw createError({ statusCode: 400, message: "Invalid FAQ ID" })
  return Number(value)
}
