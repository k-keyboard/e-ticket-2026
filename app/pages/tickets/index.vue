<script setup lang="ts">
import { CheckCircleOutlined } from '@ant-design/icons-vue'
import type { TicketInclusion } from '#shared/ticketInclusions'

type TicketDetails = {
    id: number
    name: string
    description: string | null
    image: string | null
    price: number | string
    currency: string
    stock_quantity: number
    event_edition_id: number
    event_name: string
    event_year: number
    event_starts_on: string
    event_ends_on: string
    inclusions: TicketInclusion[]
}

definePageMeta({ key: route => route.fullPath.split("#")[0] })
const route = useRoute()
const requestedId = route.query.id
const requestedEdition = route.query.edition
const queryValue = (value: unknown) => typeof value === 'string' ? value : ''
const { data, status, error, refresh } = await useFetch<TicketDetails | null>('/api/tickets/details', {
    query: {
        ...(requestedId === undefined ? {} : { id: queryValue(requestedId) }),
        ...(requestedEdition === undefined ? {} : { edition: queryValue(requestedEdition) }),
    },
})
const ticket = data
const inclusions = computed(() => ticket.value?.inclusions)
const unavailable = computed(() => [400, 404].includes(error.value?.statusCode ?? 0))
const loading = computed(() => status.value === 'pending')
useHead({ title: 'Your Golden Passage | Yi Peng Lanna Ticket' })
</script>

<template>
    <main class="ticket-details-page">
        <TicketPageHero title="Your" accent="Golden Passage" label="ADMISSION" />

        <div class="details-container">
            <div v-if="loading" class="ticket-state" role="status"><a-spin size="large" tip="Loading ticket details…" /></div>
            <a-alert v-else-if="error && !unavailable" show-icon type="error" message="Unable to load ticket details">
                <template #action><a-button @click="refresh()">Try again</a-button></template>
            </a-alert>
            <div v-else-if="unavailable || !ticket" class="ticket-state">
                <a-alert type="info" show-icon :message="unavailable ? 'This ticket is no longer available.' : 'No tickets are currently on sale.'" />
                <a-button v-if="unavailable" @click="navigateTo('/tickets')">View current offer</a-button>
            </div>
            <template v-else>
                <TicketExample :key="ticket.id" :data="ticket" preview-only />
                <TicketOffer :price="ticket.price" :currency="ticket.currency" :stock="ticket.stock_quantity" action-label="BOOK TICKET"
                    @action="navigateTo({ path: '/', query: { bookTicket: String(ticket.id), bookEdition: String(ticket.event_edition_id) }, hash: '#ticket' })" />

            </template>
            <section v-if="!loading && !error && !unavailable && inclusions !== undefined" class="inclusions" aria-labelledby="inclusions-heading">
                <span class="sub-label">TICKET PACKAGE</span>
                <h2 id="inclusions-heading">What’s Included</h2>
                <p v-if="!inclusions.length" class="inclusions-empty">Package inclusions have not been listed yet.</p>
                <ul v-else class="inclusions-list">
                    <li v-for="(item, index) in inclusions" :key="index">
                        <CheckCircleOutlined class="inclusion-icon" aria-hidden="true" />
                        <div><h3>{{ item.title }}</h3><p v-if="item.description">{{ item.description }}</p></div>
                    </li>
                </ul>
            </section>
        </div>
    </main>
</template>

<style scoped lang="scss">
.ticket-details-page { background: $color-night-blue; color: #e2e8f0; }
.details-container { max-width: 1200px; margin: auto; padding: 24px 24px 80px; }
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