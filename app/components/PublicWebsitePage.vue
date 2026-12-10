<script setup lang="ts">
import type { WebsiteContent, WebsitePageSlug } from '#shared/websiteContent'
const props = defineProps<{ slug: WebsitePageSlug, title: string }>()
const { data, pending, error, refresh } = await useFetch<{ content: WebsiteContent, version: number }>(`/api/website-pages/${props.slug}`)
const unavailable = computed(() => error.value?.statusCode === 404)
useHead(() => ({
    title: `${data.value?.content.title || props.title} | Yi Peng Chiang Mai Fest`,
    meta: [
        { name: 'description', content: data.value?.content.subtitle || props.title },
        ...(error.value ? [{ name: 'robots', content: 'noindex, nofollow' }] : []),
    ],
}))
// Unpublished content must never be treated as a successful public policy document.
if (import.meta.server && error.value) {
    const event = useRequestEvent()
    if (event) setResponseStatus(event, unavailable.value ? 404 : 503)
}
</script>

<template>
    <main>
        <WebsiteDocument v-if="data && !error" :content="data.content" :version="data.version" />
        <template v-else>
        <WebsitePageHero :title="title" />
        <div class="page-state" role="status" lang="en">
            <p v-if="pending">Loading…</p>
            <template v-else>
                <p>{{ unavailable ? 'This page has not been published yet.' : 'This page is temporarily unavailable. Please try again.' }}</p>
                <a-button v-if="!unavailable" @click="refresh()">Try again</a-button>
                <NuxtLink to="/">Back to home</NuxtLink>
            </template>
        </div>
        </template>
    </main>
</template>

<style scoped>
.page-state { max-width: 1100px; margin: auto; padding: 60px 24px; color: #e2e8f0; text-align: center; }
h1 { color: white; }
a { display: inline-block; margin: 16px; color: #e5c46b; }
</style>