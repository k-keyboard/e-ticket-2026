<script setup lang="ts">
import { message } from 'ant-design-vue'

const props = withDefaults(defineProps<{
    checked: boolean, name: string, disabled?: boolean, note?: string,
    onLabel?: string, offLabel?: string, save: (checked: boolean) => Promise<unknown>
}>(), { onLabel: 'เผยแพร่', offLabel: 'ไม่เผยแพร่' })
const target = ref<boolean | null>(null)
const open = computed(() => target.value !== null)
const saving = ref(false)
const action = computed(() => (target.value ?? props.checked) ? props.onLabel : props.offLabel)

function request(checked: boolean) {
    if (open.value || props.disabled || checked === props.checked) return
    target.value = checked
}

function cancel() {
    if (!saving.value) target.value = null
}

async function confirm() {
    const checked = target.value
    if (checked === null || saving.value || props.disabled) return
    saving.value = true
    try {
        await props.save(checked)
        target.value = null
        message.success('เปลี่ยนสถานะเรียบร้อยแล้ว')
    } catch (error) {
        message.error((error as { data?: { message?: string } })?.data?.message || 'เปลี่ยนสถานะไม่สำเร็จ')
    } finally { saving.value = false }
}
</script>

<template>
    <span class="admin-status-control">
        <a-switch class="admin-status-switch" :checked="checked" :disabled="disabled || open" :loading="saving"
            :aria-label="`${name}: ${checked ? onLabel : offLabel}`"
            :checked-children="onLabel" :un-checked-children="offLabel" @change="request" />
        <a-modal :open="open" :title="`ยืนยันเปลี่ยนสถานะเป็น “${action}”?`" centered :mask-closable="false"
            :closable="!saving" :keyboard="!saving" :confirm-loading="saving" :cancel-button-props="{ disabled: saving }"
            :ok-button-props="{ disabled }" ok-text="ยืนยัน" cancel-text="ยกเลิก" @ok="confirm" @cancel="cancel">
            <p>{{ name }}</p>
            <p v-if="note">{{ note }}</p>
        </a-modal>
    </span>
</template>