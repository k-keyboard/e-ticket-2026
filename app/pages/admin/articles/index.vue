<script setup>
import { Plus, Pencil, Trash2, Eye, FileText, RotateCw, Globe } from 'lucide-vue-next'
import { message, Modal } from 'ant-design-vue'

// 1. Setup Meta & Layout
definePageMeta({ layout: 'admin' })
useHead({ title: 'จัดการบทความ | Lanna Admin' })

// 2. Data Fetching
const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: `Bearer ${auth.token || ''}` }))
const { data: articles, pending, error, refresh } = await useFetch('/api/admin/articles', { headers, $fetch: sessionFetch })
const setPublished = async (article, checked) => {
    const result = await sessionFetch(`/api/admin/articles/${article.id}/status`, {
        method: 'PATCH', headers: headers.value, body: { status: checked ? 'published' : 'draft' },
    })
    if (articles.value) articles.value = articles.value.map(item => item.id === article.id ? { ...item, status: result.status } : item)
}
const previewUrl = article => article.status === 'published' ? `/articles/${article.id}` : `/admin/articles/preview/${article.id}`

// 3. Delete Logic
const handleDelete = (id) => {
    Modal.confirm({
        title: 'ยืนยันการลบบทความ?',
        content: 'ข้อมูลบทความและรายการรูปประกอบจะถูกลบจากระบบ ไม่สามารถกู้คืนได้จากหน้านี้',
        okText: 'ลบข้อมูล',
        okType: 'danger',
        cancelText: 'ยกเลิก',
        centered: true,
        onOk: async () => {
            try {
                await sessionFetch(`/api/articles/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${auth.token}` } })
                message.success('ลบบทความเรียบร้อยแล้ว')
                refresh()
            } catch (e) {
                message.error('ลบไม่สำเร็จ')
            }
        },
    })
}

// 4. Columns Configuration
const columns = [
    { title: 'หัวข้อบทความ', key: 'title' },
    { title: 'สถานะ', key: 'status', width: 120, align: 'center' },
    { title: 'วันที่สร้าง', dataIndex: 'created_at', key: 'date', width: 180 },
    { title: 'จัดการ', key: 'action', width: 150, align: 'center' },
]

const searchText = ref('')
const filteredArticles = computed(() => {
    const term = searchText.value.trim().toLowerCase()
    if (!term) return articles.value || []
    return (articles.value || []).filter(item =>
        item.title?.toLowerCase().includes(term) ||
        String(item.id).includes(term)
    )
})
// Date Formatter (ให้เหมือนหน้า Orders/Events)
const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    })
}
</script>

<template>
    <div class="admin-container">
        <div class="header-wrapper">
            <div class="header-content">
                <a-typography-title :level="2" class="title-text">
                    <FileText class="icon-gold" /> จัดการบทความ
                </a-typography-title>
                <a-typography-text type="secondary" class="sub-title">
                    จัดการเนื้อหา ข่าวสาร และบทความเพื่อสุขภาพ SEO ของเว็บไซต์
                </a-typography-text>
            </div>
            <a-space class="header-actions">
                <a-button class="admin-btn-reload" aria-label="รีเฟรชข้อมูล" @click="refresh" :loading="pending">
                    <template #icon><RotateCw /></template>
                </a-button>
                <NuxtLink to="/admin/articles/create">
                    <a-button type="primary" class="admin-btn-add">
                        <template #icon><Plus /></template> เขียนบทความใหม่
                    </a-button>
                </NuxtLink>
            </a-space>
        </div>

        <a-row :gutter="[16, 16]" style="margin-bottom: 24px">
            <a-col :xs="24" :md="12" :lg="8">
                <a-input-search
                    v-model:value="searchText"
                    placeholder="ค้นหาชื่อบทความ หรือ ID..."
                    size="large"
                    enter-button
                    allow-clear
                />
            </a-col>
        </a-row>

        <a-alert v-if="error" type="error" show-icon message="โหลดรายการบทความไม่สำเร็จ" />
        <a-card :bordered="false" class="shadow-sm desktop-only">
            <a-table :columns="columns" :data-source="filteredArticles" :loading="pending" :scroll="{ x: 720 }" row-key="id">
                <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'title'">
                        <a-space align="start">
                            <Globe style="margin-top: 4px; color: #bfbfbf" />
                            <a-flex vertical>
                                <a-typography-text strong>{{ record.title }}</a-typography-text>
                                <a-typography-text type="secondary" style="font-size: 12px">
                                    /articles/{{ record.id }}
                                </a-typography-text>
                            </a-flex>
                        </a-space>
                    </template>

                    <template v-else-if="column.key === 'status'">
                        <AdminStatusSwitch :checked="record.status === 'published'" :name="record.title" :save="checked => setPublished(record, checked)" />
                    </template>

                    <template v-if="column.key === 'date'">
                        <a-typography-text type="secondary">
                            {{ formatDate(record.created_at) }}
                        </a-typography-text>
                    </template>

                    <template v-else-if="column.key === 'action'">
                        <a-space>
                            <a-tooltip title="ดูหน้าเว็บจริง">
                                <a-button size="small" :href="previewUrl(record)" target="_blank">
                                    <template #icon><Eye /></template>
                                </a-button>
                            </a-tooltip>
                            <a-tooltip title="แก้ไข">
                                <NuxtLink :to="`/admin/articles/edit/${record.id}`">
                                    <a-button size="small">
                                        <template #icon><Pencil /></template>
                                    </a-button>
                                </NuxtLink>
                            </a-tooltip>
                            <a-button size="small" danger @click="handleDelete(record.id)">
                                <template #icon><Trash2 /></template>
                            </a-button>
                        </a-space>
                    </template>
                </template>
            </a-table>
        </a-card>

        <div class="mobile-only">
            <a-list :loading="pending" :data-source="filteredArticles">
                <template #renderItem="{ item }">
                    <a-card class="mobile-article-card">
                        <div class="article-card-header">
                            <AdminStatusSwitch :checked="item.status === 'published'" :name="item.title" :save="checked => setPublished(item, checked)" />
                            <small class="text-muted">{{ formatDate(item.created_at) }}</small>
                        </div>

                        <div class="article-card-body">
                            <a-typography-text strong class="article-title">
                                {{ item.title }}
                            </a-typography-text>
                            <div class="article-slug"><Globe /> /articles/{{ item.id }}</div>
                        </div>

                        <div class="article-card-actions">
                            <a-button-group block>
                                <a-button :href="previewUrl(item)" target="_blank" style="width: 33.33%">
                                    <Eye />
                                </a-button>
                                <a-button style="width: 33.33%">
                                    <NuxtLink :to="`/admin/articles/edit/${item.id}`">
                                        <Pencil />
                                    </NuxtLink>
                                </a-button>
                                <a-button danger @click="handleDelete(item.id)" style="width: 33.33%">
                                    <Trash2 />
                                </a-button>
                            </a-button-group>
                        </div>
                    </a-card>
                </template>
            </a-list>
        </div>
    </div>
</template>

<style scoped>
/* Common Layout */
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

/* Buttons */
.gold-btn {
    background-color: #001529;
    border: none;
}
.gold-btn:hover {
    background-color: #d4af37 !important;
    color: #001529 !important;
}

/* Responsive Logic */
.mobile-only {
    display: none;
}

@media (max-width: 768px) {
    .admin-container {
        padding: 16px;
    }
    .header-wrapper {
        flex-direction: column;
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
        margin-bottom: 8px;
    }
}

/* Mobile Card Styles */
.mobile-article-card {
    margin-bottom: 16px;
    border-radius: 12px;
    overflow: hidden;
}
.article-card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
}
.article-card-body {
    margin-bottom: 16px;
}
.article-title {
    font-size: 16px;
    display: block;
    line-height: 1.4;
}
.article-slug {
    font-size: 11px;
    color: #bfbfbf;
    margin-top: 4px;
}
.article-card-actions {
    margin-top: 12px;
    border-top: 1px solid #f0f0f0;
    padding-top: 12px;
}

.text-muted {
    color: #8c8c8c;
}
</style>
