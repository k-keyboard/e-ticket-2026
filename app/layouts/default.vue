<script setup>
    import { storeToRefs } from "pinia"
    import {
        UserOutlined,
        LogoutOutlined,
        AuditOutlined,
        DownOutlined,
        HomeOutlined,
        DashboardOutlined,
        GlobalOutlined,
    } from "@ant-design/icons-vue"
    import {
        PictureOutlined,
        CalendarOutlined,
        TagsOutlined,
        EnvironmentOutlined,
        ReadOutlined,
    } from "@ant-design/icons-vue"
    import GoogleTranslateSelect from "@google-translate-select/vue3"
    import { canShowAdminShortcut } from "~/utils/adminShortcut"

    const authStore = useAuthStore()
    const { data: selectedEvent } = useNuxtData("selected-sales-event")
    const { isLoggedIn, user } = storeToRefs(authStore)
    const {
        allows,
        bannerVisible: showCookieConsent,
        settingsOpen,
        openCookieSettings,
    } = useCookiePreferences()
    useHead({ htmlAttrs: { lang: "en" } })
    const showAdminShortcut = computed(() =>
        canShowAdminShortcut(isLoggedIn.value, user.value?.role),
    )

    const userInitial = computed(
        () => user.value?.email?.charAt(0).toUpperCase() || "U",
    )
    const displayName = computed(() =>
        user.value?.email ? user.value.email.split("@")[0] : "Guest",
    )

    const handleLogout = useAccountLogout()

    const route = useRoute()
    const isHome = computed(() => route.path === "/")
    const showBottomNav = computed(
        () => isHome.value && !showCookieConsent.value && !settingsOpen.value,
    )
    const homeSections = [
        { id: "atmosphere", label: "Gallery", icon: PictureOutlined },
        { id: "schedule", label: "Schedule", icon: CalendarOutlined },
        { id: "ticket", label: "Tickets", icon: TagsOutlined },
        { id: "venue", label: "Location", icon: EnvironmentOutlined },
        { id: "articles", label: "Articles", icon: ReadOutlined },
    ]
    const activeSection = ref(null)
    const headerContent = ref(null)
    let sectionFrame = null

    function updateActiveSection() {
        if (import.meta.server || sectionFrame !== null) return
        sectionFrame = window.requestAnimationFrame(() => {
            sectionFrame = null
            if (!isHome.value) {
                activeSection.value = null
                return
            }
            const readingLine =
                (headerContent.value?.getBoundingClientRect().bottom ?? 0) + 24
            let current = null
            for (const { id } of homeSections) {
                const section = document.getElementById(id)
                if (
                    section &&
                    section.getBoundingClientRect().top <= readingLine
                )
                    current = id
            }
            activeSection.value = current
        })
    }

    onMounted(() => {
        window.addEventListener("scroll", updateActiveSection, {
            passive: true,
        })
        window.addEventListener("resize", updateActiveSection)
        updateActiveSection()
    })
    watch(isHome, updateActiveSection, { flush: "post" })
    onBeforeUnmount(() => {
        window.removeEventListener("scroll", updateActiveSection)
        window.removeEventListener("resize", updateActiveSection)
        if (sectionFrame !== null) window.cancelAnimationFrame(sectionFrame)
    })
</script>

<template>
    <a-layout
        class="main-layout"
        :class="{ 'has-home-bottom-nav': showBottomNav }">
        <a-layout-header class="custom-header">
            <div
                ref="headerContent"
                class="header-content"
                :class="{ 'home-header': isHome }">
                <div class="logo-zone">
                    <NuxtLink to="/" class="logo-link">
                        <div class="brand-text">
                            <span class="small-brand">CHIANG MAI</span>
                            <span class="main-brand"
                                >YI PENG<span
                                    v-if="selectedEvent"
                                    class="gold-accent"
                                    >{{ ` ${selectedEvent.event_year}` }}</span
                                ></span
                            >
                        </div>
                    </NuxtLink>
                </div>

                <nav
                    v-if="isHome"
                    class="home-section-nav home-section-nav--header"
                    aria-label="Festival sections">
                    <a
                        v-for="section in homeSections"
                        :key="section.id"
                        :href="`#${section.id}`"
                        :aria-current="
                            activeSection === section.id
                                ? 'location'
                                : undefined
                        ">
                        {{ section.label }}
                    </a>
                </nav>

                <div class="user-zone">
                    <div class="lanna-translate-container">
                        <GoogleTranslateSelect
                            v-if="allows('translation')"
                            default-language-code="en"
                            trigger="click"
                            :languages="[
                                { code: 'en', name: 'English' },
                                { code: 'th', name: 'ภาษาไทย' },
                                { code: 'zh-CN', name: '简体中文' },
                                { code: 'ja', name: '日本語' },
                                { code: 'ko', name: '한국어' },
                            ]">
                            <template #trigger="{ selectedLanguage }">
                                <div class="custom-vgt-trigger">
                                    <GlobalOutlined class="gold-icon" />
                                    <span class="lang-label">{{
                                        selectedLanguage?.name || "Language"
                                    }}</span>
                                    <DownOutlined class="arrow-icon" />
                                </div>
                            </template>
                        </GoogleTranslateSelect>
                        <button
                            v-else
                            type="button"
                            class="custom-vgt-trigger cookie-language-trigger"
                            @click="openCookieSettings">
                            <GlobalOutlined class="gold-icon" />
                            <span>Language</span>
                        </button>
                    </div>
                    <template v-if="isLoggedIn">
                        <a-popover
                            placement="bottomRight"
                            trigger="click"
                            overlayClassName="user-popover-wrapper"
                            :arrow="false"
                            :mouseEnterDelay="0.1">
                            <template #content>
                                <div class="popover-inner">
                                    <div class="user-profile-header">
                                        <a-avatar class="large-avatar">{{
                                            userInitial
                                        }}</a-avatar>
                                        <div class="info">
                                            <div class="name">
                                                {{ displayName }}
                                            </div>
                                            <div
                                                v-if="showAdminShortcut"
                                                class="role-tag">
                                                {{ user?.role }}
                                            </div>
                                        </div>
                                    </div>
                                    <div class="divider"></div>
                                    <nav class="popover-nav">
                                        <NuxtLink
                                            :to="
                                                showAdminShortcut
                                                    ? '/admin/account'
                                                    : '/account'
                                            "
                                            class="nav-item"
                                            ><UserOutlined />
                                            <span>My Account</span></NuxtLink
                                        >
                                        <NuxtLink to="/" class="nav-item">
                                            <HomeOutlined /> <span>Home</span>
                                        </NuxtLink>
                                        <NuxtLink
                                            to="/my-tickets"
                                            class="nav-item">
                                            <AuditOutlined />
                                            <span>My Tickets</span>
                                        </NuxtLink>
                                    </nav>
                                    <div class="divider"></div>
                                    <div class="popover-footer">
                                        <button
                                            class="logout-action"
                                            @click="handleLogout">
                                            <LogoutOutlined />
                                            <span>Sign Out</span>
                                        </button>
                                    </div>
                                </div>
                            </template>

                            <button
                                type="button"
                                class="user-trigger"
                                :aria-label="`Account menu for ${displayName}`">
                                <span class="user-avatar" aria-hidden="true">{{
                                    userInitial
                                }}</span>
                                <span class="user-info-text">
                                    <span class="username">{{
                                        displayName
                                    }}</span>
                                    <span
                                        v-if="showAdminShortcut"
                                        class="user-role"
                                        >{{ user?.role }}</span
                                    >
                                </span>
                                <DownOutlined
                                    class="icon-arrow"
                                    aria-hidden="true" />
                            </button>
                        </a-popover>
                    </template>
                    <template v-else>
                        <a-button
                            type="primary"
                            class="login-btn"
                            @click="navigateTo('/login')">
                            SIGN IN
                        </a-button>
                    </template>
                </div>
            </div>
        </a-layout-header>

        <nav
            v-if="showBottomNav"
            class="home-section-nav home-section-nav--bottom"
            aria-label="Festival sections">
            <a
                v-for="section in homeSections"
                :key="section.id"
                :href="`#${section.id}`"
                :class="{ 'home-section-nav__primary': section.id === 'ticket' }"
                :aria-current="
                    activeSection === section.id ? 'location' : undefined
                ">
                <span class="home-section-nav__icon" aria-hidden="true">
                    <component :is="section.icon" />
                </span>
                <span>{{ section.label }}</span>
            </a>
        </nav>

        <a-layout-content class="main-content">
            <div class="page-wrapper"><slot /></div>
        </a-layout-content>

        <a-layout-footer
            :class="[
                'custom-footer',
                { 'has-admin-shortcut': showAdminShortcut },
            ]">
            <div class="footer-container">
                <div class="footer-line"></div>
                <nav class="footer-policy-links" aria-label="Help and policies">
                    <NuxtLink to="/support">Support</NuxtLink>
                    <NuxtLink to="/faq">FAQ</NuxtLink>
                    <NuxtLink to="/privacy-policy">Privacy Policy</NuxtLink>
                    <button
                        type="button"
                        class="footer-cookie-settings"
                        @click="openCookieSettings">
                        Cookie settings
                    </button>
                    <NuxtLink to="/terms-of-service">Terms of Service</NuxtLink>
                    <NuxtLink to="/terms-of-service#refund-policy"
                        >Refund Policy</NuxtLink
                    >
                </nav>
                <p class="footer-text">Operated by TAKRA CO., LTD.</p>
                <p class="footer-text">
                    CHIANG MAI HERITAGE &bull; YI PENG FESTIVAL
                </p>
                <p class="copyright">© TAKRA CO., LTD.</p>
            </div>
        </a-layout-footer>
        <ClientOnly>
            <NuxtLink
                v-if="showAdminShortcut && !showCookieConsent"
                to="/admin"
                class="admin-shortcut"
                aria-label="Open admin dashboard"
                title="Open admin dashboard">
                <DashboardOutlined aria-hidden="true" />
                <span>Admin</span>
            </NuxtLink>
        </ClientOnly>
    </a-layout>
</template>

<style lang="scss" scoped>
    @use "sass:color";

    $color-gold: #d4af37;
    $night: #020617;

    .admin-shortcut {
        position: fixed;
        right: calc(20px + env(safe-area-inset-right, 0px));
        bottom: calc(24px + env(safe-area-inset-bottom, 0px));
        z-index: 900;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        min-height: 48px;
        padding: 0 20px;
        border-radius: 28px;
        border: 1px solid rgba($color-gold, 0.7);
        background: #0f172a;
        color: $color-gold;
        font-size: 15px;
        font-weight: 600;
        text-decoration: none;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
        transition:
            background 0.2s,
            color 0.2s;
        &:hover {
            background: $color-gold;
            color: $night;
        }
        &:focus-visible {
            outline: 3px solid $color-gold;
            outline-offset: 4px;
        }
    }
    .custom-footer.has-admin-shortcut {
        padding-bottom: calc(100px + env(safe-area-inset-bottom, 0px));
    }
    @media (max-width: 600px) {
        .admin-shortcut {
            right: calc(16px + env(safe-area-inset-right, 0px));
            bottom: calc(20px + env(safe-area-inset-bottom, 0px));
            padding-inline: 16px;
        }
    }

    .footer-policy-links {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 12px 24px;
        margin: 24px 0;
    }
    .footer-policy-links a,
    .footer-cookie-settings {
        color: #e5c46b;
    }
    .footer-cookie-settings {
        cursor: pointer;
        font: inherit;
        padding: 0;
        background: transparent;
        border: 0;
        text-decoration: underline;
    }
    .footer-policy-links :is(a, button):focus-visible {
        outline: 2px solid #e5c46b;
        outline-offset: 4px;
    }

    .main-layout {
        min-height: 100vh;
        background: $night;
    }

    .home-section-nav {
        display: none;
        line-height: 1.2;

        a {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 44px;
            color: #e2e8f0;
            text-decoration: none;
            border-radius: 8px;
            transition:
                color 0.2s,
                text-shadow 0.2s;
            &:hover {
                color: #f4d478;
                transition: color 0.2s;
            }
            &[aria-current="location"] {
                transition:
                    color 0.2s,
                    text-shadow 0.2s;
                color: #f4d478;
                text-shadow:
                    0 0 8px rgba(212, 175, 55, 0.8),
                    0 0 18px rgba(212, 175, 55, 0.6),
                    0 0 32px rgba(212, 175, 55, 0.4);
            }

            &:focus-visible {
                outline: 2px solid #f4d478;
                outline-offset: -2px;
            }
        }
    }

    @media (min-width: 1024px) {
        .custom-header .home-header {
            display: grid;
            grid-template-columns: minmax(max-content, 1fr) auto minmax(
                    max-content,
                    1fr
                );
            gap: 12px;
            .user-zone {
                justify-self: end;
            }
        }

        .home-section-nav--header {
            display: flex;
            gap: 4px;
            a {
                padding-inline: clamp(10px, 1.15vw, 18px);
                font-size: 0.9rem;
                font-weight: 600;
            }
        }
    }

    @media (width < 1024px) {
        .has-home-bottom-nav {
            --home-nav-space: calc(88px + env(safe-area-inset-bottom, 0px));
            padding-bottom: var(--home-nav-space);

            .admin-shortcut {
                bottom: calc(16px + var(--home-nav-space));
            }
        }

        .home-section-nav--bottom {
            position: fixed;
            z-index: 950;
            inset-inline: 0;
            bottom: 0;
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 2px;
            padding: 4px max(4px, env(safe-area-inset-right, 0px))
                calc(4px + env(safe-area-inset-bottom, 0px))
                max(4px, env(safe-area-inset-left, 0px));
            border-top: 1px solid rgba($color-gold, 0.4);
            background: $night;
            box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.35);

            a {
                flex-direction: column;
                gap: 4px;
                min-height: 48px;
                padding: 3px 1px;
                font-size: clamp(0.625rem, 2.9vw, 0.75rem);
                overflow-wrap: anywhere;
                text-align: center;
            }

            :deep(.anticon) {
                font-size: 1rem;
                color: #e5c46b;
            }

            .home-section-nav__icon {
                display: grid;
                place-items: center;
                width: 1.25rem;
                height: 1.25rem;
            }

            .home-section-nav__primary {
                position: relative;
                justify-content: flex-end;
                padding-bottom: 6px;
                color: #f4d478;
                font-weight: 700;

                .home-section-nav__icon {
                    position: absolute;
                    inset-inline: 0;
                    top: -22px;
                    width: clamp(2.5rem, 14vw, 3rem);
                    height: auto;
                    aspect-ratio: 1;
                    margin-inline: auto;
                    border: 3px solid $night;
                    border-radius: 50%;
                    background: $color-gold;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
                }

                :deep(.anticon) {
                    font-size: 1.125rem;
                    color: $night;
                }

                &:hover .home-section-nav__icon,
                &:focus-visible .home-section-nav__icon,
                &[aria-current="location"] .home-section-nav__icon {
                    background: #f4d478;
                }
            }
        }
    }

    .custom-header {
        position: fixed;
        z-index: 1000;
        width: 100%;
        height: 70px;
        line-height: 70px;
        background: rgba(2, 6, 23, 0.8);
        backdrop-filter: blur(12px);
        border-bottom: 1px solid rgba($color-gold, 0.2);
        padding: 0 16px;
        @media (min-width: 768px) {
            height: 80px;
            line-height: 80px;
            padding: 0 24px;
        }
        .header-content {
            height: 100%;
            max-width: 1400px;
            margin: 0 auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
    }

    .logo-zone {
        .brand-text {
            display: flex;
            flex-direction: column;
            line-height: 1.1;
            .small-brand {
                font-size: 0.6rem;
                letter-spacing: 3px;
                color: $color-gold;
                font-weight: 800;
            }
            .main-brand {
                font-size: 1.1rem;
                color: #fff;
                font-weight: 700;
                .gold-accent {
                    color: $color-gold;
                }
            }
            @media (min-width: 768px) {
                .small-brand {
                    font-size: 0.7rem;
                    letter-spacing: 5px;
                }
                .main-brand {
                    font-size: 1.4rem;
                }
            }
        }
    }

    .user-zone {
        display: flex;
        align-items: center;
        gap: 8px;
        // height: 32px;
        & :deep(.language-selector) {
            height: 70px !important;
            & .language-dropdown {
                height: 32px;
                padding: 0 16px !important;
                border-radius: 8px;
                & .selected-language {
                    height: 32px;
                }
                & .language-options > li {
                    line-height: normal !important;
                }
            }
        }
        .user-trigger {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            cursor: pointer;
            padding: 4px;
            font-size: 0.875rem;
            line-height: 1.2;
            text-align: start;
            border-radius: 50px;
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba($color-gold, 0.2);
            transition:
                background-color 0.3s ease,
                border-color 0.3s ease;
            &:hover {
                background: rgba($color-gold, 0.15);
                border-color: $color-gold;
            }
            &:focus-visible {
                outline: 2px solid $color-gold;
                outline-offset: 2px;
            }
            .user-avatar {
                display: grid;
                place-items: center;
                flex: 0 0 32px;
                width: 32px;
                height: 32px;
                border-radius: 50%;
                background-color: $color-gold;
                color: #000;
                font-weight: bold;
            }
            .user-info-text {
                display: none;
                flex-direction: column;
                line-height: 1.2;
                max-width: min(20vw, 10rem);
                .username,
                .user-role {
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .username {
                    color: #fff;
                    font-weight: 600;
                    font-size: 0.85rem;
                }
                .user-role {
                    color: rgba(255, 255, 255, 0.5);
                    font-size: 0.7rem;
                }
                @media (min-width: 768px) {
                    display: flex;
                }
            }
            .icon-arrow {
                flex-shrink: 0;
                color: $color-gold;
                font-size: 0.7rem;
                margin-right: 8px;
                @media (max-width: 767px) {
                    display: none;
                }
            }
        }
        .login-btn {
            background: $color-gold;
            border: none;
            color: #000;
            font-weight: bold;
            border-radius: 50px;
            &:hover {
                background: #fff;
                color: $color-gold;
            }
        }
    }

    .lanna-translate-container {
        background: $slate;
        border-radius: 50px;
        display: flex;
        align-items: center;
        line-height: normal;

        .cookie-language-trigger,
        :deep(.google-translate-select-dropdown__activator) {
            box-sizing: border-box;
            display: flex;
            align-items: center;
            gap: 6px;
            height: 32px;
            padding: 0 10px;
            font-family: inherit;
            font-size: 14px;
            line-height: 1.2;
            white-space: nowrap;
            color: #fff;
        }

        .cookie-language-trigger {
            background: transparent;
            border: 0;
            border-radius: inherit;
            cursor: pointer;

            &:focus-visible {
                outline: 2px solid $color-gold;
                outline-offset: 2px;
            }
        }
    }

    .main-content {
        padding-top: 70px;
        @media (min-width: 768px) {
            padding-top: 80px;
        }
    }

    .custom-footer {
        background: color.adjust($night, $lightness: -2%); // ใช้แทน darken
        padding: 40px 20px;
        text-align: center;
        .footer-line {
            width: 40px;
            height: 2px;
            background: $color-gold;
            margin: 0 auto 20px;
        }
        .footer-text {
            color: $color-gold;
            letter-spacing: 2px;
            font-size: 0.8rem;
            margin-bottom: 8px;
        }
        .copyright {
            color: rgba(255, 255, 255, 0.3);
            font-size: 0.7rem;
        }
    }
</style>

<style lang="scss">
    .user-popover-wrapper {
        padding-top: 12px;

        .ant-popover-inner {
            background-color: transparent !important;
            padding: 0 !important;
            box-shadow: none !important;
        }

        .ant-popover-inner-content {
            padding: 0 !important;
        }

        .popover-inner {
            width: 260px;
            background: #0f172a;
            border-radius: 16px;
            border: 1px solid rgba(212, 175, 55, 0.3);
            box-shadow:
                0 20px 25px -5px rgba(0, 0, 0, 0.5),
                0 10px 10px -5px rgba(0, 0, 0, 0.4);
            overflow: hidden;

            .user-profile-header {
                padding: 20px;
                display: flex;
                align-items: center;
                gap: 12px;
                background: linear-gradient(
                    135deg,
                    rgba(212, 175, 55, 0.15) 0%,
                    transparent 100%
                );

                .large-avatar {
                    width: 44px;
                    height: 44px;
                    line-height: 44px;
                    background: #d4af37;
                    color: #020617;
                    font-size: 18px;
                    font-weight: 700;
                    box-shadow: 0 0 15px rgba(212, 175, 55, 0.3);
                }

                .info {
                    .name {
                        color: #fff;
                        font-weight: 700;
                        font-size: 15px;
                        margin-bottom: 2px;
                    }
                    .role-tag {
                        display: inline-block;
                        padding: 2px 8px;
                        background: rgba(212, 175, 55, 0.1);
                        color: #d4af37;
                        border-radius: 4px;
                        font-size: 10px;
                        font-weight: 800;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                    }
                }
            }

            .divider {
                height: 1px;
                background: linear-gradient(
                    90deg,
                    transparent,
                    rgba(212, 175, 55, 0.2),
                    transparent
                );
            }

            .popover-nav {
                padding: 8px;
                .nav-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px 16px;
                    color: rgba(255, 255, 255, 0.7) !important;
                    border-radius: 10px;
                    font-weight: 500;
                    transition: all 0.2s;

                    span {
                        font-size: 14px;
                    }
                    .anticon {
                        font-size: 16px;
                        color: #d4af37;
                    }

                    &:hover {
                        background: rgba(255, 255, 255, 0.05);
                        color: #fff !important;
                        transform: translateX(4px);
                    }
                }
            }

            .popover-footer {
                padding: 8px;
                .logout-action {
                    width: 100%;
                    padding: 12px;
                    border-radius: 10px;
                    background: rgba(255, 120, 117, 0.05);
                    border: none;
                    color: #ff7875;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    cursor: pointer;
                    font-weight: 600;
                    transition: all 0.2s;

                    &:hover {
                        background: #ff7875;
                        color: #fff;
                    }
                }
            }
        }
    }

    @media (max-width: 576px) {
        .user-popover-wrapper {
            width: calc(100vw - 32px) !important;
            left: 16px !important;
            right: 16px !important;

            .popover-inner {
                width: 100%;
                max-width: none;
            }
        }
    }
</style>
