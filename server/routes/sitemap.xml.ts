import type { RowDataPacket } from 'mysql2/promise'

const STATIC_PATHS = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/tickets', priority: '0.9', changefreq: 'daily' },
    { path: '/gallery', priority: '0.8', changefreq: 'weekly' },
    { path: '/faq', priority: '0.8', changefreq: 'weekly' },
    { path: '/articles', priority: '0.8', changefreq: 'weekly' },
    { path: '/support', priority: '0.6', changefreq: 'monthly' },
    { path: '/privacy-policy', priority: '0.4', changefreq: 'yearly' },
    { path: '/terms-of-service', priority: '0.4', changefreq: 'yearly' },
] as const

const escapeXml = (value: string) =>
    value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;')

export default defineEventHandler(async (event) => {
    const baseUrl = 'https://yipengchiangmaifest.com'
    const urls = STATIC_PATHS.map(item => `
    <url>
        <loc>${escapeXml(`${baseUrl}${item.path}`)}</loc>
        <changefreq>${item.changefreq}</changefreq>
        <priority>${item.priority}</priority>
    </url>`)

    try {
        const [articles] = await db.query<RowDataPacket[]>(`
            SELECT id, DATE_FORMAT(COALESCE(updated_at, created_at), '%Y-%m-%d') AS lastmod
            FROM articles
            WHERE status = 'published'
            ORDER BY id DESC
        `)
        for (const article of articles) {
            const lastmod = article.lastmod ? `\n        <lastmod>${escapeXml(String(article.lastmod))}</lastmod>` : ''
            urls.push(`
    <url>
        <loc>${escapeXml(`${baseUrl}/articles/${article.id}`)}</loc>${lastmod}
        <changefreq>monthly</changefreq>
        <priority>0.7</priority>
    </url>`)
        }
    } catch (error) {
        console.error('Could not load articles for sitemap:', error)
    }

    setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
    setResponseHeader(event, 'Cache-Control', 'public, max-age=3600')
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}
</urlset>
`
})
