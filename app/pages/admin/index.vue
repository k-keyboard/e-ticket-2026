<script setup>
import {
    TeamOutlined,
    IdcardOutlined,
    DollarCircleOutlined,
    SyncOutlined,
    ClockCircleOutlined,
    ArrowRightOutlined,
    CheckCircleOutlined,
    QrcodeOutlined, // เพิ่มไอคอน QR
} from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import { orderPaymentMethodLabel } from '~/utils/orderPaymentMethod'

definePageMeta({ layout: 'admin' })

const auth = useAuthStore()
const sessionFetch = useSessionFetch()
const headers = computed(() => ({ Authorization: auth.token ? `Bearer ${auth.token}` : '' }))
const requestedYear = ref('latest')
const { data: dashboardData, pending, error, refresh } = await useFetch('/api/admin/stats', {
    headers, $fetch: sessionFetch, query: { year: requestedYear },
})
const reportingReady = computed(() => typeof dashboardData.value?.summary?.unsyncedOrders === 'number')
const yearOptions = computed(() => [
    ...(dashboardData.value?.years ?? []).map(year => ({ value: String(year), label: String(year) })),
    { value: 'all', label: 'ทั้งหมด' },
])
const selectedYear = computed(() => requestedYear.value === 'latest'
    ? String(dashboardData.value?.year ?? 'all') : requestedYear.value)
const syncing = ref(false)
const syncPayments = async () => {
    if (syncing.value || pending.value || error.value || !Array.isArray(dashboardData.value?.years)) return
    syncing.value = true
    try {
        const result = await sessionFetch('/api/admin/stripe-payments/sync', {
            method: 'POST', headers: headers.value, query: { year: selectedYear.value },
        })
        if (!result.checked) message.info('ยังไม่มีรายการที่พร้อมซิงก์ในขณะนี้ ลองใหม่ในอีกสักครู่')
        else if (result.failed) message.warning(`ซิงก์สำเร็จ ${result.ready} รายการ · รอข้อมูล ${result.pending} · ตรวจสอบไม่สำเร็จ ${result.failed}`)
        else message.success(`ซิงก์สำเร็จ ${result.ready} รายการ · รอข้อมูล ${result.pending}`)
    } catch {
        message.error('ซิงก์ข้อมูลการชำระเงินไม่สำเร็จ กรุณาลองใหม่')
    } finally {
        try { await refresh() } finally { syncing.value = false }
    }
}

const summary = computed(
    () =>
        dashboardData.value?.summary || {
            totalRevenue: 0,
            ticketsSold: 0,
            totalUsers: 0,
            redeemedTotal: 0,
        }
)

const recentOrders = computed(() => dashboardData.value?.recentOrders || [])
const formatCurrency = (val, currency = 'thb') => new Intl.NumberFormat('th-TH', {
    style: 'currency', currency: /^[a-z]{3}$/i.test(currency || '') ? currency.toUpperCase() : 'THB',
}).format(Number(val))
const formatMinor = val => val == null ? '—' : formatCurrency(Number(val) / 100)
const formatDate = (date) =>
    date
        ? new Date(date).toLocaleDateString('th-TH', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
          })
        : '-'
</script>

<template>
    <div class="admin-dashboard-light">
        <header class="admin-header">
            <div class="title-group">
                <span class="lanna-tag">✦ LANNA SYSTEM</span>
                <h1>แผงควบคุมหลัก</h1>
            </div>
            <div class="header-actions">
                <a-button type="primary" class="scan-btn" @click="navigateTo('/admin/tickets/scanner')">
                    <QrcodeOutlined /> <span class="btn-text">สแกนตั๋ว</span>
                </a-button>
                <a-button @click="refresh" :loading="pending" class="gold-btn">
                    <SyncOutlined :spin="pending" /> <span class="btn-text">อัปเดต</span>
                </a-button>
            </div>
        </header>

        <div v-if="Array.isArray(dashboardData?.years)" class="dashboard-year-filter">
            <label for="dashboard-event-year">ปีจัดงาน (ค.ศ.)</label>
            <a-select id="dashboard-event-year" :value="selectedYear" :options="yearOptions"
                :loading="pending" :disabled="pending || syncing" aria-label="ปีจัดงาน"
                @change="requestedYear = $event" />
        </div>

        <a-alert v-if="error" class="payment-notice" type="error" show-icon message="โหลดข้อมูล Dashboard ไม่สำเร็จ" />
        <a-alert v-else-if="dashboardData && (!reportingReady || !Array.isArray(dashboardData.years))" class="payment-notice" type="warning" show-icon
            message="API ที่เชื่อมต่อยังไม่รองรับรายงาน Stripe พร้อมตัวกรองปีจัดงาน" />

        <section class="stats-grid">
            <div class="stat-card">
                <div class="icon-box rev"><DollarCircleOutlined /></div>
                <div class="info">
                    <label>ยอดชำระรวม (THB)</label>
                    <h2>{{ dashboardData ? formatCurrency(summary.totalRevenue) : '—' }}</h2>
                </div>
            </div>
            <div class="stat-card">
                <div class="icon-box rev"><DollarCircleOutlined /></div>
                <div class="info">
                    <label>ค่าธรรมเนียมตามรายการ Stripe</label>
                    <h2>{{ formatMinor(summary.feeMinor) }}</h2>
                </div>
            </div>
            <div class="stat-card">
                <div class="icon-box rev"><DollarCircleOutlined /></div>
                <div class="info">
                    <label>ยอดสุทธิหลังค่าธรรมเนียม</label>
                    <h2>{{ formatMinor(summary.netMinor) }}</h2>
                </div>
            </div>
            <div class="stat-card">
                <div class="icon-box tix"><IdcardOutlined /></div>
                <div class="info">
                    <label>ยอดขายตั๋ว</label>
                    <h2>{{ summary.ticketsSold.toLocaleString() }} <small>ใบ</small></h2>
                </div>
            </div>
            <div class="stat-card">
                <div class="icon-box usr"><TeamOutlined /></div>
                <div class="info">
                    <label>จำนวนสมาชิก (ทั้งระบบ)</label>
                    <h2>{{ summary.totalUsers.toLocaleString() }} <small>คน</small></h2>
                </div>
            </div>
            <div class="stat-card check">
                <div class="icon-box rdm"><CheckCircleOutlined /></div>
                <div class="info">
                    <label>สแกนเข้างานแล้ว</label>
                    <h2>{{ summary.redeemedTotal }} <small>ใบ</small></h2>
                </div>
            </div>
        </section>

        <section v-if="reportingReady" class="payment-notice">
            <p>อ้างอิงค่าธรรมเนียมใน Balance Transaction ของรายการชำระ THB ที่มีข้อมูลแล้ว ไม่รวมค่าธรรมเนียมที่คิดแยก คืนเงิน ข้อพิพาท หรือยอดโอนเข้าธนาคาร</p>
            <a-alert v-if="summary.unsyncedOrders" type="warning" show-icon
                :message="`มี ${summary.unsyncedOrders.toLocaleString()} รายการที่ยังไม่รวมในค่าธรรมเนียมและยอดสุทธิ`"
                :description="summary.syncableOrders ? 'กดซิงก์เพื่อขอข้อมูลจาก Stripe ครั้งละไม่เกิน 10 รายการ' : 'ไม่มี Checkout Session ที่ใช้ซิงก์สำหรับรายการที่เหลือ'">
                <template v-if="summary.syncableOrders && Array.isArray(dashboardData?.years)" #action>
                    <a-button :loading="syncing" :disabled="pending" @click="syncPayments">ซิงก์ Stripe</a-button>
                </template>
            </a-alert>
        </section>

        <div class="data-panel">
            <div class="panel-header">
                <h3><ClockCircleOutlined /> รายการล่าสุด</h3>
                <NuxtLink to="/admin/orders" class="link-gold">ทั้งหมด <ArrowRightOutlined /></NuxtLink>
            </div>

            <a-table
                :dataSource="recentOrders"
                :pagination="false"
                :loading="pending"
                rowKey="id"
                size="middle"
                :scroll="{ x: 850 }"
            >
                <a-table-column title="Order" dataIndex="id" key="id" :width="100">
                    <template #default="{ text }"
                        ><span class="id-text">#{{ text }}</span></template
                    >
                </a-table-column>
                <a-table-column title="อีเมล" dataIndex="customer_email" key="customer_email" />
                <a-table-column title="ยอดชำระ" dataIndex="total_amount" key="total_amount" :width="120">
                    <template #default="{ text, record }"
                        ><strong>{{ formatCurrency(text, record.currency) }}</strong></template
                    >
                </a-table-column>
                <a-table-column title="ช่องทางชำระ" key="payment_method_type" :width="160">
                    <template #default="{ record }">{{ orderPaymentMethodLabel(record) }}</template>
                </a-table-column>
                <a-table-column title="สถานะ" dataIndex="payment_status" key="payment_status" :width="100">
                    <template #default="{ text }">
                        <a-tag :color="text === 'paid' ? 'success' : 'warning'">{{ text?.toUpperCase() }}</a-tag>
                    </template>
                </a-table-column>
                <a-table-column title="วันที่" dataIndex="created_at" key="created_at" :width="150">
                    <template #default="{ text }">{{ formatDate(text) }}</template>
                </a-table-column>
            </a-table>
        </div>
    </div>
</template>

<style lang="scss" scoped>
.dashboard-year-filter {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;

    .ant-select { min-width: 125px; }
}

.payment-notice { margin-bottom: 20px; }

/* เพิ่มสไตล์สำหรับปุ่มสแกน */
.header-actions {
    display: flex;
    gap: 8px;
}

.scan-btn {
    background: #111;
    border: none;
    color: #fff;
    font-weight: bold;
    border-radius: 8px;
    display: flex;
    align-items: center;
    gap: 5px;

    &:hover {
        background: #333 !important;
        color: #fff !important;
    }
}

.admin-dashboard-light {
    padding: 15px;
    background: #f8fafc;
    min-height: 100vh;
    color: $color-night;

    @media (min-width: 768px) {
        padding: 30px;
    }
}

.admin-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;

    .lanna-tag {
        color: $color-gold;
        font-size: 10px;
        font-weight: bold;
        letter-spacing: 1.5px;
    }

    h1 {
        margin: 0;
        font-size: 20px;
        font-weight: 800;
        @media (min-width: 768px) {
            font-size: 24px;
        }
    }

    .btn-text {
        display: none;
        @media (min-width: 576px) {
            display: inline;
        }
    }
}

.stats-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 15px;
    margin-bottom: 25px;

    @media (min-width: 576px) {
        grid-template-columns: repeat(2, 1fr);
    }
    @media (min-width: 1200px) {
        grid-template-columns: repeat(4, 1fr);
    }
}

.stat-card {
    background: #fff;
    padding: 16px;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    display: flex;
    align-items: center;
    gap: 12px;
    transition: transform 0.2s;

    &:active {
        transform: scale(0.98);
    }

    &.check {
        border-bottom: 3px solid $color-active;
    }

    .icon-box {
        width: 40px;
        height: 40px;
        flex-shrink: 0;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 18px;

        &.rev {
            background: #fffbeb;
            color: $color-gold;
        }
        &.tix {
            background: #eff6ff;
            color: #3b82f6;
        }
        &.usr {
            background: #f5f3ff;
            color: #8b5cf6;
        }
        &.rdm {
            background: #f0fdf4;
            color: $color-active;
        }
    }

    .info {
        label {
            font-size: 11px;
            color: #64748b;
            display: block;
        }
        h2 {
            font-size: 16px;
            margin: 0;
            font-weight: 700;
            small {
                font-size: 12px;
                font-weight: normal;
                color: #94a3b8;
            }
        }
    }
}

.data-panel {
    background: #fff;
    padding: 16px;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    overflow: hidden;

    @media (min-width: 768px) {
        padding: 24px;
    }

    .panel-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 15px;
        h3 {
            font-size: 15px;
            margin: 0;
        }
    }

    .link-gold {
        color: $color-gold;
        font-weight: 600;
        font-size: 13px;
    }
}

.id-text {
    font-family: monospace;
    color: $color-gold;
    font-weight: bold;
}

.gold-btn {
    background: $color-gold;
    border: none;
    color: #fff;
    font-weight: bold;
    border-radius: 8px;
    display: flex;
    align-items: center;
    gap: 5px;
}
</style>
