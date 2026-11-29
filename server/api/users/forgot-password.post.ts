export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const { email } = await readBody(event)
    return requestAccountReset(event, email, true)
})