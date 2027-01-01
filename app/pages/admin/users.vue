<script setup>
import { describeProtectedApiError } from '#shared/protectedApiError'
import { UserPlus, Pencil, Trash2, Mail, RotateCw, Users, MoreVertical, FileSpreadsheet } from 'lucide-vue-next'
import { message, Modal } from 'ant-design-vue'
import { canManageAccount } from '#shared/accountPolicy'

// 1. Setup Layout & Meta
definePageMeta({ layout: 'admin' })
useHead({ title: 'จัดการผู้ใช้งาน | Lanna Admin' })

// 2. Data Fetching
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: `Bearer ${auth.token}` }))
const canManage = record => !!auth.user && canManageAccount(auth.user, record)
const { data, pending, error: usersError, refresh } = await useFetch('/api/users', { headers, $fetch: sessionFetch })
const userList = ref([])

watch(
    data,
    (newData) => {
        if (newData) {
            userList.value = newData.map((user) => ({
                ...user,
            }))
        }
    },
    { immediate: true }
)

// 3. States
const isModalOpen = ref(false)
const isEditing = ref(false)
const submitting = ref(false)
const formRef = ref(null)

const formState = reactive({
    id: null,
    email: '',
    password: '',
    confirmPassword: '',
    role: 'staff',
    status: 'active',
})

// 4. Modal Handlers
const openAddModal = () => {
    isEditing.value = false
    Object.assign(formState, {
        id: null,
        email: '',
        password: '',
        confirmPassword: '',
        role: 'staff',
        status: 'active',
    })
    isModalOpen.value = true
}

const openEditModal = (record) => {
    if (!canManage(record)) return
    isEditing.value = true
    Object.assign(formState, { ...record })
    isModalOpen.value = true
}

// 5. Save Action
const handleSave = async () => {
    try {
        await formRef.value.validate()
        submitting.value = true
        const method = isEditing.value ? 'PUT' : 'POST'
        const url = isEditing.value ? `/api/users/${formState.id}` : '/api/users'
        await sessionFetch(url, { method, headers: headers.value, body: isEditing.value ? { role: formState.role } : formState })
        message.success(`${isEditing.value ? 'แก้ไข' : 'เพิ่ม'}ผู้ใช้งานสำเร็จ`)
        isModalOpen.value = false
        if (isEditing.value && formState.id === auth.user?.id) {
            auth.clearAuth()
            await navigateTo('/login')
            return
        }
        refresh()
    } catch (err) {
        if (err.name !== 'ValidationError') message.error(err.data?.message || 'บันทึกข้อมูลล้มเหลว')
    } finally {
        submitting.value = false
    }
}

// 6. Status Toggle
const handleSwitchStatus = async (record, checked) => {
    if (!canManage(record) || record.id === auth.user?.id) return
    const index = userList.value.findIndex((u) => u.id === record.id)
    if (index === -1) return
    const newStatus = checked ? 'active' : 'suspended'

    await sessionFetch(`/api/users/${record.id}/status`, { method: 'PATCH', headers: headers.value, body: { status: newStatus } })
    const current = userList.value.find(user => user.id === record.id)
    if (current) current.status = newStatus
}

// 7. Actions
const sendResetPassword = (email) => {
    Modal.confirm({
        title: 'ส่งอีเมลรีเซ็ตรหัสผ่าน?',
        content: `ลิงก์ตั้งค่ารหัสผ่านจะถูกส่งไปที่: ${email}`,
        centered: true,
        onOk: async () => {
            try {
                await sessionFetch('/api/users/forgot-password', { method: 'POST', headers: headers.value, body: { email } })
                message.success('ส่งอีเมลเรียบร้อยแล้ว')
            } catch (err) {
                message.error('ส่งอีเมลไม่สำเร็จ')
            }
        },
    })
}

const handleDelete = (id) => {
    Modal.confirm({
        title: 'ยืนยันการลบผู้ใช้งาน?',
        content: 'ข้อมูลจะหายไปจากระบบอย่างถาวร',
        okType: 'danger',
        centered: true,
        onOk: async () => {
            try {
                await sessionFetch(`/api/users/${id}`, { method: 'DELETE', headers: headers.value })
                message.success('ลบผู้ใช้งานเรียบร้อย')
                refresh()
            } catch (err) {
                message.error('ลบไม่สำเร็จ')
            }
        },
    })
}

const columns = [
    { title: 'ผู้ใช้งาน', key: 'user' },
    { title: 'บทบาท', key: 'role', width: 120 },
    { title: 'สถานะ', key: 'status', width: 140, align: 'center' },
    { title: 'จัดการ', key: 'action', width: 150, align: 'right', responsive: ['md'] },
]

// Helper function สำหรับสี Tag
const searchText = ref('')
const exportModalOpen = ref(false)
const exportRole = ref(undefined)
const exportStatus = ref(undefined)
const exportExtraQuery = computed(() => ({
    role: exportRole.value || undefined,
    status: exportStatus.value || undefined,
}))
const filteredUsers = computed(() => {
    const term = searchText.value.trim().toLowerCase()
    if (!term) return userList.value || []
    return (userList.value || []).filter(item =>
        item.email?.toLowerCase().includes(term) ||
        item.role?.toLowerCase().includes(term) ||
        String(item.id).includes(term)
    )
})
const getRoleColor = (role) => {
    if (role === 'owner') return 'purple'
    if (role === 'staff') return 'gold'
    return 'blue'
}
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text">
                    <Users class="icon-gold" /> จัดการผู้ใช้งาน
                </a-typography-title>
                <a-typography-text type="secondary" class="sub-title">
                    จัดการสิทธิ์เจ้าหน้าที่และผู้ใช้งานในระบบล้านนา
                </a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" @click="exportModalOpen = true">
                    <template #icon><FileSpreadsheet /></template> ส่งออก Excel
                </a-button>
                <a-button class="admin-btn-reload" aria-label="รีเฟรชข้อมูล" @click="refresh" :loading="pending">
                    <template #icon><RotateCw /></template>
                </a-button>
                <a-button type="primary" @click="openAddModal" class="admin-btn-add">
                    <template #icon><UserPlus /></template> เพิ่มผู้ใช้งาน
                </a-button>
            </a-space>
        </div>

        <a-row :gutter="[16, 16]" style="margin-bottom: 24px">
            <a-col :xs="24" :md="12" :lg="8">
                <a-input-search
                    v-model:value="searchText"
                    placeholder="ค้นหาอีเมล, สิทธิ์ หรือ ID..."
                    size="large"
                    enter-button
                    allow-clear
                />
            </a-col>
        </a-row>

        <a-alert v-if="usersError" type="error" show-icon :message="describeProtectedApiError(usersError, 'โหลดผู้ใช้ไม่สำเร็จ กรุณาลองใหม่')" />
        <a-card :bordered="false" class="shadow-sm desktop-only">
            <a-table :columns="columns" :data-source="filteredUsers" :loading="pending" :scroll="{ x: 660 }" row-key="id">
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'user'">
                        <a-space direction="vertical" :size="0">
                            <a-typography-text strong>{{ record.email }}</a-typography-text>
                            <small class="text-muted">ID: {{ record.id }}</small>
                        </a-space>
                    </template>

                    <template v-else-if="column.key === 'role'">
                        <a-tag :color="getRoleColor(record.role)">
                            {{ record.role.toUpperCase() }}
                        </a-tag>
                    </template>

                    <template v-else-if="column.key === 'status'">
                        <a-tag v-if="record.status === 'pending'" color="orange">ยังไม่ตั้งรหัสผ่าน</a-tag>
                        <AdminStatusSwitch
                            v-else
                            :checked="record.status === 'active'"
                            :name="record.email" on-label="เปิดใช้" off-label="ระงับ"
                            :disabled="!canManage(record) || record.id === auth.user?.id"
                            :save="checked => handleSwitchStatus(record, checked)"
                        />
                    </template>

                    <template v-else-if="column.key === 'action'">
                        <a-space v-if="canManage(record)">
                            <a-button size="small" @click="openEditModal(record)">
                                <template #icon><Pencil /></template>
                            </a-button>
                            <a-button size="small" @click="sendResetPassword(record.email)">
                                <template #icon><Mail /></template>
                            </a-button>
                            <a-button size="small" danger :disabled="record.id === auth.user?.id" @click="handleDelete(record.id)">
                                <template #icon><Trash2 /></template>
                            </a-button>
                        </a-space>
                    </template>
                </template>
            </a-table>
        </a-card>

        <div class="mobile-only">
            <a-list :loading="pending" :data-source="filteredUsers">
                <template #renderItem="{ item }">
                    <a-card class="mobile-user-card shadow-sm">
                        <div class="card-header">
                            <div class="user-info">
                                <a-typography-text strong>{{ item.email }}</a-typography-text>
                                <div>
                                    <a-tag :color="getRoleColor(item.role)" size="small">
                                        {{ item.role.toUpperCase() }}
                                    </a-tag>
                                </div>
                            </div>
                            <a-tag v-if="item.status === 'pending'" color="orange">ยังไม่ตั้งรหัสผ่าน</a-tag>
                            <AdminStatusSwitch
                                v-else
                                :checked="item.status === 'active'"
                                :name="item.email" on-label="เปิดใช้" off-label="ระงับ"
                                :disabled="!canManage(item) || item.id === auth.user?.id"
                                :save="checked => handleSwitchStatus(item, checked)"
                            />
                        </div>

                        <div class="card-footer">
                            <a-space v-if="canManage(item)" wrap>
                                <a-button size="small" @click="openEditModal(item)"> <Pencil /> แก้ไข </a-button>
                                <a-button size="small" @click="sendResetPassword(item.email)">
                                    <Mail /> รีเซ็ต
                                </a-button>
                                <a-button size="small" danger :disabled="item.id === auth.user?.id" @click="handleDelete(item.id)">
                                    <Trash2 />
                                </a-button>
                            </a-space>
                        </div>
                    </a-card>
                </template>
            </a-list>
        </div>

        <AdminExportXlsxModal
            v-model:open="exportModalOpen"
            title="ส่งออกรายชื่อผู้ใช้งาน (.xlsx)"
            endpoint="/api/admin/users/export"
            fallback-filename="users_export.xlsx"
            default-preset="all"
            search-label="กรองตามคำค้นหาปัจจุบัน"
            :search-value="searchText"
            :extra-query="exportExtraQuery"
        >
            <template #filters>
                <a-row :gutter="[12, 12]">
                    <a-col :span="12">
                        <a-form-item label="บทบาท" style="margin-bottom: 0">
                            <a-select
                                v-model:value="exportRole"
                                allow-clear
                                placeholder="ทั้งหมด"
                                :options="[
                                    { value: 'owner', label: 'OWNER' },
                                    { value: 'staff', label: 'STAFF' },
                                    { value: 'user', label: 'USER' },
                                ]"
                            />
                        </a-form-item>
                    </a-col>
                    <a-col :span="12">
                        <a-form-item label="สถานะ" style="margin-bottom: 0">
                            <a-select
                                v-model:value="exportStatus"
                                allow-clear
                                placeholder="ทั้งหมด"
                                :options="[
                                    { value: 'active', label: 'เปิดใช้งาน' },
                                    { value: 'pending', label: 'ยังไม่ตั้งรหัสผ่าน' },
                                    { value: 'suspended', label: 'ระงับใช้งาน' },
                                ]"
                            />
                        </a-form-item>
                    </a-col>
                </a-row>
            </template>
        </AdminExportXlsxModal>

        <a-modal
            v-model:open="isModalOpen"
            :title="isEditing ? 'แก้ไขข้อมูลผู้ใช้งาน' : 'เพิ่มผู้ใช้งานใหม่'"
            @ok="handleSave"
            :confirmLoading="submitting"
            centered
            :width="450"
        >
            <a-form ref="formRef" :model="formState" layout="vertical" class="lanna-form">
                <a-form-item
                    label="อีเมล (ใช้สำหรับ Login)"
                    name="email"
                    :rules="[{ required: true, type: 'email', message: 'ระบุอีเมลที่ถูกต้อง' }]"
                >
                    <a-input v-model:value="formState.email" :disabled="isEditing" placeholder="email@example.com" />
                    <small v-if="isEditing">อีเมลเปลี่ยนผ่านหน้าข้อมูลส่วนตัวโดยเจ้าของบัญชีเท่านั้น</small>
                </a-form-item>

                <template v-if="!isEditing">
                    <a-form-item
                        label="รหัสผ่าน"
                        name="password"
                        :rules="[{ required: true, min: 12, message: 'ขั้นต่ำ 12 ตัวอักษร ไม่เกิน 72 ไบต์' }]"
                    >
                        <a-input-password v-model:value="formState.password" />
                    </a-form-item>
                    <a-form-item
                        label="ยืนยันรหัสผ่าน"
                        name="confirmPassword"
                        :rules="[
                            { required: true, message: 'กรุณายืนยันรหัสผ่าน' },
                            {
                                validator: async (_, v) => {
                                    if (v && v !== formState.password) throw new Error('รหัสผ่านไม่ตรงกัน')
                                },
                            },
                        ]"
                    >
                        <a-input-password v-model:value="formState.confirmPassword" />
                    </a-form-item>
                </template>

                <a-form-item label="บทบาทสิทธิ์การใช้งาน" name="role">
                    <a-select v-model:value="formState.role">
                        <a-select-option v-if="auth.user?.role === 'owner'" value="owner">Owner (ผู้บริหาร)</a-select-option>
                        <a-select-option value="staff">Staff (เจ้าหน้าที่)</a-select-option>
                        <a-select-option value="traveler">Traveler (ผู้ซื้อตั๋ว)</a-select-option>
                    </a-select>
                </a-form-item>
            </a-form>
        </a-modal>
    </div>
</template>

<style scoped>
/* Layout */
.admin-container {
    padding: 24px;
}

.header-wrapper {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;
    gap: 16px;
}

.icon-gold {
    margin-right: 12px;
    color: #d4af37;
}

.shadow-sm {
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
    border: 1px solid #f0f0f0;
}

.gold-btn {
    background-color: #001529;
    border: none;
}

.text-muted {
    color: #8c8c8c;
    font-size: 11px;
}

/* Responsive Logic */
.mobile-only {
    display: none;
}

@media (max-width: 768px) {
    .admin-container {
        padding: 12px;
    }
    .header-wrapper {
        flex-direction: column;
        gap: 12px;
    }
    .header-actions {
        width: 100%;
        justify-content: space-between;
    }
    .desktop-only {
        display: none;
    }
    .mobile-only {
        display: block;
    }
    .sub-title {
        display: block;
        font-size: 12px;
        line-height: 1.4;
    }
}

/* Mobile Card Custom Design */
.mobile-user-card {
    margin-bottom: 12px;
    border-radius: 12px;
}

.card-header {
    display: flex;
    gap: 8px;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;
}

.user-info {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
}

.card-footer {
    border-top: 1px solid #f0f0f0;
    padding-top: 12px;
    display: flex;
    justify-content: flex-end;
}

.lanna-form {
    margin-top: 16px;
}

:deep(.ant-table-thead > tr > th) {
    background-color: #fafafa;
    font-weight: 700;
}
</style>
