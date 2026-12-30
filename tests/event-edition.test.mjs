import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { validateEventEdition, formatEventDates, parseEventSnapshot, describePurchasedEvent } from '../shared/eventEdition.ts'
import { newEventEditionForm, suggestedEventName } from '../shared/eventEditionForm.ts'
import { describeTicketBindings } from '../shared/ticketBindings.ts'
import { requireActiveTicketEvent } from '../shared/activeTicket.ts'

const edition = { name: 'Test Festival', event_code: 'yi_peng', event_year: 2027,
    starts_on: '2027-11-14', ends_on: '2027-11-15', status: 'published' }

test('purchased event display uses only purchase snapshots and explicit missing-data text', () => {
    const snapshot = { event_name_snapshot: 'Original Festival', event_year: 2027,
        event_starts_on: '2027-11-13', event_ends_on: '2027-11-14' }
    assert.deepEqual(describePurchasedEvent(snapshot), {
        name: 'Original Festival', year: 2027, dates: '13 Nov 2027 – 14 Nov 2027',
    })
    assert.equal(describePurchasedEvent({ ...snapshot, event_year: '2027' }).year, 2027)
    assert.equal(describePurchasedEvent({ ...snapshot, event_ends_on: '2027-11-13' }).dates, '13 Nov 2027')
    for (const input of [null, {}, { event_name: 'Current event', event_year: null },
        { ...snapshot, event_starts_on: null }, { ...snapshot, event_ends_on: '2027-11-12' },
        { ...snapshot, event_starts_on: '2027-02-29' }, { ...snapshot, event_year: 2028 }]) {
        assert.equal(describePurchasedEvent(input).dates, 'Event dates unavailable — please contact support')
    }
    assert.equal(describePurchasedEvent({ event_name: 'Current event' }).name, 'Event name unavailable')
    assert.equal(describePurchasedEvent({ event_year: 0 }).year, null)
})

test('My Tickets shows readable dates before the title and QR contains no hardcoded year', () => {
    const purchased = readFileSync(new URL('../app/components/TicketCardMyOrder.vue', import.meta.url), 'utf8')
    const card = readFileSync(new URL('../app/components/FestivalTicketCard.vue', import.meta.url), 'utf8')
    const dialog = readFileSync(new URL('../app/components/TicketPassDialog.vue', import.meta.url), 'utf8')
    assert.match(purchased, /describePurchasedEvent\(props.ticket\)/)
    assert.match(purchased, /<FestivalTicketCard/)
    assert.ok(card.indexOf('class="event-details"') < card.indexOf('class="ticket-title"'))
    assert.match(card, /\.event-details\s*\{[^}]*color: #334155/s)
    assert.match(card, /isolation: isolate/)
    assert.match(card, /z-index: -1/)
    assert.match(dialog, /describePurchasedEvent\(selected.value\)/)
    assert.match(dialog, /eventDetails.dates/)
    assert.doesNotMatch(dialog, /CELESTIAL LANNA FEST 2026/)
    assert.doesNotMatch(purchased + card, /useFetch|selectedEvent|event-editions\/selected/)
})

test('active tickets require actual bound event fields instead of guessing from product names', () => {
    const ticket = { id: 1, name: 'Yi Peng Festival 2027 Ticket', event_edition_id: 4,
        event_name: 'Configured Festival', event_year: 2027, event_starts_on: '2027-11-13', event_ends_on: '2027-11-14' }
    assert.equal(requireActiveTicketEvent(ticket), ticket)
    assert.equal(requireActiveTicketEvent(null), null)
    for (const key of ['event_edition_id', 'event_name', 'event_year', 'event_starts_on', 'event_ends_on']) {
        assert.throws(() => requireActiveTicketEvent({ ...ticket, [key]: undefined }))
    }
    assert.throws(() => requireActiveTicketEvent({ id: 1, name: 'Yi Peng Festival 2027 Ticket' }))
    assert.throws(() => requireActiveTicketEvent({ ...ticket, event_ends_on: '2027-11-12' }))
    assert.throws(() => requireActiveTicketEvent({ ...ticket, event_year: 2026 }))
})

test('preview and admission fail visibly on incomplete event contracts and center event details', () => {
    const page = readFileSync(new URL('../app/pages/index.vue', import.meta.url), 'utf8')
    const preview = readFileSync(new URL('../app/components/TicketExample.vue', import.meta.url), 'utf8')
    const api = readFileSync(new URL('../server/api/tickets/active.get.ts', import.meta.url), 'utf8')
    assert.match(page, /transform: requireActiveTicketEvent/)
    assert.match(page, /v-if="ticketError"/)
    assert.match(page, /admission-event-details/)
    assert.match(preview, /v-if="!hasEventDetails"/)
    assert.match(preview, /year: props.data.event_year/)
    assert.match(preview, /<FestivalTicketCard/)
    assert.match(api, /return requireActiveTicketEvent\(rows\?\.\[0\] \|\| null\)/)
})

test('public branding shares the selected sales edition and does not use the calendar year', () => {
    const app = readFileSync(new URL('../app/app.vue', import.meta.url), 'utf8')
    const layout = readFileSync(new URL('../app/layouts/default.vue', import.meta.url), 'utf8')
    const page = readFileSync(new URL('../app/pages/index.vue', import.meta.url), 'utf8')
    assert.match(app, /useFetch\('\/api\/event-editions\/selected', \{ key: 'selected-sales-event' \}\)/)
    assert.doesNotMatch(app, /getFullYear\(/)
    for (const consumer of [layout, page]) {
        assert.match(consumer, /useNuxtData\(['"]selected-sales-event['"]\)/)
    }
    for (const name of ['login', 'register']) {
        const authPage = readFileSync(new URL(`../app/pages/${name}.vue`, import.meta.url), 'utf8')
        assert.match(authPage, /useNuxtData\('selected-sales-event'\)/)
        assert.match(authPage, /v-if="selectedEvent" class="gold-text">\{\{ ` \$\{selectedEvent.event_year\}` \}\}/)
    }
    assert.match(layout, /class="gold-accent">\{\{ ` \$\{selectedEvent.event_year\}` \}\}/)
    assert.doesNotMatch(layout, /gold-accent">2026/)
    assert.match(page, /`The Light of Spiritual Heritage \$\{selectedEvent.event_year\}`/)
})

test('new event forms suggest next year and name using the Thailand calendar', () => {
    const form = newEventEditionForm(new Date('2026-11-29T12:00:00Z'))
    assert.equal(form.event_year, 2027)
    assert.equal(form.name, 'Yi Peng Festival 2027')
    assert.equal(form.starts_on, null)
    assert.equal(form.ends_on, null)
    assert.equal(form.status, 'draft')
    assert.equal(newEventEditionForm(new Date('2026-12-31T18:00:00Z')).event_year, 2028)
})

test('name suggestions follow edited years only until the user customizes the name', () => {
    assert.equal(suggestedEventName('Yi Peng Festival 2027', 2029, true), 'Yi Peng Festival 2029')
    assert.equal(suggestedEventName('Custom Festival', 2029, false), 'Custom Festival')
    assert.equal(suggestedEventName('Existing Name', 2029, false), 'Existing Name')
    for (const year of [null, undefined, 2027.5, 1899, 10000]) {
        assert.equal(suggestedEventName('Current Name', year, true), 'Current Name')
    }
})

test('edition form uses Ant Design date pickers and binding placeholders', () => {
    const page = readFileSync(new URL('../app/pages/admin/event-editions.vue', import.meta.url), 'utf8')
    assert.equal((page.match(/<a-date-picker /g) || []).length, 2)
    assert.doesNotMatch(page, /type="date"/)
    assert.equal((page.match(/value-format="YYYY-MM-DD"/g) || []).length, 2)
    assert.match(page, /:disabled-date="disableEndDate"/)
    for (const text of ['เลือกตั๋วจาก Stripe', 'เลือกงานที่ต้องการผูกตั๋ว', 'ระบุประเภทตั๋ว เช่น standard', 'เลือกวันเริ่มงาน', 'เลือกวันสิ้นสุดงาน']) {
        assert.ok(page.includes(`placeholder="${text}"`))
    }
    assert.match(page, /@update:value="automaticName = false"/)
})

test('event year is explicitly configured and independent of current calendar year', () => {
    assert.equal(validateEventEdition(edition).event_year, 2027)
    assert.equal(validateEventEdition({ ...edition, event_year: 2031, starts_on: '2031-10-01', ends_on: '2031-10-02' }).event_year, 2031)
    assert.throws(() => validateEventEdition({ ...edition, event_year: undefined }))
})

test('edition supports distinct annual dates and drafts without invented dates', () => {
    assert.equal(validateEventEdition(edition).starts_on, '2027-11-14')
    assert.equal(validateEventEdition({ ...edition, event_year: 2028, starts_on: '2028-11-02', ends_on: '2028-11-03' }).starts_on, '2028-11-02')
    assert.equal(validateEventEdition({ ...edition, status: 'draft', starts_on: '', ends_on: '' }).starts_on, null)
    assert.throws(() => validateEventEdition({ ...edition, starts_on: '', ends_on: '' }))
})

test('rejects nonexistent, inverted, incomplete and mismatched year dates', () => {
    for (const change of [{ starts_on: '2027-02-29' }, { starts_on: '2027-11-16' }, { ends_on: null },
        { starts_on: '2026-11-14' }, { starts_on: '2027-11-14T00:00:00Z' }, { status: 'invalid' }]) {
        assert.throws(() => validateEventEdition({ ...edition, ...change }))
    }
    assert.equal(validateEventEdition({ ...edition, event_year: 2028, starts_on: '2028-02-29', ends_on: '2028-03-01' }).starts_on, '2028-02-29')
})

test('date formatting uses calendar dates without timezone shifting', () => {
    assert.equal(formatEventDates('2027-11-14', '2027-11-15'), '14 Nov 2027 – 15 Nov 2027')
    assert.equal(formatEventDates('2027-11-14', '2027-11-14'), '14 Nov 2027')
    assert.equal(formatEventDates(null, null), 'Dates to be announced')
})

test('purchase snapshot keeps original dates when admin changes event configuration', () => {
    const metadata = { event_edition_id: '1', event_name: edition.name, event_code: edition.event_code,
        event_year: '2027', event_starts_on: edition.starts_on, event_ends_on: edition.ends_on }
    const snapshot = parseEventSnapshot(metadata)
    const changed = validateEventEdition({ ...edition, starts_on: '2027-12-01', ends_on: '2027-12-02' })
    assert.equal(snapshot.starts_on, '2027-11-14')
    assert.notEqual(snapshot.starts_on, changed.starts_on)
    assert.throws(() => parseEventSnapshot({ ...metadata, event_starts_on: undefined }))
})

test('sales queries use explicit selection and admin routes require authorization', () => {
    const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
    for (const path of ['../server/api/tickets/active.get.ts', '../server/api/stripe/checkout.post.ts']) {
        const code = read(path)
        assert.match(code, /event_sales_settings/)
        assert.doesNotMatch(code, /getFullYear|MAX\(.*event_year|YEAR\(CURDATE/)
    }
    for (const name of ['index.get', 'index.post', '[id].put', 'selection.put', 'bind-ticket.put']) {
        assert.match(read(`../server/api/admin/event-editions/${name}.ts`), name.endsWith('.get') ? /await requireFaqAdmin\(event\)/ : /await requireAccountAdmin\(event\)/)
    }
})

test('edition admin follows existing responsive admin layout and menu follows tickets', () => {
    const page = readFileSync(new URL('../app/pages/admin/event-editions.vue', import.meta.url), 'utf8')
    for (const className of ['admin-container', 'header-wrapper', 'header-content', 'header-actions', 'gold-btn', 'shadow-sm', 'desktop-only', 'mobile-only']) {
        assert.ok(page.includes(className), `Missing existing admin pattern: ${className}`)
    }
    assert.match(page, /<a-table[^>]+:data-source="editions"/)
    assert.match(page, /<a-list[^>]+:data-source="editions"/)
    const layout = readFileSync(new URL('../app/layouts/admin.vue', import.meta.url), 'utf8')
    assert.match(layout, /path: '\/admin\/tickets'[^\n]*\n\s*\{ key: 'event-editions'/)
    assert.equal((layout.match(/key: 'event-editions'/g) || []).length, 1)
})

test('admin header provides a public home link separate from sign out', () => {
    const layout = readFileSync(new URL('../app/layouts/admin.vue', import.meta.url), 'utf8')
    assert.match(layout, /<div class="header-right">\s*<NuxtLink to="\/" class="website-link" aria-label="กลับหน้าบ้าน">/)
    assert.match(layout, /<span>กลับหน้าบ้าน<\/span>\s*<\/NuxtLink>/)
    assert.match(layout, /key="logout" @click="handleLogout"/)
})

test('edition buttons keep readable disabled text without applying enabled hover colors', () => {
    const page = readFileSync(new URL('../app/pages/admin/event-editions.vue', import.meta.url), 'utf8')
    assert.match(page, /\.gold-btn:not\(:disabled\) \{[^}]*color: #fff/)
    assert.match(page, /\.gold-btn:not\(:disabled\):hover/)
    assert.match(page, /\.gold-btn:disabled:hover \{[^}]*background-color: #f5f5f5; color: #595959/)
    assert.equal((page.match(/\? 'เปิดขายอยู่' : 'เลือกเปิดขาย'/g) || []).length, 2)
})

test('binding summaries map exact edition IDs and distinguish missing or unbound events', () => {
    const editions = [{ ...edition, id: 7 }, { ...edition, id: 8, event_year: 2028 }]
    const tickets = [
        { id: 1, name: 'Ticket A', event_edition_id: 8, ticket_type: 'standard' },
        { id: 2, name: 'Ticket B', event_edition_id: null, ticket_type: null },
        { id: 3, name: 'Ticket C', event_edition_id: 99, ticket_type: 'vip' },
    ]
    const summaries = describeTicketBindings(tickets, editions)
    assert.equal(summaries[0].edition.event_year, 2028)
    assert.equal(summaries[0].ticket_type, 'standard')
    assert.equal(summaries[1].edition, null)
    assert.equal(summaries[2].edition, null)
    assert.equal(summaries[2].event_edition_id, 99)
    assert.equal(tickets[0].edition, undefined)
})

test('selection changes require modal confirmation and switches use persisted checked values', () => {
    const page = readFileSync(new URL('../app/pages/admin/event-editions.vue', import.meta.url), 'utf8')
    assert.match(page, /@click="requestSelection\(record.id\)"/)
    assert.match(page, /@click="requestSelection\(item.id\)"/)
    assert.match(page, /@click="requestSelection\(null\)"/)
    assert.match(page, /v-model:open="selectionOpen"/)
    assert.match(page, /@ok="select\(selectionTarget\)"/)
    assert.doesNotMatch(page, /@click="select\(/)
    assert.equal((page.match(/<AdminStatusSwitch :checked=/g) || []).length, 2)
    assert.doesNotMatch(page, /v-model:checked/)
    assert.match(page, /statusBusyId !== null/)
    assert.match(page, /การผูกตั๋วปัจจุบัน/)
    assert.match(page, /currentBinding.value\?\.event_edition_id/)
    const api = readFileSync(new URL('../server/api/admin/event-editions/[id]/status.patch.ts', import.meta.url), 'utf8')
    assert.match(api, /await requireAccountAdmin\(event\)/)
    assert.match(api, /FOR UPDATE/)
    assert.match(api, /!published && Number\(settings\[0\].event_edition_id\) === id/)
    assert.match(api, /published && \(!edition.starts_on/)
    assert.match(api, /edition.status === 'closed' \? 'closed' : 'draft'/)
    const ticketPage = readFileSync(new URL('../app/pages/admin/tickets/index.vue', import.meta.url), 'utf8')
    assert.match(ticketPage, /record.bound_event_name/)
    assert.match(ticketPage, /item.bound_event_name/)
})