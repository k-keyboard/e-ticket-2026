import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
    announcementStorageVersion,
    getBangkokDateKey,
    isSafeAnnouncementUrl,
    isValidAnnouncementImageFilename,
} from '../shared/announcement.ts'
import { validateAnnouncement, validateAnnouncementId } from '../server/utils/announcementValidation.ts'

test('validates safe announcement URLs and rejects javascript/protocol-relative links', () => {
    assert.equal(isSafeAnnouncementUrl('https://yipengchiangmaifest.com/faq'), true)
    assert.equal(isSafeAnnouncementUrl('http://localhost:3000/tickets'), true)
    assert.equal(isSafeAnnouncementUrl('/faq'), true)
    assert.equal(isSafeAnnouncementUrl('#ticket'), true)
    assert.equal(isSafeAnnouncementUrl('javascript:alert(1)'), false)
    assert.equal(isSafeAnnouncementUrl('//evil.example'), false)
    assert.equal(isSafeAnnouncementUrl(''), false)
})

test('validates announcement image filenames strictly', () => {
    assert.equal(isValidAnnouncementImageFilename('550e8400-e29b-41d4-a716-446655440000.webp'), true)
    assert.equal(isValidAnnouncementImageFilename('../secret.png'), false)
    assert.equal(isValidAnnouncementImageFilename('photo.svg'), false)
})

test('validates announcement payload including markdown links, CTA pair, and date window', () => {
    const valid = validateAnnouncement({
        title: 'Door Time Update',
        body: 'Please check [FAQ](/faq) before arriving.',
        body_format: 'markdown',
        image_filename: '550e8400-e29b-41d4-a716-446655440000.png',
        cta_label: 'View FAQ',
        cta_url: '/faq',
        priority: 'urgent',
        is_active: true,
        starts_at: '2026-12-30 10:00:00',
        ends_at: '2026-12-31 23:59:59',
    })
    assert.equal(valid.priority, 'urgent')
    assert.equal(valid.is_active, true)
    const imageOnly = validateAnnouncement({
        image_filename: '550e8400-e29b-41d4-a716-446655440000.png',
        is_active: true,
    })
    assert.equal(imageOnly.title, '')
    assert.equal(imageOnly.body, '')
    assert.equal(validateAnnouncementId('12'), 12)
    assert.throws(() => validateAnnouncementId('0'))
    assert.throws(() => validateAnnouncement({
        title: 'Missing image',
        body: 'No image attached',
        is_active: true,
    }), { statusCode: 400 })
    assert.throws(() => validateAnnouncement({
        title: 'Bad link',
        body: 'Click [here](javascript:alert(1))',
        body_format: 'markdown',
        image_filename: '550e8400-e29b-41d4-a716-446655440000.png',
        is_active: true,
    }), { statusCode: 400 })
    assert.throws(() => validateAnnouncement({
        title: 'Incomplete CTA',
        body: 'Hello',
        image_filename: '550e8400-e29b-41d4-a716-446655440000.png',
        cta_label: 'Only label',
        is_active: true,
    }), { statusCode: 400 })
    assert.throws(() => validateAnnouncement({
        title: 'Inverted dates',
        body: 'Hello',
        image_filename: '550e8400-e29b-41d4-a716-446655440000.png',
        is_active: true,
        starts_at: '2026-12-31 12:00:00',
        ends_at: '2026-12-30 12:00:00',
    }), { statusCode: 400 })
})

test('formats Bangkok date key and storage version consistently', () => {
    assert.match(getBangkokDateKey(new Date('2026-12-30T17:00:00Z')), /^2026-12-31$/)
    assert.equal(announcementStorageVersion({ id: 5, updated_at: '2026-12-30T04:00:00Z' }), '5:2026-12-30T04:00:00Z')
})
