<script setup>
import { message } from 'ant-design-vue'
import { CalendarDays, Plus, RotateCw, Pencil, Link, Ban } from 'lucide-vue-next'
import { formatEventDates } from '#shared/eventEdition'
import { describeEventEditionError } from '#shared/eventEditionError'
import { newEventEditionForm, suggestedEventName } from '#shared/eventEditionForm'
import { describeTicketBindings } from '#shared/ticketBindings'

definePageMeta({ layout: 'admin' })
useHead({ title: 'ปีงานและวันที่เปิดขาย | Lanna Admin' })
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const { data, pending, error, refresh } = await useFetch('/api/admin/event-editions', { headers, $fetch: sessionFetch })
const loadErrorDescription = computed(() => describeEventEditionError(error.value))
const editions = computed(() => data.value?.editions || [])
const selectedEdition = computed(() => editions.value.find(edition => edition.id === data.value?.selected_id))
const ticketBindings = computed(() => describeTicketBindings(data.value?.tickets || [], editions.value))
const currentBinding = computed(() => ticketBindings.value.find(ticket => ticket.id === binding.ticket_id))
const bindingColumns = [
    { title: 'ตั๋ว', dataIndex: 'name', key: 'name' },
    { title: 'งานที่ผูก / วันจัดงาน', key: 'edition' },
    { title: 'ประเภทตั๋ว', dataIndex: 'ticket_type', key: 'type' },
    { title: 'สถานะการผูก', key: 'binding' },
]
const columns = [
    { title: 'ชื่องาน / ปีงาน', key: 'name' },
    { title: 'วันจัดงาน', key: 'dates', width: 260 },
    { title: 'สถานะ', key: 'status', width: 180 },
    { title: 'จัดการ', key: 'action', width: 220, align: 'center' },
]
const statusLabel = status => ({ draft: 'แบบร่าง', published: 'เผยแพร่แล้ว', closed: 'ปิดงาน' }[status] || status)
const open = ref(false)
const saving = ref(false)
const selecting = ref(false)
const editingId = ref(null)
const binding = reactive({ ticket_id: null, event_edition_id: null, ticket_type: 'standard' })
const bindingBusy = ref(false)
watch(() => binding.ticket_id, () => {
    binding.event_edition_id = currentBinding.value?.event_edition_id ?? null
    binding.ticket_type = currentBinding.value?.ticket_type || 'standard'
})
const statusBusyId = ref(null)
const togglePublished = async (edition, published) => {
    statusBusyId.value = edition.id
    try {
        const result = await sessionFetch(`/api/admin/event-editions/${edition.id}/status`, { method: 'PATCH', headers: headers.value, body: { published } })
        edition.status = result.status
        await refresh()
    } finally { statusBusyId.value = null }
}
const selectionOpen = ref(false)
const selectionTarget = ref(null)
const selectionTargetEdition = computed(() => editions.value.find(edition => edition.id === selectionTarget.value))
const requestSelection = id => {
    if (selecting.value) return
    selectionTarget.value = id
    selectionOpen.value = true
}
const bindTicket = async () => {
    bindingBusy.value = true
    try {
        await sessionFetch('/api/admin/event-editions/bind-ticket', { method: 'PUT', headers: headers.value, body: { ...binding } })
        await refresh()
        message.success('ผูกตั๋วกับงานแล้ว กรุณากำหนดสต็อกและเปิดตั๋วในหน้าจัดการตั๋ว')
    } catch (err) { message.error(err.data?.message || 'ผูกตั๋วไม่สำเร็จ') } finally { bindingBusy.value = false }
}
const form = reactive({ name: '', event_code: 'yi_peng_chiang_mai', event_year: null, starts_on: null, ends_on: null, status: 'draft' })
const automaticName = ref(false)
watch(() => form.event_year, year => {
    if (!editingId.value) form.name = suggestedEventName(form.name, year, automaticName.value)
}, { flush: 'sync' })
const disableEndDate = date => Boolean(form.starts_on && date.format('YYYY-MM-DD') < form.starts_on)
watch(() => form.starts_on, start => {
    if (start && form.ends_on && form.ends_on < start) form.ends_on = null
}, { flush: 'sync' })
const edit = (edition = null) => {
    automaticName.value = false
    editingId.value = edition?.id ?? null
    Object.assign(form, edition ? {
        name: edition.name, event_code: edition.event_code, event_year: edition.event_year,
        starts_on: edition.starts_on || null, ends_on: edition.ends_on || null, status: edition.status,
    } : newEventEditionForm())
    automaticName.value = !edition
    open.value = true
}
const save = async () => {
    saving.value = true
    try {
        await sessionFetch(editingId.value ? `/api/admin/event-editions/${editingId.value}` : '/api/admin/event-editions', {
            method: editingId.value ? 'PUT' : 'POST', headers: headers.value, body: { ...form },
        })
        open.value = false
        await Promise.all([refresh(), refreshNuxtData('selected-sales-event')])
        message.success('บันทึกข้อมูลงานแล้ว')
    } catch (err) { message.error(err.data?.message || 'บันทึกไม่สำเร็จ') } finally { saving.value = false }
}
const select = async (id) => {
    selecting.value = true
    try {
        await sessionFetch('/api/admin/event-editions/selection', { method: 'PUT', headers: headers.value, body: { event_edition_id: id } })
        await Promise.all([refresh(), refreshNuxtData('selected-sales-event')])
        message.success(id === null ? 'หยุดแสดงงานที่เปิดขายแล้ว' : 'เปลี่ยนงานที่แสดงและเปิดขายแล้ว')
        selectionOpen.value = false
    } catch (err) { message.error(err.data?.message || 'เปลี่ยนงานไม่สำเร็จ') } finally { selecting.value = false }
}
const searchText = ref('')
const filteredEditions = computed(() => {
    const term = searchText.value.trim().toLowerCase()
    if (!term) return editions.value || []
    return (editions.value || []).filter(item =>
        item.name?.toLowerCase().includes(term) ||
        item.event_code?.toLowerCase().includes(term) ||
        String(item.event_year).includes(term)
    )
})
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text"><CalendarDays class="icon-gold" /> ปีงานและวันจัดงาน</a-typography-title>
                <a-typography-text type="secondary" class="sub-title">กำหนดวันจัดงานแต่ละปี และเลือกปีที่เปิดขายได้เอง ไม่อิงปีปัจจุบัน</a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" aria-label="รีเฟรชข้อมูลงาน" :loading="pending" @click="refresh()"><template #icon><RotateCw /></template></a-button>
                <a-button type="primary" class="admin-btn-add" @click="edit()"><template #icon><Plus /></template> เพิ่มงานแต่ละปี</a-button>
            </a-space>
        </div>
        <a-row :gutter="[16, 16]" style="margin-bottom: 24px">
            <a-col :xs="24" :md="12" :lg="8">
                <a-input-search v-model:value="searchText" placeholder="ค้นหาชื่องาน, รหัส หรือปี..." size="large" enter-button allow-clear />
            </a-col>
        </a-row>
        <a-alert v-if="error" class="section-spacing" type="error" show-icon message="โหลดข้อมูลงานไม่สำเร็จ" :description="loadErrorDescription"><template #action><a-button size="small" @click="refresh()">ลองใหม่</a-button></template></a-alert>
        <a-card :bordered="false" class="shadow-sm section-spacing">
            <div class="sales-summary">
                <div>
                    <a-typography-text strong>งานที่แสดงและเปิดขาย</a-typography-text>
                    <p class="summary-description">{{ selectedEdition ? `${selectedEdition.name} — ${selectedEdition.event_year}` : 'ยังไม่ได้เลือกงานที่เปิดขาย' }}</p>
                    <a-typography-text v-if="selectedEdition" type="secondary">{{ formatEventDates(selectedEdition.starts_on, selectedEdition.ends_on) }} (Asia/Bangkok)</a-typography-text>
                </div>
                <a-button danger :disabled="!data?.selected_id || selecting" @click="requestSelection(null)"><template #icon><Ban /></template> หยุดเปิดขายทุกปี</a-button>
            </div>
        </a-card>
        <a-card :bordered="false" class="shadow-sm desktop-only section-spacing">
            <a-table :columns="columns" :data-source="filteredEditions" :loading="pending" :scroll="{ x: 900 }" row-key="id">
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'name'">
                        <a-space align="start"><CalendarDays class="row-icon" /><a-flex vertical>
                            <a-typography-text strong class="edition-name">{{ record.name }} — {{ record.event_year }}</a-typography-text>
                            <a-typography-text type="secondary" class="edition-code">{{ record.event_code }}</a-typography-text>
                        </a-flex></a-space>
                    </template>
                    <template v-else-if="column.key === 'dates'"><a-typography-text type="secondary">{{ formatEventDates(record.starts_on, record.ends_on) }}</a-typography-text></template>
                    <template v-else-if="column.key === 'status'">
                        <a-space direction="vertical" :size="4">
                            <a-tooltip :title="data?.selected_id === record.id ? 'กรุณาหยุดขายหรือเลือกงานอื่นก่อนปิดเผยแพร่' : !record.starts_on || !record.ends_on ? 'กรุณาระบุวันจัดงานก่อนเผยแพร่' : statusLabel(record.status)">
                                <span><AdminStatusSwitch :checked="record.status === 'published'" :name="`${record.name} — ${record.event_year}`" :disabled="statusBusyId !== null || selecting || data?.selected_id === record.id || !record.starts_on || !record.ends_on" :save="checked => togglePublished(record, checked)" /></span>
                            </a-tooltip>
                            <a-tag v-if="record.status === 'closed'">ปิดงาน</a-tag>
                            <a-tag v-if="data?.selected_id === record.id" color="blue">งานที่เปิดขาย</a-tag>
                        </a-space>
                    </template>
                    <template v-else-if="column.key === 'action'">
                        <a-space>
                            <a-tooltip title="แก้ไขงาน"><a-button size="small" aria-label="แก้ไขงาน" @click="edit(record)"><template #icon><Pencil /></template></a-button></a-tooltip>
                            <a-button size="small" type="primary" class="gold-btn" :disabled="record.status !== 'published' || selecting || data?.selected_id === record.id" @click="requestSelection(record.id)">{{ data?.selected_id === record.id ? 'เปิดขายอยู่' : 'เลือกเปิดขาย' }}</a-button>
                        </a-space>
                    </template>
                </template>
            </a-table>
        </a-card>
        <div class="mobile-only section-spacing">
            <a-list :loading="pending" :data-source="filteredEditions">
                <template #renderItem="{ item }">
                    <a-card class="mobile-edition-card">
                        <div class="edition-card-header">
                            <a-tooltip :title="data?.selected_id === item.id ? 'กรุณาหยุดขายหรือเลือกงานอื่นก่อนปิดเผยแพร่' : !item.starts_on || !item.ends_on ? 'กรุณาระบุวันจัดงานก่อนเผยแพร่' : statusLabel(item.status)">
                                <span><AdminStatusSwitch :checked="item.status === 'published'" :name="`${item.name} — ${item.event_year}`" :disabled="statusBusyId !== null || selecting || data?.selected_id === item.id || !item.starts_on || !item.ends_on" :save="checked => togglePublished(item, checked)" /></span>
                            </a-tooltip>
                            <a-tag v-if="item.status === 'closed'">ปิดงาน</a-tag>
                            <a-tag v-if="data?.selected_id === item.id" color="blue">งานที่เปิดขาย</a-tag>
                        </div>
                        <a-typography-text strong class="edition-title">{{ item.name }} — {{ item.event_year }}</a-typography-text>
                        <p class="edition-code">{{ item.event_code }}</p>
                        <p class="text-muted">{{ formatEventDates(item.starts_on, item.ends_on) }}</p>
                        <div class="edition-card-actions">
                            <a-button @click="edit(item)"><template #icon><Pencil /></template> แก้ไข</a-button>
                            <a-button type="primary" class="gold-btn" :disabled="item.status !== 'published' || selecting || data?.selected_id === item.id" @click="requestSelection(item.id)">{{ data?.selected_id === item.id ? 'เปิดขายอยู่' : 'เลือกเปิดขาย' }}</a-button>
                        </div>
                    </a-card>
                </template>
            </a-list>
        </div>
        <a-card :bordered="false" class="shadow-sm binding-card">
            <template #title><Link class="icon-gold" /> ผูกตั๋ว Stripe กับปีงาน</template>
            <p>สร้างสินค้าคนละรายการสำหรับแต่ละปี ตั๋วที่ผูกงานแล้วจะไม่สามารถย้ายไปปีอื่นได้</p>
            <a-form layout="vertical" class="binding-form">
                <a-form-item label="ตั๋ว"><a-select v-model:value="binding.ticket_id" placeholder="เลือกตั๋วจาก Stripe" :options="ticketBindings.map(t => ({ value: t.id, label: `${t.name} (${t.edition ? `${t.edition.name} — ${t.edition.event_year}` : t.event_edition_id ? 'ไม่พบข้อมูลงานที่ผูก' : 'ยังไม่ได้ผูก'})` }))" /></a-form-item>
                <a-alert v-if="currentBinding" class="section-spacing" :type="currentBinding.edition ? 'info' : 'warning'" show-icon :message="currentBinding.edition ? `ผูกกับ: ${currentBinding.edition.name} — ${currentBinding.edition.event_year}` : currentBinding.event_edition_id ? 'ไม่พบข้อมูลงานที่ผูก กรุณาติดต่อผู้ดูแล' : 'ตั๋วนี้ยังไม่ได้ผูกกับงาน'" :description="currentBinding.edition ? `${formatEventDates(currentBinding.edition.starts_on, currentBinding.edition.ends_on)} · ประเภท: ${currentBinding.ticket_type || 'ยังไม่ระบุ'}` : undefined" />
                <a-form-item label="งาน"><a-select v-model:value="binding.event_edition_id" :disabled="!!currentBinding?.event_edition_id" placeholder="เลือกงานที่ต้องการผูกตั๋ว" :options="editions.map(e => ({ value: e.id, label: `${e.name} — ${e.event_year}` }))" /></a-form-item>
                <a-form-item label="ประเภทตั๋ว เช่น standard"><a-input v-model:value="binding.ticket_type" placeholder="ระบุประเภทตั๋ว เช่น standard" :maxlength="100" /></a-form-item>
                <a-button type="primary" class="gold-btn" :loading="bindingBusy" @click="bindTicket"><template #icon><Link /></template> บันทึกการผูกตั๋ว</a-button>
            </a-form>
            <a-divider>การผูกตั๋วปัจจุบัน</a-divider>
            <a-alert type="info" show-icon message="ผูกกับงานแล้ว ไม่ได้หมายถึงกำลังเปิดขาย ต้องเลือกงานที่เปิดขายและเปิดสถานะตั๋วด้วย" class="section-spacing" />
            <div class="desktop-only">
                <a-table :columns="bindingColumns" :data-source="ticketBindings" :loading="pending" :scroll="{ x: 680 }" row-key="id">
                    <template #bodyCell="{ column, record }">
                        <template v-if="column.key === 'edition'"><div v-if="record.edition">{{ record.edition.name }} — {{ record.edition.event_year }}<p class="text-muted">{{ formatEventDates(record.edition.starts_on, record.edition.ends_on) }}</p></div><span v-else>{{ record.event_edition_id ? 'ไม่พบข้อมูลงานที่ผูก' : 'ยังไม่ได้ผูก' }}</span></template>
                        <template v-else-if="column.key === 'type'">{{ record.ticket_type || 'ยังไม่ระบุ' }}</template>
                        <template v-else-if="column.key === 'binding'"><a-tag :color="record.edition ? 'green' : 'orange'">{{ record.edition ? 'ผูกแล้ว' : record.event_edition_id ? 'ตรวจสอบข้อมูลงาน' : 'ยังไม่ได้ผูก' }}</a-tag></template>
                    </template>
                </a-table>
            </div>
            <div class="mobile-only">
                <a-list :data-source="ticketBindings" :loading="pending">
                    <template #renderItem="{ item }"><a-card class="mobile-edition-card">
                        <a-typography-text strong>{{ item.name }}</a-typography-text>
                        <p>{{ item.edition ? `${item.edition.name} — ${item.edition.event_year}` : item.event_edition_id ? 'ไม่พบข้อมูลงานที่ผูก' : 'ยังไม่ได้ผูก' }}</p>
                        <p v-if="item.edition">{{ formatEventDates(item.edition.starts_on, item.edition.ends_on) }}</p>
                        <p>ประเภท: {{ item.ticket_type || 'ยังไม่ระบุ' }}</p>
                        <a-tag :color="item.edition ? 'green' : 'orange'">{{ item.edition ? 'ผูกแล้ว' : item.event_edition_id ? 'ตรวจสอบข้อมูลงาน' : 'ยังไม่ได้ผูก' }}</a-tag>
                    </a-card></template>
                </a-list>
            </div>
        </a-card>
        <a-modal v-model:open="selectionOpen" :title="selectionTarget === null ? 'ยืนยันหยุดเปิดขายทุกปี' : 'ยืนยันเปลี่ยนงานที่เปิดขาย'" :confirm-loading="selecting" :closable="!selecting" :keyboard="!selecting" :mask-closable="false" :cancel-button-props="{ disabled: selecting }" :ok-text="selectionTarget === null ? 'ยืนยันหยุดขาย' : 'ยืนยันเปิดขาย'" cancel-text="ยกเลิก" @ok="select(selectionTarget)">
            <p v-if="selectedEdition">งานปัจจุบัน: {{ selectedEdition.name }} — {{ selectedEdition.event_year }}</p>
            <template v-if="selectionTargetEdition"><p>งานที่จะเปิดขาย: {{ selectionTargetEdition.name }} — {{ selectionTargetEdition.event_year }}</p><p>{{ formatEventDates(selectionTargetEdition.starts_on, selectionTargetEdition.ends_on) }}</p><a-alert type="warning" show-icon message="หน้าเว็บไซต์จะเปลี่ยนไปแสดงและขายงานนี้ ตั๋วที่ซื้อแล้วจะไม่เปลี่ยนตาม" /></template>
            <p v-else>ยืนยันหยุดแสดงงานที่เปิดขายและหยุดรับการซื้อใหม่บนเว็บไซต์หรือไม่? Checkout ที่เปิดไว้ก่อนหน้านี้จะไม่ถูกยกเลิกอัตโนมัติ</p>
        </a-modal>
        <a-modal v-model:open="open" :title="editingId ? 'แก้ไขงาน' : 'เพิ่มงานแต่ละปี'" :confirm-loading="saving" :mask-closable="false" :closable="!saving" :cancel-button-props="{ disabled: saving }" ok-text="บันทึก" cancel-text="ยกเลิก" @ok="save">
            <a-form layout="vertical" class="edition-form">
                <a-form-item label="ชื่องาน" required><a-input v-model:value="form.name" placeholder="ระบุชื่องาน" :maxlength="255" @update:value="automaticName = false" /></a-form-item>
                <a-form-item label="รหัสงาน (ตัวอักษรอังกฤษ ตัวเลข _ หรือ -)" required><a-input v-model:value="form.event_code" :maxlength="100" /></a-form-item>
                <a-form-item label="ปีงาน (ค.ศ.) — ค่าเริ่มต้นปีหน้า สามารถแก้ไขได้" required><a-input-number v-model:value="form.event_year" :min="1900" :max="9999" :precision="0" /></a-form-item>
                <a-form-item label="วันเริ่มงาน (วันที่ท้องถิ่นประเทศไทย)"><a-date-picker v-model:value="form.starts_on" format="DD/MM/YYYY" value-format="YYYY-MM-DD" placeholder="เลือกวันเริ่มงาน" class="date-picker" /></a-form-item>
                <a-form-item label="วันสิ้นสุดงาน"><a-date-picker v-model:value="form.ends_on" format="DD/MM/YYYY" value-format="YYYY-MM-DD" placeholder="เลือกวันสิ้นสุดงาน" :disabled-date="disableEndDate" class="date-picker" /></a-form-item>
                <a-form-item label="สถานะ"><a-select v-model:value="form.status" :options="[{ value: 'draft', label: 'แบบร่าง' }, { value: 'published', label: 'เผยแพร่' }, { value: 'closed', label: 'ปิดงาน' }]" /></a-form-item>
                <a-alert type="warning" message="การแก้วันงานใช้กับการซื้อใหม่เท่านั้น ไม่แก้วันที่บนตั๋วที่ซื้อแล้ว หากเลื่อนงานต้องแจ้งลูกค้าและจัดการตั๋วเดิมแยกต่างหาก" />
            </a-form>
        </a-modal>
    </div>
</template>

<style scoped>
.admin-container { padding: 24px; }
.header-wrapper { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; gap: 16px; }
.icon-gold { margin-right: 12px; color: #d4af37; }
.shadow-sm { box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05); border: 1px solid #f0f0f0; }
.gold-btn:not(:disabled) { background-color: #001529; color: #fff; border: none; }
.gold-btn:not(:disabled):hover,
.gold-btn:not(:disabled):focus-visible { background-color: #d4af37; color: #001529; }
.gold-btn:disabled,
.gold-btn:disabled:hover { background-color: #f5f5f5; color: #595959; border: 1px solid #d9d9d9; cursor: not-allowed; }
.section-spacing { margin-bottom: 24px; }
.sales-summary { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.summary-description { margin: 8px 0 4px; overflow-wrap: anywhere; }
.row-icon { margin-top: 4px; color: #bfbfbf; }
.edition-name, .edition-title { overflow-wrap: anywhere; }
.edition-code { font-size: 12px; color: #8c8c8c; overflow-wrap: anywhere; margin: 4px 0 8px; }
.text-muted { color: #8c8c8c; }
.binding-form { max-width: 640px; margin-top: 24px; }
.edition-form { margin-top: 24px; }
.date-picker { width: 100%; }
.mobile-only { display: none; }
.mobile-edition-card { margin-bottom: 16px; border-radius: 12px; overflow: hidden; width: 100%; }
.edition-card-header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.edition-title { font-size: 16px; display: block; line-height: 1.4; }
.edition-card-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; border-top: 1px solid #f0f0f0; padding-top: 12px; }
.edition-card-actions > * { flex: 1 1 auto; }
@media (max-width: 768px) {
    .admin-container { padding: 16px; }
    .header-wrapper, .sales-summary { flex-direction: column; align-items: stretch; }
    .header-actions { width: 100%; justify-content: space-between; }
    .desktop-only { display: none; }
    .mobile-only { display: block; }
    .sub-title { display: block; font-size: 12px; margin-bottom: 8px; }
}
</style>