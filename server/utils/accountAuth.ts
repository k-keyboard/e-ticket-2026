import jwt from 'jsonwebtoken'
import { createError, getHeader, type H3Event } from 'h3'
import { db } from './db'

export const accountJwtSecret = () => {
    if (!process.env.JWT_SECRET) throw createError({ statusCode: 503, message: 'Authentication is not configured' })
    return process.env.JWT_SECRET
}
export const requireAccount = async (event: H3Event) => {
    if (event.context.account) return event.context.account as AccountUser
    const token = getHeader(event, 'authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1]
    if (!token) throw createError({ statusCode: 401, message: 'กรุณาเข้าสู่ระบบ' })
    let payload: jwt.JwtPayload
    try {
        const decoded = jwt.verify(token, accountJwtSecret(), { algorithms: ['HS256'] })
        if (typeof decoded === 'string' || !Number.isSafeInteger(decoded.id) || decoded.id <= 0 ||
            !Number.isInteger(decoded.session_version) || typeof decoded.exp !== 'number') throw new Error('Invalid session')
        payload = decoded
    } catch (error: any) {
        if (error.statusCode === 503) throw error
        throw createError({ statusCode: 401, message: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' })
    }
    const [rows]: any = await db.query('SELECT id, email, role, status, session_version FROM users WHERE id = ? LIMIT 1', [payload.id])
    const user = rows[0]
    if (!user || user.status !== 'active' || user.session_version !== payload.session_version) {
        throw createError({ statusCode: 401, message: 'เซสชันหมดอายุหรือบัญชีถูกระงับ กรุณาเข้าสู่ระบบใหม่' })
    }
    event.context.account = user
    return user as AccountUser
}
export type AccountUser = { id: number, email: string, role: string, status: string, session_version: number }
export const requireAccountAdmin = async (event: H3Event) => {
    const user = await requireAccount(event)
    if (!['owner', 'staff'].includes(user.role)) throw createError({ statusCode: 403, message: 'Administrator access required' })
    return user
}