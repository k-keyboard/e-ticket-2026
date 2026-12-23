<script setup>
import { message, Modal } from 'ant-design-vue'
import { FileTextOutlined, SyncOutlined } from '@ant-design/icons-vue'
import { websitePageSlugs, validateWebsiteContent, cloneWebsiteDefault } from '#shared/websiteContent'
import { describeProtectedApiError } from '#shared/protectedApiError'
definePageMeta({ layout: 'admin' })
useHead({ title: 'หน้าเว็บไซต์และนโยบาย | Lanna Admin' })
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: `Bearer ${auth.token}` }))
const slug = ref('support')
const endpoint = computed(() => `/api/admin/website-pages/${slug.value}`)
const { data, pending, error, refresh } = await useFetch(endpoint, { headers, $fetch: sessionFetch })
const form = ref(null)
const revision = ref(0)
const busy = ref(false)
const preview = ref(false)
const activeEditor = ref(null)
const sectionEditorKeys = new WeakMap()
const invalidEditors = reactive(new Set())
let nextEditorKey = 0
const editorKey = section => {
    if (!sectionEditorKeys.has(section)) sectionEditorKeys.set(section, ++nextEditorKey)
    return sectionEditorKeys.get(section)
}
const setEditorInvalid = (key, invalid) => {
    if (invalid) invalidEditors.add(key)
    else invalidEditors.delete(key)
}
const replaceForm = content => {
    invalidEditors.clear()
    activeEditor.value = null
    form.value = content
}
const canPublish = computed(() => auth.user?.role === 'owner')
watch(data, value => {
    replaceForm(value ? structuredClone(toRaw(value.content)) : null)
    if (!value) return
    revision.value = value.revision
}, { immediate: true })
watch(slug, () => { replaceForm(null); preview.value = false })
const addSection = () => form.value.sections.push({ id: `section-${Date.now()}`, title: '', body: '' })
const removeSection = index => {
    const key = editorKey(form.value.sections[index])
    invalidEditors.delete(key)
    if (activeEditor.value === key) activeEditor.value = null
    form.value.sections.splice(index, 1)
}
const loadDefaults = () => {
    const selectedSlug = slug.value
    Modal.confirm({
        title: 'โหลดค่าเริ่มต้นจาก MD',
        content: 'แทนที่ข้อความในฟอร์มนี้ด้วย MD ฉบับแก้ไข โดยยังไม่บันทึกหรือเผยแพร่ การแก้ไขที่ยังไม่บันทึกจะหายไป',
        okText: 'โหลดค่าเริ่มต้น', cancelText: 'ยกเลิก',
        onOk: () => {
            if (slug.value !== selectedSlug || busy.value || pending.value) return
            replaceForm(cloneWebsiteDefault(selectedSlug))
            message.info('โหลดเข้าฟอร์มแล้ว กรุณาตรวจและบันทึกร่างเมื่อพร้อม')
        },
    })
}
const confirmPublication = () => new Promise(resolve => Modal.confirm({
    title: 'ยืนยันเผยแพร่ฉบับใหม่',
    content: 'ยืนยันว่าตรวจข้อมูลติดต่อ เงื่อนไข ระบบจริง และความถูกต้องทางกฎหมายแล้ว? ฉบับนี้จะเปิดเผยต่อสาธารณะ',
    okText: 'เผยแพร่', cancelText: 'ยกเลิก',
    onOk: () => { resolve(true) }, onCancel: () => { resolve(false) },
}))
const save = async (action) => {
    if (invalidEditors.size) return message.warning('กรุณาตรวจช่องคำอธิบายหรือเนื้อหาที่แจ้งข้อผิดพลาดก่อนบันทึก')
    try { validateWebsiteContent(form.value, action === 'publish', slug.value) }
    catch (error) { return message.warning(error.message) }
    if (action === 'publish' && !await confirmPublication()) return
    busy.value = true
    try {
        await sessionFetch(endpoint.value, { method: 'PUT', headers: headers.value, body: { action, revision: revision.value, content: form.value } })
        message.success(action === 'publish' ? 'เผยแพร่แล้ว' : 'บันทึกร่างแล้ว')
        await refresh()
    } catch (error) { message.error(describeProtectedApiError(error, error.data?.message || 'บันทึกไม่ได้ กรุณาลองใหม่')) }
    finally { busy.value = false }
}
</script>

<template>
    <div class="admin-container website-editor">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text"><FileTextOutlined class="icon-gold" /> หน้าเว็บไซต์และนโยบาย</a-typography-title>
                <a-typography-text type="secondary" class="sub-title">จัดการเนื้อหาช่วยเหลือและนโยบาย แบบร่าง และประวัติฉบับเผยแพร่</a-typography-text>
            </div>
            <a-space class="header-actions"><a-button aria-label="รีเฟรชข้อมูล" :loading="pending" :disabled="busy" @click="refresh()"><template #icon><SyncOutlined /></template></a-button></a-space>
        </div>
        <a-card :bordered="false" class="shadow-sm editor-card">
        <a-alert type="warning" show-icon message="เนื้อหาเริ่มต้นเป็นร่างภาษาอังกฤษ ต้องตรวจข้อมูลจริงและกฎหมายก่อน Owner เผยแพร่ ไม่เปิดใช้การคืนเงินอัตโนมัติหรือการเก็บเอกสารประจำตัว" />
        <a-form layout="vertical" class="page-choice">
            <a-form-item label="เลือกหน้า">
                <a-select v-model:value="slug" :disabled="busy || pending" :options="websitePageSlugs.map(page => ({ value: page, label: '/' + page }))" placeholder="เลือกหน้าที่ต้องการจัดการ" />
            </a-form-item>
        </a-form>
        <a-alert v-if="error" type="error" :message="describeProtectedApiError(error, 'โหลดหน้าเว็บไซต์ไม่สำเร็จ กรุณาลองใหม่')"><template #action><a-button @click="refresh()">ลองใหม่</a-button></template></a-alert>
        <a-spin :spinning="pending || busy">
            <template v-if="form && !error && !pending">
                <a-tag :color="data?.publishedVersion ? 'green' : 'orange'">{{ data?.publishedVersion ? `เผยแพร่แล้ว Version ${data.publishedVersion}` : 'ยังไม่เผยแพร่' }}</a-tag>
                <a-form layout="vertical" :disabled="busy">
                    <a-form-item label="หัวข้อ"><a-input v-model:value="form.title" placeholder="กรอกหัวข้อหน้า" :maxlength="200" /></a-form-item>
                    <a-form-item label="คำอธิบาย">
                        <a-textarea v-model:value="form.subtitle" aria-label="คำอธิบายหน้า" :maxlength="1000"
                            :auto-size="{ minRows: 2 }" :disabled="busy" show-count />
                    </a-form-item>
                    <a-form-item label="วันที่เริ่มมีผล"><a-date-picker :value="form.effectiveDate || null" format="DD/MM/YYYY" value-format="YYYY-MM-DD" placeholder="เลือกวันที่เริ่มมีผล" class="date-picker" @update:value="form.effectiveDate = $event || ''" /></a-form-item>
                    <a-form-item label="อีเมลติดต่อจริง (จำเป็นต้องมีอีเมลหรือโทรศัพท์ก่อนเผยแพร่ Support)"><a-input v-model:value="form.contactEmail" type="email" placeholder="กรอกอีเมลที่พร้อมให้บริการจริง" /></a-form-item>
                    <a-form-item label="เบอร์โทรจริง"><a-input v-model:value="form.contactPhone" placeholder="กรอกเบอร์โทรที่พร้อมให้บริการจริง" /></a-form-item>
                    <a-card v-for="(section, index) in form.sections" :key="editorKey(section)" :title="`ส่วนที่ ${index + 1}`">
                        <a-form-item label="Anchor (a-z, 0-9, ขีดกลาง) — คง refund-policy ไว้สำหรับลิงก์คืนเงิน"><a-input v-model:value="section.id" placeholder="เช่น refund-policy" /></a-form-item>
                        <a-form-item label="หัวข้อส่วน"><a-input v-model:value="section.title" placeholder="กรอกหัวข้อส่วน" :maxlength="200" /></a-form-item>
                        <a-form-item label="เนื้อหา">
                            <WebsitePolicyEditor :active="activeEditor === editorKey(section)" allow-links
                                v-model="section.body" :label="`เนื้อหาส่วนที่ ${index + 1}`" :limit="12000"
                                :disabled="busy" @activate="activeEditor = editorKey(section)"
                                @invalid="setEditorInvalid(editorKey(section), $event)" />
                        </a-form-item>
                        <a-button danger :disabled="busy || form.sections.length === 1" @click="removeSection(index)">ลบส่วนนี้</a-button>
                    </a-card>
                </a-form>
                <div class="actions">
                    <a-button :disabled="busy || pending" @click="loadDefaults">โหลดค่าเริ่มต้นจาก MD</a-button>
                    <a-button :disabled="busy || form.sections.length >= 30" @click="addSection">เพิ่มส่วน</a-button>
                    <a-button :disabled="busy" @click="preview = !preview">{{ preview ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่างร่าง' }}</a-button>
                    <a-button :loading="busy" @click="save('draft')">บันทึกร่าง</a-button>
                    <a-button v-if="canPublish" type="primary" class="gold-btn" :loading="busy" @click="save('publish')">เผยแพร่ฉบับใหม่</a-button>
                    <span v-else>เฉพาะ Owner สามารถเผยแพร่ได้</span>
                </div>
                <a-alert v-if="preview && invalidEditors.size" type="warning" message="แก้ไขช่องที่แจ้งข้อผิดพลาดก่อนดูตัวอย่างร่าง" />
                <div v-else-if="preview" class="preview"><WebsiteDocument :content="form" preview /></div>
                <a-typography-title :level="3">ประวัติฉบับเผยแพร่</a-typography-title>
                <p v-if="!data?.versions.length">ยังไม่มีฉบับเผยแพร่</p>
                <a-collapse>
                <a-collapse-panel v-for="version in data?.versions" :key="version.version" :header="`Version ${version.version} · ${version.published_at}`">
                    <div class="preview"><WebsiteDocument :content="version.content" :version="version.version" /></div>
                </a-collapse-panel>
                </a-collapse>
            </template>
        </a-spin>
        </a-card>
    </div>
</template>

<style scoped>
.admin-container { padding: 24px; }
.header-wrapper { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; gap: 16px; }
.icon-gold { margin-right: 12px; color: #d4af37; }
.shadow-sm { box-shadow: 0 1px 2px 0 rgba(0,0,0,.05); border: 1px solid #f0f0f0; }
.gold-btn { background-color: #001529; border: none; }
.gold-btn:hover { background-color: #d4af37 !important; color: #001529 !important; }
.page-choice { max-width: 480px; margin: 24px 0; }
.date-picker { width: 100%; }
.website-editor :deep(.ant-card), .website-editor :deep(.ant-tag) { margin-bottom: 20px; }
.website-editor :deep(.ant-picker input) { height: auto; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin: 24px 0; align-items: center; }
.preview { background: #020617; border-radius: 16px; margin: 20px 0; }
@media (max-width: 768px) {
    .admin-container { padding: 16px; }
    .header-wrapper { flex-direction: column; }
    .header-actions { width: 100%; justify-content: space-between; }
    .sub-title { display: block; font-size: 12px; margin-bottom: 8px; }
}
</style>