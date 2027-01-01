import type { H3Event } from 'h3'
import { requireAccountAdmin } from './accountAuth'

export const requireGalleryAdmin = (event: H3Event) => requireAccountAdmin(event)
