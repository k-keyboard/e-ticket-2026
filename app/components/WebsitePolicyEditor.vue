<script setup lang="ts">
import { plainTextDragonDocument, websiteDragonDocument, websiteDragonValue } from '../utils/websiteDragonContent'
import { websiteLinkHref } from '#shared/websiteMarkdown'

const props = defineProps<{ modelValue: string, label: string, limit: number, disabled: boolean, active: boolean, plainText?: boolean, allowPlainText?: boolean, allowLinks?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string, format: 'text' | 'markdown'], invalid: [invalid: boolean], activate: [] }>()
const root = ref<HTMLElement | null>(null)
const toDocument = (value: string) => props.plainText ? plainTextDragonDocument(value) : websiteDragonDocument(value, props.allowLinks)
const data = ref(toDocument(props.modelValue))
const editorKey = ref(0)
const length = ref(props.modelValue.length)
const invalidFormat = ref(false)
const rejected = ref(false)
const indentNotice = ref(false)
const linkNotice = ref(false)
let currentValue = props.modelValue

function receive(blocks: DEContentData) {
    indentNotice.value = false
    const result = websiteDragonValue(blocks, props.allowPlainText, props.allowLinks, window.location.origin)
    rejected.value = result.kind === 'unsupported'
    if (rejected.value) {
        // Discard unsupported blocks/markup before Dragon can render the emitted HTML.
        editorKey.value++
        return
    }
    data.value = blocks
    invalidFormat.value = result.kind === 'unrepresentable'
    if ('value' in result) {
        length.value = result.value.length
        if (length.value <= props.limit) {
            currentValue = result.value
            emit('update:modelValue', result.value, result.kind === 'plain' ? 'text' : 'markdown')
        }
    }
    emit('invalid', invalidFormat.value || length.value > props.limit)
}

function load(value: string) {
    currentValue = value
    data.value = toDocument(value)
    editorKey.value++
    length.value = value.length
    invalidFormat.value = false
    rejected.value = false
    indentNotice.value = false
    linkNotice.value = false
    emit('invalid', length.value > props.limit)
}
watch(() => props.modelValue, value => { if (value !== currentValue) load(value) })

const textSelector = '.de-text-block, .de-item-text'

// Dragon has one shared store and shared window listeners. Its viewer keeps inactive
// content visible; focus or a pointer press swaps in the editor for that section.
async function activate(event?: MouseEvent) {
    if (props.disabled || props.active || !root.value) return
    const preview = root.value.querySelector('.policy-editor-preview')
    const hit = event?.target instanceof Element ? event.target.closest(textSelector) : null
    const fields = Array.from(preview?.querySelectorAll(textSelector) ?? [])
    const index = hit ? Math.max(0, fields.indexOf(hit)) : 0
    let offset: number | undefined
    if (hit && event) {
        const point = document.caretRangeFromPoint?.(event.clientX, event.clientY)
        if (point && hit.contains(point.startContainer)) {
            const prefix = document.createRange()
            prefix.selectNodeContents(hit)
            prefix.setEnd(point.startContainer, point.startOffset)
            offset = prefix.toString().length
        }
    }
    emit('activate')
    await nextTick()
    if (!props.active || props.disabled) return
    const field = root.value?.querySelectorAll<HTMLElement>('.dragon-editor [contenteditable="true"]')[index]
    if (!field) return
    field.focus({ preventScroll: true })
    const range = document.createRange()
    range.selectNodeContents(field)
    range.collapse(false)
    if (offset !== undefined) {
        const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const size = node.textContent?.length ?? 0
            if (offset <= size) { range.setStart(node, offset); range.collapse(true); break }
            offset -= size
        }
    }
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    field.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
}

function activatePointer(event: MouseEvent) {
    if (event.button !== 0) return
    event.preventDefault()
    void activate(event)
}

function canIndent(target: Element | null, decrease: boolean) {
    const item = target?.closest('.de-item-text')
    const list = item?.closest('.de-list-block')
    if (!item || !list) return false
    const depth = Number(Boolean(item.closest('.de-list-sub')))
    if (decrease) return depth === 1
    const items = Array.from(list.querySelectorAll('.de-item-text'))
    return depth === 0 && items.indexOf(item) > 0 && !item.parentElement?.querySelector('.de-list-sub')
}

function guardTab(event: KeyboardEvent) {
    if (event.key !== 'Tab' || event.isComposing || !(event.target instanceof Element)
        || !event.target.matches('[contenteditable="true"]')) return
    // Let the browser move focus when this is not a supported list indentation.
    if (!canIndent(event.target, event.shiftKey)) event.stopPropagation()
}

function guardIndent(event: MouseEvent) {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest('.de-menu-wrap > .de-col:nth-child(6) > button')
    if (!button) return
    const anchor = window.getSelection()?.anchorNode
    const target = anchor instanceof Element ? anchor : anchor?.parentElement ?? null
    if (target && root.value?.contains(target) && canIndent(target, !button.previousElementSibling)) return
    event.preventDefault()
    event.stopPropagation()
    indentNotice.value = true
}

function guardLink(event: MouseEvent) {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest('.de-link-text-area > button')
    const input = button?.parentElement?.querySelector<HTMLInputElement>('input')
    if (!props.allowLinks || !input) return
    const href = websiteLinkHref(input.value.trim())
    linkNotice.value = !href
    if (!href) {
        event.preventDefault()
        event.stopPropagation()
        input.focus()
        return
    }
    // Dragon accepts absolute URLs and fragments; preserve same-site paths on serialization.
    const nativeHref = href.startsWith('/') ? `${window.location.origin}${href}` : href.replace(/^https?:/i, scheme => scheme.toLowerCase())
    if (input.value !== nativeHref) {
        input.value = nativeHref
        input.dispatchEvent(new Event('input', { bubbles: true }))
    }
}

function guardClick(event: MouseEvent) {
    guardIndent(event)
    guardLink(event)
}

function pasteText(event: ClipboardEvent) {
    if (!(event.target instanceof HTMLElement) || !event.target.isContentEditable) return
    event.preventDefault()
    event.stopPropagation()
    const text = event.clipboardData?.getData('text/plain')
    if (!text) return
    // Generate only escaped text and line breaks, keeping the browser's undo behavior.
    const html = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\r\n?|\n/g, '<br>')
    document.execCommand('insertHTML', false, html)
}
</script>

<template>
    <div ref="root" class="website-policy-editor" :class="{ 'allows-links': allowLinks }" role="group" :aria-label="label" :inert="disabled"
        @paste.capture="pasteText" @drop.prevent.stop @keydown.capture="guardTab" @click.capture="guardClick">
        <ClientOnly>
            <DragonEditor v-if="active" :key="editorKey" :model-value="data" :anchor-tag-target="allowLinks ? '' : '_blank'" @update:model-value="receive" />
            <div v-else class="policy-editor-preview" tabindex="0" @focus.self="activate()"
                @mousedown="activatePointer" @mouseup.capture.stop @click="activate($event)">
                <DragonEditorViewer :content="data" />
            </div>
        </ClientOnly>
        <div class="editor-feedback" aria-live="polite">
            <span v-if="invalidFormat" class="editor-error">รูปแบบนี้แสดงบนเว็บไซต์ไม่ได้ กรุณาแก้ไขก่อนบันทึก</span>
            <span v-else-if="indentNotice" class="editor-error">เยื้องได้เฉพาะรายการหัวข้อย่อย และซ้อนได้หนึ่งระดับ</span>
            <span v-else-if="linkNotice" class="editor-error" role="status">ใช้ลิงก์ http://, https://, เส้นทาง เช่น /support หรือจุดหมาย เช่น #refund-policy</span>
            <span v-else-if="rejected" class="editor-error">ยกเลิกคำสั่งจัดรูปแบบล่าสุด เพราะบันทึกรูปแบบนี้ไม่ได้ ข้อความก่อนหน้ายังอยู่</span>
            <span v-else :class="{ 'editor-error': length > limit }">{{ length > limit ? 'เกินจำนวนอักขระ: ' : '' }}{{ length }} / {{ limit }}</span>
            <a-button v-if="invalidFormat || length > limit" size="small" html-type="button"
                @click="load(modelValue)">กลับไปใช้ข้อความล่าสุดในฟอร์ม</a-button>
        </div>
    </div>
</template>

<style scoped>
.website-policy-editor { min-width: 0; }
.website-policy-editor :deep(.de-body) { min-height: 144px; overflow-wrap: anywhere; }
.website-policy-editor :deep([contenteditable='true']), .policy-editor-preview { white-space: pre-wrap; }
.policy-editor-preview { cursor: text; }
.policy-editor-preview :deep(.dragon-editor-viewer) { background: var(--editor-background); border: 1px solid var(--editor-border); border-radius: var(--editor-radius-default); }
.policy-editor-preview :deep(.de-body) { padding: 16px 20px; line-height: 1.6; }
/* Dragon 4.1.3 has no per-command configuration. Hide tools the policy renderer can't store. */
.website-policy-editor:not(.allows-links) :deep(.de-menu-wrap > .de-col:nth-child(3)),
.website-policy-editor :deep(.de-menu-wrap > .de-col:nth-child(n+4):nth-child(-n+5)),
.website-policy-editor :deep(.de-menu-wrap > .de-col:nth-child(2) > .de-menu:nth-child(n+3):nth-child(-n+4)),
.website-policy-editor :deep(.de-add-block:not(:first-child):not(:nth-child(5))) { display: none; }
.allows-links :deep(.de-link-exit-area input[name='url']) { min-width: 0; }
.editor-feedback { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px; padding-top: 4px; font-size: 12px; color: #595959; }
.editor-error { color: #a8071a; }
</style>