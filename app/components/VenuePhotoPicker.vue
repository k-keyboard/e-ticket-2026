<script setup>
import { MAX_VENUE_PHOTOS } from '#shared/venue'

const props = defineProps({ open: Boolean, photos: { type: Array, required: true }, headers: { type: Object, required: true } })
const emit = defineEmits(['update:open', 'select'])

const pageSize = 24
const page = ref(1)
const searchInput = ref('')
const search = ref('')
const result = ref(null)
const pending = ref(false)
const failed = ref(false)
const selected = ref([])
const attachedIds = computed(() => new Set(props.photos.map(photo => photo.id)))
const atLimit = computed(() => props.photos.length + selected.value.length >= MAX_VENUE_PHOTOS)
let request = 0

const load = async () => {
    const current = ++request
    result.value = null
    failed.value = false
    pending.value = true
    try {
        const data = await $fetch('/api/admin/gallery', {
            headers: props.headers,
            query: { year: 'unassigned', search: search.value, limit: pageSize, offset: (page.value - 1) * pageSize },
        })
        if (current === request) result.value = data
    } catch {
        if (current === request) failed.value = true
    } finally {
        if (current === request) pending.value = false
    }
}

watch(() => props.open, open => {
    if (!open) { request++; return }
    selected.value = []
    page.value = 1
    searchInput.value = ''
    search.value = ''
    load()
})
const searchPhotos = () => { page.value = 1; search.value = searchInput.value.trim(); load() }
const changePage = value => { page.value = value; load() }
const isSelected = id => selected.value.some(photo => photo.id === id)
const toggle = (photo, checked) => {
    if (!checked) selected.value = selected.value.filter(item => item.id !== photo.id)
    else if (!atLimit.value && !attachedIds.value.has(photo.id) && !isSelected(photo.id)) {
        selected.value.push({ ...photo, label: '' })
    }
}
const close = () => emit('update:open', false)
const confirm = () => { emit('select', selected.value); close() }
</script>

<template>
    <a-modal :open="open" title="เลือกรูปที่ยังไม่ระบุปี" :width="850" :mask-closable="false" @cancel="close">
        <AdminGallerySearch v-model:value="searchInput" aria-label="ค้นหารูป" placeholder="ค้นหาชื่อไฟล์หรือคำบรรยาย" @search="searchPhotos" />
        <a-alert v-if="failed" type="error" show-icon class="picker-message" message="โหลดแกลเลอรีไม่สำเร็จ">
            <template #action><a-button size="small" @click="load">ลองใหม่</a-button></template>
        </a-alert>
        <a-spin v-else :spinning="pending">
            <div v-if="result?.items.length" class="picker-grid">
                <AdminGalleryPhotoCard v-for="photo in result.items" :key="photo.id" :photo="photo"
                    :selected="isSelected(photo.id)" :attached="attachedIds.has(photo.id)"
                    :disabled="atLimit && !isSelected(photo.id)" @select="toggle(photo, $event)" />
            </div>
            <a-empty v-else-if="!pending" :description="search ? 'ไม่พบรูปที่ตรงกับคำค้น' : 'ยังไม่มีรูปที่ไม่ระบุปี อัปโหลดได้จากเมนูจัดการแกลเลอรี'" />
        </a-spin>
        <a-pagination v-if="result?.total > pageSize" :current="page" :total="result.total" :page-size="pageSize" :show-size-changer="false" class="picker-message" @change="changePage" />
        <template #footer>
            <span class="picker-count" role="status">แนบ {{ photos.length + selected.length }} / {{ MAX_VENUE_PHOTOS }} รูป</span>
            <a-button @click="close">ยกเลิก</a-button>
            <a-button type="primary" :disabled="!selected.length" @click="confirm">เพิ่ม {{ selected.length }} รูป</a-button>
        </template>
    </a-modal>
</template>

<style scoped>
.picker-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 16px; margin-top: 12px; max-height: 50dvh; overflow-y: auto; padding: 1px; }
.picker-message { margin-top: 12px; }
.picker-count { margin-inline-end: 8px; }
@media (max-width: 768px) {
    .picker-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
}
</style>