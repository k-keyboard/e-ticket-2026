import { createError } from 'h3'
import { isMissingSchema, missingSchemaError } from './schemaDiagnostic'

export const venueDatabaseError = (error: unknown) => {
    const code = (error as { code?: string })?.code
    console.error('Venue database operation failed', { code: code || 'UNKNOWN' })
    if (isMissingSchema(error)) return missingSchemaError('VENUE_SCHEMA_MISSING')
    return createError({ statusCode: 503, message: 'อ่านหรือบันทึกสถานที่ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อฐานข้อมูลและ server log' })
}