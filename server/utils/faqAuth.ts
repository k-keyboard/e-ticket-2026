import type { H3Event } from 'h3'
import { requireAccountAdmin } from './accountAuth'

export const requireFaqAdmin = (event: H3Event) => requireAccountAdmin(event)
