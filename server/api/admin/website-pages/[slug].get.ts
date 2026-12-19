import { requireAccountAdmin } from '../../../utils/accountAuth'
import { db } from '../../../utils/db'
import { parseWebsiteJson, websiteSlug } from '../../../utils/websitePages'
import { websiteDrafts } from '../../../../shared/websiteContent'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const slug = websiteSlug(getRouterParam(event, 'slug'))
    setResponseHeader(event, 'Cache-Control', 'no-store')
    const [rows]: any = await db.query('SELECT * FROM website_pages WHERE slug = ?', [slug])
    if (!rows[0]) throw createError({ statusCode: 503, message: 'Run the website pages migration first' })
    const [versions]: any = await db.query('SELECT version, content, published_at FROM website_page_versions WHERE slug = ? ORDER BY version DESC', [slug])
    return {
        revision: rows[0].revision, content: parseWebsiteJson(rows[0].draft_content) || websiteDrafts[slug],
        publishedVersion: rows[0].published_version,
        versions: versions.map((row: any) => ({ ...row, content: parseWebsiteJson(row.content) })),
    }
})