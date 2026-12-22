import { sessionExpiredMessage } from './protectedApiError.ts'

export const describeEventEditionError = (error: {
    statusCode?: number
    status?: number
    data?: { message?: string, data?: { reason?: string } }
} | null | undefined) => {
    if (!error) return ''
    const status = error.statusCode || error.status
    if (status === 401) return sessionExpiredMessage
    if (status === 403) return 'บัญชีนี้ไม่มีสิทธิ์จัดการงาน ต้องเป็น owner หรือ staff ที่มีสถานะ active'
    const reason = error.data?.data?.reason
    if (reason && ['EVENT_TABLE_MISSING', 'EVENT_COLUMN_MISSING', 'EVENT_SETTINGS_MISSING', 'EVENT_READ_FAILED'].includes(reason)) {
        return error.data?.message || 'กรุณาตรวจการติดตั้งโครงสร้างฐานข้อมูลงาน'
    }
    if (status === 404) return 'ไม่พบ API ข้อมูลงาน กรุณาตรวจว่า deploy โค้ดและรีสตาร์ตเว็บไซต์เวอร์ชันล่าสุดแล้ว'
    if (status === 503) return 'ระบบยังไม่พร้อมใช้งาน กรุณาตรวจการตั้งค่า authentication และการเชื่อมต่อฐานข้อมูลที่เซิร์ฟเวอร์'
    return `โหลดข้อมูลงานไม่สำเร็จ${status ? ` (HTTP ${status})` : ''} กรุณาตรวจ response ของ /api/admin/event-editions หรือ server log โดยปิดบังข้อมูลส่วนตัว`
}