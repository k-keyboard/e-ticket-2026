import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canShowAdminShortcut } from '../app/utils/adminShortcut.ts'

test('front-end admin shortcut is visible only to signed-in owner/staff', () => {
    for (const role of ['owner', 'staff']) {
        assert.equal(canShowAdminShortcut(true, role), true)
        assert.equal(canShowAdminShortcut(false, role), false)
    }
    for (const role of ['customer', 'user', 'admin', '', undefined, null, {}, ['owner']]) {
        assert.equal(canShowAdminShortcut(true, role), false)
        assert.equal(canShowAdminShortcut(false, role), false)
    }
})