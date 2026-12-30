import fs from 'node:fs'
import path from 'node:path'

export const COMPANY_EMAIL_INFO = {
    name: 'TAKRA CO., LTD.',
    taxId: '0505568013719',
    address: '90/1 Moo 3, Sob Lerm, Ban Pao, Mae Taeng, Chiang Mai 50150, Thailand',
    email: 'contact@yipengchiangmaifest.com',
    phone: '080-394-0408',
    phoneHref: 'tel:+66803940408',
    lineOfficial: '@355cdwkj',
    hours: 'Daily, 09:00 AM – 06:00 PM (GMT+7)',
    websiteUrl: 'https://yipengchiangmaifest.com',
    websiteLabel: 'yipengchiangmaifest.com',
} as const

export const getEmailLogoAttachment = () => {
    const findPublicFile = (filename: string) => [
        path.resolve(process.cwd(), `public/${filename}`),
        path.resolve(process.cwd(), `.output/public/${filename}`),
    ].find(candidate => fs.existsSync(candidate))

    const attachments: { filename: string, path: string, cid: string }[] = []
    const eventLogoPath = findPublicFile('pwa-192x192.png')
    if (eventLogoPath) {
        attachments.push({ filename: 'yipeng-logo.png', path: eventLogoPath, cid: 'yipeng-logo' })
    }
    const companyLogoPath = findPublicFile('takra-logo-white.png')
    if (companyLogoPath) {
        attachments.push({ filename: 'takra-logo.png', path: companyLogoPath, cid: 'takra-logo' })
    }
    return attachments
}

export const formatEmailEventName = (rawName?: string | null, year?: number | string | null) => {
    const name = (rawName || 'Yi Peng Festival').trim()
    const yearStr = year ? String(year) : ''
    return yearStr && !name.includes(yearStr) ? `${name} ${yearStr}` : name
}

export const renderBrandedEmail = (options: {
    eyebrow?: string
    title: string
    bodyHtml: string
    footerNote?: string
    hasLogo?: boolean
}) => {
    const eyebrow = options.eyebrow || 'THE GOLDEN PASSAGE'
    const showLogo = options.hasLogo !== false
    const logoBlock = showLogo
        ? `<img src="cid:yipeng-logo" width="84" height="84" alt="Yi Peng Festival" style="display:block;margin:0 auto 16px;border:0;outline:none;text-decoration:none;" />`
        : ''
    const footerNote = options.footerNote || 'This is an automated message, please do not reply directly to this email.'

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
        body { margin: 0; padding: 0; width: 100% !important; background-color: #020617; }
        img { border: 0; outline: none; text-decoration: none; }
        @media screen and (max-width: 600px) {
            .email-outer { padding: 20px 12px !important; }
            .email-card-body { padding: 28px 20px !important; }
            .email-footer { padding: 22px 20px !important; }
            .email-title { font-size: 24px !important; }
            .email-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; }
        }
    </style>
</head>
<body style="margin:0;padding:0;background-color:#020617;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#e2e8f0;">
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#020617;">
        <tr>
            <td align="center" class="email-outer" style="padding:36px 16px;">
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#0f172a;border:1px solid rgba(212,175,55,0.45);border-radius:22px;overflow:hidden;">
                    <tr>
                        <td class="email-card-body" align="center" style="padding:38px 36px 32px;text-align:center;">
                            ${logoBlock}
                            <div style="color:#d4af37;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;">${eyebrow}</div>
                            <h1 class="email-title" style="color:#ffffff;font-size:27px;font-weight:800;line-height:1.25;margin:10px 0 0;letter-spacing:0.5px;">${options.title}</h1>
                            <div style="height:1px;background:linear-gradient(90deg,transparent,#d4af37,transparent);margin:24px auto;width:85%;"></div>
                            ${options.bodyHtml}
                        </td>
                    </tr>
                    <tr>
                        <td class="email-footer" align="center" style="background-color:#090f1f;border-top:1px solid rgba(212,175,55,0.2);padding:24px 32px;text-align:center;">
                            ${showLogo ? `<img src="cid:takra-logo" width="44" height="45" alt="TAKRA CO., LTD." style="display:block;margin:0 auto 10px;border:0;outline:none;text-decoration:none;opacity:0.9;" />` : ''}
                            <div style="color:#f4d478;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;margin-bottom:6px;">
                                ${COMPANY_EMAIL_INFO.name}
                            </div>
                            <div style="color:rgba(226,232,240,0.68);font-size:12px;line-height:1.6;">
                                Company Registration No. ${COMPANY_EMAIL_INFO.taxId}<br />
                                ${COMPANY_EMAIL_INFO.address}
                            </div>
                            <div style="color:rgba(226,232,240,0.8);font-size:12px;line-height:1.8;margin-top:12px;">
                                Email: <a href="mailto:${COMPANY_EMAIL_INFO.email}" style="color:#d4af37;text-decoration:none;">${COMPANY_EMAIL_INFO.email}</a><br />
                                Phone: <a href="${COMPANY_EMAIL_INFO.phoneHref}" style="color:#d4af37;text-decoration:none;">${COMPANY_EMAIL_INFO.phone}</a>
                                &nbsp;&bull;&nbsp;
                                LINE Official: <span style="color:#d4af37;font-weight:600;">${COMPANY_EMAIL_INFO.lineOfficial}</span><br />
                                Website: <a href="${COMPANY_EMAIL_INFO.websiteUrl}" style="color:#d4af37;text-decoration:none;">${COMPANY_EMAIL_INFO.websiteLabel}</a>
                                &nbsp;&bull;&nbsp;
                                ${COMPANY_EMAIL_INFO.hours}
                            </div>
                            <div style="color:rgba(226,232,240,0.42);font-size:11px;font-style:italic;margin-top:16px;line-height:1.5;">
                                ${footerNote}
                            </div>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`
}
