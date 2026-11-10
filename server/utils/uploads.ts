import fs from 'node:fs'
import path from 'node:path'
import { createError, setResponseHeader, sendStream, type H3Event } from 'h3'

const imageTypes: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

export const getUploadPath = (event: H3Event, ...segments: string[]) => {
  const root = path.resolve(useRuntimeConfig(event).uploadDir || './public/uploads')
  if (segments.some(segment => !segment || segment.includes('\0') || segment.includes('\\') || path.isAbsolute(segment))) {
    throw createError({ statusCode: 400, message: 'Invalid image path' })
  }
  const target = path.resolve(root, ...segments)
  const relative = path.relative(root, target)
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw createError({ statusCode: 400, message: 'Invalid image path' })
  }
  return target
}

export const validateUploadedImage = (filename: string, data: Buffer) => {
  const ext = path.extname(filename).toLowerCase()
  if (!imageTypes[ext]) {
    throw createError({ statusCode: 415, message: 'Only JPEG, PNG, WebP and GIF images are supported' })
  }
  if (data.length > 5 * 1024 * 1024) {
    throw createError({ statusCode: 413, message: 'Image must not exceed 5 MB' })
  }
  const valid = ext === '.png'
    ? data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : ext === '.jpg' || ext === '.jpeg'
      ? data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
      : ext === '.webp'
        ? data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP'
        : ['GIF87a', 'GIF89a'].includes(data.toString('ascii', 0, 6))
  if (!valid) throw createError({ statusCode: 415, message: 'Image content does not match its file extension' })
  return ext
}

export const sendUploadedImage = (event: H3Event, ...segments: string[]) => {
  const filePath = getUploadPath(event, ...segments)
  const mime = imageTypes[path.extname(filePath).toLowerCase()]
  if (!mime) throw createError({ statusCode: 404, message: 'Image not found' })
  try {
    const root = path.resolve(useRuntimeConfig(event).uploadDir || './public/uploads')
    const relative = path.relative(fs.realpathSync(root), fs.realpathSync(filePath))
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || !fs.statSync(filePath).isFile()) {
      throw createError({ statusCode: 404, message: 'Image not found' })
    }
  } catch (error: any) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw createError({ statusCode: 404, message: 'Image not found' })
    throw error
  }
  setResponseHeader(event, 'Content-Type', mime)
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  return sendStream(event, fs.createReadStream(filePath))
}