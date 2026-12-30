import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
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
    return { filename, url: `/api/announcements/image/${filename}` }
})
