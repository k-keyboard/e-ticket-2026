export const auditMutationLabels = {
    announcement_created: 'เพิ่มประกาศ', announcement_updated: 'แก้ไขประกาศ', announcement_deleted: 'ลบประกาศ', announcement_image_uploaded: 'อัปโหลดรูปประกาศ',
    faq_created: 'เพิ่มคำถาม', faq_updated: 'แก้ไขคำถาม', faq_deleted: 'ลบคำถาม',
    event_created: 'เพิ่มกิจกรรม', event_updated: 'แก้ไขกิจกรรม', event_deleted: 'ลบกิจกรรม',
    edition_created: 'เพิ่มปีงาน', edition_updated: 'แก้ไขปีงาน', edition_status_updated: 'เปลี่ยนสถานะปีงาน',
    edition_selected: 'เลือกปีที่เปิดขาย', edition_ticket_bound: 'ผูกตั๋วกับปีงาน', venue_updated: 'บันทึกสถานที่จัดงาน',
    website_draft_saved: 'บันทึกร่างหน้าเว็บไซต์', website_published: 'เผยแพร่หน้าเว็บไซต์',
    gallery_uploaded: 'อัปโหลดรูปแกลอรี่', gallery_updated: 'แก้ไขรูปแกลอรี่', gallery_deleted: 'ลบรูปแกลอรี่',
    gallery_year_created: 'เพิ่มปีแกลอรี่', gallery_year_deleted: 'ลบปีแกลอรี่',
    user_created: 'เพิ่มผู้ใช้งาน', user_role_updated: 'เปลี่ยนบทบาทผู้ใช้', user_status_updated: 'เปลี่ยนสถานะผู้ใช้',
    user_deleted: 'ลบผู้ใช้งาน', user_reset_requested: 'ขอรีเซ็ตรหัสผ่านผู้ใช้',
    account_password_updated: 'เปลี่ยนรหัสผ่าน', account_email_requested: 'ขอเปลี่ยนอีเมล', account_email_updated: 'เปลี่ยนอีเมล',
    ticket_hidden: 'ซ่อนตั๋ว', ticket_checked_in: 'ยืนยันใช้ตั๋ว', ticket_synced: 'ซิงก์ตั๋วจาก Stripe',
    order_email_resent: 'ส่งอีเมลคำสั่งซื้อซ้ำ',
    orders_exported: 'ส่งออกรายงานคำสั่งซื้อ (Excel)',
    audit_logs_exported: 'ส่งออกประวัติกิจกรรม (Excel)',
    users_exported: 'ส่งออกรายชื่อผู้ใช้งาน (Excel)',
} as const
type AuditMutationAction = keyof typeof auditMutationLabels
export const auditActions = ['login', 'logout', 'ticket_updated', 'ticket_inclusions_updated', 'article_created',
    'article_updated', 'article_deleted', ...Object.keys(auditMutationLabels) as AuditMutationAction[]] as const
export type AuditAction = typeof auditActions[number]
type TicketState = { stock: number, status: string }
export type AuditEntry = { action: 'login' | 'logout' }
    | { action: 'ticket_updated', targetId: number, details: { before: TicketState, after: TicketState } }
    | { action: 'ticket_inclusions_updated', targetId: number,
        details: { beforeCount: number, afterCount: number, changedPositions: number[] } }
    | { action: 'article_created' | 'article_updated' | 'article_deleted', targetId: number,
        details: { title: string, fields: string[] }, editorOpenSeconds?: number | null }
    | { action: AuditMutationAction, targetId?: number | string | null,
        details?: { changes: { label: string, before?: string | number | null, after?: string | number | null }[] } }

export const parseEditorOpenSeconds = (value: unknown) => {
    if (typeof value !== 'string' || !/^\d{1,5}$/.test(value)) return null
    const seconds = Number(value)
    return seconds <= 86400 ? seconds : null
}