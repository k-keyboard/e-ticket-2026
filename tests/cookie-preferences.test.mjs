import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { ref } from 'vue'
import { cookiePreferencesKey, defaultCookiePreferences, parseCookiePreferences } from '../app/utils/cookiePreferences.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const source = stripTypeScriptTypes(read('../app/composables/useCookiePreferences.ts'))
    .replace(/^import .*\n/gm, '').replace('export const ', 'const ').replaceAll('import.meta.server', 'server')
const build = new Function('useState', 'localStorage', 'document', 'window', 'server',
    'cookiePreferencesKey', 'defaultCookiePreferences', 'parseCookiePreferences', `${source}\nreturn useCookiePreferences()`)

const fixture = ({ storage = new Map(), server = false, blocked = false } = {}) => {
    const state = new Map(), removed = []
    let reloads = 0
    const consent = build((key, init) => {
        if (!state.has(key)) state.set(key, ref(init()))
        return state.get(key)
    }, {
        getItem: key => { if (blocked) throw new Error('blocked'); return storage.get(key) ?? null },
        setItem: (key, value) => { if (blocked) throw new Error('blocked'); storage.set(key, value) },
    }, { set cookie(value) { removed.push(value) } }, { location: { hostname: 'example.invalid', reload: () => reloads++ } },
    server, cookiePreferencesKey, defaultCookiePreferences, parseCookiePreferences)
    return { consent, storage, removed, reloads: () => reloads }
}

test('optional services are off in SSR and legacy or malformed preferences cannot enable them', () => {
    const { consent } = fixture({ server: true, storage: new Map([[cookiePreferencesKey, '{"translation":true,"maps":true}']]) })
    consent.initializePreferences()
    assert.equal(consent.allows('translation'), false)
    assert.equal(consent.allows('maps'), false)
    for (const value of [null, '', 'true', 'false', 'null', '{"maps":true}', '{"maps":true,"translation":"true"}']) {
        assert.equal(parseCookiePreferences(value), null)
    }
    const legacy = fixture({ storage: new Map([['cookie_consent_accepted', 'true']]) }).consent
    legacy.initializePreferences()
    assert.equal(legacy.bannerVisible.value, true)
    assert.equal(legacy.allows('translation'), false)
})

test('partial choices persist, editing does not grant access until saved, and Maps can be removed without a reload', () => {
    const { consent, storage, reloads } = fixture()
    consent.initializePreferences()
    consent.openCookieSettings()
    consent.draft.value.maps = true
    assert.equal(consent.allows('maps'), false)
    consent.saveCookiePreferences(consent.draft.value)
    assert.equal(consent.settingsOpen.value, false)
    assert.equal(consent.bannerVisible.value, false)
    const second = fixture({ storage }).consent
    second.initializePreferences()
    assert.equal(second.allows('maps'), true)
    assert.equal(second.allows('translation'), false)
    consent.saveCookiePreferences(defaultCookiePreferences())
    assert.equal(consent.allows('maps'), false)
    assert.equal(reloads(), 0)
    assert.deepEqual(parseCookiePreferences(storage.get(cookiePreferencesKey)), defaultCookiePreferences())
})

test('withdrawing translation retains the map choice, removes the local translation cookie and reloads', () => {
    const { consent, storage, removed, reloads } = fixture()
    consent.saveCookiePreferences({ translation: true, maps: true, analytics: false })
    consent.saveCookiePreferences({ translation: false, maps: true, analytics: false })
    assert.equal(consent.allows('translation'), false)
    assert.equal(consent.allows('maps'), true)
    assert.equal(consent.allows('analytics'), false)
    assert.deepEqual(parseCookiePreferences(storage.get(cookiePreferencesKey)), { translation: false, maps: true, analytics: false })
    assert.equal(reloads(), 1)
    assert.equal(removed.length, 2)
    assert.ok(removed.every(cookie => cookie.startsWith('googtrans=;')))
})

test('blocked storage does not prevent per-page choices and optional elements use conditional mounting', () => {
    const { consent } = fixture({ blocked: true })
    consent.initializePreferences()
    assert.equal(consent.bannerVisible.value, true)
    consent.saveCookiePreferences({ translation: true, maps: false, analytics: false })
    assert.equal(consent.allows('translation'), true)
    assert.equal(consent.allows('maps'), false)
    assert.equal(consent.allows('analytics'), false)
    const layout = read('../app/layouts/default.vue')
    const home = read('../app/pages/index.vue')
    assert.match(layout, /<GoogleTranslateSelect\s+v-if="allows\('translation'\)"/)
    assert.match(home, /<iframe\s+v-if="allows\('maps'\)"\s+:src="selectedVenue\.map_embed_url"/)
    assert.match(layout, /class="footer-cookie-settings" @click="openCookieSettings"/)
})