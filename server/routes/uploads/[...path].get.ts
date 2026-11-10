export default defineEventHandler((event) => {
  const relPath = getRouterParam(event, 'path')
  if (!relPath) throw createError({ statusCode: 404, message: 'Image not found' })
  const segments = relPath.split('/')
  if (segments.length !== 2 || !['articles', 'gallery'].includes(segments[0]!)) {
    throw createError({ statusCode: 400, message: 'Invalid image path' })
  }
  return sendUploadedImage(event, ...segments)
})