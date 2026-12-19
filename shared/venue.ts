export const MAX_VENUE_PHOTOS = 12
export const MAX_VENUE_PHOTO_LABEL = 255

export const validateVenuePhotos = (value: unknown) => {
    if (!Array.isArray(value) || value.length > MAX_VENUE_PHOTOS) {
        throw new Error(`แนบรูปได้สูงสุด ${MAX_VENUE_PHOTOS} รูป`)
    }
    const seen = new Set<number>()
    return value.map(item => {
        const id: unknown = item?.id
        const label: unknown = item?.label
        if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || seen.has(id)) {
            throw new Error('รายการรูปไม่ถูกต้องหรือมีรูปซ้ำ')
        }
        if (typeof label !== 'string' || label.length > MAX_VENUE_PHOTO_LABEL) {
            throw new Error(`ชื่อกำกับรูปต้องเป็นข้อความไม่เกิน ${MAX_VENUE_PHOTO_LABEL} ตัวอักษร`)
        }
        seen.add(id)
        return { id, label: label.trim() }
    })
}

export const validateVenueEditionId = (value: unknown) => {
    const id = typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : value
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || id > 4294967295) {
        throw new Error('กรุณาเลือกปีงานให้ถูกต้อง')
    }
    return id
}

// Only direct Google embed URLs, never arbitrary HTML, shortlinks or remote fetches.
export const validateVenueMapUrl = (value: unknown) => {
    if (typeof value !== 'string' || value.length > 8000) throw new Error('ลิงก์แผนที่ไม่ถูกต้อง')
    const input = value.trim()
    if (!input) return ''
    let url: URL
    try { url = new URL(input) } catch { throw new Error('กรุณาใช้ URL แผนที่ Google Maps แบบ Embed') }
    if (url.protocol !== 'https:' || url.hostname !== 'www.google.com' || url.port ||
        url.username || url.password || url.hash || url.pathname !== '/maps/embed' || !url.searchParams.get('pb')) {
        throw new Error('ใช้เฉพาะ https://www.google.com/maps/embed?pb=... จาก Google Maps ไม่รับ iframe หรือ URL ทั่วไป')
    }
    return url.href
}

export const validateVenue = (body: unknown) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('ข้อมูลสถานที่ไม่ถูกต้อง')
    const input = body as Record<string, unknown>
    const text = (key: string, max: number) => {
        if (typeof input[key] !== 'string') throw new Error('กรุณากรอกข้อมูลสถานที่เป็นข้อความ')
        const value = input[key].trim()
        if (value.length > max) throw new Error(`ข้อมูล ${key} ยาวเกิน ${max} ตัวอักษร`)
        return value
    }
    const name = text('name', 255)
    const address = text('address', 2000)
    const atmosphere = text('atmosphere', 2000)
    const map_embed_url = validateVenueMapUrl(input.map_embed_url)
    if (typeof input.is_published !== 'boolean') throw new Error('สถานะเผยแพร่ไม่ถูกต้อง')
    if (input.is_published && (!name || !address || !atmosphere || !map_embed_url)) {
        throw new Error('กรุณาระบุชื่อ ที่อยู่ บรรยากาศ และแผนที่ให้ครบก่อนเผยแพร่')
    }
    return { name, address, atmosphere, map_embed_url, is_published: input.is_published }
}