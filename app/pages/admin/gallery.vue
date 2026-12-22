<script setup>
import { PlusOutlined, PictureOutlined, SyncOutlined } from '@ant-design/icons-vue'
import { message, Modal } from 'ant-design-vue'
import { describeProtectedApiError } from '#shared/protectedApiError'

// 1. Setup Layout & Meta
definePageMeta({ layout: 'admin' })
useHead({ title: 'จัดการแกลเลอรี | Lanna Admin' })

const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const route = useRoute()
const router = useRouter()
const selectedYear = computed(() => /^(latest|all|unassigned|\d{4})$/.test(route.query.year || '') ? route.query.year : 'latest')
const page = computed(() => /^\d+$/.test(route.query.page || '') && Number(route.query.page) > 0 && Number(route.query.page) < 10000000 ? Number(route.query.page) : 1)
const pageSize = computed(() => [24,48,96].includes(Number(route.query.size)) ? Number(route.query.size) : 24)
const search = computed(() => typeof route.query.search === 'string' ? route.query.search.slice(0,200) : '')
const searchInput = ref(search.value)
watch(search, value => { searchInput.value = value })
const captionFilter = computed(() => ['with','without'].includes(route.query.caption) ? route.query.caption : 'all')
const sort = computed(() => route.query.sort === 'oldest' ? 'oldest' : 'newest')
const view = computed(() => route.query.view === 'list' ? 'list' : 'grid')
const imageSize = computed(() => ['small','large'].includes(route.query.imageSize) ? route.query.imageSize : 'medium')
const updateRoute = changes => router.push({ query: { ...route.query, ...changes } })
const filter = (key, value) => updateRoute({ [key]: value, page: '1' })
const selectedIds = ref([])
const query = computed(() => ({ year: selectedYear.value, limit: pageSize.value, offset: (page.value - 1) * pageSize.value, search: search.value, caption: captionFilter.value, sort: sort.value }))
const {
    data: galleryResult,
    pending,
    error,
    refresh,
} = await useFetch('/api/admin/gallery', { headers, query, $fetch: sessionFetch })
const { data: yearResult, error: yearError, refresh: refreshYears } = await useFetch('/api/admin/gallery/years', { headers, $fetch: sessionFetch })
const loadError = computed(() => describeProtectedApiError(error.value || yearError.value, 'โหลดแกลเลอรีไม่สำเร็จ กรุณาลองใหม่'))
const years = computed(() => yearResult.value?.items || [])
const refreshAll = async () => { await Promise.all([refresh(), refreshYears()]) }
const yearRemoved = year => {
    if (bulkYear.value === year) bulkYear.value = undefined
    if (String(selectedYear.value) === String(year)) filter('year', 'all')
}
const gallery = computed(() => galleryResult.value?.items || [])
const yearOptions = computed(() => [
    { label: 'ปีล่าสุดที่มีข้อมูล', value: 'latest' },
    { label: 'ทุกปี', value: 'all' },
    ...years.value.map(item => ({ label: `${item.year} (${item.count} รูป)`, value: String(item.year) })),
    { label: `ยังไม่ระบุปี (${galleryResult.value?.unassignedCount || 0})`, value: 'unassigned' },
])
watch([selectedYear, page, pageSize, search, captionFilter, sort], () => { selectedIds.value = [] })
watch(gallery, items => { selectedIds.value = selectedIds.value.filter(id => items.some(img => img.id === id)) })
watch(() => galleryResult.value?.total, total => {
    if (typeof total === 'number' && page.value > Math.max(1, Math.ceil(total / pageSize.value))) updateRoute({ page: String(Math.max(1, Math.ceil(total / pageSize.value))) })
})
const editOpen = ref(false)
const saving = ref(false)
const editForm = reactive({ id: null, event_year: undefined, caption: '' })
const activeImage = ref(null)
const activeIndex = computed(() => gallery.value.findIndex(img => img.id === activeImage.value?.id))
const dirty = computed(() => activeImage.value && (editForm.event_year !== (activeImage.value.event_year ?? 'unassigned') || editForm.caption !== (activeImage.value.caption || '')))
const discardOr = action => {
    if (saving.value) return
    if (!dirty.value) return action()
    Modal.confirm({ title: 'มีข้อมูลที่ยังไม่ได้บันทึก', content: 'ต้องการทิ้งการแก้ไขหรือไม่?', okText: 'ทิ้งการแก้ไข', cancelText: 'แก้ไขต่อ', onOk: action })
}
const closeEdit = () => discardOr(() => { editOpen.value = false })
const nextImage = direction => {
    const img = gallery.value[activeIndex.value + direction]
    if (img) discardOr(() => openEdit(img))
}
onBeforeRouteLeave(() => {
    if (!editOpen.value || !dirty.value) return true
    return new Promise(resolve => Modal.confirm({ title: 'มีข้อมูลที่ยังไม่ได้บันทึก', content: 'ออกจากหน้านี้และทิ้งการแก้ไข?', okText: 'ออกจากหน้า', cancelText: 'แก้ไขต่อ', onOk: () => resolve(true), onCancel: () => resolve(false) }))
})
const beforeUnload = event => { if (editOpen.value && dirty.value) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
const bulkYear = ref()
const bulkSaving = ref(false)
const isValidYearChoice = year => year === 'unassigned' || (Number.isInteger(year) && year >= 1900 && year <= 9999)
const changeYear = async () => {
    const year = bulkYear.value
    if (!selectedIds.value.length || !isValidYearChoice(year)) return message.warning('เลือกรูปและเลือกปี หรือเลือกยังไม่ระบุปี')
    bulkSaving.value = true
    try {
        await sessionFetch('/api/admin/gallery/year', { method: 'PUT', headers: headers.value, body: { ids: selectedIds.value, event_year: year === 'unassigned' ? null : year } })
        message.success(year === 'unassigned' ? 'ล้างปีออกจากรูปที่เลือกแล้ว' : 'กำหนดปีให้รูปที่เลือกแล้ว')
        selectedIds.value = []
        bulkYear.value = undefined
        await refreshAll()
    } catch (err) { message.error(err.data?.message || 'เปลี่ยนปีไม่สำเร็จ') }
    finally { bulkSaving.value = false }
}
const openEdit = img => {
    activeImage.value = { ...img }
    Object.assign(editForm, { id: img.id, event_year: img.event_year ?? 'unassigned', caption: img.caption || '' })
    editOpen.value = true
}
const saveEdit = async () => {
    if (!isValidYearChoice(editForm.event_year)) return message.warning('กรุณาเลือกปี หรือเลือกยังไม่ระบุปี')
    const year = editForm.event_year === 'unassigned' ? null : editForm.event_year
    saving.value = true
    try {
        const body = { event_year: year }
        if (editForm.caption !== (activeImage.value.caption || '')) body.caption = editForm.caption
        await sessionFetch(`/api/gallery/${editForm.id}`, { method: 'PUT', headers: headers.value, body })
        message.success('บันทึกข้อมูลรูปแล้ว')
        Object.assign(activeImage.value, editForm, { event_year: year })
        await refreshAll()
    } catch (err) { message.error(err.data?.message || 'บันทึกไม่สำเร็จ') }
    finally { saving.value = false }
}

const uploadOpen = ref(false)
const uploadInitialYear = computed(() => {
    const requested = Number(selectedYear.value)
    if (years.value.some(item => item.year === requested)) return requested
    const latest = galleryResult.value?.selectedYear
    return selectedYear.value === 'latest' && typeof latest === 'number' && years.value.some(item => item.year === latest) ? latest : undefined
})
const uploaded = async year => {
    await updateRoute({ year: String(year), page: '1', search: '', caption: 'all' })
    await refreshAll()
}

const deleteOpen = ref(false)
const deletingImages = ref([])
const handleDelete = id => { deletingImages.value = gallery.value.filter(img => img.id === id); deleteOpen.value = true }
const deleteSelected = () => { deletingImages.value = gallery.value.filter(img => selectedIds.value.includes(img.id)); deleteOpen.value = true }
const deleteImages = async () => {
    bulkSaving.value = true
    try {
        const result = await sessionFetch('/api/admin/gallery/bulk-delete', { method: 'POST', headers: headers.value, body: { ids: deletingImages.value.map(img => img.id) } })
        deleteOpen.value = false
        selectedIds.value = []
        await refreshAll()
        if (result.cleanupFailures) message.warning('นำรูปออกแล้ว แต่มีไฟล์ที่ลบไม่สำเร็จ กรุณาตรวจสอบ log')
        else message.success(`ลบแล้ว ${result.deleted} รูป`)
    } catch (err) { message.error(err.data?.message || 'ลบรูปไม่สำเร็จ') }
    finally { bulkSaving.value = false }
}
const columns = [
    { title: 'รูปภาพ', key: 'image', width: 100 }, { title: 'ชื่อไฟล์ / รหัส', key: 'name' },
    { title: 'ปี', key: 'year', width: 130 }, { title: 'คำบรรยาย', key: 'caption' }, { title: 'จัดการ', key: 'actions', width: 180 },
]
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text">
                    <PictureOutlined class="icon-gold" /> จัดการแกลเลอรี
                </a-typography-title>
                <a-typography-text type="secondary" class="sub-title">
                    จัดการรูปภาพแยกตามปีที่จัดงาน พร้อมคำบรรยายรายรูป (ไม่บังคับ)
                </a-typography-text>
            </div>
            <div class="header-actions">
                <a-button type="primary" class="upload-trigger" @click="uploadOpen = true">
                    <template #icon><PlusOutlined /></template>
                    <span>อัปโหลดรูปภาพ</span>
                </a-button>
                <a-button class="refresh-trigger" aria-label="รีเฟรชรายการรูปภาพ" title="รีเฟรช" @click="refreshAll" :loading="pending">
                    <template #icon><SyncOutlined /></template>
                </a-button>
            </div>
        </div>

        <a-alert v-if="error || yearError" type="error" show-icon class="gallery-error" :message="loadError" />

        <GalleryUploadModal v-model:open="uploadOpen" :years="years" :initial-year="uploadInitialYear" :initial-unassigned="selectedYear === 'unassigned'" @changed="refreshAll" @removed="yearRemoved" @uploaded="uploaded" @upload-failed="refreshAll" />

        <a-card :bordered="false" class="shadow-sm gallery-list-card" title="รูปภาพทั้งหมดในแกลเลอรี">
            <div class="gallery-toolbar filter-toolbar">
                <AdminGallerySearch v-model:value="searchInput" placeholder="ค้นหาชื่อไฟล์ / คำบรรยาย / #รหัสรูป" aria-label="ค้นหารูปภาพ" @search="filter('search', searchInput)" />
                <a-select :value="selectedYear" @change="filter('year', $event)" :options="yearOptions" class="year-filter" aria-label="กรองปีที่จัดงาน" />
                <a-select class="caption-filter" :value="captionFilter" aria-label="กรองคำบรรยาย" :options="[{ value: 'all', label: 'คำบรรยายทั้งหมด' }, { value: 'with', label: 'มีคำบรรยาย' }, { value: 'without', label: 'ยังไม่มีคำบรรยาย' }]" @change="filter('caption', $event)" />
                <a-select class="sort-filter" :value="sort" aria-label="เรียงรูป" :options="[{ value: 'newest', label: 'อัปโหลดใหม่ก่อน' }, { value: 'oldest', label: 'อัปโหลดเก่าก่อน' }]" @change="filter('sort', $event)" />
            </div>
            <div class="gallery-toolbar display-toolbar">
                <span v-if="galleryResult" class="result-count">พบ {{ galleryResult.total }} รูป</span>
                <div class="display-controls">
                    <a-radio-group :value="view" @change="updateRoute({ view: $event.target.value })"><a-radio-button value="grid">รูปภาพ</a-radio-button><a-radio-button value="list">รายการ</a-radio-button></a-radio-group>
                    <a-select v-if="view === 'grid'" :value="imageSize" aria-label="ขนาดรูป" :options="[{ value: 'small', label: 'รูปเล็ก' }, { value: 'medium', label: 'รูปกลาง' }, { value: 'large', label: 'รูปใหญ่' }]" @change="updateRoute({ imageSize: $event })" />
                    <a-select :value="pageSize" aria-label="จำนวนรูปต่อหน้า" :options="[24,48,96].map(value => ({ value, label: `${value} รูป / หน้า` }))" @change="filter('size', String($event))" />
                </div>
            </div>
            <div class="bulk-toolbar">
                <a-checkbox :checked="gallery.length > 0 && selectedIds.length === gallery.length" :indeterminate="selectedIds.length > 0 && selectedIds.length < gallery.length" :disabled="!gallery.length || bulkSaving || pending" @change="event => selectedIds = event.target.checked ? gallery.map(img => img.id) : []">เลือกทั้งหมด {{ gallery.length }} รูปในหน้านี้</a-checkbox>
                <span>เลือก {{ selectedIds.length }} รูป</span>
                <GalleryYearSelect v-if="selectedIds.length" v-model:value="bulkYear" :years="years" :disabled="bulkSaving" include-unassigned @changed="refreshAll" @removed="yearRemoved" />
                <a-button v-if="selectedIds.length" :disabled="!isValidYearChoice(bulkYear) || pending" :loading="bulkSaving" @click="changeYear">{{ bulkYear === 'unassigned' ? 'ล้างปีจากรูปที่เลือก' : 'กำหนดปีให้รูปที่เลือก' }}</a-button>
                <a-button v-if="selectedIds.length" type="link" :disabled="bulkSaving" @click="selectedIds = []">ยกเลิกเลือก</a-button>
                <a-button v-if="selectedIds.length" danger :disabled="bulkSaving || pending" @click="deleteSelected">ลบรูปที่เลือก</a-button>
            </div>
            <div v-if="pending" class="loading-state">
                <a-spin size="large" />
            </div>

            <div v-else-if="gallery?.length > 0">
                <div :class="['image-grid', `size-${imageSize}`, { 'mobile-grid': view === 'list' }]">
                    <AdminGalleryPhotoCard v-for="img in gallery" :key="img.id" :photo="img"
                        :selected="selectedIds.includes(img.id)" :disabled="bulkSaving" manage
                        @select="checked => selectedIds = checked ? [...new Set([...selectedIds, img.id])] : selectedIds.filter(id => id !== img.id)"
                        @edit="openEdit(img)" @delete="handleDelete(img.id)" />
                </div>
                <a-table v-if="view === 'list'" class="desktop-table" :columns="columns" :data-source="gallery" row-key="id" :pagination="false" :scroll="{ x: 850 }" :row-selection="{ selectedRowKeys: selectedIds, onChange: keys => selectedIds = keys, getCheckboxProps: () => ({ disabled: bulkSaving }) }">
                    <template #bodyCell="{ column, record }">
                        <template v-if="column.key === 'image'"><button class="table-image" :aria-label="`ดูรูป #${record.id}`" @click="openEdit(record)"><img :src="record.url" :alt="record.caption || `รูป #${record.id}`" loading="lazy" /></button></template>
                        <template v-else-if="column.key === 'name'"><strong>#{{ record.id }}</strong><p class="table-name">{{ record.original_name || 'ไม่มีชื่อไฟล์เดิม' }}</p></template>
                        <template v-else-if="column.key === 'year'">{{ record.event_year || 'ยังไม่ระบุปี' }}</template>
                        <template v-else-if="column.key === 'caption'"><p class="table-caption">{{ record.caption || 'ยังไม่มีคำบรรยาย' }}</p></template>
                        <template v-else-if="column.key === 'actions'"><a-space><a-button size="small" @click="openEdit(record)">ดู / แก้ไข</a-button><a-button size="small" danger :disabled="bulkSaving" @click="handleDelete(record.id)">ลบ</a-button></a-space></template>
                    </template>
                </a-table>
            </div>

            <a-empty v-else description="ไม่พบรูปที่ตรงกับตัวกรอง" />
            <a-pagination v-if="galleryResult?.total > pageSize" :current="page" @change="updateRoute({ page: String($event) })" :total="galleryResult.total" :page-size="pageSize" :show-size-changer="false" class="gallery-pagination" />
        </a-card>
        <a-modal :open="editOpen" title="ตรวจรูป / แก้ไขข้อมูล" :width="900" :footer="null" :closable="!saving" :mask-closable="false" @cancel="closeEdit">
            <template v-if="activeImage">
                <img :src="activeImage.url" :alt="activeImage.caption || `รูป #${activeImage.id}`" class="preview-image" />
                <p class="table-name"><strong>#{{ activeImage.id }}</strong> · {{ activeImage.original_name }}</p>
                <a-form layout="vertical">
                    <a-form-item label="ปีที่จัดงาน (ค.ศ.)" extra="เลือก ‘ยังไม่ระบุปี’ เพื่อล้างปีออกจากรูป"><GalleryYearSelect v-model:value="editForm.event_year" :years="years" :disabled="saving" include-unassigned @changed="refreshAll" @removed="yearRemoved" /></a-form-item>
                    <a-form-item label="คำบรรยาย (ไม่บังคับ)"><a-textarea v-model:value="editForm.caption" :disabled="saving" :rows="3" :maxlength="1000" show-count /></a-form-item>
                </a-form>
                <div class="preview-actions"><a-space><a-button :disabled="saving || activeIndex <= 0" @click="nextImage(-1)">← ก่อนหน้า</a-button><a-button :disabled="saving || activeIndex < 0 || activeIndex >= gallery.length - 1" @click="nextImage(1)">ถัดไป →</a-button></a-space><a-space><a-button :disabled="saving" @click="closeEdit">ปิด</a-button><a-button type="primary" :loading="saving" @click="saveEdit">บันทึก</a-button></a-space></div>
                <p class="preview-hint">เลื่อนตรวจรูปภายในหน้าปัจจุบัน · รูปที่ไม่ตรงตัวกรองหลังบันทึกจะถูกนำออกจากรายการ</p>
            </template>
        </a-modal>
        <a-modal :open="deleteOpen" :title="`ยืนยันลบ ${deletingImages.length} รูป?`" ok-text="ลบรูปที่แสดงนี้" ok-type="danger" cancel-text="ยกเลิก" :confirm-loading="bulkSaving" :closable="!bulkSaving" :mask-closable="false" :cancel-button-props="{ disabled: bulkSaving }" @cancel="deleteOpen = false" @ok="deleteImages">
            <a-alert type="warning" show-icon message="รูปจะถูกนำออกจากเว็บไซต์และลบไฟล์ถาวร ไม่สามารถกู้คืนได้" />
            <div class="delete-preview"><figure v-for="img in deletingImages" :key="img.id"><img :src="img.url" :alt="`รูป #${img.id}`" loading="lazy" /><figcaption>#{{ img.id }}</figcaption></figure></div>
        </a-modal>
    </div>
</template>

<style scoped lang="scss">
.admin-container { padding: 24px; }
.header-wrapper, .gallery-toolbar, .bulk-toolbar, .preview-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 20px; }
.header-wrapper, .preview-actions { justify-content: space-between; }
.header-content { flex: 1 1 320px; min-width: 0; }
.header-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; max-width: 100%; }
.header-actions .upload-trigger { width: auto; min-width: 165px; height: 36px; padding: 0 16px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; flex: 0 0 auto; }
.header-actions .upload-trigger > span { margin-inline-start: 0; }
.header-actions .refresh-trigger { width: 36px; min-width: 36px; height: 36px; padding: 0; flex: 0 0 36px; }
.icon-gold, .icon-gold-thin { color: #d4af37; }
.shadow-sm { border: 1px solid #f0f0f0; box-shadow: 0 1px 2px #0000000d; }
.gallery-error { margin-bottom: 24px; }
.filter-toolbar { display: grid; grid-template-columns: minmax(240px, 1fr) 210px 165px 155px; gap: 12px; }
.filter-toolbar > * { min-width: 0; width: 100%; }
.gallery-toolbar :deep(.ant-select-single) { height: 36px; }
.gallery-toolbar :deep(.ant-select-single .ant-select-selector) { height: 36px; }
.gallery-toolbar :deep(.ant-select-single .ant-select-selection-item), .gallery-toolbar :deep(.ant-select-single .ant-select-selection-placeholder) { line-height: 34px; }
.gallery-toolbar :deep(.ant-select-single .ant-select-selection-search-input) { height: 34px; }
.display-toolbar { justify-content: space-between; }
.result-count { flex: 0 0 auto; color: #666; }
.display-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; min-width: 0; }
.display-controls > .ant-select { width: 145px; }
.display-controls :deep(.ant-radio-button-wrapper) { height: 36px; line-height: 34px; }
.bulk-toolbar { padding: 12px; background: #f7f8fa; border-radius: 8px; }
.image-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 16px; }
.size-small { grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); }
.size-large { grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); }
.table-image { display: block; border: 0; padding: 0; width: 70px; background: #f5f5f5; cursor: pointer; aspect-ratio: 1; border-radius: 6px; overflow: hidden; img { width: 100%; height: 100%; object-fit: cover; } &:focus-visible { outline: 3px solid #1677ff; outline-offset: -3px; } }
.table-name, .table-caption { overflow-wrap: anywhere; white-space: pre-wrap; margin-bottom: 0; }
.table-name { max-width: 300px; }
.table-caption { max-width: 350px; max-height: 120px; overflow: auto; }
.loading-state { padding: 60px 0; text-align: center; }
.gallery-pagination { margin-top: 24px; text-align: right; }
.preview-image { width: 100%; height: min(50vh, 500px); object-fit: contain; background: #111; border-radius: 8px; }
.preview-actions { margin: 20px 0 0; }
.preview-hint { font-size: 12px; color: #777; margin-top: 12px; }
.delete-preview { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 16px; max-height: 360px; overflow: auto; figure { margin: 0; } img { width: 100%; aspect-ratio: 1; object-fit: cover; } figcaption { font-size: 12px; } }
@media (min-width: 769px) { .mobile-grid { display: none; } }
@media (max-width: 1200px) {
    .filter-toolbar { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .filter-toolbar .admin-gallery-search { grid-column: 1 / -1; }
}
@media (max-width: 768px) {
    .admin-container { padding: 12px; }
    .desktop-table { display: none; }
    .image-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .size-large { grid-template-columns: 1fr; }
    .header-actions { width: 100%; }
    .header-actions .upload-trigger { flex: 1 1 auto; }
    .filter-toolbar { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .filter-toolbar .year-filter { grid-column: 1 / -1; }
    .display-toolbar { align-items: flex-start; }
    .display-controls { width: 100%; gap: 8px; }
    .display-controls > .ant-select { flex: 1 1 120px; }
    .preview-actions { gap: 16px; }
}
</style>
