export const cookiePreferencesKey = 'cookie_preferences_v1'
export const optionalCookieCategories = ['translation', 'maps', 'analytics'] as const
export type OptionalCookieCategory = typeof optionalCookieCategories[number]
export type CookiePreferences = Record<OptionalCookieCategory, boolean>

export const defaultCookiePreferences = (): CookiePreferences => ({ translation: false, maps: false, analytics: false })

export const parseCookiePreferences = (raw: string | null): CookiePreferences | null => {
    if (raw === null) return null
    try {
        const value = JSON.parse(raw)
        if (value && typeof value.translation === 'boolean' && typeof value.maps === 'boolean') {
            return {
                translation: value.translation,
                maps: value.maps,
                analytics: value.analytics === true,
            }
        }
    } catch { /* Invalid or legacy preferences are not consent. */ }
    return null
}