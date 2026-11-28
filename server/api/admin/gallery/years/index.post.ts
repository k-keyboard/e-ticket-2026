export default defineEventHandler(async (event) => {
    await requireGalleryAdmin(event)
    const body = await readBody(event)
    const year = validateGalleryYear(body?.year)
    try {
        await db.query('INSERT INTO gallery_years (year) VALUES (?)', [year])
    } catch (error: any) {
        if (error.code === 'ER_DUP_ENTRY') throw createError({ statusCode: 409, message: 'มีปีนี้อยู่แล้ว' })
        throw error
    }
    return { success: true, year }
})