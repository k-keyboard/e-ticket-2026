import type { ResultSetHeader } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = validateAnnouncementId(getRouterParam(event, 'id'))
    return await withAdminAuditTransaction(db, async (connection) => {
        const [result] = await connection.query<ResultSetHeader>('DELETE FROM announcements WHERE id = ?', [id])
        if (!result.affectedRows) throw createError({ statusCode: 404, message: 'Announcement not found' })
        await writeAdminAudit(connection, actor, { action: 'announcement_deleted', targetId: id })
        return { success: true }
    })
})
