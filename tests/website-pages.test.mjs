import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { websiteDrafts, websitePageSlugs, validateWebsiteContent, isWebsitePageSlug, cloneWebsiteDefault, websitePhoneHref } from '../shared/websiteContent.ts'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const content = () => ({ title: 'Test policy', subtitle: '', effectiveDate: '2026-11-29', contactEmail: 'support@takra.test', contactPhone: '', sections: [{ id: 'refund-policy', title: 'Refunds', body: 'Reviewed policy content.' }] })
const loadHandler = (path, mocks) => {
    const source = stripTypeScriptTypes(read(path)).replace(/^import .*$/gm, '').replace('export default ', 'return ')
    return new Function(...Object.keys(mocks), source)(...Object.values(mocks))
}
const fail = ({ statusCode, message }) => Object.assign(new Error(message), { statusCode })
const baseMocks = {
    defineEventHandler: handler => handler,
    getRouterParam: event => event.slug,
    setResponseHeader: () => {},
    createError: fail,
    websiteSlug: value => { if (!isWebsitePageSlug(value)) throw fail({ statusCode: 404, message: 'Missing' }); return value },
    parseWebsiteJson: value => typeof value === 'string' ? JSON.parse(value) : value,
}

test('revised MD defaults are complete valid drafts without old placeholders', () => {
    for (const slug of websitePageSlugs) {
        assert.equal(validateWebsiteContent(websiteDrafts[slug]).title, websiteDrafts[slug].title)
        assert.equal(validateWebsiteContent(websiteDrafts[slug], true, slug).title, websiteDrafts[slug].title)
        assert.doesNotMatch(JSON.stringify(websiteDrafts[slug]), /\[CONFIRM|yourdomain|XXXX/)
    }
    assert.equal(isWebsitePageSlug('../users'), false)
    assert.equal(isWebsitePageSlug('support'), true)
})

test('validation rejects invalid dates, duplicate anchors, malformed sections and contact placeholders', () => {
    assert.throws(() => validateWebsiteContent({ ...content(), effectiveDate: '2026-02-30' }))
    assert.throws(() => validateWebsiteContent({ ...content(), sections: [content().sections[0], content().sections[0]] }))
    assert.throws(() => validateWebsiteContent({ ...content(), sections: [null] }))
    assert.throws(() => validateWebsiteContent({ ...content(), contactEmail: 'support@yourdomain.com' }, true, 'support'))
    assert.throws(() => validateWebsiteContent({ ...content(), contactEmail: '' }, true, 'support'))
    assert.throws(() => validateWebsiteContent({ ...content(), sections: [{ id: 'terms', title: 'Terms', body: 'Text' }] }, true, 'terms-of-service'))
    assert.equal(validateWebsiteContent(content(), true, 'terms-of-service').title, 'Test policy')
})

test('public API never returns draft content or version history', async () => {
    const event = { slug: 'support' }
    const handler = loadHandler('server/api/website-pages/[slug].get.ts', {
        ...baseMocks, db: { query: async () => [[{ published_content: null, draft_content: content() }]] },
    })
    await assert.rejects(handler(event), { statusCode: 404 })
    const published = loadHandler('server/api/website-pages/[slug].get.ts', {
        ...baseMocks, db: { query: async () => [[{ published_content: JSON.stringify(content()), published_version: 2, published_at: '2026-11-29' }]] },
    })
    const result = await published(event)
    assert.equal(result.version, 2)
    assert.equal(result.content.title, 'Test policy')
    assert.equal('draft_content' in result, false)
})

const mutation = ({ role = 'owner', revision = 0, supportPublished = true, insertFails = false } = {}) => {
    const calls = []
    const connection = {
        beginTransaction: async () => calls.push('begin'),
        commit: async () => calls.push('commit'),
        rollback: async () => calls.push('rollback'),
        release: () => calls.push('release'),
        query: async (sql, params) => {
            calls.push({ sql, params })
            if (sql.startsWith('SELECT published_content')) return [[{ published_content: supportPublished ? '{}' : null }]]
            if (sql.startsWith('SELECT revision')) return [[{ revision, published_version: 2 }]]
            if (insertFails && sql.startsWith('INSERT')) throw new Error('Storage failure')
            return [{ affectedRows: 1 }]
        },
    }
    const handler = loadHandler('server/api/admin/website-pages/[slug].put.ts', {
        ...baseMocks,
        requireAccountAdmin: async () => {
            if (role === 'traveler') throw fail({ statusCode: 403, message: 'Forbidden' })
            return { id: 1, role }
        },
        readBody: async event => event.body,
        websiteInput: (body, publishing, slug) => validateWebsiteContent(body.content, publishing, slug),
        isDeepStrictEqual,
        writeAdminAudit: async (writer, actor, entry) => {
            assert.equal(writer, connection)
            assert.equal(actor.id, 1)
            calls.push(entry.action)
        },
        db: { getConnection: async () => connection },
    })
    return { handler, calls }
}
const event = (action = 'publish') => ({ slug: 'terms-of-service', body: { action, revision: 0, content: content() } })

test('staff may save drafts but cannot publish; travelers are forbidden', async () => {
    const staff = mutation({ role: 'staff' })
    await assert.rejects(staff.handler(event()), { statusCode: 403 })
    assert.equal(staff.calls.length, 0)
    await staff.handler(event('draft'))
    assert.ok(staff.calls.includes('commit'))
    assert.ok(!staff.calls.some(call => call.sql?.includes('published_content =')))
    await assert.rejects(mutation({ role: 'traveler' }).handler(event('draft')), { statusCode: 403 })
})

test('owner publishing stores immutable version and current publication in one transaction', async () => {
    const { handler, calls } = mutation()
    const request = event()
    const body = '[Support](/support) · [Refunds](#refund-policy)'
    request.body.content.sections[0].body = body
    await handler(request)
    const insert = calls.find(call => call.sql?.startsWith('INSERT'))
    assert.equal(insert.params[1], 3)
    assert.equal(insert.params[3], '1')
    assert.equal(JSON.parse(insert.params[2]).sections[0].body, body)
    assert.ok(calls.some(call => call.sql?.includes('FOR UPDATE')))
    assert.ok(calls.some(call => call.sql?.includes('published_content =')))
    assert.deepEqual(calls.filter(call => typeof call === 'string'), ['begin', 'website_published', 'commit', 'release'])
})

test('draft and publish reject disallowed Markdown destinations before opening a transaction', async () => {
    for (const action of ['draft', 'publish']) {
        for (const target of ['javascript:alert(1)', '//outside.test', 'data:text/plain,hello', '/\\outside.test']) {
            const { handler, calls } = mutation()
            const request = event(action)
            request.body.content.sections[0].body = `[Link](${target})`
            await assert.rejects(handler(request), /https:\/\//)
            assert.deepEqual(calls, [])
        }
    }
})

test('stale writes, missing support and failed history insertion roll back', async () => {
    for (const options of [{ revision: 1 }, { supportPublished: false }, { insertFails: true }]) {
        const { handler, calls } = mutation(options)
        await assert.rejects(handler(event()))
        assert.ok(calls.includes('rollback'))
        assert.ok(calls.includes('release'))
        assert.ok(!calls.includes('commit'))
    }
})

test('public document escapes text and navigation keeps all required routes', () => {
    const template = read('app/components/WebsiteDocument.vue')
    assert.ok(!template.includes('v-html'))
    assert.ok(template.includes('<WebsiteMarkdown :body="section.body"'))
    const footer = read('app/layouts/default.vue')
    for (const route of ['/support', '/privacy-policy', '/terms-of-service', '/terms-of-service#refund-policy']) {
        assert.ok(footer.includes(`to="${route}"`))
    }
})

test('every source Markdown section and all nested terms are preserved verbatim', () => {
    const source = read('docs/content/website-content.en.md')
    const chunks = source.split(/^## Page \d+:.*$/m).slice(1)
    assert.equal(chunks.length, 3)
    websitePageSlugs.forEach((slug, index) => {
        const headings = [...chunks[index].matchAll(/^#{3,4} (\d+\. .+)$/gm)]
        const defaults = websiteDrafts[slug]
        assert.equal(defaults.sections.length, headings.length)
        headings.forEach((heading, sectionIndex) => {
            const end = headings[sectionIndex + 1]?.index ?? chunks[index].length
            const body = chunks[index].slice(heading.index + heading[0].length, end).trim().replace(/\n---\s*$/, '').trim()
            assert.equal(defaults.sections[sectionIndex].title, heading[1])
            assert.equal(defaults.sections[sectionIndex].body, body)
        })
        assert.ok(chunks[index].includes(`**Title:** ${defaults.title}`))
    })
    const terms = websiteDrafts['terms-of-service'].sections.find(section => section.id === 'refund-policy').body
    for (const number of ['2.1', '2.2', '2.3', '2.4', '2.5']) assert.ok(terms.includes(number))
    assert.ok(terms.includes('300 THB per ticket'))
    assert.equal(websiteDrafts['privacy-policy'].effectiveDate, '2026-11-29')
    assert.equal(websiteDrafts['terms-of-service'].effectiveDate, '')
    assert.equal(websiteDrafts.support.contactEmail, 'contact@yipengchiangmaifest.com')
    assert.equal(websitePhoneHref(websiteDrafts.support.contactPhone), 'tel:+66803940408')
})

test('loading defaults creates an independent form copy and never saves automatically', () => {
    const copy = cloneWebsiteDefault('support')
    copy.sections[0].body = 'Changed locally'
    assert.notEqual(copy.sections[0].body, websiteDrafts.support.sections[0].body)
    const editor = read('app/pages/admin/website-pages.vue')
    const loader = editor.slice(editor.indexOf('const loadDefaults'), editor.indexOf('const confirmPublication'))
    assert.ok(loader.includes('Modal.confirm'))
    assert.ok(loader.includes('cloneWebsiteDefault'))
    assert.ok(loader.includes('slug.value !== selectedSlug'))
    assert.doesNotMatch(loader, /\$fetch|save\(/)
})