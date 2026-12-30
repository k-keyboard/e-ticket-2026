import nodemailer from 'nodemailer'
import { escapeTicketHtml } from './ticketMetadata'
import { formatEventDates } from '../../shared/eventEdition'

export const sendConfirmationEmail = async (data: {
  email: string,
  orderId: number,
  customerName: string,
  items: any[],
  ticketAccessUrl?: string,
  setupPasswordUrl?: string,
}) => {
  const years = [...new Set(data.items.map(item => item.event_year).filter(Boolean))].join(', ')
  const eventTitle = `YI PENG FESTIVAL${years ? ` ${years}` : ''}`
  const eventDetails = [...new Set(data.items.map(item => {
    const rawName = item.event_name_snapshot || 'Yi Peng Festival'
    const year = item.event_year ? String(item.event_year) : ''
    const displayName = year && !rawName.includes(year) ? `${rawName} ${year}` : rawName
    return `${displayName} · ${formatEventDates(item.event_starts_on, item.event_ends_on)}`
  }))]
  // 1. สร้าง Transporter โดยดึงค่าจาก .env ตามชื่อที่คุณตั้งไว้ในรูปภาพ
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST, 
    port: Number(process.env.SMTP_PORT), 
    secure: Number(process.env.SMTP_PORT) === 465, 
    auth: {
      user: process.env.SMTP_USER, 
      pass: process.env.SMTP_PASS, 
    },
    tls: {
      // สำคัญ: ป้องกันปัญหาการปฏิเสธการเชื่อมต่อจาก Mail Server บางแห่ง
      rejectUnauthorized: false
    }
  })

  // ดึง URL ของหน้า My Tickets จาก .env (PUBLIC_SITE_URL ตามในรูป)
  const siteUrl = process.env.PUBLIC_SITE_URL
  const myTicketsUrl = `${siteUrl}/my-tickets`
  const primaryTicketUrl = data.ticketAccessUrl || myTicketsUrl
  const primaryButtonLabel = data.ticketAccessUrl ? 'VIEW MY TICKET' : 'VIEW MY TICKETS'
  const accountSection = data.setupPasswordUrl
    ? `<div class="divider"></div>
       <p class="content">Want to manage all your tickets in one place? You can optionally set a password for your account (this link expires in 24 hours):</p>
       <a href="${escapeTicketHtml(data.setupPasswordUrl)}" class="btn-secondary">SET UP ACCOUNT PASSWORD</a>`
    : (data.ticketAccessUrl
      ? `<p class="content" style="font-size: 14px; color: rgba(255, 255, 255, 0.65);">Already have an account? You can also sign in anytime at <a href="${escapeTicketHtml(myTicketsUrl)}" style="color: #d4af37;">My Tickets</a>.</p>`
      : '')

  // 2. ออกแบบ HTML Email (Theme: Yi Peng Festival - Gold & Night)
  const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                .email-wrapper { background-color: #020617; padding: 40px; font-family: 'Helvetica', Arial, sans-serif; }
                .container { max-width: 600px; margin: 0 auto; border: 1px solid #d4af37; border-radius: 24px; background-color: #0f172a; padding: 40px; text-align: center; }
                .gold-text { color: #d4af37; letter-spacing: 2px; }
                .title { color: #ffffff; font-size: 28px; font-weight: 800; margin: 20px 0; }
                .divider { height: 1px; background: linear-gradient(90deg, transparent, #d4af37, transparent); margin: 30px 0; }
                .content { color: rgba(255, 255, 255, 0.8); line-height: 1.6; font-size: 16px; }
                .btn { display: inline-block; background-color: #d4af37; color: #020617 !important; padding: 18px 35px; text-decoration: none; border-radius: 12px; font-weight: 800; margin: 30px 0; }
                .btn-secondary { display: inline-block; border: 1px solid #d4af37; color: #d4af37 !important; padding: 12px 26px; text-decoration: none; border-radius: 10px; font-weight: 700; margin: 16px 0 8px; font-size: 14px; }
                .footer { color: rgba(255, 255, 255, 0.4); font-size: 12px; font-style: italic; margin-top: 30px; }
            </style>
        </head>
        <body>
            <div class="email-wrapper">
                <div class="container">
                    <div class="gold-text">THE GOLDEN PASSAGE</div>
                    <h1 class="title">${escapeTicketHtml(eventTitle)}</h1>
                    
                    <div class="divider"></div>
                    
                    <div class="content">
                        <p>Dear ${escapeTicketHtml(data.customerName)},</p>
                        <p><strong>Attendee:</strong> ${escapeTicketHtml(data.customerName)}</p>
                        ${eventDetails.map(detail => `<p>${escapeTicketHtml(detail)}</p>`).join('')}
                        <p>Your celestial journey is confirmed. Your order <strong>#${data.orderId}</strong> has been processed successfully.</p>
                    </div>

                    <a href="${escapeTicketHtml(primaryTicketUrl)}" class="btn">${primaryButtonLabel}</a>

                    <p class="content">Please present the QR Code at the festival entrance. Keep this email safe as anyone with the ticket link can view your pass.</p>

                    ${accountSection}
                    
                    <div class="footer">
                        This is an automated message, please do not reply directly to this email.
                    </div>
                </div>
            </div>
        </body>
        </html>
    `

  // 3. ส่งอีเมล
  return await transporter.sendMail({
    from: `"Yi Peng Festival" <${process.env.SMTP_USER}>`,
    to: data.email,
    subject: `Your ${eventTitle} Confirmation - Order #${data.orderId}`,
    html: htmlContent,
  })
}