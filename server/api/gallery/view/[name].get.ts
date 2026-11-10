export default defineEventHandler((event) => {
    const fileName = getRouterParam(event, 'name')
    if (!fileName || fileName.includes('/') || fileName.includes('\\')) {
        throw createError({ statusCode: 400, message: 'Invalid image path' })
    }
    return sendUploadedImage(event, 'gallery', fileName)
})