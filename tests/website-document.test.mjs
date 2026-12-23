import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { parse, compileScript, compileStyle } from '@vue/compiler-sfc'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { compileString } from 'sass-embedded'
import { websiteDefaults } from '../shared/websiteDefaults.ts'
const editorAdapterSource = stripTypeScriptTypes(readFileSync(new URL('../app/utils/websiteDragonContent.ts', import.meta.url), 'utf8'))
    .replace("from '#shared/websiteMarkdown'", `from '${new URL('../shared/websiteMarkdown.ts', import.meta.url).href}'`)
const { websiteDragonDocument, websiteDragonValue } = await import('data:text/javascript;base64,' + Buffer.from(editorAdapterSource).toString('base64'))

test('policy editor round-trips links while the shared FAQ editor stays unchanged', () => {
    const body = 'Visit [Support](/support)\n* [Refund terms](#refund-policy)\n  * [Guide](https://help.test/guide?a=1&b=2)'
    const doc = websiteDragonDocument(body, true)
    assert.deepEqual(websiteDragonValue(doc, false, true), { kind: 'ok', value: body })
    assert.deepEqual(websiteDragonValue(doc), { kind: 'unsupported' })
    assert.deepEqual(websiteDragonValue(websiteDragonDocument(body)), { kind: 'ok', value: body })
    doc[0].textContent = 'Visit <a class="de-link" href="https://festival.test/support">Support</a>'
    assert.deepEqual(websiteDragonValue(doc, false, true, 'https://festival.test'), { kind: 'ok', value: body })
    doc[0].textContent = 'Visit Support'
    assert.equal(websiteDragonValue(doc, false, true).value, body.replace('[Support](/support)', 'Support'))
    for (const href of ['mailto:hello@help.test', '//help.test']) {
        doc[0].textContent = `<a class="de-link" href="${href}">Support</a>`
        assert.deepEqual(websiteDragonValue(doc, false, true), { kind: 'unsupported' })
    }
})

test('Dragon Editor round-trips existing policy content, including the nested Support FAQ', () => {
    for (const [slug, page] of Object.entries(websiteDefaults)) {
        for (const section of page.sections) {
            assert.deepEqual(websiteDragonValue(websiteDragonDocument(section.body)), { kind: 'ok', value: section.body }, `${slug}#${section.id}`)
        }
    }
    const body = '* **Question?**\n  * *Note: includes **Stripe** safely.*\n* `example`'
    const doc = websiteDragonDocument(body)
    const [, answer, example] = doc[0].child
    assert.equal(answer.depth, 1)
    assert.match(answer.textContent, /<span class="de-bold de-italic">Stripe<\/span>/)
    assert.equal(example.textContent, '<span class="de-code">example</span>')
    answer.textContent = answer.textContent.replace(' safely.', ' safely in your account.')
    assert.deepEqual(websiteDragonValue(doc), { kind: 'ok', value: body.replace(' safely.', ' safely in your account.') })
    const nestedCode = '**Use `example` here**'
    assert.deepEqual(websiteDragonValue(websiteDragonDocument(nestedCode)), { kind: 'ok', value: nestedCode })
})

test('Dragon Editor escapes literal HTML and refuses markup and structures the public parser cannot display', () => {
    const text = 'ภาษาไทย & <example> &lt;'
    const doc = websiteDragonDocument(text)
    assert.equal(doc[0].textContent, 'ภาษาไทย &amp; &lt;example&gt; &amp;lt;')
    assert.deepEqual(websiteDragonValue(doc), { kind: 'ok', value: text })
    assert.deepEqual(websiteDragonValue(websiteDragonDocument('')), { kind: 'ok', value: '' })
    assert.deepEqual(websiteDragonValue(websiteDragonDocument('* Parent\n* \n  * Child')), { kind: 'ok', value: '* Parent\n* \n  * Child' })
    doc[0].textContent = '<span class="de-underline">Example</span>'
    assert.deepEqual(websiteDragonValue(doc), { kind: 'unsupported' })
    doc[0].textContent = '<a href="https://example.test">Example</a>'
    assert.deepEqual(websiteDragonValue(doc), { kind: 'unsupported' })

    const list = websiteDragonDocument('* Parent\n  * Child')
    list[0].child.push({ id: 'extra', textContent: 'Grandchild', classList: [], depth: 2 })
    assert.deepEqual(websiteDragonValue(list), { kind: 'unrepresentable' })
    list[0].element = 'ol'
    assert.deepEqual(websiteDragonValue(list), { kind: 'unsupported' })
})

test('actual Vue SSR escapes policy text and renders accessible contact and anchor links', async () => {
    const filename = new URL('../app/components/WebsiteDocument.vue', import.meta.url).pathname
    const { descriptor, errors } = parse(readFileSync(filename, 'utf8'), { filename })
    assert.equal(errors.length, 0)
    const compiled = compileScript(descriptor, { id: 'website-document', inlineTemplate: true, templateOptions: { ssr: true } })
    const markdownSource = stripTypeScriptTypes(readFileSync(new URL('../app/components/WebsiteMarkdown.ts', import.meta.url), 'utf8'))
        .replace("from 'vue'", `from '${import.meta.resolve('vue')}'`)
        .replace("from '#shared/websiteMarkdown'", `from '${new URL('../shared/websiteMarkdown.ts', import.meta.url).href}'`)
    const markdownUrl = 'data:text/javascript;base64,' + Buffer.from(markdownSource).toString('base64')
    const source = stripTypeScriptTypes(compiled.content)
        .replaceAll("from 'vue'", `from "${import.meta.resolve('vue')}"`)
        .replaceAll('from "vue"', `from "${import.meta.resolve('vue')}"`)
        .replaceAll('from "vue/server-renderer"', `from "${import.meta.resolve('vue/server-renderer')}"`)
        .replace("from '#shared/websiteContent'", `from '${new URL('../shared/websiteContent.ts', import.meta.url).href}'`)
        .replace("from './WebsiteMarkdown'", `from '${markdownUrl}'`)
    const { default: Document } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
    const app = createSSRApp(Document, {
        preview: true,
        content: {
            title: 'Support preview', subtitle: 'TAKRA CO., LTD.', effectiveDate: '2026-11-29',
            contactEmail: 'help@takra.test', contactPhone: '+66 (0) 80-679-4408',
            sections: [{ id: 'refund-policy', title: 'Refund Policy', body: '<script>alert(1)</script>\nSecond line\n* **Important:** *Note: includes **Stripe** safely.*\n  * Child item\n[Support Page](/support) · [Guide](https://help.test/guide) · [Invalid destination](//help.test)' }],
        },
    })
    app.component('NuxtLink', { props: ['to'], setup: (props, { slots }) => () => h('a', { href: props.to }, slots.default?.()) })
    app.component('WebsitePageHero', { props: ['title', 'subtitle'], setup: props => () => h('header', [h('h1', props.title), h('p', props.subtitle)]) })
    const html = await renderToString(app)
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
    assert.ok(html.includes('mailto:help@takra.test'))
    assert.ok(html.includes('tel:+66806794408'))
    assert.ok(html.includes('+66 (0) 80-679-4408'))
    assert.ok(html.includes('<strong>Important:</strong>'))
    assert.ok(html.includes('<em>Note: includes <strong>Stripe</strong> safely.</em>'))
    assert.ok(html.includes('<ul><li>Child item</li></ul>'))
    assert.ok(html.includes('<a href="/support">Support Page</a>'))
    assert.ok(html.includes('<a href="https://help.test/guide">Guide</a>'))
    assert.ok(html.includes('[Invalid destination](//help.test)'))
    assert.ok(html.includes('href="#refund-policy"'))
    assert.ok(html.includes('DRAFT PREVIEW'))
    const variables = readFileSync(new URL('../app/assets/scss/_variables.scss', import.meta.url), 'utf8')
    const compiledCss = compileString(variables + descriptor.styles[0].content).css
    const css = compileStyle({ source: compiledCss, filename, id: 'website-document', scoped: true })
    assert.equal(css.errors.length, 0)
})

test('new pages use antd controls and the same layout conventions as sibling pages', () => {
    const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
    const admin = read('app/pages/admin/website-pages.vue')
    assert.doesNotMatch(admin, /<(?:input|select|textarea|button|details)\b|window\.confirm/)
    for (const expected of ['<a-select', '<a-date-picker', 'value-format="YYYY-MM-DD"', 'Modal.confirm', 'admin-container', 'header-wrapper', 'shadow-sm', 'gold-btn']) assert.ok(admin.includes(expected), expected)
    assert.ok(read('app/components/WebsiteDocument.vue').includes('<WebsitePageHero'))
    const publicPage = read('app/components/PublicWebsitePage.vue')
    assert.ok(publicPage.includes('<WebsitePageHero'))
    assert.doesNotMatch(publicPage, /<button\b/)
    const hero = read('app/components/WebsitePageHero.vue')
    assert.ok(hero.includes('$color-deep-purple'))
    assert.ok(hero.includes('$color-night-blue'))
    assert.ok(hero.includes("'Playfair Display'"))
})