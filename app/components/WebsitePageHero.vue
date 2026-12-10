<script setup lang="ts">
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
defineProps<{ title: string, subtitle?: string, label?: string }>()
</script>

<template>
    <header class="website-hero">
        <div class="header-content">
            <a-button type="link" class="back-btn" @click="navigateTo('/')"><ArrowLeftOutlined /> BACK TO HOME</a-button>
            <p class="sub-label">{{ label || 'HELP & INFORMATION' }}</p>
            <h1>{{ title }}</h1>
            <p v-if="subtitle" class="subtitle">{{ subtitle }}</p>
        </div>
    </header>
</template>

<style scoped lang="scss">
.website-hero { padding: 120px 24px 60px; text-align: center; position: relative; overflow: hidden; background: linear-gradient(to bottom, $color-deep-purple 0%, $color-night-blue 100%); }
.header-content { position: relative; z-index: 10; max-width: 1100px; margin: auto; }
.back-btn { color: #d4af37; letter-spacing: 2px; font-weight: 600; margin-bottom: 40px; }
.back-btn:hover { opacity: .7; transform: translateX(-5px); }
.sub-label { color: #d4af37; letter-spacing: 3px; font-size: .8rem; }
h1 { font-family: 'Playfair Display', serif; font-size: clamp(2.5rem, 8vw, 4.5rem); margin: 10px 0; color: #d4af37; line-height: 1.2; overflow-wrap: anywhere; }
.subtitle { max-width: 760px; margin: 24px auto 0; color: #cbd5e1; line-height: 1.85; }
@media (max-width: 640px) { .website-hero { padding: 90px 16px 40px; } }
</style>