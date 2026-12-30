<script setup lang="ts">
import { CircleCheck } from 'lucide-vue-next'
import type { TicketInclusion } from '#shared/ticketInclusions'

type PurchasedTicketDetails = {
    ticket: {
        issued_ticket_id: number
        attendee_name?: string | null
        ticket_name: string
        is_used: number
        event_year: number | null
        ticket_description: string | null
        image: string | null
        event_name_snapshot: string | null
        event_starts_on: string | null
        event_ends_on: string | null
    }
    order: { id: number, created_at: string }
    inclusions: TicketInclusion[] | null
}

definePageMeta({
    key: route => route.fullPath.split('#')[0],
})

const route = useRoute()
const accessToken = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const hasValidFormat = computed(() => /^[a-f0-9]{64}$/.test(accessToken.value))

useResponseHeader('Cache-Control').value = 'private, no-store'

const { data, status, error, refresh } = await useFetch<PurchasedTicketDetails>('/api/tickets/access', {
    server: false,
    immediate: hasValidFormat.value,
    getCachedData: () => undefined,
    query: computed(() => ({ token: accessToken.value })),
})

const passDialog = ref<{ open: (ticket: PurchasedTicketDetails['ticket']) => void } | null>(null)
const unavailable = computed(() => !hasValidFormat.value || [400, 404].includes(error.value?.statusCode ?? 0))
const loading = computed(() => !unavailable.value && (status.value === 'pending' || status.value === 'idle'))

useHead({
    title: 'Your E-Ticket | Yi Peng Chiang Mai Fest',
    meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})
</script>

<template>
    <main class="ticket-access-page">
        <TicketPageHero title="Celestial" accent="Pass" label="OFFICIAL E-TICKET" back-to="/" back-label="BACK TO HOME" />

        <div class="details-container">
            <div v-if="loading" class="ticket-state" role="status"><a-spin size="large" tip="Loading your ticket…" /></div>
            <a-alert v-else-if="error && !unavailable" show-icon type="error" message="Unable to load ticket details">
                <template #action><a-button @click="refresh()">Try again</a-button></template>
            </a-alert>
            <div v-else-if="data && !unavailable" class="purchased-content">
                <TicketCardMyOrder :ticket="data.ticket" :order="data.order" hide-details-link @on-click="passDialog?.open($event)" />
                <p class="access-note">
                    Keep this email link private. Anyone with this link can open your entry pass.
                    Want to manage all your tickets in one account?
                    <NuxtLink to="/login">Sign in</NuxtLink>.
                </p>
            </div>
            <div v-else class="ticket-state">
                <a-alert type="info" show-icon message="This ticket link is invalid or unavailable." />
                <NuxtLink to="/"><a-button>Back to Home</a-button></NuxtLink>
            </div>

            <section v-if="!loading && !error && !unavailable && data" class="inclusions" aria-labelledby="inclusions-heading">
                <span class="sub-label">TICKET PACKAGE</span>
                <h2 id="inclusions-heading">What’s Included</h2>
                <p v-if="data.inclusions === null" class="inclusions-empty">Package details are unavailable for this ticket. Please contact support.</p>
                <p v-else-if="!data.inclusions.length" class="inclusions-empty">Package inclusions have not been listed yet.</p>
                <ul v-else class="inclusions-list">
                    <li v-for="(item, index) in data.inclusions" :key="index">
                        <CircleCheck class="inclusion-icon" aria-hidden="true" />
                        <div><h3>{{ item.title }}</h3><p v-if="item.description">{{ item.description }}</p></div>
                    </li>
                </ul>
            </section>
            <TicketPassDialog v-if="hasValidFormat" ref="passDialog" :access-token="accessToken" @used="refresh()" />
        </div>
    </main>
</template>

<style scoped lang="scss">
.ticket-access-page { background: $color-night-blue; color: #e2e8f0; min-height: 100vh; }
.details-container { max-width: 1200px; margin: auto; padding: 24px 24px 80px; }
.purchased-content { max-width: 600px; margin: auto; }
.access-note { margin-top: 16px; color: rgba(#e2e8f0, .72); font-size: .875rem; text-align: center; line-height: 1.6; }
.access-note a { color: $color-gold; font-weight: 700; }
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
