// nuxt.config.ts
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkg = JSON.parse(
    readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8')
) as { version?: string }

const useHostedDevApi = process.env.NODE_ENV === 'development' && process.env.DEV_HOSTING_API === '1'

export default defineNuxtConfig({
    compatibilityDate: '2025-12-28',
    app: {
        head: {
            charset: 'utf-8',
            title: 'Yi Peng Chiang Mai Fest',
            meta: [
                { charset: 'utf-8' },
                { name: 'viewport', content: 'width=device-width, initial-scale=1' },
                { name: 'description', content: 'Experience the magic of Yi Peng Festival in Chiang Mai.' },
                { name: 'theme-color', content: '#020617' },
                { name: 'mobile-web-app-capable', content: 'yes' },
                { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
                { name: 'apple-mobile-web-app-title', content: 'Yi Peng' }
            ],
            link: [
                { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
                { rel: 'apple-touch-icon', href: '/pwa-192x192.png' },
                // บังคับเรียก manifest ตรงๆ เพื่อความไวในการตรวจจับของเบราว์เซอร์
                { rel: 'manifest', href: '/manifest.webmanifest' }
            ]
        }
    },

    gtag: {
        id: process.env.NUXT_PUBLIC_GTAG_ID || 'G-19YBG0VRYM',
        initMode: 'auto',
        initCommands: [
            ['consent', 'default', {
                ad_storage: 'denied',
                ad_user_data: 'denied',
                ad_personalization: 'denied',
                analytics_storage: 'denied',
            }],
        ],
    },

    future: {
        compatibilityVersion: 4,
    },

    css: [
        'ant-design-vue/dist/reset.css',
        '~/assets/scss/main.scss'
    ],

    modules: [
        '@ant-design-vue/nuxt',
        '@pinia/nuxt',
        'pinia-plugin-persistedstate/nuxt',
        '@unlok-co/nuxt-stripe',
        'nuxt-tiptap-editor',
        'dragon-editor',
        'nuxt-gtag',
        [
            '@vite-pwa/nuxt',
            {
                registerType: 'autoUpdate',
                devOptions: {
                    enabled: true,
                    type: 'module',
                },
                manifest: {
                    id: '/',
                    name: 'Yi Peng Chiang Mai Fest',
                    short_name: 'YiPeng',
                    description: 'The Golden Passage to Yi Peng Festival',
                    start_url: '/',
                    scope: '/',
                    display: 'standalone',
                    theme_color: '#020617',
                    background_color: '#020617',
                    icons: [
                        {
                            src: '/pwa-192x192.png',
                            sizes: '192x192',
                            type: 'image/png',
                            purpose: 'any' // ช่วยให้ Chrome ยอมรับการติดตั้งง่ายขึ้น
                        },
                        {
                            src: '/pwa-512x512.png',
                            sizes: '512x512',
                            type: 'image/png',
                            purpose: 'maskable' // สำหรับ Adaptive Icons
                        },
                    ],
                },
                workbox: {
                    navigateFallback: '/',
                    navigateFallbackDenylist: [/^\/uploads\//, /^\/api\//],
                    globIgnores: ['**/uploads/**'],
                    globPatterns: process.env.NODE_ENV === 'production'
                        ? ['**/*.{js,css,html,png,svg,ico}']
                        : [],
                    cleanupOutdatedCaches: true,
                    maximumFileSizeToCacheInBytes: 5242880,
                    navigateFallback: undefined,
                }
            }
        ],
    ],

    runtimeConfig: {
        // Store images outside the deployment root locally and on hosting.
        uploadDir: '../uploads_data',
        smtpHost: process.env.SMTP_HOST,
        smtpPort: process.env.SMTP_PORT,
        smtpUser: process.env.SMTP_USER,
        smtpPass: process.env.SMTP_PASS,

        public: {
            siteUrl: process.env.PUBLIC_SITE_URL || 'http://localhost:3000',
            apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:3000',
            appVersion: process.env.NUXT_PUBLIC_APP_VERSION || pkg.version || '1.0.0',
        }
    },

    // Runtime uploads must not be copied into the deployment's static assets.
    nitro: {
        ignore: [fileURLToPath(new URL('../uploads_data/**', import.meta.url))],
    },

    vite: {
        optimizeDeps: {
            // Highlight.js's ESM core wraps CommonJS; bundle it before Dragon loads in dev.
            include: ['dragon-editor > highlight.js/lib/core'],
        },
        css: {
            preprocessorOptions: {
                scss: {
                    additionalData: '@use "~/assets/scss/_variables.scss" as *;'
                }
            }
        }
    },

    stripe: {
        server: { key: process.env.STRIPE_SECRET_KEY },
        client: { key: process.env.STRIPE_PUBLISHABLE_KEY }
    },

    routeRules: {
        '/**': {
            headers: {
                'X-Content-Type-Options': 'nosniff',
                'X-Frame-Options': 'SAMEORIGIN',
                'Referrer-Policy': 'strict-origin-when-cross-origin',
                'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
            },
        },
        '/api/**': useHostedDevApi ? {
            proxy: {
                to: 'https://dev.yipengchiangmaifest.com/api/**',
                fetchOptions: { redirect: 'manual' },
            },
        } : {},
    },
})