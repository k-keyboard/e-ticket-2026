<script setup lang="ts">
const { isLoading, progress } = useLoadingIndicator()
const percentage = computed(() => Math.round(progress.value))
const { public: { appVersion } } = useRuntimeConfig()
</script>

<template>
    <Transition name="global-loader-fade">
        <div v-if="isLoading" class="global-loader" :class="{ 'global-loader--complete': progress === 100 }">
            <div class="global-loader__content">
                <SkyLantern class="global-loader__lantern" />
                <div
                    class="global-loader__track"
                    role="progressbar"
                    aria-label="Loading"
                    :aria-valuenow="percentage">
                    <div
                        class="global-loader__fill"
                        :style="{ transform: `scaleX(${progress / 100})` }" />
                </div>
                <span class="global-loader__percentage" aria-hidden="true">{{ percentage }}%</span>
            </div>
            <span class="global-loader__version" aria-hidden="true">v{{ appVersion }}</span>
        </div>
    </Transition>
</template>

<style scoped>
.global-loader {
    position: fixed;
    inset: 0;
    z-index: 9999;
    display: grid;
    place-items: center;
    padding: clamp(0.5rem, 4vmin, 1.5rem);
    background-color: rgb(15 23 42 / 88%);
    backdrop-filter: blur(4px);
    touch-action: none;
}

.global-loader__content {
    display: grid;
    justify-items: center;
    gap: clamp(0.35rem, 2vmin, 0.75rem);
    width: min(100%, 48vw, 10rem);
}

.global-loader__lantern {
    width: clamp(2.75rem, 16vmin, 5.5rem);
    max-width: 100%;
}

.global-loader__track {
    width: 100%;
    height: 0.375rem;
    overflow: hidden;
    border-radius: 999px;
    background: rgb(255 255 255 / 18%);
}

.global-loader__fill {
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(to right, #0f172a, #d4af37);
    transform-origin: left;
    transition: transform 100ms linear;
}

.global-loader__percentage {
    color: #f8fafc;
    font-variant-numeric: tabular-nums;
}

.global-loader__version {
    position: fixed;
    left: 50%;
    bottom: max(1rem, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    font-size: 0.75rem;
    letter-spacing: 0.06em;
    color: rgb(248 250 252 / 45%);
    font-variant-numeric: tabular-nums;
    pointer-events: none;
}

.global-loader-fade-enter-active {
    transition: opacity 200ms ease;
}

.global-loader-fade-leave-active {
    transition: opacity 380ms ease-in;
}

.global-loader--complete.global-loader-fade-leave-active .global-loader__lantern {
    transition: transform 380ms ease-in;
}

.global-loader--complete.global-loader-fade-leave-to .global-loader__lantern {
    transform: translateY(clamp(-6rem, -16vmin, -2rem));
}

.global-loader-fade-enter-from,
.global-loader-fade-leave-to {
    opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
    .global-loader__fill,
    .global-loader-fade-enter-active,
    .global-loader-fade-leave-active,
    .global-loader--complete.global-loader-fade-leave-active .global-loader__lantern { transition: none; }
    .global-loader--complete.global-loader-fade-leave-to .global-loader__lantern { transform: none; }
}
</style>