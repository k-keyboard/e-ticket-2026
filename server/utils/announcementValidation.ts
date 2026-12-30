import { createError } from 'h3'
import { ANNOUNCEMENT_BODY_LIMIT, isSafeAnnouncementUrl, isValidAnnouncementImageFilename } from '../../shared/announcement.ts'
import { websiteBlocks, websiteInline, type WebsiteBlock } from '../../shared/websiteMarkdown.ts'

const normalizeDateTime = (value: unknown, field: string) => {
    if (value === null || value === undefined || value === '') return null
    if (typeof value !== 'string') throw createError({ statusCode: 400, message: `Invalid ${field}` })
    const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/)
    if (!match) throw createError({ statusCode: 400, message: `Invalid ${field} format` })
    return `${match[1]} ${match[2]}:${match[3] || '00'}`
}

export const validateAnnouncement = (body: unknown) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw createError({ statusCode: 400, message: 'Invalid announcement data' })
    }
    const input = body as Record<string, unknown>
    const title = typeof input.title === 'string' ? input.title.trim() : ''
    if (!title || title.length > 200) {
        throw createError({ statusCode: 400, message: 'Title must contain 1–200 characters' })
    }
    const body_format = input.body_format === undefined ? 'markdown' : input.body_format
    if (body_format !== 'text' && body_format !== 'markdown') {
        throw createError({ statusCode: 400, message: 'Invalid body format' })
    }
    const rawBody = typeof input.body === 'string' ? input.body : ''
    const content = body_format === 'text' ? rawBody.trim() : rawBody
    if (!content.trim() || content.length > ANNOUNCEMENT_BODY_LIMIT) {
        throw createError({ statusCode: 400, message: 'Announcement body must contain 1–10000 characters' })
    }
    if (body_format === 'markdown') {
        const validateLinks = (blocks: WebsiteBlock[]) => blocks.forEach(block => {
            websiteInline(block.text, true, () => {
                throw createError({ statusCode: 400, message: 'Invalid link inside announcement body' })
            })
            validateLinks(block.children)
        })
        validateLinks(websiteBlocks(content))
    }

    let image_filename: string | null = null
    if (input.image_filename !== null && input.image_filename !== undefined && input.image_filename !== '') {
        if (!isValidAnnouncementImageFilename(input.image_filename)) {
            throw createError({ statusCode: 400, message: 'Invalid announcement image filename' })
        }
        image_filename = input.image_filename
    }

    const cta_label = typeof input.cta_label === 'string' ? input.cta_label.trim() || null : null
    const cta_url = typeof input.cta_url === 'string' ? input.cta_url.trim() || null : null
    if ((cta_label && !cta_url) || (!cta_label && cta_url)) {
        throw createError({ statusCode: 400, message: 'Button label and link must both be provided' })
    }
    if (cta_label && cta_label.length > 80) {
        throw createError({ statusCode: 400, message: 'Button label must not exceed 80 characters' })
    }
    if (cta_url && (cta_url.length > 500 || !isSafeAnnouncementUrl(cta_url))) {
        throw createError({ statusCode: 400, message: 'Button link must be a valid http(s), relative, or #anchor URL' })
    }

    const priority = input.priority === undefined ? 'normal' : input.priority
    if (priority !== 'normal' && priority !== 'urgent') {
        throw createError({ statusCode: 400, message: 'Invalid priority' })
    }
    if (typeof input.is_active !== 'boolean') {
        throw createError({ statusCode: 400, message: 'Invalid active status' })
    }

    const starts_at = normalizeDateTime(input.starts_at, 'start date')
    const ends_at = normalizeDateTime(input.ends_at, 'end date')
    if (starts_at && ends_at && ends_at <= starts_at) {
        throw createError({ statusCode: 400, message: 'End date must be after start date' })
    }

    return {
        title,
        body: content,
        body_format,
        image_filename,
        cta_label,
        cta_url,
        priority,
        is_active: input.is_active,
        starts_at,
        ends_at,
    }
}

export const validateAnnouncementId = (value: unknown) => {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > 4294967295) {
        throw createError({ statusCode: 400, message: 'Invalid announcement ID' })
    }
    return Number(value)
}
