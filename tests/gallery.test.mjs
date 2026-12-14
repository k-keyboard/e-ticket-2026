import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { createError } from 'h3'
import { validateGalleryId, validateGalleryYear, validateGalleryUploadYear, validateGalleryEditYear, validateGalleryCaption, validateGalleryIds, parseGalleryPagination, parseGalleryFilters } from '../server/utils/galleryValidation.ts'

test('event year is explicit and independent of upload date', () => {
    assert.equal(validateGalleryYear('2026'), 2026)
    assert.equal(validateGalleryYear(2027), 2027)
    for (const value of [null, undefined, '', 'latest', 'all', '2026 OR 1=1', '26', 1899, 10000, 2026.5, ['2026']]) {
        assert.throws(() => validateGalleryYear(value), error => error.statusCode === 400)
    }
})

test('gallery uploads accept an explicit unassigned choice without changing numeric year validation', () => {
    assert.equal(validateGalleryUploadYear('unassigned'), null)
    assert.equal(validateGalleryUploadYear('2027'), 2027)
    for (const value of [undefined, null, '', 'null', 'latest', ['unassigned']]) {
        assert.throws(() => validateGalleryUploadYear(value), error => error.statusCode === 400)
    }
    assert.throws(() => validateGalleryYear('unassigned'), error => error.statusCode === 400)
})

test('captions are optional trimmed plain text and bounded', () => {
    for (const value of [undefined, null, '', '   ']) assert.equal(validateGalleryCaption(value), null)
    assert.equal(validateGalleryCaption('  First\nSecond  '), 'First\nSecond')
    assert.equal(validateGalleryCaption('<script>text</script>'), '<script>text</script>')
    for (const value of [42, {}, 'x'.repeat(1001)]) assert.throws(() => validateGalleryCaption(value), error => error.statusCode === 400)
})

test('editing a gallery year requires an explicit null to remove it', () => {
    assert.equal(validateGalleryEditYear(null), null)
    assert.equal(validateGalleryEditYear('2027'), 2027)
    for (const value of [undefined, '', 'null', 'unassigned', 'all', 0]) {
        assert.throws(() => validateGalleryEditYear(value), { statusCode: 400 })
    }
})

const runYearEdit = (path, body, rows, attached = false) => {
    const source = stripTypeScriptTypes(readFileSync(new URL(`../server/api/${path}.ts`, import.meta.url), 'utf8'))
        .replace(/^import .*\n/gm, '').replace('export default ', 'return ')
    const writes = [], audits = [], checkedYears = []
    const deps = {
        defineEventHandler: fn => fn,
        requireAccountAdmin: async () => ({ id: 1 }),
        readBody: async () => body,
        getRouterParam: () => '4',
        validateGalleryId, validateGalleryIds, validateGalleryEditYear, validateGalleryCaption, createError,
        requireGalleryYear: async year => { checkedYears.push(year) },
        assertGalleryPhotosNotAttached: async () => {
            if (attached) throw createError({ statusCode: 409 })
        },
        db: {},
        withAdminAuditTransaction: (_, work) => work({ query: async (sql, params) => {
            if (sql.startsWith('SELECT')) return [rows]
            writes.push({ sql, params })
            return []
        } }),
        writeAdminAudit: async (_, actor, entry) => { audits.push(entry) },
    }
    const handler = new Function(...Object.keys(deps), source)(...Object.values(deps))
    return { result: handler({}), writes, audits, checkedYears }
}

test('single-image year removal preserves its caption and audits the null year', async () => {
    const { result, writes, audits, checkedYears } = runYearEdit('gallery/[id].put', { event_year: null },
        [{ id: 4, event_year: 2027, caption: '  North gate  ' }])
    assert.deepEqual(await result, { success: true })
    assert.deepEqual(writes.map(write => write.params), [[null, '  North gate  ', 4]])
    assert.deepEqual(checkedYears, [])
    assert.equal(audits[0].details.changes[0].after, null)
})

test('bulk year removal updates only assigned photos and keeps the attachment guard for assignment', async () => {
    const rows = [{ id: 4, event_year: 2027 }, { id: 5, event_year: null }]
    const removal = runYearEdit('admin/gallery/year.put', { ids: [4, 5], event_year: null }, rows, true)
    await removal.result
    assert.deepEqual(removal.writes.map(write => write.params), [[null, 4]])
    assert.doesNotMatch(removal.writes[0].sql, /caption/)
    assert.deepEqual(removal.audits.map(entry => entry.targetId), [4])

    for (const [path, body] of [['gallery/[id].put', { event_year: 2027 }],
        ['admin/gallery/year.put', { ids: [4], event_year: 2027 }]]) {
        const assignment = runYearEdit(path, body, [{ id: 4, event_year: null }], true)
        await assert.rejects(assignment.result, { statusCode: 409 })
        assert.deepEqual(assignment.checkedYears, [2027])
        assert.deepEqual(assignment.writes, [])
    }
})

test('bulk year changes accept only a bounded list of valid IDs', () => {
    assert.deepEqual(validateGalleryIds([1, '2', 1]), [1, 2])
    for (const value of [null, [], [0], [-1], ['1 OR 1=1'], Array(101).fill(1)]) {
        assert.throws(() => validateGalleryIds(value), error => error.statusCode === 400)
    }
})

test('gallery pagination supports all years without silently truncating records', () => {
    assert.deepEqual(parseGalleryPagination(undefined, undefined), { limit: 24, offset: 0 })
    assert.deepEqual(parseGalleryPagination('24', '48'), { limit: 24, offset: 48 })
    for (const [limit, offset] of [['0', '0'], ['101', '0'], ['24', '-1'], ['bad', '0'], [['24'], '0']]) {
        assert.throws(() => parseGalleryPagination(limit, offset), error => error.statusCode === 400)
    }
})

test('gallery search escapes LIKE wildcards and binds input, including image IDs', () => {
    assert.deepEqual(parseGalleryFilters({}), { conditions: [], values: [], orderBy: 'id DESC' })
    const filters = parseGalleryFilters({ search: '  50%_done=  ', caption: 'without', sort: 'oldest' })
    assert.deepEqual(filters.values, ['%50=%=_done==%', '%50=%=_done==%', '50%_done='])
    assert.equal(filters.orderBy, 'id ASC')
    assert.match(filters.conditions[1], /IS NULL/)
    assert.equal(parseGalleryFilters({ search: '#125' }).values[2], '125')
    assert.match(parseGalleryFilters({ caption: 'with' }).conditions[0], /IS NOT NULL/)
    const injection = "' OR 1=1 --"
    assert.ok(!parseGalleryFilters({ search: injection }).conditions.join('').includes(injection))
})

test('gallery filters reject malformed query values and SQL sort injection', () => {
    for (const query of [{ search: ['x'] }, { search: 'x'.repeat(201) }, { caption: ['all'] }, { caption: 'invalid' }, { sort: 'id; DROP TABLE gallery' }, { sort: ['oldest'] }]) {
        assert.throws(() => parseGalleryFilters(query), error => error.statusCode === 400)
    }
})