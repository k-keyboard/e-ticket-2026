export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    await limitAccountAction(event, 'verify-token')
    const token = getQuery(event).token

    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid or expired token' })
    }

    const [rows]: any = await db.query(
        'SELECT email FROM verification_tokens WHERE token = ? AND expires_at > NOW()',
        [token],
    )

    if (rows.length === 0) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid or expired token' })
    }

    return { email: rows[0].email }
})
