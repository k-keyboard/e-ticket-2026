import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { resolvePurchasedTicketEvent } from '../shared/purchasedTicketEvent.ts'
import { withAdminAuditTransaction } from '../server/utils/adminAudit.ts'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const createError = ({ statusCode, message, statusMessage }) => Object.assign(new Error(message ?? statusMessage), { statusCode })
function load(path, mocks) {
    const source = stripTypeScriptTypes(read(`server/api/${path}.ts`)).replace(/^import .*$/gm, '').replace('export default ', 'return ')
    const deps = {
        defineEventHandler: handler => handler, requireAccountAdmin: async () => ({ id: 1, role: 'staff', email: 'staff@example.test' }), requireAccount: async () => ({ id: 12 }),
        withAdminAuditTransaction, writeAdminAudit: async () => {},
        createError, setResponseHeader: () => {}, readBody: async event => event.body,
        getRouterParam: event => event.id, resolvePurchasedTicketEvent, ...mocks,
    }
    return new Function(...Object.keys(deps), source)(...Object.values(deps))
}

function transaction(query) {
    const steps = []
    const connection = { query, beginTransaction: async () => steps.push('begin'), commit: async () => steps.push('commit'),
        rollback: async () => steps.push('rollback'), release: () => steps.push('release') }
    return { steps, db: { getConnection: async () => connection } }
}

const product = { id: 'prod_fixture', name: 'Standard', description: null, images: [],
    default_price: { id: 'price_fixture', currency: 'thb', type: 'one_time', unit_amount: 10000, active: true } }
const listing = generator => async () => ({ products: { list: generator } })

test('admin can enter a final stock quantity, step it, and save zero but not invalid input', async () => {
    const page = read('app/pages/admin/tickets/index.vue')
    const source = page.match(/<script setup>([\s\S]*?)<\/script>/)[1]
        .replace(/^import\s+(?:\{[\s\S]*?\}|\w+)\s+from\s+['"][^'"]+['"]\s*$/gm, '')
    const calls = []
    const deps = {
        definePageMeta: () => {}, useHead: () => {}, useAuthStore: () => ({ token: 'fixture' }),
        useSessionFetch: () => async (...args) => { calls.push(args) },
        ref: value => ({ value }), computed: get => ({ get value() { return get() } }),
        useFetch: async () => ({ refresh: () => {} }), message: { success: () => {} },
    }
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
    const editor = await new AsyncFunction(...Object.keys(deps), `${source}
        return { openStockModal, stockInput, stepStock, handleSaveStock, stockAdjustment }
    `)(...Object.values(deps))
    const ticket = { id: 7, stock_quantity: 50, is_active: 'active' }
    editor.openStockModal(ticket)
    assert.equal(editor.stockInput.value, '50')
    for (const invalid of ['', '-1', '1.5', 'abc', '9007199254740992']) {
        editor.stockInput.value = invalid
        await editor.handleSaveStock()
    }
    assert.equal(calls.length, 0)
    editor.stockInput.value = '300'
    assert.equal(editor.stockAdjustment.value, 250)
    editor.stepStock(1)
    editor.stepStock(-1)
    assert.equal(calls.length, 0)
    await editor.handleSaveStock()
    editor.openStockModal(ticket)
    editor.stockInput.value = '0'
    editor.stepStock(-1)
    await editor.handleSaveStock()
    assert.deepEqual(calls.map(([url, { method, body }]) => [url, method, body]), [
        ['/api/tickets/7', 'PATCH', { stock_quantity: 300, is_active: 'active' }],
        ['/api/tickets/7', 'PATCH', { stock_quantity: 0, is_active: 'active' }],
    ])
    assert.match(page, /v-model:value="stockInput"[\s\S]*?inputmode="numeric"/)
})

test('complete sync archives missing packages without deletion and restores returning packages as suspended', async () => {
    for (const products of [[], [{ ...product, default_price: { ...product.default_price, active: false } }], [product]]) {
        const calls = []
        const tx = transaction(async (sql, params) => calls.push({ sql, params }))
        const sync = load('tickets/sync.post', { db: tx.db, useServerStripe: listing(async function* (options) {
            assert.equal(options.active, true)
            yield* products
        }) })
        const active = products.some(p => p.default_price.active)
        assert.deepEqual(await sync({}), { success: true, count: Number(active) })
        assert.deepEqual(tx.steps, ['begin', 'commit', 'release'])
        assert.equal(calls.length, active ? 2 : 1)
        const archive = calls.at(-1)
        assert.match(archive.sql, /SET is_active = 'suspended', stripe_missing_at = COALESCE/)
        assert.doesNotMatch(archive.sql, /deleted_at|order_tickets|DELETE FROM/i)
        assert.deepEqual(archive.params, active ? [[product.id]] : [])
        if (active) {
            assert.match(archive.sql, /stripe_product_id NOT IN/)
            assert.match(calls[0].sql, /IF\(stripe_missing_at IS NOT NULL OR deleted_at IS NOT NULL, 'suspended', is_active\)/)
            assert.match(calls[0].sql, /deleted_at = NULL, stripe_missing_at = NULL/)
            assert.doesNotMatch(calls[0].sql, /stock_quantity/)
        }
    }
})

test('partial or invalid Stripe listings do not write; a failed reconciliation rolls back', async () => {
    for (const listingError of [true, false]) {
        const sync = load('tickets/sync.post', { db: { getConnection: () => assert.fail('must not write') },
            useServerStripe: listing(async function* () {
                yield product
                if (listingError) throw new Error('page unavailable')
                yield { ...product, default_price: null }
            }) })
        await assert.rejects(sync({}), { statusCode: listingError ? 500 : 409 })
    }
    const tx = transaction(async sql => { if (/^\s*UPDATE/.test(sql)) throw new Error('database unavailable') })
    const sync = load('tickets/sync.post', { db: tx.db, useServerStripe: listing(async function* () { yield product }) })
    await assert.rejects(sync({}), { statusCode: 500 })
    assert.deepEqual(tx.steps, ['begin', 'rollback', 'release'])
})

test('only an unavailable package with no issued tickets can be hidden', async () => {
    for (const { missing, issued, status } of [
        { missing: true, issued: [], status: 200 }, { missing: false, issued: [], status: 409 },
        { missing: true, issued: [{ id: 1, is_used: 0 }], status: 409 },
        { missing: true, issued: [{ id: 2, is_used: 1 }], status: 409 },
    ]) {
        let writes = 0
        const tx = transaction(async (sql, params) => {
            assert.deepEqual(params, [9])
            if (sql.includes('FROM tickets')) {
                assert.match(sql, /FOR UPDATE/)
                return [[{ stripe_missing_at: missing ? new Date() : null }]]
            }
            if (sql.includes('FROM order_tickets')) {
                assert.match(sql, /FOR UPDATE/)
                assert.doesNotMatch(sql, /is_used|payment_status/)
                return [issued]
            }
            assert.match(sql, /UPDATE tickets SET deleted_at/)
            writes++
        })
        const remove = load('tickets/[id].delete', { db: tx.db })
        if (status === 200) assert.deepEqual(await remove({ id: '9' }), { success: true })
        else await assert.rejects(remove({ id: '9' }), { statusCode: status })
        assert.deepEqual(tx.steps, ['begin', status === 200 ? 'commit' : 'rollback', 'release'])
        assert.equal(writes, Number(status === 200))
    }
})

test('catalog and scanner administration requires Staff or Owner before external or DB work', async () => {
    for (const path of ['tickets/index.get', 'tickets/[id].delete', 'tickets/[id].patch', 'tickets/sync.post', 'tickets/scan.post']) {
        for (const statusCode of [401, 403]) {
            await assert.rejects(load(path, { requireAccountAdmin: async () => { throw createError({ statusCode }) } })({}), { statusCode })
        }
    }
    const catalog = load('tickets/index.get', { db: { query: async sql => {
        assert.match(sql, /EXISTS \(SELECT 1 FROM order_tickets ot WHERE ot.ticket_id = t.id\)/)
        assert.match(sql, /HAVING deleted_at IS NULL OR has_issued_tickets = 1/)
        return [[{ id: 9, deleted_at: new Date(), has_issued_tickets: 1 }, { id: 10, has_issued_tickets: 0 }]]
    } } })
    assert.deepEqual((await catalog({})).map(item => item.has_issued_tickets), [true, false])
})

test('archived packages cannot be reopened by PATCH and are excluded from public sales', async () => {
    const tx = transaction(async sql => {
        assert.match(sql, /SELECT.*FOR UPDATE/)
        return [[{ stripe_missing_at: new Date() }]]
    })
    await assert.rejects(load('tickets/[id].patch', { db: tx.db })({ id: '9', body: { is_active: 'active', stock_quantity: 1 } }), { statusCode: 409 })
    assert.deepEqual(tx.steps, ['begin', 'rollback', 'release'])
    for (const path of ['tickets/active.get', 'tickets/details.get', 'stripe/checkout.post']) {
        assert.match(read(`server/api/${path}.ts`), /AND t.stripe_missing_at IS NULL/)
    }
    for (const path of ['admin/event-editions/bind-ticket.put', 'admin/tickets/[id]/inclusions.put']) {
        assert.match(read(`server/api/${path}.ts`), /AND stripe_missing_at IS NULL FOR UPDATE/)
    }
    const page = read('app/pages/admin/tickets/index.vue')
    assert.match(page, /canDelete\(record\)/)
    assert.match(page, /canDelete\(item\)/)
})

test('paid issued tickets remain readable and scannable without a live catalog row', async () => {
    const issued = { id: 1, ticket_name: 'Original snapshot', ticket_code: 'test-only', is_used: 0, payment_status: 'paid' }
    const query = async (sql, params) => {
        if (/FROM orders\s+WHERE/.test(sql)) {
            assert.match(sql, /customer_user_id = \?/)
            assert.deepEqual(params, [12])
            return [[{ id: 9 }]]
        }
        if (/UPDATE order_tickets/.test(sql)) { assert.deepEqual(params, [1]); issued.is_used = 1; return [{ affectedRows: 1 }] }
        assert.match(sql, /LEFT JOIN tickets t/)
        assert.match(sql, /WHERE ot.order_id = \?/
            .test(sql) ? /COALESCE\(t.name, ot.ticket_name_snapshot, 'Ticket'\)/ : /COALESCE\(ot.ticket_name_snapshot, t.name, 'Ticket'\)/)
        assert.doesNotMatch(sql, /deleted_at|stripe_missing_at|is_active/)
        return [[{ ...issued }]]
    }
    const db = { query, getConnection: transaction(query).db.getConnection }
    const orders = await load('tickets/my-tickets.get', { db })({})
    assert.equal(orders[0].tickets[0].ticket_name, 'Original snapshot')
    assert.equal((await load('orders/index.get', { db })({})).data.length, 1)
    const scan = load('tickets/scan.post', { db })
    const event = { body: { ticket_code: issued.ticket_code, action: 'confirm' } }
    assert.equal((await scan(event)).success, true)
    await assert.rejects(scan(event), { statusCode: 400 })
})