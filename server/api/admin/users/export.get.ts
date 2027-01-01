import ExcelJS from 'exceljs'
import type { RowDataPacket } from 'mysql2/promise'
import { accountRoles } from '../../../../shared/accountPolicy'
import { writeAdminAudit } from '../../../utils/adminAudit'
import {
    buildExportFilename,
    createStyledSheet,
    formatBangkokTimestamp,
    parseExportScope,
    sendXlsxResponse,
} from '../../../utils/xlsxExport'

const statusLabel = (status: unknown) => {
    if (status === 'active') return 'เปิดใช้งาน'
    if (status === 'pending') return 'ยังไม่ตั้งรหัสผ่าน'
    if (status === 'suspended') return 'ระงับใช้งาน'
    return String(status ?? '')
}

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const query = getQuery(event) as Record<string, unknown>
    const parsedScope = parseExportScope(query, 'all')

    const q = typeof query.q === 'string' ? query.q.trim() : ''
    const role = typeof query.role === 'string' ? query.role.trim() : ''
    const status = typeof query.status === 'string' ? query.status.trim() : ''

    if (role && !accountRoles.includes(role as (typeof accountRoles)[number])) {
        throw createError({ statusCode: 400, message: 'Invalid role filter' })
    }
    if (status && !['active', 'pending', 'suspended'].includes(status)) {
        throw createError({ statusCode: 400, message: 'Invalid user status filter' })
    }

    const conditions: string[] = []
    const params: (string | number)[] = []

    if (parsedScope.fromUtcSql) {
        conditions.push('created_at >= ?')
        params.push(parsedScope.fromUtcSql)
    }
    if (parsedScope.toUtcExclusiveSql) {
        conditions.push('created_at < ?')
        params.push(parsedScope.toUtcExclusiveSql)
    }
    if (role) {
        conditions.push('role = ?')
        params.push(role)
    }
    if (status) {
        conditions.push('status = ?')
        params.push(status)
    }
    if (q) {
        const like = `%${q}%`
        conditions.push('(email LIKE ? OR role LIKE ? OR CAST(id AS CHAR) LIKE ?)')
        params.push(like, like, like)
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const fetchLimit = parsedScope.limit + 1

    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT id, email, role, status, created_at
        FROM users
        ${whereSql}
        ORDER BY created_at DESC, id DESC
        LIMIT ?
    `, [...params, fetchLimit])

    const truncated = rows.length > parsedScope.limit
    const users = rows.slice(0, parsedScope.limit)

    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Yi Peng Festival Admin'
    workbook.created = new Date()

    createStyledSheet(workbook, 'รายชื่อผู้ใช้งาน', [
        { header: 'ID', key: 'id', width: 10, align: 'center' },
        { header: 'อีเมล', key: 'email', width: 32 },
        { header: 'บทบาท', key: 'role', width: 14, align: 'center' },
        { header: 'สถานะ', key: 'status', width: 18, align: 'center' },
        { header: 'วันที่สร้าง (ไทย)', key: 'created_at', width: 20, align: 'center' },
    ], users.map(row => ({
        id: row.id,
        email: row.email ?? '',
        role: String(row.role ?? '').toUpperCase(),
        status: statusLabel(row.status),
        created_at: formatBangkokTimestamp(row.created_at),
    })))

    const changes: { label: string, after: string | number }[] = [
        { label: 'ขอบเขตข้อมูล', after: parsedScope.label },
        { label: 'จำนวนผู้ใช้งาน', after: users.length },
    ]
    if (q) changes.push({ label: 'คำค้นหา', after: q })
    if (role) changes.push({ label: 'บทบาท', after: role })
    if (status) changes.push({ label: 'สถานะ', after: statusLabel(status) })
    if (truncated) changes.push({ label: 'หมายเหตุ', after: 'ตัดข้อมูลตามขีดจำกัดสูงสุด' })

    await writeAdminAudit(db, actor, {
        action: 'users_exported',
        details: { changes },
    })

    return sendXlsxResponse(event, workbook, buildExportFilename('users', parsedScope.suffix), truncated)
})
