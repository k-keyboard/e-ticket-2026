import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { resolvePurchasedTicketEvent } from '../shared/purchasedTicketEvent.ts'

const edition = { event_edition_id: 4, event_name_snapshot: 'Festival 2027', event_code: 'yi_peng',
    event_year: 2027, event_starts_on: '2027-11-13', event_ends_on: '2027-11-14' }
const empty = { event_edition_id: null, event_name_snapshot: null, event_code: null,
    event_year: null, event_starts_on: null, event_ends_on: null }

test('current fields of the same edition replace older display data; missing or different editions do not', () => {
    const updated = { ...edition, event_name_snapshot: 'Updated festival', event_starts_on: '2027-11-12' }
    assert.deepEqual(resolvePurchasedTicketEvent(edition, updated), { ...updated, event_details_source: 'purchased_edition' })
    for (const linked of [null, { ...updated, event_edition_id: 9 }]) {
        assert.deepEqual(resolvePurchasedTicketEvent(edition, linked), { ...edition, event_details_source: 'snapshot' })
    }
})

test('legacy tickets resolve the whole linked event without mutating inputs', () => {
    assert.deepEqual(resolvePurchasedTicketEvent(empty, edition), { ...edition, event_details_source: 'ticket_binding' })
    assert.equal(empty.event_year, null)
    assert.deepEqual(resolvePurchasedTicketEvent({ ...empty, event_edition_id: 4 }, edition),
        { ...edition, event_details_source: 'purchased_edition' })
})

test('legacy display does not mix editions and allows edits to the linked edition', () => {
    for (const change of [{ event_year: 2026 }, { event_edition_id: 9 }]) {
        const snapshot = { ...empty, ...change }
        assert.deepEqual(resolvePurchasedTicketEvent(snapshot, edition), { ...snapshot, event_details_source: 'unavailable' })
    }
    assert.equal(resolvePurchasedTicketEvent({ ...empty, event_year: 2027 }, edition).event_details_source, 'ticket_binding')
    assert.deepEqual(resolvePurchasedTicketEvent({ ...empty, event_name_snapshot: 'Old Name' }, edition),
        { ...edition, event_details_source: 'ticket_binding' })
})

test('unbound, missing or invalid linked editions do not invent dates', () => {
    for (const linked of [null, { ...edition, event_starts_on: null }, { ...edition, event_ends_on: '2027-11-12' },
        { ...edition, event_year: 2028 }, { ...edition, event_starts_on: '2027-02-29' }]) {
        assert.deepEqual(resolvePurchasedTicketEvent(empty, linked), { ...empty, event_details_source: 'unavailable' })
    }
})

test('API uses purchased edition before product binding without filtering historical editions or writing DB', () => {
    const api = readFileSync(new URL('../server/api/tickets/my-tickets.get.ts', import.meta.url), 'utf8')
    assert.match(api, /COALESCE\(ot.event_edition_id, t.event_edition_id\)/)
    assert.match(api, /resolvePurchasedTicketEvent/)
    assert.match(api, /'Cache-Control', 'no-store'/)
    assert.doesNotMatch(api, /event_sales_settings|e.status\s*=|UPDATE\s|INSERT\s|MAX\(/)
})