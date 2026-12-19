import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { createError } from 'h3'
import { MAX_VENUE_PHOTOS, validateVenue, validateVenueMapUrl, validateVenueEditionId, validateVenuePhotos } from '../shared/venue.ts'

const venue = { name: ' Test Venue ', address: ' Test Address\nLine 2 ', atmosphere: ' Nature ',
    map_embed_url: 'https://www.google.com/maps/embed?pb=!1m18!test', is_published: true }
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('homepage separates location and atmosphere with the map in between', () => {
    const home = read('../app/pages/index.vue')
    const section = home.slice(home.lastIndexOf('<section', home.indexOf('id="venue"')), home.indexOf('<section id="articles"'))
    const location = section.indexOf('selectedVenue.address')
    const map = section.indexOf('class="map-wrapper"')
    const atmosphereCard = section.indexOf('class="venue-info-card venue-atmosphere-card"')
    const atmosphere = section.indexOf('selectedVenue.atmosphere')
    assert.ok(location >= 0 && location < map && map < atmosphereCard && atmosphereCard < atmosphere)
    assert.equal((section.match(/class="venue-info-card/g) || []).length, 2)
    assert.match(home, /\.venue-configured-text\s*\{\s*white-space: pre-wrap;\s*overflow-wrap: anywhere;\s*\}/)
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
    assert.match(home, /useFetch\(\s*['"]\/api\/venues\/selected['"],?\s*\)/)
    assert.match(home, /:src="selectedVenue.map_embed_url"/)
    assert.doesNotMatch(home, /Ban Pao Subdistrict|!1d15086/)
    const layout = read('../app/layouts/admin.vue')
    assert.match(layout, /path: '\/admin\/tickets'[^\n]*\n\s*\{ key: 'event-editions'[^\n]*\n\s*\{ key: 'venues'/)
})

test('venue photo links preserve order, allow removal, and reject duplicates or invalid input', () => {
    assert.deepEqual(validateVenuePhotos([]), [])
    assert.deepEqual(validateVenuePhotos([{ id: 7, label: ' North gate ', url: 'ignored' }, { id: 3, label: '' }]),
        [{ id: 7, label: 'North gate' }, { id: 3, label: '' }])
    for (const value of [null, {}, [null], [{ id: '3', label: '' }], [{ id: 0, label: '' }], [{ id: 3 }],
        [{ id: 3, label: 'x'.repeat(256) }], [{ id: 3, label: '' }, { id: 3, label: '' }], Array(MAX_VENUE_PHOTOS + 1)]) {
        assert.throws(() => validateVenuePhotos(value))
    }
})

const venuePhotoUtils = db => {
    const source = read('../server/utils/venuePhotos.ts').replace(/^import .*\n/gm, '').replaceAll('export const ', 'const ')
    return new Function('createError', 'db', `${stripTypeScriptTypes(source)}; return { listVenuePhotos, replaceVenuePhotos, assertGalleryPhotosNotAttached }`)(createError, db)
}

test('venue photo persistence rejects ineligible IDs before changing attachments and stores requested order', async () => {
    const { replaceVenuePhotos } = venuePhotoUtils(null)
    const links = [{ id: 8, label: 'Gate A' }, { id: 2, label: '' }]
    const queries = []
    const connection = { query: async (sql, params) => {
        queries.push({ sql, params })
        return [sql.startsWith('SELECT id') ? [{ id: 8 }] : []]
    } }
    await assert.rejects(replaceVenuePhotos(connection, 6, links), { statusCode: 409 })
    assert.equal(queries.length, 1)
    assert.match(queries[0].sql, /event_year IS NULL.*FOR UPDATE/)

    queries.length = 0
    connection.query = async (sql, params) => {
        queries.push({ sql, params })
        return [sql.startsWith('SELECT id') ? [{ id: 2 }, { id: 8 }] : []]
    }
    assert.equal(await replaceVenuePhotos(connection, 6, links), true)
    assert.deepEqual(queries.at(-1).params, [6, 8, 0, 'Gate A', 6, 2, 1, ''])
})

test('venue photo responses omit internal filenames for visitors and gallery mutations reject linked photos', async () => {
    const queries = []
    const { listVenuePhotos, assertGalleryPhotosNotAttached } = venuePhotoUtils({ query: async (sql, params) => {
        queries.push({ sql, params })
        return [[{ id: 4, image_name: 'generated.webp', caption: null, original_name: 'private.webp', label: 'Zone A' }]]
    } })
    assert.deepEqual(await listVenuePhotos(7), [{ id: 4, url: '/api/gallery/view/generated.webp', caption: '', label: 'Zone A' }])
    assert.match(queries[0].sql, /p.event_edition_id = \? AND g.event_year IS NULL ORDER BY p.sort_order/)
    assert.deepEqual(queries[0].params, [7])
    await assert.rejects(assertGalleryPhotosNotAttached({ query: async () => [[{ gallery_id: 4 }]] }, [4]), { statusCode: 409 })
    for (const endpoint of ['gallery/[id].delete', 'gallery/[id].put', 'admin/gallery/bulk-delete.post', 'admin/gallery/year.put']) {
        assert.match(read(`../server/api/${endpoint}.ts`), /await assertGalleryPhotosNotAttached\(connection,/)
    }
})