import { websiteDefaults } from './websiteDefaults.ts'
import { websiteBlocks, websiteInline } from './websiteMarkdown.ts'
export const websitePageSlugs = ['support', 'privacy-policy', 'terms-of-service'] as const
export type WebsitePageSlug = typeof websitePageSlugs[number]
export type WebsiteContent = {
    title: string
    subtitle: string
    effectiveDate: string
    contactEmail: string
    contactPhone: string
    sections: { id: string, title: string, body: string }[]
}
export const organizer = {
    name: 'TAKRA CO., LTD.',
    registration: '0505568013719',
    address: '90/1 Moo 3, Sob Lerm, Ban Pao, Mae Taeng, Chiang Mai 50150, Thailand',
}
export const isWebsitePageSlug = (value: unknown): value is WebsitePageSlug =>
    typeof value === 'string' && (websitePageSlugs as readonly string[]).includes(value)

export const validateWebsiteContent = (value: any, publishing = false, slug?: WebsitePageSlug): WebsiteContent => {
    const text = (input: unknown, max: number, required = false) => {
        if (typeof input !== 'string' || input.length > max || (required && !input.trim())) throw new Error('Invalid or missing page content')
        return input.trim()
    }
    if (!value || !Array.isArray(value.sections) || !value.sections.length || value.sections.length > 30) throw new Error('Provide 1–30 sections')
    const result: WebsiteContent = {
        title: text(value.title, 200, true), subtitle: text(value.subtitle, 1000),
        effectiveDate: text(value.effectiveDate, 10),
        contactEmail: text(value.contactEmail, 254), contactPhone: text(value.contactPhone, 40),
        sections: value.sections.map((section: any) => {
            if (!section || !/^[a-z][a-z0-9-]{0,79}$/.test(section.id)) throw new Error('Invalid section anchor')
            const body = text(section.body, 12000, true)
            for (const block of websiteBlocks(body)) {
                for (const line of [block, ...block.children]) websiteInline(line.text, true, () => {
                    throw new Error('ลิงก์ต้องใช้ http://, https://, เส้นทาง เช่น /support หรือจุดหมาย เช่น #refund-policy')
                })
            }
            return { id: section.id, title: text(section.title, 200, true), body }
        }),
    }
    if (new Set(result.sections.map(section => section.id)).size !== result.sections.length) throw new Error('Section anchors must be unique')
    if (result.effectiveDate && (!/^\d{4}-\d{2}-\d{2}$/.test(result.effectiveDate) ||
        Number.isNaN(Date.parse(result.effectiveDate)) || new Date(result.effectiveDate).toISOString().slice(0, 10) !== result.effectiveDate)) throw new Error('Invalid effective date')
    if (result.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.contactEmail)) throw new Error('Invalid contact email')
    if (result.contactPhone && !/^\+?[\d ()-]{7,40}$/.test(result.contactPhone)) throw new Error('Invalid contact phone')
    if (publishing) {
        if (slug === 'terms-of-service' && !result.sections.some(section => section.id === 'refund-policy')) throw new Error('Keep the refund-policy section anchor for public links')
        if (slug === 'privacy-policy' && !result.effectiveDate) throw new Error('Set an effective date before publishing')
        if (slug === 'support' && !result.contactEmail && !result.contactPhone) throw new Error('Provide a real support email or phone before publishing')
        if (/yourdomain|example\.(?:com|org)|\bTODO\b|\bTBD\b|XXXX|\[CONFIRM/i.test(JSON.stringify(result))) throw new Error('Replace all placeholders before publishing')
    }
    return result
}

// Defaults remain drafts until explicitly published by an owner.
export const websiteDrafts: Record<WebsitePageSlug, WebsiteContent> = websiteDefaults

export const websitePhoneHref = (phone: string) =>
    'tel:' + phone.replace(/^(\+\d+)\s*\(0\)/, '$1').replace(/[^+\d]/g, '')

export const cloneWebsiteDefault = (slug: WebsitePageSlug): WebsiteContent =>
    JSON.parse(JSON.stringify(websiteDrafts[slug]))
