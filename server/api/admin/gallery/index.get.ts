export default defineEventHandler(async (event) => {
    await requireGalleryAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return listGallery(event, true)
})