import ExcelJS from 'exceljs'
import type { H3Event } from 'h3'

export const MAX_EXPORT_ROWS = 10_000

export type ExportScopeKind = 'days' | 'range' | 'limit' | 'all'

export interface ParsedExportScope {
    scope: ExportScopeKind
    days?: number
    from?: string
    to?: string
    fromUtcSql?: string
    toUtcExclusiveSql?: string
    limit: number
    suffix: string
    label: string
}

export interface ExcelColumnDef {
    header: string
    key: string
    width?: number
    numFmt?: string
    align?: 'left' | 'center' | 'right'
}

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000
const ALLOWED_DAYS = new Set([7, 30, 90])

const toUtcSql = (date: Date) => date.toISOString().slice(0, 19).replace('T', ' ')

export const bangkokToday = (now = new Date()) =>
    new Date(now.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10)

export const bangkokDayStartUtcSql = (value: string, nextDay = false): string | null => {
    if (!/^20\d\d-\d\d-\d\d$/.test(value)) return null
    const midnight = new Date(`${value}T00:00:00+07:00`)
    if (!Number.isFinite(midnight.getTime())) return null
    if (new Date(midnight.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10) !== value) return null
    return toUtcSql(new Date(midnight.getTime() + (nextDay ? 86_400_000 : 0)))
}

export const formatBangkokTimestamp = (value: unknown): string => {
    if (!value) return ''
    const date = value instanceof Date ? value : new Date(String(value))
    if (!Number.isFinite(date.getTime())) return String(value)
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).format(date).replace(',', '')
}

export const buildExportFilename = (prefix: string, suffix: string, now = new Date()) => {
    const bangkok = new Date(now.getTime() + BANGKOK_OFFSET_MS).toISOString()
    const stamp = bangkok.slice(0, 16).replace(/[-:]/g, '').replace('T', '_')
    return `${prefix}_${suffix}_${stamp}.xlsx`
}

export const parseExportScope = (
    query: Record<string, unknown>,
    defaultScope: ExportScopeKind = 'all',
    now = new Date(),
): ParsedExportScope => {
    const rawScope = typeof query.scope === 'string' && query.scope.trim() ? query.scope.trim() : defaultScope
    if (!['days', 'range', 'limit', 'all'].includes(rawScope)) {
        throw createError({ statusCode: 400, message: 'Invalid export scope' })
    }
    const scope = rawScope as ExportScopeKind

    if (scope === 'days') {
        const rawDays = query.days === undefined ? 30 : Number(query.days)
        if (!Number.isInteger(rawDays) || !ALLOWED_DAYS.has(rawDays)) {
            throw createError({ statusCode: 400, message: 'Export days must be 7, 30, or 90' })
        }
        const today = bangkokToday(now)
        const startMidnight = new Date(`${today}T00:00:00+07:00`)
        const fromDate = new Date(startMidnight.getTime() - (rawDays - 1) * 86_400_000)
        const toExclusive = new Date(startMidnight.getTime() + 86_400_000)
        return {
            scope,
            days: rawDays,
            fromUtcSql: toUtcSql(fromDate),
            toUtcExclusiveSql: toUtcSql(toExclusive),
            limit: MAX_EXPORT_ROWS,
            suffix: `last${rawDays}d`,
            label: `${rawDays} วันล่าสุด`,
        }
    }

    if (scope === 'range') {
        const from = typeof query.from === 'string' ? query.from.trim() : ''
        const to = typeof query.to === 'string' ? query.to.trim() : ''
        if (!from || !to) {
            throw createError({ statusCode: 400, message: 'Both from and to dates are required for range export' })
        }
        const fromUtcSql = bangkokDayStartUtcSql(from)
        const toUtcExclusiveSql = bangkokDayStartUtcSql(to, true)
        if (!fromUtcSql || !toUtcExclusiveSql || from > to) {
            throw createError({ statusCode: 400, message: 'Invalid export date range' })
        }
        return {
            scope,
            from,
            to,
            fromUtcSql,
            toUtcExclusiveSql,
            limit: MAX_EXPORT_ROWS,
            suffix: `${from}_${to}`,
            label: `${from} ถึง ${to}`,
        }
    }

    if (scope === 'limit') {
        const raw = typeof query.limit === 'string' ? query.limit.trim() : String(query.limit ?? '100')
        if (!/^[1-9]\d*$/.test(raw)) {
            throw createError({ statusCode: 400, message: 'Invalid export limit' })
        }
        const parsed = Number(raw)
        if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_EXPORT_ROWS) {
            throw createError({ statusCode: 400, message: `Export limit must be between 1 and ${MAX_EXPORT_ROWS}` })
        }
        return {
            scope,
            limit: parsed,
            suffix: `top${parsed}`,
            label: `${parsed} รายการล่าสุด`,
        }
    }

    return {
        scope: 'all',
        limit: MAX_EXPORT_ROWS,
        suffix: 'all',
        label: `ทั้งหมด (สูงสุด ${MAX_EXPORT_ROWS.toLocaleString('en-US')} รายการ)`,
    }
}

/**
 * Prevent Excel / CSV formula injection by prefixing risky string cells with a single quote.
 */
export const sanitizeExcelCell = (value: unknown): string | number | boolean | null => {
    if (value === null || value === undefined) return ''
    if (typeof value === 'number') return Number.isFinite(value) ? value : ''
    if (typeof value === 'boolean') return value
    const text = String(value)
    if (/^[=+\-@\t\r]/.test(text)) {
        return `'${text}`
    }
    return text
}

export const createStyledSheet = (
    workbook: ExcelJS.Workbook,
    sheetName: string,
    columns: ExcelColumnDef[],
    rows: Record<string, unknown>[],
) => {
    const sheet = workbook.addWorksheet(sheetName, {
        views: [{ state: 'frozen', ySplit: 1 }],
    })

    sheet.columns = columns.map(col => ({
        header: col.header,
        key: col.key,
        width: col.width ?? Math.max(14, Math.min(44, col.header.length + 6)),
    }))

    const headerRow = sheet.getRow(1)
    headerRow.height = 24
    headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Arial', size: 10 }
        cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF0F172A' },
        }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFD4AF37' } },
        }
    })

    rows.forEach((row) => {
        const sanitized: Record<string, string | number | boolean | null> = {}
        for (const col of columns) {
            sanitized[col.key] = sanitizeExcelCell(row[col.key])
        }
        const added = sheet.addRow(sanitized)
        columns.forEach((col, index) => {
            const cell = added.getCell(index + 1)
            cell.font = { name: 'Arial', size: 10 }
            cell.alignment = { vertical: 'middle', horizontal: col.align ?? 'left' }
            if (col.numFmt && typeof cell.value === 'number') {
                cell.numFmt = col.numFmt
            }
        })
    })

    // Gentle auto-width adjustment based on cell content length
    columns.forEach((col, index) => {
        if (col.width) return
        let maxLen = col.header.length
        for (const row of rows.slice(0, 200)) {
            const len = String(row[col.key] ?? '').length
            if (len > maxLen) maxLen = len
        }
        sheet.getColumn(index + 1).width = Math.max(14, Math.min(48, maxLen + 4))
    })

    sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: columns.length },
    }

    return sheet
}

export const sendXlsxResponse = async (
    event: H3Event,
    workbook: ExcelJS.Workbook,
    filename: string,
    truncated = false,
) => {
    const buffer = await workbook.xlsx.writeBuffer()
    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_')
    setResponseHeader(event, 'Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    setResponseHeader(event, 'Content-Disposition', `attachment; filename="${safeFilename}"`)
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
    if (truncated) {
        setResponseHeader(event, 'X-Export-Truncated', 'true')
    }
    setResponseHeader(event, 'Access-Control-Expose-Headers', 'Content-Disposition, X-Export-Truncated')
    return Buffer.from(buffer)
}
