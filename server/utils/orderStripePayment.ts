import type Stripe from 'stripe'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { dashboardOrderYearFilter } from './dashboardYear.ts'

type PaymentOrder = RowDataPacket & { id: number | string, stripe_session_id: string, total_amount: number | string }
type PaymentDetails = { method: string | null, balance: Stripe.BalanceTransaction | null }

function thbMinor(amount: number | string) {
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(amount))
    if (!match) return null
    const value = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
    return Number.isSafeInteger(value) && value > 0 ? value : null
}

export async function readOrderStripePayment(stripe: Stripe, sessionId: string, total: number | string): Promise<PaymentDetails> {
    const amount = thbMinor(total)
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['payment_intent.latest_charge.balance_transaction'],
    }, { timeout: 4000, maxNetworkRetries: 0 })
    if (amount === null || session.mode !== 'payment' || session.payment_status !== 'paid' || session.currency !== 'thb' || session.amount_total !== amount) {
        throw new Error('Checkout session does not match the paid THB order')
    }
    const intent = session.payment_intent
    if (!intent || typeof intent === 'string' || intent.status !== 'succeeded') return { method: null, balance: null }
    const charge = intent.latest_charge
    if (!charge || typeof charge === 'string' || charge.status !== 'succeeded' || !charge.paid || !charge.captured) {
        return { method: null, balance: null }
    }
    if (charge.currency !== 'thb' || charge.amount_captured !== amount) throw new Error('Charge does not match the paid THB order')

    const method = charge.payment_method_details?.type ?? null
    const balance = charge.balance_transaction
    if (!balance || typeof balance === 'string') return { method, balance: null }
    const source = typeof balance.source === 'string' ? balance.source : balance.source?.id
    if (source !== charge.id || balance.currency !== 'thb' || balance.amount !== amount ||
        !Number.isSafeInteger(balance.fee) || !Number.isSafeInteger(balance.net) || balance.net !== amount - balance.fee) {
        throw new Error('Balance transaction does not match the paid THB charge')
    }
    return { method, balance }
}

export async function syncOrderStripePayments(db: Pool, stripe: Stripe, year: number | null = null) {
    // Untouched orders go first. Retrying pending/failed orders after a cooldown lets a batch make progress.
    const [orders] = await db.query<PaymentOrder[]>(`
        SELECT o.id, o.stripe_session_id, o.total_amount
        FROM orders o LEFT JOIN order_stripe_payment_details p ON p.order_id = o.id
        WHERE o.payment_status = 'paid' AND o.currency = 'thb' AND LEFT(o.stripe_session_id, 3) = 'cs_'
          AND p.balance_transaction_id IS NULL
          AND (p.checked_at IS NULL OR p.checked_at <= UTC_TIMESTAMP(6) - INTERVAL 2 MINUTE)
          ${dashboardOrderYearFilter(year)}
        ORDER BY p.checked_at ASC, o.id ASC LIMIT 10
    `, year === null ? [] : [year])
    const results = { checked: orders.length, ready: 0, pending: 0, failed: 0 }
    await Promise.all(orders.map(async order => {
        let details: PaymentDetails = { method: null, balance: null }
        let failed = false
        try {
            details = await readOrderStripePayment(stripe, order.stripe_session_id, order.total_amount)
        } catch {
            failed = true
        }
        // Update only this order on a duplicate. A duplicate Stripe transaction for another order is an error.
        await db.query(`INSERT INTO order_stripe_payment_details (order_id, checked_at)
            VALUES (?, UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE checked_at = UTC_TIMESTAMP(6)`, [order.id])
        if (details.method || details.balance) {
            try {
                await db.query(`UPDATE order_stripe_payment_details
                    SET payment_method_type = COALESCE(?, payment_method_type), balance_transaction_id = ?, fee_minor = ?, net_minor = ?
                    WHERE order_id = ? AND balance_transaction_id IS NULL`, [details.method, details.balance?.id ?? null,
                    details.balance?.fee ?? null, details.balance?.net ?? null, order.id])
            } catch (error) {
                if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error
                failed = true
            }
        }
        if (failed) results.failed++
        else if (details.balance) results.ready++
        else results.pending++
    }))
    return results
}