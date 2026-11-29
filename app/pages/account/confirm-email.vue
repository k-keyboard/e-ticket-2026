<script setup>
import { message } from 'ant-design-vue'
useHead({ title: 'ยืนยันอีเมลใหม่ | Lanna', meta: [{ name: 'referrer', content: 'no-referrer' }] })
const auth = useAuthStore()
const token = ref('')
const busy = ref(false)
const failure = ref('')
onMounted(() => {
    token.value = new URLSearchParams(window.location.hash.slice(1)).get('token') || ''
    window.history.replaceState(null, '', window.location.pathname)
})
const confirm = async () => {
    busy.value = true; failure.value = ''
    try {
        await $fetch('/api/account/email/confirm', { method: 'POST', headers: { Authorization: `Bearer ${auth.token}` }, body: { token: token.value } })
        auth.clearAuth(); token.value = ''
        message.success('เปลี่ยนอีเมลแล้ว กรุณาเข้าสู่ระบบด้วยอีเมลใหม่')
        await navigateTo('/login')
    } catch (error) { failure.value = error.data?.message || 'ยืนยันไม่สำเร็จ กรุณาลองใหม่' } finally { busy.value = false }
}
</script>
<template>
    <main class="confirm-email">
        <a-card title="ยืนยันอีเมลใหม่">
            <a-alert v-if="failure" type="error" show-icon :message="failure" />
            <p>เข้าสู่ระบบด้วยบัญชีเดิม แล้วกดยืนยันเพื่อเปลี่ยนอีเมล ทุก session เดิมจะถูกยกเลิก</p>
            <p v-if="!token">ไม่พบ token กรุณาเปิดลิงก์จากอีเมลอีกครั้ง</p>
            <template v-if="!auth.isLoggedIn"><NuxtLink to="/login">เข้าสู่ระบบบัญชีเดิม</NuxtLink><p>หลังเข้าสู่ระบบ ให้เปิดลิงก์จากอีเมลอีกครั้ง</p></template>
            <a-button v-else type="primary" :disabled="!token" :loading="busy" @click="confirm">ยืนยันเปลี่ยนอีเมล</a-button>
        </a-card>
    </main>
</template>
<style scoped>.confirm-email { min-height: 80vh; background: #f5f7fa; padding: 130px 20px 40px; }.confirm-email :deep(.ant-card) { max-width: 600px; margin: auto; }</style>