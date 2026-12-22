type Text = { id: string, classList: string[], textContent: string, depth?: number }
export type ArticleBlock = (Text & { type: 'text' }) | (Text & { type: 'heading', level: number })
    | { type: 'list', id: string, element: 'ul' | 'ol', child: Text[], start?: number }
    | { type: 'code', id: string, textContent: string, language: string, filename: string }
    | { type: 'divider', id: string }

const marks = [['strong', 'bold'], ['em', 'italic'], ['u', 'underline'], ['s', 'strikethrough'], ['code', 'code']] as const
export const articleQuote = 'de-article-quote'
const alignments = ['left', 'center', 'right', 'justify'] as const
export const articleBlockClasses = (classes: string[]) => classes.filter(name => name === articleQuote || alignments.some(align => name === `de-align-${align}`))
const readAlignment = (element: Element) => alignments.filter(value => (element as HTMLElement).style?.textAlign === value).map(value => `de-align-${value}`)
const blockStyle = (block: Text) => {
    const align = alignments.find(value => block.classList.includes(`de-align-${value}`))
    const depth = Number.isInteger(block.depth) && block.depth! > 0 && block.depth! <= 5 ? `;margin-inline-start:${block.depth! * 1.5}em` : ''
    return align || depth ? ` style="${align ? `text-align:${align}` : ''}${depth.replace(/^;/, align ? ';' : '')}"` : ''
}
export const articleEscape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const articleId = () => `article-${crypto.randomUUID()}`
export const articleText = (textContent = ''): Text & { type: 'text' } => ({ type: 'text', id: articleId(), classList: [], textContent })
function parse(html: string) {
    const template = document.createElement('template')
    template.innerHTML = html
    return template.content
}

function safeLink(href: string) {
    try { return Boolean(href) && ['http:', 'https:', 'mailto:', 'tel:'].includes(new URL(href, 'https://example.invalid').protocol) }
    catch { return false }
}

function inline(nodes: NodeListOf<ChildNode>, dragon: boolean, active: string[] = []): string {
    return [...nodes].map(node => {
        if (node.nodeType === Node.TEXT_NODE) {
            const text = articleEscape(node.textContent ?? '')
            if (!text || !active.length) return text
            return dragon ? `<span class="${active.map(mark => `de-${mark}`).join(' ')}">${text}</span>`
                : marks.filter(([, mark]) => active.includes(mark)).reduceRight((html, [tag]) => `<${tag}>${html}</${tag}>`, text)
        }
        if (!(node instanceof Element)) return ''
        const tag = node.localName
        if (tag === 'br') return node.hasAttribute('data-article-placeholder') ? '' : '<br>'
        if (['script', 'style', 'template', 'iframe', 'object'].includes(tag)) return ''
        const aliases: Record<string, string> = { b: 'strong', i: 'em', strike: 's', del: 's' }
        const next = marks.filter(([name, mark]) => name === (aliases[tag] || tag) || node.classList.contains(`de-${mark}`)).map(([, mark]) => mark)
        const text = inline(node.childNodes, dragon, [...new Set([...active, ...next])])
        if (tag === 'a') {
            const href = node.getAttribute('href') ?? ''
            if (safeLink(href)) {
                return `<a${dragon ? ' class="de-link"' : ''} href="${articleEscape(href)}">${text}</a>`
            }
        }
        return text
    }).join('')
}

export const articleInline = (html: string, dragon: boolean) => inline(parse(html).childNodes, dragon)
export const articleCodeText = (html: string) => {
    const content = parse(html)
    content.querySelectorAll('br').forEach(node => node.replaceWith(node.hasAttribute('data-article-placeholder') ? '' : '\n'))
    return content.textContent ?? ''
}

// Leave legacy HTML that cannot round-trip untouched rather than silently dropping blocks.
export function articleDocument(html: string): ArticleBlock[] | null {
    const blocks: ArticleBlock[] = []
    const allowedInline = new Set(['br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'code', 'a'])
    const validInline = (node: Element) => [...node.querySelectorAll('*')].every(child => allowedInline.has(child.localName))
    for (const node of parse(html).childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            if (node.textContent?.trim()) blocks.push(articleText(articleEscape(node.textContent)))
            continue
        }
        if (!(node instanceof Element)) continue
        const tag = node.localName
        const text = () => {
            const margin = (node as HTMLElement).style?.marginInlineStart.match(/^([\d.]+)em$/)
            const depth = margin ? Number(margin[1]) / 1.5 : 0
            return { ...articleText(inline(node.childNodes, true)), classList: readAlignment(node), ...(Number.isInteger(depth) && depth > 0 && depth <= 5 ? { depth } : {}) }
        }
        if (tag === 'p' && validInline(node)) blocks.push(text())
        else if (/^h[1-6]$/.test(tag) && validInline(node)) blocks.push({ ...text(), type: 'heading', level: Number(tag[1]) })
        else if (tag === 'blockquote' && node.children.length === 1 && node.firstElementChild?.localName === 'p' && validInline(node.firstElementChild)) {
            blocks.push({ ...articleText(inline(node.firstElementChild.childNodes, true)), classList: [articleQuote, ...readAlignment(node.firstElementChild)] })
        } else if (tag === 'hr') blocks.push({ type: 'divider', id: articleId() })
        else if (tag === 'pre' && node.children.length === 1 && node.firstElementChild?.localName === 'code' && !node.firstElementChild.children.length) {
            const code = node.firstElementChild
            blocks.push({ type: 'code', id: articleId(), filename: '', language: code.className.match(/^language-([a-z0-9-]+)$/i)?.[1] ?? 'text', textContent: articleEscape(code.textContent ?? '') })
        } else if (tag === 'ul' || tag === 'ol') {
            const child: Text[] = []
            function list(element: Element, depth: number): boolean {
                for (const item of element.children) {
                    const [paragraph, nested, extra] = item.children
                    if (item.localName !== 'li' || paragraph?.localName !== 'p' || !validInline(paragraph) || extra) return false
                    child.push({ id: articleId(), depth, classList: readAlignment(paragraph), textContent: inline(paragraph.childNodes, true) })
                    if (nested && (nested.localName !== tag || nested.hasAttribute('start') || !list(nested, depth + 1))) return false
                }
                return true
            }
            if (!list(node, 0) || !child.length) return null
            const start = tag === 'ol' && node.hasAttribute('start') ? Number(node.getAttribute('start')) : undefined
            blocks.push({ type: 'list', id: articleId(), element: tag, child, ...(Number.isSafeInteger(start) ? { start } : {}) })
        } else return null
    }
    return blocks.length ? blocks : [articleText()]
}

export function articleHtml(blocks: ArticleBlock[]): string {
    const html = blocks.map(block => {
        if (block.type === 'divider') return '<hr>'
        if (block.type === 'code') {
            const language = /^[a-z0-9-]+$/i.test(block.language) && block.language !== 'text' ? ` class="language-${block.language}"` : ''
            return `<pre><code${language}>${articleEscape(articleCodeText(block.textContent))}</code></pre>`
        }
        if (block.type === 'list') {
            let index = 0
            const render = (depth: number): string => {
                const start = depth === 0 && block.element === 'ol' && Number.isSafeInteger(block.start) ? ` start="${block.start}"` : ''
                let result = `<${block.element}${start}>`
                while (index < block.child.length) {
                    const child = block.child[index]!
                    if ((child.depth ?? 0) < depth) break
                    index++
                    result += `<li><p${blockStyle({ ...child, depth: 0 })}>${articleInline(child.textContent, false)}</p>`
                    if (index < block.child.length && (block.child[index]!.depth ?? 0) > depth) result += render(block.child[index]!.depth!)
                    result += '</li>'
                }
                return `${result}</${block.element}>`
            }
            return render(0)
        }
        const content = articleInline(block.textContent, false)
        const tag = block.type === 'heading' && [1, 2, 3, 4, 5, 6].includes(block.level) ? `h${block.level}` : 'p'
        const style = blockStyle(block)
        return block.classList.includes(articleQuote) ? `<blockquote><p${style}>${content}</p></blockquote>` : `<${tag}${style}>${content}</${tag}>`
    }).join('')
    return parse(html).textContent?.trim() || blocks.some(block => block.type === 'divider') ? html : ''
}