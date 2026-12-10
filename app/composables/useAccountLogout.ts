import { message } from 'ant-design-vue'

export const useAccountLogout = () => {
    const auth = useAuthStore()
    let pending = false
    return async () => {
        if (pending) return
        pending = true
        try {
            if (auth.token && (auth.user?.role === 'owner' || auth.user?.role === 'staff')) {
                await $fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${auth.token}` }, retry: 0, timeout: 5000 })
            }
        } catch {
            message.warning('ออกจากระบบบนเครื่องนี้แล้ว แต่บันทึกประวัติการออกจากระบบไม่สำเร็จ')
        } finally {
            auth.clearAuth()
            await navigateTo('/login')
            pending = false
        }
    }
}