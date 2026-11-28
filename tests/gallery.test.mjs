import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateGalleryYear, validateGalleryCaption, validateGalleryIds, parseGalleryPagination, parseGalleryFilters } from '../server/utils/galleryValidation.ts'

test('event year is explicit and independent of upload date', () => {
    assert.equal(validateGalleryYear('2026'), 2026)
    assert.equal(validateGalleryYear(2027), 2027)
    for (const value of [null, undefined, '', 'latest', 'all', '2026 OR 1=1', '26', 1899, 10000, 2026.5, ['2026']]) {
        assert.throws(() => validateGalleryYear(value), error => error.statusCode === 400)
    }
})

test('captions are optional trimmed plain text and bounded', () => {
    for (const value of [undefined, null, '', '   ']) assert.equal(validateGalleryCaption(value), null)
    assert.equal(validateGalleryCaption('  First\nSecond  '), 'First\nSecond')
    assert.equal(validateGalleryCaption('<script>text</script>'), '<script>text</script>')
    for (const value of [42, {}, 'x'.repeat(1001)]) assert.throws(() => validateGalleryCaption(value), error => error.statusCode === 400)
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