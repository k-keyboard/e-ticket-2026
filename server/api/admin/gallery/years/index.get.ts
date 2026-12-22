import { isMissingSchema, missingSchemaError } from '../../../../utils/schemaDiagnostic'

export default defineEventHandler(async (event) => {
    await requireGalleryAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    try { return { items: await listGalleryYears() } } catch (error) {
        if (isMissingSchema(error)) throw missingSchemaError('GALLERY_SCHEMA_MISSING')
        throw error
    }
})