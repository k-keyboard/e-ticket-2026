import { createError } from "h3"
import { FAQ_ANSWER_LIMIT, FAQ_ORDER_LIMIT, hasFaqAnswerText } from "../../shared/faqAnswer.ts"
import { websiteBlocks, websiteInline, type WebsiteBlock } from "../../shared/websiteMarkdown.ts"

export const validateFaq = (body: unknown, automaticOrder?: number) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw createError({ statusCode: 400, message: "Invalid FAQ data" })
  const input = body as Record<string, unknown>
  const question = typeof input.question === "string" ? input.question.trim() : ""
  const answer_format = input.answer_format === undefined ? "text" : input.answer_format
  if (answer_format !== "text" && answer_format !== "markdown") throw createError({ statusCode: 400, message: "Invalid answer format" })
  const answer = typeof input.answer === "string" ? (answer_format === "text" ? input.answer.trim() : input.answer) : ""
  if (!question || question.length > 500) throw createError({ statusCode: 400, message: "Question must contain 1–500 characters" })
  if (answer.length > FAQ_ANSWER_LIMIT || !hasFaqAnswerText(answer, answer_format)) throw createError({ statusCode: 400, message: "Answer must contain 1–10000 characters" })
  if (answer_format === "markdown") {
    const validateLinks = (blocks: WebsiteBlock[]) => blocks.forEach(block => {
      websiteInline(block.text, true, () => { throw createError({ statusCode: 400, message: "Invalid FAQ link" }) })
      validateLinks(block.children)
    })
    validateLinks(websiteBlocks(answer))
  }
  const sort_order = input.sort_order === undefined ? automaticOrder : input.sort_order
  if (typeof sort_order !== "number" || !Number.isInteger(sort_order) || sort_order < 0 || sort_order > FAQ_ORDER_LIMIT) throw createError({ statusCode: 400, message: "Invalid display order" })
  if (typeof input.is_published !== "boolean") throw createError({ statusCode: 400, message: "Invalid publication status" })
  return { question, answer, answer_format, sort_order, is_published: input.is_published }
}

export const validateFaqId = (value: unknown) => {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > 4294967295) throw createError({ statusCode: 400, message: "Invalid FAQ ID" })
  return Number(value)
}
