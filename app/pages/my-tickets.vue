<script setup>
import { IdcardOutlined, LoadingOutlined } from '@ant-design/icons-vue'

definePageMeta({
    middleware: 'auth-user',
})

const authStore = useAuthStore()
const sessionFetch = useSessionFetch()

const {
    data: myTickets,
    pending,
    error: ticketsError,
    refresh,
} = await useFetch('/api/tickets/my-tickets', {
    $fetch: sessionFetch,
    headers: computed(() => ({ Authorization: `Bearer ${authStore.token}` })),
    watch: [() => authStore.token],
    immediate: !!authStore.token,
})

const hasTickets = computed(() => myTickets.value?.some(order => order.tickets?.length))

const passDialog = ref(null)
</script>

<template>
    <div class="ticket-page">
        <TicketPageHero label="YOUR FESTIVAL PASSAGE" title="Celestial" accent="Passes" />

        <main class="ticket-container">
            <div v-if="pending || !authStore.token" class="state-container" role="status">
                <a-spin :indicator="h(LoadingOutlined, { style: 'font-size: 45px; color: #d4af37' })" />
                <p class="mt-4 pulse-text">Reading the constellations...</p>
            </div>

            <div v-else-if="ticketsError" class="state-container">
                <a-alert type="error" show-icon message="Unable to load your tickets">
                    <template #action><a-button @click="refresh()">Try again</a-button></template>
                </a-alert>
            </div>
            <section v-else-if="!hasTickets" class="empty-card" aria-labelledby="empty-passes-title">
                <div class="empty-icon" aria-hidden="true"><IdcardOutlined /></div>
                <h2 id="empty-passes-title">No passes yet</h2>
                <p>Tickets linked to this account will appear here.</p>
                <a-button class="empty-action" @click="navigateTo('/tickets')">EXPLORE TICKETS</a-button>
                <p class="empty-help">Already bought a ticket? <NuxtLink to="/support">Contact support</NuxtLink> for help linking your order.</p>
            </section>

            <div v-else class="ticket-masonry">
                <template v-for="order in myTickets" :key="order.id">
                    <div v-for="ticket in order.tickets" :key="ticket.issued_ticket_id" class="masonry-item">
                        <ticket-card-my-order :ticket="ticket" :order="order" @on-click="passDialog?.open($event)" />
                    </div>
                </template>
            </div>
        </main>

        <footer class="ticket-footer">
            <div class="lanna-divider"></div>
            <p>Capturing the spirit of Lanna heritage through the lens.</p>
        </footer>

        <TicketPassDialog ref="passDialog" @used="refresh()" />
    </div>
</template>

<style lang="scss" scoped>

// ดึงตัวแปรและโครงสร้าง CSS จาก ticket มาใช้ทั้งหมด
.ticket-page {
    background: $color-night-blue;
    min-height: 100vh;
    color: #fff;
    padding-bottom: 60px;
}

.state-container { text-align: center; }
.empty-card {
    max-width: 560px; margin: 0 auto; padding: clamp(24px, 6vw, 44px);
    text-align: center; border: 1px solid rgba($color-gold, .28); border-radius: 24px;
    background: linear-gradient(145deg, rgba($color-gold, .08), rgba(#fff, .025));
    box-shadow: 0 16px 40px rgba(#020617, .35);
    h2 { color: #fff; font-size: clamp(1.6rem, 4vw, 2.1rem); margin: 16px 0 8px; }
    p { color: #cbd5e1; margin: 0; }
    .empty-help { margin-top: 18px; }
    .empty-help a { color: $color-gold; text-decoration: underline; text-underline-offset: 3px; }
}
.empty-icon {
    display: grid; place-items: center; width: 60px; height: 60px; margin: auto;
    border: 1px solid rgba($color-gold, .4); border-radius: 50%;
    color: $color-gold; background: rgba($color-gold, .08); font-size: 25px;
}
.empty-action {
    margin-top: 24px; min-height: 44px; height: auto; white-space: normal;
    background: $color-night; color: $color-gold; border-color: $color-gold;
    font-weight: 800; letter-spacing: 1px;
    &:not(:disabled):hover { background: $color-gold; color: $color-night; border-color: $color-gold; }
}

// Grid Layout ของ ticket
.ticket-masonry {
    columns: 2;
    column-gap: 20px;
    .masonry-item {
        break-inside: avoid;
        margin-bottom: 20px;
    }
}

.ticket-container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 24px;
}

// --- DIVIDERS & FOOTER (จาก ticket) ---
.lanna-divider {
    height: 1px;
    width: 100%;
    background: linear-gradient(90deg, transparent, $color-gold, transparent);
    margin: 80px 0 30px;
    opacity: 0.3;
}
.ticket-footer {
    text-align: center;
    color: rgba(255, 255, 255, 0.4);
    font-size: 0.9rem;
    letter-spacing: 1px;
}

// --- TICKET CARD BOX CSS (โค้ดเดิมของคุณ 100%) ---
.ticket-card-box {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba($color-gold, 0.15);
    border-radius: 28px;
    padding: 35px;
    cursor: pointer;
    transition: all 0.4s cubic-bezier(0.165, 0.84, 0.44, 1);
    position: relative;
    overflow: hidden;

    &:hover:not(.is-redeemed) {
        border-color: $color-gold;
        transform: translateY(-10px);
        background: rgba(255, 255, 255, 0.06);
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
    }

    &.is-redeemed {
        opacity: 0.6;
        filter: grayscale(0.8);
        cursor: not-allowed;
        &::after {
            content: 'VOID';
            position: absolute;
            top: 20px;
            right: -30px;
            background: rgba(255, 255, 255, 0.1);
            padding: 5px 40px;
            transform: rotate(45deg);
            font-size: 0.6rem;
            color: #fff;
            letter-spacing: 2px;
        }
    }
}

.ticket-status-row {
    display: flex;
    margin-bottom: 20px;
}
.status-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px;
    border-radius: 50px;
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 1.5px;
    &.active {
        background: rgba($color-active, 0.15);
        color: $color-active;
        border: 1px solid rgba($color-active, 0.3);
        .status-dot.pulse {
            animation: statusPulse 2s infinite;
        }
    }
    &.redeemed {
        background: rgba(255, 255, 255, 0.05);
        color: rgba(255, 255, 255, 0.4);
        border: 1px solid rgba(255, 255, 255, 0.1);
    }
}
.ticket-title-text {
    font-family: 'Playfair Display', serif;
    font-size: 1.5rem;
    color: #fff;
    margin-bottom: 15px;
}
.ticket-meta-info {
    display: flex;
    gap: 15px;
    justify-content: center;
    font-size: 0.75rem;
    color: rgba(255, 255, 255, 0.4);
    margin-bottom: 20px;
}
.qr-preview-container {
    margin: 25px 0;
    .qr-placeholder {
        height: 150px;
        background: rgba(0, 0, 0, 0.4);
        border: 1px dashed rgba($color-gold, 0.3);
        border-radius: 24px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
    }
}

@keyframes statusPulse {
    0% {
        transform: scale(1);
        box-shadow: 0 0 0 0 rgba($color-active, 0.7);
    }
    70% {
        transform: scale(1.3);
        box-shadow: 0 0 0 8px rgba($color-active, 0);
    }
    100% {
        transform: scale(1);
        box-shadow: 0 0 0 0 rgba($color-active, 0);
    }
}

@media (max-width: 768px) {
    .ticket-masonry {
        columns: 1;
    }
}
</style>
