<script setup>
import { message, Modal } from 'ant-design-vue'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons-vue'

const props = defineProps({ value: [Number, String], years: { type: Array, default: () => [] }, disabled: Boolean, includeUnassigned: Boolean })
const emit = defineEmits(['update:value', 'changed', 'removed'])
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const yearInput = ref('')
const busy = ref(false)
const open = ref(false)
const options = computed(() => [
    ...(props.includeUnassigned ? [{ value: 'unassigned', label: 'ยังไม่ระบุปี' }] : []),
    ...props.years.map(item => ({ value: item.year, label: String(item.year), count: item.count })),
])
const headers = computed(() => ({ Authorization: `Bearer ${auth.token}` }))
const addYear = async () => {
    if (!/^\d{4}$/.test(yearInput.value) || Number(yearInput.value) < 1900) return message.warning('กรอกปี ค.ศ. ตั้งแต่ 1900 ถึง 9999')
    busy.value = true
    try {
        const result = await sessionFetch('/api/admin/gallery/years', { method: 'POST', headers: headers.value, body: { year: yearInput.value } })
        emit('changed')
        emit('update:value', result.year)
        yearInput.value = ''
        message.success('เพิ่มปีแล้ว')
        open.value = false
    } catch (error) { message.error(error.data?.message || 'เพิ่มปีไม่สำเร็จ') }
    finally { busy.value = false }
}
const removeYear = (year) => {
    open.value = false
    Modal.confirm({
        title: `ลบปี ${year}?`, content: 'ลบได้เฉพาะปีที่ไม่มีรูป การลบปีจะไม่ลบรูปภาพ', okText: 'ลบปี', okType: 'danger', cancelText: 'ยกเลิก',
        onOk: async () => {
            busy.value = true
            try {
                await sessionFetch(`/api/admin/gallery/years/${year}`, { method: 'DELETE', headers: headers.value })
                if (props.value === year) emit('update:value', undefined)
                emit('removed', year)
                emit('changed')
                message.success('ลบปีแล้ว')
            } catch (error) { message.error(error.data?.message || 'ลบปีไม่สำเร็จ') }
            finally { busy.value = false }
        },
    })
}
</script>

<template>
    <a-select :value="value" :open="open" @dropdown-visible-change="open = $event" :options="options" :disabled="disabled || busy" show-search option-filter-prop="label" placeholder="เลือกหรือเพิ่มปี ค.ศ." aria-label="ปีที่จัดงาน" class="gallery-year-select" @update:value="emit('update:value', $event)">
        <template #option="option">
            <div class="year-option">
                <span>{{ option.label }}<template v-if="option.value !== 'unassigned'"> · {{ option.count }} รูป</template></span>
                <a-button v-if="option.value !== 'unassigned'" type="text" danger size="small" :disabled="option.count > 0 || busy" :aria-label="`ลบปี ${option.value}`" :title="option.count ? 'กรุณาย้ายรูปไปปีอื่นหรือล้างปีออกจากรูปก่อนลบ' : 'ลบปีว่าง'" @mousedown.prevent.stop @click.stop="removeYear(option.value)"><DeleteOutlined /></a-button>
            </div>
        </template>
        <template #dropdownRender="{ menuNode }">
            <component :is="menuNode" />
            <div class="year-add" @keydown.stop>
                <a-input v-model:value="yearInput" :maxlength="4" inputmode="numeric" placeholder="เพิ่มปี เช่น 2027" :disabled="busy" @press-enter.prevent="addYear" />
                <a-button type="text" :loading="busy" @mousedown.prevent @click="addYear"><PlusOutlined /> เพิ่มปี</a-button>
            </div>
        </template>
    </a-select>
</template>

<style scoped>
.gallery-year-select { min-width: 230px; max-width: 100%; }
.year-option, .year-add { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.year-add { padding: 8px; border-top: 1px solid #eee; }
</style>