import { createError } from 'h3'

type EditionReadStage = 'editions' | 'settings' | 'tickets'

// Return actionable diagnostics, never raw SQL, database names or connection details.
export const eventEditionReadError = (error: unknown, stage: EditionReadStage) => {
    const code = (error as { code?: string })?.code
    const table = { editions: 'event_editions', settings: 'event_sales_settings', tickets: 'tickets' }[stage]
    if (code === 'ER_NO_SUCH_TABLE') {
        return createError({ statusCode: 503, message: `ไม่พบตาราง ${table} ในฐานข้อมูลที่เว็บไซต์เชื่อมต่อ กรุณาตรวจ migration และฐานข้อมูลที่ใช้งาน`,
            data: { reason: 'EVENT_TABLE_MISSING', table } })
    }
    if (code === 'ER_BAD_FIELD_ERROR') {
        const message = (error as { message?: string }).message || ''
        const column = message.match(/Unknown column '([^']+)'/)?.[1]
        const allowedColumns = ['event_edition_id', 'ticket_type', 'event_code', 'event_year', 'starts_on', 'ends_on', 'status', 'name', 'id', 'deleted_at']
        const knownColumn = column && allowedColumns.includes(column) ? column : null
        return createError({ statusCode: 503, message: `โครงสร้างตาราง ${table} ยังไม่ครบ${knownColumn ? `: ไม่พบคอลัมน์ ${knownColumn}` : ''} กรุณาตรวจ migration ทั้งสองไฟล์ก่อนใช้งาน`,
            data: { reason: 'EVENT_COLUMN_MISSING', table, column: knownColumn } })
    }
    return createError({ statusCode: 503, message: 'อ่านข้อมูลงานไม่สำเร็จ กรุณาให้ผู้ดูแลตรวจการเชื่อมต่อฐานข้อมูลและ server log',
        data: { reason: 'EVENT_READ_FAILED', stage } })
}