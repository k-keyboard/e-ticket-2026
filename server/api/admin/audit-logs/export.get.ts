import ExcelJS from 'exceljs'
import type { RowDataPacket } from 'mysql2/promise'
import { auditActions, auditMutationLabels, type AuditAction } from '../../../../shared/adminAudit'
import { writeAdminAudit } from '../../../utils/adminAudit'
import {
    buildExportFilename,
    createStyledSheet,
    formatBangkokTimestamp,
    parseExportScope,
    sendXlsxResponse,
} from '../../../utils/xlsxExport'

const actionLabels: Record<AuditAction, string> = {
    ...auditMutationLabels,
    login: 'เข้าสู่ระบบ',
    logout: 'ออกจากระบบ',
    ticket_updated: 'แก้ไขตั๋ว',
    ticket_inclusions_updated: 'แก้ไขรายละเอียดตั๋ว',
    article_created: 'สร้างบทความ',
    article_updated: 'แก้ไขบทความ',
    article_deleted: 'ลบบทความ',
}

const normalizeDetails = (value: unknown) => {
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value)
        } catch {
            return null
        }
    }
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : null
}

const formatDetailsSummary = (details: Record<string, unknown> | null) => {
    if (!details) return ''
    if (Array.isArray(details.changes)) {
        return details.changes
            .map((item) => {
                if (!item || typeof item !== 'object') return ''
                const c = item as { label?: string, before?: unknown, after?: unknown }
                if (c.before !== undefined && c.after !== undefined) {
                    return `${c.label ?? ''}: ${String(c.before)} → ${String(c.after)}`
                }
                return `${c.label ?? ''}: ${String(c.after ?? c.before ?? '')}`
            })
            .filter(Boolean)
            .join(' | ')
    }
    if (details.title) return String(details.title)
    if (details.before || details.after) {
        return `${JSON.stringify(details.before ?? {})} → ${JSON.stringify(details.after ?? {})}`
    }
    return JSON.stringify(details)
}

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    if (actor.role !== 'owner') {
        throw createError({ statusCode: 403, message: 'Owner access required' })
    }

    const query = getQuery(event) as Record<string, unknown>
    const parsedScope = parseExportScope(query, 'days')

    const conditions: string[] = []
    const params: (string | number)[] = []

    if (parsedScope.fromUtcSql) {
        conditions.push('occurred_at >= ?')
        params.push(parsedScope.fromUtcSql)
    }
    if (parsedScope.toUtcExclusiveSql) {
        conditions.push('occurred_at < ?')
        params.push(parsedScope.toUtcExclusiveSql)
    }

    const actorFilter = typeof query.actor === 'string' ? query.actor.trim() : ''
    if (actorFilter) {
        if (actorFilter.length > 255) {
            throw createError({ statusCode: 400, message: 'Invalid actor filter' })
        }
        conditions.push('actor_email = ?')
        params.push(actorFilter)
    }

    const actionFilter = typeof query.action === 'string' ? query.action.trim() : ''
    if (actionFilter) {
        const matched = auditActions.find(a => a === actionFilter)
        if (!matched) {
            throw createError({ statusCode: 400, message: 'Invalid action filter' })
        }
        conditions.push('action = ?')
        params.push(matched)
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const fetchLimit = parsedScope.limit + 1

    const [rows] = await db.query<RowDataPacket[]>(`
        SELECT
            CAST(id AS CHAR) AS id,
            actor_email,
            actor_role,
            action,
            CAST(target_id AS CHAR) AS target_id,
            details,
            editor_open_seconds,
            DATE_FORMAT(occurred_at, '%Y-%m-%dT%H:%i:%sZ') AS occurred_at
        FROM admin_audit_logs
        ${whereSql}
        ORDER BY occurred_at DESC, id DESC
        LIMIT ?
    `, [...params, fetchLimit])

    const truncated = rows.length > parsedScope.limit
    const items = rows.slice(0, parsedScope.limit)

    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Yi Peng Festival Admin'
    workbook.created = new Date()

    createStyledSheet(workbook, 'ประวัติกิจกรรม', [
        { header: 'เวลา (ไทย)', key: 'occurred_at', width: 20, align: 'center' },
        { header: 'อีเมลผู้ใช้', key: 'actor_email', width: 28 },
        { header: 'บทบาท', key: 'actor_role', width: 12, align: 'center' },
        { header: 'กิจกรรม', key: 'action_label', width: 28 },
        { header: 'รหัสเป้าหมาย', key: 'target_id', width: 14, align: 'center' },
        { header: 'รายละเอียด', key: 'details_summary', width: 48 },
        { header: 'เวลาเปิดหน้าแก้ไข (วินาที)', key: 'editor_open_seconds', width: 24, numFmt: '#,##0', align: 'right' },
    ], items.map((row) => {
        const details = normalizeDetails(row.details)
        return {
            occurred_at: formatBangkokTimestamp(row.occurred_at),
            actor_email: row.actor_email ?? '',
            actor_role: row.actor_role ?? '',
            action_label: actionLabels[row.action as AuditAction] ?? String(row.action ?? ''),
            target_id: row.target_id ?? '',
            details_summary: formatDetailsSummary(details),
            editor_open_seconds: row.editor_open_seconds == null ? '' : Number(row.editor_open_seconds),
        }
    }))

    const changes: { label: string, after: string | number }[] = [
        { label: 'ขอบเขตข้อมูล', after: parsedScope.label },
        { label: 'จำนวนรายการ', after: items.length },
    ]
    if (actorFilter) changes.push({ label: 'กรองอีเมลผู้ใช้', after: actorFilter })
    if (actionFilter) changes.push({ label: 'กรองกิจกรรม', after: actionLabels[actionFilter as AuditAction] ?? actionFilter })
    if (truncated) changes.push({ label: 'หมายเหตุ', after: 'ตัดข้อมูลตามขีดจำกัดสูงสุด' })

    await writeAdminAudit(db, actor, {
        action: 'audit_logs_exported',
        details: { changes },
    })

    return sendXlsxResponse(event, workbook, buildExportFilename('audit_logs', parsedScope.suffix), truncated)
})
