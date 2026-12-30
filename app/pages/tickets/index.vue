<script setup lang="ts">
import { CircleCheck } from 'lucide-vue-next'
import type { TicketInclusion } from '#shared/ticketInclusions'
import { parseTicketDetailId } from '#shared/ticketInclusions'

type TicketDetails = {
    id: number
    name: string
    description: string | null
    image: string | null
    price: number | string
    priceId: string | null
    currency: string
    stock_quantity: number
    event_edition_id: number
    event_name: string
    event_year: number
    event_starts_on: string
    event_ends_on: string
    inclusions: TicketInclusion[]
}

type PurchasedTicketDetails = {
    ticket: { issued_ticket_id: number, ticket_name: string, attendee_name?: string | null, is_used: number, event_year: number | null,
        ticket_description: string | null, image: string | null,
        event_name_snapshot: string | null, event_starts_on: string | null, event_ends_on: string | null }
    order: { id: number, created_at: string }
    inclusions: TicketInclusion[] | null
}

definePageMeta({
    key: route => route.fullPath.split('#')[0],
    middleware: to => {
        if (to.query.issued !== undefined && !useAuthStore().isLoggedIn) return navigateTo('/login')
    },
})
const route = useRoute()
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const requestedIssued = route.query.issued
const purchased = requestedIssued !== undefined
let issuedId: number | undefined
if (purchased) {
    useResponseHeader('Cache-Control').value = 'private, no-store'
    try { issuedId = parseTicketDetailId(requestedIssued) } catch { /* Render unavailable without making a request. */ }
}
const requestedId = route.query.id
const requestedEdition = route.query.edition
const queryValue = (value: unknown) => typeof value === 'string' ? value : ''
const { data, status, error, refresh } = await useFetch<TicketDetails | PurchasedTicketDetails | null>(purchased
    ? `/api/tickets/my-ticket/${issuedId ?? ''}`
    : '/api/tickets/details', {
    server: !purchased,
    $fetch: purchased ? sessionFetch : undefined,
    immediate: !purchased || issuedId !== undefined,
    headers: purchased ? computed(() => ({ Authorization: `Bearer ${auth.token}` })) : undefined,
    getCachedData: purchased ? () => undefined : undefined,
    query: purchased ? undefined : {
        ...(requestedId === undefined ? {} : { id: queryValue(requestedId) }),
        ...(requestedEdition === undefined ? {} : { edition: queryValue(requestedEdition) }),
    },
})
const ticket = computed(() => !purchased && data.value && 'stock_quantity' in data.value ? data.value : null)
const ownedTicket = computed(() => purchased && data.value && 'order' in data.value ? data.value : null)
const passDialog = ref<{ open: (ticket: PurchasedTicketDetails['ticket']) => void } | null>(null)
const inclusions = computed(() => purchased ? ownedTicket.value?.inclusions : ticket.value?.inclusions)
const unavailable = computed(() => (purchased && issuedId === undefined) || [400, 404].includes(error.value?.statusCode ?? 0))
const loading = computed(() => !unavailable.value && (status.value === 'pending' || (purchased && status.value === 'idle')))
const bookingBlocked = computed(() => purchased || loading.value || !!error.value)
const {
    bookingTermsOpen,
    acceptedBookingTerms,
    isProcessing,
    canOpenBooking,
    openBookingTerms,
    validateAndCheckout,
    guestModalOpen,
    guestForm,
    guestError,
    submitGuestCheckout,
} = useTicketBooking(
    () => ticket.value,
    () => bookingBlocked.value,
    displayed => $fetch<TicketDetails | null>('/api/tickets/details', {
        query: { id: displayed.id, edition: displayed.event_edition_id },
        cache: 'no-store',
    }),
)
useHead({ title: 'Book Tickets | Yi Peng Chiang Mai Fest',
    meta: purchased
        ? [{ name: 'robots', content: 'noindex' }]
        : [{ name: 'description', content: 'Book official Yi Peng Festival E-Tickets in Chiang Mai. View package inclusions, event dates, and secure checkout via Stripe.' }],
})
</script>

<template>
    <main class="ticket-details-page">
        <TicketPageHero title="Your" accent="Golden Passage" label="ADMISSION"
            :back-to="purchased ? '/my-tickets' : undefined" :back-label="purchased ? 'BACK TO MY TICKETS' : undefined" />

        <div class="details-container">
            <div v-if="loading" class="ticket-state" role="status"><a-spin size="large" tip="Loading ticket details…" /></div>
            <a-alert v-else-if="error && !unavailable" show-icon type="error" message="Unable to load ticket details">
                <template #action><a-button @click="refresh()">Try again</a-button></template>
            </a-alert>
            <div v-else-if="purchased" class="purchased-content">
                <TicketCardMyOrder v-if="ownedTicket && !unavailable" :ticket="ownedTicket.ticket" :order="ownedTicket.order"
                    hide-details-link @on-click="passDialog?.open($event)" />
                <a-alert v-else type="info" show-icon message="This ticket is not available." />
            </div>
            <div v-else-if="unavailable || !ticket" class="ticket-state">
                <a-alert type="info" show-icon :message="unavailable ? 'This ticket is no longer available.' : 'No tickets are currently on sale.'" />
                <a-button v-if="unavailable" @click="navigateTo('/tickets')">View current offer</a-button>
            </div>
            <template v-else>
                <TicketExample :key="ticket.id" :data="ticket" preview-only />
                <TicketOffer :price="ticket.price" :currency="ticket.currency" :stock="ticket.stock_quantity" action-label="BUY TICKET"
                    :loading="isProcessing" :disabled="isProcessing || !canOpenBooking" secure @action="openBookingTerms" />

            </template>
            <section v-if="!loading && !error && !unavailable && inclusions !== undefined" class="inclusions" aria-labelledby="inclusions-heading">
                <span class="sub-label">TICKET PACKAGE</span>
                <h2 id="inclusions-heading">What’s Included</h2>
                <p v-if="inclusions === null" class="inclusions-empty">Package details are unavailable for this ticket. Please contact support.</p>
                <p v-else-if="!inclusions.length" class="inclusions-empty">Package inclusions have not been listed yet.</p>
                <ul v-else class="inclusions-list">
                    <li v-for="(item, index) in inclusions" :key="index">
                        <CircleCheck class="inclusion-icon" aria-hidden="true" />
                        <div><h3>{{ item.title }}</h3><p v-if="item.description">{{ item.description }}</p></div>
                    </li>
                </ul>
            </section>
            <TicketPassDialog v-if="purchased" ref="passDialog" @used="refresh()" />
            <TicketBookingTerms v-if="!purchased" v-model:open="bookingTermsOpen" v-model:accepted="acceptedBookingTerms"
                :busy="isProcessing" :blocked="bookingBlocked" @confirm="validateAndCheckout" />
            <GuestCheckoutModal v-if="!purchased" v-model:open="guestModalOpen" v-model:form="guestForm"
                :busy="isProcessing" :error="guestError" @confirm="submitGuestCheckout" />
        </div>
    </main>
</template>

<style scoped lang="scss">
.ticket-details-page { background: $color-night-blue; color: #e2e8f0; }
.details-container { max-width: 1200px; margin: auto; padding: 24px 24px 80px; }
.purchased-content { max-width: 600px; margin: auto; }
.ticket-state { display: grid; justify-items: center; gap: 24px; padding: 24px 0; }
.inclusions { max-width: 800px; margin: 40px auto 0; overflow-wrap: anywhere; padding-top: 32px; border-top: 1px solid rgba($color-gold, .25); }
.sub-label { color: $color-gold; letter-spacing: .2em; font-weight: 700; font-size: .75rem; }
h2 { color: #fff; font-family: 'Playfair Display', serif; font-size: clamp(1.85rem, 4vw, 2.75rem); }
.inclusions-list { display: grid; gap: 12px; list-style: none; margin: 24px 0 0; padding: 0; }
.inclusions-list li { display: flex; gap: 14px; align-items: baseline; padding: 16px 20px; border: 1px solid rgba($color-gold, .2); border-radius: 12px; background: rgba(255,255,255,.03); }
.inclusion-icon { color: $color-gold; }
.inclusions-list h3 { margin: 0; color: #f8fafc; font-size: 1.1rem; }
.inclusions-list p { margin: 6px 0 0; white-space: pre-line; }
.inclusions-empty { color: #cbd5e1; }
@media (max-width: 640px) { .details-container { padding: 16px 16px 48px; } }
</style>