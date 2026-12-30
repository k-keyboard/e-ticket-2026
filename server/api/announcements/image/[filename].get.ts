import { isValidAnnouncementImageFilename } from '../../../../shared/announcement'

export default defineEventHandler((event) => {
    const filename = getRouterParam(event, 'filename')
    if (!isValidAnnouncementImageFilename(filename)) {
        throw createError({ statusCode: 404, message: 'Image not found' })
    }
    setResponseHeader(event, 'Cache-Control', 'public, max-age=86400')
    return sendUploadedImage(event, 'announcements', filename)
})
