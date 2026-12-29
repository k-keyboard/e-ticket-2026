import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { readOrderStripePayment, syncOrderStripePayments } from '../server/utils/orderStripePayment.ts'
import { dashboardOrderYearFilter, dashboardYear } from '../server/utils/dashboardYear.ts'

const stripe = resolveSession => ({ checkout: { sessions: { retrieve: async (id, options) => {
    assert.deepEqual(options.expand, ['payment_intent.latest_charge.balance_transaction'])
    return resolveSession(id)
} } } })
const paid = (method, fee) => ({
    mode: 'payment', payment_status: 'paid', amount_total: 599900, currency: 'thb',
    payment_method_types: ['card', 'promptpay'],
    payment_intent: { status: 'succeeded', latest_charge: {
        id: 'ch_fixture', status: 'succeeded', paid: true, captured: true, currency: 'thb', amount_captured: 599900,
        payment_method_details: { type: method },
        balance_transaction: fee === null ? null : { id: 'txn_fixture', source: 'ch_fixture', amount: 599900, currency: 'thb', fee, net: 599900 - fee },
    } },
})

test('uses the succeeded charge method and exact fee/net, not enabled methods or a percentage', async () => {
    for (const [method, fee] of [['promptpay', 9987], ['card', 25179], ['card', 0]]) {
        const result = await readOrderStripePayment(stripe(() => paid(method, fee)), 'cs_fixture', '5999.00')
        assert.equal(result.method, method)
        assert.equal(result.balance.fee, fee)
        assert.equal(result.balance.net, 599900 - fee)
    }
})

test('keeps a known method while balance is pending; rejects mismatched financial data', async () => {
    assert.deepEqual(await readOrderStripePayment(stripe(() => paid('promptpay', null)), 'cs_fixture', 5999), { method: 'promptpay', balance: null })
    await assert.rejects(readOrderStripePayment(stripe(() => paid('card', 100)), 'cs_fixture', '5999.01'), /session does not match/)
    const otherCurrency = paid('card', 100)
    otherCurrency.payment_intent.latest_charge.balance_transaction.currency = 'usd'
    await assert.rejects(readOrderStripePayment(stripe(() => otherCurrency), 'cs_fixture', 5999), /Balance transaction does not match/)
})

test('a batch backfills paid orders, stores unknown fees as NULL and tolerates Stripe lookup failures', async () => {
    const writes = []
    const db = { query: async (sql, args) => {
        if (sql.includes('SELECT o.id')) {
            assert.match(sql, /o.payment_status = 'paid'/)
            assert.match(sql, /LIMIT 10/)
            assert.match(sql, /EXISTS \(SELECT 1 FROM order_tickets ot WHERE ot.order_id = o.id AND ot.event_year = \?\)/)
            assert.deepEqual(args, [2027])
            return [[['cs_complete', 1], ['cs_pending', 2], ['cs_unavailable', 3]].map(([stripe_session_id, id]) => ({ id, stripe_session_id, total_amount: '5999.00' }))]
        }
        writes.push({ sql, args })
        return [{}]
    } }
    const result = await syncOrderStripePayments(db, stripe(id => {
        if (id === 'cs_unavailable') throw new Error('not found')
        return id === 'cs_complete' ? paid('card', 25179) : paid('promptpay', null)
    }), 2027)
    assert.deepEqual(result, { checked: 3, ready: 1, pending: 1, failed: 1 })
    const updates = writes.filter(write => write.sql.includes('SET payment_method_type')).map(write => write.args)
    assert.deepEqual(updates.sort((a, b) => a.at(-1) - b.at(-1)), [
        ['card', 'txn_fixture', 25179, 574721, 1], ['promptpay', null, null, null, 2],
    ])
})

const handler = (path, deps) => {
    const source = stripTypeScriptTypes(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
        .replace(/^import .*$/gm, '').replace('export default ', 'return ')
    return new Function('defineEventHandler', ...Object.keys(deps), source)(fn => fn, ...Object.values(deps))
}

test('stats requires admin access, keeps fee and net unknown without Stripe details, and never fetches Stripe', async () => {
    let allowed = false
    let queries = 0
    const filters = []
    const route = handler('server/api/admin/stats.get.ts', {
        dashboardOrderYearFilter, dashboardYear,
        getQuery: event => event,
        requireAccountAdmin: async () => { if (!allowed) throw Object.assign(new Error('forbidden'), { statusCode: 403 }) },
        setResponseHeader: (_, key, value) => assert.deepEqual([key, value], ['Cache-Control', 'private, no-store']),
        db: { query: async (sql, args) => {
            queries++
            if (sql.includes('SELECT DISTINCT event_year')) {
                assert.match(sql, /ORDER BY event_year DESC/)
                return [[{ event_year: 2027 }, { event_year: 2026 }]]
            }
            assert.equal(sql.includes('AND EXISTS (SELECT 1 FROM order_tickets ot WHERE ot.order_id = o.id AND ot.event_year = ?)'), args.length > 0)
            assert.equal((sql.match(/\?/g) || []).length, args.length)
            filters.push(args)
            if (sql.includes('AS totalRevenue')) return [[{ totalRevenue: '5999.00', feeMinor: null, netMinor: null, unsyncedOrders: 1, syncableOrders: 1, ticketsSold: 1, totalUsers: 2, redeemedTotal: 0 }]]
            return [[{ id: 1, payment_method_type: 'promptpay' }]]
        } },
    })
    await assert.rejects(route({}), { statusCode: 403 })
    assert.equal(queries, 0)
    allowed = true
    const { summary, recentOrders, year, years } = await route({ year: 'latest' })
    assert.equal(year, 2027)
    assert.deepEqual(years, [2027, 2026])
    assert.equal(summary.totalRevenue, 5999)
    assert.equal(summary.feeMinor, null)
    assert.equal(summary.netMinor, null)
    assert.equal(summary.unsyncedOrders, 1)
    assert.equal(recentOrders[0].payment_method_type, 'promptpay')
    assert.equal((await route({ year: '2026' })).year, 2026)
    assert.equal((await route({ year: 'all' })).year, null)
    assert.deepEqual(filters, [[2027, 2027, 2027], [2027], [2026, 2026, 2026], [2026], [], []])
})

test('latest falls back to all years when no ticket has a year', async () => {
    assert.deepEqual(await dashboardYear({ query: async () => [[]] }, undefined), { year: null, years: [] })
})

test('rejects invalid event-year filters before querying the database', async () => {
    const source = stripTypeScriptTypes(readFileSync(new URL('../server/utils/dashboardYear.ts', import.meta.url), 'utf8'))
        .replace(/^import .*$/gm, '').replace(/^export /gm, '')
    const parseYear = new Function('createError', `${source}\nreturn dashboardYear`)(error => error)
    const db = { query: () => assert.fail('must not query for an invalid year') }
    for (const invalid of ['2027-01-01', '2027 OR 1=1', '', ['2026', '2027']]) {
        await assert.rejects(parseYear(db, invalid), { statusCode: 400 })
    }
})

test('sync uses the requested year, or all years for callers without a filter', async () => {
    const db = {}
    const route = handler('server/api/admin/stripe-payments/sync.post.ts', {
        requireAccountAdmin: async () => {},
        setResponseHeader: (_, key, value) => assert.deepEqual([key, value], ['Cache-Control', 'private, no-store']),
        getQuery: event => event,
        db,
        dashboardYear: async (database, requested) => {
            assert.equal(database, db)
            return { year: requested === 'all' ? null : Number(requested) }
        },
        useServerStripe: () => 'stripe-client',
        syncOrderStripePayments: (database, stripeClient, year) => {
            assert.equal(database, db)
            assert.equal(stripeClient, 'stripe-client')
            return year
        },
    })
    assert.equal(await route({ year: '2026' }), 2026)
    assert.equal(await route({}), null)
})

test('sync checks admin authorization before constructing a Stripe client or querying orders', async () => {
    const route = handler('server/api/admin/stripe-payments/sync.post.ts', {
        requireAccountAdmin: async () => { throw Object.assign(new Error('forbidden'), { statusCode: 403 }) },
        useServerStripe: () => assert.fail('must not create a Stripe client'),
        syncOrderStripePayments: () => assert.fail('must not sync orders'),
    })
    await assert.rejects(route({}), { statusCode: 403 })
})