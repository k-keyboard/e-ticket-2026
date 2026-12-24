import { websiteBlocks, websiteInline, type WebsiteBlock, type WebsiteInline } from './websiteMarkdown.ts'

export const FAQ_ANSWER_LIMIT = 10000
export const FAQ_ORDER_LIMIT = 1000000
export const nextFaqOrder = (highest: number | null) => (highest ?? 0) + 1

const inlineText = (tokens: WebsiteInline[]): string => tokens
    .map(token => token.children ? inlineText(token.children) : token.text).join('')

const blockText = (blocks: WebsiteBlock[]): string => blocks
    .map(block => [inlineText(websiteInline(block.text, true)), blockText(block.children)].filter(Boolean).join('\n')).join('\n')

export function faqAnswerText(answer: string, format: string): string {
    return format === 'markdown' ? blockText(websiteBlocks(answer)) : answer
}

export function hasFaqAnswerText(answer: string, format: string): boolean {
    return Boolean(faqAnswerText(answer, format).replace(/[\u200B\u200C\u200D\u2060]/g, '').trim())
}