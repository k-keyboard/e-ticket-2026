import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { validateVenue, validateVenueMapUrl, validateVenueEditionId } from '../shared/venue.ts'

const venue = { name: ' Test Venue ', address: ' Test Address\nLine 2 ', atmosphere: ' Nature ',
    map_embed_url: 'https://www.google.com/maps/embed?pb=!1m18!test', is_published: true }
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('homepage separates location and atmosphere with the map in between', () => {
    const home = read('../app/pages/index.vue')
    const section = home.slice(home.indexOf('<section v-if="selectedVenue'), home.indexOf('<section id="articles"'))
    const location = section.indexOf('selectedVenue.address')
    const map = section.indexOf('class="map-wrapper"')
    const atmosphereCard = section.indexOf('class="venue-info-card venue-atmosphere-card"')
    const atmosphere = section.indexOf('selectedVenue.atmosphere')
    assert.ok(location >= 0 && location < map && map < atmosphereCard && atmosphereCard < atmosphere)
    assert.equal((section.match(/class="venue-info-card/g) || []).length, 2)
    assert.match(home, /\.venue-configured-text \{ white-space: pre-wrap; overflow-wrap: anywhere; \}/)
})

test('venue validates plain-text fields and trims published configuration', () => {
    const result = validateVenue(venue)
    assert.equal(result.name, 'Test Venue')
    assert.equal(result.address, 'Test Address\nLine 2')
    assert.equal(result.atmosphere, 'Nature')
    assert.equal(result.map_embed_url, venue.map_embed_url)
    assert.equal(result.is_published, true)
    assert.equal(validateVenue({ ...venue, name: '<script>plain text</script>' }).name, '<script>plain text</script>')
})

test('drafts allow empty fields but published venues must be complete', () => {
    const draft = { name: '', address: '', atmosphere: '', map_embed_url: '', is_published: false }
    assert.deepEqual(validateVenue(draft), draft)
    for (const key of ['name', 'address', 'atmosphere', 'map_embed_url']) {
        assert.throws(() => validateVenue({ ...venue, [key]: '' }))
    }
    for (const body of [null, [], {}, { ...venue, is_published: 1 }, { ...venue, name: 'x'.repeat(256) }, { ...venue, address: 'x'.repeat(2001) }]) {
        assert.throws(() => validateVenue(body))
    }
})

test('map allowlist rejects executable HTML, non-embed URLs and host bypasses', () => {
    assert.equal(validateVenueMapUrl(''), '')
    assert.equal(validateVenueMapUrl(`  ${venue.map_embed_url}  `), venue.map_embed_url)
    for (const url of [
        '<iframe src="https://www.google.com/maps/embed?pb=x"></iframe>',
        'javascript:alert(1)', 'data:text/html,test', 'http://www.google.com/maps/embed?pb=x',
        'https://www.google.com.evil.invalid/maps/embed?pb=x', 'https://evil.invalid/maps/embed?pb=x',
        'https://www.google.com@evil.invalid/maps/embed?pb=x', 'https://evil@www.google.com/maps/embed?pb=x',
        'https://www.google.com:444/maps/embed?pb=x', 'https://maps.app.goo.gl/example',
        'https://www.google.com/maps/place/test', 'https://www.google.com/maps/embed',
        'https://www.google.com/maps/embed?pb=x#fragment', 'x'.repeat(8001), undefined,
    ]) assert.throws(() => validateVenueMapUrl(url))
})

test('venue edition IDs accept only bounded positive integers', () => {
    assert.equal(validateVenueEditionId('7'), 7)
    assert.equal(validateVenueEditionId(8), 8)
    for (const id of [null, undefined, 0, -1, 1.5, '1 OR 1=1', '01', '1.2', 4294967296]) assert.throws(() => validateVenueEditionId(id))
})

test('venue routes protect admin writes and public queries use only explicit selected published edition', () => {
    for (const name of ['[id].get', '[id].put']) {
        const api = read(`../server/api/admin/venues/${name}.ts`)
        assert.match(api, name.endsWith('.get') ? /await requireFaqAdmin\(event\)/ : /await requireAccountAdmin\(event\)/)
        assert.match(api, /validateVenueEditionId/)
    }
    assert.match(read('../server/api/admin/venues/[id].put.ts'), /validateVenue\(body\)/)
    const api = read('../server/api/venues/selected.get.ts')
    assert.match(api, /v.event_edition_id = e.id/)
    assert.match(api, /e.status = 'published' AND v.is_published = 1/)
    assert.match(api, /validateVenue\(/)
    assert.doesNotMatch(api, /getFullYear|MAX\(/)
})

test('venue UI has safe preview, loading guard and consistent menu order', () => {
    const page = read('../app/pages/admin/venues.vue')
    assert.match(page, /validateVenueMapUrl\(form.map_embed_url\)/)
    assert.match(page, /currentRequest !== request/)
    assert.match(page, /loadedId !== editionId/)
    assert.match(page, /:src="previewMap"/)
    assert.doesNotMatch(page, /v-html/)
    const home = read('../app/pages/index.vue')
    assert.match(home, /useFetch\('\/api\/venues\/selected'\)/)
    assert.match(home, /:src="selectedVenue.map_embed_url"/)
    assert.doesNotMatch(home, /Ban Pao Subdistrict|!1d15086/)
    const layout = read('../app/layouts/admin.vue')
    assert.match(layout, /path: '\/admin\/tickets'[^\n]*\n\s*\{ key: 'event-editions'[^\n]*\n\s*\{ key: 'venues'/)
})