import { randomBytes } from 'node:crypto'
import { createError, type H3Event } from 'h3'
import { db } from './db'
import { accountSiteUrl, sendAccountMail } from './accountMail'
import { limitAccountAction } from './accountSecurity'
import { manageAccount } from './accountManagement'
import { writeAdminAudit } from './adminAudit'
import type { AccountUser } from './accountAuth'
import { normalizeAccountEmail } from '../../shared/accountPolicy'

export const requestAccountReset = async (event: H3Event, input: unknown, admin = false) => {
    await limitAccountAction(event, admin ? 'admin-reset' : 'public-reset')
    let email
    try { email = normalizeAccountEmail(input) } catch { throw createError({ statusCode: 400, message: 'Invalid email' }) }
    const site = accountSiteUrl()
    const [rows]: any = await db.query('SELECT id FROM users WHERE email = ?', [email])
    const issue = async (connection: any, user: any, actor?: AccountUser) => {
        if (user.email !== email || !['active', 'pending'].includes(user.status)) return
        const token = randomBytes(32).toString('hex')
        await connection.query('DELETE FROM verification_tokens WHERE email = ?', [email])
        await connection.query('INSERT INTO verification_tokens (email, token, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))', [email, token])
        await sendAccountMail(email, 'Set Up Your Yi Peng Festival Password', `Open the link below within 1 hour to set or reset your password:\n${site}/setup-password?token=${token}`)
        if (actor) await writeAdminAudit(connection, actor, { action: 'user_reset_requested', targetId: user.id })
    }
    if (rows[0]) {
        if (admin) {
            await manageAccount(event, rows[0].id, issue)
        } else {
            const connection = await db.getConnection()
            try {
                await connection.beginTransaction()
                const [users]: any = await connection.query('SELECT id, status, email FROM users WHERE id = ? FOR UPDATE', [rows[0].id])
                if (users[0]?.email === email) await issue(connection, users[0])
                await connection.commit()
            } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
        }
    }
    return { success: true, message: 'If an eligible account exists, a reset link has been sent.' }
}