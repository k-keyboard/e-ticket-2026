import { validateEventEdition } from '../../../../shared/eventEdition'
import { withAdminAuditTransaction, writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const body = await readBody(event)
    let data
    try { data = validateEventEdition(body) } catch (error: any) {
        throw createError({ statusCode: 400, message: error.message })
    }
    try {
        const id = await withAdminAuditTransaction(db, async connection => {
        const [result]: any = await connection.query(`INSERT INTO event_editions
            (name, event_code, event_year, starts_on, ends_on, status) VALUES (?, ?, ?, ?, ?, ?)`,
        [data.name, data.event_code, data.event_year, data.starts_on, data.ends_on, data.status])
        await writeAdminAudit(connection, actor, { action: 'edition_created', targetId: result.insertId })
        return result.insertId
        })
        setResponseStatus(event, 201)
        return { id }
    } catch (error: any) {
        if (error.code === 'ER_DUP_ENTRY') throw createError({ statusCode: 409, message: 'รหัสงานและปีนี้มีอยู่แล้ว' })
        throw error
    }
})