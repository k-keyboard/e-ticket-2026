import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eventEditionReadError } from '../server/utils/eventEditionDiagnostics.ts'
import { describeEventEditionError } from '../shared/eventEditionError.ts'

test('missing tickets columns produce a specific safe migration diagnostic', () => {
    const error = eventEditionReadError({ code: 'ER_BAD_FIELD_ERROR', message: "Unknown column 'event_edition_id' in 'field list'", sql: 'SECRET SQL' }, 'tickets')
    assert.equal(error.statusCode, 503)
    assert.equal(error.data.reason, 'EVENT_COLUMN_MISSING')
    assert.equal(error.data.column, 'event_edition_id')
    assert.match(error.message, /tickets.*event_edition_id/)
    assert.doesNotMatch(JSON.stringify(error), /SECRET SQL/)
    assert.match(describeEventEditionError({ statusCode: error.statusCode, data: { message: error.message, data: error.data } }), /event_edition_id/)
})

test('database diagnostic never exposes raw SQL, schema names or credentials', () => {
    for (const code of ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR', 'ER_ACCESS_DENIED_ERROR', undefined]) {
        const error = eventEditionReadError({ code, message: "Unknown column 'private_database.secret'", sql: 'SELECT credentials', password: 'secret' }, 'editions')
        assert.doesNotMatch(JSON.stringify(error), /private_database|credentials|password/)
    }
})

test('UI distinguishes authentication, authorization, deployment and unknown failures', () => {
    assert.equal(describeEventEditionError(null), '')
    assert.match(describeEventEditionError({ statusCode: 401 }), /เข้าสู่ระบบใหม่/)
    assert.match(describeEventEditionError({ statusCode: 403 }), /owner.*staff/)
    assert.match(describeEventEditionError({ statusCode: 404 }), /deploy/)
    assert.match(describeEventEditionError({ statusCode: 503 }), /authentication/)
    assert.match(describeEventEditionError({ statusCode: 500, data: { message: 'raw SQL secret' } }), /HTTP 500/)
    assert.doesNotMatch(describeEventEditionError({ statusCode: 500, data: { message: 'raw SQL secret' } }), /raw SQL secret/)
})