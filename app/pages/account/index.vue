<script setup lang="ts">
import { message } from 'ant-design-vue'
import { LockOutlined, MailOutlined } from '@ant-design/icons-vue'
import { validateAccountPassword } from '#shared/accountPolicy'
import { canShowAdminShortcut } from '~/utils/adminShortcut'

definePageMeta({ middleware: ['auth-user', () => {
    const auth = useAuthStore()
    if (canShowAdminShortcut(auth.isLoggedIn, auth.user?.role)) return navigateTo('/admin/account')
}] })
useHead({ title: 'My Account | Lanna' })

const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: `Bearer ${auth.token}` }))
const { data: account, status, error, refresh } = await useFetch<{ email: string }>('/api/account', {
    headers, $fetch: sessionFetch, server: false, getCachedData: () => undefined,
})
const form = reactive({ currentPassword: '', newPassword: '', confirmation: '' })
const busy = ref(false)
const failure = ref('')

async function changePassword() {
    if (busy.value) return
    failure.value = ''
    if (!form.currentPassword) {
        failure.value = 'Enter your current password.'
        return
    }
    try { validateAccountPassword(form.newPassword) } catch {
        failure.value = 'Your new password must be at least 12 characters and no more than 72 bytes.'
        return
    }
    if (form.confirmation !== form.newPassword) {
        failure.value = 'The new passwords do not match.'
        return
    }
    busy.value = true
    try {
        await sessionFetch('/api/account/password', { method: 'PUT', headers: headers.value,
            body: { currentPassword: form.currentPassword, newPassword: form.newPassword } })
        Object.assign(form, { currentPassword: '', newPassword: '', confirmation: '' })
        auth.clearAuth()
        message.success('Password changed. Please sign in again.')
        await navigateTo('/login', { replace: true })
    } catch (error) {
        const response = error as { statusCode?: number; data?: { data?: { code?: string } } }
        const code = response.data?.data?.code
        if (response.statusCode === 401) failure.value = 'Your session is no longer valid. Please sign in again.'
        else if (response.statusCode === 429) failure.value = 'Too many attempts. Please wait 15 minutes and try again.'
        else if (code === 'INCORRECT_CURRENT_PASSWORD') failure.value = 'Your current password is incorrect.'
        else if (code === 'PASSWORD_UNCHANGED') failure.value = 'Choose a password different from your current password.'
        else failure.value = 'Unable to change your password. Please try again.'
    } finally { busy.value = false }
}
</script>

<template>
    <main class="traveler-account">
        <WebsitePageHero title="My Account" label="ACCOUNT SETTINGS" subtitle="View your account email and change your password." />
        <div class="account-content">
            <div v-if="status === 'idle' || status === 'pending'" class="account-loading" role="status"><a-spin /> Loading your account…</div>
            <a-alert v-else-if="error || !account" type="error" show-icon message="Unable to load your account. Try again or sign in again.">
                <template #action><a-button @click="refresh()">Try again</a-button></template>
            </a-alert>
            <template v-else>
                <section class="account-panel" aria-labelledby="account-email-heading">
                    <h2 id="account-email-heading"><MailOutlined aria-hidden="true" /> Account email</h2>
                    <p class="account-email">{{ account.email }}</p>
                    <p class="account-hint">This email address cannot be changed.</p>
                </section>
                <section class="account-panel" aria-labelledby="account-password-heading">
                    <h2 id="account-password-heading"><LockOutlined aria-hidden="true" /> Change password</h2>
                    <a-form layout="vertical" :model="form" :disabled="busy" @finish="changePassword">
                        <a-form-item label="Current password" name="currentPassword" required>
                            <a-input-password v-model:value="form.currentPassword" placeholder="Enter your current password" autocomplete="current-password" />
                        </a-form-item>
                        <a-form-item label="New password" name="newPassword" required>
                            <a-input-password v-model:value="form.newPassword" placeholder="Enter a new password" autocomplete="new-password" aria-describedby="account-password-rules" />
                            <p id="account-password-rules" class="account-hint">Use at least 12 characters and no more than 72 bytes.</p>
                        </a-form-item>
                        <a-form-item label="Confirm new password" name="confirmation" required>
                            <a-input-password v-model:value="form.confirmation" placeholder="Re-enter your new password" autocomplete="new-password" />
                        </a-form-item>
                        <a-alert v-if="failure" type="error" show-icon :message="failure" />
                        <p class="account-hint">You’ll need to sign in again after changing your password.</p>
                        <a-button class="change-password-button" html-type="submit" :loading="busy">Change password</a-button>
                    </a-form>
                </section>
            </template>
        </div>
    </main>
</template>

<style scoped lang="scss">
.traveler-account { background: $color-night-blue; min-height: 80vh; color: #e2e8f0; }
.account-content { display: grid; gap: 20px; max-width: 680px; margin: auto; padding: 16px 20px 64px; }
.account-loading { text-align: center; padding: 24px; }
.account-panel { min-width: 0; padding: clamp(16px, 4vw, 28px); border: 1px solid rgba($color-gold, .28); border-radius: 18px; background: rgba(#fff, .04); }
.account-panel h2 { display: flex; align-items: center; gap: 10px; color: $color-gold; margin: 0 0 16px; font-size: 1.3rem; }
.account-email { overflow-wrap: anywhere; margin-bottom: 6px; color: #fff; }
.account-hint { color: #cbd5e1; margin: 8px 0; }
.account-panel :deep(.ant-form-item-label > label) { color: #e2e8f0; }
.account-panel :deep(.ant-input-affix-wrapper) { min-height: 44px; border-color: #64748b; background: $color-night; }
.account-panel :deep(.ant-input-affix-wrapper:focus-within) { border-color: $color-gold; }
.account-panel :deep(.ant-input-affix-wrapper > input.ant-input) { height: auto; min-height: 0; padding: 0; color: #fff; background: transparent; }
.account-panel :deep(input.ant-input::placeholder), .account-panel :deep(.ant-input-password-icon) { color: #a8b4c7; }
.change-password-button { min-height: 44px; border-color: $color-gold; background: $color-gold; color: $color-night; font-weight: 700; }
.change-password-button:not(:disabled):is(:hover, :focus-visible) { background: #ffe29a; border-color: #ffe29a; color: $color-night; }
@media (max-width: 575px) { .change-password-button { width: 100%; } }
</style>