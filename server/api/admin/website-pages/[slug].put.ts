import { requireAccountAdmin } from '../../../utils/accountAuth'
import { writeAdminAudit } from '../../../utils/adminAudit'
import { db } from '../../../utils/db'
import { websiteInput, websiteSlug } from '../../../utils/websitePages'
import { isDeepStrictEqual } from 'node:util'

export default defineEventHandler(async (event) => {
    const user = await requireAccountAdmin(event)
    const slug = websiteSlug(getRouterParam(event, 'slug'))
    const body = await readBody(event)
    if (!['draft', 'publish'].includes(body?.action)) throw createError({ statusCode: 400, message: 'Invalid action' })
    const publishing = body.action === 'publish'
    if (publishing && user.role !== 'owner') throw createError({ statusCode: 403, message: 'Only an owner may publish policies' })
    const content = websiteInput(body, publishing, slug)
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        if (publishing && slug !== 'support') {
            const [support]: any = await connection.query('SELECT published_content FROM website_pages WHERE slug = ? FOR UPDATE', ['support'])
            if (!support[0]?.published_content) throw createError({ statusCode: 409, message: 'Publish real support contact details before publishing policies' })
        }
        const [rows]: any = await connection.query('SELECT revision, published_version, draft_content FROM website_pages WHERE slug = ? FOR UPDATE', [slug])
        if (!rows[0]) throw createError({ statusCode: 503, message: 'Run the website pages migration first' })
        if (rows[0].revision !== body.revision) throw createError({ statusCode: 409, message: 'This page changed. Reload before saving.' })
        const serialized = JSON.stringify(content)
        const draft = rows[0].draft_content
        if (!publishing && isDeepStrictEqual(typeof draft === 'string' ? JSON.parse(draft) : draft, content)) {
            await connection.commit()
            return { success: true, revision: body.revision }
        }
        let publishedVersion: number | null = null
        if (publishing) {
            const version = rows[0].published_version + 1
            publishedVersion = version
            await connection.query('INSERT INTO website_page_versions (slug, version, content, published_by) VALUES (?, ?, ?, ?)', [slug, version, serialized, String(user.id)])
            await connection.query('UPDATE website_pages SET draft_content = ?, published_content = ?, published_version = ?, published_at = NOW(), revision = revision + 1 WHERE slug = ?', [serialized, serialized, version, slug])
        } else {
            await connection.query('UPDATE website_pages SET draft_content = ?, revision = revision + 1 WHERE slug = ?', [serialized, slug])
        }
        const auditChanges = publishing
            ? [
                { label: 'หน้าเว็บไซต์', after: slug },
                { label: 'เวอร์ชันเผยแพร่', before: rows[0].published_version, after: publishedVersion },
                { label: 'revision', before: body.revision, after: body.revision + 1 },
            ]
            : [
                { label: 'หน้าเว็บไซต์', after: slug },
                { label: 'เวอร์ชันเผยแพร่ปัจจุบัน', after: rows[0].published_version },
                { label: 'revision (บันทึกร่าง)', before: body.revision, after: body.revision + 1 },
            ]
        await writeAdminAudit(connection, user, {
            action: publishing ? 'website_published' : 'website_draft_saved',
            details: { changes: auditChanges },
        })
        await connection.commit()
        return { success: true, revision: body.revision + 1 }
    } catch (error) {
        await connection.rollback()
        throw error
    } finally { connection.release() }
})