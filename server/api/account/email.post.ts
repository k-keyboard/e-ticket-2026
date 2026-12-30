import bcrypt from 'bcryptjs'
import { writeAdminAudit } from '../../utils/adminAudit'
import { randomBytes } from 'node:crypto'
import { normalizeAccountEmail } from '../../../shared/accountPolicy'
import { requireAccountAdmin } from '../../utils/accountAuth'

export default defineEventHandler(async (event) => {
    const user = await requireAccountAdmin(event)
    await limitAccountAction(event, `email:${user.id}`)
    const body = await readBody(event)
    let email
    try { email = normalizeAccountEmail(body.email) } catch (error: any) { throw createError({ statusCode: 400, message: error.message }) }
    if (email === user.email.toLowerCase()) throw createError({ statusCode: 400, message: 'อีเมลใหม่ต้องไม่เหมือนเดิม' })
    if (typeof body.currentPassword !== 'string') throw createError({ statusCode: 400, message: 'กรุณาระบุรหัสผ่านปัจจุบัน' })
    const token = randomBytes(32).toString('hex')
    const tokenHash = accountHash(token)
    const site = accountSiteUrl()
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [rows]: any = await connection.query('SELECT email, password_hash, status, session_version FROM users WHERE id = ? FOR UPDATE', [user.id])
        if (!rows[0] || rows[0].status !== 'active' || rows[0].session_version !== user.session_version) throw createError({ statusCode: 401, message: 'กรุณาเข้าสู่ระบบใหม่' })
        if (!rows[0].password_hash || !await bcrypt.compare(body.currentPassword, rows[0].password_hash)) throw createError({ statusCode: 400, message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' })
        const [duplicates]: any = await connection.query('SELECT id FROM users WHERE email = ?', [email])
        if (duplicates.length) throw createError({ statusCode: 409, message: 'อีเมลนี้ถูกใช้งานแล้ว' })
        await connection.query(`INSERT INTO account_email_changes (user_id, token_hash, new_email, session_version, expires_at)
            VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR)) ON DUPLICATE KEY UPDATE
            token_hash = VALUES(token_hash), new_email = VALUES(new_email), session_version = VALUES(session_version), expires_at = VALUES(expires_at)`,
        [user.id, tokenHash, email, user.session_version])
        await writeAdminAudit(connection, user, { action: 'account_email_requested', targetId: user.id })
        await connection.commit()
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
    try {
        // Notify the old inbox first; if SMTP fails, invalidate this request.
        await sendAccountMail(user.email, 'Email Change Requested — Yi Peng Festival', `A request was made to change your account email to ${email}. If you did not make this request, please change your password or contact our support team. Your email will not change until confirmed.`)
        await sendAccountMail(email, 'Confirm Your New Email — Yi Peng Festival', `Please confirm your new email within 1 hour by opening the link below while signed in to your existing account:\n${site}/account/confirm-email#token=${token}`)
    } catch {
        await db.query('DELETE FROM account_email_changes WHERE user_id = ? AND token_hash = ?', [user.id, tokenHash])
        throw createError({ statusCode: 503, message: 'ส่งอีเมลไม่สำเร็จ บัญชียังใช้อีเมลเดิม กรุณาลองใหม่' })
    }
    return { success: true }
})