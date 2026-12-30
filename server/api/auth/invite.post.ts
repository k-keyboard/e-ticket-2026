import nodemailer from 'nodemailer'
import crypto from 'crypto'
import { escapeTicketHtml } from '../../utils/ticketMetadata'
import { getEmailLogoAttachment, renderBrandedEmail } from '../../utils/emailTemplate'

export default defineEventHandler(async (event) => {
    await limitAccountAction(event, 'registration')
    const body = await readBody(event)
    const { email, role } = body

    try {
        // 1. ตรวจสอบ Role (จำกัดเฉพาะ traveler)
        if (role !== 'traveler') {
            throw createError({
                statusCode: 400,
                statusMessage: 'Invalid Role: Only Traveler registration is allowed.'
            })
        }

        const [existing]: any = await db.query('SELECT id, status FROM users WHERE email = ?', [email])

        if (existing.length > 0) {
            if (existing[0].status !== 'pending') {
                throw createError({
                    statusCode: 400,
                    statusMessage: 'This email is already registered and active.'
                })
            }
        } else {
            await db.query('INSERT INTO users (email, role, status) VALUES (?, ?, "pending")', [email, role])
        }

        const token = crypto.randomBytes(32).toString('hex')
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)

        await db.query('DELETE FROM verification_tokens WHERE email = ?', [email])
        await db.query('INSERT INTO verification_tokens (email, token, expires_at) VALUES (?, ?, ?)',
            [email, token, expiresAt])

        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT),
            secure: Number(process.env.SMTP_PORT) === 465, // ใช้ SSL ถ้า port คือ 465
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            }
        })

        const setupLink = `${process.env.PUBLIC_SITE_URL}/setup-password?token=${token}`
        const attachments = getEmailLogoAttachment()
        const htmlContent = renderBrandedEmail({
            eyebrow: 'THE GOLDEN PASSAGE',
            title: 'Welcome to Yi Peng',
            hasLogo: attachments.length > 0,
            bodyHtml: `
                <p style="color:rgba(226,232,240,0.92);font-size:16px;line-height:1.7;margin:0 0 12px;">
                    Your journey to the Festival of Lights begins here. You have been registered to join our celebration in Chiang Mai.
                </p>
                <p style="color:rgba(226,232,240,0.72);font-size:14px;line-height:1.6;margin:0 0 24px;">
                    Please secure your account by setting up your password to access your digital tickets and event details.
                </p>
                <a href="${escapeTicketHtml(setupLink)}" class="email-btn"
                   style="display:inline-block;background-color:#d4af37;color:#020617;padding:15px 34px;text-decoration:none;border-radius:999px;font-weight:800;font-size:14px;letter-spacing:0.8px;">
                    SECURE MY ACCOUNT
                </a>
                <p style="color:rgba(226,232,240,0.52);font-size:12px;line-height:1.5;margin:20px 0 0;">
                    For your security, this invitation will expire in 24 hours. If you did not expect this invitation, please ignore this email.
                </p>
            `,
        })

        await transporter.sendMail({
            from: `"Yi Peng Festival" <${process.env.SMTP_USER}>`,
            to: email,
            subject: 'Begin Your Journey: Set Up Your Account Password',
            html: htmlContent,
            attachments,
        })

        return { success: true, message: 'ส่งอีเมลตั้งค่ารหัสผ่านเรียบร้อยแล้ว' }

    } catch (error: any) {
        console.error('Invite Error:', error)
        throw createError({
            statusCode: error.statusCode || 500,
            statusMessage: error.statusMessage || error.message
        })
    }
})