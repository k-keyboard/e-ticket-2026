import assert from 'node:assert/strict'
import { test } from 'node:test'
import { galleryUploadFileError, MAX_GALLERY_UPLOAD_BYTES, releaseGalleryPreviews } from '../app/utils/galleryUpload.ts'

const image = (overrides = {}) => ({ name: 'photo.png', size: 1024, type: 'image/png', ...overrides })

test('upload selection accepts supported files at the size/count boundaries', () => {
    for (const [name, type] of [['photo.JPG', 'image/jpeg'], ['photo.jpeg', 'image/jpeg'], ['photo.PNG', 'image/png'], ['photo.gif', 'image/gif'], ['photo.webp', 'image/webp'], ['photo.png', '']]) {
        assert.equal(galleryUploadFileError(image({ name, type, size: MAX_GALLERY_UPLOAD_BYTES }), 99), null)
    }
})

test('upload selection rejects unsupported, empty, oversized and excess files', () => {
    for (const file of [image({ name: 'photo.svg', type: 'image/svg+xml' }), image({ type: 'text/plain' }), image({ size: 0 }), image({ size: MAX_GALLERY_UPLOAD_BYTES + 1 }), image({ name: 'photo.png.exe' })]) {
        assert.equal(typeof galleryUploadFileError(file, 0), 'string')
    }
    assert.match(galleryUploadFileError(image(), 100), /100/)
})

test('preview cleanup revokes only the supplied preview URLs', () => {
    const released = []
    const items = [{ url: 'blob:first' }, { url: 'blob:second' }]
    releaseGalleryPreviews([items[0]], url => released.push(url))
    assert.deepEqual(released, ['blob:first'])
    releaseGalleryPreviews(items.slice(1), url => released.push(url))
    assert.deepEqual(released, ['blob:first', 'blob:second'])
    releaseGalleryPreviews([], () => assert.fail('No previews to release'))
})