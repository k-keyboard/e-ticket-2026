<script setup>
import { ArrowLeftOutlined, ExpandOutlined, PictureOutlined, EyeOutlined } from '@ant-design/icons-vue'

useHead({ title: 'Gallery | Yi Peng Lanna Ticket' })
const route = useRoute()
const router = useRouter()
const page = ref(1)
const pageSize = 24
const year = computed(() => typeof route.query.year === 'string' ? route.query.year : 'latest')
const query = computed(() => ({ year: year.value, limit: pageSize, offset: (page.value - 1) * pageSize }))
const { data: result, pending, error, refresh } = await useFetch('/api/gallery', { query })
const fullGallery = computed(() => result.value?.items || [])
const yearOptions = computed(() => (result.value?.years || []).map(value => ({ label: String(value), value: String(value) })))
watch(year, () => { page.value = 1 })
const selectYear = value => {
    page.value = 1
    router.replace({ query: { ...route.query, year: value } })
}
const previewCurrent = ref(0)
const previewOpen = ref(false)
watch(fullGallery, () => { previewCurrent.value = 0; previewOpen.value = false })
const openPreview = index => { previewCurrent.value = index; previewOpen.value = true }
const previewCaption = computed(() => fullGallery.value[previewCurrent.value]?.caption || '')

const goBack = () => {
    useRouter().push('/')
}
</script>

<template>
    <div class="gallery-page">
        <section class="gallery-hero">
            <div class="sky-bg">
                <div v-for="i in 20" :key="'gs' + i" class="star-static"></div>
            </div>

            <div class="header-content">
                <a-button type="link" class="back-btn" @click="goBack"> <ArrowLeftOutlined /> BACK TO HOME </a-button>
                <div class="title-wrap">
                    <span class="sub-label">THE ATMOSPHERE</span>
                    <h1 class="gallery-title">Celestial <span class="gold-text">Gallery</span></h1>
                </div>
                <div class="lanna-divider-small"></div>
                <div class="year-picker">
                    <label for="gallery-year">Event year / ปีที่จัดงาน (ค.ศ.)</label>
                    <a-select id="gallery-year" class="public-gallery-year" popup-class-name="public-gallery-year-dropdown" :value="result?.selectedYear ? String(result.selectedYear) : undefined" :options="yearOptions" :disabled="!yearOptions.length" :loading="pending" placeholder="Select year" aria-label="เลือกปีที่จัดงาน" @change="selectYear" />
                </div>
            </div>
        </section>

        <main class="gallery-container">
            <div v-if="pending" class="gallery-state"><a-spin size="large" /></div>
            <div v-else-if="error" class="gallery-state" role="alert"><p>Unable to load gallery / โหลดข้อมูลไม่สำเร็จ</p><a-button @click="refresh()">Retry / ลองใหม่</a-button></div>
            <div v-else-if="!fullGallery.length" class="gallery-state">No photos for this year / ยังไม่มีรูปภาพของปีนี้</div>
            <div v-else class="gallery-masonry">
                    <div v-for="(img, index) in fullGallery" :key="img.id" class="masonry-item">
                        <div class="image-card">
                            <button class="image-preview-button" :aria-label="img.caption || 'View full size image'" @click="openPreview(index)">
                                <img :src="img.url" :alt="img.caption || `Yi Peng ${img.event_year}`" loading="lazy" />
                            </button>

                            <div class="card-overlay">
                                <!-- <div class="overlay-info">
                                        <h3>{{ img.title || 'Yi Peng Moment' }}</h3>
                                        <p><PictureOutlined /> Chiang Mai, Thailand</p>
                                    </div> -->
                                <div class="expand-icon">
                                    <ExpandOutlined />
                                </div>
                            </div>
                        </div>
                        <p v-if="img.caption" class="gallery-caption">{{ img.caption }}</p>
                    </div>
            </div>
            <a-pagination v-if="result?.total > pageSize" v-model:current="page" :total="result.total" :page-size="pageSize" :show-size-changer="false" class="gallery-pagination" />
            <a-modal v-model:open="previewOpen" title="Gallery" :footer="null" width="90vw" centered>
                <div class="full-image-preview" @keydown.left.prevent="previewCurrent = Math.max(0, previewCurrent - 1)" @keydown.right.prevent="previewCurrent = Math.min(fullGallery.length - 1, previewCurrent + 1)">
                    <img v-if="fullGallery[previewCurrent]" :src="fullGallery[previewCurrent].url" :alt="previewCaption || 'Yi Peng gallery image'" />
                    <p v-if="previewCaption" class="preview-caption">{{ previewCaption }}</p>
                    <a-space>
                        <a-button :disabled="previewCurrent === 0" @click="previewCurrent--">← Previous</a-button>
                        <span>{{ previewCurrent + 1 }} / {{ fullGallery.length }}</span>
                        <a-button :disabled="previewCurrent >= fullGallery.length - 1" @click="previewCurrent++">Next →</a-button>
                    </a-space>
                </div>
            </a-modal>
        </main>

        <footer class="gallery-footer">
            <div class="lanna-divider"></div>
            <p>Capturing the spirit of Lanna heritage through the lens.</p>
        </footer>
    </div>
</template>

<!-- Select's dropdown is teleported to body; scope these rules by popup class. -->
<style lang="scss">
.public-gallery-year-dropdown.ant-select-dropdown {
    background: #0f172a;
    border: 1px solid rgba(212, 175, 55, .5);
    border-radius: 8px;
    padding: 6px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, .35);
    .ant-select-item { color: #e2e8f0; min-height: 40px; padding: 9px 12px; border-radius: 5px; }
    .ant-select-item-option-active:not(.ant-select-item-option-disabled) { background: rgba(212, 175, 55, .12); }
    .ant-select-item-option-selected:not(.ant-select-item-option-disabled) { background: rgba(212, 175, 55, .22); color: #f0cf6a; font-weight: 600; }
    .ant-select-item-option-state { color: #d4af37; }
    .ant-select-item-option-disabled { color: #64748b; }
    .ant-empty-description { color: #94a3b8; }
}
</style>

<style lang="scss" scoped>
@use 'sass:math';

.year-picker { display: flex; flex-direction: column; align-items: center; gap: 12px; color: $color-gold; :deep(.ant-select) { width: 180px; text-align: left; } }
.year-picker .public-gallery-year {
    height: 44px;
    :deep(.ant-select-selector) { height: 44px; padding-inline: 16px; background: #0f172a; border: 1px solid rgba($color-gold, .6); border-radius: 8px; color: #f8fafc; }
    :deep(.ant-select-selection-item), :deep(.ant-select-selection-placeholder) { line-height: 42px; }
    :deep(.ant-select-selection-placeholder) { color: #94a3b8; }
    :deep(.ant-select-arrow) { color: $color-gold; }
    :deep(.ant-select-selection-search-input) { height: 42px; }
    &:not(.ant-select-disabled):hover :deep(.ant-select-selector) { border-color: $color-gold; }
    &.ant-select-focused :deep(.ant-select-selector), &.ant-select-open :deep(.ant-select-selector) { border-color: $color-gold; box-shadow: 0 0 0 3px rgba($color-gold, .2); }
    &.ant-select-disabled :deep(.ant-select-selector) { background: #111827; color: #94a3b8; border-color: #475569; }
}
.gallery-state { padding: 60px 0; text-align: center; color: #cbd5e1; }
.gallery-caption, .preview-caption { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.7; }
.gallery-caption { padding: 12px 4px; margin: 0; color: rgba(255,255,255,.8); }
.preview-caption { max-width: min(80vw, 800px); max-height: 20vh; overflow: auto; margin: 12px auto; font-size: 14px; }
.image-preview-button { display: block; width: 100%; border: none; padding: 0; background: transparent; cursor: zoom-in; img { display: block; width: 100%; height: auto; transition: transform .5s; } }
.image-preview-button:focus-visible { outline: 3px solid $color-gold; outline-offset: -3px; }
.full-image-preview { text-align: center; img { display: block; max-width: 100%; max-height: 70vh; object-fit: contain; margin: 0 auto; } }
.gallery-pagination { margin-top: 24px; text-align: center; }

// ส่วนแก้ไขเพิ่มเติมเพื่อรองรับ a-image ใน Masonry 4 คอลัมน์
.gallery-masonry {
    columns: 4 300px;
    column-gap: 20px;

    .masonry-item {
        break-inside: avoid;
        margin-bottom: 20px;

        :deep(.ant-image) {
            width: 100%;
            display: block;
        }
        :deep(.ant-image-img) {
            display: block;
            width: 100%;
            height: auto;
            transition: all .5s;
        }
    }
}

// สไตล์ของ custom-mask ที่คุณเพิ่มเข้ามา
.custom-mask {
    display: grid;
    place-content: center;
    color: $color-gold;
    font-size: 1.2rem;
    font-weight: 500;
    gap: 8px;
}

.gallery-page {
    background: $color-night-blue;
    min-height: 100vh;
    color: #fff;
    padding-bottom: 60px;
}

// --- HEADER ---
.gallery-hero {
    padding: 120px 24px 60px;
    text-align: center;
    position: relative;
    overflow: hidden;
    background: linear-gradient(to bottom, $color-deep-purple 0%, $color-night-blue 100%);

    .header-content {
        position: relative;
        z-index: 10;
    }

    .back-btn {
        color: $color-gold;
        letter-spacing: 2px;
        font-weight: 600;
        margin-bottom: 40px;
        &:hover {
            opacity: 0.7;
            transform: translateX(-5px);
        }
    }

    .gallery-title {
        font-family: 'Playfair Display', serif;
        font-size: clamp(2.5rem, 8vw, 4.5rem);
        margin: 10px 0;
        .gold-text {
            color: $color-gold;
            font-style: italic;
        }
    }
}

.sky-bg {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    .star-static {
        position: absolute;
        background: #fff;
        border-radius: 50%;
        opacity: 0.3;
        width: 2px;
        height: 2px;
        @for $i from 1 through 20 {
            &:nth-child(#{$i}) {
                top: math.random(100) * 1%;
                left: math.random(100) * 1%;
            }
        }
    }
}

.gallery-container {
    max-width: 1400px;
    margin: 0 auto;
    padding: 0 24px;
}

.image-card {
    position: relative;
    border-radius: 16px;
    overflow: hidden;
    border: 1px solid rgba($color-gold, 0.2);
    cursor: pointer;
    transition: all 0.4s cubic-bezier(0.165, 0.84, 0.44, 1);

    // ปรับให้สไตล์ Hover เดิมทำงานร่วมกับ a-image
    &:hover {
        border-color: $color-gold;
        box-shadow: 0 15px 40px rgba(0, 0, 0, 0.4);

        :deep(.ant-image-img) {
            transform: scale(1.08);
        }
        .card-overlay {
            opacity: 1;
            .overlay-info {
                transform: translateY(0);
            }
        }
    }
}

.card-overlay {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: linear-gradient(to top, rgba($color-deep-purple, 0.9) 0%, transparent 50%);
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: 24px;
    opacity: 0;
    transition: opacity 0.4s ease;
    pointer-events: none; // ให้คลิกทะลุไปที่ a-image ได้

    .overlay-info {
        transform: translateY(20px);
        transition: transform 0.4s ease;
        h3 {
            color: #fff;
            margin: 0;
            font-size: 1.1rem;
        }
        p {
            color: $color-gold;
            font-size: 0.8rem;
            margin: 5px 0 0;
        }
    }

    .expand-icon {
        position: absolute;
        top: 20px;
        right: 20px;
        color: #fff;
        font-size: 1.2rem;
        opacity: 0.5;
    }
}

.lanna-divider-small {
    width: 100px;
    height: 2px;
    background: $color-gold;
    margin: 30px auto;
    position: relative;
    &::after {
        content: '✦';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: $color-night-blue;
        padding: 0 10px;
        color: $color-gold;
    }
}

.lanna-divider {
    height: 1px;
    width: 100%;
    background: linear-gradient(90deg, transparent, $color-gold, transparent);
    margin: 80px 0 30px;
    opacity: 0.3;
}

.gallery-footer {
    text-align: center;
    color: rgba(255, 255, 255, 0.4);
    font-size: 0.9rem;
    letter-spacing: 1px;
}

@media (max-width: 768px) {
    .gallery-masonry {
        columns: 2 150px;
    }
    .gallery-hero {
        padding-top: 80px;
    }
}
</style>
