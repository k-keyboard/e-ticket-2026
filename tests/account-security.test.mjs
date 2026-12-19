import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { normalizeAccountEmail, validateAccountPassword, canManageAccount, canRemoveOwner } from '../shared/accountPolicy.ts'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const owner = { id: 1, role: 'owner', status: 'active' }
const staff = { id: 2, role: 'staff', status: 'active' }
const traveler = { id: 3, role: 'traveler', status: 'active' }

test('account inputs have placeholders and avoid nested fixed password heights', () => {
    const component = read('app/components/AccountSettings.vue')
    const inputs = component.match(/<a-input(?:-password)?\s[^>]*\/>/g) || []
    assert.equal(inputs.length, 5)
    for (const input of inputs) {
        assert.match(input, /placeholder="[^"]+"/)
        assert.match(input, /autocomplete="(?:email|current-password|new-password)"/)
    }
    assert.match(component, /\.account-settings :deep\(\.ant-input-affix-wrapper\)/)
    assert.match(component, /:deep\(\.ant-input-affix-wrapper > input.ant-input\)\s*\{\s*height: auto;/)
})

test('staff cannot modify owners or grant owner; travelers cannot manage accounts', () => {
    for (const role of ['owner', 'staff', 'traveler']) {
        assert.equal(canManageAccount(staff, owner, role), false)
        assert.equal(canManageAccount(traveler, traveler, role), false)
    }
    assert.equal(canManageAccount(staff, traveler, 'owner'), false)
    assert.equal(canManageAccount(staff, staff, 'owner'), false)
    assert.equal(canManageAccount(staff, traveler, 'staff'), true)
    assert.equal(canManageAccount(owner, traveler, 'owner'), true)
    assert.equal(canManageAccount(owner, traveler, 'invalid'), false)
})

test('last active owner cannot be deleted, suspended or demoted', () => {
    assert.equal(canRemoveOwner(owner, 'owner', 'deleted', 1), false)
    assert.equal(canRemoveOwner(owner, 'staff', 'active', 1), false)
    assert.equal(canRemoveOwner(owner, 'owner', 'suspended', 1), false)
    assert.equal(canRemoveOwner(owner, 'staff', 'active', 2), true)
    assert.equal(canRemoveOwner(owner, 'owner', 'active', 1), true)
})

test('email and password validation rejects invalid and bcrypt-truncated credentials', () => {
    assert.equal(normalizeAccountEmail(' Person@Example.com '), 'person@example.com')
    for (const email of [null, '', 'bad', 'x@y', 'x\ny@example.com', 'x'.repeat(256) + '@example.com']) assert.throws(() => normalizeAccountEmail(email))
    assert.equal(validateAccountPassword('a'.repeat(72)), 'a'.repeat(72))
    for (const password of [null, 'short', 'a'.repeat(73), 'ก'.repeat(25)]) assert.throws(() => validateAccountPassword(password))
})

// Execute the actual route body with controlled dependencies (no real SQL).
const route = (path, dependencies) => {
    const source = stripTypeScriptTypes(read(path)).replace(/^import .*\n/gm, '').replace('export default ', 'return ')
    return new Function(...Object.keys(dependencies), source)(...Object.values(dependencies))
}
const createError = input => Object.assign(new Error(input.message || 'Error'), input)
test('user mutation handler rejects staff escalation and owner mutation before SQL writes', async () => {
    for (const [target, nextRole] of [[owner, 'staff'], [traveler, 'owner']]) {
        const writes = []
        const handler = route('server/api/users/[id].ts', {
            defineEventHandler: handler => handler,
            requireAccountAdmin: async () => staff,
            accountId: Number,
            getRouterParam: () => String(target.id),
            readBody: async () => ({ role: nextRole }),
            manageAccount: async (_event, _id, action) => {
                if (!canManageAccount(staff, target)) throw createError({ statusCode: 403 })
                return action({ query: async (...args) => { writes.push(args); return [[]] } }, target, staff, 1)
            },
            createError, canManageAccount,
            assertOwnerSurvives: () => {},
        })
        await assert.rejects(handler({ method: 'PUT' }), error => error.statusCode === 403)
        assert.equal(writes.length, 0)
    }
})

test('My Tickets executes using authenticated user ID, not query email', async () => {
    const queries = []
    const handler = route('server/api/tickets/my-tickets.get.ts', {
        defineEventHandler: handler => handler,
        setResponseHeader: () => {},
        requireAccount: async () => ({ id: 42 }),
        db: { query: async (sql, params) => { queries.push({ sql, params }); return [[]] } },
        createError,
    })
    assert.deepEqual(await handler({}), [])
    assert.deepEqual(queries[0].params, [42])
    assert.match(queries[0].sql, /customer_user_id = \?/)
    assert.doesNotMatch(queries[0].sql, /customer_email =/)
})

test('sensitive account APIs derive identity from JWT and use transaction/version checks', () => {
    for (const path of ['password.put.ts', 'email.post.ts', 'email/confirm.post.ts']) {
        const api = read(`server/api/account/${path}`)
        assert.match(api, path === 'password.put.ts' ? /requireAccount\(event\)/ : /requireAccountAdmin\(event\)/)
        assert.match(api, /limitAccountAction/)
        assert.match(api, /FOR UPDATE/)
        assert.match(api, /session_version/)
        assert.doesNotMatch(api, /body\.user_id|body\.role/)
    }
    const confirm = read('server/api/account/email/confirm.post.ts')
    assert.match(confirm, /token_hash = \? AND expires_at > NOW\(\)/)
    assert.match(confirm, /DELETE FROM account_email_changes/)
    assert.match(confirm, /DELETE FROM verification_tokens WHERE email IN/)
    const auth = read('server/utils/accountAuth.ts')
    assert.match(auth, /user.session_version !== payload.session_version/)
    assert.match(auth, /algorithms: \['HS256'\]/)
    assert.match(read('server/middleware/account-session.ts'), /await requireAccount\(event\)/)
    assert.doesNotMatch(read('server/api/auth/login.post.ts'), /yi-peng-secret-2026-key/)
})

test('reset flows cannot reactivate suspended users and admin reset uses target guard', () => {
    assert.match(read('server/api/auth/setup-password.post.ts'), /!\['pending', 'active'\].includes\(user.status\)/)
    assert.match(read('server/api/auth/setup-password.post.ts'), /session_version = session_version \+ 1/)
    assert.match(read('server/api/users/forgot-password.post.ts'), /requireAccountAdmin/)
    assert.match(read('server/utils/accountReset.ts'), /manageAccount\(event, rows\[0\].id, issue\)/)
    assert.match(read('server/utils/accountManagement.ts'), /ORDER BY id FOR UPDATE/)
})

test('real JWT verification rejects stale, expired, legacy and suspended sessions', async () => {
    const secret = 'account-unit-test-only-secret'
    const oldSecret = process.env.JWT_SECRET
    process.env.JWT_SECRET = secret
    try {
        const source = stripTypeScriptTypes(read('server/utils/accountAuth.ts'))
            .replace(/^import .*\n/gm, '').replace(/export /g, '')
        const dbUser = { id: 42, email: 'account@example.invalid', role: 'traveler', status: 'active', session_version: 3 }
        const requireAccount = new Function('jwt', 'createError', 'getHeader', 'db', `${source}; return requireAccount`)(
            jwt, createError, event => event.token ? `Bearer ${event.token}` : undefined,
            { query: async () => [[dbUser]] })
        const token = version => jwt.sign({ id: 42, session_version: version }, secret, { expiresIn: '1h' })
        assert.equal((await requireAccount({ token: token(3), context: {} })).id, 42)
        for (const value of [token(2), jwt.sign({ id: 42 }, secret),
            jwt.sign({ id: 42, session_version: 3 }, secret, { expiresIn: -1 }), 'bad']) {
            await assert.rejects(requireAccount({ token: value, context: {} }), error => error.statusCode === 401)
        }
        dbUser.status = 'suspended'
        await assert.rejects(requireAccount({ token: token(3), context: {} }), error => error.statusCode === 401)
    } finally {
        if (oldSecret === undefined) delete process.env.JWT_SECRET
        else process.env.JWT_SECRET = oldSecret
    }
})

test('password API verifies current bcrypt password and atomically revokes sessions and recovery links', async () => {
    const hash = await bcrypt.hash('current-password-fixture', 4)
    for (const correct of [false, true]) {
        const state = { committed: false, rolledBack: false, queries: [] }
        const connection = {
            beginTransaction: async () => {}, commit: async () => { state.committed = true },
            rollback: async () => { state.rolledBack = true }, release: () => {},
            query: async (sql, args) => {
                state.queries.push({ sql, args })
                if (sql.startsWith('SELECT')) return [[{ password_hash: hash, email: 'account@example.invalid', status: 'active', session_version: 3 }]]
                return [{ affectedRows: 1 }]
            },
        }
        const handler = route('server/api/account/password.put.ts', {
            defineEventHandler: handler => handler, bcrypt, validateAccountPassword, createError,
            requireAccount: async () => ({ id: 42, session_version: 3 }), limitAccountAction: async () => {},
            readBody: async () => ({ currentPassword: correct ? 'current-password-fixture' : 'incorrect', newPassword: 'new-password-fixture' }),
            db: { getConnection: async () => connection },
        })
        if (!correct) {
            await assert.rejects(handler({}), { statusCode: 400, data: { code: 'INCORRECT_CURRENT_PASSWORD' } })
            assert.equal(state.rolledBack, true)
            assert.equal(state.queries.some(query => query.sql.startsWith('UPDATE')), false)
        } else {
            assert.deepEqual(await handler({}), { success: true, requiresLogin: true })
            assert.equal(state.committed, true)
            const update = state.queries.find(query => query.sql.startsWith('UPDATE'))
            assert.equal(await bcrypt.compare('new-password-fixture', update.args[0]), true)
            assert.match(update.sql, /session_version = session_version \+ 1/)
            assert.equal(state.queries.filter(query => query.sql.startsWith('DELETE')).length, 2)
        }
    }
})

test('only staff and owners pass the self-service email guard on both endpoints', async () => {
    const source = stripTypeScriptTypes(read('server/utils/accountAuth.ts'))
        .replace(/^import .*\n/gm, '').replace(/export /g, '')
    const requireAccountAdmin = new Function('createError', `${source}; return requireAccountAdmin`)(createError)
    for (const path of ['email.post.ts', 'email/confirm.post.ts']) {
        const reached = []
        const handler = route(`server/api/account/${path}`, {
            defineEventHandler: handler => handler, requireAccountAdmin,
            limitAccountAction: async event => { reached.push(event.context.account.role) },
            readBody: async () => { throw createError({ statusCode: 400, message: 'Reached validation' }) },
        })
        await assert.rejects(handler({ context: { account: traveler } }), { statusCode: 403 })
        for (const account of [staff, owner]) {
            await assert.rejects(handler({ context: { account } }), { statusCode: 400, message: 'Reached validation' })
        }
        assert.deepEqual(reached, ['staff', 'owner'])
    }
})

test('public account is password-only while admin retains account settings', () => {
    const page = read('app/pages/account/index.vue')
    assert.match(page, /<WebsitePageHero/)
    assert.match(page, /\{\{ account.email \}\}/)
    assert.match(page, /\/api\/account\/password/)
    assert.doesNotMatch(page, /<AccountSettings|account\.role|\/api\/account\/email/)
    assert.match(read('app/pages/admin/account.vue'), /<AccountSettings/)
    const layout = read('app/layouts/default.vue')
    assert.match(layout, /showAdminShortcut \? '\/admin\/account' : '\/account'/)
    assert.match(layout, /v-if="showAdminShortcut" class="role-tag"/)
    assert.match(layout, /v-if="showAdminShortcut" class="user-role"/)
    assert.match(read('app/pages/account/confirm-email.vue'), /v-else-if="canConfirm"/)
})

test('public account pages display English messages instead of raw API error text', () => {
    const account = read('app/pages/account/index.vue')
    const confirmation = read('app/pages/account/confirm-email.vue')
    assert.doesNotMatch(account + confirmation, /[\u0e00-\u0e7f]|error\.(?:message|data\?\.message)/u)
    assert.match(account, /Your current password is incorrect\./)
    assert.match(confirmation, /This confirmation link is invalid, has expired, or has already been used\./)
    assert.match(read('app/layouts/default.vue'), /<span>My Account<\/span>/)
})

test('email confirmation consumes a user-bound token once, revokes sessions, and rolls back expired tokens', async () => {
    const state = { tokenAvailable: true, commits: 0, rollbacks: 0, updates: 0 }
    const handler = route('server/api/account/email/confirm.post.ts', {
        defineEventHandler: handler => handler, createError,
        requireAccountAdmin: async () => ({ id: 42, role: 'staff', session_version: 3 }), limitAccountAction: async () => {},
        writeAdminAudit: async (_, actor, entry) => {
            assert.equal(actor.id, 42)
            assert.deepEqual(entry, { action: 'account_email_updated', targetId: 42 })
        },
        readBody: async () => ({ token: 'a'.repeat(64) }), accountHash: () => 'hashed-token',
        db: { getConnection: async () => ({
            beginTransaction: async () => {}, commit: async () => { state.commits++ },
            rollback: async () => { state.rollbacks++ }, release: () => {},
            query: async (sql, args) => {
                if (sql.startsWith('SELECT email')) return [[{ email: 'old@example.invalid', status: 'active', session_version: 3 }]]
                if (sql.startsWith('SELECT new_email')) {
                    assert.deepEqual(args, [42, 'hashed-token'])
                    return [state.tokenAvailable ? [{ new_email: 'new@example.invalid', session_version: 3 }] : []]
                }
                if (sql.startsWith('UPDATE users')) { state.updates++; assert.deepEqual(args, ['new@example.invalid', 42]) }
                if (sql.startsWith('DELETE FROM account_email_changes')) state.tokenAvailable = false
                return [{ affectedRows: 1 }]
            },
        }) },
    })
    assert.deepEqual(await handler({}), { success: true, requiresLogin: true })
    await assert.rejects(handler({}), error => error.statusCode === 400)
    assert.equal(state.commits, 1)
    assert.equal(state.updates, 1)
    assert.equal(state.rollbacks, 1)
})