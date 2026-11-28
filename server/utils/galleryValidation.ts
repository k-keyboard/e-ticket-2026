import { createError } from 'h3'

export const validateGalleryYear = (value: unknown) => {
    const text = typeof value === 'number' ? String(value) : value
    if (typeof text !== 'string' || !/^\d{4}$/.test(text) || Number(text) < 1900 || Number(text) > 9999) {
        throw createError({ statusCode: 400, message: 'Event year must be a Gregorian year between 1900 and 9999' })
    }
    return Number(text)
}

export const validateGalleryCaption = (value: unknown) => {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string' || value.length > 1000) {
        throw createError({ statusCode: 400, message: 'Caption must be text up to 1000 characters' })
    }
    return value.trim() || null
}

export const validateGalleryId = (value: unknown) => {
    const text = typeof value === 'number' ? String(value) : value
    if (typeof text !== 'string' || !/^[1-9]\d*$/.test(text) || !Number.isSafeInteger(Number(text))) {
        throw createError({ statusCode: 400, message: 'Invalid image ID' })
    }
    return Number(text)
}

export const validateGalleryIds = (value: unknown) => {
    if (!Array.isArray(value) || !value.length || value.length > 100) {
        throw createError({ statusCode: 400, message: 'Select between 1 and 100 images' })
    }
    return [...new Set(value.map(validateGalleryId))]
}

export const parseGalleryPagination = (limit: unknown, offset: unknown) => {
    const parse = (value: unknown, fallback: number, max: number) => {
        if (value === undefined) return fallback
        if (typeof value !== 'string' || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) {
            throw createError({ statusCode: 400, message: 'Invalid pagination' })
        }
        return Number(value)
    }
    const size = parse(limit, 24, 100)
    if (!size) throw createError({ statusCode: 400, message: 'Limit must be positive' })
    return { limit: size, offset: parse(offset, 0, 1000000000) }
}