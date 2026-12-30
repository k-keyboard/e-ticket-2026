<script setup lang="ts">
import { Ellipsis, Redo2, Undo2 } from 'lucide-vue-next'
import { articleBlockClasses, articleCodeText, articleDocument, articleEscape, articleHtml, articleId, articleInline, articleMarkdownPaste, articleQuote, articleText, type ArticleBlock } from '../utils/articleDragonContent'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const root = ref<HTMLElement>()
const pinia = usePinia()
const blocks = shallowRef<ArticleBlock[]>([])
const legacy = ref(false)
const ready = ref(false)
const history = shallowRef<string[]>([])
const cursor = ref(0)
const revision = ref(0)
let original = ''
let emitted = ''
let lastEdit = 0
let lastField: HTMLElement | null = null
let savedRange: Range | undefined
let savedTarget: HTMLElement | undefined

function load(value: string) {
    original = emitted = value
    const parsed = articleDocument(value)
    legacy.value = parsed === null
    blocks.value = parsed ?? []
    history.value = [JSON.stringify(blocks.value)]
    cursor.value = 0
    revision.value++
    lastEdit = 0
    savedRange = savedTarget = undefined
}
onMounted(() => { load(props.modelValue ?? ''); ready.value = true })
watch(() => props.modelValue, value => { if (ready.value && value !== emitted) load(value ?? '') })

function publish(value: string) {
    if (value === emitted) return
    emitted = value
    emit('update:modelValue', value)
}

function record(next: ArticleBlock[], typingField: HTMLElement | null = null) {
    // Dragon accepts HTML inside text blocks, so feed it only markup rebuilt from supported nodes.
    const safe = next.filter(block => ['text', 'heading', 'list', 'code', 'divider'].includes(block.type)).map(block => {
        if (block.type === 'divider') return block
        if (block.type === 'code') return { ...block, filename: '', textContent: articleEscape(articleCodeText(block.textContent)) }
        if (block.type === 'list') return { ...block, child: block.child.map(item => ({ ...item, classList: articleBlockClasses(item.classList), textContent: articleInline(item.textContent, true) })) }
        return { ...block, classList: articleBlockClasses(block.classList), textContent: articleInline(block.textContent, true) }
    })
    blocks.value = safe.length ? safe : [articleText()]
    const snapshot = JSON.stringify(blocks.value)
    if (snapshot === history.value[cursor.value]) return
    const now = performance.now()
    const entries = history.value.slice(0, cursor.value + 1)
    if (typingField && typingField === lastField && now - lastEdit < 650 && entries.length > 1 && cursor.value === history.value.length - 1) {
        entries[entries.length - 1] = snapshot
    } else entries.push(snapshot)
    history.value = entries.length > 101 ? [entries[0]!, ...entries.slice(-100)] : entries
    cursor.value = history.value.length - 1
    lastEdit = now
    lastField = typingField
    publish(articleHtml(blocks.value))
}

function restore(direction: number) {
    const next = cursor.value + direction
    if (next < 0 || next >= history.value.length) return
    const index = position()?.index ?? 0
    cursor.value = next
    blocks.value = JSON.parse(history.value[next]!)
    revision.value++
    lastEdit = 0
    publish(next === 0 ? original : articleHtml(blocks.value))
    void focusBlock(Math.min(index, blocks.value.length - 1))
}

function position() {
    const body = root.value?.querySelector('.de-body')
    const target = document.activeElement?.closest<HTMLElement>('[contenteditable="true"]')
    if (!body || !target || !body.contains(target)) return
    const index = [...body.children].findIndex(child => child.contains(target))
    return index < 0 ? undefined : { index, target }
}
async function focusBlock(index: number, last = false) {
    await nextTick()
    const block = root.value?.querySelector('.de-body')?.children[index]
    const fields = block?.querySelectorAll('[contenteditable="true"]:not(.de-filename)')
    const field = block?.matches('[contenteditable="true"]') ? block : fields?.[last ? fields.length - 1 : 0]
    if (!(field instanceof HTMLElement)) return
    field.focus({ preventScroll: true })
    const selection = window.getSelection()
    selection?.selectAllChildren(field)
    selection?.collapseToEnd()
    // The dropdown renders outside Dragon, whose outside-click handler clears the active block.
    // Re-sync selection after Vue has rendered the new block, even if focus is already there.
    syncActiveBlock(index, field)
}

function blockFormat(format: 'p' | 'quote' | 'ul' | 'ol' | 'code' | number) {
    const index = position()?.index ?? blocks.value.length - 1
    const next = [...blocks.value]
    const block = next[index]
    if (!block) return
    if (block.type === 'list' && (format === 'ol' || format === 'ul') && format !== block.element) {
        next[index] = { ...block, element: format, start: undefined }
    } else {
        const contents = block.type === 'list' ? block.child.map(item => item.textContent)
            : block.type === 'divider' ? [''] : block.type === 'code' ? [articleEscape(articleCodeText(block.textContent)).replaceAll('\n', '<br>')] : [block.textContent]
        if (block.type === 'list' && format === block.element) format = 'p'
        if (block.type === 'text' && block.classList.includes(articleQuote) && format === 'quote') format = 'p'
        if (block.type === 'heading' && format === block.level) format = 'p'
        if (block.type === 'code' && format === 'code') format = 'p'
        if (format === 'ol' || format === 'ul') {
            next[index] = { type: 'list', element: format, id: articleId(), child: contents.map(textContent => ({ ...articleText(textContent), depth: 0 })) }
        } else if (format === 'code') {
            next[index] = { type: 'code', id: articleId(), filename: '', language: 'text', textContent: articleEscape(contents.map(articleCodeText).join('\n')) }
        } else {
            next.splice(index, 1, ...contents.map(textContent => {
                const text = articleText(textContent)
                if (format === 'quote') text.classList = [articleQuote]
                return typeof format === 'number' ? { ...text, type: 'heading' as const, level: format } : text
            }))
        }
    }
    record(next)
    void focusBlock(index)
}

function clearFormatting() {
    const current = position()
    if (!current) return
    const { index } = current
    const block = blocks.value[index]
    if (!block || block.type === 'divider') return
    const content = block.type === 'list' ? block.child.map(item => item.textContent) : [block.textContent]
    const next = [...blocks.value]
    next.splice(index, 1, ...content.map(html => articleText(articleEscape(articleCodeText(html)).replaceAll('\n', '<br>'))))
    record(next)
    void focusBlock(index)
}

function paste(event: ClipboardEvent) {
    const current = position()
    if (!current) return
    event.preventDefault()
    event.stopPropagation()
    const text = event.clipboardData?.getData('text/plain')
    if (!text) return
    const block = blocks.value[current.index]
    const selection = window.getSelection()
    const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined
    const markdown = block?.type === 'code' ? null : articleMarkdownPaste(text)
    lastEdit = 0
    if (markdown && !markdown.inline && range && current.target.contains(range.commonAncestorContainer)
        && (block?.type === 'text' || block?.type === 'heading')) {
        const fragment = (before: boolean) => {
            const slice = document.createRange()
            slice.selectNodeContents(current.target)
            if (before) slice.setEnd(range.startContainer, range.startOffset)
            else slice.setStart(range.endContainer, range.endOffset)
            const container = document.createElement('div')
            container.append(slice.cloneContents())
            const html = articleInline(container.innerHTML, true)
            return html === '<br>' ? '' : html
        }
        const before = fragment(true)
        const after = fragment(false)
        const next = [...blocks.value]
        next.splice(current.index, 1, ...(before ? [{ ...block, textContent: before }] : []), ...markdown.blocks,
            ...(after ? [{ ...block, id: articleId(), textContent: after }] : []))
        const end = current.index + Number(Boolean(before)) + markdown.blocks.length - 1
        const focus = markdown.blocks.at(-1)?.type === 'divider' ? end + 1 : end
        if (!next[focus] || next[focus]?.type === 'divider') next.splice(focus, 0, articleText())
        record(next)
        revision.value++
        void focusBlock(focus, true)
        return
    }
    const inline = markdown?.inline && markdown.blocks[0]?.type === 'text' ? markdown.blocks[0].textContent : null
    document.execCommand('insertHTML', false, inline ?? articleEscape(text).replace(/\r\n?|\n/g, '<br>'))
    lastEdit = 0
}

function hardBreak() {
    const current = position()
    const selection = window.getSelection()
    if (!current || !selection?.rangeCount) return
    const range = selection.getRangeAt(0)
    if (!current.target.contains(range.commonAncestorContainer)) return
    range.deleteContents()
    const br = document.createElement('br')
    range.insertNode(br)
    range.setStartAfter(br)
    range.collapse(true)
    const tail = range.cloneRange()
    tail.setEnd(current.target, current.target.childNodes.length)
    if (!tail.toString() && !tail.cloneContents().querySelector('br')) {
        const placeholder = document.createElement('br')
        placeholder.dataset.articlePlaceholder = ''
        range.insertNode(placeholder)
        range.setStartBefore(placeholder)
        range.collapse(true)
    }
    selection.removeAllRanges()
    selection.addRange(range)
    lastEdit = 0
    current.target.dispatchEvent(new Event('input', { bubbles: true }))
}
function prepareNativeTool(event: MouseEvent) {
    if (!(event.target instanceof Element) || !event.target.closest('.de-menu-bar button')) return
    lastEdit = 0
    if (!event.target.closest('.de-menu-wrap > .de-col:nth-child(2)')) return
    const current = position() ?? (savedTarget?.isConnected ? { target: savedTarget } : undefined)
    const selection = window.getSelection()
    if (!current || !selection?.rangeCount || current.target.closest('.de-code-block')) return
    const range = selection.getRangeAt(0)
    if (!current.target.contains(range.commonAncestorContainer)) return
    if (!range.collapsed) {
        // Dragon's mark routine expects text-node endpoints, including for Select All.
        const walker = document.createTreeWalker(current.target, NodeFilter.SHOW_TEXT)
        let first: Text | undefined
        let last: Text | undefined
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!range.intersectsNode(node) || !node.textContent) continue
            first ??= node as Text
            last = node as Text
        }
        if (!first || !last) return
        const normalized = document.createRange()
        normalized.setStart(first, range.startContainer === first ? range.startOffset : 0)
        normalized.setEnd(last, range.endContainer === last ? range.endOffset : last.length)
        if (normalized.collapsed) return
        selection.removeAllRanges()
        selection.addRange(normalized)
    }
    current.target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
}

function keepEditorFocus(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('.de-menu-wrap .de-menu[type="button"]')) {
        event.preventDefault()
    }
}

const commands = [
    { key: 'p', label: 'Paragraph' },
    ...[1, 2, 3, 4, 5].map(level => ({ key: String(level), label: `Heading ${level}` })),
    { key: 'ul', label: 'Unordered List' }, { key: 'ol', label: 'Ordered List' },
    { key: 'quote', label: 'Blockquote' }, { key: 'code', label: 'Code Block' },
    { key: 'break', label: 'Line Break' }, { key: 'clear', label: 'Clear Formatting' },
]
function rememberSelection() {
    const current = position()
    const selection = window.getSelection()
    if (current && selection?.rangeCount && current.target.contains(selection.getRangeAt(0).commonAncestorContainer)) {
        savedRange = selection.getRangeAt(0).cloneRange()
        savedTarget = current.target
    }
}
function syncNativeSelection(event: Event) {
    if (!(event.target instanceof Element)) return
    const field = event.target.closest<HTMLElement>('.de-body [contenteditable="true"]')
    const body = field?.closest('.de-body')
    if (!field || !body) return
    const index = [...body.children].findIndex(child => child.contains(field))
    if (index >= 0) syncActiveBlock(index, field)
}
function syncActiveBlock(index: number, field: HTMLElement) {
    field.dispatchEvent(new FocusEvent('focus'))
    // Dragon 4.1.3 resets its shared selection when a toolbar popup is clicked outside it.
    const state = pinia.state.value.editorStore
    const block = blocks.value[index]
    if (state && block && root.value?.contains(field)) {
        state.selectedBlockIndex = index
        state.selectedBlockId = block.id
    }
}
function runCommand(key: string) {
    if (savedRange && savedTarget?.isConnected && savedTarget.contains(savedRange.commonAncestorContainer)) {
        savedTarget.focus({ preventScroll: true })
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(savedRange)
    }
    if (key === 'break') hardBreak()
    else if (key === 'clear') clearFormatting()
    else if (key === 'p' || key === 'ul' || key === 'ol' || key === 'quote' || key === 'code') blockFormat(key)
    else if (/^[1-5]$/.test(key)) blockFormat(Number(key))
}
function keyboard(event: KeyboardEvent) {
    if (event.isComposing || !position()) return
    const key = event.key.toLowerCase()
    if (key === 'enter' && event.shiftKey && !position()?.target.closest('.de-code-block')) {
        event.preventDefault()
        event.stopPropagation()
        hardBreak()
        return
    }
    if ((event.metaKey || event.ctrlKey) && !event.altKey && (key === 'z' || key === 'y')) {
        event.preventDefault()
        event.stopPropagation()
        restore(key === 'y' || event.shiftKey ? 1 : -1)
    }
}
</script>

<template>
    <ClientOnly>
        <template v-if="ready">
            <div v-if="legacy">
                <a-alert type="info" show-icon message="บทความนี้มีรูปแบบที่ Dragon Editor แก้ไขไม่ได้โดยไม่สูญเสียข้อมูล เนื้อหาเดิมจะไม่ถูกแก้ไข แต่ยังบันทึกการเปลี่ยนแปลงช่องอื่นได้" />
            </div>
            <div v-else ref="root" class="article-editor" role="group" aria-label="รายละเอียดเนื้อหา"
                @paste.capture="paste" @drop.prevent.stop @keydown.capture="keyboard" @click.capture="prepareNativeTool"
                @focusout.capture="rememberSelection" @mousedown.capture="keepEditorFocus"
                @focusin="syncNativeSelection" @mouseup.capture="syncNativeSelection">
                <!-- <div class="article-extra-tools" role="group" aria-label="Additional formatting tools" @mousedown.prevent="rememberSelection">
                    <button type="button" title="Undo" aria-label="Undo" :disabled="cursor === 0" @click="restore(-1)"><Undo2 :size="16" /></button>
                    <button type="button" title="Redo" aria-label="Redo" :disabled="cursor === history.length - 1" @click="restore(1)"><Redo2 :size="16" /></button>
                    <a-dropdown :trigger="['click']">
                        <button type="button" title="Format current block" aria-label="Format current block" aria-haspopup="menu"><Ellipsis :size="16" /></button>
                        <template #overlay>
                            <a-menu :items="commands" @click="runCommand(String($event.key))" />
                        </template>
                    </a-dropdown>
                </div> -->
                <DragonEditor :key="revision" :model-value="blocks"
                    @update:model-value="record($event, position()?.target)" />
            </div>
        </template>
        <template #fallback><a-spin tip="กำลังเตรียมเครื่องมือเขียน..." /></template>
    </ClientOnly>
</template>

<style scoped>
.article-editor { border: 1px solid #d9d9d9; border-radius: 8px; min-width: 0; }
.article-editor:focus-within { border-color: #1677ff; }
.article-extra-tools { display: flex; justify-content: flex-end; padding-inline: 4px; border-bottom: 1px solid #d9d9d9; }
.article-extra-tools button { display: grid; place-items: center; width: 34px; height: 34px; background: transparent; border: 0; cursor: pointer; }
.article-extra-tools button:disabled { opacity: .35; cursor: default; }
.article-extra-tools button:not(:disabled):hover { background: #f0f0f0; }
.article-editor :deep(.dragon-editor) { border: 0; }
/* These upload actions need an inline-media backend; article attachments stay in their existing form. */
.article-editor :deep(.de-menu-wrap > .de-col:has(input[type='file'])) { display: none; }
.article-editor :deep(.de-filename) { visibility: hidden; }
.article-editor :deep(.de-body) { min-height: 400px; padding: clamp(12px, 3vw, 24px); font-size: 16px; line-height: 1.7; overflow-wrap: anywhere; }
.article-editor :deep(.de-body > [contenteditable]:only-child) { min-height: 355px; }
.article-editor :deep([contenteditable]) { white-space: pre-wrap; }
.article-editor :deep(.de-article-quote) { border-inline-start: 4px solid #1677ff; padding-inline: 14px; background: #f0f7ff; font-style: italic; }
.article-editor :deep(.de-body h4) { font-size: 1.2em; font-weight: 700; }
.article-editor :deep(.de-body h5) { font-size: 1.1em; font-weight: 700; }
</style>