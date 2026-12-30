import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { writeAdminAudit } from '../../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const form = await readMultipartFormData(event)
    const file = form?.find(part => part.name === 'file' && part.filename && part.data)
    if (!file || !file.filename) {
        throw createError({ statusCode: 400, message: 'Image file is required' })
    }
    const ext = validateUploadedImage(file.filename, file.data)
    const filename = `${randomUUID()}${ext}`
    const targetPath = getUploadPath(event, 'announcements', filename)
    await fs.mkdir(path.dirname(targetPath), { recursive: true })
    await fs.writeFile(targetPath, file.data)
    await writeAdminAudit(db, actor, {
        action: 'announcement_image_uploaded',
        targetId: filename,
    })
    return { filename, url: `/api/announcements/image/${filename}` }
})
