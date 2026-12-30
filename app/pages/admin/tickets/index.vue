<script setup>
import { RefreshCw, RotateCw, Pencil, Plus, Minus, Tags, Trash2, CircleAlert } from 'lucide-vue-next'
import { message, Modal } from 'ant-design-vue'
import { formatEventDates } from '#shared/eventEdition'

// 1. Setup Layout & Meta
definePageMeta({ layout: 'admin' })
useHead({ title: 'จัดการตั๋ว | Lanna Admin' })

const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const adminHeaders = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const isArchived = (ticket) => Boolean(ticket.stripe_missing_at || ticket.deleted_at)
const canDelete = (ticket) => Boolean(ticket.stripe_missing_at && !ticket.deleted_at && !ticket.has_issued_tickets)

// 2. Data Fetching
const {
    data: tickets,
    pending,
    error: catalogError,
    refresh,
} = await useFetch('/api/tickets', {
    headers: adminHeaders,
    $fetch: sessionFetch,
})

// 3. States
const syncing = ref(false)
const isStockModalOpen = ref(false)
const stockLoading = ref(false)
const selectedTicket = ref(null)
const inclusionTicket = ref(null)
const stockInput = ref('')

// 4. Computed: คำนวณสต็อก
const finalStock = computed(() => {
    if (!/^\d+$/.test(stockInput.value)) return null
    const quantity = Number(stockInput.value)
    return Number.isSafeInteger(quantity) ? quantity : null
})
const stockAdjustment = computed(() => selectedTicket.value && finalStock.value !== null
    ? finalStock.value - selectedTicket.value.stock_quantity
    : 0)

const stepStock = (step) => {
    if (stockLoading.value || finalStock.value === null) return
    const quantity = finalStock.value + step
    if (Number.isSafeInteger(quantity) && quantity >= 0) stockInput.value = String(quantity)
}

// 5. Functions
const handleSync = async () => {
    syncing.value = true
    try {
        await sessionFetch('/api/tickets/sync', { method: 'POST', headers: adminHeaders.value })
        message.success('ซิงค์ข้อมูลสำเร็จ')
        refresh()
    } catch (e) {
        message.error('ไม่สามารถซิงค์ข้อมูลได้')
    } finally {
        syncing.value = false
    }
}

const handleDelete = (id) => {
    Modal.confirm({
        title: 'ยืนยันการลบทิ้ง?',
        icon: h(CircleAlert, { style: 'color: #ff4d4f' }),
        content: 'แพ็กเกจนี้ไม่พร้อมขายใน Stripe และยังไม่เคยออกตั๋ว ระบบจะซ่อนจากรายการจัดการโดยไม่ลบข้อมูลจริง',
        okText: 'ยืนยันการลบ',
        okType: 'danger',
        centered: true,
        onOk: async () => {
            try {
                await sessionFetch(`/api/tickets/${id}`, { method: 'DELETE', headers: adminHeaders.value })
                message.success('ลบเรียบร้อยแล้ว')
                refresh()
            } catch (e) {
                message.error(e?.statusCode === 409 ? 'ลบไม่ได้: สถานะแพ็กเกจเปลี่ยนหรือมีการออกตั๋วแล้ว' : 'ลบไม่สำเร็จ')
                refresh()
            }
        },
    })
}

const openStockModal = (record) => {
    if (isArchived(record)) return
    selectedTicket.value = { ...record }
    stockInput.value = String(record.stock_quantity)
    isStockModalOpen.value = true
}

const handleSaveStock = async () => {
    if (!selectedTicket.value || finalStock.value === null || stockLoading.value) return
    stockLoading.value = true
    try {
        await sessionFetch(`/api/tickets/${selectedTicket.value.id}`, {
            method: 'PATCH',
            headers: adminHeaders.value,
            body: {
                stock_quantity: finalStock.value,
            },
        })
        message.success(`อัปเดตสต็อกเรียบร้อย`)
        isStockModalOpen.value = false
        refresh()
    } catch (e) {
        message.error('อัปเดตล้มเหลว')
    } finally {
        stockLoading.value = false
    }
}

const statusSaving = ref(false)
const toggleStatus = async (record, checked) => {
    statusSaving.value = true
    const newStatus = checked ? 'active' : 'suspended'
    try {
        await sessionFetch(`/api/tickets/${record.id}`, {
            method: 'PATCH',
            headers: adminHeaders.value,
            body: { is_active: newStatus },
        })
        record.is_active = newStatus
        if (checked) for (const ticket of tickets.value || []) {
            if (ticket.id !== record.id && ticket.is_active === 'active') ticket.is_active = 'suspended'
        }
        await refresh()
    } finally {
        statusSaving.value = false
    }
}

// 9. Search & Table Columns (ซ่อนบางคอลัมน์ในจอเล็ก)
const searchText = ref('')
const filteredTickets = computed(() => {
    const term = searchText.value.trim().toLowerCase()
    if (!term) return tickets.value || []
    return (tickets.value || []).filter(item =>
        item.name?.toLowerCase().includes(term) ||
        item.ticket_type?.toLowerCase().includes(term) ||
        String(item.id).includes(term)
    )
})
const columns = [
    { title: 'ชื่อตั๋ว', key: 'name' },
    { title: 'ราคา', key: 'price', width: 120 },
    { title: 'สต็อก', key: 'stock', width: 100, align: 'center' },
    { title: 'สถานะ', key: 'status', width: 100, align: 'center' },
    { title: 'จัดการ', key: 'action', width: 170, align: 'center', responsive: ['md'] }, // ซ่อนในมือถือเพราะใส่ในการ์ดแทนได้
]
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text">
                    <Tags class="icon-gold" /> จัดการตั๋ว
                </a-typography-title>
                <a-typography-text type="secondary" class="sub-title">
                    การซิงค์จะรักษาสต็อกเดิมและเก็บประวัติตั๋วที่ออกแล้ว
                </a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" aria-label="รีเฟรชข้อมูล" @click="refresh" :loading="pending">
                    <template #icon><RotateCw /></template>
                </a-button>
                <a-button type="primary" :loading="syncing" @click="handleSync" class="admin-btn-sync">
                    <template #icon><RefreshCw /></template> ซิงค์ Stripe
                </a-button>
            </a-space>
        </div>

        <a-row :gutter="[16, 16]" style="margin-bottom: 24px">
            <a-col :xs="24" :md="12" :lg="8">
                <a-input-search
                    v-model:value="searchText"
                    placeholder="ค้นหาชื่อตั๋ว หรือประเภท..."
                    size="large"
                    enter-button
                    allow-clear
                />
            </a-col>
        </a-row>

        <a-alert v-if="catalogError" type="error" show-icon message="โหลดรายการแพ็กเกจไม่สำเร็จ" />
        <a-card :bordered="false" class="shadow-sm desktop-only">
            <a-table :columns="columns" :data-source="filteredTickets" :loading="pending" :scroll="{ x: 760 }" row-key="id">
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'name'">
                        <a-space>
                            <a-typography-text
                                :strong="!isArchived(record)"
                                :type="isArchived(record) ? 'secondary' : ''"
                            >
                                {{ record.name }}
                            </a-typography-text>
                            <a-tag v-if="isArchived(record)" color="orange">{{ record.has_issued_tickets ? 'เก็บถาวร' : 'ไม่พร้อมขายใน Stripe' }}</a-tag>
                        </a-space>
                        <div class="ticket-binding-info">
                            <template v-if="record.bound_event_name"><div>{{ record.bound_event_name }} — {{ record.bound_event_year }}</div><div>{{ formatEventDates(record.bound_event_starts_on, record.bound_event_ends_on) }}</div><div>ประเภท: {{ record.ticket_type || 'ยังไม่ระบุ' }}</div></template>
                            <a-tag v-else color="orange">{{ record.event_edition_id ? 'ไม่พบข้อมูลงานที่ผูก' : 'ยังไม่ได้ผูกกับงาน' }}</a-tag>
                        </div>
                    </template>

                    <template v-else-if="column.key === 'price'">
                        <a-typography-text strong>{{ record.price.toLocaleString() }}</a-typography-text>
                        <small style="margin-left: 4px">{{ record.currency.toUpperCase() }}</small>
                    </template>

                    <template v-else-if="column.key === 'stock'">
                        <a-button
                            type="dashed"
                            block
                            :disabled="isArchived(record)"
                            @click="openStockModal(record)"
                            class="stock-btn"
                        >
                            <span :class="record.stock_quantity <= 5 ? 'text-danger' : 'text-success'">{{
                                record.stock_quantity
                            }}</span>
                            <Pencil v-if="!isArchived(record)" />
                        </a-button>
                    </template>

                    <template v-else-if="column.key === 'status'">
                        <AdminStatusSwitch :checked="!isArchived(record) && record.is_active === 'active'"
                            :name="record.name" on-label="เปิดขาย" off-label="ปิดขาย"
                            :note="record.is_active !== 'active' ? 'แพ็กเกจที่เปิดขายอยู่จะถูกปิดขายอัตโนมัติ' : undefined"
                            :disabled="isArchived(record) || statusSaving" :save="checked => toggleStatus(record, checked)" />
                    </template>

                    <template v-else-if="column.key === 'action'">
                        <a-button v-if="canDelete(record)" size="small" danger @click="handleDelete(record.id)">ลบจากรายการ</a-button>
                        <a-button v-else-if="!isArchived(record)" size="small" @click="inclusionTicket = record"><Pencil /> แก้ไขรายละเอียดตั๋ว</a-button>
                        <span v-else>เก็บประวัติการออกตั๋ว</span>
                    </template>
                </template>
            </a-table>
        </a-card>

        <div class="mobile-only">
            <a-list :loading="pending" :data-source="filteredTickets">
                <template #renderItem="{ item }">
                    <a-card class="mobile-ticket-card" :class="{ 'mismatch-card': isArchived(item) }">
                        <div class="card-header">
                            <a-typography-text strong>{{ item.name }}</a-typography-text>
                            <AdminStatusSwitch :checked="!isArchived(item) && item.is_active === 'active'"
                                :name="item.name" on-label="เปิดขาย" off-label="ปิดขาย"
                                :note="item.is_active !== 'active' ? 'แพ็กเกจที่เปิดขายอยู่จะถูกปิดขายอัตโนมัติ' : undefined"
                                :disabled="isArchived(item) || statusSaving" :save="checked => toggleStatus(item, checked)" />
                        </div>

                        <div class="card-body">
                            <a-tag v-if="isArchived(item)" color="orange">{{ item.has_issued_tickets ? 'เก็บถาวร' : 'ไม่พร้อมขายใน Stripe' }}</a-tag>
                            <div class="ticket-binding-info">
                                <template v-if="item.bound_event_name"><div>{{ item.bound_event_name }} — {{ item.bound_event_year }}</div><div>{{ formatEventDates(item.bound_event_starts_on, item.bound_event_ends_on) }}</div><div>ประเภท: {{ item.ticket_type || 'ยังไม่ระบุ' }}</div></template>
                                <a-tag v-else color="orange">{{ item.event_edition_id ? 'ไม่พบข้อมูลงานที่ผูก' : 'ยังไม่ได้ผูกกับงาน' }}</a-tag>
                            </div>
                            <div class="info-row">
                                <span class="label">ราคา:</span>
                                <span>{{ item.price.toLocaleString() }} {{ item.currency.toUpperCase() }}</span>
                            </div>
                            <div class="info-row">
                                <span class="label">สต็อก:</span>
                                <a-tag
                                    :color="item.stock_quantity <= 5 ? 'red' : 'green'"
                                    @click="openStockModal(item)"
                                >
                                    {{ item.stock_quantity }} รายการ <Pencil v-if="!isArchived(item)" />
                                </a-tag>
                            </div>
                        </div>

                        <div v-if="canDelete(item)" class="card-footer">
                            <a-button block danger size="small" @click="handleDelete(item.id)">
                                <Trash2 /> ลบจากรายการ
                            </a-button>
                        </div>
                        <div v-else-if="!isArchived(item)" class="card-footer">
                            <a-button block size="small" @click="inclusionTicket = item"><Pencil /> แก้ไขรายละเอียดตั๋ว</a-button>
                        </div>
                    </a-card>
                </template>
            </a-list>
        </div>

        <TicketInclusionsEditor v-if="inclusionTicket" :key="inclusionTicket.id" :ticket-id="inclusionTicket.id" :ticket-name="inclusionTicket.name" @close="inclusionTicket = null" />

        <a-modal v-model:open="isStockModalOpen" :closable="false" :footer="null" :width="400" centered>
            <div v-if="selectedTicket" class="stock-modal-content">
                <a-typography-title :level="4">ปรับปรุงสต็อก</a-typography-title>
                <a-typography-text type="secondary">{{ selectedTicket.name }}</a-typography-text>

                <div class="stock-field">
                    <label for="ticket-stock-input">จำนวนสต็อกใหม่</label>
                    <div class="stock-controls">
                        <a-button shape="circle" size="large" aria-label="ลดสต็อกหนึ่งใบ" :disabled="stockLoading || finalStock === null || finalStock === 0" @click="stepStock(-1)">
                            <template #icon><Minus /></template>
                        </a-button>

                        <a-input
                            id="ticket-stock-input"
                            v-model:value="stockInput"
                            class="stock-input"
                            inputmode="numeric"
                            :disabled="stockLoading"
                            :status="finalStock === null ? 'error' : undefined"
                            :aria-invalid="finalStock === null"
                            :aria-describedby="finalStock === null ? 'ticket-stock-error' : undefined"
                        />

                        <a-button shape="circle" size="large" aria-label="เพิ่มสต็อกหนึ่งใบ" :disabled="stockLoading || finalStock === null || finalStock === Number.MAX_SAFE_INTEGER" @click="stepStock(1)">
                            <template #icon><Plus /></template>
                        </a-button>
                    </div>

                    <div class="stock-feedback" aria-live="polite">
                        <div v-if="finalStock === null" id="ticket-stock-error" class="stock-error">
                            กรุณากรอกจำนวนเต็มตั้งแต่ 0 ขึ้นไป
                        </div>
                        <div v-else-if="stockAdjustment !== 0" class="stock-adjustment">
                            ({{ stockAdjustment > 0 ? '+' : '' }}{{ stockAdjustment }})
                        </div>
                    </div>
                </div>

                <a-space direction="vertical" style="width: 100%" size="middle">
                    <a-button
                        type="primary"
                        block
                        size="large"
                        :loading="stockLoading"
                        :disabled="finalStock === null"
                        @click="handleSaveStock"
                    >
                        ยืนยันการเปลี่ยนสต็อก
                    </a-button>
                    <a-button block @click="isStockModalOpen = false">ยกเลิก</a-button>
                </a-space>
            </div>
        </a-modal>
    </div>
</template>

<style scoped>
.stock-modal-content { padding: clamp(8px, 4vw, 20px); text-align: center; }
.stock-field { margin: 24px 0 12px; }
.stock-field label { display: block; margin-bottom: 4px; font-size: 12px; }
.stock-controls { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: clamp(8px, 3vw, 20px); }
.stock-input { min-width: 0; height: 40px; text-align: center; font-size: 24px; font-weight: bold; }
.stock-feedback { box-sizing: border-box; min-height: 44px; padding-top: 4px; font-size: 14px; line-height: 20px; overflow-wrap: anywhere; }
.stock-error { color: #fca5a5; }
.stock-adjustment { color: #fef3c7; }
.ticket-binding-info { margin: 8px 0; font-size: 12px; color: #595959; overflow-wrap: anywhere; }
/* Layout Styles */
.admin-container {
    padding: 24px;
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

/* Responsive Logic */
.mobile-only {
    display: none;
}

@media (max-width: 768px) {
    .admin-container {
        padding: 12px;
    }
    .header-wrapper {
        flex-direction: column;
    }
    .header-actions {
        width: 100%;
        justify-content: space-between;
    }
    .desktop-only {
        display: none;
    }
    .mobile-only {
        display: block;
    }
    .sub-title {
        display: block;
        font-size: 12px;
        margin-bottom: 8px;
    }
}

/* Mobile Card Custom Design */
.mobile-ticket-card {
    margin-bottom: 12px;
    border-radius: 8px;
    border: 1px solid #f0f0f0;
}
.mismatch-card {
    border-left: 4px solid #ff4d4f;
}
.card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
}
.info-row {
    display: flex;
    justify-content: space-between;
    margin-bottom: 8px;
}
.label {
    color: #8c8c8c;
}

/* Common Styles */
.shadow-sm {
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.gold-btn {
    background-color: #001529;
    border: none;
}
.text-danger {
    color: #ff4d4f;
    font-weight: bold;
    font-size: 16px;
}
.text-success {
    color: #52c41a;
    font-weight: bold;
    font-size: 16px;
}
.stock-btn {
    height: auto;
    padding: 4px 0;
}
</style>
