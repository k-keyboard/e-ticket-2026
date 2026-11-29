export default defineEventHandler(async (event) => {
  try {
    const [rows] = await db.query(`
      SELECT t.*, e.name AS bound_event_name, e.event_year AS bound_event_year,
             DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS bound_event_starts_on,
             DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS bound_event_ends_on
      FROM tickets t LEFT JOIN event_editions e ON e.id = t.event_edition_id
      WHERE t.deleted_at IS NULL
      ORDER BY t.id DESC
    `)

    return rows
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Database connection error',
    })
  }
})
