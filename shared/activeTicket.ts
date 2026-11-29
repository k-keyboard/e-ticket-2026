import { isEventDate } from './eventEdition.ts'

// Public sale/preview contract. Never infer an edition from the product name or
// substitute the currently selected edition for a ticket with unknown binding.
export const requireActiveTicketEvent = <T>(ticket: T): T => {
    if (ticket === null) return ticket
    const data = ticket as Record<string, unknown> | undefined
    const year = data?.event_year
    if (!data || !Number.isSafeInteger(data.event_edition_id) || Number(data.event_edition_id) < 1 ||
        typeof data.event_name !== 'string' || !data.event_name.trim() ||
        typeof year !== 'number' || !Number.isInteger(year) || year < 1900 || year > 9999 ||
        !isEventDate(data.event_starts_on) || !isEventDate(data.event_ends_on) ||
        data.event_ends_on < data.event_starts_on || Number(data.event_starts_on.slice(0, 4)) !== year) {
        throw new Error('ข้อมูลปีหรือวันจัดงานของตั๋วไม่ครบ กรุณาตรวจ API /api/tickets/active และโค้ดเซิร์ฟเวอร์ที่ deploy')
    }
    return ticket
}