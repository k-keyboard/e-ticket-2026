import ExcelJS from 'exceljs'
import type { RowDataPacket } from 'mysql2/promise'
import { writeAdminAudit } from '../../../utils/adminAudit'
import {
    buildExportFilename,
    createStyledSheet,
    formatBangkokTimestamp,
    parseExportScope,
    sendXlsxResponse,
} from '../../../utils/xlsxExport'

const paymentMethodLabel = (row: RowDataPacket) => {
    if (row.payment_method_type === 'promptpay') return 'QR พร้อมเพย์'
    if (row.payment_method_type === 'card') return 'บัตร'
    if (row.payment_method_type) return String(row.payment_method_type)
    if (row.payment_status !== 'paid') return '—'
    return Number(row.stripe_syncable) === 1 ? 'รอข้อมูลจาก Stripe' : 'ไม่มีข้อมูลช่องทาง'
}

const paymentStatusLabel = (status: unknown) => {
    if (status === 'paid') return 'ชำระแล้ว'
    if (status === 'pending') return 'รอชำระ'
    if (status === 'failed') return 'ล้มเหลว'
    if (status === 'expired') return 'หมดอายุ'
    return String(status ?? '')
}

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const query = getQuery(event) as Record<string, unknown>
    const parsedScope = parseExportScope(query, 'days')

    const q = typeof query.q === 'string' ? query.q.trim() : ''
    const status = typeof query.status === 'string' ? query.status.trim() : ''
    if (status && !['paid', 'pending', 'failed', 'expired'].includes(status)) {
        throw createError({ statusCode: 400, message: 'Invalid payment status filter' })
    }

    const conditions: string[] = []
    const params: (string | number)[] = []

    if (parsedScope.fromUtcSql) {
        conditions.push('o.created_at >= ?')
        params.push(parsedScope.fromUtcSql)
    }
    if (parsedScope.toUtcExclusiveSql) {
        conditions.push('o.created_at < ?')
        params.push(parsedScope.toUtcExclusiveSql)
    }
    if (status) {
        conditions.push('o.payment_status = ?')
        params.push(status)
    }
    if (q) {
        const like = `%${q}%`
        conditions.push(`(
            o.customer_name LIKE ?
            OR o.customer_email LIKE ?
            OR EXISTS (
                SELECT 1 FROM order_tickets ot_search
                WHERE ot_search.order_id = o.id AND ot_search.ticket_code LIKE ?
            )
        )`)
        params.push(like, like, like)
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const fetchLimit = parsedScope.limit + 1

    const [orderRows] = await db.query<RowDataPacket[]>(`
        SELECT
            o.id,
            o.customer_name,
            o.customer_email,
            o.customer_phone,
            o.total_amount,
            o.currency,
            o.payment_status,
            o.created_at,
            p.payment_method_type,
            p.fee_minor,
            p.net_minor,
            (o.currency = 'thb' AND COALESCE(LEFT(o.stripe_session_id, 3) = 'cs_', 0)) AS stripe_syncable,
            (SELECT COUNT(*) FROM order_tickets ot_cnt WHERE ot_cnt.order_id = o.id) AS ticket_count
        FROM orders o
        LEFT JOIN order_stripe_payment_details p
            ON p.order_id = o.id AND o.currency = 'thb' AND o.payment_status = 'paid'
        ${whereSql}
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT ?
    `, [...params, fetchLimit])

    const truncated = orderRows.length > parsedScope.limit
    const orders = orderRows.slice(0, parsedScope.limit)
    const orderIds = orders.map(row => row.id)

    let ticketRows: RowDataPacket[] = []
    if (orderIds.length > 0) {
        const placeholders = orderIds.map(() => '?').join(', ')
        const [tickets] = await db.query<RowDataPacket[]>(`
            SELECT
                ot.order_id,
                ot.ticket_code,
                ot.is_used,
                COALESCE(ot.ticket_name_snapshot, t.name, 'Ticket') AS ticket_type,
                ot.event_year,
                ot.event_name_snapshot,
                DATE_FORMAT(ot.event_starts_on, '%Y-%m-%d') AS event_starts_on,
                DATE_FORMAT(ot.event_ends_on, '%Y-%m-%d') AS event_ends_on,
                o.customer_name,
                o.customer_email,
                o.payment_status,
                o.created_at
            FROM order_tickets ot
            JOIN orders o ON o.id = ot.order_id
            LEFT JOIN tickets t ON t.id = ot.ticket_id
            WHERE ot.order_id IN (${placeholders})
            ORDER BY o.created_at DESC, ot.order_id DESC, ot.id ASC
        `, orderIds)
        ticketRows = tickets
    }

    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Yi Peng Festival Admin'
    workbook.created = new Date()

    createStyledSheet(workbook, 'สรุปคำสั่งซื้อ', [
        { header: 'วันที่สั่งซื้อ (ไทย)', key: 'created_at', width: 20, align: 'center' },
        { header: 'ชื่อลูกค้า', key: 'customer_name', width: 24 },
        { header: 'อีเมลลูกค้า', key: 'customer_email', width: 30 },
        { header: 'เบอร์โทร', key: 'customer_phone', width: 16 },
        { header: 'จำนวนตั๋ว', key: 'ticket_count', width: 12, numFmt: '#,##0', align: 'right' },
        { header: 'ช่องทางชำระเงิน', key: 'payment_method', width: 18, align: 'center' },
        { header: 'สกุลเงิน', key: 'currency', width: 10, align: 'center' },
        { header: 'ยอดชำระ', key: 'total_amount', width: 14, numFmt: '#,##0.00', align: 'right' },
        { header: 'ค่าธรรมเนียม Stripe', key: 'fee_amount', width: 18, numFmt: '#,##0.00', align: 'right' },
        { header: 'ยอดสุทธิหลังค่าธรรมเนียม', key: 'net_amount', width: 22, numFmt: '#,##0.00', align: 'right' },
        { header: 'สถานะ', key: 'payment_status', width: 14, align: 'center' },
    ], orders.map(row => ({
        created_at: formatBangkokTimestamp(row.created_at),
        customer_name: row.customer_name ?? '',
        customer_email: row.customer_email ?? '',
        customer_phone: row.customer_phone ?? '',
        ticket_count: Number(row.ticket_count ?? 0),
        payment_method: paymentMethodLabel(row),
        currency: String(row.currency ?? 'thb').toUpperCase(),
        total_amount: Number(row.total_amount ?? 0),
        fee_amount: row.fee_minor == null ? '' : Number(row.fee_minor) / 100,
        net_amount: row.net_minor == null ? '' : Number(row.net_minor) / 100,
        payment_status: paymentStatusLabel(row.payment_status),
    })))

    createStyledSheet(workbook, 'รายใบตั๋ว', [
        { header: 'วันที่สั่งซื้อ (ไทย)', key: 'created_at', width: 20, align: 'center' },
        { header: 'รหัสตั๋ว', key: 'ticket_code', width: 24 },
        { header: 'ประเภทตั๋ว', key: 'ticket_type', width: 26 },
        { header: 'ปีงาน', key: 'event_year', width: 10, align: 'center' },
        { header: 'ชื่อลูกค้า', key: 'customer_name', width: 24 },
        { header: 'อีเมลลูกค้า', key: 'customer_email', width: 30 },
        { header: 'สถานะชำระเงิน', key: 'payment_status', width: 16, align: 'center' },
        { header: 'สถานะใช้งาน', key: 'used_status', width: 16, align: 'center' },
    ], ticketRows.map(row => ({
        created_at: formatBangkokTimestamp(row.created_at),
        ticket_code: row.ticket_code ?? '',
        ticket_type: row.ticket_type ?? '',
        event_year: row.event_year ?? '',
        customer_name: row.customer_name ?? '',
        customer_email: row.customer_email ?? '',
        payment_status: paymentStatusLabel(row.payment_status),
        used_status: Number(row.is_used) === 1 ? 'ใช้งานแล้ว' : 'ยังไม่ใช้งาน',
    })))

    const changes: { label: string, after: string | number }[] = [
        { label: 'ขอบเขตข้อมูล', after: parsedScope.label },
        { label: 'จำนวนคำสั่งซื้อ', after: orders.length },
        { label: 'จำนวนใบตั๋ว', after: ticketRows.length },
    ]
    if (q) changes.push({ label: 'คำค้นหา', after: q })
    if (status) changes.push({ label: 'สถานะการชำระเงิน', after: paymentStatusLabel(status) })
    if (truncated) changes.push({ label: 'หมายเหตุ', after: 'ตัดข้อมูลตามขีดจำกัดสูงสุด' })

    await writeAdminAudit(db, actor, {
        action: 'orders_exported',
        details: { changes },
    })

    return sendXlsxResponse(event, workbook, buildExportFilename('orders', parsedScope.suffix), truncated)
})
