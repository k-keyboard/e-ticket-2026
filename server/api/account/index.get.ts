export default defineEventHandler(async (event) => {
    const user = await requireAccount(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return { id: user.id, email: user.email, role: user.role }
})