import jwt from "jsonwebtoken"
import { createError } from "h3"

export const verifyFaqToken = (authorization: string | undefined, secret: string | undefined) => {
  if (!secret) throw createError({ statusCode: 503, message: "Authentication is not configured" })
  const token = authorization?.match(/^Bearer ([^ ]+)$/i)?.[1]
  if (!token) throw createError({ statusCode: 401, message: "Please sign in" })
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] })
    if (typeof payload === "string" || !Number.isSafeInteger(payload.id) || payload.id <= 0 || typeof payload.exp !== "number") throw new Error("Invalid identity")
    return payload.id as number
  } catch {
    throw createError({ statusCode: 401, message: "Invalid or expired session" })
  }
}
