import nodemailer from 'nodemailer'
import { createError } from 'h3'

export const accountSiteUrl = () => {
    try {
        const url = new URL(process.env.PUBLIC_SITE_URL || '')
        if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) throw new Error()
        return url.origin
    } catch { throw createError({ statusCode: 503, message: 'PUBLIC_SITE_URL is not configured' }) }
}
export const sendAccountMail = async (to: string, subject: string, text: string) => {
    const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
    await transport.sendMail({ from: `"Yi Peng Festival" <${process.env.SMTP_USER}>`, to, subject, text })
}