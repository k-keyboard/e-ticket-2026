import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { getUploadPath, validateUploadedImage } from '../server/utils/uploads.ts'

// Nitro supplies this auto-import in production; isolate configuration for unit tests.
let uploadDir = '/tmp/e-ticket-test-uploads'
globalThis.useRuntimeConfig = () => ({ uploadDir })
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')

test('configured root, shared relative path and default fallback', () => {
  assert.equal(getUploadPath({}, 'articles', 'test.png'), '/tmp/e-ticket-test-uploads/articles/test.png')
  uploadDir = '../uploads_data'
  assert.equal(getUploadPath({}, 'gallery'), path.resolve(process.cwd(), '../uploads_data/gallery'))
  uploadDir = ''
  assert.equal(getUploadPath({}, 'gallery'), path.resolve(process.cwd(), '../uploads_data/gallery'))
  uploadDir = '/tmp/e-ticket-test-uploads'
})

test('rejects paths escaping the root and malformed paths', () => {
  for (const segments of [['..', 'secret.png'], ['/etc/passwd'], [''], ['gallery', '..', '..', 'secret.png'], ['gallery', '..\\secret.png'], ['gallery', 'bad\0.png']]) {
    assert.throws(() => getUploadPath({}, ...segments), error => error.statusCode === 400)
  }
})

test('accepts supported image signatures and case-insensitive extensions', () => {
  assert.equal(validateUploadedImage('test.PNG', png), '.png')
  assert.equal(validateUploadedImage('test.jpg', Buffer.from([0xff, 0xd8, 0xff])), '.jpg')
  assert.equal(validateUploadedImage('test.jpeg', Buffer.from([0xff, 0xd8, 0xff])), '.jpeg')
  assert.equal(validateUploadedImage('test.gif', Buffer.from('GIF89a')), '.gif')
  assert.equal(validateUploadedImage('test.webp', Buffer.from('RIFF1234WEBP')), '.webp')
})

test('rejects unsupported formats, spoofed files, empty files and oversized files', () => {
  for (const [name, data, status] of [
    ['test.svg', Buffer.from('<svg/>'), 415],
    ['test.png', Buffer.from('not an image'), 415],
    ['test.jpg', png, 415],
    ['test.gif', Buffer.alloc(0), 415],
    ['test.png', Buffer.alloc(5 * 1024 * 1024 + 1), 413]
  ]) {
    assert.throws(() => validateUploadedImage(name, data), error => error.statusCode === status)
  }
})