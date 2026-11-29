<script setup>
import { CheckCircleOutlined, ClockCircleOutlined } from '@ant-design/icons-vue'
import { describePurchasedEvent } from '#shared/eventEdition'

const props = defineProps({
    // รับข้อมูลตั๋วรายใบ
    ticket: {
        type: Object,
        required: true,
    },
    // รับข้อมูล Order (สำหรับดึงวันที่ หรือ ID)
    order: {
        type: Object,
        required: true,
    },
})

const emit = defineEmits(['onClick'])
const eventDetails = computed(() => describePurchasedEvent(props.ticket))

const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-EN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    })
}

const handleUseTicket = () => {
    emit('onClick', {
        ...props.ticket,
        order_id: props.order.id,
    })
}
</script>

<template>
    <div class="user-ticket-wrapper">
        <div class="ticket-container" :class="{ 'is-used': ticket.is_used === 1 }">
            <div class="ticket-info">
                <div class="lanna-badge">YI PENG<span v-if="eventDetails.year"> {{ eventDetails.year }}</span></div>
                <p class="event-details">{{ eventDetails.name }} · {{ eventDetails.dates }}</p>
                <h3 class="ticket-title">{{ ticket.ticket_name }}</h3>
                <p class="ticket-desc">{{ ticket.ticket_description }}</p>

                <div class="ticket-meta">
                    <div class="meta-item">
                        <span class="label">PURCHASED ON</span>
                        <span class="value">{{ formatDate(order.created_at) }}</span>
                    </div>
                    <div class="meta-item">
                        <span class="label">ORDER ID</span>
                        <span class="value">#{{ order.id }}</span>
                    </div>
                </div>

                <div class="usage-status">
                    <div v-if="ticket.is_used === 1" class="status used"><CheckCircleOutlined /> USED</div>
                    <div v-else class="status pending"><ClockCircleOutlined /> READY TO USE</div>
                </div>
            </div>

            <div class="ticket-divider">
                <div class="arc top"></div>
                <div class="line"></div>
                <div class="arc bottom"></div>
            </div>

            <div class="ticket-qr-zone">
                <div class="stamp-display">
                    <img v-if="ticket?.image" :src="ticket.image" class="stamp-img" />
                    <img v-else-if="ticket.is_used === 0" src="/moon.png" class="stamp-img" />
                    <img v-else src="/moon-dark.png" class="stamp-img" />
                </div>
                <div class="ticket-code">
                    {{ ticket.is_used === 1 ? ticket.ticket_code : '••-•-••••••••' }}
                </div>
                <button class="btn-use" :disabled="ticket.is_used === 1" @click="handleUseTicket">
                    {{ ticket.is_used === 1 ? 'ALREADY USED' : 'TAP TO USE' }}
                </button>
            </div>
        </div>
    </div>
</template>

<style lang="scss" scoped>
$gold: #d4af37;
$night: #020617;


.user-ticket-wrapper {
    margin-bottom: 24px;
    filter: drop-shadow(0 10px 15px rgba(0, 0, 0, 0.3));
}

.ticket-container {
    display: flex;
    background: #fff;
    border-radius: 16px;
    min-height: 200px;
    overflow: hidden;
    position: relative;
    background: linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%);

    &.is-used {
        filter: grayscale(0.8);
        opacity: 0.8;
        cursor: not-allowed;
    }
}

.ticket-info {
    flex: 1;
    min-width: 0;
    padding: 24px;
    display: flex;
    flex-direction: column;
    position: relative;
    isolation: isolate;
    &::before {
        position: absolute;
        content: '';
        width: 100%;
        height: 100%;
        left: 0;
        top: 0;
        z-index: -1;
        pointer-events: none;
        background: linear-gradient($color-night-op, $color-gold-op), url('../assets//images/bg-ticket.png');
        background-position: center;
        background-size: cover;
        background-repeat: no-repeat;
        opacity: 30%;
    }
    .event-details {
        position: relative;
        color: #334155;
        font-size: 13px;
        line-height: 1.6;
        margin: 10px 0;
        overflow-wrap: anywhere;
    }

    .lanna-badge {
        display: inline-block;
        font-size: 11px;
        font-weight: 800;
        color: $gold;
        background: rgba($night, 0.75);
        border: 1.5px solid rgba($gold, 0.6);
        backdrop-filter: blur(8px);
        padding: 3px 12px;
        border-radius: 6px;
        width: fit-content;
        margin-bottom: 12px;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3), inset 0 0 5px rgba($gold, 0.2);
        letter-spacing: 1.5px; 
        text-transform: uppercase;
    }

    .ticket-title {
        font-size: 1.4rem;
        font-weight: 800;
        color: $night;
        margin-bottom: 4px;
    }

    .ticket-desc {
        color: #64748b;
        font-size: 0.9rem;
        margin-bottom: 16px;
    }

    .ticket-meta {
        display: flex;
        gap: 24px;
        margin-top: auto;

        .meta-item {
            .label {
                font-size: 10px;
                color: #94a3b8;
                font-weight: 700;
                display: block;
            }
            .value {
                font-size: 13px;
                color: $night;
                font-weight: 600;
            }
        }
    }
}

.usage-status {
    margin-top: 15px;
    .status {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 800;
        font-size: 12px;
        &.used {
            color: #ef4444;
        }
        &.pending {
            color: #10b981;
        }
    }
}

.ticket-divider {
    width: 20px;
    position: relative;
    background: transparent;
    display: flex;
    flex-direction: column;
    align-items: center;

    .line {
        flex: 1;
        width: 2px;
        border-left: 2px dashed #e2e8f0;
    }

    .arc {
        width: 20px;
        height: 10px;
        background: $night;
        position: absolute;
        &.top {
            top: -1px;
            border-radius: 0 0 10px 10px;
        }
        &.bottom {
            bottom: -1px;
            border-radius: 10px 10px 0 0;
        }
    }
}

.ticket-qr-zone {
    width: 180px;
    background: rgba($gold, 0.05);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px;
    border-left: 1px solid rgba($gold, 0.1);

    .stamp-display {
        width: 90px;
        height: 90px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 12px;
        position: relative;

        .stamp-img {
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.1));
        }

        .used-overlay {
            position: absolute;
            inset: 0;
            background: rgba(239, 68, 68, 0.9);
            color: #fff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 900;
            font-size: 1.2rem;
            transform: rotate(-20deg);
            border-radius: 50%;
            border: 4px double #fff;
        }
    }

    .ticket-code {
        font-family: 'Courier New', Courier, monospace;
        font-size: 12px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 12px;
        background: rgba(0, 0, 0, 0.05);
        padding: 4px 8px;
        border-radius: 4px;
    }

    .btn-use {
        width: 100%;
        padding: 10px;
        background: $night;
        color: $gold;
        border: none;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.2s;

        &:hover:not(:disabled) {
            background: $gold;
            color: $night;
            transform: scale(1.05);
        }
        &:disabled {
            background: #cbd5e1;
            color: #94a3b8;
            cursor: not-allowed;
        }
    }
}

@media (max-width: 640px) {
    .ticket-container {
        flex-direction: column;
    }
    .ticket-divider {
        width: 100%;
        height: 20px;
        flex-direction: row;
        .line {
            width: 100%;
            height: 2px;
            border-left: none;
            border-top: 2px dashed #e2e8f0;
        }
        .arc {
            width: 10px;
            height: 20px;
            &.top {
                left: -1px;
                top: unset;
                border-radius: 0 10px 10px 0;
            }
            &.bottom {
                right: -1px;
                bottom: unset;
                border-radius: 10px 0 0 10px;
            }
        }
    }
    .ticket-qr-zone {
        width: 100%;
        border-left: none;
        border-top: 1px solid rgba($gold, 0.1);
    }
}
</style>
