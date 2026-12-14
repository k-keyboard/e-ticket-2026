import { createError } from 'h3'

export const venueDatabaseError = (error: unknown) => {
    const code = (error as { code?: string })?.code
    console.error('Venue database operation failed', { code: code || 'UNKNOWN' })
    return createError({ statusCode: 503, message: ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(code || '')
        ? 'โครงสร้างสถานที่ยังไม่ครบ กรุณาตรวจ migration event_venues และ event_venue_photos ในฐานข้อมูลที่เว็บไซต์ใช้งาน'
        : 'อ่านหรือบันทึกสถานที่ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อฐานข้อมูลและ server log' })
}