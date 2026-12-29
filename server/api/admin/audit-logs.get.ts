import type { RowDataPacket } from 'mysql2/promise'
import { auditActions } from '../../../shared/adminAudit'

const dayStart = (value: unknown, nextDay = false) => {
    if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return null
    const midnight = new Date(`${value}T00:00:00+07:00`)
    if (!Number.isFinite(midnight.getTime()) || new Date(midnight.getTime() + 25200000).toISOString().slice(0, 10) !== value) return null
    return new Date(midnight.getTime() + (nextDay ? 86400000 : 0)).toISOString().slice(0, 19).replace('T', ' ')
}

const normalizeDetails = (value: unknown) => {
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value)
        } catch {
            return null
        }
    }
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null
}

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    if (actor.role !== 'owner') throw createError({ statusCode: 403, message: 'Owner access required' })
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    const query = getQuery(event)
    const conditions: string[] = []
    const params: string[] = []
    const invalid = () => createError({ statusCode: 400, message: 'Invalid audit log filters or pagination' })
    const add = (condition: string, value: string | null) => {
        if (value === null) throw invalid()
        conditions.push(condition)
        params.push(value)
    }
    if (query.from !== undefined) add('occurred_at >= ?', dayStart(query.from))
    if (query.to !== undefined) add('occurred_at < ?', dayStart(query.to, true))
    if (typeof query.from === 'string' && typeof query.to === 'string' && query.from > query.to) throw invalid()
    if (query.action !== undefined) add('action = ?', auditActions.find(action => action === query.action) ?? null)
    if (query.actor !== undefined) {
        const email = typeof query.actor === 'string' ? query.actor.trim() : ''
        add('actor_email = ?', email.length > 0 && email.length <= 255 ? email : null)
    }
    const select = `SELECT CAST(id AS CHAR) AS id,
        actor_email, actor_role, action, CAST(target_id AS CHAR) AS target_id, details, editor_open_seconds,
        DATE_FORMAT(occurred_at, '%Y-%m-%dT%H:%i:%sZ') AS occurred_at FROM admin_audit_logs`
    const where = () => conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

    // Preserve the cursor contract for clients that don't request numbered pages.
    if (query.page === undefined && query.pageSize === undefined) {
        if (query.before !== undefined) add('id < ?', typeof query.before === 'string' && /^[1-9]\d{0,19}$/.test(query.before) ? query.before : null)
        const [rows] = await db.query<RowDataPacket[]>(`${select} ${where()} ORDER BY admin_audit_logs.id DESC LIMIT 51`, params)
        const items = rows.slice(0, 50).map(row => ({ ...row, details: normalizeDetails(row.details) }))
        return { items, next: rows.length > 50 ? items[49].id : null }
    }

    const positiveInteger = (value: unknown, fallback: number) => {
        if (value === undefined) return fallback
        if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw invalid()
        return Number(value)
    }
    const requestedPage = positiveInteger(query.page, 1)
    const pageSize = positiveInteger(query.pageSize, 10)
    if (![10, 20, 50, 100].includes(pageSize) || query.before !== undefined) throw invalid()

    const filter = where()
    const [counts] = await db.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM admin_audit_logs ${filter}`, params)
    const total = Number(counts[0]!.total)
    const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)))
    if (!total) return { items: [], total, page, pageSize }

    const [rows] = await db.query<RowDataPacket[]>(`${select} ${filter}
        ORDER BY admin_audit_logs.occurred_at DESC, admin_audit_logs.id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize])
    return { items: rows.map(row => ({ ...row, details: normalizeDetails(row.details) })), total, page, pageSize }
})