import { writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const id = accountId(getRouterParam(event, 'id'))
    const { status } = await readBody(event)
    if (!['active', 'suspended'].includes(status)) throw createError({ statusCode: 400, message: 'สถานะไม่ถูกต้อง' })
    return manageAccount(event, id, async (connection, target, actor, owners) => {
        if (actor.id === target.id) throw createError({ statusCode: 409, message: 'ไม่สามารถระงับบัญชีตัวเอง' })
        assertOwnerSurvives(target, target.role, status, owners)
        if (target.status === status) return { success: true }
        await connection.query('UPDATE users SET status = ?, session_version = session_version + 1 WHERE id = ?', [status, id])
        await connection.query('DELETE FROM verification_tokens WHERE email = ?', [target.email])
        await connection.query('DELETE FROM account_email_changes WHERE user_id = ?', [id])
        await writeAdminAudit(connection, actor, { action: 'user_status_updated', targetId: id, details: { changes: [{ label: 'สถานะ', before: target.status, after: status }] } })
        return { success: true }
    })
})