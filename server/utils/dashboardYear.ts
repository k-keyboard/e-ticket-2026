import type { Pool, RowDataPacket } from 'mysql2/promise'

export async function dashboardYear(db: Pool, requested: unknown) {
    if (requested !== undefined && requested !== 'all' && requested !== 'latest' &&
        (typeof requested !== 'string' || !/^[1-9]\d{3}$/.test(requested))) {
        throw createError({ statusCode: 400, message: 'Invalid event year filter' })
    }
    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT DISTINCT event_year FROM order_tickets WHERE event_year BETWEEN 1000 AND 9999 ORDER BY event_year DESC
    `)
    const years = rows.map(row => Number(row.event_year))
    const year = requested === 'all' ? null : requested === undefined || requested === 'latest' ? years[0] ?? null : Number(requested)
    return { year, years }
}

// An order can have multiple tickets. Count its payment at most once per selected year.
export const dashboardOrderYearFilter = (year: number | null) => year === null ? '' : `
    AND EXISTS (SELECT 1 FROM order_tickets ot WHERE ot.order_id = o.id AND ot.event_year = ?)`