// Deliberately limited Markdown: render nodes, never HTML or arbitrary links.
export type WebsiteInline = { kind: 'text' | 'strong' | 'em' | 'code', text: string, children?: WebsiteInline[] }
export const websiteInline = (text: string): WebsiteInline[] => {
    const result: WebsiteInline[] = []
    const pattern = /\*\*(.+?)\*\*|\*([^*]+(?:\*\*.+?\*\*[^*]*)*)\*|`([^`]+)`/g
    let offset = 0
    for (const match of text.matchAll(pattern)) {
        if (match.index! > offset) result.push({ kind: 'text', text: text.slice(offset, match.index) })
        const kind = match[1] !== undefined ? 'strong' : match[2] !== undefined ? 'em' : 'code'
        const value = match[1] ?? match[2] ?? match[3]
        result.push({ kind, text: value, ...(kind !== 'code' ? { children: websiteInline(value) } : {}) })
        offset = match.index! + match[0].length
    }
    if (offset < text.length) result.push({ kind: 'text', text: text.slice(offset) })
    return result
}
export type WebsiteBlock = { kind: 'paragraph' | 'item', text: string, children: WebsiteBlock[] }
export const websiteBlocks = (body: string): WebsiteBlock[] => {
    const blocks: WebsiteBlock[] = []
    let parent: WebsiteBlock | undefined
    for (const line of body.split('\n')) {
        if (!line.trim()) { parent = undefined; continue }
        const bullet = line.match(/^(\s*)\* (.*)$/)
        const block: WebsiteBlock = { kind: bullet ? 'item' : 'paragraph', text: bullet ? bullet[2] : line, children: [] }
        if (bullet && bullet[1].length && parent?.kind === 'item') parent.children.push(block)
        else { blocks.push(block); parent = block }
    }
    return blocks
}