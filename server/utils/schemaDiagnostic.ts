import { createError } from 'h3'

type SchemaReason = 'GALLERY_SCHEMA_MISSING' | 'WEBSITE_SCHEMA_MISSING' | 'VENUE_SCHEMA_MISSING'

export const isMissingSchema = (error: unknown) => {
    const code = (error as { code?: string } | null)?.code
    return code === 'ER_NO_SUCH_TABLE' || code === 'ER_BAD_FIELD_ERROR'
}

export const missingSchemaError = (reason: SchemaReason) => createError({
    statusCode: 503,
    message: 'Required database schema or seed data is missing',
    data: { reason },
})