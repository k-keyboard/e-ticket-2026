import { createError } from 'h3'

export const parseTicketMetadata = (metadata: Record<string, string | undefined> = {}) => {
    const eventCode = metadata.event_code?.trim()
    const ticketType = metadata.ticket_type?.trim()
    const year = metadata.event_year
    if (!eventCode || !/^[a-z0-9_-]{1,100}$/i.test(eventCode) ||
        !ticketType || !/^[a-z0-9_-]{1,100}$/i.test(ticketType) ||
        !year || !/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 9999) {
        throw createError({ statusCode: 409, message: 'Configure valid event_code, event_year and ticket_type product metadata before selling' })
    }
    return { event_code: eventCode, event_year: Number(year), ticket_type: ticketType }
}

export const escapeTicketHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]!))