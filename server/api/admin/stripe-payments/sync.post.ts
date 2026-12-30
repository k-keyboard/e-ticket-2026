import { useServerStripe } from '#stripe/server'
import { syncOrderStripePayments } from '../../../utils/orderStripePayment'
import { dashboardYear } from '../../../utils/dashboardYear'

export default defineEventHandler(async event => {
    await requireAccountAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    const { year } = await dashboardYear(db, getQuery(event).year ?? 'all')
    return syncOrderStripePayments(db, await useServerStripe(event), year)
})