export const MAX_GALLERY_UPLOAD_FILES = 100
export const MAX_GALLERY_UPLOAD_BYTES = 5 * 1024 * 1024

// Early browser checks only; server signature validation remains authoritative.
export const galleryUploadFileError = (file: { name: string, size: number, type: string }, count: number) => {
    if (count >= MAX_GALLERY_UPLOAD_FILES) return 'เลือกได้สูงสุด 100 รูปต่อครั้ง'
    if (!/\.(jpe?g|png|webp|gif)$/i.test(file.name) || (file.type && !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type))) {
        return 'รองรับเฉพาะ JPEG, PNG, WebP และ GIF'
    }
    if (!file.size) return 'ไฟล์รูปภาพว่างเปล่า'
    if (file.size > MAX_GALLERY_UPLOAD_BYTES) return 'ขนาดรูปต้องไม่เกิน 5MB'
    return null
}

export const releaseGalleryPreviews = (items: { url: string }[], revoke: (url: string) => void) => {
    for (const item of items) revoke(item.url)
}