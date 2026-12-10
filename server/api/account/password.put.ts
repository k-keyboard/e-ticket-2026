import bcrypt from 'bcryptjs'
import { writeAdminAudit } from '../../utils/adminAudit'
import { validateAccountPassword } from '../../../shared/accountPolicy'

export default defineEventHandler(async (event) => {
    const user = await requireAccount(event)
    await limitAccountAction(event, `password:${user.id}`)
    const body = await readBody(event)
    let password
    try { password = validateAccountPassword(body.newPassword) } catch (error: any) { throw createError({ statusCode: 400, message: error.message }) }
    if (typeof body.currentPassword !== 'string') throw createError({ statusCode: 400, message: 'กรุณาระบุรหัสผ่านปัจจุบัน' })
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [rows]: any = await connection.query('SELECT password_hash, email, status, session_version FROM users WHERE id = ? FOR UPDATE', [user.id])
        if (!rows[0] || rows[0].status !== 'active' || rows[0].session_version !== user.session_version) throw createError({ statusCode: 401, message: 'กรุณาเข้าสู่ระบบใหม่' })
        if (!rows[0].password_hash || !await bcrypt.compare(body.currentPassword, rows[0].password_hash)) throw createError({ statusCode: 400, message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง', data: { code: 'INCORRECT_CURRENT_PASSWORD' } })
        if (await bcrypt.compare(password, rows[0].password_hash)) throw createError({ statusCode: 400, message: 'กรุณาใช้รหัสผ่านใหม่ที่ไม่เหมือนเดิม', data: { code: 'PASSWORD_UNCHANGED' } })
        await connection.query('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?', [await bcrypt.hash(password, 12), user.id])
        await connection.query('DELETE FROM verification_tokens WHERE email = ?', [rows[0].email])
        await connection.query('DELETE FROM account_email_changes WHERE user_id = ?', [user.id])
        if (['owner', 'staff'].includes(user.role)) await writeAdminAudit(connection, user, { action: 'account_password_updated', targetId: user.id })
        await connection.commit()
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
    return { success: true, requiresLogin: true }
})