import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = validateAnnouncementId(getRouterParam(event, 'id'))
    const body = await readBody(event)
    if (typeof body?.is_active !== 'boolean') {
        throw createError({ statusCode: 400, message: 'Invalid active status' })
    }
    return await withAdminAuditTransaction(db, async (connection) => {
        const [existing] = await connection.query<RowDataPacket[]>('SELECT is_active FROM announcements WHERE id = ? FOR UPDATE', [id])
        if (!existing[0]) throw createError({ statusCode: 404, message: 'Announcement not found' })
        const [result] = await connection.query<ResultSetHeader>(
            'UPDATE announcements SET is_active = ? WHERE id = ?',
            [body.is_active ? 1 : 0, id],
        )
        if (!result.affectedRows) throw createError({ statusCode: 404, message: 'Announcement not found' })
        await writeAdminAudit(connection, actor, {
            action: 'announcement_updated',
            targetId: id,
            details: { changes: [{ label: 'is_active', before: Boolean(existing[0].is_active) ? 1 : 0, after: body.is_active ? 1 : 0 }] },
        })
        return { id, is_active: body.is_active }
    })
})
