import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { ResultSetHeader } from 'mysql2/promise'
import { withAdminAuditTransaction, writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    // 1. อ่านข้อมูลที่ส่งมาจากฟอร์ม
    const formData = await readMultipartFormData(event)
    if (!formData) {
        throw createError({ statusCode: 400, message: 'No file uploaded' })
    }

    const files = formData.filter(file => file.name === 'images' && file.filename)
    if (files.length === 0) throw createError({ statusCode: 400, message: 'No images uploaded' })
    if (files.length > 100) throw createError({ statusCode: 400, message: 'Upload at most 100 images per request' })
    for (const file of files) validateUploadedImage(file.filename!, file.data)
    const year = validateGalleryUploadYear(formData.find(item => item.name === 'event_year')?.data.toString())
    if (year !== null) await requireGalleryYear(year)
    let rawCaptions: unknown
    try {
        rawCaptions = JSON.parse(formData.find(item => item.name === 'captions')?.data.toString() || '[]')
    } catch {
        throw createError({ statusCode: 400, message: 'Invalid captions' })
    }
    if (!Array.isArray(rawCaptions) || (rawCaptions.length !== 0 && rawCaptions.length !== files.length)) {
        throw createError({ statusCode: 400, message: 'Provide one optional caption per image' })
    }
    const captions = files.map((_, index) => validateGalleryCaption((rawCaptions as unknown[])[index]))
    const uploadDir = getUploadPath(event, 'gallery')

    // สร้าง Folder ถ้ายังไม่มี
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true })
    }

    const uploadedFiles = []

    // 3. วนลูปจัดการไฟล์ (ใช้ for...of ปกติเพื่อความเรียบง่ายและเสถียร)
    for (const [index, file] of files.entries()) {
        // ตรวจสอบว่าเป็นฟิลด์ที่ชื่อ 'images' และมีข้อมูลไฟล์จริง
        if (file.name === 'images' && file.filename && file.data) {

            // สุ่มชื่อไฟล์ใหม่ (hex 16 bytes + นามสกุลเดิม)
            const ext = validateUploadedImage(file.filename, file.data)
            const newFileName = `${crypto.randomBytes(16).toString('hex')}${ext}`
            const filePath = path.join(uploadDir, newFileName)

            let committing = false
            try {
                // Write into the configured persistent upload directory.
                fs.writeFileSync(filePath, file.data)

                // บันทึกข้อมูลลงฐานข้อมูล
                await withAdminAuditTransaction(db, async connection => {
                const [result] = await connection.query<ResultSetHeader>(
                    'INSERT INTO gallery (image_name, original_name, event_year, caption) VALUES (?, ?, ?, ?)',
                    [newFileName, file.filename, year, captions[index]]
                )
                await writeAdminAudit(connection, actor, { action: 'gallery_uploaded', targetId: result.insertId, details: { changes: [{ label: 'ปีแกลอรี่', after: year }] } })
                committing = true
                })

                uploadedFiles.push({
                    originalName: file.filename,
                    newName: newFileName
                })
            } catch (err: any) {
                console.error(`Failed to upload ${file.filename}:`, err)
                if (!committing && fs.existsSync(filePath)) fs.unlinkSync(filePath)
            }
        }
    }

    if (uploadedFiles.length === 0) {
        throw createError({ statusCode: 500, message: 'Failed to upload images' })
    }
    if (uploadedFiles.length !== files.length) {
        throw createError({ statusCode: 500, message: `${uploadedFiles.length} of ${files.length} images uploaded; please refresh before retrying` })
    }

    // 4. ส่งผลลัพธ์กลับ
    return {
        success: true,
        message: `${uploadedFiles.length} images uploaded successfully`,
        data: uploadedFiles
    }
})