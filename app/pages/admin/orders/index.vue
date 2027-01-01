<script setup>
import { Mail, RotateCw, Clock, User, FileText, FileSpreadsheet } from 'lucide-vue-next'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { orderPaymentMethodLabel } from '~/utils/orderPaymentMethod'
import { orderPaymentAmountLabel } from '~/utils/orderPaymentAmount'

// 1. Setup Meta & Layout
definePageMeta({ layout: 'admin' })
useHead({ title: 'จัดการคำสั่งซื้อ | Yi Peng Admin' })

// 2. Data Fetching
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: `Bearer ${auth.token}` }))
const { data: response, pending, refresh } = await useFetch('/api/orders', { headers, $fetch: sessionFetch })
const orders = computed(() => response.value?.data || [])

// 3. States
const searchText = ref('')
const loadingIds = ref(new Set())
const exportModalOpen = ref(false)
const exportPaymentStatus = ref(undefined)
const exportExtraQuery = computed(() => ({
    status: exportPaymentStatus.value || undefined,
}))

// 4. Search Logic
const filteredOrders = computed(() => {
    if (!searchText.value) return orders.value
    const term = searchText.value.toLowerCase()
    return orders.value.filter(
        (order) =>
            order.customer_name?.toLowerCase().includes(term) ||
            order.customer_email?.toLowerCase().includes(term) ||
            order.ticket_code?.toLowerCase().includes(term)
    )
})

// 5. Resend Email Function
const handleResend = async (orderId) => {
    loadingIds.value.add(orderId)
    try {
        await sessionFetch('/api/orders/resend', {
            headers: headers.value,
            method: 'POST',
            body: { orderId },
        })
        message.success('ส่งอีเมลตั๋วให้ลูกค้าใหม่เรียบร้อยแล้ว')
    } catch (error) {
        message.error('ไม่สามารถส่งอีเมลได้')
    } finally {
        loadingIds.value.delete(orderId)
    }
}

// 6. Table Columns Config
const columns = [
    { title: 'วันที่สั่งซื้อ', key: 'date', width: 180 },
    { title: 'รหัสตั๋ว', key: 'code' },
    { title: 'ข้อมูลลูกค้า', key: 'customer' },
    { title: 'ประเภทตั๋ว', dataIndex: 'ticket_type', key: 'type' },
    { title: 'ช่องทางชำระเงิน', key: 'payment', width: 160 },
    { title: 'ยอดชำระ', key: 'total_amount', width: 136, align: 'right' },
    { title: 'ค่าธรรมเนียม Stripe', key: 'fee_minor', width: 176, align: 'right' },
    { title: 'ยอดสุทธิหลังค่าธรรมเนียม', key: 'net_minor', width: 208, align: 'right' },
    { title: 'สถานะ', key: 'status', width: 150, align: 'center' },
    { title: 'จัดการ', key: 'action', width: 84, align: 'center', fixed: 'right' },
]

const onSearch = (val) => {
    searchText.value = val
}
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text">
                    <FileText class="icon-gold" /> จัดการคำสั่งซื้อ
                </a-typography-title>
                <a-typography-text type="secondary" class="sub-title">
                    ตรวจสอบประวัติการชำระเงินและจัดการส่งตั๋วซ้ำ
                </a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" @click="exportModalOpen = true">
                    <template #icon><FileSpreadsheet /></template> ส่งออก Excel
                </a-button>
                <a-button class="admin-btn-reload" aria-label="รีเฟรชข้อมูล" @click="refresh" :loading="pending">
                    <template #icon><RotateCw /></template>
                </a-button>
            </a-space>
        </div>

        <a-row :gutter="[16, 16]" style="margin-bottom: 24px">
            <a-col :xs="24" :md="12" :lg="8">
                <a-input-search
                    v-model:value="searchText"
                    placeholder="ค้นหาชื่อ, อีเมล, หรือรหัสตั๋ว..."
                    size="large"
                    enter-button
                    @search="onSearch"
                />
            </a-col>
        </a-row>

        <a-card :bordered="false" class="shadow-sm orders-table-card">
            <p class="payment-note">
                ยอดเงินแสดงต่อคำสั่งซื้อ หากมีหลายใบ ยอดเดียวกันจะแสดงซ้ำในแต่ละแถว
                เครื่องหมาย — หมายถึงยังไม่ชำระหรือไม่มีข้อมูล
            </p>
            <a-table
                :columns="columns"
                :data-source="filteredOrders"
                :loading="pending"
                :scroll="{ x: 'max-content' }"
                row-key="ticket_code"
                :pagination="{
                    pageSize: 10,
                    showTotal: (total) => `ทั้งหมด ${total} รายการ`,
                    showSizeChanger: true,
                }"
            >
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'date'">
                        <a-typography-text type="secondary">
                            <Clock style="margin-right: 8px; opacity: 0.45" />
                            {{ dayjs(record.created_at).format('DD/MM/YYYY HH:mm') }}
                        </a-typography-text>
                    </template>

                    <template v-else-if="column.key === 'code'">
                        <a-tag color="gold" class="code-tag">
                            {{ record.ticket_code }}
                        </a-tag>
                    </template>

                    <template v-else-if="column.key === 'customer'">
                        <a-space direction="vertical" :size="0">
                            <a-typography-text strong>
                                <User style="margin-right: 4px; color: #bfbfbf" />
                                {{ record.customer_name }}
                            </a-typography-text>
                            <a-typography-text type="secondary" class="email-text">
                                {{ record.customer_email }}
                            </a-typography-text>
                        </a-space>
                    </template>

                    <template v-else-if="column.key === 'payment'">
                        {{ orderPaymentMethodLabel(record) }}
                    </template>

                    <template v-else-if="['total_amount', 'fee_minor', 'net_minor'].includes(column.key)">
                        <span class="payment-amount" :class="{ 'payment-net': column.key === 'net_minor' }">
                            {{ orderPaymentAmountLabel(record, column.key) }}
                        </span>
                    </template>

                    <template v-else-if="column.key === 'status'">
                        <a-badge v-if="record.is_used" status="error" text="ใช้งานแล้ว" />
                        <a-badge v-else status="success" text="ยังไม่ใช้งาน" />
                    </template>

                    <template v-else-if="column.key === 'action'">
                        <a-tooltip title="ส่งตั๋วไปยังอีเมล">
                            <a-button
                                type="primary"
                                shape="circle"
                                class="gold-btn"
                                aria-label="ส่งอีเมลตั๋วซ้ำ"
                                :loading="loadingIds.has(record.id)"
                                @click="handleResend(record.id)"
                            >
                                <template #icon><Mail /></template>
                            </a-button>
                        </a-tooltip>
                    </template>
                </template>
            </a-table>
        </a-card>

        <AdminExportXlsxModal
            v-model:open="exportModalOpen"
            title="ส่งออกรายงานคำสั่งซื้อ (.xlsx)"
            endpoint="/api/admin/orders/export"
            fallback-filename="orders_export.xlsx"
            default-preset="30d"
            search-label="กรองตามคำค้นหาปัจจุบัน"
            :search-value="searchText"
            :extra-query="exportExtraQuery"
        >
            <template #filters>
                <a-form-item label="สถานะการชำระเงิน" style="margin-bottom: 0">
                    <a-select
                        v-model:value="exportPaymentStatus"
                        allow-clear
                        placeholder="ทั้งหมด"
                        :options="[
                            { value: 'paid', label: 'ชำระแล้ว' },
                            { value: 'pending', label: 'รอชำระ' },
                            { value: 'failed', label: 'ล้มเหลว' },
                            { value: 'expired', label: 'หมดอายุ' },
                        ]"
                    />
                </a-form-item>
            </template>
        </AdminExportXlsxModal>
    </div>
</template>

<style scoped>
/* Common Layout */
.admin-container {
    padding: 24px;
    min-width: 0;
}
.header-wrapper {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;
    gap: 16px;
}
.icon-gold {
    margin-right: 12px;
    color: #d4af37;
}
.shadow-sm {
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
    border: 1px solid #f0f0f0;
}

/* Table Elements */
.code-tag {
    font-family: monospace;
    font-weight: bold;
    padding: 0 8px;
    white-space: nowrap;
}
.email-text {
    font-size: 12px;
    margin-left: 20px;
}
.payment-note {
    color: #595959;
    font-size: 13px;
    margin: 0 0 12px;
}
.payment-amount {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
.payment-net {
    font-weight: 600;
}

/* Buttons */
.gold-btn {
    background-color: #d4af37;
    border-color: #d4af37;
}
.gold-btn:hover {
    background-color: #b8962d !important;
}

/* Responsive Logic */
@media (max-width: 768px) {
    .admin-container {
        padding: 16px;
    }
    .header-wrapper {
        flex-direction: column;
    }
    .orders-table-card :deep(.ant-card-body) {
        padding: 8px;
    }
    .sub-title {
        display: block;
        margin-bottom: 8px;
        font-size: 12px;
    }
}

/* Search Customization (Theme) */
:deep(.ant-input-search-button) {
    background-color: #001529 !important;
    border-color: #001529 !important;
}
:deep(.ant-input-search-button:hover) {
    background-color: #d4af37 !important;
    border-color: #d4af37 !important;
}
</style>
