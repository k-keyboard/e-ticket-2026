import nodemailer from 'nodemailer'
import { escapeTicketHtml } from './ticketMetadata'
import { formatEventDates } from '../../shared/eventEdition'
import { formatEmailEventName, getEmailLogoAttachment, renderBrandedEmail } from './emailTemplate'

export const sendTicketEmail = async (to: string, ticketData: {
    orderId: string | number
    customerName: string
    eventYear?: number | null
    eventName?: string | null
    startsOn?: string | null
    endsOn?: string | null
}) => {
    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
        tls: { rejectUnauthorized: false },
    })

    const siteUrl = process.env.PUBLIC_SITE_URL
    const myTicketsUrl = `${siteUrl}/my-tickets`
    const eventTitle = formatEmailEventName(ticketData.eventName, ticketData.eventYear)
    const attachments = getEmailLogoAttachment()

    const bodyHtml = `
        <p style="color:#ffffff;font-size:16px;line-height:1.6;margin:0 0 18px;">
            Your Golden Passage is confirmed.
        </p>
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:rgba(255,255,255,0.04);border:1px solid rgba(212,175,55,0.22);border-radius:14px;margin:0 0 24px;text-align:left;">
            <tr>
                <td style="padding:16px 20px;">
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Attendee</div>
                    <div style="color:#ffffff;font-size:15px;font-weight:600;margin:4px 0 12px;">${escapeTicketHtml(ticketData.customerName)}</div>
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Event</div>
                    <div style="color:#ffffff;font-size:14px;line-height:1.5;margin-top:4px;">
                        ${escapeTicketHtml(eventTitle)}<br />
                        ${formatEventDates(ticketData.startsOn, ticketData.endsOn)}
                    </div>
                </td>
            </tr>
        </table>
        <a href="${escapeTicketHtml(myTicketsUrl)}" class="email-btn"
           style="display:inline-block;background-color:#d4af37;color:#020617;padding:15px 34px;text-decoration:none;border-radius:999px;font-weight:800;font-size:14px;letter-spacing:0.8px;">
            ACCESS YOUR TICKETS
        </a>
        <p style="color:rgba(226,232,240,0.72);font-size:13px;line-height:1.6;margin:20px 0 0;">
            Please sign in to My Tickets and present your QR Code at the festival entrance.
        </p>
    `

    const htmlContent = renderBrandedEmail({
        eyebrow: 'CELESTIAL ADMISSION',
        title: escapeTicketHtml(eventTitle.toUpperCase()),
        bodyHtml,
        hasLogo: attachments.length > 0,
    })

    return await transporter.sendMail({
        from: `"Yi Peng Festival" <${process.env.SMTP_USER}>`,
        to,
        subject: `Your ${eventTitle} Ticket`,
        html: htmlContent,
        attachments,
    })
}
