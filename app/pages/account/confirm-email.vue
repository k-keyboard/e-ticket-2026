<script setup>
import { message } from 'ant-design-vue'
import { canShowAdminShortcut } from '~/utils/adminShortcut'
useHead({ title: 'Confirm New Email | Yi Peng Chiang Mai Fest', meta: [{ name: 'referrer', content: 'no-referrer' }] })
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const canConfirm = computed(() => canShowAdminShortcut(auth.isLoggedIn, auth.user?.role))
const token = ref('')
const busy = ref(false)
const failure = ref('')
onMounted(() => {
    token.value = new URLSearchParams(window.location.hash.slice(1)).get('token') || ''
    window.history.replaceState(null, '', window.location.pathname)
})
const confirm = async () => {
    if (!canConfirm.value || !token.value || busy.value) return
    busy.value = true; failure.value = ''
    try {
        await sessionFetch('/api/account/email/confirm', { method: 'POST', headers: { Authorization: `Bearer ${auth.token}` }, body: { token: token.value } })
        auth.clearAuth(); token.value = ''
        message.success('Email changed. Please sign in with your new email address.')
        await navigateTo('/login')
    } catch (error) {
        const messages = {
            400: 'This confirmation link is invalid, has expired, or has already been used.',
            401: 'Please sign in again, then reopen the link in your email.',
            403: 'This account cannot change its email address.',
            409: 'This email address is already in use.',
            429: 'Too many attempts. Please wait 15 minutes and try again.',
        }
        failure.value = messages[error.statusCode] || 'Unable to confirm your new email address. Please try again.'
    } finally { busy.value = false }
}
</script>
<template>
    <main class="confirm-email">
        <a-card title="Confirm your new email address">
            <a-alert v-if="failure" type="error" show-icon :message="failure" />
            <p>Sign in with your current email address to confirm the change. This will sign you out on all devices.</p>
            <p v-if="!token">Confirmation link missing. Please reopen the link in your email.</p>
            <template v-if="!auth.isLoggedIn"><NuxtLink to="/login">Sign in with your current email</NuxtLink><p>After signing in, reopen the link in your email.</p></template>
            <a-button v-else-if="canConfirm" type="primary" :disabled="!token" :loading="busy" @click="confirm">Confirm email change</a-button>
            <template v-else><p>This account cannot change its email address.</p><NuxtLink to="/account">Back to My Account</NuxtLink></template>
        </a-card>
    </main>
</template>
<style scoped>.confirm-email { min-height: 80vh; background: #f5f7fa; padding: 130px 20px 40px; }.confirm-email :deep(.ant-card) { max-width: 600px; margin: auto; }</style>