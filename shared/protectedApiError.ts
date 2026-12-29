export const sessionExpiredMessage = 'เซสชันหมดอายุหรือใช้งานไม่ได้ กรุณาเข้าสู่ระบบใหม่'

const schemaMessages: Record<string, string> = {
    GALLERY_SCHEMA_MISSING: 'โครงสร้างฐานข้อมูลแกลเลอรียังไม่ครบ กรุณาตรวจ migration แกลเลอรี',
    WEBSITE_SCHEMA_MISSING: 'โครงสร้างฐานข้อมูลหน้าเว็บไซต์ยังไม่ครบ กรุณาตรวจ migration 20261129_website_pages.sql',
    VENUE_SCHEMA_MISSING: 'โครงสร้างฐานข้อมูลสถานที่ยังไม่ครบ กรุณาตรวจ migration สถานที่',
}

export const describeProtectedApiError = (error: {
    statusCode?: number
    status?: number
    data?: { data?: { reason?: string } }
} | null | undefined, fallback: string) => {
    const status = error?.statusCode ?? error?.status
    if (status === 401) return sessionExpiredMessage
    if (status === 403) return 'บัญชีนี้ไม่มีสิทธิ์ดำเนินการ'
    const reason = error?.data?.data?.reason
    if (status === 503 && reason && Object.hasOwn(schemaMessages, reason)) return schemaMessages[reason]
    return fallback
}