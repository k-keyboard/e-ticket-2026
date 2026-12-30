export const ANNOUNCEMENT_BODY_LIMIT = 10000

export const isSafeAnnouncementUrl = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed) return false
    if (trimmed.startsWith('/')) return !trimmed.startsWith('//') && !/[\s\\]/.test(trimmed)
    if (trimmed.startsWith('#')) return !/\s/.test(trimmed)
    try {
        const parsed = new URL(trimmed)
        return parsed.protocol === 'https:' || parsed.protocol === 'http:'
    } catch {
        return false
    }
}

export const isValidAnnouncementImageFilename = (value: unknown): value is string =>
    typeof value === 'string' && /^[a-f0-9-]{36}\.(?:jpg|jpeg|png|webp|gif)$/i.test(value)

export const getBangkokDateKey = (date = new Date()) =>
    new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date)

export const announcementStorageVersion = (item: { id: number, updated_at?: string | null }) =>
    `${item.id}:${item.updated_at || 'v1'}`
