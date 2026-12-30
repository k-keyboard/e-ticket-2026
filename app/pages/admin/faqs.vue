<script setup>
import { Plus, Pencil, Trash2, Eye, CircleHelp, RotateCw, Globe } from "lucide-vue-next"
import { message, Modal } from "ant-design-vue"
import { FAQ_ANSWER_LIMIT, FAQ_ORDER_LIMIT, faqAnswerText, hasFaqAnswerText, nextFaqOrder } from "#shared/faqAnswer"
definePageMeta({ layout: "admin" })
useHead({ title: "จัดการคำถามที่พบบ่อย | Lanna Admin" })
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: auth.token ? "Bearer " + auth.token : "" }))
const { data: faqs, pending, error, refresh } = await useFetch("/api/admin/faqs", { headers, $fetch: sessionFetch })
const columns = [
    { title: "คำถาม", key: "question" },
    { title: "ลำดับ", dataIndex: "sort_order", key: "order", width: 90, align: "center" },
    { title: "สถานะ", key: "status", width: 120, align: "center" },
    { title: "วันที่สร้าง", key: "date", width: 180 },
    { title: "จัดการ", key: "action", width: 150, align: "center" },
]
const formatDate = (value) => new Date(value).toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" })
const open = ref(false)
const saving = ref(false)
const editingId = ref(null)
const editorInvalid = ref(false)
const autoOrder = ref(false)
const suggestedOrder = computed(() => nextFaqOrder((faqs.value || []).reduce((max, faq) => Math.max(max, faq.sort_order), 0)))
const form = reactive({ question: "", answer: "", answer_format: "text", sort_order: 0, is_published: false })
const answerPreview = (faq) => faqAnswerText(faq.answer, faq.answer_format)
const updateAnswer = (answer, format) => Object.assign(form, { answer, answer_format: format })
const edit = (faq = null) => {
 editingId.value = faq?.id ?? null
 editorInvalid.value = false
 autoOrder.value = !faq
 Object.assign(form, { question: faq?.question ?? "", answer: faq?.answer ?? "", answer_format: faq?.answer_format ?? "text", sort_order: faq?.sort_order ?? null, is_published: faq?.is_published ?? false })
 open.value = true
}
const save = async () => {
 if (saving.value || editorInvalid.value) return
 if (!form.question.trim() || !hasFaqAnswerText(form.answer, form.answer_format)) return message.warning("กรุณากรอกคำถามและคำตอบ")
 saving.value = true
 try {
  await sessionFetch(editingId.value ? "/api/admin/faqs/" + editingId.value : "/api/admin/faqs", { method: editingId.value ? "PUT" : "POST", headers: headers.value, body: { ...form, sort_order: autoOrder.value ? undefined : form.sort_order } })
  message.success("บันทึกเรียบร้อยแล้ว")
  open.value = false
  await refresh()
 } catch (err) { message.error(err.data?.message || "บันทึกไม่สำเร็จ") } finally { saving.value = false }
}
const setPublished = async (faq, is_published) => {
 const result = await sessionFetch(`/api/admin/faqs/${faq.id}/status`, { method: "PATCH", headers: headers.value, body: { is_published } })
 if (faqs.value) faqs.value = faqs.value.map(item => item.id === faq.id ? { ...item, is_published: result.is_published } : item)
}
const remove = (faq) => Modal.confirm({
 title: "ยืนยันการลบคำถาม?", content: faq.question, okText: "ลบ", okType: "danger", cancelText: "ยกเลิก", centered: true,
 onOk: async () => {
  try {
   await sessionFetch("/api/admin/faqs/" + faq.id, { method: "DELETE", headers: headers.value })
   message.success("ลบเรียบร้อยแล้ว")
   await refresh()
  } catch (err) { message.error(err.data?.message || "ลบไม่สำเร็จ"); throw err }
 }
})
const searchText = ref("")
const filteredFaqs = computed(() => {
    const term = searchText.value.trim().toLowerCase()
    if (!term) return faqs.value || []
    return (faqs.value || []).filter(item =>
        item.question?.toLowerCase().includes(term) ||
        faqAnswerText(item.answer, item.answer_format).toLowerCase().includes(term)
    )
})
</script>
<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text"><CircleHelp class="icon-gold" /> จัดการคำถามที่พบบ่อย</a-typography-title>
                <a-typography-text type="secondary" class="sub-title">จัดการคำถามและคำตอบสำหรับลูกค้า ลำดับน้อยแสดงก่อน</a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" aria-label="รีเฟรชข้อมูล" @click="refresh()" :loading="pending"><template #icon><RotateCw /></template></a-button>
                <a-button type="primary" class="admin-btn-add" @click="edit()"><template #icon><Plus /></template> เพิ่มคำถามใหม่</a-button>
            </a-space>
        </div>
        <a-row :gutter="[16, 16]" style="margin-bottom: 24px">
            <a-col :xs="24" :md="12" :lg="8">
                <a-input-search v-model:value="searchText" placeholder="ค้นหาคำถาม หรือคำตอบ..." size="large" enter-button allow-clear />
            </a-col>
        </a-row>
        <a-alert v-if="error" class="error-alert" type="error" show-icon message="โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสิทธิ์และการติดตั้งตาราง FAQ"><template #action><a-button size="small" @click="refresh()">ลองใหม่</a-button></template></a-alert>
        <a-card :bordered="false" class="shadow-sm desktop-only">
            <a-table :columns="columns" :data-source="filteredFaqs" :loading="pending" :scroll="{ x: 780 }" row-key="id">
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'question'">
                        <a-space align="start"><Globe class="row-icon" /><a-flex vertical>
                            <a-typography-text strong class="question-text">{{ record.question }}</a-typography-text>
                            <a-typography-text type="secondary" class="answer-preview">{{ answerPreview(record) }}</a-typography-text>
                        </a-flex></a-space>
                    </template>
                    <template v-else-if="column.key === 'status'"><AdminStatusSwitch :checked="record.is_published" :name="record.question" :save="checked => setPublished(record, checked)" /></template>
                    <template v-else-if="column.key === 'date'"><a-typography-text type="secondary">{{ formatDate(record.created_at) }}</a-typography-text></template>
                    <template v-else-if="column.key === 'action'"><a-space>
                        <a-tooltip title="ดูหน้าเว็บจริง (เฉพาะรายการเผยแพร่)"><a-button size="small" href="/faq" target="_blank" aria-label="ดูหน้าคำถามที่พบบ่อย"><template #icon><Eye /></template></a-button></a-tooltip>
                        <a-tooltip title="แก้ไข"><a-button size="small" aria-label="แก้ไขคำถาม" @click="edit(record)"><template #icon><Pencil /></template></a-button></a-tooltip>
                        <a-tooltip title="ลบ"><a-button size="small" danger aria-label="ลบคำถาม" @click="remove(record)"><template #icon><Trash2 /></template></a-button></a-tooltip>
                    </a-space></template>
                </template>
            </a-table>
        </a-card>
        <div class="mobile-only">
            <a-list :loading="pending" :data-source="filteredFaqs">
                <template #renderItem="{ item }">
                    <a-card class="mobile-faq-card">
                        <div class="faq-card-header"><AdminStatusSwitch :checked="item.is_published" :name="item.question" :save="checked => setPublished(item, checked)" /><small class="text-muted">{{ formatDate(item.created_at) }}</small></div>
                        <div class="faq-card-body"><a-typography-text strong class="faq-title">{{ item.question }}</a-typography-text><p class="answer-preview">{{ answerPreview(item) }}</p><div class="faq-order">ลำดับ: {{ item.sort_order }}</div></div>
                        <div class="faq-card-actions"><a-button-group class="mobile-action-group">
                            <a-button href="/faq" target="_blank" aria-label="ดูหน้าคำถามที่พบบ่อย"><Eye /></a-button>
                            <a-button aria-label="แก้ไขคำถาม" @click="edit(item)"><Pencil /></a-button>
                            <a-button danger aria-label="ลบคำถาม" @click="remove(item)"><Trash2 /></a-button>
                        </a-button-group></div>
                    </a-card>
                </template>
            </a-list>
        </div>
  <a-modal v-model:open="open" :title="editingId ? 'แก้ไขคำถาม' : 'เพิ่มคำถามใหม่'" :width="760" :confirm-loading="saving" :mask-closable="false" :closable="!saving" :cancel-button-props="{ disabled: saving }" :ok-button-props="{ disabled: editorInvalid }" ok-text="บันทึก" cancel-text="ยกเลิก" @ok="save">
   <a-form v-if="open" layout="vertical" class="faq-form">
    <a-form-item label="คำถาม" required><a-textarea v-model:value="form.question" :rows="2" :maxlength="500" show-count /></a-form-item>
    <a-form-item label="คำตอบ" required>
     <WebsitePolicyEditor :model-value="form.answer" :plain-text="form.answer_format === 'text'"
        allow-plain-text allow-links active label="คำตอบ" :limit="FAQ_ANSWER_LIMIT" :disabled="saving"
        @update:model-value="updateAnswer" @invalid="editorInvalid = $event" />
    </a-form-item>
    <a-form-item label="ลำดับการแสดงผล" :extra="autoOrder ? `อัตโนมัติเมื่อบันทึก (ลำดับถัดไป: ${suggestedOrder})` : undefined">
     <a-input-number :value="form.sort_order" :placeholder="autoOrder ? String(suggestedOrder) : undefined" :min="0" :max="FAQ_ORDER_LIMIT" :precision="0" @update:value="value => { form.sort_order = value; autoOrder = !editingId && value == null }" />
    </a-form-item>
    <a-form-item label="เผยแพร่ให้ลูกค้าเห็น"><a-switch v-model:checked="form.is_published" checked-children="เผยแพร่" un-checked-children="แบบร่าง" /></a-form-item>
   </a-form>
  </a-modal>
    </div>
</template>

<style scoped>

/* Common Layout */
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
.shadow-sm {
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
    border: 1px solid #f0f0f0;
}

/* Buttons */
.gold-btn {
    background-color: #001529;
    border: none;
}
.gold-btn:hover {
    background-color: #d4af37 !important;
    color: #001529 !important;
}

/* Responsive Logic */
.mobile-only {
    display: none;
}

@media (max-width: 768px) {
    .admin-container {
        padding: 16px;
    }
    .header-wrapper {
        flex-direction: column;
    }
    .header-actions {
        width: 100%;
        justify-content: space-between;
    }
    .desktop-only {
        display: none;
    }
    .mobile-only {
        display: block;
    }
    .sub-title {
        display: block;
        font-size: 12px;
        margin-bottom: 8px;
    }
}

/* Mobile Card Styles */
.mobile-faq-card {
    margin-bottom: 16px;
    border-radius: 12px;
    overflow: hidden;
}
.faq-card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
}
.faq-card-body {
    margin-bottom: 16px;
}
.faq-title {
    font-size: 16px;
    display: block;
    line-height: 1.4;
}
.faq-order {
    font-size: 11px;
    color: #bfbfbf;
    margin-top: 4px;
}
.faq-card-actions {
    margin-top: 12px;
    border-top: 1px solid #f0f0f0;
    padding-top: 12px;
}

.text-muted {
    color: #8c8c8c;
}

.error-alert { margin-bottom: 24px; }
.row-icon { margin-top: 4px; color: #bfbfbf; }
.question-text, .faq-title { white-space: pre-wrap; overflow-wrap: anywhere; }
.answer-preview { font-size: 12px; color: #8c8c8c; white-space: pre-wrap; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 4px 0 0; }
.faq-form { margin-top: 24px; }
.mobile-action-group { display: flex; width: 100%; }
.mobile-action-group > * { flex: 1; }
</style>
