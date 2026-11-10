import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

export default defineEventHandler(async (event) => {
    // 1. อ่านข้อมูลที่ส่งมาจากฟอร์ม
    const formData = await readMultipartFormData(event)
    if (!formData) {
        throw createError({ statusCode: 400, message: 'No file uploaded' })
    }

    const files = formData.filter(file => file.name === 'images' && file.filename)
    if (files.length === 0) throw createError({ statusCode: 400, message: 'No images uploaded' })
    for (const file of files) validateUploadedImage(file.filename!, file.data)
    const uploadDir = getUploadPath(event, 'gallery')

    // สร้าง Folder ถ้ายังไม่มี
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true })
    }

    const uploadedFiles = []

    // 3. วนลูปจัดการไฟล์ (ใช้ for...of ปกติเพื่อความเรียบง่ายและเสถียร)
    for (const file of files) {
        // ตรวจสอบว่าเป็นฟิลด์ที่ชื่อ 'images' และมีข้อมูลไฟล์จริง
        if (file.name === 'images' && file.filename && file.data) {

            // สุ่มชื่อไฟล์ใหม่ (hex 16 bytes + นามสกุลเดิม)
            const ext = validateUploadedImage(file.filename, file.data)
            const newFileName = `${crypto.randomBytes(16).toString('hex')}${ext}`
            const filePath = path.join(uploadDir, newFileName)

            try {
                // Write into the configured persistent upload directory.
                fs.writeFileSync(filePath, file.data)

                // บันทึกข้อมูลลงฐานข้อมูล
                await db.query(
                    'INSERT INTO gallery (image_name, original_name) VALUES (?, ?)',
                    [newFileName, file.filename]
                )

                uploadedFiles.push({
                    originalName: file.filename,
                    newName: newFileName
                })
            } catch (err: any) {
                console.error(`Failed to upload ${file.filename}:`, err)
                if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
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