import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createFetch } from 'ofetch'
import { createSessionFetch } from '../app/utils/sessionFetch.ts'
import { describeProtectedApiError, sessionExpiredMessage } from '../shared/protectedApiError.ts'
import { isMissingSchema, missingSchemaError } from '../server/utils/schemaDiagnostic.ts'

const headers = { Authorization: 'Bearer current' }
const fixture = status => {
    let token = 'current'
    let ended = 0
    const fetch = createFetch({ fetch: async () => Response.json({ message: 'API response' }, { status }) })
    const wrapped = createSessionFetch(fetch, () => token, () => { ended++; token = null })
    return { wrapped, ended: () => ended, setToken: value => { token = value } }
}

test('401 for the current session is propagated and ends the session only once', async () => {
    const { wrapped, ended } = fixture(401)
    const results = await Promise.allSettled([
        wrapped('/api/admin/gallery', { headers }),
        wrapped('/api/account', { headers: new Headers(headers) }),
    ])
    assert.deepEqual(results.map(result => result.reason.statusCode), [401, 401])
    assert.equal(ended(), 1)
})

test('login 401, requests without the current bearer, 403 and server errors do not end a session', async () => {
    for (const [status, url, options] of [
        [401, '/api/auth/login', { method: 'POST', headers }],
        [401, '/api/tickets/details', {}],
        [401, 'https://example.invalid/api/account', { headers }],
        [403, '/api/account', { headers }],
        [503, '/api/account', { headers, retry: 0 }],
    ]) {
        const { wrapped, ended } = fixture(status)
        await assert.rejects(wrapped(url, options), { statusCode: status })
        assert.equal(ended(), 0)
    }
})

test('an in-flight response from a previous login does not clear the new session', async () => {
    const { wrapped, ended, setToken } = fixture(401)
    const request = wrapped('/api/account', { headers })
    setToken('new-session')
    await assert.rejects(request, { statusCode: 401 })
    assert.equal(ended(), 0)
})

test('only an explicit schema diagnostic shows migration guidance; auth errors take precedence', () => {
    const fallback = 'โหลดข้อมูลไม่สำเร็จ'
    for (const code of ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR']) assert.equal(isMissingSchema({ code }), true)
    for (const code of ['ECONNREFUSED', 'ER_ACCESS_DENIED_ERROR']) assert.equal(isMissingSchema({ code }), false)
    assert.equal(describeProtectedApiError({ statusCode: 503 }, fallback), fallback)
    for (const reason of ['GALLERY_SCHEMA_MISSING', 'VENUE_SCHEMA_MISSING', 'WEBSITE_SCHEMA_MISSING']) {
        const diagnostic = missingSchemaError(reason)
        const data = { data: diagnostic.data }
        assert.match(describeProtectedApiError({ statusCode: diagnostic.statusCode, data }, fallback), /migration/)
        assert.equal(describeProtectedApiError({ statusCode: 401, data }, fallback), sessionExpiredMessage)
        assert.match(describeProtectedApiError({ statusCode: 403, data }, fallback), /ไม่มีสิทธิ์/)
    }
})