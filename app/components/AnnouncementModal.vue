<script setup lang="ts">
import { AlertTriangle } from 'lucide-vue-next'
import { getBangkokDateKey } from '#shared/announcement'
import WebsiteMarkdown from './WebsiteMarkdown'

type ActiveAnnouncement = {
    id: number
    title: string
    body: string
    body_format: 'text' | 'markdown'
    image_url: string | null
    cta_label: string | null
    cta_url: string | null
    priority: 'normal' | 'urgent'
    created_at?: string
    updated_at: string
}

const HIDDEN_TODAY_KEY = 'announcement_hidden_date_v2'

const { bannerVisible: showCookieConsent, settingsOpen } = useCookiePreferences()
const open = ref(false)
const dontShowToday = ref(false)
const announcements = ref<ActiveAnnouncement[]>([])
const currentIndex = ref(0)
const checked = ref(false)

const announcement = computed(() => announcements.value[currentIndex.value] ?? null)
const hasMore = computed(() => currentIndex.value < announcements.value.length - 1)

const hasTextContent = computed(() =>
    Boolean(
        announcement.value?.title?.trim() ||
        announcement.value?.body?.trim() ||
        (announcement.value?.cta_label && announcement.value?.cta_url),
    ),
)

const isExternalUrl = (url: string) => /^https?:\/\//i.test(url)

const isHiddenForToday = () => {
    try {
        return localStorage.getItem(HIDDEN_TODAY_KEY) === getBangkokDateKey()
    } catch {
        return false
    }
}

const saveHiddenForToday = () => {
    try {
        localStorage.setItem(HIDDEN_TODAY_KEY, getBangkokDateKey())
    } catch {
        // Ignore storage quota errors.
    }
}

const tryOpenAnnouncement = async () => {
    if (checked.value || showCookieConsent.value || settingsOpen.value) return
    checked.value = true
    if (isHiddenForToday()) return
    try {
        const data = await $fetch<ActiveAnnouncement[] | ActiveAnnouncement | null>('/api/announcements/active')
        const list = Array.isArray(data) ? data : (data ? [data] : [])
        if (!list.length) return
        announcements.value = list
        currentIndex.value = 0
        dontShowToday.value = false
        open.value = true
    } catch {
        // Non-blocking: silently skip if announcement endpoint is unavailable.
    }
}

const closeModal = () => {
    if (dontShowToday.value) {
        saveHiddenForToday()
        open.value = false
        return
    }
    if (hasMore.value) {
        open.value = false
        setTimeout(() => {
            currentIndex.value++
            dontShowToday.value = false
            open.value = true
        }, 180)
        return
    }
    open.value = false
}

watch([showCookieConsent, settingsOpen], ([cookieOpen, prefsOpen]) => {
    if (!cookieOpen && !prefsOpen && !checked.value) {
        tryOpenAnnouncement()
    }
})

onMounted(() => {
    tryOpenAnnouncement()
})
</script>

<template>
    <a-modal
        :open="open"
        :footer="null"
        :mask-closable="false"
        centered
        :width="520"
        wrap-class-name="site-announcement-modal"
        @cancel="closeModal"
    >
        <div v-if="announcement" class="announcement-content">
            <div v-if="announcement.image_url" class="announcement-image-wrap">
                <a
                    v-if="announcement.cta_url && !hasTextContent && isExternalUrl(announcement.cta_url)"
                    :href="announcement.cta_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    @click="closeModal"
                >
                    <img :src="announcement.image_url" :alt="announcement.title || 'Announcement'" class="announcement-image" />
                </a>
                <NuxtLink
                    v-else-if="announcement.cta_url && !hasTextContent"
                    :to="announcement.cta_url"
                    @click="closeModal"
                >
                    <img :src="announcement.image_url" :alt="announcement.title || 'Announcement'" class="announcement-image" />
                </NuxtLink>
                <a-image
                    v-else
                    :src="announcement.image_url"
                    :alt="announcement.title || 'Announcement'"
                    :preview="{ zIndex: 1200 }"
                    class="announcement-a-image"
                />
            </div>

            <div v-if="hasTextContent" class="announcement-details">
                <div v-if="announcement.priority === 'urgent'" class="announcement-badge is-urgent">
                    <AlertTriangle />
                    <span>IMPORTANT NOTICE</span>
                </div>

                <h2 v-if="announcement.title?.trim()" class="announcement-title">{{ announcement.title }}</h2>

                <WebsiteMarkdown
                    v-if="announcement.body?.trim() && announcement.body_format === 'markdown'"
                    class="announcement-body announcement-body--rich"
                    :body="announcement.body"
                    allow-links
                />
                <p v-else-if="announcement.body?.trim()" class="announcement-body">{{ announcement.body }}</p>

                <div v-if="announcement.cta_label && announcement.cta_url" class="announcement-cta">
                    <a
                        v-if="isExternalUrl(announcement.cta_url)"
                        :href="announcement.cta_url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="announcement-cta-btn"
                        @click="closeModal"
                    >
                        {{ announcement.cta_label }}
                    </a>
                    <NuxtLink
                        v-else
                        :to="announcement.cta_url"
                        class="announcement-cta-btn"
                        @click="closeModal"
                    >
                        {{ announcement.cta_label }}
                    </NuxtLink>
                </div>
            </div>

            <div class="announcement-footer">
                <label class="dont-show-label">
                    <input v-model="dontShowToday" type="checkbox" />
                    <span>Don't show again today</span>
                </label>
                <div class="announcement-footer-actions">
                    <span v-if="announcements.length > 1" class="announcement-counter">
                        {{ currentIndex + 1 }} / {{ announcements.length }}
                    </span>
                    <a-button class="announcement-close-btn" @click="closeModal">
                        Close
                    </a-button>
                </div>
            </div>
        </div>
    </a-modal>
</template>

<style lang="scss">
.site-announcement-modal {
    .ant-modal-content {
        padding: 0;
        overflow: hidden;
        background: #0f172a;
        border: 1px solid rgba($color-gold, 0.35);
        border-radius: 20px;
    }
    .ant-modal-close {
        top: 12px;
        right: 12px;
        background: rgba(2, 6, 23, 0.65);
        border-radius: 999px;
        color: #f8fafc;
        &:hover {
            background: rgba(2, 6, 23, 0.9);
            color: $color-gold;
        }
    }
    .announcement-image-wrap {
        width: 100%;
        padding: 16px 16px 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #020617;
    }
    .announcement-image,
    .announcement-a-image .ant-image-img {
        display: block;
        width: 100%;
        max-height: 62vh;
        object-fit: contain;
        border-radius: 12px;
        cursor: zoom-in;
    }
    .announcement-a-image {
        width: 100%;
        display: flex;
        justify-content: center;
    }
    .announcement-details {
        padding: 16px 24px 0;
    }
    .announcement-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin: 0 0 10px;
        padding: 4px 12px;
        border-radius: 999px;
        background: rgba(239, 68, 68, 0.18);
        color: #fca5a5;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 1.2px;
    }
    .announcement-title {
        margin: 0;
        color: #fff;
        font-size: 1.25rem;
        font-weight: 700;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }
    .announcement-body {
        margin: 8px 0 0;
        color: rgba(226, 232, 240, 0.88);
        font-size: 0.92rem;
        line-height: 1.65;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }
    .announcement-body--rich {
        white-space: normal;
        p { margin: 0 0 10px; }
        p:last-child { margin-bottom: 0; }
        a { color: $color-gold; text-decoration: underline; }
        ul, ol { margin: 8px 0; padding-left: 20px; }
    }
    .announcement-cta {
        margin: 16px 0 0;
    }
    .announcement-cta-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        min-height: 44px;
        padding: 10px 20px;
        border-radius: 999px;
        background: $color-gold;
        color: $color-night-blue;
        font-weight: 800;
        text-decoration: none;
        transition: background-color 0.2s ease;

        &:hover {
            background: $color-soft-amber;
            color: $color-night-blue;
        }
    }
    .announcement-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: 16px;
        padding: 12px 20px 16px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        background: #0f172a;
    }
    .dont-show-label {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: rgba(226, 232, 240, 0.78);
        font-size: 0.85rem;
        cursor: pointer;

        input {
            width: 16px;
            height: 16px;
            accent-color: $color-gold;
        }
    }
    .announcement-footer-actions {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
    }
    .announcement-counter {
        color: rgba(226, 232, 240, 0.7);
        font-size: 0.82rem;
        font-variant-numeric: tabular-nums;
    }
    .announcement-close-btn {
        min-height: 36px;
        border-radius: 10px;
    }
}
</style>
