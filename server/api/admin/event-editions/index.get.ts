import { eventEditionReadError } from '../../../utils/eventEditionDiagnostics'

export default defineEventHandler(async (event) => {
    await requireFaqAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    let stage: 'editions' | 'settings' | 'tickets' = 'editions'
    let result
    try {
        const [editions] = await db.query(`SELECT id, name, event_code, event_year,
            DATE_FORMAT(starts_on, '%Y-%m-%d') AS starts_on,
            DATE_FORMAT(ends_on, '%Y-%m-%d') AS ends_on, status FROM event_editions ORDER BY event_year DESC, id DESC`)
        stage = 'settings'
        const [settings]: any = await db.query('SELECT event_edition_id FROM event_sales_settings WHERE id = 1')
        stage = 'tickets'
        const [tickets] = await db.query('SELECT id, name, event_edition_id, ticket_type FROM tickets WHERE deleted_at IS NULL AND stripe_missing_at IS NULL ORDER BY id DESC')
        result = { editions, tickets, settings }
    } catch (error) {
        console.error('Event edition read failed', { stage, code: (error as { code?: string })?.code || 'UNKNOWN' })
        throw eventEditionReadError(error, stage)
    }
    if (!result.settings.length) {
        throw createError({ statusCode: 503, message: 'ไม่พบแถวตั้งค่า id = 1 ใน event_sales_settings กรุณาตรวจขั้นตอน INSERT ของ migration ปีงาน',
            data: { reason: 'EVENT_SETTINGS_MISSING' } })
    }
    return { editions: result.editions, tickets: result.tickets, selected_id: result.settings[0].event_edition_id ?? null }
})