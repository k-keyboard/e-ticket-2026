<script setup>
import { Maximize2, ChevronLeft, ChevronRight } from 'lucide-vue-next'

const props = defineProps({
    photos: { type: Array, required: true },
    square: Boolean,
    contain: Boolean,
    viewerTitle: { type: String, default: 'Gallery' },
})

const currentIndex = ref(0)
const previewOpen = ref(false)
const currentPhoto = computed(() => props.photos[currentIndex.value])
const caption = computed(() => currentPhoto.value?.caption || '')

watch(() => props.photos, () => {
    previewOpen.value = false
    currentIndex.value = 0
})

const openPreview = (index, event) => {
    // Keep a return target even in browsers that don't focus buttons on click.
    event.currentTarget.focus({ preventScroll: true })
    currentIndex.value = index
    previewOpen.value = true
}

const movePreview = direction => {
    const next = currentIndex.value + direction
    if (next >= 0 && next < props.photos.length) currentIndex.value = next
}

const onPreviewKeydown = event => {
    if (!previewOpen.value || !event.target?.closest?.('.public-gallery-preview') ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    movePreview(event.key === 'ArrowLeft' ? -1 : 1)
}

// The modal can focus a sentinel outside its body; don't bind this to body content.
onMounted(() => window.addEventListener('keydown', onPreviewKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onPreviewKeydown))
</script>

<template>
    <div :class="[square ? 'gallery-premium-grid' : 'gallery-masonry', { 'gallery-contain': contain }]">
        <div v-for="(img, index) in photos" :key="img.id" class="image-card">
            <button type="button" class="image-preview-button" :aria-label="img.caption ? `View full size: ${img.caption}` : 'View full size image'" @click="openPreview(index, $event)">
                <img :src="img.url" :alt="img.caption || (img.event_year ? `Yi Peng ${img.event_year}` : viewerTitle)" loading="lazy" />
                <span class="expand-icon" aria-hidden="true"><Maximize2 /></span>
                <span v-if="img.caption" class="gallery-caption-overlay" aria-hidden="true">
                    <span class="gallery-caption">{{ img.caption }}</span>
                </span>
            </button>
        </div>
    </div>

    <a-modal v-model:open="previewOpen" :title="viewerTitle" :footer="null" width="min(92vw, 1100px)" wrap-class-name="public-gallery-preview" centered>
        <div v-if="currentPhoto" class="full-image-preview">
            <img :src="currentPhoto.url" :alt="caption || viewerTitle" />
            <p v-if="caption" class="preview-caption">{{ caption }}</p>
            <div class="preview-controls" role="group" aria-label="Gallery image navigation">
                <button type="button" class="preview-nav-button" :aria-disabled="currentIndex === 0" @click="movePreview(-1)">
                    <ChevronLeft aria-hidden="true" /> Previous
                </button>
                <span class="preview-counter" role="status">{{ currentIndex + 1 }} / {{ photos.length }}</span>
                <button type="button" class="preview-nav-button" :aria-disabled="currentIndex === photos.length - 1" @click="movePreview(1)">
                    Next <ChevronRight aria-hidden="true" />
                </button>
            </div>
        </div>
    </a-modal>
</template>

<style lang="scss">
/* The modal is teleported outside the gallery layout. */
.public-gallery-preview {
    .ant-modal-content {
        padding: 16px clamp(12px, 3vw, 24px);
        background: $color-night-blue;
        border: 1px solid rgba($color-gold, .42);
        border-radius: 16px;
    }
    .ant-modal-header { background: transparent; margin-bottom: 14px; }
    .ant-modal-title, .ant-modal-close { color: $color-gold; }
    .ant-modal-close:hover { color: $color-soft-amber; background: rgba($color-gold, .12); }
    .ant-modal-close:focus-visible { outline: 2px solid $color-gold; }
}
</style>

<style lang="scss" scoped>
.gallery-masonry {
    columns: 4 300px;
    column-gap: 20px;

    .image-card { break-inside: avoid; margin-bottom: 20px; }
}

.gallery-premium-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 15px;
    margin-top: 30px;

    .image-card { aspect-ratio: 1; border-radius: 12px; }
    .image-preview-button { height: 100%; }
    img { height: 100%; object-fit: cover; }
}

.gallery-contain {
    .image-preview-button { background: $color-deep-bg; }
    img { object-fit: contain; }
    .image-preview-button:hover img { transform: none; }
}

.image-card {
    border: 1px solid rgba($color-gold, .2);
    border-radius: 16px;
    overflow: hidden;
    transition: border-color .4s, box-shadow .4s;

    &:hover, &:focus-within {
        border-color: $color-gold;
        box-shadow: 0 15px 40px rgba(0, 0, 0, .4);
    }
}

.image-preview-button {
    position: relative;
    display: block;
    width: 100%;
    border: 0;
    padding: 0;
    background: transparent;
    text-align: left;
    cursor: zoom-in;

    img { display: block; width: 100%; transition: transform .5s; }
    &:hover img { transform: scale(1.08); }
    &:hover .expand-icon, &:focus-visible .expand-icon { opacity: 1; }
    &:focus-visible { outline: none; }
    &:focus-visible::after {
        content: '';
        position: absolute;
        inset: 1px;
        border: 3px solid $color-gold;
        border-radius: inherit;
        pointer-events: none;
    }
}

.expand-icon {
    position: absolute;
    top: 12px;
    right: 12px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: rgba($color-deep-bg, .85);
    color: $color-soft-amber;
    opacity: 0;
    transition: opacity .4s;
    pointer-events: none;
}

.gallery-caption-overlay {
    position: absolute;
    inset: auto 0 0;
    padding: 16px 10px 8px;
    background: linear-gradient(to bottom, transparent, rgba($color-deep-bg, .92) 16px, $color-deep-bg);
    pointer-events: none;
}

.gallery-caption {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    color: $color-soft-amber;
    font-size: .8125rem;
    line-height: 1.5;
}

.full-image-preview {
    text-align: center;
    img { display: block; max-width: 100%; max-height: 62vh; object-fit: contain; margin: 0 auto; }
}

.preview-caption {
    max-width: 800px;
    margin: 12px auto 0;
    color: $color-soft-amber;
    font-size: .875rem;
    line-height: 1.65;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.preview-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 20px;
}

.preview-counter { color: $color-soft-amber; font-size: .875rem; font-variant-numeric: tabular-nums; }

.preview-nav-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    padding: 6px 12px;
    border: 1px solid $color-gold;
    border-radius: 8px;
    background: $color-night-blue;
    color: $color-gold;
    font-size: .875rem;
    cursor: pointer;

    &:hover:not([aria-disabled='true']) { background: $color-gold; color: $color-night-blue; }
    &:focus-visible { outline: 2px solid $color-soft-amber; outline-offset: 3px; }
    &[aria-disabled='true'] { border-color: #64748b; color: #94a3b8; cursor: not-allowed; }
}

@media (max-width: 768px) {
    .gallery-masonry { columns: 2 150px; }
    .gallery-premium-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
    .gallery-caption { -webkit-line-clamp: 1; font-size: .75rem; }
}
</style>