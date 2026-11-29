export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    const [rows]: any = await db.query(`SELECT e.id, e.name, e.event_code, e.event_year,
        DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS starts_on,
        DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS ends_on
        FROM event_sales_settings s JOIN event_editions e ON e.id = s.event_edition_id
        WHERE s.id = 1 AND e.status = 'published'`)
    return rows[0] || null
})