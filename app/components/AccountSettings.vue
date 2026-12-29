<script setup>
import { message } from 'ant-design-vue'
import { describeProtectedApiError } from '#shared/protectedApiError'
import { normalizeAccountEmail, validateAccountPassword } from '#shared/accountPolicy'
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: `Bearer ${auth.token}` }))
const { data: account, error, pending, refresh } = await useFetch('/api/account', { headers, $fetch: sessionFetch })
const email = ref('')
const emailPassword = ref('')
const currentPassword = ref('')
const newPassword = ref('')
const confirmation = ref('')
const busy = ref(false)
const failure = error => message.error(describeProtectedApiError(error, error.data?.message || 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่'))
const changeEmail = async () => {
    let normalized
    try { normalized = normalizeAccountEmail(email.value) } catch (error) { return message.warning(error.message) }
    if (!emailPassword.value) return message.warning('กรุณาระบุรหัสผ่านปัจจุบัน')
    busy.value = true
    try {
        await sessionFetch('/api/account/email', { method: 'POST', headers: headers.value, body: { email: normalized, currentPassword: emailPassword.value } })
        emailPassword.value = ''
        message.success('ส่งลิงก์ยืนยันไปอีเมลใหม่แล้ว อีเมลเดิมยังใช้ได้จนกว่าจะยืนยัน')
    } catch (error) { failure(error) } finally { busy.value = false }
}
const changePassword = async () => {
    try { validateAccountPassword(newPassword.value) } catch (error) { return message.warning(error.message) }
    if (!currentPassword.value || confirmation.value !== newPassword.value) return message.warning('กรุณาระบุรหัสผ่านเดิมและยืนยันรหัสผ่านใหม่ให้ตรงกัน')
    busy.value = true
    try {
        await sessionFetch('/api/account/password', { method: 'PUT', headers: headers.value, body: { currentPassword: currentPassword.value, newPassword: newPassword.value } })
        currentPassword.value = ''; newPassword.value = ''; confirmation.value = ''
        auth.clearAuth()
        message.success('เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบใหม่')
        await navigateTo('/login')
    } catch (error) { failure(error) } finally { busy.value = false }
}
</script>
<template>
    <div class="account-settings">
        <a-typography-title :level="2">ข้อมูลส่วนตัว</a-typography-title>
        <a-alert v-if="error" type="error" show-icon :message="describeProtectedApiError(error, 'โหลดบัญชีไม่สำเร็จ กรุณาลองใหม่')"><template #action><a-button @click="refresh()">ลองใหม่</a-button></template></a-alert>
        <a-spin :spinning="pending">
            <template v-if="account && !error">
                <a-card title="บัญชีของคุณ">
                    <p class="account-email">{{ account.email }}</p>
                    <a-tag>{{ account.role }}</a-tag>
                    <p>บทบาทเปลี่ยนได้เฉพาะหน้าจัดการผู้ใช้ในหลังบ้านตามสิทธิ์</p>
                </a-card>
                <a-card title="เปลี่ยนอีเมล">
                    <a-alert type="info" show-icon message="ต้องยืนยันอีเมลใหม่ก่อนเปลี่ยน คำสั่งซื้อที่ผูกบัญชีจะยังอยู่กับคุณ" />
                    <a-form layout="vertical" :disabled="busy" @finish="changeEmail">
                        <a-form-item label="อีเมลใหม่" required><a-input v-model:value="email" type="email" placeholder="กรอกอีเมลใหม่" autocomplete="email" :maxlength="255" /></a-form-item>
                        <a-form-item label="รหัสผ่านปัจจุบัน" required><a-input-password v-model:value="emailPassword" placeholder="กรอกรหัสผ่านปัจจุบัน" autocomplete="current-password" /></a-form-item>
                        <a-button type="primary" html-type="submit" :loading="busy">ส่งลิงก์ยืนยันอีเมลใหม่</a-button>
                    </a-form>
                </a-card>
                <a-card title="เปลี่ยนรหัสผ่าน">
                    <a-form layout="vertical" :disabled="busy" @finish="changePassword">
                        <a-form-item label="รหัสผ่านปัจจุบัน" required><a-input-password v-model:value="currentPassword" placeholder="กรอกรหัสผ่านปัจจุบัน" autocomplete="current-password" /></a-form-item>
                        <a-form-item label="รหัสผ่านใหม่" required extra="อย่างน้อย 12 ตัวอักษร ไม่เกิน 72 ไบต์"><a-input-password v-model:value="newPassword" placeholder="กรอกรหัสผ่านใหม่" autocomplete="new-password" /></a-form-item>
                        <a-form-item label="ยืนยันรหัสผ่านใหม่" required><a-input-password v-model:value="confirmation" placeholder="กรอกรหัสผ่านใหม่อีกครั้ง" autocomplete="new-password" /></a-form-item>
                        <p>เมื่อเปลี่ยนสำเร็จ ทุก session เดิมจะใช้งานไม่ได้ ต้องเข้าสู่ระบบใหม่</p>
                        <a-button type="primary" html-type="submit" :loading="busy">เปลี่ยนรหัสผ่าน</a-button>
                    </a-form>
                </a-card>
            </template>
        </a-spin>
    </div>
</template>
<style scoped>
.account-settings { max-width: 800px; margin: auto; padding: 24px; }
.account-settings :deep(.ant-card) { margin-bottom: 24px; }
.account-settings :deep(.ant-alert) { margin-bottom: 20px; }
/* The shared input height must not add another 40px inside the password wrapper. */
.account-settings :deep(.ant-input-affix-wrapper),
.account-settings :deep(input.ant-input) { height: 40px; box-sizing: border-box; }
.account-settings :deep(.ant-input-affix-wrapper > input.ant-input) {
    height: auto;
    min-height: 0;
    padding: 0;
}
.account-email { overflow-wrap: anywhere; }
@media (max-width: 640px) { .account-settings { padding: 16px; } }
</style>