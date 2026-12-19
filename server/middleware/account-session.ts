import { requireAccount } from '../utils/accountAuth'

// Enforce revocation for every API receiving a bearer token, including existing
// FAQ/gallery guards. Public endpoints without credentials keep their own policy.
export default defineEventHandler(async (event) => {
    // A stale token must not prevent signing in again or requesting recovery.
    if (event.path.startsWith('/api/') && !event.path.startsWith('/api/auth/') && getHeader(event, 'authorization')) await requireAccount(event)
})