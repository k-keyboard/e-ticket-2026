import { db } from '../../utils/db'
import { parseWebsiteJson, websiteSlug } from '../../utils/websitePages'

export default defineEventHandler(async (event) => {
    const slug = websiteSlug(getRouterParam(event, 'slug'))
    setResponseHeader(event, 'Cache-Control', 'no-store')
    const [rows]: any = await db.query('SELECT published_content, published_version, published_at FROM website_pages WHERE slug = ?', [slug])
    if (!rows[0]?.published_content) throw createError({ statusCode: 404, message: 'This page has not been published yet' })
    return { content: parseWebsiteJson(rows[0].published_content), version: rows[0].published_version, publishedAt: rows[0].published_at }
})