import { canManageAccount } from '../../../shared/accountPolicy'
import { writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    if (!['PUT', 'DELETE'].includes(event.method)) throw createError({ statusCode: 405 })
    const id = accountId(getRouterParam(event, 'id'))
    const body = event.method === 'PUT' ? await readBody(event) : null
    return manageAccount(event, id, async (connection, target, actor, owners) => {
        if (event.method === 'DELETE') {
            if (actor.id === target.id) throw createError({ statusCode: 409, message: 'ไม่สามารถลบบัญชีตัวเอง' })
            assertOwnerSurvives(target, target.role, 'deleted', owners)
            const [orders]: any = await connection.query('SELECT id FROM orders WHERE customer_user_id = ? LIMIT 1', [id])
            if (orders.length) throw createError({ statusCode: 409, message: 'บัญชีนี้มีคำสั่งซื้อ กรุณาระงับแทนการลบ' })
            await connection.query('DELETE FROM verification_tokens WHERE email = ?', [target.email])
            await connection.query('DELETE FROM account_email_changes WHERE user_id = ?', [id])
            await connection.query('DELETE FROM users WHERE id = ?', [id])
            await writeAdminAudit(connection, actor, { action: 'user_deleted', targetId: id })
            return { success: true }
        }
        if (body?.email !== undefined && body.email !== target.email) throw createError({ statusCode: 400, message: 'เปลี่ยนอีเมลผ่านหน้าข้อมูลส่วนตัวเท่านั้น' })
        if (typeof body?.role !== 'string' || !canManageAccount(actor, target, body.role)) throw createError({ statusCode: 403, message: 'ไม่มีสิทธิ์กำหนดบทบาทนี้' })
        assertOwnerSurvives(target, body.role, target.status, owners)
        if (target.role === body.role) return { success: true }
        await connection.query('UPDATE users SET role = ?, session_version = session_version + 1 WHERE id = ?', [body.role, id])
        await connection.query('DELETE FROM verification_tokens WHERE email = ?', [target.email])
        await connection.query('DELETE FROM account_email_changes WHERE user_id = ?', [id])
        await writeAdminAudit(connection, actor, { action: 'user_role_updated', targetId: id, details: { changes: [{ label: 'บทบาท', before: target.role, after: body.role }] } })
        return { success: true }
    })
})