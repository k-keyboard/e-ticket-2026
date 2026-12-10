import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fulfillCheckoutSession } from '../server/utils/checkoutFulfillment.ts'
import { parseTicketMetadata, escapeTicketHtml } from '../server/utils/ticketMetadata.ts'

const fixture = () => {
    const state = { stock: 2, order: null, claim: null, tickets: [], mail: 'pending', sends: 0, rollbacks: 0 }
    let snapshot
    let queue = Promise.resolve()
    const session = { id: 'cs_test_fixture', mode: 'payment', payment_status: 'paid', currency: 'thb', amount_total: 599900,
        customer_details: { individual_name: 'Test Attendee', email: 'test@example.invalid', phone: '+66000000000' },
        metadata: { ticket_id: '7', stripe_price_id: 'price_fixture', event_code: 'yi_peng', event_year: '2027', ticket_type: 'standard', ticket_name: 'Original Name', event_edition_id: '1', event_name: 'Test Festival', event_starts_on: '2027-11-14', event_ends_on: '2027-11-15' } }
    const line = { quantity: 1, price: { id: 'price_fixture', product: 'prod_fixture' } }
    const query = async (sql, values = []) => {
        if (sql.startsWith('INSERT INTO checkout_fulfillments')) return [{}]
        if (sql.startsWith('SELECT order_id')) return [[{ order_id: state.claim }]]
        if (sql.startsWith('SELECT id FROM orders')) return [state.order ? [{ id: state.order.id }] : []]
        if (sql.startsWith('SELECT id, name')) {
            assert.match(sql, /WHERE id = \? FOR UPDATE/)
            return [values[0] === 7 ? [{ id: 7, name: 'Renamed Ticket', stripe_product_id: 'prod_fixture', stock_quantity: state.stock,
                ...state.catalogChanges }] : []]
        }
        if (sql.startsWith('UPDATE tickets')) {
            if (state.stock < 1) return [{ affectedRows: 0 }]
            state.stock--
            return [{ affectedRows: 1 }]
        }
        if (sql.startsWith('SELECT inclusions')) {
            assert.match(sql, /WHERE snapshot_key = \? AND ticket_id = \?/)
            return [values[0] === 'a'.repeat(64) && values[1] === 7 && state.savedInclusions !== undefined
                ? [{ inclusions: state.savedInclusions }] : []]
        }
        if (sql.startsWith('INSERT INTO orders')) { state.order = { id: 11, values }; return [{ insertId: 11 }] }
        if (sql.startsWith('SELECT id FROM users')) return [[{ id: values[0] }]]
        if (sql.startsWith('UPDATE orders SET customer_user_id')) { state.order.userId = values[0]; return [{ affectedRows: 1 }] }
        if (sql.startsWith('INSERT INTO order_tickets')) { state.tickets.push(values); return [{}] }
        if (sql.startsWith('UPDATE checkout_fulfillments SET order_id')) { state.claim = values[0]; return [{}] }
        if (sql.includes("SET email_status = 'sending'")) {
            const claimed = ['pending', 'failed'].includes(state.mail)
            if (claimed) state.mail = 'sending'
            return [{ affectedRows: Number(claimed) }]
        }
        if (sql.includes("SET email_status = 'sent'")) { state.mail = 'sent'; return [{}] }
        if (sql.includes("SET email_status = 'failed'")) { state.mail = 'failed'; return [{}] }
        if (sql.startsWith('SELECT event_year')) return [[{ event_year: 2027, event_name_snapshot: 'Test Festival', event_starts_on: '2027-11-14', event_ends_on: '2027-11-15' }]]
        throw new Error(`Unexpected SQL: ${sql}`)
    }
    const db = { query, getConnection: async () => {
        const previous = queue
        let release
        queue = new Promise(resolve => { release = resolve })
        await previous
        return { query, beginTransaction: async () => { snapshot = structuredClone(state) }, commit: async () => {},
            rollback: async () => { Object.assign(state, snapshot); state.rollbacks++ }, release }
    } }
    const deps = { db, stripe: { checkout: { sessions: { retrieve: async () => session,
        listLineItems: async function* () { yield line } } } },
        sendConfirmationEmail: async data => { state.sends++; assert.equal(data.customerName, 'Test Attendee') } }
    return { state, session, line, deps }
}

test('ticket metadata validates explicit event year/type/code and escapes email text', () => {
    assert.equal(parseTicketMetadata({ event_code: 'yi_peng', event_year: '2027', ticket_type: 'standard' }).event_year, 2027)
    for (const metadata of [{}, { event_code: 'x', event_year: '27', ticket_type: 'standard' }, { event_code: '<x>', event_year: '2027', ticket_type: 'standard' }]) assert.throws(() => parseTicketMetadata(metadata))
    assert.equal(escapeTicketHtml('<A & "B">'), '&lt;A &amp; &quot;B&quot;&gt;')
})

test('success/webhook retries issue one snapshotted ticket and decrement once', async () => {
    const { deps, state } = fixture()
    const first = await fulfillCheckoutSession(deps, 'cs_test_fixture')
    await fulfillCheckoutSession(deps, 'cs_test_fixture')
    assert.equal(first.order_id, 11)
    assert.equal(state.stock, 1)
    assert.equal(state.tickets.length, 1)
    assert.match(state.tickets[0][2], /^YP2027-11-[A-F0-9]{32}$/)
    assert.equal(state.tickets[0][6], 'Original Name')
    assert.deepEqual(state.tickets[0].slice(7), [1, 'Test Festival', '2027-11-14', '2027-11-15', null])
    assert.equal(first.events[0].event_starts_on, '2027-11-14')
    assert.equal(state.order.values[3], '+66000000000')
    assert.equal(state.sends, 1)
})

test('fulfillment copies only the checkout-time inclusions, including a recorded empty list', async () => {
    for (const inclusions of [[{ title: 'Original dinner', description: 'One meal' }], []]) {
        const { deps, session, state } = fixture()
        session.metadata.inclusions_snapshot_key = 'a'.repeat(64)
        state.savedInclusions = JSON.stringify(inclusions)
        state.catalogChanges = { inclusions: [{ title: 'New dinner', description: '' }] }
        await fulfillCheckoutSession(deps, session.id)
        await fulfillCheckoutSession(deps, session.id)
        assert.equal(state.tickets.length, 1)
        assert.deepEqual(JSON.parse(state.tickets[0].at(-1)), inclusions)
    }
})

test('invalid or missing referenced inclusions cannot silently issue an incomplete ticket', async () => {
    for (const key of ['invalid', 'a'.repeat(64)]) {
        const { deps, session, state } = fixture()
        session.metadata.inclusions_snapshot_key = key
        await assert.rejects(fulfillCheckoutSession(deps, session.id), /Package inclusions snapshot unavailable/)
        assert.equal(state.stock, 2)
        assert.equal(state.order, null)
    }
})

test('concurrent callers share one database claim', async () => {
    const { deps, state } = fixture()
    await Promise.all([fulfillCheckoutSession(deps, 'cs_test_fixture'), fulfillCheckoutSession(deps, 'cs_test_fixture')])
    assert.equal(state.tickets.length, 1)
    assert.equal(state.stock, 1)
    assert.equal(state.sends, 1)
})

test('authenticated checkout ownership survives contact email changes and retries', async () => {
    const { deps, state, session } = fixture()
    session.metadata.customer_user_id = '42'
    session.customer_details.email = 'different-contact@example.invalid'
    await fulfillCheckoutSession(deps, session.id)
    await fulfillCheckoutSession(deps, session.id)
    assert.equal(state.order.userId, 42)
    assert.equal(state.tickets.length, 1)
    assert.equal(state.stock, 1)
})

test('unpaid sessions never issue tickets', async () => {
    const { deps, session, state } = fixture()
    session.payment_status = 'unpaid'
    await assert.rejects(fulfillCheckoutSession(deps, session.id), error => error.statusCode === 402)
    assert.equal(state.order, null)
})

test('a paid session started before the catalog changed still fulfills once', async () => {
    const { deps, state, session } = fixture()
    state.catalogChanges = { is_active: 'suspended', stripe_missing_at: new Date(), deleted_at: new Date(), stripe_price_id: 'price_new' }
    await fulfillCheckoutSession(deps, session.id)
    await fulfillCheckoutSession(deps, session.id)
    assert.equal(state.tickets.length, 1)
    assert.equal(state.stock, 1)
})

test('insufficient stock, unsupported currency and missing snapshots fail without partial orders', async () => {
    for (const scenario of ['stock', 'currency', 'snapshot', 'legacy', 'product', 'quantity', 'wrong-ticket', 'wrong-price']) {
        const { deps, session, state, line } = fixture()
        if (scenario === 'stock') state.stock = 0
        if (scenario === 'currency') session.currency = 'jpy'
        if (scenario === 'snapshot') session.metadata = {}
        if (scenario === 'legacy') state.order = { id: 1 }
        if (scenario === 'product') line.price.product = 'prod_wrong'
        if (scenario === 'quantity') line.quantity = 2
        if (scenario === 'wrong-ticket') session.metadata.ticket_id = '8'
        if (scenario === 'wrong-price') session.metadata.stripe_price_id = 'price_wrong'
        await assert.rejects(fulfillCheckoutSession(deps, session.id), error => error.statusCode === 409)
        assert.equal(state.tickets.length, 0)
        assert.equal(state.sends, 0)
    }
})

test('email failure retries safely without recreating the order or ticket', async () => {
    const { deps, state } = fixture()
    deps.sendConfirmationEmail = async () => { throw new Error('SMTP unavailable') }
    await assert.rejects(fulfillCheckoutSession(deps, 'cs_test_fixture'), error => error.statusCode === 503)
    assert.equal(state.mail, 'failed')
    deps.sendConfirmationEmail = async () => { state.sends++ }
    await fulfillCheckoutSession(deps, 'cs_test_fixture')
    assert.equal(state.tickets.length, 1)
    assert.equal(state.stock, 1)
    assert.equal(state.mail, 'sent')
})

test('ticket insertion failure rolls back order and stock and allows a clean retry', async () => {
    const { deps, state } = fixture()
    const original = deps.db.getConnection
    deps.db.getConnection = async () => {
        const connection = await original()
        const query = connection.query
        connection.query = async (sql, values) => {
            if (sql.startsWith('INSERT INTO order_tickets')) throw new Error('simulated insert failure')
            return query(sql, values)
        }
        return connection
    }
    await assert.rejects(fulfillCheckoutSession(deps, 'cs_test_fixture'), /simulated insert failure/)
    assert.equal(state.stock, 2)
    assert.equal(state.order, null)
    assert.equal(state.claim, null)
    assert.equal(state.sends, 0)
    deps.db.getConnection = original
    await fulfillCheckoutSession(deps, 'cs_test_fixture')
    assert.equal(state.tickets.length, 1)
    assert.equal(state.stock, 1)
})