// server/api/stripe/products.get.ts
import { useServerStripe } from '#stripe/server'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    const stripe = await useServerStripe(event)

    try {
        const products = await stripe.products.list({
            expand: ['data.default_price'],
            active: true,
        })
        return products.data
    } catch (error: any) {
        console.error('Failed to fetch Stripe products:', error?.message)
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch products from Stripe',
        })
    }
})
