import { mkdir, writeFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { parseEditorOpenSeconds } from '../../shared/adminAudit'
import type { AccountUser } from './accountAuth'
import { writeAdminAudit } from './adminAudit'

const fields = ['title', 'slug', 'content', 'meta_title', 'meta_description', 'status'] as const

export const saveAdminArticle = async (event: H3Event, actor: AccountUser, id?: number) => {
    const parts = await readMultipartFormData(event)
    if (!parts) throw createError({ statusCode: 400, message: 'No data provided' })
    const data: Record<string, string> = Object.create(null)
    const images: { filename: string, data: Buffer }[] = []
    for (const part of parts) {
        if (!part.name) continue
        if (part.filename) {
            const ext = validateUploadedImage(part.filename, part.data)
            images.push({ filename: `${randomBytes(16).toString('hex')}${ext}`, data: part.data })
        } else data[part.name] = part.data.toString()
    }
    if (!data.title?.trim() || !data.content?.trim()) throw createError({ statusCode: 400, message: 'Title and content are required' })
    if (!['draft', 'published'].includes(data.status)) throw createError({ statusCode: 400, message: 'Invalid article status' })
    const values = {
        title: data.title, content: data.content, status: data.status,
        meta_title: data.meta_title ?? '', meta_description: data.meta_description ?? '',
        slug: data.title.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, ''),
    }
    const dir = images.length ? getUploadPath(event, 'articles') : null
    const written: string[] = []
    const connection = await db.getConnection()
    let committing = false
    try {
        await connection.beginTransaction()
        let targetId: number
        let changedFields: string[]
        if (id === undefined) {
            const [result] = await connection.query<ResultSetHeader>(
                'INSERT INTO articles (title, slug, content, meta_title, meta_description, status) VALUES (?, ?, ?, ?, ?, ?)',
                fields.map(field => values[field]))
            targetId = result.insertId
            changedFields = [...fields]
        } else {
            const [rows] = await connection.query<RowDataPacket[]>(
                'SELECT title, slug, content, meta_title, meta_description, status FROM articles WHERE id = ? FOR UPDATE', [id])
            if (!rows.length) throw createError({ statusCode: 404, message: 'Article not found' })
            changedFields = fields.filter(field => (rows[0][field] ?? '') !== values[field])
            if (changedFields.length) await connection.query(
                'UPDATE articles SET title = ?, slug = ?, content = ?, meta_title = ?, meta_description = ?, status = ? WHERE id = ?',
                [...fields.map(field => values[field]), id])
            targetId = id
        }
        if (dir) {
            await mkdir(dir, { recursive: true })
            for (const image of images) {
                const path = join(dir, image.filename)
                written.push(path)
                await writeFile(path, image.data)
                await connection.query('INSERT INTO article_images (article_id, image_url) VALUES (?, ?)',
                    [targetId, `/uploads/articles/${image.filename}`])
            }
            changedFields.push('images')
        }
        if (changedFields.length) await writeAdminAudit(connection, actor, {
            action: id === undefined ? 'article_created' : 'article_updated', targetId,
            details: { title: values.title.slice(0, 255), fields: changedFields },
            editorOpenSeconds: id === undefined ? null : parseEditorOpenSeconds(data.editor_open_seconds),
        })
        committing = true
        await connection.commit()
        return id === undefined ? { success: true, id: targetId } : { success: true, message: 'Updated successfully' }
    } catch (error) {
        try { await connection.rollback() } finally {
            // A lost COMMIT acknowledgement can still mean the image rows committed.
            if (!committing) await Promise.allSettled(written.map(path => unlink(path)))
        }
        throw error
    } finally {
        connection.release()
    }
}