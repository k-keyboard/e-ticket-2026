<script setup>
import { describeProtectedApiError } from '#shared/protectedApiError'
import { describeEventEditionError } from '#shared/eventEditionError'
import { EnvironmentOutlined, SyncOutlined, SaveOutlined, EyeOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import { MAX_VENUE_PHOTOS, MAX_VENUE_PHOTO_LABEL, validateVenue, validateVenueMapUrl, validateVenuePhotos } from '#shared/venue'

definePageMeta({ layout: 'admin' })
useHead({ title: 'สถานที่จัดงาน | Lanna Admin' })
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const { data: eventData, pending: eventsPending, error: eventsError, refresh: refreshEvents } = await useFetch('/api/admin/event-editions', { headers, $fetch: sessionFetch })
const { data: venueStatuses, pending: statusesPending, error: statusesError, refresh: refreshStatuses } = await useFetch('/api/admin/venues', { headers, $fetch: sessionFetch })
const refreshList = () => Promise.all([refreshEvents(), refreshStatuses()])
const venueRows = computed(() => (eventData.value?.editions || []).map(edition => ({
    ...edition, venue: venueStatuses.value?.find(venue => venue.event_edition_id === edition.id),
})))
const venueColumns = [{ title: 'ปีงาน', key: 'edition' }, { title: 'สถานะสถานที่', key: 'status' }]
const editionId = ref(null)
const loading = ref(false)
const saving = ref(false)
const loadedId = ref(null)
const loadError = ref('')
const previewOpen = ref(false)
const pickerOpen = ref(false)
const blank = () => ({ name: '', address: '', atmosphere: '', map_embed_url: '', is_published: false, photos: [] })
const form = reactive(blank())
const statusSaving = ref(false)
const syncVenueStatus = (id, is_published) => {
    venueStatuses.value = [...(venueStatuses.value || []).filter(item => item.event_edition_id !== id), { event_edition_id: id, is_published }]
}
const setPublished = async (id, is_published) => {
    statusSaving.value = true
    try {
        const result = await sessionFetch(`/api/admin/venues/${id}/status`, { method: 'PATCH', headers: headers.value, body: { is_published } })
        syncVenueStatus(id, result.is_published)
        if (loadedId.value === id) form.is_published = result.is_published
    } finally { statusSaving.value = false }
}
const movePhoto = (index, direction) => {
    const target = index + direction
    if (target < 0 || target >= form.photos.length) return
    const [photo] = form.photos.splice(index, 1)
    form.photos.splice(target, 0, photo)
}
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
    pickerOpen.value = false
    Object.assign(form, blank())
    if (!id) { loading.value = false; return }
    loading.value = true
    try {
        const result = await sessionFetch(`/api/admin/venues/${id}`, { headers: headers.value })
        if (currentRequest !== request) return
        Object.assign(form, result.venue || blank())
        loadedId.value = id
    } catch (error) {
        if (currentRequest === request) loadError.value = describeProtectedApiError(error, 'โหลดสถานที่ไม่สำเร็จ กรุณาลองใหม่')
    } finally { if (currentRequest === request) loading.value = false }
}
watch(editionId, load)
const save = async () => {
    if (loadedId.value !== editionId.value || !loadedId.value || statusSaving.value) return
    let venue, photos
    try {
        venue = validateVenue({ ...form })
        photos = validateVenuePhotos(form.photos)
    } catch (error) { return message.warning(error.message) }
    saving.value = true
    try {
        await sessionFetch(`/api/admin/venues/${loadedId.value}`, { method: 'PUT', headers: headers.value, body: { ...venue, photos } })
        Object.assign(form, venue)
        syncVenueStatus(loadedId.value, venue.is_published)
        form.photos.forEach((photo, index) => { photo.label = photos[index].label })
        message.success('บันทึกสถานที่ของปีงานนี้แล้ว')
    } catch (error) { message.error(describeProtectedApiError(error, error.data?.message || 'บันทึกไม่สำเร็จ')) } finally { saving.value = false }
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
                <a-button aria-label="รีเฟรชรายชื่อปีงานและสถานะสถานที่" :loading="eventsPending || statusesPending" @click="refreshList()"><template #icon><SyncOutlined /></template></a-button>
                <a-button :disabled="loadedId !== editionId || !loadedId || loading || saving" @click="previewOpen = true"><template #icon><EyeOutlined /></template> ดูตัวอย่าง</a-button>
                <a-button type="primary" class="gold-btn" :loading="saving" :disabled="loadedId !== editionId || !loadedId || loading || statusSaving" @click="save"><template #icon><SaveOutlined /></template> บันทึก</a-button>
            </a-space>
        </div>
        <a-alert v-if="eventsError" type="error" show-icon class="section-spacing" :message="describeEventEditionError(eventsError)" />
        <a-card :bordered="false" class="shadow-sm section-spacing">
            <a-form layout="vertical">
                <a-form-item label="เลือกปีงานที่ต้องการจัดการสถานที่" required>
                    <a-select v-model:value="editionId" placeholder="เลือกงานและปี" :disabled="saving || eventsPending" :options="(eventData?.editions || []).map(edition => ({ value: edition.id, label: `${edition.name} — ${edition.event_year}${eventData?.selected_id === edition.id ? ' (งานที่เปิดขาย)' : ''}` }))" />
                </a-form-item>
            </a-form>
            <a-alert type="info" show-icon message="สถานที่แยกตามปี ไม่คัดลอกสถานที่ปีเก่าอัตโนมัติ" description="การเปลี่ยนปีจะโหลดข้อมูลของปีนั้นใหม่ กรุณาบันทึกก่อนเปลี่ยนปี ข้อมูลสถานที่ส่วนนี้แสดงบนหน้าแรก ไม่ได้แก้ข้อมูลตั๋วหรืออีเมลย้อนหลัง" />
        </a-card>
        <a-alert v-if="loadError" type="error" show-icon class="section-spacing" :message="loadError"><template #action><a-button :disabled="saving" @click="load">ลองใหม่</a-button></template></a-alert>
        <a-alert v-if="statusesError" type="error" show-icon class="section-spacing" message="โหลดสถานะสถานที่ไม่สำเร็จ" />
        <a-card :bordered="false" class="shadow-sm section-spacing" title="สถานะสถานที่แยกตามปีงาน">
            <a-table :columns="venueColumns" :data-source="venueRows" :loading="eventsPending || statusesPending" row-key="id" :pagination="false">
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'edition'">{{ record.name }} — {{ record.event_year }}</template>
                    <template v-else-if="column.key === 'status'">
                        <span v-if="statusesError">—</span>
                        <AdminStatusSwitch v-else-if="record.venue" :checked="record.venue.is_published" :name="`${record.name} — ${record.event_year}`"
                            :disabled="saving || loading || statusSaving" :save="checked => setPublished(record.id, checked)"
                            note="หน้าแรกจะแสดงสถานที่เฉพาะปีงานที่เลือกเปิดขาย" />
                        <span v-else>ยังไม่มีข้อมูลสถานที่</span>
                    </template>
                </template>
            </a-table>
        </a-card>
        <a-card v-if="editionId" :bordered="false" class="shadow-sm">
            <template #title>{{ selectedEdition?.name }} — {{ selectedEdition?.event_year }}</template>
            <a-spin :spinning="loading">
                <a-form layout="vertical" :disabled="saving || loading || loadedId !== editionId">
                    <a-form-item label="ชื่อสถานที่"><a-input v-model:value="form.name" placeholder="เช่น Ban Pao, Mae Taeng" :maxlength="255" show-count /></a-form-item>
                    <a-form-item label="ที่อยู่"><a-textarea v-model:value="form.address" placeholder="ระบุที่อยู่สถานที่จัดงาน" :rows="3" :maxlength="2000" show-count /></a-form-item>
                    <a-form-item label="คำอธิบายบรรยากาศ"><a-textarea v-model:value="form.atmosphere" placeholder="ระบุบรรยากาศและจุดเด่นของสถานที่" :rows="3" :maxlength="2000" show-count /></a-form-item>
                    <a-form-item label="รูปเส้นทางและผังโซน" extra="เลือกได้เฉพาะรูปที่ยังไม่ระบุปี รูปจะผูกกับสถานที่ของปีงานนี้เมื่อกดบันทึก">
                        <a-button :disabled="form.photos.length >= MAX_VENUE_PHOTOS" @click="pickerOpen = true">เลือกรูปจากแกลเลอรี</a-button>
                        <span class="photo-count">{{ form.photos.length }} / {{ MAX_VENUE_PHOTOS }} รูป</span>
                        <ol v-if="form.photos.length" class="venue-photos">
                            <li v-for="(photo, index) in form.photos" :key="photo.id" class="venue-photo">
                                <img :src="photo.url" alt="" loading="lazy" />
                                <div class="venue-photo-fields">
                                    <a-input v-model:value="photo.label" :maxlength="MAX_VENUE_PHOTO_LABEL" :aria-label="`ชื่อกำกับรูปที่ ${index + 1}`" placeholder="ชื่อกำกับ เช่น ทางเข้าประตูหลัก" />
                                    <small v-if="photo.caption">{{ photo.caption }}</small>
                                    <div class="venue-photo-actions">
                                        <a-button size="small" :disabled="index === 0" :aria-label="`เลื่อนรูปที่ ${index + 1} ขึ้น`" @click="movePhoto(index, -1)">ขึ้น</a-button>
                                        <a-button size="small" :disabled="index === form.photos.length - 1" :aria-label="`เลื่อนรูปที่ ${index + 1} ลง`" @click="movePhoto(index, 1)">ลง</a-button>
                                        <a-button size="small" danger :aria-label="`ถอดรูปที่ ${index + 1}`" @click="form.photos.splice(index, 1)">ถอดรูป</a-button>
                                    </div>
                                </div>
                            </li>
                        </ol>
                    </a-form-item>
                    <a-form-item label="Google Maps Embed URL" extra="Google Maps → แชร์ → ฝังแผนที่ → คัดลอกเฉพาะ URL ภายใน src ของ iframe ไม่ใช่โค้ด iframe ทั้งหมด">
                        <a-textarea v-model:value="form.map_embed_url" placeholder="https://www.google.com/maps/embed?pb=..." :rows="3" :maxlength="8000" />
                    </a-form-item>
                    <a-form-item label="เผยแพร่สถานที่บนหน้าเว็บ"><a-switch v-model:checked="form.is_published" class="admin-status-switch" :disabled="statusSaving" checked-children="เผยแพร่" un-checked-children="แบบร่าง" /></a-form-item>
                    <a-alert type="warning" show-icon message="ต้องมีข้อมูลครบก่อนเผยแพร่ และจะแสดงเมื่อปีนี้เป็นงานที่เลือกเปิดขายเท่านั้น" />
                </a-form>
            </a-spin>
        </a-card>
        <a-empty v-else description="เลือกปีงานเพื่อเริ่มจัดการสถานที่" />
        <VenuePhotoPicker v-model:open="pickerOpen" :photos="form.photos" :headers="headers" @select="form.photos.push(...$event)" />
        <a-modal v-model:open="previewOpen" title="ตัวอย่างสถานที่ (ข้อมูลที่ยังไม่บันทึก)" :footer="null" :width="900">
            <h2>{{ form.name || 'ยังไม่ระบุชื่อสถานที่' }}</h2>
            <a-row :gutter="[24, 16]">
                <a-col :xs="24" :md="12"><strong>Location</strong><p class="venue-text">{{ form.address || 'ยังไม่ระบุที่อยู่' }}</p></a-col>
                <a-col :xs="24" :md="12"><strong>Atmosphere</strong><p class="venue-text">{{ form.atmosphere || 'ยังไม่ระบุบรรยากาศ' }}</p></a-col>
            </a-row>
            <div v-if="form.photos.length" class="venue-preview-photos">
                <strong>Directions &amp; Zone Maps</strong>
                <div class="venue-preview-grid">
                    <figure v-for="photo in form.photos" :key="photo.id">
                        <img :src="photo.url" :alt="photo.label || photo.caption || 'Venue map'" loading="lazy" />
                        <figcaption v-if="photo.label || photo.caption">{{ photo.label || photo.caption }}</figcaption>
                    </figure>
                </div>
            </div>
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
.photo-count { margin-inline-start: 10px; color: #595959; }
.venue-photos { display: grid; gap: 8px; margin-block: 12px 4px; padding-inline-start: 24px; }
.venue-photo { border: 1px solid #eee; border-radius: 8px; padding: 8px; }
.venue-photo img { float: inline-start; width: 84px; height: 64px; object-fit: contain; margin-inline-end: 10px; background: #f3f4f6; }
.venue-photo-fields { display: flow-root; overflow-wrap: anywhere; }
.venue-photo-actions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.venue-preview-photos { margin-block: 12px; }
.venue-preview-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }
.venue-preview-grid figure { margin: 0; overflow-wrap: anywhere; }
.venue-preview-grid img { width: 100%; height: 108px; object-fit: contain; background: #f3f4f6; }
@media (max-width: 768px) {
    .admin-container { padding: 16px; }
    .header-wrapper { flex-direction: column; }
    .header-actions { width: 100%; flex-wrap: wrap; }
    .sub-title { display: block; font-size: 12px; }
    .map-preview { height: 300px; }
}
</style>