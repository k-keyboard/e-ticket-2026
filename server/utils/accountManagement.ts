import { createError, type H3Event } from 'h3'
import { db } from './db'
import { requireAccountAdmin } from './accountAuth'
import { canManageAccount, canRemoveOwner } from '../../shared/accountPolicy'

// Lock all administrators in a deterministic order: concurrent demotions cannot
// each observe the other as the remaining active owner.
export const manageAccount = async (event: H3Event, targetId: number,
    action: (connection: any, target: any, actor: any, activeOwners: number) => Promise<any>) => {
    const identity = await requireAccountAdmin(event)
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [admins]: any = await connection.query("SELECT id, email, role, status, session_version FROM users WHERE role IN ('owner', 'staff') ORDER BY id FOR UPDATE")
        const actor = admins.find((row: any) => row.id === identity.id)
        if (!actor || actor.status !== 'active' || actor.session_version !== identity.session_version) throw createError({ statusCode: 403, message: 'สิทธิ์บัญชีเปลี่ยนแล้ว' })
        const [rows]: any = await connection.query('SELECT id, email, role, status FROM users WHERE id = ? FOR UPDATE', [targetId])
        const target = rows[0]
        if (!target) throw createError({ statusCode: 404, message: 'ไม่พบผู้ใช้' })
        if (!canManageAccount(actor, target)) throw createError({ statusCode: 403, message: 'Staff ไม่สามารถจัดการ Owner ได้' })
        const result = await action(connection, target, actor, admins.filter((row: any) => row.role === 'owner' && row.status === 'active').length)
        await connection.commit()
        return result
    } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
}
export const assertOwnerSurvives = (target: any, role: string, status: string, owners: number) => {
    if (!canRemoveOwner(target, role, status, owners)) throw createError({ statusCode: 409, message: 'ต้องมี Owner ที่ใช้งานได้อย่างน้อยหนึ่งคน' })
}
export const accountId = (value: unknown) => {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw createError({ statusCode: 400, message: 'รหัสผู้ใช้ไม่ถูกต้อง' })
    return Number(value)
}