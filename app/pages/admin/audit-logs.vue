<script setup lang="ts">
import { History, Search, RotateCw, FileSpreadsheet } from 'lucide-vue-next'
import type { AuditAction } from '#shared/adminAudit'
import { auditMutationLabels } from '#shared/adminAudit'

definePageMeta({ layout: 'admin', middleware: () => {
    if (useAuthStore().user?.role !== 'owner') return navigateTo('/admin')
} })
useHead({ title: 'ประวัติกิจกรรม | Lanna Admin' })

type Log = { id: string, occurred_at: string, actor_email: string, actor_role: string,
    action: AuditAction, target_id: string | null, editor_open_seconds: number | null,
    details: { title?: string, fields?: string[], before?: { stock: number, status: string }, after?: { stock: number, status: string },
        beforeCount?: number, afterCount?: number, changedPositions?: number[],
        changes?: { label: string, before?: string | number | null, after?: string | number | null }[] } | null }
type Filters = { from: string, to: string, actor: string, action: AuditAction | undefined }
const empty = (): Filters => ({ from: '', to: '', actor: '', action: undefined })
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const filters = reactive(empty())
const applied = ref(empty())
const rows = ref<Log[]>([])
const selected = ref<Log | null>(null)
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)
const busy = ref(false)
const error = ref('')
const filterError = ref('')
const retryPage = ref({ page: 1, pageSize: 10 })
const hasLoaded = ref(false)
const exportModalOpen = ref(false)
const exportExtraQuery = computed(() => ({
    actor: applied.value.actor.trim() || undefined,
    action: applied.value.action || undefined,
}))
const labels: Record<AuditAction, string> = {
    ...auditMutationLabels,
    login: 'เข้าสู่ระบบ', logout: 'ออกจากระบบ', ticket_updated: 'แก้ไขตั๋ว', ticket_inclusions_updated: 'แก้ไขรายละเอียดตั๋ว',
    article_created: 'สร้างบทความ', article_updated: 'แก้ไขบทความ', article_deleted: 'ลบบทความ',
}
const fields: Record<string, string> = { title: 'ชื่อ', slug: 'ลิงก์', content: 'เนื้อหา', status: 'สถานะ',
    meta_title: 'ชื่อ SEO', meta_description: 'คำอธิบาย SEO', images: 'รูปภาพ' }
const columns = [
    { title: 'เวลา (ไทย)', key: 'time' }, { title: 'ผู้ใช้', key: 'actor' }, { title: 'กิจกรรม', key: 'action' },
    { title: 'รายละเอียด', key: 'details' }, { title: 'เวลาเปิดหน้าแก้ไขบทความ (โดยประมาณ)', key: 'duration' },
]
const date = new Intl.DateTimeFormat('th-TH-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Bangkok' })
const formatStatus = (status: string) => status === 'active' ? 'เปิดขาย' : status === 'suspended' ? 'ระงับขาย' : status

async function load(requestedPage = page.value, requestedSize = pageSize.value) {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
        const { from, to, actor, action } = applied.value
        const result = await sessionFetch<{ items: Log[], total: number, page: number, pageSize: number }>('/api/admin/audit-logs', {
            headers: { Authorization: `Bearer ${auth.token}` },
            query: { from: from || undefined, to: to || undefined, actor: actor.trim() || undefined, action,
                page: requestedPage, pageSize: requestedSize },
        })
        rows.value = result.items
        total.value = result.total
        page.value = result.page
        pageSize.value = result.pageSize
        hasLoaded.value = true
    } catch (cause) {
        retryPage.value = { page: requestedPage, pageSize: requestedSize }
        const status = (cause as { statusCode?: number } | null)?.statusCode
        if (status === 400) error.value = 'ตัวกรองไม่ถูกต้อง กรุณาตรวจข้อมูลแล้วค้นหาอีกครั้ง'
        else if (status === 401) error.value = 'กรุณาเข้าสู่ระบบใหม่เพื่อดูประวัติกิจกรรม'
        else if (status === 403) error.value = 'เฉพาะ Owner เท่านั้นที่ดูประวัติกิจกรรมได้'
        else error.value = 'โหลดประวัติกิจกรรมไม่สำเร็จ กรุณาลองใหม่ หากยังพบปัญหา ให้ตรวจการเชื่อมต่อฐานข้อมูลและการติดตั้งตารางประวัติ'
    } finally { busy.value = false }
}
function search() {
    if (busy.value) return
    filterError.value = ''
    if (filters.from && filters.to && filters.from > filters.to) {
        filterError.value = 'วันที่เริ่มต้องไม่อยู่หลังวันที่สิ้นสุด'
        return
    }
    applied.value = { ...filters }
    hasLoaded.value = false
    page.value = 1
    return load(1)
}
function changePage(pagination: { current?: number, pageSize?: number }) {
    const size = pagination.pageSize ?? pageSize.value
    return load(size === pageSize.value ? pagination.current ?? 1 : 1, size)
}
onMounted(() => { void load() })
</script>

<template>
    <div class="admin-container audit-page">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text"><History class="icon-gold" aria-hidden="true" /> ประวัติกิจกรรม</a-typography-title>
                <a-typography-text type="secondary" class="sub-title">ประวัติการเข้าสู่ระบบและการแก้ไขที่บันทึกสำเร็จ เวลาเปิดหน้าแก้ไขบทความอาจรวมช่วงที่เปิดแท็บทิ้งไว้</a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" @click="exportModalOpen = true">
                    <template #icon><FileSpreadsheet /></template> ส่งออก Excel
                </a-button>
                <a-button class="admin-btn-reload" aria-label="รีเฟรชประวัติกิจกรรม" :loading="busy" @click="load(1)"><template #icon><RotateCw /></template></a-button>
            </a-space>
        </div>
        <a-card :bordered="false" class="shadow-sm audit-card">
        <a-form layout="vertical" class="audit-filters" @finish="search">
            <a-form-item label="จากวันที่" html-for="audit-from"><a-date-picker id="audit-from" v-model:value="filters.from" format="DD/MM/YYYY" value-format="YYYY-MM-DD" placeholder="เลือกวันที่เริ่ม" /></a-form-item>
            <a-form-item label="ถึงวันที่" html-for="audit-to"><a-date-picker id="audit-to" v-model:value="filters.to" format="DD/MM/YYYY" value-format="YYYY-MM-DD" placeholder="เลือกวันที่สิ้นสุด" /></a-form-item>
            <a-form-item label="อีเมลผู้ใช้" html-for="audit-actor"><a-input id="audit-actor" v-model:value="filters.actor" placeholder="กรอกอีเมลเต็ม" :maxlength="255" /></a-form-item>
            <a-form-item label="กิจกรรม" html-for="audit-action">
                <a-select id="audit-action" v-model:value="filters.action" allow-clear placeholder="ทั้งหมด" :options="Object.entries(labels).map(([value, label]) => ({ value, label }))" />
            </a-form-item>
            <a-form-item><a-button class="gold-btn" html-type="submit" type="primary" :loading="busy"><template #icon><Search /></template> ค้นหา</a-button></a-form-item>
        </a-form>
        <a-alert v-if="filterError" type="error" show-icon :message="filterError" class="audit-error" />
        <a-alert v-if="error" type="error" show-icon :message="error" class="audit-error">
            <template #action><a-button size="small" :loading="busy" @click="load(retryPage.page, retryPage.pageSize)">ลองใหม่</a-button></template>
        </a-alert>
        <div v-if="!hasLoaded && !error" class="audit-loading" role="status"><a-spin /> <span>กำลังโหลดประวัติกิจกรรม</span></div>
        <a-table v-if="hasLoaded" :columns="columns" :data-source="rows" :loading="busy"
            :pagination="{ current: page, pageSize, total, showTotal: (count: number) => `ทั้งหมด ${count} รายการ`,
                showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'], disabled: busy }"
            :scroll="{ x: 850 }" row-key="id" @change="changePage">
            <template #emptyText>ไม่พบกิจกรรม</template>
            <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'time'">{{ date.format(new Date(record.occurred_at)) }}</template>
                <template v-else-if="column.key === 'actor'">{{ record.actor_email }} ({{ record.actor_role }})</template>
                <template v-else-if="column.key === 'action'">{{ labels[record.action as AuditAction] }}</template>
                <template v-else-if="column.key === 'details'">
                    <a-button v-if="record.details || record.target_id != null" type="link" @click="selected = record">เปิดดู</a-button>
                    <template v-else>—</template>
                </template>
                <template v-else-if="column.key === 'duration'">
                    <template v-if="record.action !== 'article_updated'">—</template>
                    <template v-else-if="record.editor_open_seconds == null">ไม่ได้บันทึกเวลา</template>
                    <template v-else>{{ Math.floor(record.editor_open_seconds / 60) }} นาที {{ record.editor_open_seconds % 60 }} วินาที</template>
                </template>
            </template>
        </a-table>
        </a-card>
        <AdminExportXlsxModal
            v-model:open="exportModalOpen"
            title="ส่งออกประวัติกิจกรรม (.xlsx)"
            endpoint="/api/admin/audit-logs/export"
            fallback-filename="audit_logs_export.xlsx"
            default-preset="30d"
            :initial-from="applied.from"
            :initial-to="applied.to"
            :extra-query="exportExtraQuery"
        />
        <a-modal :open="!!selected" title="รายละเอียดกิจกรรม" @cancel="selected = null">
            <template #footer><a-button @click="selected = null">ปิด</a-button></template>
            <a-descriptions v-if="selected" :column="1" size="small" class="audit-details">
                <a-descriptions-item label="ชื่อกิจกรรม">{{ labels[selected.action] ?? selected.action }}</a-descriptions-item>
                <a-descriptions-item label="รายละเอียด">
                    <div v-if="selected.details?.changedPositions">
                        <div>จำนวนรายการ: {{ selected.details.beforeCount }} → {{ selected.details.afterCount }}</div>
                        <div>ตำแหน่งรายการที่เปลี่ยน: {{ selected.details.changedPositions.join(', ') }}</div>
                    </div>
                    <div v-else-if="selected.details?.before && selected.details.after">
                        <div v-if="selected.details.before.stock !== selected.details.after.stock">จำนวนตั๋ว: {{ selected.details.before.stock }} → {{ selected.details.after.stock }} ใบ</div>
                        <div v-if="selected.details.before.status !== selected.details.after.status">สถานะขาย: {{ formatStatus(selected.details.before.status) }} → {{ formatStatus(selected.details.after.status) }}</div>
                    </div>
                    <div v-else-if="selected.details?.title">
                        <div>{{ selected.details.title }}</div>
                        <div>{{ selected.details.fields?.map(field => fields[field] ?? field).join(', ') }}</div>
                    </div>
                    <ul v-else-if="selected.details?.changes?.length">
                        <li v-for="(change, index) in selected.details.changes" :key="index">
                            {{ change.label }}<template v-if="change.before !== undefined">: {{ change.before ?? '—' }} → {{ change.after ?? '—' }}</template><template v-else-if="change.after !== undefined">: {{ change.after ?? '—' }}</template>
                        </li>
                    </ul>
                    <span v-else>ไม่มีรายละเอียดเพิ่มเติม</span>
                </a-descriptions-item>
            </a-descriptions>
        </a-modal>
    </div>
</template>

<style scoped>
.audit-page { padding: 24px; min-width: 0; }
.header-wrapper { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; gap: 16px; }
.icon-gold { margin-right: 12px; color: #d4af37; }
.shadow-sm { box-shadow: 0 1px 2px rgba(0, 0, 0, .05); border: 1px solid #f0f0f0; }
.gold-btn { background-color: #001529; border: none; }
.gold-btn:not(:disabled):hover { background-color: #d4af37; color: #001529; }
.audit-filters {
    --filter-height: 40px;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
    gap: 12px;
    align-items: end;
    margin-bottom: 20px;
}
.audit-filters :deep(.ant-form-item) { min-width: 0; margin-bottom: 0; }
.audit-filters :deep(.ant-picker), .audit-filters :deep(.ant-input),
.audit-filters :deep(.ant-select-single .ant-select-selector), .audit-filters :deep(.ant-btn) {
    width: 100%; height: var(--filter-height);
}
.audit-filters :deep(.ant-picker-input > input),
.audit-filters :deep(.ant-select-single .ant-select-selector .ant-select-selection-search-input) { height: auto; }
.audit-filters :deep(.ant-select-single .ant-select-selector) { align-items: center; }
.audit-loading { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 24px 0; }
.audit-error { margin-bottom: 16px; }
.audit-details { overflow-wrap: anywhere; }
@media (max-width: 1100px) { .audit-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 768px) {
    .audit-page { padding: 16px; }
    .header-wrapper { flex-wrap: wrap; }
    .audit-card :deep(.ant-card-body) { padding: 16px; }
}
@media (max-width: 480px) { .audit-filters { grid-template-columns: minmax(0, 1fr); } }
</style>