import { requireAccountAdmin } from '../../../utils/accountAuth'
import { writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const user = await requireAccountAdmin(event)
    await limitAccountAction(event, `email-confirm:${user.id}`)
    const { token } = await readBody(event)
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw createError({ statusCode: 400, message: 'ลิงก์ไม่ถูกต้อง' })
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [users]: any = await connection.query('SELECT email, status, session_version FROM users WHERE id = ? FOR UPDATE', [user.id])
        if (!users[0] || users[0].status !== 'active' || users[0].session_version !== user.session_version) throw createError({ statusCode: 401, message: 'กรุณาเข้าสู่ระบบใหม่' })
        const [changes]: any = await connection.query('SELECT new_email, session_version FROM account_email_changes WHERE user_id = ? AND token_hash = ? AND expires_at > NOW() FOR UPDATE', [user.id, accountHash(token)])
        const change = changes[0]
        if (!change || change.session_version !== user.session_version) throw createError({ statusCode: 400, message: 'ลิงก์หมดอายุหรือถูกใช้งานแล้ว' })
        await connection.query('UPDATE users SET email = ?, session_version = session_version + 1 WHERE id = ?', [change.new_email, user.id])
        // Clear tokens for both addresses so tokens issued before ownership changed
        // cannot be used to take over the renamed account.
        await connection.query('DELETE FROM verification_tokens WHERE email IN (?, ?)', [users[0].email, change.new_email])
        await connection.query('DELETE FROM account_email_changes WHERE user_id = ?', [user.id])
        await writeAdminAudit(connection, user, { action: 'account_email_updated', targetId: user.id })
        await connection.commit()
        return { success: true, requiresLogin: true }
    } catch (error: any) {
        await connection.rollback()
        if (error.code === 'ER_DUP_ENTRY') throw createError({ statusCode: 409, message: 'อีเมลนี้ถูกใช้งานแล้ว' })
        throw error
    } finally { connection.release() }
})