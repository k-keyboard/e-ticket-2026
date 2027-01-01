import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { createApp, createRouter, defineEventHandler, getQuery, getRouterParam, readMultipartFormData, setResponseHeader, toNodeListener } from 'h3'
import { auditActions, parseEditorOpenSeconds } from '../shared/adminAudit.ts'
import { withAdminAuditTransaction } from '../server/utils/adminAudit.ts'

const load = (path, deps, entry) => {
    const source = stripTypeScriptTypes(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
        .replace(/^import .*$/gm, '').replace('export default ', 'return ').replace(/^export const /gm, 'const ')
    return new Function(...Object.keys(deps), entry ? `${source}\nreturn ${entry}` : source)(...Object.values(deps))
}
const createError = options => Object.assign(new Error(options.message), options)
const route = (path, deps) => load(`server/api/${path}.ts`, { defineEventHandler: handler => handler, createError, ...deps })
const staff = { id: 4, role: 'staff', email: 'staff@example.test' }

test('each supported admin mutation declares a filterable audit action at its write site', () => {
    const coverage = {
        'api/auth/login.post': ['login'], 'api/auth/logout.post': ['logout'],
        'api/tickets/[id].patch': ['ticket_updated'], 'api/admin/tickets/[id]/inclusions.put': ['ticket_inclusions_updated'],
        'api/tickets/[id].delete': ['ticket_hidden'], 'api/tickets/sync.post': ['ticket_synced'], 'api/tickets/scan.post': ['ticket_checked_in'],
        'utils/saveAdminArticle': ['article_created', 'article_updated'], 'api/articles/[id].delete': ['article_deleted'],
        'api/admin/event-editions/index.post': ['edition_created'], 'api/admin/event-editions/[id].put': ['edition_updated'],
        'api/admin/event-editions/[id]/status.patch': ['edition_status_updated'], 'api/admin/event-editions/selection.put': ['edition_selected'],
        'api/admin/event-editions/bind-ticket.put': ['edition_ticket_bound'], 'api/admin/venues/[id].put': ['venue_updated'],
        'api/events/index.post': ['event_created'], 'api/events/[id].put': ['event_updated'], 'api/events/[id].delete': ['event_deleted'],
        'api/admin/faqs/index.post': ['faq_created'], 'api/admin/faqs/[id].put': ['faq_updated'], 'api/admin/faqs/[id].delete': ['faq_deleted'],
        'api/admin/faqs/[id]/status.patch': ['faq_updated'], 'api/admin/articles/[id]/status.patch': ['article_updated'],
        'api/admin/announcements/index.post': ['announcement_created'], 'api/admin/announcements/[id].put': ['announcement_updated'],
        'api/admin/announcements/[id]/status.patch': ['announcement_updated'], 'api/admin/announcements/[id].delete': ['announcement_deleted'],
        'api/admin/announcements/upload.post': ['announcement_image_uploaded'],
        'api/admin/venues/[id]/status.patch': ['venue_updated'],
        'api/gallery/upload.post': ['gallery_uploaded'], 'api/gallery/[id].put': ['gallery_updated'], 'api/gallery/[id].delete': ['gallery_deleted'],
        'api/admin/gallery/year.put': ['gallery_updated'], 'api/admin/gallery/bulk-delete.post': ['gallery_deleted'],
        'api/admin/gallery/years/index.post': ['gallery_year_created'], 'api/admin/gallery/years/[year].delete': ['gallery_year_deleted'],
        'api/users/index': ['user_created'], 'api/users/[id]': ['user_deleted', 'user_role_updated'], 'api/users/[id]/status.patch': ['user_status_updated'],
        'utils/accountReset': ['user_reset_requested'], 'api/account/password.put': ['account_password_updated'],
        'api/account/email.post': ['account_email_requested'], 'api/account/email/confirm.post': ['account_email_updated'],
        'api/admin/website-pages/[slug].put': ['website_draft_saved', 'website_published'], 'api/orders/resend.post': ['order_email_resent'],
        'api/admin/orders/export.get': ['orders_exported'],
        'api/admin/audit-logs/export.get': ['audit_logs_exported'],
        'api/admin/users/export.get': ['users_exported'],
    }
    for (const [path, actions] of Object.entries(coverage)) {
        const source = readFileSync(new URL(`../server/${path}.ts`, import.meta.url), 'utf8')
        assert.match(source, /await writeAdminAudit\(/, path)
        for (const action of actions) assert.ok(source.includes(`'${action}'`), `${path}: ${action}`)
    }
    assert.deepEqual([...new Set(Object.values(coverage).flat())].sort(), [...auditActions].sort())
    assert.ok(auditActions.every(action => action.length <= 32))
})

test('logout records the authenticated admin, not data supplied by the browser', async () => {
    const db = {}
    let writes = 0
    const handler = route('auth/logout.post', {
        db, requireAccountAdmin: async event => {
            if (!event.authenticated) throw createError({ statusCode: 403 })
            return staff
        },
        writeAdminAudit: async (writer, actor, entry) => {
            assert.equal(writer, db)
            assert.equal(actor, staff)
            assert.deepEqual(entry, { action: 'logout' })
            writes++
        },
    })
    await assert.rejects(handler({ actor: staff }), { statusCode: 403 })
    assert.equal(writes, 0)
    assert.deepEqual(await handler({ authenticated: true, actor: { role: 'owner' } }), { success: true })
    assert.equal(writes, 1)
})

test('article deletion includes image rows and audit in the same transaction', async () => {
    for (const outcome of ['success', 'missing', 'audit-failed']) {
        const steps = []
        const connection = {
            beginTransaction: async () => steps.push('begin'), commit: async () => steps.push('commit'),
            rollback: async () => steps.push('rollback'), release: () => steps.push('release'),
            query: async (sql, params) => {
                assert.deepEqual(params, [7])
                steps.push(sql)
                if (sql.startsWith('SELECT')) return [outcome === 'missing' ? [] : [{ title: 'Article' }]]
                return []
            },
        }
        const handler = route('articles/[id].delete', {
            requireAccountAdmin: async () => staff, getRouterParam: () => '7',
            db: { getConnection: async () => connection }, withAdminAuditTransaction,
            writeAdminAudit: async (writer, actor, entry) => {
                assert.equal(writer, connection)
                assert.equal(actor, staff)
                assert.deepEqual(entry, { action: 'article_deleted', targetId: 7, details: { title: 'Article', fields: [] } })
                steps.push('audit')
                if (outcome === 'audit-failed') throw new Error('Audit write failed')
            },
        })
        const result = handler({})
        if (outcome === 'missing') await assert.rejects(result, { statusCode: 404 })
        else if (outcome === 'audit-failed') await assert.rejects(result, /Audit write failed/)
        else assert.deepEqual(await result, { success: true })
        assert.deepEqual(steps, ['begin', 'SELECT title FROM articles WHERE id = ? FOR UPDATE',
            ...(outcome === 'missing' ? [] : ['DELETE FROM article_images WHERE article_id = ?', 'DELETE FROM articles WHERE id = ?', 'audit']),
            outcome === 'success' ? 'commit' : 'rollback', 'release'])
    }
})

test('admin login is recorded only after successful authentication and never logs traveler sign-ins', async () => {
    const writes = []
    for (const [role, valid] of [['owner', true], ['staff', true], ['staff', false], ['traveler', true]]) {
        const user = { ...staff, role, status: 'active', session_version: 1, password_hash: 'not-a-real-hash' }
        const handler = route('auth/login.post', {
            setResponseHeaders() {}, isPreflightRequest: () => false, normalizeAccountEmail: email => email,
            readBody: async () => ({ email: user.email, password: 'test-only' }), limitAccountAction: async () => {},
            db: { query: async () => [[user]] }, bcrypt: { compare: async () => valid },
            accountJwtSecret: () => 'test-only', jwt: { sign: () => 'test-token' },
            writeAdminAudit: async (_, actor, entry) => writes.push([actor.role, entry]),
        })
        if (valid) assert.equal((await handler({})).success, true)
        else await assert.rejects(handler({}), { statusCode: 401 })
    }
    assert.deepEqual(writes, [['owner', { action: 'login' }], ['staff', { action: 'login' }]])
})

test('audit history checks owner access before queries and paginates filtered Bangkok dates', async () => {
    let role = 'staff'
    const calls = []
    const handler = route('admin/audit-logs.get', {
        requireAccountAdmin: async () => ({ ...staff, role }), auditActions, setResponseHeader() {},
        getQuery: event => event,
        db: { query: async (...args) => { calls.push(args); return [Array.from({ length: 51 }, (_, i) => ({ id: String(100 - i) }))] } },
    })
    for (const denied of ['staff', 'traveler']) {
        role = denied
        await assert.rejects(handler({}), { statusCode: 403 })
    }
    role = 'owner'
    await assert.rejects(handler({ from: '2026-02-30' }), { statusCode: 400 })
    assert.equal(calls.length, 0)
    const result = await handler({ from: '2026-12-10', to: '2026-12-10', actor: staff.email, action: 'ticket_inclusions_updated', before: '101' })
    assert.deepEqual(calls[0][1], ['2026-12-09 17:00:00', '2026-12-10 17:00:00', 'ticket_inclusions_updated', staff.email, '101'])
    assert.equal(result.items.length, 50)
    assert.equal(result.next, '51')
})

test('audit history returns details as objects for both JSON text and decoded database values', async () => {
    const before = { stock: 50, status: 'active' }
    const after = { stock: 50, status: 'suspended' }
    const ticketDetails = { before, after }
    const articleDetails = { title: 'อัปเดตบทความ', fields: ['title'] }
    const fixtures = [
        { id: '6', action: 'ticket_updated', target_id: '2', details: JSON.stringify(ticketDetails), editor_open_seconds: null },
        { id: '5', action: 'ticket_updated', target_id: '2', details: { before: after, after: before }, editor_open_seconds: null },
        { id: '4', action: 'article_updated', target_id: '3', details: JSON.stringify(articleDetails), editor_open_seconds: 42 },
        { id: '3', action: 'login', details: null },
        { id: '2', action: 'ticket_updated', details: '{invalid' },
        { id: '1', action: 'ticket_updated', details: '[]' },
    ]
    const handler = route('admin/audit-logs.get', {
        requireAccountAdmin: async () => ({ ...staff, role: 'owner' }), auditActions, setResponseHeader() {},
        getQuery: () => ({}), db: { query: async () => [fixtures] },
    })

    const { items, next } = await handler({})
    assert.deepEqual(items, [
        { ...fixtures[0], details: ticketDetails },
        fixtures[1],
        { ...fixtures[2], details: articleDetails },
        fixtures[3],
        { ...fixtures[4], details: null },
        { ...fixtures[5], details: null },
    ])
    assert.equal(next, null)
})

test('numbered audit pages count filtered records and sort by timestamp with an ID tie-breaker', async () => {
    const calls = []
    let total = 23
    const handler = route('admin/audit-logs.get', {
        requireAccountAdmin: async () => ({ ...staff, role: 'owner' }), auditActions, setResponseHeader() {},
        getQuery: event => event,
        db: { query: async (sql, params) => {
            calls.push({ sql, params })
            return [sql.startsWith('SELECT COUNT') ? [{ total: String(total) }] : [{ id: '9', details: '{"title":"Page result"}' }]]
        } },
    })
    for (const query of [{ page: '0' }, { page: '9007199254740992' }, { pageSize: '500' }, { page: ['1', '2'] }, { page: '1', before: '50' }]) {
        await assert.rejects(handler(query), { statusCode: 400 })
    }
    assert.equal(calls.length, 0)
    const result = await handler({ page: '2', pageSize: '10', actor: staff.email, from: '2026-12-10', to: '2026-12-10' })
    const filter = 'WHERE occurred_at >= ? AND occurred_at < ? AND actor_email = ?'
    const params = ['2026-12-09 17:00:00', '2026-12-10 17:00:00', staff.email]
    assert.ok(calls[0].sql.includes(`COUNT(*) AS total FROM admin_audit_logs ${filter}`))
    assert.deepEqual(calls[0].params, params)
    assert.ok(calls[1].sql.includes(filter))
    assert.match(calls[1].sql, /ORDER BY admin_audit_logs\.occurred_at DESC, admin_audit_logs\.id DESC LIMIT \? OFFSET \?/)
    assert.deepEqual(calls[1].params, [...params, 10, 10])
    assert.deepEqual(result, { items: [{ id: '9', details: { title: 'Page result' } }], total: 23, page: 2, pageSize: 10 })

    const clamped = await handler({ page: '9999', pageSize: '20' })
    assert.equal(clamped.page, 2)
    assert.deepEqual(calls.at(-1).params, [20, 20])
    total = 0
    calls.length = 0
    assert.deepEqual(await handler({ page: '3' }), { items: [], total: 0, page: 1, pageSize: 10 })
    assert.equal(calls.length, 1)
})

test('audit table loads numbered pages, resets on search or size change, and retries a failed page', async () => {
    const source = readFileSync(new URL('../app/pages/admin/audit-logs.vue', import.meta.url), 'utf8')
    const setup = stripTypeScriptTypes(source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]).replace(/^import .*$/gm, '')
    const requests = []
    let fail = false
    const ref = value => ({ value })
    const ui = new Function('definePageMeta', 'useHead', 'useAuthStore', 'useSessionFetch', 'reactive', 'ref', 'computed', 'onMounted', 'auditMutationLabels',
        `${setup}\nreturn { load, changePage, search, filters, page, pageSize, rows, total, retryPage, error }`)(
        () => {}, () => {}, () => ({ token: 'test-only' }), () => async (_path, { query }) => {
            requests.push(query)
            if (fail) throw new Error('test failure')
            return { items: [{ id: String(query.page) }], total: 60, page: query.page, pageSize: query.pageSize }
        }, value => value, ref, fn => ({ get value() { return fn() } }), () => {}, {},
    )
    await ui.load()
    assert.deepEqual([ui.page.value, ui.pageSize.value, ui.total.value], [1, 10, 60])
    await ui.changePage({ current: 2, pageSize: 10 })
    assert.deepEqual(ui.rows.value, [{ id: '2' }])
    fail = true
    await ui.changePage({ current: 3, pageSize: 10 })
    assert.ok(ui.error.value)
    assert.equal(ui.page.value, 2)
    fail = false
    await ui.load(ui.retryPage.value.page, ui.retryPage.value.pageSize)
    assert.equal(ui.page.value, 3)
    await ui.changePage({ current: 3, pageSize: 20 })
    assert.deepEqual([ui.page.value, ui.pageSize.value], [1, 20])
    await ui.load(2)
    ui.filters.actor = ' owner@example.test '
    await ui.search()
    assert.equal(ui.page.value, 1)
    assert.equal(requests.at(-1).actor, 'owner@example.test')
    assert.equal(requests.at(-1).pageSize, 20)
    assert.match(source, /showSizeChanger: true/)
    assert.doesNotMatch(source, /โหลดเพิ่ม/)
})

test('ticket changes log previous and new stock in the same transaction', async () => {
    for (const fail of [false, true]) {
        const steps = []
        const connection = {
            beginTransaction: async () => steps.push('begin'), commit: async () => steps.push('commit'),
            rollback: async () => steps.push('rollback'), release: () => steps.push('release'),
            query: async sql => sql.startsWith('SELECT') ? [[{ stock_quantity: 50, is_active: 'suspended' }]] : [steps.push('update')],
        }
        const handler = route('tickets/[id].patch', {
            requireAccountAdmin: async () => staff, getRouterParam: () => '2',
            readBody: async () => ({ stock_quantity: 35, is_active: 'suspended' }), db: { getConnection: async () => connection },
            writeAdminAudit: async (writer, actor, entry) => {
                assert.equal(writer, connection)
                assert.equal(actor, staff)
                assert.deepEqual(entry, { action: 'ticket_updated', targetId: 2,
                    details: { before: { stock: 50, status: 'suspended' }, after: { stock: 35, status: 'suspended' } } })
                steps.push('audit')
                if (fail) throw new Error('audit unavailable')
            },
        })
        if (fail) await assert.rejects(handler({}), /audit unavailable/)
        else await handler({})
        assert.deepEqual(steps, ['begin', 'update', 'audit', fail ? 'rollback' : 'commit', 'release'])
    }
})

test('article mutation rejects unauthorized users before invoking upload or database work', async () => {
    for (const path of ['articles/index.post', 'articles/[id].put']) {
        const handler = route(path, {
            requireAccountAdmin: async () => { throw createError({ statusCode: 403 }) },
            saveAdminArticle: () => assert.fail('must not process unauthenticated input'),
        })
        await assert.rejects(handler({}), { statusCode: 403 })
    }
})

test('article edit sends browser timing as multipart and Owner history returns the persisted duration', async () => {
    for (const value of [undefined, -1, '-1', '86401', 'Infinity', '1.5']) assert.equal(parseEditorOpenSeconds(value), null)
    assert.equal(parseEditorOpenSeconds('0'), 0)
    const steps = []
    let savedRow
    const connection = {
        beginTransaction: async () => {}, commit: async () => steps.push('commit'), rollback: async () => steps.push('rollback'), release() {},
        query: async (sql, params) => {
            if (sql.startsWith('SELECT')) return [[{ title: 'Title', slug: 'title', content: 'Old body', status: 'draft' }]]
            if (sql.startsWith('UPDATE')) { steps.push('update'); return [] }
            assert.match(sql, /INSERT INTO admin_audit_logs/)
            const [actor_id, actor_email, actor_role, action, target_id, details, editor_open_seconds] = params
            assert.equal(actor_id, staff.id)
            savedRow = { id: '1', actor_email, actor_role, action, target_id: String(target_id), details, editor_open_seconds }
            steps.push('audit')
        },
    }
    const writeAdminAudit = load('server/utils/adminAudit.ts', {}, 'writeAdminAudit')
    const saveAdminArticle = load('server/utils/saveAdminArticle.ts', {
        createError, parseEditorOpenSeconds, db: { getConnection: async () => connection },
        readMultipartFormData, writeAdminAudit,
    }, 'saveAdminArticle')
    const router = createRouter()
    router.put('/api/articles/:id', route('articles/[id].put', {
        defineEventHandler, getRouterParam, requireAccountAdmin: async () => staff, saveAdminArticle,
    }))
    router.get('/api/admin/audit-logs', route('admin/audit-logs.get', {
        defineEventHandler, getQuery, setResponseHeader, auditActions, requireAccountAdmin: async () => ({ ...staff, role: 'owner' }),
        db: { query: async () => [[savedRow]] },
    }))
    const server = createServer(toNodeListener(createApp({ debug: false }).use(router)))
    await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
    try {
        const base = `http://127.0.0.1:${server.address().port}`
        const source = readFileSync(new URL('../app/pages/admin/articles/edit/[id].vue', import.meta.url), 'utf8')
            .match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import\s+(?:\{[\s\S]*?\}|\w+)\s+from\s+['"][^'"]+['"]\s*$/gm, '')
        let mount
        let now = 1000
        const errors = []
        const unref = value => ({ value })
        const editor = new Function('definePageMeta', 'useRoute', 'useAuthStore', 'reactive', 'ref', 'onMounted',
            'performance', '$fetch', 'message', 'navigateTo', `const useSessionFetch = () => $fetch\n${source}\nreturn { formState, handleUpdate }`)(
            () => {}, () => ({ params: { id: 5 } }), () => ({ token: 'test-only' }), value => value, unref,
            callback => { mount = callback }, { now: () => now }, async (path, options) => {
                if (path === '/api/admin/articles/5') {
                    assert.equal(options.headers.Authorization, 'Bearer test-only')
                    return { success: true, data: { title: 'Title', content: 'Old body', status: 'draft', meta_title: '', meta_description: '' } }
                }
                const response = await fetch(`${base}${path}`, options)
                if (!response.ok) throw new Error(await response.text())
                return response.json()
            }, { success() {}, error: message => errors.push(message) }, () => {},
        )
        mount()
        await Promise.resolve()
        now += 420000
        editor.formState.content = 'New body'
        await editor.handleUpdate()
        assert.deepEqual(errors, [])
        assert.deepEqual(steps, ['update', 'audit', 'commit'])
        const response = await fetch(`${base}/api/admin/audit-logs`)
        assert.equal(response.status, 200)
        assert.deepEqual((await response.json()).items, [{ id: '1', actor_email: staff.email, actor_role: staff.role,
            action: 'article_updated', target_id: '5', details: { title: 'Title', fields: ['content'] }, editor_open_seconds: 420 }])
    } finally {
        await new Promise(resolve => server.close(resolve))
    }
})