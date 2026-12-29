import type { $Fetch } from 'ofetch'

export const createSessionFetch = (
    fetch: $Fetch,
    currentToken: () => string | null,
    onInvalidSession: () => void,
): $Fetch => Object.assign(async (...args: Parameters<$Fetch>) => {
    const [url, options] = args
    const token = currentToken()
    const authorization = new Headers(options?.headers).get('authorization')
    try {
        return await fetch(...args)
    } catch (error) {
        const response = error as { statusCode?: number; status?: number } | null
        // Ignore public auth calls and delayed responses from a previous login.
        if ((response?.statusCode ?? response?.status) === 401 && typeof url === 'string' &&
            url.startsWith('/api/') && !url.startsWith('/api/auth/') &&
            token && authorization === `Bearer ${token}` && currentToken() === token) {
            onInvalidSession()
        }
        throw error
    }
}, { raw: fetch.raw, native: fetch.native, create: fetch.create })