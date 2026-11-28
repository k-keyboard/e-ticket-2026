export default defineEventHandler(async (event) => {
    await requireGalleryAdmin(event)
    const body = await readBody(event)
    const ids = validateGalleryIds(body?.ids)
    const year = validateGalleryYear(body?.event_year)
    await requireGalleryYear(year)
    await db.query(`UPDATE gallery SET event_year = ? WHERE id IN (${ids.map(() => '?').join(',')})`, [year, ...ids])
    return { success: true }
})