import bcrypt from 'bcryptjs'
import { validateAccountPassword } from '../../../shared/accountPolicy'

export default defineEventHandler(async (event) => {
    await limitAccountAction(event, 'setup-password')
    const body = await readBody(event)
    let password
    try { password = validateAccountPassword(body.password) } catch {
        throw createError({ statusCode: 400, message: 'Password must be at least 12 characters and no more than 72 bytes.' })
    }
    if (typeof body.token !== 'string' || !/^[a-zA-Z0-9]{64}$/.test(body.token)) throw createError({ statusCode: 400, message: 'Invalid token' })
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [lookup]: any = await connection.query('SELECT email FROM verification_tokens WHERE token = ? AND expires_at > NOW()', [body.token])
        if (!lookup.length) throw createError({ statusCode: 400, message: 'Invalid or expired token' })
        const [users]: any = await connection.query('SELECT id, status FROM users WHERE email = ? FOR UPDATE', [lookup[0].email])
        const user = users[0]
        if (!user || !['pending', 'active'].includes(user.status)) throw createError({ statusCode: 400, message: 'Account unavailable' })
        const [tokens]: any = await connection.query('SELECT email FROM verification_tokens WHERE token = ? AND expires_at > NOW() FOR UPDATE', [body.token])
        if (!tokens.length) throw createError({ statusCode: 400, message: 'Invalid or expired token' })
        await connection.query('UPDATE users SET password_hash = ?, status = "active", session_version = session_version + 1 WHERE id = ?', [await bcrypt.hash(password, 12), user.id])
        await connection.query('DELETE FROM verification_tokens WHERE email = ?', [lookup[0].email])
        await connection.query('DELETE FROM account_email_changes WHERE user_id = ?', [user.id])
        await connection.commit()
        return { status: 'success' }
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
})