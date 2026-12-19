import { requireAccountAdmin } from '../../utils/accountAuth'
import { writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    await writeAdminAudit(db, actor, { action: 'logout' })
    return { success: true }
})