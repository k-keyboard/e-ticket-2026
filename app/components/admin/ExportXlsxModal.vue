<script setup lang="ts">
import { FileSpreadsheet } from 'lucide-vue-next'
import { message } from 'ant-design-vue'
import { downloadXlsx } from '~/utils/downloadXlsx'

type PresetKey = '7d' | '30d' | '90d' | 'range' | '50' | '100' | '500' | 'all'

const props = withDefaults(defineProps<{
    open: boolean
    title: string
    endpoint: string
    fallbackFilename: string
    defaultPreset?: PresetKey
    initialFrom?: string
    initialTo?: string
    searchLabel?: string
    searchValue?: string
    extraQuery?: Record<string, string | number | undefined | null>
}>(), {
    defaultPreset: '30d',
    initialFrom: '',
    initialTo: '',
    searchLabel: 'ใช้คำค้นหาปัจจุบัน',
    searchValue: '',
    extraQuery: () => ({}),
})

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const auth = useAuthStore()
const selectedPreset = ref<PresetKey>(props.defaultPreset)
const dateRange = ref<[string, string] | null>(null)
const includeSearch = ref(true)
const exporting = ref(false)
const validationError = ref('')

const presets: { key: PresetKey, label: string }[] = [
    { key: '7d', label: '7 วันล่าสุด' },
    { key: '30d', label: '30 วันล่าสุด' },
    { key: '90d', label: '90 วันล่าสุด' },
    { key: 'range', label: 'กำหนดช่วงวันที่เอง' },
    { key: '50', label: '50 รายการล่าสุด' },
    { key: '100', label: '100 รายการล่าสุด' },
    { key: '500', label: '500 รายการล่าสุด' },
    { key: 'all', label: 'ทั้งหมด (สูงสุด 10,000)' },
]

watch(() => props.open, (isOpen) => {
    if (!isOpen) return
    validationError.value = ''
    includeSearch.value = Boolean(props.searchValue?.trim())
    if (props.initialFrom && props.initialTo) {
        selectedPreset.value = 'range'
        dateRange.value = [props.initialFrom, props.initialTo]
    } else {
        selectedPreset.value = props.defaultPreset
        dateRange.value = null
    }
})

function close() {
    if (!exporting.value) emit('update:open', false)
}

async function handleExport() {
    validationError.value = ''
    const query: Record<string, string | number | undefined | null> = { ...props.extraQuery }

    if (selectedPreset.value === '7d' || selectedPreset.value === '30d' || selectedPreset.value === '90d') {
        query.scope = 'days'
        query.days = Number(selectedPreset.value.replace('d', ''))
    } else if (selectedPreset.value === 'range') {
        if (!dateRange.value || !dateRange.value[0] || !dateRange.value[1]) {
            validationError.value = 'กรุณาเลือกวันที่เริ่มต้นและวันที่สิ้นสุด'
            return
        }
        query.scope = 'range'
        query.from = dateRange.value[0]
        query.to = dateRange.value[1]
    } else if (selectedPreset.value === '50' || selectedPreset.value === '100' || selectedPreset.value === '500') {
        query.scope = 'limit'
        query.limit = Number(selectedPreset.value)
    } else {
        query.scope = 'all'
    }

    if (includeSearch.value && props.searchValue?.trim()) {
        query.q = props.searchValue.trim()
    }

    exporting.value = true
    try {
        const result = await downloadXlsx(props.endpoint, {
            token: auth.token,
            query,
            fallbackFilename: props.fallbackFilename,
        })
        if (result.truncated) {
            message.warning('ส่งออกไฟล์แล้ว แต่ข้อมูลเกิน 10,000 รายการจึงตัดบางส่วน กรุณากรองช่วงวันที่ให้แคบลง')
        } else {
            message.success(`ดาวน์โหลด ${result.filename} เรียบร้อยแล้ว`)
        }
        emit('update:open', false)
    } catch (error) {
        const err = error as { statusCode?: number, message?: string }
        if (err?.statusCode === 401) {
            message.error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
        } else if (err?.statusCode === 403) {
            message.error('คุณไม่มีสิทธิ์ส่งออกข้อมูลนี้')
        } else {
            message.error(err?.message || 'ส่งออกไฟล์ Excel ไม่สำเร็จ')
        }
    } finally {
        exporting.value = false
    }
}
</script>

<template>
    <a-modal
        :open="open"
        :title="title"
        :confirm-loading="exporting"
        :mask-closable="!exporting"
        :closable="!exporting"
        ok-text="ดาวน์โหลด .xlsx"
        cancel-text="ยกเลิก"
        @ok="handleExport"
        @cancel="close"
    >
        <div class="export-modal-body">
            <div class="export-section-label">เลือกช่วงข้อมูลที่ต้องการส่งออก</div>
            <a-radio-group v-model:value="selectedPreset" class="preset-grid">
                <a-radio
                    v-for="preset in presets"
                    :key="preset.key"
                    :value="preset.key"
                    class="preset-item"
                >
                    {{ preset.label }}
                </a-radio>
            </a-radio-group>

            <div v-if="selectedPreset === 'range'" class="date-range-box">
                <a-range-picker
                    v-model:value="dateRange"
                    format="DD/MM/YYYY"
                    value-format="YYYY-MM-DD"
                    :placeholder="['วันที่เริ่มต้น', 'วันที่สิ้นสุด']"
                    style="width: 100%"
                />
            </div>

            <a-alert
                v-if="validationError"
                type="error"
                show-icon
                :message="validationError"
                class="export-error"
            />

            <div v-if="searchValue?.trim()" class="search-include-box">
                <a-checkbox v-model:checked="includeSearch">
                    {{ searchLabel }}: <strong>{{ searchValue.trim() }}</strong>
                </a-checkbox>
            </div>

            <slot name="filters" />

            <p class="export-note">
                <FileSpreadsheet class="note-icon" /> ระบบจะบันทึกประวัติการส่งออกไฟล์นี้ไว้ใน Audit Log อัตโนมัติ
            </p>
        </div>
    </a-modal>
</template>

<style scoped>
.export-modal-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding-top: 4px;
    color: #e2e8f0;
}

.export-section-label {
    font-size: 14px;
    font-weight: 600;
    color: #f8fafc;
}

.preset-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 12px;
    width: 100%;
}

.preset-item {
    display: flex;
    align-items: center;
    margin: 0;
    padding: 10px 12px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.05);
    color: #e2e8f0 !important;
    transition: border-color 0.15s ease, background-color 0.15s ease;
}

.preset-item :deep(span:last-child) {
    color: #e2e8f0;
    font-weight: 500;
}

.preset-item:hover {
    border-color: rgba(212, 175, 55, 0.55);
    background: rgba(255, 255, 255, 0.09);
}

.preset-grid :deep(.ant-radio-wrapper-checked) {
    border-color: #d4af37;
    background: rgba(212, 175, 55, 0.14);
}

.preset-grid :deep(.ant-radio-wrapper-checked span:last-child) {
    color: #ffffff;
    font-weight: 600;
}

.preset-item :deep(.ant-radio-inner) {
    background: rgba(15, 23, 42, 0.7);
    border-color: rgba(255, 255, 255, 0.35);
}

.preset-item :deep(.ant-radio-checked .ant-radio-inner) {
    border-color: #d4af37;
    background-color: #d4af37;
}

.preset-item :deep(.ant-radio-checked .ant-radio-inner::after) {
    background-color: #0f172a;
}

.date-range-box {
    margin-top: -2px;
}

.export-modal-body :deep(.ant-form-item-label > label) {
    color: #e2e8f0 !important;
    font-weight: 500;
}

.export-modal-body :deep(.ant-select-selector),
.export-modal-body :deep(.ant-picker) {
    background: rgba(255, 255, 255, 0.06) !important;
    border: 1px solid rgba(255, 255, 255, 0.2) !important;
    color: #f8fafc !important;
}

.export-modal-body :deep(.ant-select-selection-item),
.export-modal-body :deep(.ant-picker-input > input) {
    color: #f8fafc !important;
}

.export-modal-body :deep(.ant-select-selection-placeholder),
.export-modal-body :deep(.ant-picker-input > input::placeholder),
.export-modal-body :deep(.ant-select-arrow),
.export-modal-body :deep(.ant-picker-separator),
.export-modal-body :deep(.ant-picker-suffix) {
    color: #94a3b8 !important;
}

.search-include-box {
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(212, 175, 55, 0.12);
    border: 1px solid rgba(212, 175, 55, 0.35);
}

.search-include-box :deep(.ant-checkbox-wrapper) {
    color: #f8fafc;
}

.search-include-box :deep(strong) {
    color: #facc15;
}

.export-error {
    margin-top: -2px;
}

.export-note {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 2px 0 0;
    font-size: 12px;
    color: #94a3b8;
}

.note-icon {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    color: #d4af37;
}

@media (max-width: 520px) {
    .preset-grid {
        grid-template-columns: 1fr;
    }
}
</style>
