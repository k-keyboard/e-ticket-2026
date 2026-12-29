// Deliberately limited Markdown: render nodes, never HTML.
export type WebsiteInline = { kind: 'text' | 'strong' | 'em' | 'code', text: string, children?: WebsiteInline[] }
    | { kind: 'link', text: string, href: string, children?: never }

export function websiteLinkHref(value: string): string | null {
    if (/[\s\p{Cc}<>"\\()]/u.test(value)) return null
    if (/^#.+/.test(value) || /^\/(?!\/)/.test(value)) return value
    if (!/^https?:\/\/[^/?#]/i.test(value)) return null
    try {
        const url = new URL(value)
        return url.hostname && !url.username && !url.password ? value : null
    } catch { return null }
}

export const websiteInline = (text: string, allowLinks = false, onInvalidLink?: () => void): WebsiteInline[] => {
    const result: WebsiteInline[] = []
    const formatting = /\*\*(?<strong>.+?)\*\*|\*(?<emphasis>[^*]+(?:\*\*.+?\*\*[^*]*)*)\*|`(?<code>[^`]+)`/.source
    const links = /\[(?<label>[^\[\]\r\n]+)\]\((?<target>(?:[^()\r\n]|\([^()\r\n]*\))*)\)/.source
    const pattern = new RegExp(allowLinks ? `${links}|${formatting}` : formatting, 'g')
    let offset = 0
    for (const match of text.matchAll(pattern)) {
        if (match.index! > offset) result.push({ kind: 'text', text: text.slice(offset, match.index) })
        const { label, target, strong, emphasis, code } = match.groups!
        if (label !== undefined && target !== undefined) {
            const href = websiteLinkHref(target)
            if (!href) onInvalidLink?.()
            result.push(href ? { kind: 'link', text: label, href } : { kind: 'text', text: match[0] })
        } else {
            const kind = strong !== undefined ? 'strong' : emphasis !== undefined ? 'em' : 'code'
            const value = (strong ?? emphasis ?? code)!
            result.push({ kind, text: value, ...(kind !== 'code' ? { children: websiteInline(value, allowLinks, onInvalidLink) } : {}) })
        }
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