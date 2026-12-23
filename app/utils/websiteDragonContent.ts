import { websiteBlocks, websiteInline, websiteLinkHref, type WebsiteInline } from '#shared/websiteMarkdown'

const marks = ['bold', 'italic', 'code'] as const
type Mark = typeof marks[number]
type Segment = { text: string, marks: Mark[], href?: string }
type Line = { depth: number | null, segments: Segment[] }
type TextData = { id: string, classList: string[], textContent: string, depth?: number }

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function plainTextDragonDocument(text: string): DEContentData {
    return [{ type: 'text', id: 'plain-text-1', classList: [], textContent: escape(text).replace(/\r\n?|\n/g, '<br>') }]
}

function append(segments: Segment[], text: string, decorations: Mark[], href?: string) {
    if (!text) return
    const active = marks.filter(mark => decorations.includes(mark))
    const previous = segments.at(-1)
    if (previous && previous.href === href && previous.marks.join() === active.join()) previous.text += text
    else segments.push({ text, marks: active, ...(href ? { href } : {}) })
}

function inline(tokens: WebsiteInline[], decorations: Mark[] = [], result: Segment[] = []): Segment[] {
    for (const token of tokens) {
        if (token.kind === 'text' || token.kind === 'code' || token.kind === 'link') {
            append(result, token.text, token.kind === 'code' ? [...decorations, 'code'] : decorations, token.kind === 'link' ? token.href : undefined)
        } else {
            inline(token.children ?? [], [...decorations, token.kind === 'strong' ? 'bold' : 'italic'], result)
        }
    }
    return result
}

function lines(body: string, allowLinks: boolean): Line[] {
    return websiteBlocks(body).flatMap(block => [
        { depth: block.kind === 'item' ? 0 : null, segments: inline(websiteInline(block.text, allowLinks)) },
        ...block.children.map(child => ({ depth: 1, segments: inline(websiteInline(child.text, allowLinks)) })),
    ])
}

export function websiteDragonDocument(body: string, allowLinks = false): DEContentData {
    const data: DEContentData = []
    let nextId = 0
    const id = () => `policy-${++nextId}`
    for (const { depth, segments } of lines(body, allowLinks)) {
        const item = { id: id(), classList: [], textContent: segments.map(({ text, marks, href }) => href
            ? `<a class="de-link${marks.map(mark => ` de-${mark}`).join('')}" href="${escape(href)}">${escape(text)}</a>`
            : marks.length ? `<span class="${marks.map(mark => `de-${mark}`).join(' ')}">${escape(text)}</span>` : escape(text)).join('') }
        if (depth === null) data.push({ type: 'text', ...item })
        else {
            const previous = data.at(-1)
            const child = { ...item, depth }
            if (previous?.type === 'list') previous.child.push(child)
            else data.push({ type: 'list', id: id(), element: 'ul', child: [child] })
        }
    }
    return data.length ? data : [{ type: 'text', id: id(), classList: [], textContent: '' }]
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name: string) => entities[name]!)

// Dragon renders textContent as HTML. Allow only its known marks and validated anchors.
// Validate the complete string before any data goes back into the editor.
function readText(html: string, allowLinks: boolean, origin?: string): Segment[][] | null {
    const result: Segment[][] = [[]]
    let active: Mark[] | null = null
    let href: string | undefined
    for (const match of html.matchAll(/<[^>]*>|[^<]+|</g)) {
        const token = match[0]
        if (token === '<br>' && !active) result.push([])
        else if (token === '</span>' && active && !href) active = null
        else if (token === '</a>' && href) { active = null; href = undefined }
        else if (token.startsWith('<')) {
            if (allowLinks && !active && token.startsWith('<a ')) {
                const link = token.match(/^<a class="de-link((?: de-(?:bold|italic|code))*)" href="([^"<>]+)">$/)
                if (!link || /&(?!amp;|lt;|gt;|quot;|apos;|nbsp;)/.test(link[2]!)) return null
                const target = decode(link[2]!)
                const local = origin && target.startsWith(`${origin}/`) ? target.slice(origin.length) : target
                const safeHref = websiteLinkHref(local) ?? websiteLinkHref(target)
                if (!safeHref || !websiteLinkHref(target)) return null
                href = safeHref
                active = link[1]!.trim().split(' ').filter(Boolean).map(name => name.slice(3) as Mark)
                continue
            }
            const classes = !active && token.match(/^<span class="(de-(?:bold|italic|code)(?: de-(?:bold|italic|code))*)">$/)?.[1]
            if (!classes) return null
            active = classes.split(' ').map(name => name.slice(3) as Mark)
        } else {
            const parts = decode(token).split(/\r\n?|\n/)
            for (const [index, part] of parts.entries()) {
                if (index) result.push([])
                append(result.at(-1)!, part, active ?? [], href)
            }
        }
    }
    return active ? null : result
}

const delimiters: Record<Mark, string> = { bold: '**', italic: '*', code: '`' }
function serialize(segments: Segment[], order: readonly Mark[]) {
    let output = ''
    let open: Mark[] = []
    for (const { text, marks, href } of segments) {
        const active = order.filter(mark => marks.includes(mark))
        let shared = 0
        while (shared < open.length && open[shared] === active[shared]) shared++
        output += open.slice(shared).reverse().map(mark => delimiters[mark]).join('')
        output += active.slice(shared).map(mark => delimiters[mark]).join('') + (href ? `[${text}](${href})` : text)
        open = active
    }
    return output + open.reverse().map(mark => delimiters[mark]).join('')
}

export function websiteDragonValue(data: DEContentData, allowPlainText = false, allowLinks = false, origin?: string): { kind: 'ok' | 'plain', value: string } | { kind: 'unsupported' | 'unrepresentable' } {
    const source: Line[] = []
    function read(data: TextData, depth: number | null) {
        if (data.classList.length || (depth === null && data.depth)) return false
        const parts = readText(data.textContent, allowLinks, origin)
        if (!parts) return false
        for (const segments of parts) {
            source.push({ depth, segments })
        }
        return true
    }
    for (const block of data) {
        if (block.type === 'text') {
            if (!read(block, null)) return { kind: 'unsupported' }
        } else if (block.type === 'list' && block.element === 'ul') {
            for (const item of block.child) {
                if (!read(item, item.depth ?? 0)) return { kind: 'unsupported' }
            }
        } else return { kind: 'unsupported' }
    }
    if (allowPlainText && source.every(line => line.depth === null && line.segments.every(segment => !segment.marks.length && !segment.href))) {
        return { kind: 'plain', value: source.map(line => line.segments.map(segment => segment.text).join('')).join('\n').trim() }
    }
    const linesWithContent = source.filter(({ depth, segments }) => depth !== null || segments.some(segment => segment.text.trim()))
    const visible = linesWithContent.filter(({ depth, segments }, index) => segments.some(segment => segment.text.trim())
        || (depth !== null && (linesWithContent[index + 1]?.depth ?? 0) > depth))
    for (const order of [marks, ['italic', 'bold', 'code'] as const]) {
        const candidate = visible.map(({ depth, segments }) => (depth === null ? '' : depth === 0 ? '* ' : '  * ')
            + serialize(segments, order)).join('\n')
        if (JSON.stringify(lines(candidate, allowLinks)) === JSON.stringify(visible)) return { kind: 'ok', value: candidate }
    }
    return { kind: 'unrepresentable' }
}