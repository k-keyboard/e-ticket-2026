import { createHash } from 'node:crypto'
import { createError, getRequestIP, type H3Event } from 'h3'
import { db } from './db'

export const accountHash = (value: string) => createHash('sha256').update(value).digest('hex')
export const limitAccountAction = async (event: H3Event, action: string) => {
    // Do not trust X-Forwarded-For. Configure trusted reverse proxy limits too.
    const bucket = accountHash(`${action}:${getRequestIP(event) || 'unknown'}`)
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        await connection.query(`INSERT INTO account_security_limits (bucket, attempts, resets_at)
            VALUES (?, 0, DATE_ADD(NOW(), INTERVAL 15 MINUTE))
            ON DUPLICATE KEY UPDATE bucket = VALUES(bucket)`, [bucket])
        const [rows]: any = await connection.query('SELECT attempts, resets_at <= NOW() AS expired FROM account_security_limits WHERE bucket = ? FOR UPDATE', [bucket])
        if (!rows[0].expired && rows[0].attempts >= 20) throw createError({ statusCode: 429, message: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาที' })
        await connection.query(`UPDATE account_security_limits SET attempts = ?,
            resets_at = IF(? = 1, DATE_ADD(NOW(), INTERVAL 15 MINUTE), resets_at) WHERE bucket = ?`,
        [rows[0].expired ? 1 : rows[0].attempts + 1, Number(rows[0].expired), bucket])
        await connection.commit()
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
}