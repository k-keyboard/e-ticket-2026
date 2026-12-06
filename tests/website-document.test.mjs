import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { parse, compileScript, compileStyle } from '@vue/compiler-sfc'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { compileString } from 'sass-embedded'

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
            sections: [{ id: 'refund-policy', title: 'Refund Policy', body: '<script>alert(1)</script>\nSecond line\n* **Important:** *Note: includes **Stripe** safely.*\n  * Child item' }],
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