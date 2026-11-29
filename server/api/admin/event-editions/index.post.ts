import { validateEventEdition } from '../../../../shared/eventEdition'

export default defineEventHandler(async (event) => {
    await requireFaqAdmin(event)
    const body = await readBody(event)
    let data
    try { data = validateEventEdition(body) } catch (error: any) {
        throw createError({ statusCode: 400, message: error.message })
    }
    try {
        const [result]: any = await db.query(`INSERT INTO event_editions
            (name, event_code, event_year, starts_on, ends_on, status) VALUES (?, ?, ?, ?, ?, ?)`,
        [data.name, data.event_code, data.event_year, data.starts_on, data.ends_on, data.status])
        setResponseStatus(event, 201)
        return { id: result.insertId }
    } catch (error: any) {
        if (error.code === 'ER_DUP_ENTRY') throw createError({ statusCode: 409, message: 'รหัสงานและปีนี้มีอยู่แล้ว' })
        throw error
    }
})