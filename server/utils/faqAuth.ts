import { createError, getHeader, type H3Event } from "h3"
import { db } from "./db"
import type { RowDataPacket } from "mysql2"

export const requireFaqAdmin = async (event: H3Event) => {
  const id = verifyFaqToken(getHeader(event, "authorization"), process.env.JWT_SECRET)
  const [rows] = await db.query<RowDataPacket[]>("SELECT id, role, status FROM users WHERE id = ? LIMIT 1", [id])
  const user = rows[0]
  if (!user || user.status !== "active" || !["owner", "staff"].includes(user.role)) throw createError({ statusCode: 403, message: "Administrator access required" })
  return user
}
