import nodemailer from 'nodemailer'
import { escapeTicketHtml } from './ticketMetadata'
import { formatEventDates } from '../../shared/eventEdition'
import { formatEmailEventName, getEmailLogoAttachment, renderBrandedEmail } from './emailTemplate'

export const sendConfirmationEmail = async (data: {
    email: string
    orderId: number
    customerName: string
    items: any[]
    ticketAccessUrl?: string
    setupPasswordUrl?: string
}) => {
    const years = [...new Set(data.items.map(item => item.event_year).filter(Boolean))].join(', ')
    const eventTitle = `YI PENG FESTIVAL${years ? ` ${years}` : ''}`
    const eventDetails = [...new Set(data.items.map(item => {
        const displayName = formatEmailEventName(item.event_name_snapshot, item.event_year)
        return `${displayName} · ${formatEventDates(item.event_starts_on, item.event_ends_on)}`
    }))]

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
    const primaryTicketUrl = data.ticketAccessUrl || myTicketsUrl
    const primaryButtonLabel = data.ticketAccessUrl ? 'VIEW MY TICKET' : 'VIEW MY TICKETS'
    const attachments = getEmailLogoAttachment()

    const accountSection = data.setupPasswordUrl
        ? `<div style="height:1px;background:rgba(212,175,55,0.22);margin:26px auto;width:85%;"></div>
           <p style="color:rgba(226,232,240,0.8);font-size:14px;line-height:1.6;margin:0 0 16px;">
               Want to manage all your tickets in one place? You can optionally set a password for your account (this link expires in 24 hours):
           </p>
           <a href="${escapeTicketHtml(data.setupPasswordUrl)}" class="email-btn"
              style="display:inline-block;border:1px solid #d4af37;color:#f4d478;padding:12px 26px;text-decoration:none;border-radius:999px;font-weight:700;font-size:13px;letter-spacing:0.6px;">
               SET UP ACCOUNT PASSWORD
           </a>`
        : (data.ticketAccessUrl
            ? `<p style="color:rgba(226,232,240,0.68);font-size:13px;line-height:1.6;margin:18px 0 0;">
                   Already have an account? Sign in anytime at
                   <a href="${escapeTicketHtml(myTicketsUrl)}" style="color:#d4af37;text-decoration:underline;">My Tickets</a>.
               </p>`
            : '')

    const bodyHtml = `
        <p style="color:#ffffff;font-size:16px;line-height:1.6;margin:0 0 8px;">
            Dear <strong>${escapeTicketHtml(data.customerName)}</strong>,
        </p>
        <p style="color:rgba(226,232,240,0.86);font-size:15px;line-height:1.65;margin:0 0 20px;">
            Your reservation is confirmed! We look forward to welcoming you.
        </p>
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:rgba(255,255,255,0.04);border:1px solid rgba(212,175,55,0.22);border-radius:14px;margin:0 0 24px;text-align:left;">
            <tr>
                <td style="padding:16px 20px;">
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Attendee</div>
                    <div style="color:#ffffff;font-size:15px;font-weight:600;margin:4px 0 12px;">${escapeTicketHtml(data.customerName)}</div>
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Event</div>
                    ${eventDetails.map(detail => `<div style="color:#ffffff;font-size:14px;line-height:1.5;margin-top:4px;">${escapeTicketHtml(detail)}</div>`).join('')}
                </td>
            </tr>
        </table>
        <a href="${escapeTicketHtml(primaryTicketUrl)}" class="email-btn"
           style="display:inline-block;background-color:#d4af37;color:#020617;padding:15px 34px;text-decoration:none;border-radius:999px;font-weight:800;font-size:14px;letter-spacing:0.8px;">
            ${primaryButtonLabel}
        </a>
        <p style="color:rgba(226,232,240,0.72);font-size:13px;line-height:1.6;margin:20px 0 0;">
            Please present your QR Code at the festival entrance.<br />
            Keep this email private as anyone with the ticket link can view your pass.
        </p>
        ${accountSection}
    `

    const htmlContent = renderBrandedEmail({
        eyebrow: 'TICKET CONFIRMATION',
        title: escapeTicketHtml(eventTitle),
        bodyHtml,
        hasLogo: attachments.length > 0,
    })

    return await transporter.sendMail({
        from: `"Yi Peng Festival" <${process.env.SMTP_USER}>`,
        to: data.email,
        subject: `Your ${eventTitle} Confirmation`,
        html: htmlContent,
        attachments,
    })
}

export const sendTicketScannedEmail = async (data: {
    email: string
    customerName: string
    ticketName: string
    eventName?: string | null
    eventYear?: number | string | null
    eventStartsOn?: string | null
    eventEndsOn?: string | null
    scannedAt?: Date | string | null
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

    const eventTitle = formatEmailEventName(data.eventName, data.eventYear)
    const eventDates = formatEventDates(data.eventStartsOn, data.eventEndsOn)
    const checkInTime = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Bangkok',
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(data.scannedAt ? new Date(data.scannedAt) : new Date())
    const attachments = getEmailLogoAttachment()

    const bodyHtml = `
        <p style="color:#ffffff;font-size:16px;line-height:1.6;margin:0 0 8px;">
            Dear <strong>${escapeTicketHtml(data.customerName)}</strong>,
        </p>
        <p style="color:rgba(226,232,240,0.88);font-size:15px;line-height:1.65;margin:0 0 20px;">
            Your E-Ticket has been successfully scanned and checked in at the entrance.
            <strong>Thank you for joining ${escapeTicketHtml(eventTitle)}!</strong>
        </p>
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:rgba(255,255,255,0.04);border:1px solid rgba(212,175,55,0.22);border-radius:14px;margin:0 0 22px;text-align:left;">
            <tr>
                <td style="padding:16px 20px;">
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Attendee</div>
                    <div style="color:#ffffff;font-size:15px;font-weight:600;margin:4px 0 12px;">${escapeTicketHtml(data.customerName)}</div>
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Ticket</div>
                    <div style="color:#ffffff;font-size:14px;margin:4px 0 12px;">${escapeTicketHtml(data.ticketName)}</div>
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Event</div>
                    <div style="color:#ffffff;font-size:14px;margin:4px 0 12px;">${escapeTicketHtml(eventTitle)}${eventDates ? ` · ${escapeTicketHtml(eventDates)}` : ''}</div>
                    <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Checked In At</div>
                    <div style="color:#86efac;font-size:14px;font-weight:600;margin-top:4px;">${escapeTicketHtml(checkInTime)} (Thailand Time)</div>
                </td>
            </tr>
        </table>
        <p style="color:rgba(226,232,240,0.82);font-size:14px;line-height:1.65;margin:0;">
            We hope you have a magical and unforgettable evening under the lantern sky in Chiang Mai.
            If you did not authorize this check-in, please contact our staff immediately.
        </p>
    `

    const htmlContent = renderBrandedEmail({
        eyebrow: 'CHECK-IN CONFIRMED',
        title: `Welcome to ${escapeTicketHtml(eventTitle)}`,
        bodyHtml,
        hasLogo: attachments.length > 0,
    })

    return await transporter.sendMail({
        from: `"Yi Peng Festival" <${process.env.SMTP_USER}>`,
        to: data.email,
        subject: `Welcome & Thank You — ${eventTitle} Check-In Confirmed`,
        html: htmlContent,
        attachments,
    })
}
