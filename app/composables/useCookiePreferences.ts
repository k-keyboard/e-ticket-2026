import { cookiePreferencesKey, defaultCookiePreferences, parseCookiePreferences, type CookiePreferences, type OptionalCookieCategory } from '../utils/cookiePreferences'

export const useCookiePreferences = () => {
    const preferences = useState<CookiePreferences | null>('cookie-preferences-v1', () => null)
    const bannerVisible = useState('cookie-consent-visible', () => false)
    const settingsOpen = useState('cookie-preferences-open', () => false)
    const draft = useState('cookie-preferences-draft', defaultCookiePreferences)

    const initializePreferences = () => {
        if (import.meta.server) return
        // Do not interpret the old accept/decline bit as consent for either service.
        try { preferences.value = parseCookiePreferences(localStorage.getItem(cookiePreferencesKey)) }
        catch { preferences.value = null }
        bannerVisible.value = preferences.value === null
    }

    const openCookieSettings = () => {
        draft.value = { ...(preferences.value ?? defaultCookiePreferences()) }
        settingsOpen.value = true
    }

    const saveCookiePreferences = (next: CookiePreferences) => {
        if (import.meta.server) return
        const revokeTranslation = preferences.value?.translation && !next.translation
        preferences.value = { ...next }
        try { localStorage.setItem(cookiePreferencesKey, JSON.stringify(next)) }
        catch { /* Keep the choice for this page when browser storage is unavailable. */ }
        bannerVisible.value = false
        settingsOpen.value = false
        if (revokeTranslation) {
            // The widget can alter the document and inject additional resources.
            // A fresh document stops that work and restores the original language.
            document.cookie = 'googtrans=; Max-Age=0; Path=/'
            document.cookie = `googtrans=; Max-Age=0; Path=/; Domain=${window.location.hostname}`
            window.location.reload()
        }
    }

    const allows = (category: OptionalCookieCategory) => preferences.value?.[category] === true

    return { allows, bannerVisible, settingsOpen, draft, initializePreferences, openCookieSettings, saveCookiePreferences }
}