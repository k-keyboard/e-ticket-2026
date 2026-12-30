import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fulfillCheckoutSession } from '../server/utils/checkoutFulfillment.ts'
import { attachCheckoutSession, releaseStaleUnattachedCheckouts, releaseTerminalCheckout, releaseUnattachedCheckout, reserveCheckoutTicket } from '../server/utils/checkoutReservations.ts'
import { parseTicketMetadata, escapeTicketHtml } from '../server/utils/ticketMetadata.ts'

const fixture = () => {
    const state = { stock: 2, order: null, claim: null, tickets: [], mail: 'pending', sends: 0, rollbacks: 0, holds: {}, users: [], accessTokens: {}, verifyTokens: [], lastEmail: null }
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
        if (sql.startsWith('UPDATE tickets t\n')) {
            assert.match(sql, /t\.stock_quantity >= 1/)
            assert.deepEqual(values, [7, 1, 'price_fixture'])
            if (state.stock < 1) return [{ affectedRows: 0 }]
            state.stock--
            return [{ affectedRows: 1 }]
        }
        if (sql.startsWith('INSERT INTO checkout_reservations')) {
            if (state.rejectHoldInsert) throw new Error('reservation insert failed')
            const [id, ticket_id, expires_at] = values
            state.holds[id] = { ticket_id, expires_at, session_id: null, status: 'held' }
            return [{}]
        }
        if (sql.startsWith('SELECT reservation_id')) {
            return [Object.entries(state.holds).filter(([, row]) => row.status === 'held' && row.session_id === null &&
                row.expires_at <= Date.now() / 1000).map(([reservation_id]) => ({ reservation_id }))]
        }
        if (sql.includes('FROM checkout_reservations WHERE reservation_id')) {
            assert.match(sql, /FOR UPDATE/)
            return [state.holds[values[0]] ? [state.holds[values[0]]] : []]
        }
        if (sql.startsWith('UPDATE checkout_reservations SET session_id')) {
            const [sessionId, id] = values
            const row = state.holds[id]
            if (row?.status !== 'held' || row.session_id !== null) return [{ affectedRows: 0 }]
            row.session_id = sessionId
            return [{ affectedRows: 1 }]
        }
        if (sql.startsWith("UPDATE checkout_reservations SET status = 'consumed'")) {
            state.holds[values[0]].status = 'consumed'
            return [{}]
        }
        if (sql.startsWith("UPDATE checkout_reservations SET status = 'released'")) {
            Object.assign(state.holds[values[1]], { status: 'released', session_id: values[0] })
            return [{}]
        }
        if (sql.includes('stock_quantity = stock_quantity + 1')) {
            assert.deepEqual(values, [7])
            state.stock++
            return [{ affectedRows: 1 }]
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
        if (sql.startsWith('SELECT id, status FROM users WHERE email')) {
            const match = state.users.find(u => u.email === values[0])
            return [match ? [match] : []]
        }
        if (sql.startsWith('INSERT INTO users')) {
            const id = state.users.length + 100
            state.users.push({ id, email: values[0], status: 'pending' })
            return [{ insertId: id }]
        }
        if (sql.startsWith('INSERT INTO ticket_access_tokens')) {
            state.accessTokens[values[1]] = values[2]
            return [{}]
        }
        if (sql.startsWith('DELETE FROM verification_tokens')) {
            state.verifyTokens = state.verifyTokens.filter(t => t.email !== values[0])
            return [{}]
        }
        if (sql.startsWith('INSERT INTO verification_tokens')) {
            state.verifyTokens.push({ email: values[0], token: values[1], expiresAt: values[2] })
            return [{}]
        }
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
        if (sql === 'SELECT customer_name FROM orders WHERE id = ?') {
            assert.deepEqual(values, [state.order.id])
            return [[{ customer_name: state.order.values[1] }]]
        }
        if (sql.startsWith('SELECT id, event_year')) return [[{ id: 55, event_year: 2027, event_name_snapshot: 'Test Festival', event_starts_on: '2027-11-14', event_ends_on: '2027-11-15' }]]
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
        sendConfirmationEmail: async data => { state.sends++; state.lastEmail = data; assert.equal(data.customerName, 'Test Attendee') } }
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

const selection = { id: 7, editionId: 1, priceId: 'price_fixture' }

test('two buyers racing for the final unit can obtain only one hold, which is consumed once', async () => {
    const { deps, state, session } = fixture()
    state.stock = 1
    const attempts = await Promise.allSettled([
        reserveCheckoutTicket(deps.db, selection), reserveCheckoutTicket(deps.db, selection),
    ])
    const winners = attempts.filter(attempt => attempt.status === 'fulfilled')
    assert.equal(winners.length, 1)
    assert.equal(attempts.find(attempt => attempt.status === 'rejected').reason.statusCode, 409)
    const { id } = winners[0].value
    await attachCheckoutSession(deps.db, id, session.id)
    session.metadata.checkout_reservation_id = id
    await Promise.all([fulfillCheckoutSession(deps, session.id), fulfillCheckoutSession(deps, session.id)])
    assert.equal(state.stock, 0)
    assert.equal(state.tickets.length, 1)
    assert.equal(state.sends, 1)
    assert.equal(state.holds[id].status, 'consumed')
})

test('expired or failed checkout returns stock once and another buyer can reserve it', async () => {
    for (const [event, status, intent] of [
        ['checkout.session.expired', 'expired', null],
        ['checkout.session.async_payment_failed', 'complete', { status: 'requires_payment_method' }],
    ]) {
        const { deps, state, session } = fixture()
        state.stock = 1
        const { id } = await reserveCheckoutTicket(deps.db, selection)
        await attachCheckoutSession(deps.db, id, session.id)
        session.metadata.checkout_reservation_id = id
        Object.assign(session, { status, payment_status: 'unpaid', payment_intent: intent })
        await Promise.all([releaseTerminalCheckout(deps.db, deps.stripe, event, session),
            releaseTerminalCheckout(deps.db, deps.stripe, event, session)])
        assert.equal(state.stock, 1)
        assert.equal(state.holds[id].status, 'released')
        await reserveCheckoutTicket(deps.db, selection)
        assert.equal(state.stock, 0)
    }
})

test('a stale failure delivery cannot release a processing or paid checkout', async () => {
    const { deps, state, session } = fixture()
    const { id } = await reserveCheckoutTicket(deps.db, selection)
    await attachCheckoutSession(deps.db, id, session.id)
    session.metadata.checkout_reservation_id = id
    const failure = structuredClone(session)
    Object.assign(session, { status: 'complete', payment_status: 'unpaid', payment_intent: { status: 'processing' } })
    await releaseTerminalCheckout(deps.db, deps.stripe, 'checkout.session.async_payment_failed', failure)
    assert.equal(state.holds[id].status, 'held')
    session.payment_status = 'paid'
    await Promise.all([fulfillCheckoutSession(deps, session.id),
        releaseTerminalCheckout(deps.db, deps.stripe, 'checkout.session.async_payment_failed', failure)])
    assert.equal(state.holds[id].status, 'consumed')
    assert.equal(state.stock, 1)
    assert.equal(state.tickets.length, 1)
})

test('a failed order rolls back consumption; a missing or mismatched hold cannot use legacy stock', async () => {
    const { deps, state, session, line } = fixture()
    const { id } = await reserveCheckoutTicket(deps.db, selection)
    session.metadata.checkout_reservation_id = id
    await attachCheckoutSession(deps.db, id, 'cs_test_other')
    await assert.rejects(fulfillCheckoutSession(deps, session.id), /reservation mismatch/)
    session.id = 'cs_test_other'
    line.price.product = 'prod_wrong'
    await assert.rejects(fulfillCheckoutSession(deps, session.id), { statusCode: 409 })
    assert.equal(state.holds[id].status, 'held')
    assert.equal(state.tickets.length, 0)
    assert.equal(state.stock, 1)
    line.price.product = 'prod_fixture'
    await fulfillCheckoutSession(deps, session.id)
    assert.equal(state.holds[id].status, 'consumed')
})

test('failed hold insert rolls back stock; unpublished holds can be released or swept safely', async () => {
    const { deps, state, session } = fixture()
    state.rejectHoldInsert = true
    await assert.rejects(reserveCheckoutTicket(deps.db, selection), /reservation insert failed/)
    assert.equal(state.stock, 2)
    state.rejectHoldInsert = false
    const { id } = await reserveCheckoutTicket(deps.db, selection)
    await releaseUnattachedCheckout(deps.db, id)
    await releaseUnattachedCheckout(deps.db, id)
    assert.equal(state.stock, 2)
    const attached = await reserveCheckoutTicket(deps.db, selection)
    await attachCheckoutSession(deps.db, attached.id, session.id)
    await releaseUnattachedCheckout(deps.db, attached.id)
    const abandoned = await reserveCheckoutTicket(deps.db, selection)
    state.holds[attached.id].expires_at = 1
    state.holds[abandoned.id].expires_at = 1
    await releaseStaleUnattachedCheckouts(deps.db)
    assert.equal(state.stock, 1)
    assert.equal(state.holds[attached.id].status, 'held')
    await assert.rejects(attachCheckoutSession(deps.db, abandoned.id, 'cs_test_late'), { statusCode: 503 })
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
    const { deps, state, session } = fixture()
    deps.sendConfirmationEmail = async () => { throw new Error('SMTP unavailable') }
    await assert.rejects(fulfillCheckoutSession(deps, 'cs_test_fixture'), error => error.statusCode === 503)
    assert.equal(state.mail, 'failed')
    session.customer_details.individual_name = 'Later Stripe Name'
    deps.sendConfirmationEmail = async data => {
        assert.equal(data.customerName, 'Test Attendee')
        state.sends++
    }
    await fulfillCheckoutSession(deps, 'cs_test_fixture')
    assert.equal(state.tickets.length, 1)
    assert.equal(state.stock, 1)
    assert.equal(state.mail, 'sent')
    assert.equal(state.sends, 1)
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

test('guest checkout creates pending user and sends direct ticket access plus setup password links', async () => {
    const previousUrl = process.env.PUBLIC_SITE_URL
    process.env.PUBLIC_SITE_URL = 'https://example.invalid'
    try {
        const { deps, state, session } = fixture()
        delete session.metadata.customer_user_id
        session.customer_details.email = 'Guest@Example.Invalid'
        const result = await fulfillCheckoutSession(deps, session.id)
        assert.equal(state.users.length, 1)
        assert.equal(state.users[0].email, 'guest@example.invalid')
        assert.equal(state.users[0].status, 'pending')
        assert.equal(state.order.userId, state.users[0].id)
        assert.match(state.lastEmail.ticketAccessUrl, /^https:\/\/example\.invalid\/tickets\/access\?token=[a-f0-9]{64}$/)
        assert.match(state.lastEmail.setupPasswordUrl, /^https:\/\/example\.invalid\/setup-password\?token=[a-f0-9]{64}$/)
        assert.equal(result.ticketAccessUrl, undefined)
        assert.equal(result.setupPasswordUrl, undefined)
        assert.ok(state.accessTokens[55])
        assert.equal(state.verifyTokens.length, 1)
    } finally {
        if (previousUrl === undefined) delete process.env.PUBLIC_SITE_URL
        else process.env.PUBLIC_SITE_URL = previousUrl
    }
})

test('guest checkout for an existing active user links order without issuing a password reset link', async () => {
    const previousUrl = process.env.PUBLIC_SITE_URL
    process.env.PUBLIC_SITE_URL = 'https://example.invalid'
    try {
        const { deps, state, session } = fixture()
        state.users.push({ id: 77, email: 'member@example.invalid', status: 'active' })
        delete session.metadata.customer_user_id
        session.customer_details.email = 'member@example.invalid'
        await fulfillCheckoutSession(deps, session.id)
        assert.equal(state.order.userId, 77)
        assert.match(state.lastEmail.ticketAccessUrl, /^https:\/\/example\.invalid\/tickets\/access\?token=[a-f0-9]{64}$/)
        assert.equal(state.lastEmail.setupPasswordUrl, undefined)
        assert.equal(state.verifyTokens.length, 0)
    } finally {
        if (previousUrl === undefined) delete process.env.PUBLIC_SITE_URL
        else process.env.PUBLIC_SITE_URL = previousUrl
    }
})