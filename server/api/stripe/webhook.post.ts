import { useServerStripe } from '#stripe/server'
import type Stripe from 'stripe'
import { db } from '../../utils/db'
import { sendConfirmationEmail } from '../../utils/mail'
import { fulfillCheckoutSession } from '../../utils/checkoutFulfillment'
import { releaseTerminalCheckout } from '../../utils/checkoutReservations'

export default defineEventHandler(async (event) => {
    const stripe = await useServerStripe(event)
    const secret = process.env.STRIPE_WEBHOOK_SECRET
    if (!secret) throw createError({ statusCode: 503, message: 'Webhook is not configured' })
    const body = await readRawBody(event)
    const signature = getHeader(event, 'stripe-signature')
    if (!body || !signature) throw createError({ statusCode: 400, message: 'Missing webhook signature or body' })
    let notification
    try {
        notification = stripe.webhooks.constructEvent(body, signature, secret)
    } catch {
        throw createError({ statusCode: 400, message: 'Invalid webhook signature' })
    }
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(notification.type)) {
        const session = notification.data.object as Stripe.Checkout.Session
        if (session.payment_status === 'paid') {
            await fulfillCheckoutSession({ stripe, db, sendConfirmationEmail }, session.id)
        }
    } else if (['checkout.session.expired', 'checkout.session.async_payment_failed'].includes(notification.type)) {
        await releaseTerminalCheckout(db, stripe, notification.type, notification.data.object as Stripe.Checkout.Session)
    }
    return { received: true }
})