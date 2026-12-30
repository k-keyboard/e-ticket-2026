import nodemailer from 'nodemailer'
import { createError } from 'h3'
import { escapeTicketHtml } from './ticketMetadata'
import { getEmailLogoAttachment, renderBrandedEmail } from './emailTemplate'

export const accountSiteUrl = () => {
    try {
        const url = new URL(process.env.PUBLIC_SITE_URL || '')
        if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) throw new Error()
        return url.origin
    } catch { throw createError({ statusCode: 503, message: 'PUBLIC_SITE_URL is not configured' }) }
}

export const sendAccountMail = async (to: string, subject: string, text: string) => {
    const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
    const attachments = getEmailLogoAttachment()
    const bodyHtml = text
        .split('\n')
        .filter(Boolean)
        .map(line => {
            const urlMatch = line.match(/^(https?:\/\/\S+)$/)
            if (urlMatch) {
                const url = escapeTicketHtml(urlMatch[1]!)
                return `<div style="margin:18px 0;"><a href="${url}" class="email-btn" style="display:inline-block;background-color:#d4af37;color:#020617;padding:13px 28px;text-decoration:none;border-radius:999px;font-weight:800;font-size:14px;">OPEN LINK</a></div>`
            }
            return `<p style="color:rgba(226,232,240,0.88);font-size:15px;line-height:1.65;margin:0 0 12px;">${escapeTicketHtml(line)}</p>`
        })
        .join('')

    const html = renderBrandedEmail({
        eyebrow: 'ACCOUNT SECURITY',
        title: escapeTicketHtml(subject),
        bodyHtml,
        hasLogo: attachments.length > 0,
    })

    await transport.sendMail({
        from: `"Yi Peng Festival" <${process.env.SMTP_USER}>`,
        to,
        subject,
        text,
        html,
        attachments,
    })
}
