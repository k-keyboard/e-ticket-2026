import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { computed, effectScope, ref, watch, onScopeDispose } from 'vue'
import { requireActiveTicketEvent } from '../shared/activeTicket.ts'
import { resolvePurchasedTicketEvent } from '../shared/purchasedTicketEvent.ts'
import { formatEventDates } from '../shared/eventEdition.ts'
import { escapeTicketHtml } from '../server/utils/ticketMetadata.ts'
import { mapPackageInclusions, maxTicketInclusions, parseTicketDetailId, validateTicketInclusions } from '../shared/ticketInclusions.ts'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const createError = ({ statusCode, message }) => Object.assign(new Error(message), { statusCode })
const load = (path, mocks) => {
    const source = stripTypeScriptTypes(read(path)).replace(/^import .*$/gm, '').replace('export default ', 'return ')
    const deps = {
        defineEventHandler: handler => handler, createError, getQuery: event => event.query,
        getRouterParam: event => event.id, setResponseHeader: () => {}, readBody: async event => event.body,
        requireActiveTicketEvent, parseTicketDetailId, validateTicketInclusions, mapPackageInclusions, ...mocks,
    }
    return new Function(...Object.keys(deps), source)(...Object.values(deps))
}

const publicPath = 'server/api/tickets/details.get.ts'
const adminPath = 'server/api/admin/tickets/[id]/inclusions'
const inclusion = { title: 'Admission', description: 'One entry' }
const sale = { id: 9, name: 'Standard Pass', image: '/ticket.png', stock_quantity: 0,
    priceId: 'price_detail', price: 2000, currency: 'thb',
    event_edition_id: 3, event_name: 'Yi Peng 2027', event_year: 2027,
    event_starts_on: '2027-11-13', event_ends_on: '2027-11-14' }

test('IDs and inclusion payloads validate, normalize and preserve array order', () => {
    for (const id of ['', '01', '0', '-5', '9e2', '9007199254740992', ['1']]) assert.throws(() => parseTicketDetailId(id))
    assert.equal(parseTicketDetailId('9'), 9)
    assert.deepEqual(validateTicketInclusions([{ title: '  Admission  ', description: ' ', private: true }, inclusion]), [
        { title: 'Admission', description: '' }, inclusion,
    ])
    for (const payload of [null, [{}], [{ title: ' ', description: '' }], [{ title: 'X'.repeat(161), description: '' }],
        [{ ...inclusion, description: 'X'.repeat(1001) }], Array(maxTicketInclusions + 1).fill(inclusion)]) {
        assert.throws(() => validateTicketInclusions(payload))
    }
    assert.deepEqual(validateTicketInclusions([]), [])
})

test('public detail restricts the selected edition and ID, preserving sold-out information and ordered inclusions', async () => {
    const handler = load(publicPath, { db: { query: async (sql, params) => {
        assert.match(sql, /event_sales_settings.*s\.event_edition_id = e\.id/)
        assert.match(sql, /t\.is_active = 'active' AND t\.deleted_at IS NULL/)
        assert.match(sql, /e\.status = 'published'/)
        assert.match(sql, /t\.id = \?/)
        assert.match(sql, /e\.id = \?/)
        assert.match(sql, /ORDER BY i\.sort_order ASC/)
        assert.match(sql, /t\.stripe_price_id AS priceId/)
        assert.doesNotMatch(sql, /stock_quantity\s*>|stripe_product_id/)
        assert.deepEqual(params, [9, 3])
        return [[{ ...sale, inclusion_title: 'Admission', inclusion_description: 'One entry' },
            { ...sale, inclusion_title: 'Meal', inclusion_description: '' }]]
    } } })
    assert.deepEqual(await handler({ query: { id: '9', edition: '3' } }), {
        ...sale, inclusions: [inclusion, { title: 'Meal', description: '' }],
    })
})

test('public detail never falls back for an explicit missing ticket, and does not invent benefits', async () => {
    const missing = load(publicPath, { db: { query: async () => [[]] } })
    assert.equal(await missing({ query: {} }), null)
    await assert.rejects(missing({ query: { id: '9' } }), { statusCode: 404 })
    const empty = load(publicPath, { db: { query: async (_sql, params) => {
        assert.deepEqual(params, [])
        return [[{ ...sale, inclusion_title: null, inclusion_description: null }]]
    } } })
    assert.deepEqual((await empty({ query: {} })).inclusions, [])
    const noQuery = load(publicPath, { db: { query: () => assert.fail('Invalid input should not query the database') } })
    for (const query of [{ id: ['9', '8'] }, { id: '' }, { edition: '3' }, { id: '9', edition: 'invalid' }]) {
        await assert.rejects(noQuery({ query }), { statusCode: 400 })
    }
})

test('admin read and write require authentication and authorization before database access', async () => {
    for (const statusCode of [401, 403]) {
        for (const method of ['get', 'put']) {
            const handler = load(`${adminPath}.${method}.ts`, {
                requireAccountAdmin: async () => { throw createError({ statusCode }) },
                db: { query: () => assert.fail('Unexpected read'), getConnection: () => assert.fail('Unexpected write') },
            })
            await assert.rejects(handler({ id: '9', body: { inclusions: [] } }), { statusCode })
        }
    }
    assert.match(read('server/utils/accountAuth.ts'), /\['owner', 'staff'\]\.includes\(user\.role\)/)
    const handler = load(`${adminPath}.get.ts`, {
        requireAccountAdmin: async () => ({ role: 'staff' }),
        db: { query: async (sql, params) => {
            assert.match(sql, /t\.id = \? AND t\.deleted_at IS NULL/)
            assert.deepEqual(params, [9])
            return [[inclusion]]
        } },
    })
    assert.deepEqual(await handler({ id: '9' }), { inclusions: [inclusion] })
})

test('admin save replaces the ordered set atomically and rolls back failed or missing-ticket writes', async () => {
    const meal = { title: 'Meal', description: '' }
    for (const outcome of ['staff', 'owner', 'clear', 'reorder', 'unchanged', 'failed', 'audit-failed', 'missing']) {
        const calls = []
        const actor = { id: 4, email: 'editor@example.test', role: outcome === 'staff' ? 'staff' : 'owner' }
        const inclusions = outcome === 'clear' ? [] : [inclusion, meal]
        const prior = outcome === 'reorder' ? [meal, inclusion] : outcome === 'unchanged' ? inclusions : [inclusion]
        const connection = {
            beginTransaction: async () => calls.push('begin'), commit: async () => calls.push('commit'),
            rollback: async () => calls.push('rollback'), release: () => calls.push('release'),
            query: async (sql, params) => {
                if (sql.includes('FROM ticket_inclusions') && sql.startsWith('SELECT')) {
                    calls.push('read')
                    assert.match(sql, /ORDER BY sort_order ASC FOR UPDATE/)
                    assert.deepEqual(params, [9])
                    return [prior]
                }
                if (sql.startsWith('SELECT')) {
                    calls.push('lock')
                    assert.match(sql, /deleted_at IS NULL AND stripe_missing_at IS NULL FOR UPDATE/)
                    assert.deepEqual(params, [9])
                    return [outcome === 'missing' ? [] : [{ id: 9 }]]
                }
                if (sql.startsWith('DELETE')) { calls.push('delete'); assert.deepEqual(params, [9]); return [] }
                calls.push('insert')
                assert.deepEqual(params, [[[9, 0, 'Admission', 'One entry'], [9, 1, 'Meal', '']]])
                if (outcome === 'failed') throw new Error('Insert failed')
                return []
            },
        }
        const handler = load(`${adminPath}.put.ts`, {
            requireAccountAdmin: async () => actor,
            db: { getConnection: async () => connection },
            writeAdminAudit: async (writer, identity, entry) => {
                calls.push('audit')
                assert.equal(writer, connection)
                assert.equal(identity, actor)
                assert.deepEqual(entry, { action: 'ticket_inclusions_updated', targetId: 9, details: {
                    beforeCount: prior.length, afterCount: inclusions.length,
                    changedPositions: outcome === 'clear' ? [1] : outcome === 'reorder' ? [1, 2] : [2],
                } })
                if (outcome === 'audit-failed') throw new Error('Audit failed')
            },
        })
        const request = handler({ id: '9', body: { inclusions } })
        if (outcome === 'failed') await assert.rejects(request, /Insert failed/)
        else if (outcome === 'audit-failed') await assert.rejects(request, /Audit failed/)
        else if (outcome === 'missing') await assert.rejects(request, { statusCode: 404 })
        else assert.deepEqual(await request, { inclusions })
        const work = outcome === 'missing' ? [] : outcome === 'unchanged' ? ['read'] :
            ['read', 'delete', ...(outcome === 'clear' ? [] : ['insert']), ...(outcome === 'failed' ? [] : ['audit'])]
        assert.deepEqual(calls, ['begin', 'lock', ...work, ['failed', 'audit-failed', 'missing'].includes(outcome) ? 'rollback' : 'commit', 'release'])
    }
})

test('detail links preserve the viewed ticket and edition, while admin fields use antd', () => {
    const home = read('app/pages/index.vue')
    const details = read('app/pages/tickets/index.vue')
    const editor = read('app/components/TicketInclusionsEditor.vue')
    assert.match(home, /path: '\/tickets',\s*query: \{\s*id: String\(activeTicket\.id\),\s*edition: String\(activeTicket\.event_edition_id\),?\s*\}/)
    assert.match(details, /<TicketExample[^>]+preview-only/)
    assert.match(details, /<TicketOffer[^>]+:stock="ticket.stock_quantity"/)
    assert.match(read('app/components/TicketOffer.vue'), /:disabled="disabled \|\| stock <= 0"/)
    assert.match(editor, /<a-input /)
    assert.match(editor, /<a-textarea /)
    assert.doesNotMatch(editor, /<(?:input|textarea|select|button)\b/)
})

test('ticket routes reuse the page hero, ticket card and sales controls without giving previews purchase privileges', () => {
    const details = read('app/pages/tickets/index.vue')
    const mine = read('app/pages/my-tickets.vue')
    const preview = read('app/components/TicketExample.vue')
    const card = read('app/components/FestivalTicketCard.vue')
    const purchased = read('app/components/TicketCardMyOrder.vue')
    assert.match(details, /<TicketPageHero title="Your" accent="Golden Passage"/)
    assert.match(mine, /<TicketPageHero.*title="Celestial" accent="Passes"/)
    assert.match(read('app/pages/index.vue'), /<TicketOffer[^>]+action-label="BUY TICKET"/)
    assert.match(preview, /<FestivalTicketCard[^>]+:preview="previewOnly"/)
    assert.match(card, /v-if="order && !preview"/)
    assert.match(card, /<span v-if="preview" class="preview-label">PREVIEW<\/span>\s*<template v-else>/)
    assert.match(purchased, /interactive\s+@use="emit\('onClick'/)
})

test('issued ticket details authenticate before reading and use a private owner-scoped lookup', async () => {
    const path = 'server/api/tickets/my-ticket/[id].get.ts'
    const db = { query: () => assert.fail('Must not query without an account and valid ID') }
    const denied = load(path, { db, requireAccount: async () => { throw createError({ statusCode: 401 }) } })
    await assert.rejects(denied({ id: '42' }), { statusCode: 401 })
    const invalid = load(path, { db, requireAccount: async () => ({ id: 5 }) })
    await assert.rejects(invalid({ id: '01' }), { statusCode: 404 })

    const snapshot = { event_edition_id: 3, event_code: 'yi_peng', event_year: 2027,
        event_name_snapshot: 'Purchased festival', event_starts_on: '2027-11-13', event_ends_on: '2027-11-14' }
    let current = { ...sale, description: 'Dinner and entry', event_name: 'Current festival' }
    let currentInclusions = [{ inclusion_title: 'Dinner', inclusion_description: 'One meal' }]
    let packageLinked = true
    const publicDetails = load(publicPath, { db: { query: async () => [currentInclusions.map(item => ({ ...current, ...item }))] } })
    const handler = load(path, { resolvePurchasedTicketEvent,
        requireAccount: async event => ({ id: event.accountId }),
        setResponseHeader: (_event, name, value) => assert.deepEqual([name, value], ['Cache-Control', 'private, no-store']),
        db: { query: async (sql, [id, owner]) => {
            assert.match(sql, /WHERE ot.id = \? AND o.customer_user_id = \? AND \(o.status = 'paid' OR o.payment_status = 'paid'\)/)
            assert.match(sql, /o.customer_name AS attendee_name/)
            assert.match(sql, /LEFT JOIN tickets/)
            assert.match(sql, /t.id = ot.ticket_id/)
            assert.match(sql, /t.event_edition_id = ot.event_edition_id/)
            assert.match(sql, /LEFT JOIN event_editions e ON e.id = COALESCE\(ot.event_edition_id, t.event_edition_id\)/)
            assert.match(sql, /LEFT JOIN ticket_inclusions i ON i.ticket_id = t.id/)
            assert.match(sql, /ORDER BY i.sort_order ASC/)
            assert.doesNotMatch(sql, /ticket_code|inclusions_snapshot|is_active|event_sales_settings|deleted_at|UPDATE|INSERT/i)
            if (owner !== 5 || ![42, 43].includes(id)) return [[]]
            const items = packageLinked ? currentInclusions : [{ inclusion_title: null, inclusion_description: null }]
            return [items.map(item => ({ issued_ticket_id: id, order_id: 8, created_at: '2026-11-29', is_used: 1,
                attendee_name: id === 42 ? 'มาลี ใจดี' : 'Sam Green',
                ...snapshot, ...(id === 43 ? { event_edition_id: null, event_name_snapshot: null, event_year: null,
                    event_starts_on: null, event_ends_on: null } : {}),
                package_id: packageLinked ? current.id : null, ticket_name: current.name,
                ticket_description: current.description, image: current.image, ...item,
                linked_edition_id: current.event_edition_id, linked_name: current.event_name, linked_code: 'yi_peng',
                linked_year: current.event_year, linked_start: current.event_starts_on, linked_end: current.event_ends_on }))]
        } },
    })
    async function compareBothViews() {
        const offer = await publicDetails({ query: { id: '9', edition: '3' } })
        assert.equal('attendee_name' in offer, false)
        for (const id of ['42', '43']) {
            const owned = await handler({ id, accountId: 5 })
            assert.deepEqual(owned.order, { id: 8, created_at: '2026-11-29' })
            assert.equal(owned.ticket.issued_ticket_id, Number(id))
            assert.equal(owned.ticket.attendee_name, id === '42' ? 'มาลี ใจดี' : 'Sam Green')
            assert.equal(owned.ticket.is_used, 1)
            assert.equal(owned.ticket.ticket_name, offer.name)
            assert.equal(owned.ticket.ticket_description, offer.description)
            assert.equal(owned.ticket.image, offer.image)
            assert.equal(owned.ticket.event_name_snapshot, offer.event_name)
            assert.equal(owned.ticket.event_starts_on, offer.event_starts_on)
            assert.equal(owned.ticket.event_ends_on, offer.event_ends_on)
            assert.deepEqual(owned.inclusions, offer.inclusions)
        }
    }
    await compareBothViews()
    current = { ...current, name: 'Updated Pass', description: 'Updated package', event_name: 'Updated festival', event_starts_on: '2027-11-12' }
    currentInclusions = [{ inclusion_title: 'Lanterns', inclusion_description: 'Two lanterns' }]
    await compareBothViews()
    currentInclusions = [{ inclusion_title: null, inclusion_description: null }]
    assert.deepEqual((await handler({ id: '42', accountId: 5 })).inclusions, [])
    packageLinked = false
    assert.equal((await handler({ id: '42', accountId: 5 })).inclusions, null)
    await assert.rejects(handler({ id: '42', accountId: 6 }), { statusCode: 404 })
    await assert.rejects(handler({ id: '44', accountId: 5 }), { statusCode: 404 })
})

test('My Tickets links by issued ID, supports hover and keyboard, and shows help only after loading', () => {
    const page = read('app/pages/my-tickets.vue')
    const card = read('app/components/TicketCardMyOrder.vue')
    assert.match(read('server/api/tickets/my-tickets.get.ts'), /ot.id AS issued_ticket_id/)
    assert.match(card, /path: '\/tickets', query: \{ issued: String\(ticket.issued_ticket_id\) \}/)
    assert.match(card, /@media \(hover: hover\) and \(pointer: fine\)/)
    assert.match(card, /\.purchased-ticket:hover \.ticket-details-link, \.ticket-details-link:focus/)
    assert.match(page, /v-else-if="!hasTickets"/)
    assert.match(page, /to="\/support">Contact support/)
})

test('two purchases on one account show the correct attendee on each ticket and in staff scan previews', async () => {
    const names = { 80: 'มาลี ใจดี', 81: 'Sam Green' }
    const mine = load('server/api/tickets/my-tickets.get.ts', {
        resolvePurchasedTicketEvent,
        requireAccount: async () => ({ id: 5 }),
        db: { query: async (sql, [id]) => {
            if (sql.includes('FROM orders')) {
                assert.match(sql, /customer_user_id = \?/)
                assert.equal(id, 5)
                return [[{ id: 80 }, { id: 81 }]]
            }
            assert.match(sql, /o.customer_name AS attendee_name/)
            assert.match(sql, /JOIN orders o ON o.id = ot.order_id/)
            return [[{ issued_ticket_id: id + 100, attendee_name: names[id], ...sale }]]
        } },
    })
    const scan = load('server/api/tickets/scan.post.ts', {
        requireAccountAdmin: async () => ({ id: 1 }),
        db: { query: async (sql, [code]) => {
            assert.match(sql, /o.customer_name/)
            assert.match(sql, /WHERE ot.ticket_code = \?/)
            return [[{ id: Number(code) + 100, customer_name: names[code] }]]
        } },
    })
    for (const order of await mine({})) {
        const preview = await scan({ body: { ticket_code: String(order.id) } })
        assert.equal(order.tickets[0].issued_ticket_id, preview.ticket.id)
        assert.equal(order.tickets[0].attendee_name, names[order.id])
        assert.equal(preview.ticket.customer_name, names[order.id])
    }
    const card = read('app/components/FestivalTicketCard.vue')
    assert.match(card, />ATTENDEE</)
    assert.doesNotMatch(card, /ORDER ID/)
    assert.match(read('app/components/TicketCardMyOrder.vue'), /:attendee-name="ticket.attendee_name"/)
    assert.match(read('app/components/TicketPassDialog.vue'), /Attendee:[^\n]+selected.attendee_name/)
    assert.match(read('app/pages/admin/tickets/scanner.vue'), /ชื่อผู้เข้าร่วม[^\n]+scannedTicket.customer_name/)
})

test('confirmation and admin resend render the matching saved attendee name in email', async () => {
    const messages = []
    const nodemailer = { createTransport: () => ({ sendMail: async message => messages.push(message) }) }
    const getMailer = (path, name) => {
        const source = stripTypeScriptTypes(read(path)).replace(/^import .*$/gm, '').replace(`export const ${name} =`, 'return')
        return new Function('nodemailer', 'formatEventDates', 'escapeTicketHtml', source)(nodemailer, formatEventDates, escapeTicketHtml)
    }
    const sendConfirmationEmail = getMailer('server/utils/mail.ts', 'sendConfirmationEmail')
    const sendTicketEmail = getMailer('server/utils/mailer.ts', 'sendTicketEmail')
    const orders = { 80: 'มาลี ใจดี', 81: 'Sam & Green' }
    const resend = load('server/api/orders/resend.post.ts', {
        requireAccountAdmin: async () => ({ id: 1 }), writeAdminAudit: async () => {}, sendTicketEmail,
        db: { query: async (sql, [id]) => {
            assert.match(sql, /o.customer_name/)
            assert.match(sql, /WHERE o.id = \?/)
            return [[{ customer_name: orders[id], customer_email: 'family@example.invalid', ticket_code: `fixture-${id}` }]]
        } },
    })
    for (const [id, name] of Object.entries(orders)) {
        await sendConfirmationEmail({ orderId: Number(id), customerName: name, email: 'family@example.invalid', items: [] })
        await resend({ body: { orderId: Number(id) } })
    }
    assert.equal(messages.length, 4)
    for (const [index, message] of messages.entries()) {
        const names = Object.values(orders).map(escapeTicketHtml)
        assert.equal(message.to, 'family@example.invalid')
        assert.match(message.html, /Attendee:/)
        assert.ok(message.html.includes(names[Math.floor(index / 2)]))
        assert.ok(!message.html.includes(names[1 - Math.floor(index / 2)]))
    }
})

test('Golden Passage uses one page with isolated public offer and signed-in issued-ticket views', () => {
    const page = read('app/pages/tickets/index.vue')
    assert.equal((page.match(/<TicketPageHero\b/g) || []).length, 1)
    assert.match(page, /to.query.issued !== undefined && !useAuthStore\(\).isLoggedIn/)
    assert.match(page, /purchased\s*\? `\/api\/tickets\/my-ticket\/\$\{issuedId \?\? ''\}`\s*: '\/api\/tickets\/details'/)
    assert.match(page, /immediate: !purchased \|\| issuedId !== undefined/)
    assert.match(page, /server: !purchased/)
    assert.match(page, /headers: purchased \? computed/)
    const ownedSection = page.split('v-else-if="purchased"')[1].split('v-else-if="unavailable || !ticket"')[0]
    assert.match(ownedSection, /<TicketCardMyOrder[^>]*hide-details-link @on-click="passDialog\?\.open\(\$event\)"/)
    assert.match(page, /<TicketPassDialog v-if="purchased"/)
    assert.doesNotMatch(ownedSection, /ticket_code|qrcode|TicketOffer|inclusions|View current offer/i)
    assert.match(page, /purchased \? ownedTicket.value\?\.inclusions : ticket.value\?\.inclusions/)
    assert.match(page, /Package details are unavailable for this ticket/)
    assert.match(page, /<TicketOffer[^>]*action-label="BUY TICKET"/)
})

test('pass reveal is private, owner-scoped, and does not consume an unused ticket', async () => {
    const path = 'server/api/tickets/my-ticket/[id]/reveal.post.ts'
    const denied = load(path, { requireAccount: async () => { throw createError({ statusCode: 401 }) },
        db: { query: () => assert.fail('Must authenticate before reveal') } })
    await assert.rejects(denied({ id: '42' }), { statusCode: 401 })
    const handler = load(path, { requireAccount: async event => ({ id: event.accountId }),
        setResponseHeader: (_event, name, value) => assert.deepEqual([name, value], ['Cache-Control', 'private, no-store']),
        db: { query: async (sql, [id, owner]) => {
            assert.match(sql, /ot.id = \? AND o.customer_user_id = \? AND \(o.status = 'paid' OR o.payment_status = 'paid'\)/)
            assert.doesNotMatch(sql, /UPDATE|INSERT|DELETE/i)
            return [owner === 5 && [42, 43].includes(id) ? [{ ticket_code: 'fixture-code', is_used: id === 43 ? 1 : 0 }] : []]
        } },
    })
    assert.deepEqual(await handler({ id: '42', accountId: 5 }), { ticket_code: 'fixture-code' })
    await assert.rejects(handler({ id: '42', accountId: 6 }), { statusCode: 404 })
    await assert.rejects(handler({ id: '43', accountId: 5 }), { statusCode: 409 })
    await assert.rejects(handler({ id: 'invalid', accountId: 5 }), { statusCode: 404 })
    assert.doesNotMatch(read('server/api/tickets/my-tickets.get.ts'), /ticket_code/)
    assert.match(read('app/pages/my-tickets.vue'), /<TicketPassDialog/)
    const dialog = read('app/components/TicketPassDialog.vue')
    assert.match(dialog, /toDataURL\(ticket_code/)
    assert.doesNotMatch(dialog, /https?:\/\//)
})

test('both booking buttons show the Stripe badge and open the shared terms dialog in place', () => {
    for (const path of ['app/pages/index.vue', 'app/pages/tickets/index.vue']) {
        const page = read(path)
        const offer = page.match(/<TicketOffer\b[^>]+>/)[0]
        assert.match(offer, /\ssecure(?=\s|\/?>)/)
        assert.match(offer, /@action="openBookingTerms"/)
        assert.doesNotMatch(offer, /navigateTo|#ticket|bookTicket/)
        assert.match(page, /<TicketBookingTerms[^>]+@confirm="validateAndCheckout"/)
    }
    assert.match(read('app/components/TicketOffer.vue'), /v-if="secure"[^>]*><Lock \/> Secured by Stripe/)
    const modal = read('app/components/TicketBookingTerms.vue')
    assert.match(modal, /<input v-model="accepted" type="checkbox" required\b/)
    assert.match(modal, /:ok-button-props="\{ disabled: !accepted \|\|/)
    for (const href of ['/terms-of-service', '/terms-of-service#refund-policy']) {
        assert.ok(modal.includes(`href="${href}" target="_blank" rel="noopener noreferrer"`))
    }
})

const bookingFixture = (t, detail, update = async ticket => ticket) => {
    const source = stripTypeScriptTypes(read('app/composables/useTicketBooking.ts')).replace('export const useTicketBooking =', 'return')
    const homeOffer = { ...sale, id: 7, priceId: 'price_home', stock_quantity: 2 }
    const detailOffer = { ...sale, stock_quantity: 1 }
    const activeTicket = ref(detail ? homeOffer : { ...homeOffer })
    const ticket = ref({ ...detailOffer })
    const displayed = detail ? ticket : activeTicket
    const calls = []
    const user = ref({ email: 'test@example.invalid' })
    const location = { href: detail ? '/tickets?id=9&edition=3' : '/' }
    const notices = []
    const deps = {
        ref, watch, computed, onScopeDispose, window: { location },
        useAuthStore: () => ({ token: 'fixture' }), storeToRefs: () => ({ user }),
        useSessionFetch: () => async (url, options) => { calls.push([url, options.body]); return { url: '/mock-stripe' } },
        navigateTo: path => { location.href = path },
        Modal: { warning: options => notices.push(options), info: options => notices.push(options) },
        message: { warning: text => notices.push(text), error: text => notices.push(text) },
    }
    const useTicketBooking = new Function(...Object.keys(deps), source)(...Object.values(deps))
    const path = detail ? 'app/pages/tickets/index.vue' : 'app/pages/index.vue'
    const wiring = read(path).match(/const \{\s*bookingTermsOpen,[\s\S]+?\n\s*\)/)[0]
    const pageDeps = {
        useTicketBooking, activeTicket, ticket, bookingBlocked: ref(false), ticketError: ref(null),
        refresh: async () => {
            calls.push('refresh')
            activeTicket.value = await update(activeTicket.value)
        },
        $fetch: async (url, { query }) => {
            calls.push([url, query])
            assert.deepEqual(query, { id: detailOffer.id, edition: detailOffer.event_edition_id })
            return update(detailOffer)
        },
    }
    const scope = effectScope()
    t.after(() => scope.stop())
    const flow = scope.run(() => new Function(...Object.keys(pageDeps), `${stripTypeScriptTypes(wiring)}
        return { bookingTermsOpen, acceptedBookingTerms, openBookingTerms, validateAndCheckout }
    `)(...Object.values(pageDeps)))
    return { ...flow, displayed, calls, user, location, notices }
}

for (const detail of [false, true]) {
    const label = detail ? '/tickets' : 'homepage'
    test(`${label}: opening stays in place and only fresh consent submits the displayed offer`, async t => {
        const { bookingTermsOpen, acceptedBookingTerms, openBookingTerms, validateAndCheckout, calls, location, displayed } = bookingFixture(t, detail)
        const originalPath = location.href
        acceptedBookingTerms.value = true
        await validateAndCheckout()
        openBookingTerms()
        assert.equal(location.href, originalPath)
        assert.equal(bookingTermsOpen.value, true)
        assert.equal(acceptedBookingTerms.value, false)
        await validateAndCheckout()
        assert.deepEqual(calls, [])
        acceptedBookingTerms.value = true
        await Promise.all([validateAndCheckout(), validateAndCheckout()])
        assert.deepEqual(calls, [detail ? ['/api/tickets/details', { id: 9, edition: 3 }] : 'refresh', ['/api/stripe/checkout', {
            priceId: displayed.value.priceId, email: 'test@example.invalid',
            eventEditionId: displayed.value.event_edition_id, acceptedBookingTerms: true,
        }]])
        assert.equal(location.href, '/mock-stripe')
        bookingTermsOpen.value = false
        openBookingTerms()
        assert.equal(acceptedBookingTerms.value, false)
    })

    test(`${label}: changed tickets, editions, prices, and exhausted stock cannot reach checkout`, async t => {
        for (const change of [{ id: 88 }, { event_edition_id: 4 }, { priceId: 'price_changed' }, { price: 2500 }, { stock_quantity: 0 }, null]) {
            const flow = bookingFixture(t, detail, async ticket => change && { ...ticket, ...change })
            flow.openBookingTerms()
            flow.acceptedBookingTerms.value = true
            await flow.validateAndCheckout()
            assert.equal(flow.bookingTermsOpen.value, false)
            assert.equal(flow.notices.length, 1)
            assert.equal(flow.calls.length, 1, 'only the offer revalidation is allowed')
        }
    })

    test(`${label}: sign-in is prompted and a displayed price change resets consent`, async t => {
        const flow = bookingFixture(t, detail)
        flow.user.value = null
        flow.openBookingTerms()
        assert.equal(flow.notices[0].title, 'Please Login First')
        assert.equal(flow.bookingTermsOpen.value, false)
        assert.deepEqual(flow.calls, [])
        flow.notices[0].onOk()
        assert.equal(flow.location.href, '/login')
        flow.user.value = { email: 'test@example.invalid' }
        flow.openBookingTerms()
        flow.acceptedBookingTerms.value = true
        flow.displayed.value.price = 3000
        assert.equal(flow.acceptedBookingTerms.value, false)
        await flow.validateAndCheckout()
        assert.deepEqual(flow.calls, [])
    })
}

test('checkout requires policy acceptance and preserves the inventory and Stripe terms configuration', async () => {
    const calls = []
    const saved = [{ title: 'Dinner', description: 'One meal' }]
    const reservation = { id: 'fixture-hold', expiresAt: 1800000000 }
    let unavailable = false
    let createFails = false
    let createCalls = 0
    let stripeInitializations = 0
    let released = 0
    const handler = load('server/api/stripe/checkout.post.ts', {
        createHash,
        getHeader: () => 'Bearer test-token',
        limitAccountAction: async () => {},
        normalizeAccountEmail: value => String(value).trim().toLowerCase(),
        requireAccount: async () => ({ id: 5, email: 'test@example.invalid' }),
        process: { env: { PUBLIC_SITE_URL: 'https://example.invalid' } },
        parseEventSnapshot: () => {}, parseTicketMetadata: () => ({ event_year: 2027 }),
        releaseStaleUnattachedCheckouts: async () => { calls.push('release-stale') },
        releaseUnattachedCheckout: async (_db, id) => { assert.equal(id, reservation.id); released++ },
        reserveCheckoutTicket: async (_db, selection) => {
            assert.deepEqual(selection, { id: 7, editionId: 1, priceId: 'price_fixture' })
            if (unavailable) throw createError({ statusCode: 409 })
            return reservation
        },
        attachCheckoutSession: async (_db, id, sessionId) => {
            assert.deepEqual([id, sessionId], [reservation.id, 'cs_test_fixture'])
            calls.push('attached')
        },
        db: { query: async (sql, values) => {
            if (sql.includes('FROM tickets t')) return [[{ id: 7, stock_quantity: 2, event_edition_id: 1, event_year: 2027, stripe_product_id: 'prod_fixture' }]]
            if (sql.includes('FROM ticket_inclusions')) {
                assert.match(sql, /WHERE ticket_id = \? ORDER BY sort_order/)
                assert.deepEqual(values, [7])
                return [saved]
            }
            assert.match(sql, /INSERT INTO checkout_ticket_inclusion_snapshots/)
            assert.match(values[0], /^[a-f0-9]{64}$/)
            assert.equal(values[1], 7)
            assert.deepEqual(JSON.parse(values[2]), saved)
            calls.push(values[0])
            return [{}]
        } },
        useServerStripe: async () => { stripeInitializations++; return { prices: { retrieve: async () => ({ id: 'price_fixture', active: true, type: 'one_time',
            currency: 'thb', unit_amount: 1200, product: { id: 'prod_fixture', active: true, name: 'Pass' } }) },
        checkout: { sessions: { create: async ({ metadata, expires_at, after_expiration, consent_collection, custom_text }, options) => {
            createCalls++
            assert.deepEqual(calls, ['release-stale', metadata.inclusions_snapshot_key])
            assert.equal(metadata.checkout_reservation_id, reservation.id)
            assert.equal(expires_at, reservation.expiresAt)
            assert.equal(after_expiration.recovery.enabled, false)
            assert.deepEqual(consent_collection, { terms_of_service: 'required' })
            assert.equal(custom_text.terms_of_service_acceptance.message,
                'All ticket sales are final and non-refundable for customer-initiated cancellations. A full refund will only be issued if the event is cancelled by the organizer. Tickets are valid for one-time entry only, and attendees must present their E-Ticket together with an original ID or passport at check-in.')
            assert.equal(options.idempotencyKey, `ticket-checkout-${reservation.id}`)
            assert.doesNotMatch(JSON.stringify(metadata), /One meal|Ignored client data/)
            if (createFails) throw new Error('Stripe request timed out')
            return { id: 'cs_test_fixture', url: 'https://example.invalid/checkout' }
        } } } } },
    })
    const request = { body: { priceId: 'price_fixture', email: 'test@example.invalid', eventEditionId: 1,
        inclusions: [{ title: 'Ignored client data' }] } }
    await assert.rejects(handler(request), { statusCode: 400 })
    for (const invalid of [false, 'true', 1]) {
        await assert.rejects(handler({ body: { ...request.body, acceptedBookingTerms: invalid } }), { statusCode: 400 })
    }
    assert.equal(stripeInitializations, 0)
    assert.deepEqual(calls, [])
    request.body.acceptedBookingTerms = true
    assert.deepEqual(await handler(request), { url: 'https://example.invalid/checkout' })
    assert.equal(calls.at(-1), 'attached')
    calls.length = 0
    unavailable = true
    await assert.rejects(handler(request), { statusCode: 409 })
    assert.equal(createCalls, 1)
    calls.length = 0
    unavailable = false
    createFails = true
    await assert.rejects(handler(request), { statusCode: 503 })
    assert.equal(createCalls, 2)
    assert.equal(released, 1)
})