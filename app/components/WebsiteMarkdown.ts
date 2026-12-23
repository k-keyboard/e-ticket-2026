import { defineComponent, h } from 'vue'
import { websiteBlocks, websiteInline, type WebsiteInline, type WebsiteBlock } from '#shared/websiteMarkdown'

export default defineComponent({
    name: 'WebsiteMarkdown',
    props: { body: { type: String, required: true }, allowLinks: Boolean },
    setup(props) {
        const inline = (tokens: WebsiteInline[]): any[] => tokens.map(token => token.kind === 'text'
            ? token.text : token.kind === 'link' ? h('a', { href: token.href }, token.text)
                : h(token.kind, token.kind === 'code' ? token.text : inline(token.children || [])))
        const blocks = (nodes: WebsiteBlock[]): any[] => {
            const result: any[] = []
            let items: WebsiteBlock[] = []
            const flush = () => {
                if (items.length) result.push(h('ul', items.map(item => h('li', [...inline(websiteInline(item.text, props.allowLinks)), ...blocks(item.children)]))))
                items = []
            }
            for (const node of nodes) {
                if (node.kind === 'item') items.push(node)
                else { flush(); result.push(h('p', inline(websiteInline(node.text, props.allowLinks)))) }
            }
            flush()
            return result
        }
        return () => h('div', { class: 'section-body' }, blocks(websiteBlocks(props.body)))
    },
})