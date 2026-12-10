<script setup>
import { formatEventDates } from '#shared/eventEdition'
import { requireActiveTicketEvent } from '#shared/activeTicket'
import { CheckCircleOutlined, ClockCircleOutlined, SwapOutlined } from '@ant-design/icons-vue'

const props = defineProps({ previewOnly: Boolean, data: { type: Object, required: true } })
const hasEventDetails = computed(() => {
    try { return Boolean(requireActiveTicketEvent(props.data)) } catch { return false }
})
const eventDetails = computed(() => ({ year: props.data.event_year, name: props.data.event_name,
    dates: formatEventDates(props.data.event_starts_on, props.data.event_ends_on) }))
const isUsedMode = ref(false)
const description = computed(() => props.data.description || (props.previewOnly ? null :
    'Experience the magic of the North with our premium sky lantern experience.'))
const demoOrder = !props.previewOnly ? { id: 999, date: new Date(useState('ticket-demo-date', () => new Date().toISOString()).value)
    .toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) } : undefined
</script>

<template>
    <div class="example-wrapper">
        <a-alert v-if="!hasEventDetails" type="warning" show-icon message="Ticket event details are unavailable. Please reload before purchasing." />
        <template v-else>
            <div v-if="!previewOnly" class="control-panel">
                <div class="status-indicator" :class="{ 'is-used-active': isUsedMode }">
                    <component :is="isUsedMode ? CheckCircleOutlined : ClockCircleOutlined" />
                    {{ isUsedMode ? 'DEMO: USED STATE' : 'DEMO: READY STATE' }}
                </div>
                <a-button class="btn-toggle" @click="isUsedMode = !isUsedMode"><SwapOutlined /> Switch Status</a-button>
            </div>
            <FestivalTicketCard :title="data.name" :description="description" :event-details="eventDetails"
                :background-image="data.image" :preview="previewOnly" :used="!previewOnly && isUsedMode"
                :order="demoOrder" :ticket-code="previewOnly ? undefined : 'LN-DEMO-EXAMPLE'" />
            <p class="demo-note">* This is a preview of the ticket interface for your customers.</p>
        </template>
    </div>
</template>

<style scoped lang="scss">
.example-wrapper { width: 100%; max-width: 600px; margin: 0 auto; }
.control-panel {
    display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center;
    margin-bottom: 20px; padding: 10px 20px; background: rgba($color-gold, .1);
    border: 1px solid rgba($color-gold, .3); border-radius: 12px;
}
.status-indicator { display: flex; align-items: center; gap: 8px; color: #10b981; font-size: 12px; font-weight: 800; letter-spacing: 1px; }
.status-indicator.is-used-active { color: #ef4444; }
.btn-toggle, .btn-toggle:not(:disabled):hover { background: $color-gold; border-color: $color-gold; color: #020617; font-weight: 700; }
.demo-note { text-align: center; font-size: 12px; color: rgba(#fff, .5); margin: 15px 0 0; font-style: italic; }
</style>