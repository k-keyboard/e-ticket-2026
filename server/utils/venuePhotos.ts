import { createError } from 'h3'
import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { validateVenuePhotos } from '../../shared/venue'
import { db } from './db'

type PhotoLinks = ReturnType<typeof validateVenuePhotos>

const isMissingTable = (error: unknown) => (error as { code?: string })?.code === 'ER_NO_SUCH_TABLE'

export const listVenuePhotos = async (editionId: number, admin = false) => {
    try {
        const [rows] = await db.query<RowDataPacket[]>(`SELECT g.id, g.image_name, g.caption, p.label${admin ? ', g.original_name' : ''}
            FROM event_venue_photos p JOIN gallery g ON g.id = p.gallery_id
            WHERE p.event_edition_id = ? AND g.event_year IS NULL ORDER BY p.sort_order, g.id`, [editionId])
        return rows.map(row => ({
            id: Number(row.id),
            url: `/api/gallery/view/${row.image_name}`,
            caption: row.caption ?? '',
            label: row.label as string,
            ...(admin ? { original_name: row.original_name } : {}),
        }))
    } catch (error) {
        // Keep existing venue pages usable while the optional migration is pending.
        if (isMissingTable(error)) return []
        throw error
    }
}

export const replaceVenuePhotos = async (connection: PoolConnection, editionId: number, photos: PhotoLinks) => {
    if (photos.length) {
        const ids = photos.map(photo => photo.id)
        // Gallery delete/year changes take the same row locks before checking for attachments.
        const [eligible] = await connection.query<RowDataPacket[]>(`SELECT id FROM gallery
            WHERE id IN (${ids.map(() => '?').join(',')}) AND event_year IS NULL ORDER BY id FOR UPDATE`, ids)
        if (eligible.length !== ids.length) {
            throw createError({ statusCode: 409, message: 'แนบได้เฉพาะรูปที่ยังไม่ระบุปีและยังอยู่ในแกลเลอรี กรุณาเลือกรูปใหม่' })
        }
    }

    let existing: RowDataPacket[]
    try {
        ;[existing] = await connection.query<RowDataPacket[]>(`SELECT gallery_id, label FROM event_venue_photos
            WHERE event_edition_id = ? ORDER BY sort_order, gallery_id`, [editionId])
    } catch (error) {
        if (isMissingTable(error) && !photos.length) return false
        throw error
    }
    if (existing.length === photos.length && photos.every((photo, index) =>
        photo.id === Number(existing[index]!.gallery_id) && photo.label === existing[index]!.label)) return false

    await connection.query('DELETE FROM event_venue_photos WHERE event_edition_id = ?', [editionId])
    if (photos.length) {
        const values = photos.flatMap((photo, index) => [editionId, photo.id, index, photo.label])
        await connection.query(`INSERT INTO event_venue_photos (event_edition_id, gallery_id, sort_order, label)
            VALUES ${photos.map(() => '(?, ?, ?, ?)').join(',')}`, values)
    }
    return true
}

// Call inside the gallery mutation transaction after locking the target gallery rows.
export const assertGalleryPhotosNotAttached = async (connection: PoolConnection, ids: number[]) => {
    try {
        const [rows] = await connection.query<RowDataPacket[]>(`SELECT gallery_id FROM event_venue_photos
            WHERE gallery_id IN (${ids.map(() => '?').join(',')}) LIMIT 1 FOR UPDATE`, ids)
        if (rows.length) throw createError({ statusCode: 409, message: 'รูปนี้ยังใช้ในสถานที่จัดงาน กรุณาถอดรูปออกจากสถานที่ก่อนลบหรือกำหนดปี' })
    } catch (error) {
        if (!isMissingTable(error)) throw error
    }
}