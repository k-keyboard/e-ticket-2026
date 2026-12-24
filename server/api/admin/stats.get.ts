import type { RowDataPacket } from 'mysql2/promise'
import { dashboardOrderYearFilter, dashboardYear } from '../../utils/dashboardYear'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    const { year, years } = await dashboardYear(db, getQuery(event).year)
    const orderFilter = dashboardOrderYearFilter(year)
    const ticketFilter = year === null ? '' : ' AND event_year = ?'
    const args = year === null ? [] : [year]
    const [[stats]] = await db.query<RowDataPacket[]>(`
        SELECT
            COALESCE(SUM(o.total_amount), 0) AS totalRevenue,
            SUM(p.fee_minor) AS feeMinor,
            SUM(p.net_minor) AS netMinor,
            COUNT(*) - COUNT(p.net_minor) AS unsyncedOrders,
            COUNT(CASE WHEN LEFT(o.stripe_session_id, 3) = 'cs_' AND p.net_minor IS NULL THEN 1 END) AS syncableOrders,
            (SELECT COUNT(*) FROM order_tickets WHERE 1 = 1${ticketFilter}) AS ticketsSold,
            (SELECT COUNT(*) FROM users) AS totalUsers,
            (SELECT COUNT(*) FROM order_tickets WHERE is_used = 1${ticketFilter}) AS redeemedTotal
        FROM orders o LEFT JOIN order_stripe_payment_details p ON p.order_id = o.id
        WHERE o.payment_status = 'paid' AND o.currency = 'thb'${orderFilter}
    `, [...args, ...args, ...args])
    const [recentOrders] = await db.query<RowDataPacket[]>(`
        SELECT o.id, o.customer_email, o.total_amount, o.currency, o.payment_status, o.created_at,
            p.payment_method_type, p.fee_minor, p.net_minor,
            (o.currency = 'thb' AND COALESCE(LEFT(o.stripe_session_id, 3) = 'cs_', 0)) AS stripe_syncable
        FROM orders o LEFT JOIN order_stripe_payment_details p ON p.order_id = o.id AND o.currency = 'thb' AND o.payment_status = 'paid'
        WHERE 1 = 1${orderFilter}
        ORDER BY o.created_at DESC, o.id DESC LIMIT 5
    `, args)
    return {
        year, years,
        summary: {
            totalRevenue: Number(stats.totalRevenue),
            feeMinor: stats.feeMinor === null ? null : Number(stats.feeMinor),
            netMinor: stats.netMinor === null ? null : Number(stats.netMinor),
            unsyncedOrders: Number(stats.unsyncedOrders),
            syncableOrders: Number(stats.syncableOrders),
            ticketsSold: Number(stats.ticketsSold),
            totalUsers: Number(stats.totalUsers),
            redeemedTotal: Number(stats.redeemedTotal),
        },
        recentOrders,
    }
})