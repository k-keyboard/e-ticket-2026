<script setup lang="ts">
import { ArrowRightOutlined, LockOutlined } from '@ant-design/icons-vue'

const props = defineProps<{
    price: number | string
    currency?: string
    stock: number
    actionLabel: string
    disabled?: boolean
    loading?: boolean
    secure?: boolean
}>()
defineEmits<{ action: [] }>()
const priceText = computed(() => Number(props.price).toLocaleString('en', { maximumFractionDigits: 2 }))
</script>

<template>
    <div class="ticket-offer">
        <div class="price-display">
            <span class="price-label">INVESTMENT IN TRADITION</span>
            <div class="price-value">
                <span class="currency">{{ currency?.toUpperCase() }}</span>
                <span class="amount">{{ priceText }}</span>
            </div>
        </div>
        <p v-if="stock <= 5" class="stock-warning" role="status">
            {{ stock <= 0 ? 'SOLD OUT' : `Only ${stock} lanterns remaining` }}
        </p>
        <slot />
        <a-button type="primary" class="lanna-checkout-btn" :disabled="disabled || stock <= 0" :loading="loading" @click="$emit('action')">
            {{ loading ? 'PROCESSING...' : actionLabel }} <ArrowRightOutlined v-if="!loading" />
        </a-button>
        <div v-if="secure" class="secure-badge"><LockOutlined /> Secured by Stripe</div>
    </div>
</template>

<style scoped lang="scss">
.ticket-offer { width: 100%; display: flex; flex-direction: column; align-items: center; }
.price-display { margin: 24px auto 32px; text-align: center; position: relative; max-width: 100%; }
.price-display::before, .price-display::after {
    content: ''; position: absolute; top: 55%; width: min(80px, 18%); height: 1px;
    background: linear-gradient(to right, transparent, $color-gold);
}
.price-display::before { left: 0; }
.price-display::after { right: 0; transform: rotate(180deg); }
.price-label { font-size: 14px; letter-spacing: 5px; color: $color-gold; font-weight: 700; opacity: .9; }
.price-value { display: flex; align-items: baseline; justify-content: center; flex-wrap: wrap; gap: 12px; margin-top: 8px; }
.currency { font-size: 2rem; font-weight: 600; color: $color-gold; }
.amount {
    font-size: clamp(2.75rem, 12vw, 6rem); font-weight: 900; line-height: 1;
    overflow-wrap: anywhere; max-width: 100%; color: #fff;
    text-shadow: 0 0 10px rgba($color-gold, .5), 0 0 30px rgba($color-gold, .3), 0 10px 20px rgba(0, 0, 0, .4);
    background: linear-gradient(to bottom, #fff 20%, $color-gold 100%);
    background-clip: text; -webkit-text-fill-color: transparent;
}
.stock-warning {
    margin: 12px 0 20px; font-size: 14px; letter-spacing: 1px; color: #ef4444; font-weight: 700;
    background: rgba(#ef4444, .15); padding: 4px 16px; border-radius: 20px;
    border: 1px solid rgba(#ef4444, .3); box-shadow: 0 0 15px rgba(#ef4444, .2);
}
.lanna-checkout-btn {
    width: 100%; max-width: 400px; min-height: 60px; height: auto; padding: 12px 16px;
    display: inline-flex; justify-content: center; align-items: center; gap: 12px;
    background: $color-night; border: 2px solid $color-gold; color: $color-gold;
    border-radius: 12px; font-size: 1.1rem; font-weight: 900; letter-spacing: 2px;
    box-shadow: 0 8px 25px rgba(0, 0, 0, .4);
}
.lanna-checkout-btn:not(:disabled):hover {
    background: $color-gold; border-color: $color-gold; color: $color-night; transform: translateY(-3px);
}
.lanna-checkout-btn:disabled { background: $color-night; border-color: #64748b; color: #cbd5e1; box-shadow: none; }
.secure-badge {
    margin-top: 16px; font-size: 12px; color: rgba(#fff, .5);
    display: flex; align-items: center; gap: 6px; letter-spacing: 1px;
}
@media (max-width: 576px) {
    .lanna-checkout-btn { min-height: 55px; font-size: .95rem; }
    .currency { font-size: 1.45rem; }
    .amount { max-width: calc(100% - 12px); }
}
</style>