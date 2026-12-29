import { createSessionFetch } from '../utils/sessionFetch'

export default defineNuxtPlugin({
    name: 'session-fetch',
    dependsOn: ['pinia', 'pinia-plugin-persistedstate'],
    setup(nuxtApp) {
        const getAuth = () => useAuthStore(nuxtApp.$pinia)
        const invalidOnServer = useState('invalid-session-on-server', () => false)
        const endSession = () => {
            if (import.meta.server) {
                invalidOnServer.value = true
                return
            }
            nuxtApp.runWithContext(() => getAuth().clearAuth())
            void nuxtApp.$router.replace({ path: '/login', query: { reason: 'session-expired' } })
        }
        if (import.meta.client && invalidOnServer.value) {
            const initialToken = getAuth().token
            nuxtApp.hook('app:mounted', () => {
                invalidOnServer.value = false
                if (initialToken && getAuth().token === initialToken) endSession()
            })
        }
        return { provide: { sessionFetch: createSessionFetch(useRequestFetch() as typeof $fetch, () => getAuth().token, endSession) } }
    },
})