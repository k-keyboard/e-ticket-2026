<script setup>
import { EnvironmentOutlined, SyncOutlined, SaveOutlined, EyeOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import { validateVenue, validateVenueMapUrl } from '#shared/venue'

definePageMeta({ layout: 'admin' })
useHead({ title: 'สถานที่จัดงาน | Lanna Admin' })
const auth = useAuthStore()
const headers = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const { data: eventData, pending: eventsPending, error: eventsError, refresh: refreshEvents } = await useFetch('/api/admin/event-editions', { headers })
const editionId = ref(null)
const loading = ref(false)
const saving = ref(false)
const loadedId = ref(null)
const loadError = ref('')
const previewOpen = ref(false)
const blank = () => ({ name: '', address: '', atmosphere: '', map_embed_url: '', is_published: false })
const form = reactive(blank())
const selectedEdition = computed(() => eventData.value?.editions.find(edition => edition.id === editionId.value))
const previewMap = computed(() => {
    try { return validateVenueMapUrl(form.map_embed_url) } catch { return '' }
})
let request = 0
const load = async () => {
    const currentRequest = ++request
    const id = editionId.value
    loadedId.value = null
    loadError.value = ''
    previewOpen.value = false
    Object.assign(form, blank())
    if (!id) { loading.value = false; return }
    loading.value = true
    try {
        const result = await $fetch(`/api/admin/venues/${id}`, { headers: headers.value })
        if (currentRequest !== request) return
        Object.assign(form, result.venue || blank())
        loadedId.value = id
    } catch (error) {
        if (currentRequest === request) loadError.value = error.data?.message || 'โหลดสถานที่ไม่สำเร็จ กรุณาตรวจสิทธิ์และ migration สถานที่'
    } finally { if (currentRequest === request) loading.value = false }
}
watch(editionId, load)
const save = async () => {
    if (loadedId.value !== editionId.value || !loadedId.value) return
    let venue
    try { venue = validateVenue({ ...form }) } catch (error) { return message.warning(error.message) }
    saving.value = true
    try {
        await $fetch(`/api/admin/venues/${loadedId.value}`, { method: 'PUT', headers: headers.value, body: venue })
        Object.assign(form, venue)
        message.success('บันทึกสถานที่ของปีงานนี้แล้ว')
    } catch (error) { message.error(error.data?.message || 'บันทึกไม่สำเร็จ') } finally { saving.value = false }
}
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2"><EnvironmentOutlined class="icon-gold" /> สถานที่จัดงาน</a-typography-title>
                <a-typography-text type="secondary" class="sub-title">จัดการชื่อ ที่อยู่ บรรยากาศ และแผนที่แยกตามปีงาน หน้าเว็บใช้สถานที่ของงานที่เลือกเปิดขาย</a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button aria-label="รีเฟรชรายชื่อปีงาน" :loading="eventsPending" @click="refreshEvents()"><template #icon><SyncOutlined /></template></a-button>
                <a-button :disabled="loadedId !== editionId || !loadedId || loading || saving" @click="previewOpen = true"><template #icon><EyeOutlined /></template> ดูตัวอย่าง</a-button>
                <a-button type="primary" class="gold-btn" :loading="saving" :disabled="loadedId !== editionId || !loadedId || loading" @click="save"><template #icon><SaveOutlined /></template> บันทึก</a-button>
            </a-space>
        </div>
        <a-alert v-if="eventsError" type="error" show-icon class="section-spacing" message="โหลดรายชื่อปีงานไม่สำเร็จ กรุณาตรวจสิทธิ์และการติดตั้งระบบปีงาน" />
        <a-card :bordered="false" class="shadow-sm section-spacing">
            <a-form layout="vertical">
                <a-form-item label="เลือกปีงานที่ต้องการจัดการสถานที่" required>
                    <a-select v-model:value="editionId" placeholder="เลือกงานและปี" :disabled="saving || eventsPending" :options="(eventData?.editions || []).map(edition => ({ value: edition.id, label: `${edition.name} — ${edition.event_year}${eventData?.selected_id === edition.id ? ' (งานที่เปิดขาย)' : ''}` }))" />
                </a-form-item>
            </a-form>
            <a-alert type="info" show-icon message="สถานที่แยกตามปี ไม่คัดลอกสถานที่ปีเก่าอัตโนมัติ" description="การเปลี่ยนปีจะโหลดข้อมูลของปีนั้นใหม่ กรุณาบันทึกก่อนเปลี่ยนปี ข้อมูลสถานที่ส่วนนี้แสดงบนหน้าแรก ไม่ได้แก้ข้อมูลตั๋วหรืออีเมลย้อนหลัง" />
        </a-card>
        <a-alert v-if="loadError" type="error" show-icon class="section-spacing" :message="loadError"><template #action><a-button :disabled="saving" @click="load">ลองใหม่</a-button></template></a-alert>
        <a-card v-if="editionId" :bordered="false" class="shadow-sm">
            <template #title>{{ selectedEdition?.name }} — {{ selectedEdition?.event_year }}</template>
            <a-spin :spinning="loading">
                <a-form layout="vertical" :disabled="saving || loading || loadedId !== editionId">
                    <a-form-item label="ชื่อสถานที่"><a-input v-model:value="form.name" placeholder="เช่น Ban Pao, Mae Taeng" :maxlength="255" show-count /></a-form-item>
                    <a-form-item label="ที่อยู่"><a-textarea v-model:value="form.address" placeholder="ระบุที่อยู่สถานที่จัดงาน" :rows="3" :maxlength="2000" show-count /></a-form-item>
                    <a-form-item label="คำอธิบายบรรยากาศ"><a-textarea v-model:value="form.atmosphere" placeholder="ระบุบรรยากาศและจุดเด่นของสถานที่" :rows="3" :maxlength="2000" show-count /></a-form-item>
                    <a-form-item label="Google Maps Embed URL" extra="Google Maps → แชร์ → ฝังแผนที่ → คัดลอกเฉพาะ URL ภายใน src ของ iframe ไม่ใช่โค้ด iframe ทั้งหมด">
                        <a-textarea v-model:value="form.map_embed_url" placeholder="https://www.google.com/maps/embed?pb=..." :rows="3" :maxlength="8000" />
                    </a-form-item>
                    <a-form-item label="เผยแพร่สถานที่บนหน้าเว็บ"><a-switch v-model:checked="form.is_published" checked-children="เผยแพร่" un-checked-children="แบบร่าง" /></a-form-item>
                    <a-alert type="warning" show-icon message="ต้องมีข้อมูลครบก่อนเผยแพร่ และจะแสดงเมื่อปีนี้เป็นงานที่เลือกเปิดขายเท่านั้น" />
                </a-form>
            </a-spin>
        </a-card>
        <a-empty v-else description="เลือกปีงานเพื่อเริ่มจัดการสถานที่" />
        <a-modal v-model:open="previewOpen" title="ตัวอย่างสถานที่ (ข้อมูลที่ยังไม่บันทึก)" :footer="null" :width="900">
            <h2>{{ form.name || 'ยังไม่ระบุชื่อสถานที่' }}</h2>
            <a-row :gutter="[24, 16]">
                <a-col :xs="24" :md="12"><strong>Location</strong><p class="venue-text">{{ form.address || 'ยังไม่ระบุที่อยู่' }}</p></a-col>
                <a-col :xs="24" :md="12"><strong>Atmosphere</strong><p class="venue-text">{{ form.atmosphere || 'ยังไม่ระบุบรรยากาศ' }}</p></a-col>
            </a-row>
            <iframe v-if="previewOpen && previewMap" :src="previewMap" title="ตัวอย่างแผนที่สถานที่จัดงาน" class="map-preview" loading="lazy" referrerpolicy="no-referrer" allowfullscreen></iframe>
            <a-alert v-else type="warning" show-icon message="ยังไม่มีลิงก์ Google Maps Embed ที่ถูกต้อง" />
        </a-modal>
    </div>
</template>

<style scoped>
.admin-container { padding: 24px; }
.header-wrapper { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; gap: 16px; }
.icon-gold { color: #d4af37; margin-right: 12px; }
.shadow-sm { border: 1px solid #f0f0f0; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05); }
.section-spacing { margin-bottom: 24px; }
.gold-btn:not(:disabled) { background: #001529; color: #fff; border: none; }
.gold-btn:not(:disabled):hover { background: #d4af37; color: #001529; }
.map-preview { width: 100%; height: 400px; border: 0; border-radius: 12px; }
.venue-text { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 8px; }
@media (max-width: 768px) {
    .admin-container { padding: 16px; }
    .header-wrapper { flex-direction: column; }
    .header-actions { width: 100%; flex-wrap: wrap; }
    .sub-title { display: block; font-size: 12px; }
    .map-preview { height: 300px; }
}
</style>