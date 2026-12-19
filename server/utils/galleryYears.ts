import type { RowDataPacket } from 'mysql2'
import { createError } from 'h3'
import { db } from './db'

export const listGalleryYears = async () => {
    const [rows] = await db.query<RowDataPacket[]>(
        'SELECT y.year, COUNT(g.id) AS count FROM gallery_years y LEFT JOIN gallery g ON g.event_year = y.year GROUP BY y.year ORDER BY y.year DESC'
    )
    return rows.map(row => ({ year: Number(row.year), count: Number(row.count) }))
}

export const requireGalleryYear = async (year: number) => {
    const [rows] = await db.query<RowDataPacket[]>('SELECT year FROM gallery_years WHERE year = ?', [year])
    if (!rows.length) throw createError({ statusCode: 400, message: 'กรุณาเพิ่มหรือเลือกปีที่จัดงานก่อนบันทึกรูป' })
}