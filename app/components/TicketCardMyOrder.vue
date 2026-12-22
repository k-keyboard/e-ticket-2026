<script setup>
import { describePurchasedEvent } from '#shared/eventEdition'
import { EyeOutlined } from '@ant-design/icons-vue'

const props = defineProps({ ticket: { type: Object, required: true }, order: { type: Object, required: true }, hideDetailsLink: Boolean })
const emit = defineEmits(['onClick'])
const eventDetails = computed(() => describePurchasedEvent(props.ticket))
const purchase = computed(() => ({
    date: new Date(props.order.created_at).toLocaleDateString('en-EN', { year: 'numeric', month: 'long', day: 'numeric' }),
}))
</script>

<template>
    <FestivalTicketCard class="purchased-ticket" :title="ticket.ticket_name" :description="ticket.ticket_description"
        :event-details="eventDetails" :background-image="ticket.image" :order="purchase" :attendee-name="ticket.attendee_name"
        :used="Number(ticket.is_used) === 1" interactive
        @use="emit('onClick', ticket)">
        <template v-if="!hideDetailsLink && ticket.issued_ticket_id" #details-action>
            <NuxtLink :to="{ path: '/tickets', query: { issued: String(ticket.issued_ticket_id) } }" class="ticket-details-link" :prefetch="false"
                :aria-label="`View ticket details: ${ticket.ticket_name}${ticket.attendee_name?.trim() ? `, ${ticket.attendee_name.trim()}` : ''}`">
                <EyeOutlined aria-hidden="true" />
            </NuxtLink>
        </template>
    </FestivalTicketCard>
</template>

<style scoped lang="scss">
.purchased-ticket { margin-bottom: 24px; }
.ticket-details-link {
    position: absolute; z-index: 2; inset: 10px 10px auto auto;
    display: grid; place-items: center; width: 44px; height: 44px;
    border-radius: 50%; border: 1px solid $color-gold;
    background: $color-night; color: $color-gold; font-size: 20px;
    transition: opacity .18s ease;
}
.ticket-details-link:hover, .ticket-details-link:focus-visible { background: $color-gold; color: $color-night; }
.ticket-details-link:focus-visible { outline: 2px solid $color-night; outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
    .ticket-details-link { opacity: 0; }
    .ticket-details-link:not(:focus) { pointer-events: none; }
    .purchased-ticket:hover .ticket-details-link, .ticket-details-link:focus { opacity: 1; pointer-events: auto; }
}
</style>