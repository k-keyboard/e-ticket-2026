<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
const accepted = defineModel<boolean>('accepted', { required: true })
defineProps<{ busy: boolean, blocked: boolean }>()
defineEmits<{ confirm: [] }>()
</script>

<template>
    <a-modal v-model:open="open" title="Ticket Booking Terms" ok-text="Continue to Checkout"
        cancel-text="Cancel" centered :mask-closable="false" :closable="!busy" :keyboard="!busy"
        :confirm-loading="busy" :ok-button-props="{ disabled: !accepted || busy || blocked }"
        :cancel-button-props="{ disabled: busy }" @ok="$emit('confirm')">
        <label class="booking-terms">
            <input v-model="accepted" type="checkbox" required :disabled="busy" />
            <span>
                I have read and agree to the <a href="/terms-of-service" target="_blank" rel="noopener noreferrer">Terms of Service</a>,
                including the <a href="/terms-of-service#refund-policy" target="_blank" rel="noopener noreferrer">Non-Refundable Policy</a>:
                all ticket sales are final and non-refundable in the event of customer-initiated cancellation.
                A full refund will only be issued if the event is cancelled by the organizer.
                Please double-check your email address before checkout; the organizer is not responsible for non-delivery or unauthorized access caused by an incorrect email address provided by the buyer.
            </span>
        </label>
    </a-modal>
</template>

<style scoped lang="scss">
.booking-terms {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    margin: 16px 0 8px;
    font-size: 14px;
    line-height: 1.5;
    text-align: left;

    input { flex: none; margin-top: 4px; }
    a { text-decoration: underline; }
}
</style>