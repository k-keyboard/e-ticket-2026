<script setup lang="ts">
import { AlertTriangle, Megaphone } from 'lucide-vue-next'
import { announcementStorageVersion, getBangkokDateKey } from '#shared/announcement'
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
    updated_at: string
}

const DISMISSED_KEY = 'announcement_dismissed_versions_v1'
const LAST_SHOWN_DATE_KEY = 'announcement_last_shown_date_v1'
const LAST_SHOWN_VERSION_KEY = 'announcement_last_shown_version_v1'

const { bannerVisible: showCookieConsent, settingsOpen } = useCookiePreferences()
const open = ref(false)
const dontShowAgain = ref(false)
const announcement = ref<ActiveAnnouncement | null>(null)
const checked = ref(false)

const isExternalUrl = (url: string) => /^https?:\/\//i.test(url)

const readDismissedVersions = (): string[] => {
    try {
        const parsed = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]')
        return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
    } catch {
        return []
    }
}

const shouldShowAnnouncement = (item: ActiveAnnouncement) => {
    const version = announcementStorageVersion(item)
    const dismissed = readDismissedVersions()
    if (dismissed.includes(version)) return false

    const today = getBangkokDateKey()
    const lastDate = localStorage.getItem(LAST_SHOWN_DATE_KEY)
    const lastVersion = localStorage.getItem(LAST_SHOWN_VERSION_KEY)

    if (lastDate === today && lastVersion === version) return false
    return true
}

const tryOpenAnnouncement = async () => {
    if (checked.value || showCookieConsent.value || settingsOpen.value) return
    checked.value = true
    try {
        const data = await $fetch<ActiveAnnouncement | null>('/api/announcements/active')
        if (!data || !shouldShowAnnouncement(data)) return
        announcement.value = data
        dontShowAgain.value = false
        open.value = true
        const version = announcementStorageVersion(data)
        localStorage.setItem(LAST_SHOWN_DATE_KEY, getBangkokDateKey())
        localStorage.setItem(LAST_SHOWN_VERSION_KEY, version)
    } catch {
        // Non-blocking: silently skip if announcement endpoint is unavailable.
    }
}

const closeModal = () => {
    if (dontShowAgain.value && announcement.value) {
        const version = announcementStorageVersion(announcement.value)
        const next = [...new Set([...readDismissedVersions(), version])].slice(-30)
        try {
            localStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
        } catch {
            // Ignore storage quota errors.
        }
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
        centered
        :width="520"
        wrap-class-name="site-announcement-modal"
        @cancel="closeModal"
    >
        <div v-if="announcement" class="announcement-content">
            <div v-if="announcement.image_url" class="announcement-image-wrap">
                <img :src="announcement.image_url" :alt="announcement.title" class="announcement-image" />
            </div>

            <div class="announcement-badge" :class="{ 'is-urgent': announcement.priority === 'urgent' }">
                <AlertTriangle v-if="announcement.priority === 'urgent'" />
                <Megaphone v-else />
                <span>{{ announcement.priority === 'urgent' ? 'IMPORTANT NOTICE' : 'ANNOUNCEMENT' }}</span>
            </div>

            <h2 class="announcement-title">{{ announcement.title }}</h2>

            <WebsiteMarkdown
                v-if="announcement.body_format === 'markdown'"
                class="announcement-body announcement-body--rich"
                :body="announcement.body"
                allow-links
            />
            <p v-else class="announcement-body">{{ announcement.body }}</p>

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

            <div class="announcement-footer">
                <label class="dont-show-label">
                    <input v-model="dontShowAgain" type="checkbox" />
                    <span>Don't show this again</span>
                </label>
                <a-button class="announcement-close-btn" @click="closeModal">Close</a-button>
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
        max-height: 260px;
        overflow: hidden;
        background: #020617;
    }
    .announcement-image {
        display: block;
        width: 100%;
        max-height: 260px;
        object-fit: cover;
    }
    .announcement-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin: 22px 24px 0;
        padding: 4px 12px;
        border-radius: 999px;
        background: rgba($color-gold, 0.14);
        color: $color-soft-amber;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 1.2px;

        &.is-urgent {
            background: rgba(239, 68, 68, 0.18);
            color: #fca5a5;
        }
    }
    .announcement-title {
        margin: 12px 24px 0;
        color: #fff;
        font-size: 1.35rem;
        font-weight: 700;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }
    .announcement-body {
        margin: 12px 24px 0;
        color: rgba(226, 232, 240, 0.88);
        font-size: 0.95rem;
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
        margin: 20px 24px 0;
    }
    .announcement-cta-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        min-height: 46px;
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
        margin-top: 22px;
        padding: 14px 24px 20px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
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
    .announcement-close-btn {
        min-height: 36px;
        border-radius: 10px;
    }
}
</style>
