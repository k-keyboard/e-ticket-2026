import type { Pool, PoolConnection } from 'mysql2/promise'
import type { AuditEntry } from '../../shared/adminAudit'
import type { AccountUser } from './accountAuth'

export const writeAdminAudit = async (db: Pool | PoolConnection,
    actor: Pick<AccountUser, 'id' | 'email' | 'role'>, entry: AuditEntry) => {
    await db.query(`INSERT INTO admin_audit_logs
        (actor_id, actor_email, actor_role, action, target_id, details, editor_open_seconds, occurred_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`, [
        actor.id, actor.email, actor.role, entry.action,
        'targetId' in entry ? entry.targetId ?? null : null,
        'details' in entry && entry.details ? JSON.stringify(entry.details) : null,
        'editorOpenSeconds' in entry ? entry.editorOpenSeconds ?? null : null,
    ])
}

export const withAdminAuditTransaction = async <T>(pool: Pool, work: (connection: PoolConnection) => Promise<T>) => {
    const connection = await pool.getConnection()
    try {
        await connection.beginTransaction()
        const result = await work(connection)
        await connection.commit()
        return result
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
}