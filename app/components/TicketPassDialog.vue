<script setup lang="ts">
import { ShieldCheck } from 'lucide-vue-next'
import { describePurchasedEvent } from '#shared/eventEdition'

type Pass = NonNullable<Parameters<typeof describePurchasedEvent>[0]> & {
    issued_ticket_id: number
    ticket_name: string
    attendee_name?: string | null
    is_used: number
}

const props = defineProps<{ accessToken?: string }>()
const emit = defineEmits<{ used: [] }>()
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const selected = ref<Pass | null>(null)
const visible = ref(false)
const pending = ref(false)
const alreadyUsed = ref(false)
const error = ref('')
const qr = ref('')
const eventDetails = computed(() => describePurchasedEvent(selected.value))
let request: AbortController | undefined

function close() {
    request?.abort()
    request = undefined
    visible.value = false
    pending.value = false
    selected.value = null
    qr.value = ''
    error.value = ''
    alreadyUsed.value = false
}

function open(ticket: Pass) {
    if (Number(ticket.is_used) !== 0 || !ticket.issued_ticket_id) return
    close()
    selected.value = ticket
    visible.value = true
}

async function reveal() {
    if (!selected.value || pending.value || alreadyUsed.value || (!props.accessToken && !auth.token)) return
    const controller = new AbortController()
    request = controller
    pending.value = true
    error.value = ''
    try {
        const { ticket_code } = props.accessToken
            ? await $fetch<{ ticket_code: string }>('/api/tickets/access/reveal', {
                method: 'POST', body: { token: props.accessToken }, signal: controller.signal,
            })
            : await sessionFetch<{ ticket_code: string }>(`/api/tickets/my-ticket/${selected.value.issued_ticket_id}/reveal`, {
                method: 'POST', headers: { Authorization: `Bearer ${auth.token}` }, signal: controller.signal,
            })
        const { toDataURL } = await import('qrcode')
        const image = await toDataURL(ticket_code, { width: 400, margin: 3 })
        if (!controller.signal.aborted) qr.value = image
    } catch (cause) {
        if (controller.signal.aborted) return
        const status = (cause as { statusCode?: number }).statusCode
        if (status === 409) {
            alreadyUsed.value = true
            error.value = 'This ticket has already been used.'
            emit('used')
        } else {
            error.value = status === 401 || status === 404 ? 'This pass is not available.' : 'Unable to open the pass. Please try again.'
        }
    } finally {
        if (request === controller) {
            pending.value = false
            request = undefined
        }
    }
}

watch(() => auth.token, close)
onBeforeUnmount(close)
defineExpose({ open })
</script>

<template>
    <a-modal :open="visible" title="Reveal Celestial Pass" centered :width="450" :footer="null"
        :mask-closable="false" wrap-class-name="ticket-pass-dialog" @cancel="close">
        <div v-if="selected" class="pass-content">
            <p class="pass-label"><ShieldCheck aria-hidden="true" /> OFFICIAL ENTRY PASS</p>
            <h2>{{ selected.ticket_name }}</h2>
            <p><strong>Attendee:</strong> {{ selected.attendee_name?.trim() || '—' }}</p>
            <p>{{ eventDetails.name }} · {{ eventDetails.dates }}</p>
            <a-alert v-if="error" type="error" show-icon :message="error" />
            <template v-if="qr">
                <img :src="qr" class="pass-qr" alt="Festival entry QR code" />
                <p>Present this QR at the festival entrance.</p>
                <a-button @click="close">CLOSE</a-button>
            </template>
            <template v-else>
                <p>Ready to enter the festival? Your pass can only be scanned once.</p>
                <div class="pass-actions">
                    <a-button @click="close">MAYBE LATER</a-button>
                    <a-button type="primary" :loading="pending" :disabled="alreadyUsed" @click="reveal">REVEAL PASS</a-button>
                </div>
            </template>
        </div>
    </a-modal>
</template>

<style lang="scss">
.ticket-pass-dialog {
    .ant-modal-content { background: #001c36; border: 1px solid rgba($color-gold, .35); border-radius: 22px; }
    .ant-modal-header { background: transparent; border-color: rgba($color-gold, .2); }
    .ant-modal-title, .ant-modal-close { color: $color-gold; }
    .pass-content { text-align: center; color: #e2e8f0; overflow-wrap: anywhere; }
    .pass-content h2 { color: #fff; }
    .pass-label { color: $color-gold; letter-spacing: .12em; font-weight: 700; }
    .pass-qr { display: block; width: min(100%, 280px); height: auto; margin: 20px auto; border-radius: 12px; }
    .pass-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
    .pass-actions .ant-btn-primary { background: $color-gold; border-color: $color-gold; color: $color-night; }
}
</style>