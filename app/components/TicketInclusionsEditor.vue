<script setup lang="ts">
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import { maxInclusionDescription, maxInclusionTitle, maxTicketInclusions, validateTicketInclusions, type TicketInclusion } from '#shared/ticketInclusions'

const props = defineProps<{ ticketId: number, ticketName: string }>()
const emit = defineEmits<{ close: [] }>()
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const endpoint = `/api/admin/tickets/${props.ticketId}/inclusions`
const headers = computed(() => ({ Authorization: `Bearer ${auth.token}` }))
const items = ref<(TicketInclusion & { key: number })[]>([])
let nextKey = 0
const loading = ref(false)
const saving = ref(false)
const loadError = ref(false)
const preview = ref(false)

const load = async () => {
    loading.value = true
    loadError.value = false
    try {
        const result = await sessionFetch<{ inclusions: TicketInclusion[] }>(endpoint, { headers: headers.value })
        items.value = result.inclusions.map(item => ({ ...item, key: nextKey++ }))
    } catch { loadError.value = true }
    finally { loading.value = false }
}
onMounted(load)

const add = () => items.value.push({ key: nextKey++, title: '', description: '' })
const move = (from: number, to: number) => {
    if (to < 0 || to >= items.value.length) return
    const [item] = items.value.splice(from, 1)
    if (item) items.value.splice(to, 0, item)
}
const save = async () => {
    if (saving.value || loading.value || loadError.value) return
    if (items.value.some(item => !item.title.trim())) return message.warning('กรุณากรอกหัวข้อทุกรายการ')
    saving.value = true
    try {
        const inclusions = validateTicketInclusions(items.value)
        await sessionFetch(endpoint, { method: 'PUT', headers: headers.value, body: { inclusions } })
        message.success('บันทึกรายละเอียดตั๋วแล้ว')
        emit('close')
    } catch { message.error('บันทึกรายละเอียดตั๋วไม่สำเร็จ') }
    finally { saving.value = false }
}
</script>

<template>
    <a-modal :open="true" :width="680" :title="`แก้ไขรายละเอียดตั๋ว — ${ticketName}`" :mask-closable="false" :closable="!saving"
        :keyboard="!saving" :confirm-loading="saving" :ok-button-props="{ disabled: loading || loadError }" :cancel-button-props="{ disabled: saving }"
        ok-text="บันทึก" cancel-text="ยกเลิก" @ok="save" @cancel="!saving && emit('close')">
        <a-alert v-if="loadError" type="error" show-icon message="โหลดรายละเอียดตั๋วไม่สำเร็จ กรุณาตรวจสิทธิ์และการติดตั้งตารางรายละเอียดตั๋ว">
            <template #action><a-button size="small" @click="load">ลองใหม่</a-button></template>
        </a-alert>
        <a-spin v-else :spinning="loading || saving">
            <a-typography-paragraph type="secondary">รายการนี้แสดงในหน้ารายละเอียดแพ็กเกจที่เปิดขาย ไม่แก้ไขคำสั่งซื้อที่ออกแล้ว</a-typography-paragraph>
            <a-form layout="vertical" :disabled="loading || saving">
                <a-card v-for="(item, index) in items" :key="item.key" size="small" class="inclusion-editor-card" :title="`รายการ ${index + 1}`">
                    <a-form-item label="หัวข้อ" required><a-input v-model:value="item.title" :maxlength="maxInclusionTitle" placeholder="กรอกชื่อสิ่งที่รวมในตั๋ว" /></a-form-item>
                    <a-form-item label="คำอธิบาย"><a-textarea v-model:value="item.description" :maxlength="maxInclusionDescription" :rows="3" placeholder="กรอกรายละเอียดเพิ่มเติม (ถ้ามี)" /></a-form-item>
                    <a-space wrap>
                        <a-button size="small" :disabled="index === 0" aria-label="เลื่อนรายการขึ้น" @click="move(index, index - 1)"><template #icon><ArrowUpOutlined /></template></a-button>
                        <a-button size="small" :disabled="index === items.length - 1" aria-label="เลื่อนรายการลง" @click="move(index, index + 1)"><template #icon><ArrowDownOutlined /></template></a-button>
                        <a-button size="small" danger @click="items.splice(index, 1)"><template #icon><DeleteOutlined /></template>ลบรายการ</a-button>
                    </a-space>
                </a-card>
                <a-space wrap>
                    <a-button :disabled="items.length >= maxTicketInclusions || loading" @click="add"><template #icon><PlusOutlined /></template>เพิ่มรายการ</a-button>
                    <a-button :disabled="loading" @click="preview = !preview">{{ preview ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่าง' }}</a-button>
                </a-space>
            </a-form>
            <a-card v-if="preview" size="small" title="What’s Included" class="inclusion-preview">
                <p v-if="!items.length">ยังไม่มีรายการ</p>
                <ul v-else><li v-for="item in items" :key="item.key"><strong>{{ item.title || 'ยังไม่ระบุหัวข้อ' }}</strong><p v-if="item.description">{{ item.description }}</p></li></ul>
            </a-card>
        </a-spin>
    </a-modal>
</template>

<style scoped>
.inclusion-editor-card { margin-bottom: 12px; }
.inclusion-preview { margin-top: 16px; overflow-wrap: anywhere; }
.inclusion-preview p { white-space: pre-line; }
</style>