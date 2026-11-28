import type { H3Event } from 'h3'
import { createError, getQuery } from 'h3'
import type { RowDataPacket } from 'mysql2'
import { db } from './db'
import { parseGalleryPagination, parseGalleryFilters, validateGalleryYear } from './galleryValidation'

export const listGallery = async (event: H3Event, admin = false) => {
    const query = getQuery(event)
    const { limit, offset } = parseGalleryPagination(query.limit, query.offset)
    const [yearRows] = await db.query<RowDataPacket[]>(
        'SELECT event_year, COUNT(*) AS count FROM gallery GROUP BY event_year ORDER BY event_year DESC'
    )
    const years = yearRows.filter(row => row.event_year !== null).map(row => Number(row.event_year))
    const unassignedCount = Number(yearRows.find(row => row.event_year === null)?.count || 0)
    const requested = query.year ?? 'latest'
    let selectedYear: number | 'all' | 'unassigned' | null
    if (requested === 'latest') selectedYear = years[0] ?? (admin ? 'unassigned' : null)
    else if (requested === 'all' || requested === 'unassigned') {
        if (!admin) throw createError({ statusCode: 400, message: 'Please select an event year' })
        selectedYear = requested
    } else selectedYear = validateGalleryYear(requested)

    let where = ''
    const values: (number | string)[] = []
    if (selectedYear === 'unassigned') where = ' WHERE event_year IS NULL'
    else if (selectedYear === null) where = ' WHERE 1 = 0'
    else if (typeof selectedYear === 'number') {
        where = ' WHERE event_year = ?'
        values.push(selectedYear)
    }
    const filters = admin ? parseGalleryFilters(query) : null
    if (filters?.conditions.length) {
        where += `${where ? ' AND ' : ' WHERE '}${filters.conditions.join(' AND ')}`
        values.push(...filters.values)
    }
    const [counts] = await db.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM gallery${where}`, values)
    const [rows] = await db.query<RowDataPacket[]>(
        `SELECT id, image_name, event_year, caption${admin ? ', original_name' : ''} FROM gallery${where} ORDER BY ${filters?.orderBy || 'event_year DESC, id DESC'} LIMIT ? OFFSET ?`,
        [...values, limit, offset]
    )
    return {
        items: rows.map(row => ({ id: row.id, event_year: row.event_year, caption: row.caption, url: `/api/gallery/view/${row.image_name}`, ...(admin ? { original_name: row.original_name } : {}) })),
        years, selectedYear, total: Number(counts[0]!.total), limit, offset,
        ...(admin ? { unassignedCount } : {})
    }
}