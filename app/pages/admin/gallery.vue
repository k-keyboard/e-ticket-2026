<script setup>
import { PlusOutlined, DeleteOutlined, EditOutlined, PictureOutlined, SyncOutlined, CloudUploadOutlined } from '@ant-design/icons-vue'
import { message, Modal } from 'ant-design-vue'

// 1. Setup Layout & Meta
definePageMeta({ layout: 'admin' })
useHead({ title: 'จัดการแกลเลอรี | Lanna Admin' })

const auth = useAuthStore()
const headers = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const selectedYear = ref('latest')
const page = ref(1)
const pageSize = 24
const selectedIds = ref([])
const query = computed(() => ({ year: selectedYear.value, limit: pageSize, offset: (page.value - 1) * pageSize }))
const {
    data: galleryResult,
    pending,
    error,
    refresh,
} = await useFetch('/api/admin/gallery', { headers, query })
const gallery = computed(() => galleryResult.value?.items || [])
const yearOptions = computed(() => [
    { label: 'ปีล่าสุดที่มีข้อมูล', value: 'latest' },
    { label: 'ทุกปี', value: 'all' },
    ...(galleryResult.value?.years || []).map(year => ({ label: String(year), value: String(year) })),
    { label: `ยังไม่ระบุปี (${galleryResult.value?.unassignedCount || 0})`, value: 'unassigned' },
])
watch(selectedYear, () => { page.value = 1; selectedIds.value = [] })
watch(page, () => { selectedIds.value = [] })
const uploadYear = ref(new Date().getFullYear())
const captions = reactive({})
const editOpen = ref(false)
const saving = ref(false)
const editForm = reactive({ id: null, event_year: null, caption: '' })
const bulkYear = ref(new Date().getFullYear())
const bulkSaving = ref(false)
const isValidYear = year => Number.isInteger(year) && year >= 1900 && year <= 9999
const changeYear = async () => {
    if (!selectedIds.value.length || !isValidYear(bulkYear.value)) return message.warning('เลือกรูปและระบุปี ค.ศ. ให้ถูกต้อง')
    bulkSaving.value = true
    try {
        await $fetch('/api/admin/gallery/year', { method: 'PUT', headers: headers.value, body: { ids: selectedIds.value, event_year: bulkYear.value } })
        message.success('กำหนดปีให้รูปที่เลือกแล้ว')
        selectedIds.value = []
        page.value = 1
        await refresh()
    } catch (err) { message.error(err.data?.message || 'เปลี่ยนปีไม่สำเร็จ') }
    finally { bulkSaving.value = false }
}
const openEdit = img => {
    Object.assign(editForm, { id: img.id, event_year: img.event_year, caption: img.caption || '' })
    editOpen.value = true
}
const saveEdit = async () => {
    if (!isValidYear(editForm.event_year)) return message.warning('กรุณาระบุปีที่จัดงานเป็น ค.ศ.')
    saving.value = true
    try {
        await $fetch(`/api/gallery/${editForm.id}`, { method: 'PUT', headers: headers.value, body: { event_year: editForm.event_year, caption: editForm.caption } })
        message.success('บันทึกข้อมูลรูปแล้ว')
        editOpen.value = false
        page.value = 1
        await refresh()
    } catch (err) { message.error(err.data?.message || 'บันทึกไม่สำเร็จ') }
    finally { saving.value = false }
}

// 3. States
const fileList = ref([])
const uploading = ref(false)

// 4. Upload Handler
const handleUpload = async () => {
    if (fileList.value.length === 0) return message.warning('กรุณาเลือกรูปภาพอย่างน้อย 1 รูป')
    if (fileList.value.length > 100) return message.warning('อัปโหลดได้สูงสุด 100 รูปต่อครั้ง')
    if (!isValidYear(uploadYear.value)) return message.warning('กรุณาระบุปีที่จัดงานเป็น ค.ศ.')

    const formData = new FormData()
    formData.append('event_year', String(uploadYear.value))
    formData.append('captions', JSON.stringify(fileList.value.map(file => captions[file.uid] || '')))
    fileList.value.forEach((file) => {
        formData.append('images', file.originFileObj)
    })

    uploading.value = true
    try {
        await $fetch('/api/gallery/upload', {
            method: 'POST',
            headers: headers.value,
            body: formData,
        })
        message.success('อัปโหลดรูปภาพสำเร็จ')
        fileList.value = []
        Object.keys(captions).forEach(key => delete captions[key])
        selectedYear.value = String(uploadYear.value)
        page.value = 1
        await refresh()
    } catch (err) {
        message.error('อัปโหลดไม่สำเร็จ: ' + (err.statusMessage || err.message))
        await refresh()
    } finally {
        uploading.value = false
    }
}

// 5. Delete Handler
const handleDelete = (id) => {
    Modal.confirm({
        title: 'ยืนยันการลบรูปภาพ?',
        content: 'รูปภาพนี้จะถูกนำออกจากหน้าเว็บไซต์และไม่สามารถกู้คืนได้',
        okText: 'ลบรูปภาพ',
        okType: 'danger',
        cancelText: 'ยกเลิก',
        centered: true,
        onOk: async () => {
            try {
                await $fetch(`/api/gallery/${id}`, { method: 'DELETE', headers: headers.value })
                message.success('ลบรูปภาพสำเร็จ')
                selectedIds.value = selectedIds.value.filter(value => value !== id)
                if (gallery.value.length === 1 && page.value > 1) page.value--
                await refresh()
            } catch (err) {
                message.error('ลบไม่สำเร็จ')
            }
        },
    })
}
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
            <a-space class="header-actions">
                <a-button @click="refresh" :loading="pending">
                    <template #icon><SyncOutlined /></template>
                </a-button>
            </a-space>
        </div>

        <a-alert v-if="error" type="error" show-icon class="gallery-error" message="โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสิทธิ์และ import SQL ปรับตาราง Gallery ก่อนใช้งาน" />

        <a-card :bordered="false" class="shadow-sm upload-card">
            <template #title>
                <a-space><CloudUploadOutlined /> <span>อัปโหลดรูปภาพใหม่</span></a-space>
            </template>

            <a-form layout="vertical">
                <a-form-item label="ปีที่จัดงาน (ค.ศ.) — ใช้กับรูปทั้งหมดในชุดนี้" required>
                    <a-input-number v-model:value="uploadYear" :min="1900" :max="9999" :precision="0" :disabled="uploading" />
                </a-form-item>
            </a-form>
            <a-upload-dragger
                v-model:file-list="fileList"
                name="images"
                :multiple="true"
                :before-upload="() => false"
                accept="image/jpeg,image/png,image/webp,image/gif"
                :disabled="uploading"
                class="responsive-dragger"
            >
                <p class="ant-upload-drag-icon">
                    <picture-outlined class="icon-gold-thin" />
                </p>
                <p class="ant-upload-text">คลิกหรือลากไฟล์รูปภาพมาวางที่นี่</p>
                <p class="ant-upload-hint desktop-only">รองรับการอัปโหลดครั้งละหลายรูป ขนาดไม่เกิน 5MB ต่อไฟล์</p>
            </a-upload-dragger>

            <div v-for="file in fileList" :key="file.uid" class="caption-field">
                <label :for="`caption-${file.uid}`">{{ file.name }} — คำบรรยาย (ไม่บังคับ)</label>
                <a-textarea :id="`caption-${file.uid}`" v-model:value="captions[file.uid]" :maxlength="1000" :rows="2" :disabled="uploading" placeholder="เว้นว่างได้" />
            </div>

            <div class="upload-actions">
                <a-button
                    type="primary"
                    size="large"
                    class="gold-btn"
                    :loading="uploading"
                    :disabled="fileList.length === 0"
                    @click="handleUpload"
                    block
                >
                    <template #icon><PlusOutlined /></template> เริ่มการอัปโหลด ({{ fileList.length }})
                </a-button>
            </div>
        </a-card>

        <a-card :bordered="false" class="shadow-sm gallery-list-card" title="รูปภาพทั้งหมดในแกลเลอรี">
            <div class="gallery-toolbar">
                <label>ปีที่จัดงาน <a-select v-model:value="selectedYear" :options="yearOptions" class="year-filter" aria-label="กรองปีที่จัดงาน" /></label>
                <span v-if="galleryResult">{{ galleryResult.total }} รูป</span>
            </div>
            <div class="bulk-toolbar">
                <a-checkbox :checked="gallery.length > 0 && selectedIds.length === gallery.length" :indeterminate="selectedIds.length > 0 && selectedIds.length < gallery.length" :disabled="!gallery.length || bulkSaving" @change="event => selectedIds = event.target.checked ? gallery.map(img => img.id) : []">เลือกทั้งหมดในหน้านี้</a-checkbox>
                <span>เลือก {{ selectedIds.length }} รูป</span>
                <a-input-number v-model:value="bulkYear" :min="1900" :max="9999" :precision="0" aria-label="ปีสำหรับรูปที่เลือก" />
                <a-button :disabled="!selectedIds.length" :loading="bulkSaving" @click="changeYear">กำหนดปีให้รูปที่เลือก</a-button>
            </div>
            <div v-if="pending" class="loading-state">
                <a-spin size="large" />
            </div>

            <div v-else-if="gallery?.length > 0">
                <a-row :gutter="[12, 12]">
                    <a-col v-for="img in gallery" :key="img.id" :xs="12" :sm="8" :md="6" :lg="4">
                        <a-checkbox :checked="selectedIds.includes(img.id)" class="image-select" :disabled="bulkSaving" @change="event => selectedIds = event.target.checked ? [...selectedIds, img.id] : selectedIds.filter(id => id !== img.id)">เลือกรูป</a-checkbox>
                        <div class="gallery-item-admin">
                            <img :src="img.url" class="thumbnail" :alt="img.caption || 'Gallery image'" />
                            <div class="item-actions">
                                <a-button type="primary" shape="circle" size="small" aria-label="แก้ไขปีและคำบรรยาย" @click="openEdit(img)"><template #icon><EditOutlined /></template></a-button>
                                <a-button
                                    type="primary"
                                    danger
                                    shape="circle"
                                    size="small"
                                    @click="handleDelete(img.id)"
                                >
                                    <template #icon><delete-outlined /></template>
                                </a-button>
                            </div>
                        </div>
                        <a-tag class="image-year" :color="img.event_year ? 'blue' : 'orange'">{{ img.event_year || 'ยังไม่ระบุปี' }}</a-tag>
                        <p v-if="img.caption" class="image-caption">{{ img.caption }}</p>
                    </a-col>
                </a-row>
            </div>

            <a-empty v-else description="ยังไม่มีรูปภาพในแกลเลอรี" />
            <a-pagination v-if="galleryResult?.total > pageSize" v-model:current="page" :total="galleryResult.total" :page-size="pageSize" :show-size-changer="false" class="gallery-pagination" />
        </a-card>
        <a-modal v-model:open="editOpen" title="แก้ไขปีและคำบรรยาย" :confirm-loading="saving" :closable="!saving" :mask-closable="false" :cancel-button-props="{ disabled: saving }" ok-text="บันทึก" cancel-text="ยกเลิก" @ok="saveEdit">
            <a-form layout="vertical">
                <a-form-item label="ปีที่จัดงาน (ค.ศ.)" required><a-input-number v-model:value="editForm.event_year" :min="1900" :max="9999" :precision="0" /></a-form-item>
                <a-form-item label="คำบรรยาย (ไม่บังคับ)"><a-textarea v-model:value="editForm.caption" :rows="4" :maxlength="1000" show-count /></a-form-item>
            </a-form>
        </a-modal>
    </div>
</template>

<style scoped lang="scss">
// Common Layout
.gallery-toolbar, .bulk-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
.year-filter { min-width: 210px; margin-left: 8px; }
.caption-field { margin-top: 16px; label { display: block; margin-bottom: 6px; overflow-wrap: anywhere; } }
.gallery-error { margin-bottom: 24px; }
.image-select { margin-bottom: 8px; }
.image-year { margin-top: 8px; }
.image-caption { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; margin: 8px 0; }
.gallery-pagination { margin-top: 24px; text-align: right; }
.item-actions { gap: 8px; }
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

.icon-gold-thin {
    color: #d4af37;
}

.shadow-sm {
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
    border: 1px solid #f0f0f0;
}

// Upload Component
.upload-card {
    margin-bottom: 24px;

    .upload-actions {
        margin-top: 16px;
        display: flex;
        justify-content: flex-end;
    }
}

.gold-btn {
    background-color: #001529;
    border: none;
    height: 44px;
    padding: 0 32px;
    border-radius: 8px;
    transition: all 0.3s;

    &:hover {
        background-color: #d4af37 !important;
        color: #001529 !important;
    }

    &:disabled {
        background-color: #f5f5f5;
        color: rgba(0, 0, 0, 0.25);
    }
}

// Gallery Grid
.gallery-item-admin {
    position: relative;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #f0f0f0;
    aspect-ratio: 1 / 1;
    background: #fafafa;

    .thumbnail {
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 0.4s ease;
    }

    .item-actions {
        position: absolute;
        inset: 0;
        background: rgba(0, 15, 30, 0.5);
        display: flex;
        justify-content: center;
        align-items: center;
        opacity: 0;
        transition: opacity 0.3s;
        backdrop-filter: blur(1px);
    }

    // บน Desktop ให้โชว์เมื่อ Hover
    @media (min-width: 769px) {
        &:hover {
            .thumbnail {
                transform: scale(1.1);
            }
            .item-actions {
                opacity: 1;
            }
        }
    }

    // บน Mobile ให้เห็นปุ่มลบได้ง่ายขึ้น หรือเห็นตลอดไปเลย
    @media (max-width: 768px) {
        .item-actions {
            opacity: 1;
            background: transparent;
            align-items: flex-end;
            justify-content: flex-end;
            padding: 4px;
            pointer-events: none; // ให้คลิกผ่านไปที่รูปได้ (ถ้ามี)

            button {
                pointer-events: auto; // แต่ตัวปุ่มต้องกดได้
                box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
            }
        }
    }
}

.loading-state {
    padding: 60px 0;
    text-align: center;
}

// Responsive Logic
@media (max-width: 768px) {
    .admin-container {
        padding: 16px;
    }

    .header-wrapper {
        flex-direction: column;
        gap: 12px;
    }

    .header-actions {
        width: 100%;
        .ant-btn {
            width: 100%;
        }
    }

    .sub-title {
        display: block;
        font-size: 12px;
    }

    .desktop-only {
        display: none;
    }

    .upload-card .upload-actions {
        width: 100%;
    }

    // ปรับ Grid ในมือถือให้เห็นแถวละ 3 รูป (xs=8)
    :deep(.ant-row) {
        margin-left: -6px !important;
        margin-right: -6px !important;
    }
    :deep(.ant-col) {
        padding-left: 6px !important;
        padding-right: 6px !important;
    }
}
</style>
