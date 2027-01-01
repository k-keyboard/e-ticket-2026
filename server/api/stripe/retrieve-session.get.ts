import { useServerStripe } from '#stripe/server'
import { db } from '../../utils/db'
import { sendConfirmationEmail } from '../../utils/mail'
import { fulfillCheckoutSession } from '../../utils/checkoutFulfillment'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    await limitAccountAction(event, 'retrieve-session')
    const { session_id } = getQuery(event)
    if (typeof session_id !== 'string' || !session_id.startsWith('cs_')) {
        throw createError({ statusCode: 400, message: 'Missing or invalid session_id' })
    }
    const stripe = await useServerStripe(event)
    return fulfillCheckoutSession({ stripe, db, sendConfirmationEmail }, session_id)
})