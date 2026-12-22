<script setup>
import { CloudUploadOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons-vue'
import { message, Modal } from 'ant-design-vue'
import { galleryUploadFileError, releaseGalleryPreviews } from '~/utils/galleryUpload'

const props = defineProps({ open: Boolean, years: { type: Array, default: () => [] }, initialYear: Number, initialUnassigned: Boolean })
const emit = defineEmits(['update:open', 'uploaded', 'changed', 'removed', 'upload-failed'])
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const fileInput = ref(null)
const items = ref([])
const year = ref()
const unassigned = ref(false)
const uploading = ref(false)
const uploadError = ref('')
const dragActive = ref(false)
const preview = ref(null)
let sequence = 0
const validYear = computed(() => unassigned.value || props.years.some(item => item.year === year.value))
watch(() => props.open, open => {
    if (open) {
        year.value = props.years.some(item => item.year === props.initialYear) ? props.initialYear : undefined
        unassigned.value = props.initialUnassigned
    }
})
watch(() => props.years, years => {
    if (year.value && !years.some(item => item.year === year.value)) year.value = undefined
})
const release = files => releaseGalleryPreviews(files, url => URL.revokeObjectURL(url))
const reset = () => {
    preview.value = null
    release(items.value)
    items.value = []
    uploadError.value = ''
    dragActive.value = false
    if (fileInput.value) fileInput.value.value = ''
}
const close = () => { reset(); emit('update:open', false) }
const requestClose = () => {
    if (uploading.value) return
    if (!items.value.length) return close()
    Modal.confirm({ title: 'ยกเลิกชุดอัปโหลดนี้?', content: `มีรูปที่ยังไม่ได้อัปโหลด ${items.value.length} รูป การยกเลิกจะล้างเฉพาะรายการนี้ ไม่ลบไฟล์ในเครื่องหรือรูปบนเว็บไซต์`, okText: 'ทิ้งชุดอัปโหลด', cancelText: 'เลือกต่อ', onOk: close })
}
const clearAll = () => {
    if (uploading.value) return
    Modal.confirm({ title: `นำรูปทั้ง ${items.value.length} รูปออกจากชุดอัปโหลด?`, content: 'ไม่ลบไฟล์ในเครื่องหรือรูปบนเว็บไซต์', okText: 'ล้างรายการ', cancelText: 'ยกเลิก', onOk: reset })
}
const addFiles = files => {
    if (uploading.value) return
    const errors = []
    for (const file of Array.from(files || [])) {
        const error = galleryUploadFileError(file, items.value.length)
        if (error) { errors.push(`${file.name}: ${error}`); continue }
        items.value.push({ id: ++sequence, file, url: URL.createObjectURL(file), caption: '', broken: false })
    }
    if (errors.length) Modal.warning({ title: `มีไฟล์ที่เพิ่มไม่ได้ ${errors.length} ไฟล์`, content: errors.slice(0, 5).join('\n') + (errors.length > 5 ? '\n…และไฟล์อื่น ๆ' : ''), okText: 'รับทราบ' })
}
const pickFiles = event => {
    addFiles(event.target.files)
    // Allow choosing the same file again after removing it.
    event.target.value = ''
}
const dropFiles = event => { dragActive.value = false; addFiles(event.dataTransfer?.files) }
const remove = item => {
    if (uploading.value) return
    if (preview.value?.id === item.id) preview.value = null
    release([item])
    items.value = items.value.filter(file => file.id !== item.id)
}
const beforeUnload = event => {
    if (props.open && (items.value.length || uploading.value)) { event.preventDefault(); event.returnValue = '' }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => { window.removeEventListener('beforeunload', beforeUnload); release(items.value) })
onBeforeRouteLeave(() => {
    if (!props.open) return true
    if (uploading.value) { message.warning('กรุณารอให้อัปโหลดเสร็จก่อนออกจากหน้า'); return false }
    if (!items.value.length) return true
    return new Promise(resolve => Modal.confirm({ title: 'มีรูปที่ยังไม่ได้อัปโหลด', content: 'ออกจากหน้าและทิ้งชุดอัปโหลดนี้?', okText: 'ออกจากหน้า', cancelText: 'เลือกต่อ', onOk: () => resolve(true), onCancel: () => resolve(false) }))
})
const upload = async () => {
    if (uploading.value) return
    if (!items.value.length || !validYear.value) return message.warning('กรุณาเลือกรูปและปีที่จัดงาน')
    if (items.value.some(item => item.broken)) return message.warning('กรุณานำไฟล์ที่เปิดภาพไม่ได้ออกก่อนอัปโหลด')
    const selectedYear = unassigned.value ? 'unassigned' : year.value
    const body = new FormData()
    body.append('event_year', String(selectedYear))
    body.append('captions', JSON.stringify(items.value.map(item => item.caption)))
    items.value.forEach(item => body.append('images', item.file, item.file.name))
    uploading.value = true
    try {
        await sessionFetch('/api/gallery/upload', { method: 'POST', headers: { Authorization: `Bearer ${auth.token}` }, body, retry: 0 })
        close()
        message.success('อัปโหลดรูปภาพสำเร็จ')
        emit('uploaded', selectedYear)
    } catch (error) {
        uploadError.value = error.data?.message || error.statusMessage || 'อัปโหลดไม่สำเร็จ'
        emit('upload-failed')
    } finally { uploading.value = false }
}
const requestUpload = () => {
    if (uploading.value) return
    if (!uploadError.value) return upload()
    Modal.confirm({ title: 'ตรวจสอบรูปที่อัปโหลดไปแล้วก่อนลองใหม่', content: 'คำขอก่อนหน้าอาจสำเร็จบางรูปแล้ว การส่งซ้ำอาจทำให้รูปซ้ำ คุณตรวจสอบรายการแล้วและต้องการส่งชุดนี้อีกครั้งหรือไม่?', okText: 'ตรวจแล้ว ส่งอีกครั้ง', cancelText: 'กลับไปตรวจสอบ', onOk: upload })
}
</script>

<template>
    <a-modal :open="open" title="อัปโหลดรูปภาพใหม่" :width="1000" class="gallery-upload-modal" :style="{ top: '20px' }" :body-style="{ padding: 0 }" :closable="!uploading" :mask-closable="false" :keyboard="!uploading" @cancel="requestClose">
        <div class="upload-body">
            <div class="upload-settings">
                <a-form layout="vertical">
                    <a-form-item label="ปีที่จัดงาน (ค.ศ.) — ใช้กับรูปทั้งหมดในชุดนี้" :required="!unassigned">
                        <GalleryYearSelect v-model:value="year" :years="years" :disabled="uploading || unassigned" @changed="emit('changed')" @removed="emit('removed', $event)" />
                        <a-checkbox v-model:checked="unassigned" :disabled="uploading" class="unassigned-option">ไม่ระบุปี (เช่น รูปเส้นทางหรือผังโซน)</a-checkbox>
                    </a-form-item>
                </a-form>
                <input ref="fileInput" class="file-input" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" aria-label="เลือกไฟล์รูปภาพ" :disabled="uploading" @change="pickFiles" />
                <div :class="['upload-dropzone', { dragging: dragActive, disabled: uploading }]" @dragover.prevent="dragActive = !uploading" @dragleave.prevent="dragActive = false" @drop.prevent="dropFiles">
                    <CloudUploadOutlined class="upload-icon" />
                    <span>ลากรูปมาวาง หรือ <a-button :disabled="uploading" @click="fileInput?.click()">เลือกรูปภาพ</a-button></span>
                    <small>JPEG, PNG, WebP, GIF · ไม่เกิน 5MB ต่อรูป · สูงสุด 100 รูป</small>
                </div>
                <div class="queue-toolbar"><strong>เลือกแล้ว {{ items.length }} / 100 รูป</strong><a-space><a-button :disabled="uploading || items.length >= 100" @click="fileInput?.click()"><PlusOutlined /> เพิ่มรูป</a-button><a-button danger :disabled="uploading || !items.length" @click="clearAll">ล้างทั้งหมด</a-button></a-space></div>
                <a-alert v-if="uploadError" type="error" show-icon :message="uploadError" description="บางรูปอาจอัปโหลดแล้ว กรุณาตรวจรายการก่อนส่งซ้ำเพื่อป้องกันรูปซ้ำ รายการที่เลือกยังคงอยู่" />
            </div>
            <div class="upload-queue" aria-label="รูปที่เตรียมอัปโหลด" :aria-busy="uploading">
                <a-empty v-if="!items.length" description="เลือกรูปเพื่อดูตัวอย่างก่อนอัปโหลด" />
                <div v-else class="upload-grid">
                    <article v-for="item in items" :key="item.id" class="upload-file-card">
                        <div class="upload-thumbnail">
                            <button class="preview-button" :disabled="uploading || item.broken" :aria-label="`ดูตัวอย่าง ${item.file.name}`" @click="preview = item"><img :src="item.url" :alt="item.file.name" @error="item.broken = true" /><span v-if="item.broken" class="broken-image">เปิดภาพไม่ได้ กรุณานำออก</span></button>
                            <a-button class="remove-file" shape="circle" danger :disabled="uploading" :aria-label="`นำ ${item.file.name} ออกจากชุดอัปโหลด`" title="นำออกจากชุดอัปโหลด" @click="remove(item)"><DeleteOutlined /></a-button>
                        </div>
                        <div class="file-details"><p class="file-name" :title="item.file.name">{{ item.file.name }}</p><small>{{ (item.file.size / 1024 / 1024).toFixed(2) }} MB</small><label :for="`upload-caption-${item.id}`">คำบรรยาย (ไม่บังคับ)</label><a-textarea :id="`upload-caption-${item.id}`" v-model:value="item.caption" :disabled="uploading" :rows="2" :maxlength="1000" placeholder="เว้นว่างได้" /></div>
                    </article>
                </div>
            </div>
        </div>
        <template #footer><div class="upload-footer"><span>{{ uploading ? 'กำลังอัปโหลด กรุณาอย่าปิดหน้านี้…' : 'คลิกรูปเพื่อดูภาพใหญ่ · นำรูปออกได้จากมุมขวาบน' }}</span><a-space><a-button :disabled="uploading" @click="requestClose">ยกเลิก</a-button><a-button type="primary" :loading="uploading" :disabled="!items.length || !validYear || items.some(item => item.broken)" @click="requestUpload">{{ uploadError ? 'ลองอัปโหลดอีกครั้ง' : 'อัปโหลด' }} {{ items.length }} รูป</a-button></a-space></div></template>
    </a-modal>
    <a-modal :open="!!preview" :title="preview?.file.name" :width="900" :footer="null" @cancel="preview = null"><img v-if="preview" :src="preview.url" :alt="preview.file.name" class="upload-large-preview" /></a-modal>
</template>

<style scoped lang="scss">
.upload-body { height: min(680px, calc(100dvh - 190px)); min-height: 220px; display: flex; flex-direction: column; }
.upload-settings { flex: none; padding: 8px 20px 12px; :deep(.ant-form-item) { margin-bottom: 12px; } }
.unassigned-option { display: flex; margin: 8px 0 0; }
.file-input { display: none; }
.upload-dropzone { border: 1px dashed #cbd5e1; background: #fafafa; border-radius: 8px; padding: 12px; display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px; small { color: #777; } &.dragging { border-color: #1677ff; background: #e6f4ff; } &.disabled { opacity: .6; } }
.upload-icon { color: #d4af37; font-size: 28px; }
.queue-toolbar, .upload-footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.queue-toolbar { margin-top: 12px; }
.upload-settings :deep(.ant-alert) { margin-top: 10px; max-height: 110px; overflow: auto; }
.upload-queue { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 20px 12px; flex: 1; }
.upload-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
.upload-file-card { border: 1px solid #e8e8e8; border-radius: 8px; overflow: hidden; min-width: 0; }
.upload-thumbnail { position: relative; background: #f3f4f6; }
.preview-button { border: none; padding: 0; width: 100%; height: 150px; display: block; cursor: zoom-in; background: transparent; img { width: 100%; height: 100%; object-fit: contain; } &:focus-visible { outline: 3px solid #1677ff; outline-offset: -3px; } }
.remove-file { position: absolute; top: 8px; right: 8px; background: white; box-shadow: 0 1px 6px #0003; }
.broken-image { position: absolute; inset: 50% 0 auto; font-size: 12px; color: #cf1322; background: white; }
.file-details { padding: 10px; label { display: block; font-size: 12px; margin: 8px 0 4px; } small { color: #777; } }
.file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin: 0 0 4px; font-weight: 500; }
.upload-footer > span { color: #777; font-size: 12px; }
.upload-large-preview { width: 100%; max-height: 70dvh; object-fit: contain; background: #111; }
@media (max-width: 600px) {
    .upload-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .preview-button { height: 115px; }
    .upload-dropzone { padding: 8px; small { font-size: 11px; } }
    .upload-body { height: calc(100dvh - 210px); }
    .upload-settings { padding: 8px 12px; }
    .upload-queue { padding: 4px 12px 12px; }
    .upload-footer { justify-content: flex-end; }
    .upload-footer > span { display: none; }
}
@media (max-width: 360px) { .upload-grid { grid-template-columns: 1fr; } }
</style>