const ALLOWED_ORIGINS = new Set([
    'https://yipengchiangmaifest.com',
    'https://www.yipengchiangmaifest.com',
    'https://dev.yipengchiangmaifest.com',
])

const getAllowedOrigin = (origin?: string | null) => {
    if (!origin) return null
    if (ALLOWED_ORIGINS.has(origin)) return origin
    const configured = process.env.PUBLIC_SITE_URL?.replace(/\/$/, '')
    if (configured && origin === configured) return origin
    if (process.env.NODE_ENV !== 'production' && /^http:\/\/localhost:\d+$/.test(origin)) {
        return origin
    }
    return null
}

export default defineEventHandler((event) => {
    const allowedOrigin = getAllowedOrigin(getHeader(event, 'origin'))

    if (allowedOrigin) {
        setResponseHeaders(event, {
            'Access-Control-Allow-Origin': allowedOrigin,
            'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Allow-Credentials': 'true',
            'Vary': 'Origin',
        })
    }

    if (isPreflightRequest(event)) {
        event.node.res.statusCode = 204
        event.node.res.statusMessage = 'No Content'
        return ''
    }
})
