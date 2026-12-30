<script setup lang="ts">
import type { WebsiteContent } from '#shared/websiteContent'
import { websitePhoneHref } from '#shared/websiteContent'
import WebsiteMarkdown from './WebsiteMarkdown'
defineProps<{ content: WebsiteContent, version?: number, preview?: boolean }>()
</script>

<template>
    <article class="website-document" lang="en">
        <WebsitePageHero :title="content.title" :subtitle="content.subtitle" />
        <div class="document-container">
        <header class="document-heading">
            <p class="eyebrow">TAKRA CO., LTD. · YI PENG FESTIVAL</p>
            <p v-if="preview" class="preview-notice">DRAFT PREVIEW — not a published policy</p>
            <p v-if="content.effectiveDate || version" class="document-meta">
                <span v-if="content.effectiveDate">Effective date: {{ content.effectiveDate }}</span>
                <span v-if="version"> · Version {{ version }}</span>
            </p>
        </header>
        <nav aria-label="On this page" class="contents">
            <h2>On this page</h2>
            <ul><li v-for="section in content.sections" :key="section.id"><a :href="`#${section.id}`">{{ section.title }}</a></li></ul>
        </nav>
        <aside v-if="content.contactEmail || content.contactPhone" class="contact-details" aria-label="Contact support">
            <a v-if="content.contactEmail" :href="`mailto:${content.contactEmail}`">{{ content.contactEmail }}</a>
            <a v-if="content.contactPhone" :href="websitePhoneHref(content.contactPhone)">{{ content.contactPhone }}</a>
        </aside>
        <section v-for="section in content.sections" :id="section.id" :key="section.id">
            <h2>{{ section.title }}</h2>
            <WebsiteMarkdown :body="section.body" allow-links />
        </section>
        <nav class="related-links" aria-label="Help and policies">
            <NuxtLink to="/support">Contact support</NuxtLink>
            <NuxtLink to="/faq">FAQ</NuxtLink>
            <NuxtLink to="/privacy-policy">Privacy Policy</NuxtLink>
            <NuxtLink to="/terms-of-service">Terms of Service</NuxtLink>
            <NuxtLink to="/terms-of-service#refund-policy">Refund Policy</NuxtLink>
            <NuxtLink to="/my-tickets">My Tickets</NuxtLink>
        </nav>
        </div>
    </article>
</template>

<style scoped lang="scss">
.website-document { color: #e2e8f0; background: $color-night-blue; line-height: 1.8; overflow-wrap: anywhere; }
.document-container { max-width: 1100px; margin: auto; padding: 40px 24px 80px; }
.eyebrow, .website-document a { color: #d4af37; }
.eyebrow { letter-spacing: .12em; font-size: .8rem; }
h1 { color: #fff; font-size: clamp(2rem, 5vw, 3.2rem); line-height: 1.2; margin: 16px 0; }
h2 { color: #f8fafc; font-size: 1.25rem; }
.subtitle, .document-meta { color: #cbd5e1; }
.contents, .contact-details { border: 1px solid rgba(212,175,55,.2); border-radius: 12px; background: rgba(255,255,255,.03); padding: 20px 24px; margin: 28px 0; }
.contents ul { padding-left: 22px; margin-bottom: 0; }
.contact-details, .related-links { display: flex; flex-wrap: wrap; gap: 12px 24px; }
section { scroll-margin-top: 110px; padding: 24px; margin: 20px 0; border: 1px solid rgba(212,175,55,.2); border-radius: 12px; background: rgba(255,255,255,.03); }
.section-body { margin-bottom: 0; }
.section-body :deep(p) { white-space: pre-line; }
.section-body :deep(ul) { padding-left: 24px; }
.section-body :deep(li) { margin: 8px 0; }
.section-body :deep(strong) { color: #f8fafc; }
.section-body :deep(a) { color: #f4d478; text-decoration: underline; }
.section-body :deep(a:focus-visible) { outline: 2px solid #e5c46b; outline-offset: 4px; }
.related-links { margin-top: 32px; }
a:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid #e5c46b; outline-offset: 4px; }
.preview-notice { color: #fcd34d; font-weight: bold; }
@media (max-width: 640px) { .document-container { padding: 28px 16px 48px; } section { padding: 20px; } }
</style>