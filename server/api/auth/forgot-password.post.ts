export default defineEventHandler(async (event) => {
    const { email } = await readBody(event)
    return requestAccountReset(event, email)
})