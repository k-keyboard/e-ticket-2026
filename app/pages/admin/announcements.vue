<script setup>
import dayjs from 'dayjs'
import { Megaphone, Plus, Pencil, Trash2, RotateCw, Upload, X } from 'lucide-vue-next'
import { message, Modal } from 'ant-design-vue'
import { ANNOUNCEMENT_BODY_LIMIT } from '#shared/announcement'

definePageMeta({ layout: 'admin' })
useHead({ title: 'จัดการประกาศสำคัญ | Lanna Admin' })

const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const { data: announcements, pending, error, refresh } = await useFetch('/api/admin/announcements', {
    headers,
    $fetch: sessionFetch,
})

const columns = [
    { title: 'ประกาศ', key: 'title' },
    { title: 'ระดับ', key: 'priority', width: 110, align: 'center' },
    { title: 'ช่วงเวลาแสดง', key: 'window', width: 220 },
    { title: 'สถานะ', key: 'status', width: 120, align: 'center' },
    { title: 'จัดการ', key: 'action', width: 120, align: 'center' },
]

const open = ref(false)
const saving = ref(false)
const uploading = ref(false)
const editingId = ref(null)
const editorInvalid = ref(false)
const imagePreviewUrl = ref('')

const form = reactive({
    title: '',
    body: '',
    body_format: 'markdown',
    image_filename: null,
    cta_label: '',
    cta_url: '',
    priority: 'normal',
    is_active: true,
    starts_at: null,
    ends_at: null,
})

const formatDateTime = (value) => value ? dayjs(value).format('DD MMM YYYY HH:mm') : 'ไม่กำหนด'

const edit = (item = null) => {
    editingId.value = item?.id ?? null
    editorInvalid.value = false
    imagePreviewUrl.value = item?.image_url || ''
    Object.assign(form, {
        title: item?.title ?? '',
        body: item?.body ?? '',
        body_format: item?.body_format ?? 'markdown',
        image_filename: item?.image_filename ?? null,
        cta_label: item?.cta_label ?? '',
        cta_url: item?.cta_url ?? '',
        priority: item?.priority ?? 'normal',
        is_active: item ? Boolean(item.is_active) : true,
        starts_at: item?.starts_at ? dayjs(item.starts_at) : null,
        ends_at: item?.ends_at ? dayjs(item.ends_at) : null,
    })
    open.value = true
}

const updateBody = (body, format) => {
    form.body = body
    form.body_format = format
}

const handleImageUpload = async ({ file, onSuccess, onError }) => {
    uploading.value = true
    try {
        const fd = new FormData()
        fd.append('file', file)
        const result = await sessionFetch('/api/admin/announcements/upload', {
            method: 'POST',
            headers: headers.value,
            body: fd,
        })
        form.image_filename = result.filename
        imagePreviewUrl.value = result.url
        message.success('อัปโหลดรูปภาพเรียบร้อยแล้ว')
        onSuccess?.(result)
    } catch (err) {
        message.error(err.data?.message || 'อัปโหลดรูปภาพไม่สำเร็จ')
        onError?.(err)
    } finally {
        uploading.value = false
    }
}

const removeImage = () => {
    form.image_filename = null
    imagePreviewUrl.value = ''
}

const save = async () => {
    if (saving.value || uploading.value || editorInvalid.value) return
    if (!form.title.trim() || !form.body.trim()) {
        message.warning('กรุณากรอกหัวข้อและข้อความประกาศ')
        return
    }
    saving.value = true
    try {
        const payload = {
            title: form.title,
            body: form.body,
            body_format: form.body_format,
            image_filename: form.image_filename,
            cta_label: form.cta_label || null,
            cta_url: form.cta_url || null,
            priority: form.priority,
            is_active: form.is_active,
            starts_at: form.starts_at ? form.starts_at.format('YYYY-MM-DD HH:mm:ss') : null,
            ends_at: form.ends_at ? form.ends_at.format('YYYY-MM-DD HH:mm:ss') : null,
        }
        await sessionFetch(editingId.value ? `/api/admin/announcements/${editingId.value}` : '/api/admin/announcements', {
            method: editingId.value ? 'PUT' : 'POST',
            headers: headers.value,
            body: payload,
        })
        message.success('บันทึกประกาศเรียบร้อยแล้ว')
        open.value = false
        await refresh()
    } catch (err) {
        message.error(err.data?.message || 'บันทึกไม่สำเร็จ')
    } finally {
        saving.value = false
    }
}

const setActive = async (item, is_active) => {
    const result = await sessionFetch(`/api/admin/announcements/${item.id}/status`, {
        method: 'PATCH',
        headers: headers.value,
        body: { is_active },
    })
    if (announcements.value) {
        announcements.value = announcements.value.map(row => row.id === item.id ? { ...row, is_active: result.is_active } : row)
    }
}

const remove = (item) => Modal.confirm({
    title: 'ยืนยันการลบประกาศ?',
    content: item.title,
    okText: 'ลบ',
    okType: 'danger',
    cancelText: 'ยกเลิก',
    centered: true,
    onOk: async () => {
        try {
            await sessionFetch(`/api/admin/announcements/${item.id}`, {
                method: 'DELETE',
                headers: headers.value,
            })
            message.success('ลบเรียบร้อยแล้ว')
            await refresh()
        } catch (err) {
            message.error(err.data?.message || 'ลบไม่สำเร็จ')
            throw err
        }
    },
})
const searchText = ref('')
const filteredAnnouncements = computed(() => {
    const term = searchText.value.trim().toLowerCase()
    if (!term) return announcements.value || []
    return (announcements.value || []).filter(item =>
        item.title?.toLowerCase().includes(term) ||
        item.body?.toLowerCase().includes(term) ||
        item.cta_label?.toLowerCase().includes(term)
    )
})
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text">
                    <Megaphone class="icon-gold" /> จัดการประกาศสำคัญ
                </a-typography-title>
                <a-typography-text type="secondary" class="sub-title">
                    ประกาศที่เปิดใช้งานจะแสดงให้ลูกค้าเห็นครั้งแรกของวันบนหน้าแรก (หลังจัดการ Cookie Consent)
                </a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" aria-label="รีเฟรชข้อมูล" :loading="pending" @click="refresh()">
                    <template #icon><RotateCw /></template>
                </a-button>
                <a-button type="primary" class="admin-btn-add" @click="edit()">
                    <template #icon><Plus /></template> เพิ่มประกาศใหม่
                </a-button>
            </a-space>
        </div>

        <a-row :gutter="[16, 16]" style="margin-bottom: 24px">
            <a-col :xs="24" :md="12" :lg="8">
                <a-input-search v-model:value="searchText" placeholder="ค้นหาหัวข้อ หรือรายละเอียดประกาศ..." size="large" enter-button allow-clear />
            </a-col>
        </a-row>

        <a-alert
            v-if="error"
            class="error-alert"
            type="error"
            show-icon
            message="โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสิทธิ์และการติดตั้งตาราง announcements"
        >
            <template #action><a-button size="small" @click="refresh()">ลองใหม่</a-button></template>
        </a-alert>

        <a-card :bordered="false" class="shadow-sm">
            <a-table :columns="columns" :data-source="filteredAnnouncements" :loading="pending" :scroll="{ x: 760 }" row-key="id">
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'title'">
                        <div class="announcement-row">
                            <img v-if="record.image_url" :src="record.image_url" :alt="record.title" class="row-thumb" />
                            <div>
                                <a-typography-text strong>{{ record.title }}</a-typography-text>
                                <div v-if="record.cta_label" class="cta-meta">ปุ่ม: {{ record.cta_label }} → {{ record.cta_url }}</div>
                            </div>
                        </div>
                    </template>
                    <template v-else-if="column.key === 'priority'">
                        <a-tag :color="record.priority === 'urgent' ? 'red' : 'gold'">
                            {{ record.priority === 'urgent' ? 'ด่วน' : 'ปกติ' }}
                        </a-tag>
                    </template>
                    <template v-else-if="column.key === 'window'">
                        <div class="window-meta">
                            <div>เริ่ม: {{ formatDateTime(record.starts_at) }}</div>
                            <div>สิ้นสุด: {{ formatDateTime(record.ends_at) }}</div>
                        </div>
                    </template>
                    <template v-else-if="column.key === 'status'">
                        <AdminStatusSwitch :checked="record.is_active" :name="record.title" :save="checked => setActive(record, checked)" />
                    </template>
                    <template v-else-if="column.key === 'action'">
                        <a-space>
                            <a-button size="small" aria-label="แก้ไขประกาศ" @click="edit(record)">
                                <template #icon><Pencil /></template>
                            </a-button>
                            <a-button size="small" danger aria-label="ลบประกาศ" @click="remove(record)">
                                <template #icon><Trash2 /></template>
                            </a-button>
                        </a-space>
                    </template>
                </template>
            </a-table>
        </a-card>

        <a-modal
            v-model:open="open"
            :title="editingId ? 'แก้ไขประกาศ' : 'เพิ่มประกาศใหม่'"
            :width="760"
            :confirm-loading="saving"
            :mask-closable="false"
            :closable="!saving"
            :cancel-button-props="{ disabled: saving }"
            :ok-button-props="{ disabled: editorInvalid || uploading }"
            ok-text="บันทึก"
            cancel-text="ยกเลิก"
            @ok="save"
        >
            <a-form v-if="open" layout="vertical" class="announcement-form">
                <a-form-item label="หัวข้อประกาศ" required>
                    <a-input v-model:value="form.title" :maxlength="200" show-count placeholder="เช่น แจ้งเปลี่ยนแปลงเวลาเปิดประตู" />
                </a-form-item>

                <a-form-item label="รูปภาพประกอบ (ไม่บังคับ)">
                    <div v-if="imagePreviewUrl" class="image-preview-box">
                        <img :src="imagePreviewUrl" alt="Preview" class="image-preview" />
                        <a-button danger size="small" class="remove-img-btn" @click="removeImage">
                            <template #icon><X /></template> ลบรูป
                        </a-button>
                    </div>
                    <a-upload
                        :show-upload-list="false"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        :custom-request="handleImageUpload"
                    >
                        <a-button :loading="uploading">
                            <template #icon><Upload /></template>
                            {{ imagePreviewUrl ? 'เปลี่ยนรูปภาพ' : 'อัปโหลดรูปภาพ' }}
                        </a-button>
                    </a-upload>
                </a-form-item>

                <a-form-item label="รายละเอียดประกาศ (รองรับการแนบลิงก์)" required>
                    <WebsitePolicyEditor
                        :model-value="form.body"
                        :plain-text="form.body_format === 'text'"
                        allow-plain-text
                        allow-links
                        active
                        label="รายละเอียดประกาศ"
                        :limit="ANNOUNCEMENT_BODY_LIMIT"
                        :disabled="saving"
                        @update:model-value="updateBody"
                        @invalid="editorInvalid = $event"
                    />
                </a-form-item>

                <a-row :gutter="16">
                    <a-col :xs="24" :sm="12">
                        <a-form-item label="ข้อความปุ่มลิงก์ (ไม่บังคับ)">
                            <a-input v-model:value="form.cta_label" :maxlength="80" placeholder="เช่น ดูรายละเอียด / จองตั๋วเลย" />
                        </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="12">
                        <a-form-item label="ลิงก์ปลายทาง (ไม่บังคับ)">
                            <a-input v-model:value="form.cta_url" :maxlength="500" placeholder="เช่น #ticket, /faq, หรือ https://..." />
                        </a-form-item>
                    </a-col>
                </a-row>

                <a-row :gutter="16">
                    <a-col :xs="24" :sm="12">
                        <a-form-item label="เริ่มแสดงตั้งแต่ (ไม่บังคับ)">
                            <a-date-picker v-model:value="form.starts_at" show-time style="width: 100%" placeholder="แสดงทันทีที่เปิดใช้งาน" />
                        </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="12">
                        <a-form-item label="หยุดแสดงเมื่อ (ไม่บังคับ)">
                            <a-date-picker v-model:value="form.ends_at" show-time style="width: 100%" placeholder="ไม่กำหนดวันหมดอายุ" />
                        </a-form-item>
                    </a-col>
                </a-row>

                <a-row :gutter="16">
                    <a-col :xs="24" :sm="12">
                        <a-form-item label="ระดับความสำคัญ">
                            <a-radio-group v-model:value="form.priority">
                                <a-radio value="normal">ปกติ</a-radio>
                                <a-radio value="urgent">ด่วน (Important Notice)</a-radio>
                            </a-radio-group>
                        </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="12">
                        <a-form-item label="สถานะการแสดงผล">
                            <a-switch v-model:checked="form.is_active" checked-children="เปิดใช้งาน" un-checked-children="ปิด" />
                        </a-form-item>
                    </a-col>
                </a-row>
            </a-form>
        </a-modal>
    </div>
</template>

<style scoped lang="scss">
.admin-container { padding: 24px; }
.header-wrapper {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    margin-bottom: 24px;
}
.title-text { display: flex; align-items: center; gap: 10px; margin: 0 !important; }
.icon-gold { color: #d4af37; }
.gold-btn { background: #d4af37; border-color: #d4af37; color: #020617; font-weight: 600; }
.error-alert { margin-bottom: 16px; }
.announcement-row { display: flex; align-items: center; gap: 12px; }
.row-thumb { width: 56px; height: 40px; object-fit: cover; border-radius: 6px; flex-shrink: 0; }
.cta-meta, .window-meta { font-size: 12px; color: #64748b; }
.image-preview-box { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 10px; }
.image-preview { max-width: 240px; max-height: 150px; border-radius: 8px; object-fit: cover; }
</style>
