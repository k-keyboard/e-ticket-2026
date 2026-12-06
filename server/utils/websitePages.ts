import { createError } from 'h3'
import { isWebsitePageSlug, validateWebsiteContent } from '../../shared/websiteContent'

export const websiteSlug = (value: unknown) => {
    if (!isWebsitePageSlug(value)) throw createError({ statusCode: 404, message: 'Page not found' })
    return value
}
export const parseWebsiteJson = (value: any) => typeof value === 'string' ? JSON.parse(value) : value
export const websiteInput = (body: any, publishing: boolean, slug: any) => {
    if (!body || !Number.isSafeInteger(body.revision) || body.revision < 0) throw createError({ statusCode: 400, message: 'Invalid revision' })
    try { return validateWebsiteContent(body.content, publishing, slug) }
    catch (error: any) { throw createError({ statusCode: 400, message: error.message }) }
}