<script setup lang="ts">
import { ArrowLeftOutlined } from '@ant-design/icons-vue'

defineProps<{ label: string, title: string, accent: string, backTo?: string, backLabel?: string }>()
</script>

<template>
    <header class="ticket-hero">
        <div class="sky-bg" aria-hidden="true">
            <i v-for="i in 20" :key="i" :style="{ top: `${(i * 23) % 100}%`, left: `${(i * 37) % 100}%` }" />
        </div>
        <div class="header-content">
            <a-button type="link" class="back-btn" @click="navigateTo(backTo || '/')"><ArrowLeftOutlined /> {{ backLabel || 'BACK TO HOME' }}</a-button>
            <div>
                <span>{{ label }}</span>
                <h1>{{ title }} <span>{{ accent }}</span></h1>
            </div>
            <div class="lanna-divider-small" aria-hidden="true"></div>
        </div>
    </header>
</template>

<style scoped lang="scss">
.ticket-hero {
    padding: 120px 24px 60px;
    text-align: center;
    position: relative;
    overflow: hidden;
    color: #fff;
    background: linear-gradient(to bottom, $color-deep-purple 0%, $color-night-blue 100%);
}
.header-content { position: relative; }
.back-btn { color: $color-gold; letter-spacing: 2px; font-weight: 600; margin-bottom: 40px; }
.back-btn:hover { color: $color-gold; opacity: .7; transform: translateX(-5px); }
h1 { color: #fff; font-size: clamp(2.5rem, 8vw, 4.5rem); margin: 10px 0; overflow-wrap: anywhere; }
h1 span { color: $color-gold; font-style: italic; }
.sky-bg { position: absolute; inset: 0; pointer-events: none; }
.sky-bg i { position: absolute; width: 2px; height: 2px; border-radius: 50%; background: #fff; opacity: .3; }
.lanna-divider-small { width: 100px; height: 2px; background: $color-gold; margin: 30px auto; position: relative; }
.lanna-divider-small::after { content: '✦'; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); background: $color-night-blue; padding: 0 10px; color: $color-gold; }
</style>