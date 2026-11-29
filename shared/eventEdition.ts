export const isEventDate = (value: unknown): value is string => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
    const date = new Date(`${value}T00:00:00.000Z`)
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const validateEventEdition = (input: any) => {
    const name = typeof input?.name === 'string' ? input.name.trim() : ''
    const code = typeof input?.event_code === 'string' ? input.event_code.trim() : ''
    const year = input?.event_year
    if (!name || name.length > 255 || !/^[a-z0-9_-]{1,100}$/i.test(code) ||
        !Number.isInteger(year) || year < 1900 || year > 9999) throw new Error('กรุณาระบุชื่องาน รหัสงาน และปี ค.ศ. ให้ถูกต้อง')
    if (!['draft', 'published', 'closed'].includes(input?.status)) throw new Error('สถานะงานไม่ถูกต้อง')
    const start = input.starts_on || null
    const end = input.ends_on || null
    if ((start !== null && !isEventDate(start)) || (end !== null && !isEventDate(end)) ||
        Boolean(start) !== Boolean(end) || (start && end && end < start)) throw new Error('กรุณาระบุวันเริ่มและวันสิ้นสุดให้ถูกต้อง')
    if (start && Number(start.slice(0, 4)) !== year) throw new Error('ปีงานต้องตรงกับปีของวันเริ่มงาน')
    if (input.status === 'published' && (!start || !end)) throw new Error('ต้องกำหนดวันจัดงานก่อนเผยแพร่หรือเปิดขาย')
    return { name, event_code: code, event_year: year, starts_on: start, ends_on: end, status: input.status }
}

// Calendar dates, not timestamps: UTC formatting avoids browser/server timezone shifts.
export const formatEventDates = (start?: string | null, end?: string | null) => {
    if (!isEventDate(start) || !isEventDate(end)) return 'Dates to be announced'
    const format = (value: string) => new Intl.DateTimeFormat('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00.000Z`))
    return start === end ? format(start) : `${format(start)} – ${format(end)}`
}

// Purchased tickets must never fall back to the event currently on sale.
export const describePurchasedEvent = (snapshot: {
    event_name_snapshot?: unknown, event_year?: unknown,
    event_starts_on?: unknown, event_ends_on?: unknown,
} | null | undefined) => {
    const name = typeof snapshot?.event_name_snapshot === 'string' ? snapshot.event_name_snapshot.trim() : ''
    const rawYear = snapshot?.event_year
    const year = typeof rawYear === 'number' ? rawYear
        : typeof rawYear === 'string' && /^\d{4}$/.test(rawYear) ? Number(rawYear) : null
    const validYear = year !== null && Number.isInteger(year) && year >= 1900 && year <= 9999 ? year : null
    const start = snapshot?.event_starts_on
    const end = snapshot?.event_ends_on
    const hasDates = isEventDate(start) && isEventDate(end) && end >= start &&
        (validYear === null || Number(start.slice(0, 4)) === validYear)
    return {
        name: name || 'Event name unavailable',
        year: validYear,
        dates: hasDates ? formatEventDates(start, end) : 'Event dates unavailable — please contact support',
    }
}

export const parseEventSnapshot = (metadata: Record<string, string | undefined>) => {
    if (!metadata.event_edition_id || !/^[1-9]\d*$/.test(metadata.event_edition_id) ||
        !Number.isSafeInteger(Number(metadata.event_edition_id))) throw new Error('Missing event edition snapshot')
    const edition = validateEventEdition({ name: metadata.event_name, event_code: metadata.event_code,
        event_year: Number(metadata.event_year), starts_on: metadata.event_starts_on,
        ends_on: metadata.event_ends_on, status: 'published' })
    return { ...edition, id: Number(metadata.event_edition_id) }
}