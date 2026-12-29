<script setup lang="ts">
const gradientId = useId()
</script>

<template>
    <svg class="sky-lantern" viewBox="0 0 96 100" aria-hidden="true" focusable="false">
        <defs>
            <linearGradient :id="gradientId" x1="0%" y1="0%" x2="25%" y2="100%">
                <stop stop-color="#fff2b9" />
                <stop offset=".58" stop-color="#ffc45c" />
                <stop offset="1" stop-color="#d97721" />
            </linearGradient>
        </defs>
        <ellipse class="sky-lantern__glow" cx="48" cy="54" rx="33" ry="38" fill="#f6b947" />
        <path
            d="M18 34C17 20 30 11 48 11s31 9 30 23l-7 37c-2 9-11 14-23 14s-21-5-23-14Z"
            :fill="`url(#${gradientId})`"
            stroke="#f9d078"
            stroke-width="1.5" />
        <path d="M35 16c-8 9-7 33 1 59m25-59c8 9 7 33-1 59" fill="none" stroke="#b95c22" stroke-opacity=".38" />
        <ellipse cx="48" cy="78" rx="20" ry="7" fill="#9a4418" stroke="#ffda82" />
        <path
            class="sky-lantern__flame"
            d="M48 57c2 7 7 10 7 15a7 7 0 0 1-14 0c0-4 4-7 7-15Z"
            fill="#fff3bc" />
    </svg>
</template>

<style scoped>
.sky-lantern {
    display: block;
    height: auto;
    overflow: visible;
}

.sky-lantern__glow {
    filter: blur(12px);
}

.sky-lantern__glow,
.sky-lantern__flame {
    opacity: 0.8;
}

@media (prefers-reduced-motion: no-preference) {
    .sky-lantern__glow,
    .sky-lantern__flame {
        animation: sky-lantern-glow 5s ease-in-out infinite;
        animation-delay: var(--lantern-glow-delay, 0s);
    }
}

@keyframes sky-lantern-glow {
    0%, 100% { opacity: 0.8; }
    20% { opacity: 1; }
    43% { opacity: 0.58; }
    64% { opacity: 0.94; }
    82% { opacity: 0.64; }
}
</style>