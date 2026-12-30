<script setup>
    import { MapPin, Calendar, History, Mail, Phone, ArrowRight, LayoutGrid, CircleCheck, Globe, Eye, BookOpen, ChevronRight } from "lucide-vue-next"
    import dayjs from "dayjs"
    import { formatEventDates } from "#shared/eventEdition"
    import { requireActiveTicketEvent } from "#shared/activeTicket"
    import { normalizeAccountEmail } from "#shared/accountPolicy"

    const { allows, openCookieSettings } = useCookiePreferences()

    // 1. Fetch Gallery
    const { data: galleryResult, pending: galleryPending } = await useFetch(
        "/api/gallery",
        {
            query: { limit: 8, year: "latest" },
        },
    )
    const galleryPhotos = computed(() => galleryResult.value?.items || [])
    const galleryYear = computed(() => galleryResult.value?.selectedYear)
    const galleryLink = computed(() =>
        galleryYear.value ? `/gallery?year=${galleryYear.value}` : "/gallery",
    )

    // 2. Fetch Articles (4 รายการล่าสุด)
    const { data: articles, pending: articlesPending, error: articlesError } = await useFetch(
        "/api/articles",
        {
            query: { limit: 4, status: "published" },
        },
    )

    const {
        data: activeTicket,
        pending: ticketPending,
        error: ticketError,
        refresh,
    } = await useFetch("/api/tickets/active", {
        key: "active-ticket-with-event-v1",
        onResponse({ response }) {
            // H3 sends 204 (no response body) when there is no active ticket.
            if (response.status === 204) response._data = null
        },
        transform: requireActiveTicketEvent,
    })
    const route = useRoute()
    const hasBookingTarget = computed(
        () =>
            route.query.bookTicket !== undefined ||
            route.query.bookEdition !== undefined,
    )
    const bookingMismatch = computed(
        () =>
            hasBookingTarget.value &&
            (!activeTicket.value ||
                route.query.bookTicket !== String(activeTicket.value.id) ||
                route.query.bookEdition !==
                    String(activeTicket.value.event_edition_id)),
    )
    const { data: selectedEvent } = useNuxtData("selected-sales-event")
    const { data: selectedVenue, error: venueError } = await useFetch(
        "/api/venues/selected",
    )
    const venuePhotos = computed(() =>
        (selectedVenue.value?.photos ?? []).map((photo) => ({
            ...photo,
            caption: [photo.label, photo.caption].filter(Boolean).join("\n"),
        })),
    )

    // 3. Fetch Events Schedule
    const { data: schedule, pending, error } = await useFetch("/api/events")

    if (error.value) {
        console.error("Fetch error:", error.value)
    }

    const eventJsonLd = computed(() => {
        if (!selectedEvent.value) return null
        const schema = {
            "@context": "https://schema.org",
            "@type": "Event",
            name: selectedEvent.value.name || `Yi Peng Festival ${selectedEvent.value.event_year}`,
            startDate: selectedEvent.value.starts_on,
            endDate: selectedEvent.value.ends_on,
            eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
            eventStatus: "https://schema.org/EventScheduled",
            image: ["https://yipengchiangmaifest.com/og-image.jpg"],
            description: `Experience the magic of ${selectedEvent.value.name || "Yi Peng Festival"} in Chiang Mai, Thailand.`,
            organizer: {
                "@type": "Organization",
                name: "TAKRA CO., LTD.",
                url: "https://yipengchiangmaifest.com",
            },
        }
        if (selectedVenue.value) {
            schema.location = {
                "@type": "Place",
                name: selectedVenue.value.name,
                address: {
                    "@type": "PostalAddress",
                    streetAddress: selectedVenue.value.address,
                    addressLocality: "Chiang Mai",
                    addressCountry: "TH",
                },
            }
        }
        if (activeTicket.value) {
            schema.offers = {
                "@type": "Offer",
                url: "https://yipengchiangmaifest.com/tickets",
                price: Number(activeTicket.value.price),
                priceCurrency: activeTicket.value.currency || "THB",
                availability: activeTicket.value.stock_quantity > 0
                    ? "https://schema.org/InStock"
                    : "https://schema.org/SoldOut",
            }
        }
        return JSON.stringify(schema)
    })

    useHead(() => ({
        script: eventJsonLd.value
            ? [{ type: "application/ld+json", innerHTML: eventJsonLd.value }]
            : [],
    }))

    const bookingBlocked = computed(
        () =>
            ticketPending.value || bookingMismatch.value || !!ticketError.value,
    )
    const {
        bookingTermsOpen,
        acceptedBookingTerms,
        isProcessing,
        canOpenBooking,
        openBookingTerms,
        validateAndCheckout,
        guestModalOpen,
        guestForm,
        guestError,
        submitGuestCheckout,
    } = useTicketBooking(
        () => activeTicket.value,
        () => bookingBlocked.value,
        async () => {
            await refresh()
            return ticketError.value ? null : activeTicket.value
        },
    )

    const guestEmailRules = [
        {
            required: true,
            validator: async (_rule, value) => {
                try {
                    normalizeAccountEmail(value)
                } catch {
                    return Promise.reject("Please enter a valid email address.")
                }
            },
        },
    ]
    const guestConfirmEmailRules = [
        {
            required: true,
            validator: async (_rule, value) => {
                let confirmEmail
                try {
                    confirmEmail = normalizeAccountEmail(value)
                } catch {
                    return Promise.reject("Please confirm your email address.")
                }
                let email
                try {
                    email = normalizeAccountEmail(guestForm.email)
                } catch {
                    return Promise.resolve()
                }
                if (email !== confirmEmail) {
                    return Promise.reject("Email addresses do not match.")
                }
            },
        },
    ]
</script>

<template>
    <div class="layout-wrapper">
        <section class="hero-premium">
            <img
                src="/bg-v-1.webp"
                alt="Yi Peng Festival"
                class="bg-version-1" />
            <div class="sky-elements">
                <div class="moon-giant"></div>
                <div v-for="i in 40" :key="'s' + i" class="star-blink"></div>
            </div>

            <div class="hero-inner">
                <div class="location-tag">
                    <MapPin /> CHIANG MAI, THAILAND
                </div>
                <h1 class="main-title">
                    Yi Peng <span class="gold-text">Festival</span>
                </h1>
                <p v-if="selectedEvent" class="date-range">
                    {{
                        formatEventDates(
                            selectedEvent.starts_on,
                            selectedEvent.ends_on,
                        )
                    }}
                </p>
                <p class="main-subtitle">“ The Light of Spiritual Heritage ”</p>

                <div class="hero-actions">
                    <a-button type="primary" class="btn-reserve" href="#ticket">
                        {{ activeTicket && !ticketError && activeTicket.stock_quantity > 0 ? "RESERVE NOW" : "TICKET INFO" }}
                        <ArrowRight />
                    </a-button>
                </div>
            </div>

            <div class="lantern-stream" aria-hidden="true">
                <SkyLantern v-for="i in 12" :key="i" class="floating-lantern" />
            </div>
        </section>

        <a-layout-content class="content-container">
            <section id="history" class="section-v2">
                <div class="section-header">
                    <p class="sub-label heritage-label">Our Heritage</p>
                    <h2 class="title-v2">The Legacy of Light</h2>
                </div>

                <div class="history-grid">
                    <div class="history-card main-text">
                        <p class="drop-cap">
                            Rooted in Lanna tradition, Yi Peng (Chiang Mai
                            Lantern Festival) is a time for reflection and
                            renewal. It is celebrated on the full moon of the
                            12th Thai lunar month.
                        </p>
                        <p>
                            During this "Festival of Lights," the city is
                            transformed by thousands of
                            <strong>Khom Loy</strong> (sky lanterns) drifting
                            into the night sky. For the people of Northern
                            Thailand, this is more than a spectacle. It is a
                            chance to let go of the past through
                            <em>sado khro</em> (<span lang="th"
                                >สะเดาะเคราะห์</span
                            >), a ritual for warding off misfortune.
                        </p>
                        <p>
                            As these golden orbs ascend, they carry silent
                            prayers to the
                            <strong>Phra Ket Kaew Chulamanee</strong>, the
                            sacred stupa in the highest heaven. Down on earth,
                            the flickering "Phang Pratheep" (clay lamps)
                            illuminate homes and temples, guiding the way for a
                            year of wisdom and prosperity.
                        </p>
                    </div>

                    <div class="history-stat">
                        <div class="stat-item">
                            <div class="stat-visual">
                                <span class="num">700+</span>
                                <span class="plus">Years</span>
                            </div>
                            <span class="lab">Lanna Tradition</span>
                        </div>

                        <div class="stat-divider"></div>

                        <div class="stat-item">
                            <div class="stat-visual">
                                <span class="num">100%</span>
                                <span class="plus">Local</span>
                            </div>
                            <span class="lab craft-label"
                                >Handcrafted &amp; Eco-Friendly</span
                            >
                        </div>
                    </div>
                </div>
            </section>

            <div class="lanna-divider"></div>

            <section
                id="atmosphere"
                class="section-v2"
                tabindex="-1"
                aria-labelledby="home-gallery-title">
                <div class="container">
                    <div class="section-header text-center flex-header section-header--with-action">
                        <div>
                            <span class="sub-label">ATMOSPHERE</span>
                            <h2 id="home-gallery-title" class="title-v2">
                                Event Gallery
                                <span v-if="galleryYear">{{
                                    galleryYear
                                }}</span>
                            </h2>
                        </div>
                        <NuxtLink :to="galleryLink" class="view-all-link">
                            VIEW ALL <LayoutGrid />
                        </NuxtLink>
                    </div>

                    <div v-if="galleryPending" class="text-center py-20">
                        <a-spin size="large" tip="Loading Gallery..." />
                    </div>

                    <PublicGalleryPhotos
                        v-else-if="galleryPhotos.length"
                        :photos="galleryPhotos"
                        square />

                    <div v-else class="text-center py-10">
                        <a-empty description="No atmosphere photos yet." />
                    </div>
                </div>
            </section>

            <div class="lanna-divider"></div>

            <section
                id="schedule"
                class="section-v2"
                tabindex="-1"
                aria-labelledby="home-schedule-title">
                <div class="section-header text-center">
                    <span class="sub-label">EVENT PROGRAM</span>
                    <h2 id="home-schedule-title" class="title-v2">
                        Evening Itinerary
                    </h2>
                </div>

                <div v-if="pending" class="text-center">
                    <a-spin size="large" />
                </div>

                <div v-else class="timeline-container">
                    <div
                        v-for="(item, idx) in schedule"
                        :key="idx"
                        class="timeline-item">
                        <div class="time-box">{{ item.event_time }}</div>
                        <div class="event-content">
                            <h3>{{ item.title }}</h3>
                            <p>{{ item.description }}</p>
                        </div>
                    </div>

                    <div
                        v-if="!schedule || schedule.length === 0"
                        class="text-center">
                        <p>Stay tuned! Schedule will be updated soon.</p>
                    </div>
                </div>
            </section>

            <div v-if="activeTicket" class="lanna-divider"></div>
            <section
                v-if="activeTicket && !ticketError"
                id="ticket"
                class="section-v2"
                tabindex="-1"
                aria-label="Tickets">
                <div class="section-header flex-header ticket-section-header section-header--with-action">
                    <div>
                        <span class="sub-label">ADMISSION</span>
                        <h2 class="title-v2">Your Golden Passage</h2>
                    </div>
                    <NuxtLink
                        :to="{
                            path: '/tickets',
                            query: {
                                id: String(activeTicket.id),
                                edition: String(activeTicket.event_edition_id),
                            },
                        }"
                        class="view-all-link">
                        VIEW DETAIL <Eye />
                    </NuxtLink>
                </div>

                <div class="ticket-artistic-wrap">
                    <ticket-example
                        v-if="!ticketPending && activeTicket"
                        :key="activeTicket.id"
                        :data="activeTicket" />
                    <div v-else-if="ticketPending">
                        <a-skeleton active />
                    </div>

                    <TicketOffer
                        :price="activeTicket.price"
                        :currency="activeTicket.currency"
                        :stock="activeTicket.stock_quantity"
                        action-label="BUY TICKET"
                        :loading="isProcessing"
                        :disabled="isProcessing || !canOpenBooking"
                        secure
                        @action="openBookingTerms">
                        <a-alert
                            v-if="bookingMismatch"
                            type="warning"
                            show-icon
                            message="The requested ticket is no longer available. Review the current ticket before booking.">
                            <template #action
                                ><NuxtLink to="/#ticket"
                                    >View current offer</NuxtLink
                                ></template
                            >
                        </a-alert>
                    </TicketOffer>
                </div>
            </section>
            <section
                v-else
                id="ticket"
                class="section-v2"
                tabindex="-1"
                aria-labelledby="home-tickets-title">
                <div class="ticket-status-card">
                    <span class="sub-label">ADMISSION</span>
                    <div role="status">
                        <h2 id="home-tickets-title">
                            <template v-if="ticketError">We couldn’t load ticket information</template>
                            <template v-else-if="ticketPending">Loading ticket information…</template>
                            <template v-else-if="hasBookingTarget">The requested ticket is no longer available for booking</template>
                            <template v-else>Tickets are not on sale yet</template>
                        </h2>
                        <p v-if="ticketError">Please try again or contact support if the problem continues.</p>
                        <p v-else-if="!ticketPending && !hasBookingTarget">Check back here for ticket updates.</p>
                    </div>
                    <a-button v-if="ticketError" class="home-outline-button"
                        :loading="ticketPending" @click="refresh()">Try again</a-button>
                </div>
            </section>

            <TicketBookingTerms
                v-model:open="bookingTermsOpen"
                v-model:accepted="acceptedBookingTerms"
                :busy="isProcessing || ticketPending"
                :blocked="bookingBlocked"
                @confirm="validateAndCheckout" />

            <div class="lanna-divider"></div>

            <section
                v-if="selectedVenue && !venueError"
                id="venue"
                class="section-v2"
                tabindex="-1"
                aria-labelledby="home-venue-title">
                <div class="section-header text-center">
                    <span class="sub-label">THE VENUE</span>
                    <h2 id="home-venue-title" class="title-v2">
                        {{ selectedVenue.name }}
                    </h2>
                </div>

                <div class="venue-container">
                    <div class="venue-info-card">
                        <div class="venue-detail">
                            <MapPin class="v-icon" />
                            <div>
                                <h4>Location</h4>
                                <p class="venue-configured-text">
                                    {{ selectedVenue.address }}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div class="map-wrapper">
                        <iframe
                            v-if="allows('maps')"
                            :src="selectedVenue.map_embed_url"
                            :title="`Map: ${selectedVenue.name}`"
                            referrerpolicy="no-referrer"
                            width="100%"
                            height="450"
                            style="border: 0"
                            allowfullscreen=""
                            loading="lazy"></iframe>
                        <div v-else class="map-consent-placeholder">
                            <p>
                                The embedded Google map is off. You can still
                                use the venue address above.
                            </p>
                            <a-button class="home-outline-button" @click="openCookieSettings"
                                >Cookie settings</a-button
                            >
                        </div>
                    </div>
                    <div class="venue-info-card venue-atmosphere-card">
                        <div class="venue-detail">
                            <div>
                                <h4>Atmosphere</h4>
                                <p class="venue-configured-text">
                                    {{ selectedVenue.atmosphere }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
                <div v-if="venuePhotos.length" class="venue-route-photos">
                    <h3>Directions &amp; Zone Maps</h3>
                    <PublicGalleryPhotos
                        :photos="venuePhotos"
                        viewer-title="Directions &amp; Zone Maps"
                        square />
                </div>
            </section>
            <section
                v-else
                id="venue"
                class="section-v2"
                tabindex="-1"
                aria-labelledby="home-venue-title">
                <div class="section-header text-center">
                    <span class="sub-label">THE VENUE</span>
                    <h2 id="home-venue-title" class="title-v2">Location</h2>
                    <p class="section-status">
                        {{
                            venueError
                                ? "Venue information is temporarily unavailable."
                                : "Venue details are not available yet."
                        }}
                    </p>
                </div>
            </section>

            <div class="lanna-divider"></div>

            <section
                id="articles"
                class="section-v2"
                tabindex="-1"
                aria-labelledby="home-articles-title">
                <div class="container">
                    <div
                        class="section-header text-center flex-header section-header--with-action"
                        style="margin-bottom: 40px">
                        <div>
                            <span class="sub-label">INSIGHTS</span>
                            <h2 id="home-articles-title" class="title-v2">
                                Lanna Chronicles
                            </h2>
                        </div>
                        <NuxtLink to="/articles" class="view-all-link">
                            VIEW ALL <LayoutGrid />
                        </NuxtLink>
                    </div>

                    <div v-if="articlesPending" class="text-center py-10">
                        <a-spin size="large" />
                    </div>

                    <div v-else-if="articlesError" class="text-center py-10" role="alert">
                        <a-empty description="Couldn’t load articles." />
                    </div>

                    <div v-else-if="articles?.length" class="article-grid">
                        <a-row :gutter="[24, 24]">
                            <a-col
                                v-for="article in articles"
                                :key="article.id"
                                :xs="24"
                                :sm="12"
                                :lg="8">
                                <NuxtLink
                                    :to="`/articles/${article.id}`"
                                    class="article-card-link">
                                    <div class="article-modern-card">
                                        <div class="card-image">
                                            <img
                                                :src="
                                                    article.images?.[0]
                                                        ?.image_url ||
                                                    '/images/placeholder-lanna.jpg'
                                                "
                                                :alt="article.title" />
                                            <div class="card-date">
                                                <Calendar />
                                                {{
                                                    dayjs(
                                                        article.created_at,
                                                    ).format("DD MMM YYYY")
                                                }}
                                            </div>
                                        </div>

                                        <div class="card-content">
                                            <div class="category-info">
                                                <BookOpen /> ARTICLE
                                            </div>
                                            <h3 class="card-title">
                                                {{ article.title }}
                                            </h3>
                                            <p class="card-excerpt">
                                                {{
                                                    article.meta_description ||
                                                    "Explore the profound beauty and traditions of Lanna culture..."
                                                }}
                                            </p>
                                            <div class="card-footer">
                                                <span class="read-more"
                                                    >READ STORY</span
                                                >
                                                <ChevronRight
                                                    class="arrow-icon" />
                                            </div>
                                        </div>
                                    </div>
                                </NuxtLink>
                            </a-col>
                        </a-row>
                    </div>
                    <div v-else class="text-center py-10">
                        <a-empty description="No articles published yet." />
                    </div>
                </div>
            </section>
        </a-layout-content>

        <footer class="footer-modern"></footer>

        <AnnouncementModal />

        <a-modal
            v-model:open="guestModalOpen"
            title="Enter Your Email to Continue"
            centered
            :footer="null"
            :width="440"
            wrap-class-name="lanna-guest-modal">
            <p class="guest-modal-desc">
                No account required. We will send your E-Ticket directly to this
                email after payment.
            </p>
            <a-alert
                v-if="guestError"
                type="error"
                show-icon
                :message="guestError"
                class="guest-modal-alert" />
            <a-form
                :model="guestForm"
                layout="vertical"
                @finish="submitGuestCheckout">
                <a-form-item
                    label="Email Address"
                    name="email"
                    :rules="guestEmailRules">
                    <a-input
                        v-model:value="guestForm.email"
                        type="email"
                        size="large"
                        placeholder="you@example.com"
                        autocomplete="email" />
                </a-form-item>
                <a-form-item
                    label="Confirm Email Address"
                    name="confirmEmail"
                    :dependencies="['email']"
                    :rules="guestConfirmEmailRules">
                    <a-input
                        v-model:value="guestForm.confirmEmail"
                        type="email"
                        size="large"
                        placeholder="Re-enter your email"
                        autocomplete="email" />
                </a-form-item>
                <a-button
                    type="primary"
                    html-type="submit"
                    block
                    size="large"
                    :loading="isProcessing"
                    class="guest-submit-btn">
                    CONTINUE TO CHECKOUT
                </a-button>
            </a-form>
            <p class="guest-login-hint">
                Already have an account?
                <NuxtLink to="/login">Sign in</NuxtLink>
            </p>
        </a-modal>
    </div>
</template>

<style lang="scss" scoped>
    @use "sass:math";
    .admission-event-details {
        margin: 16px auto 0;
        color: #e2e8f0;
        line-height: 1.7;
        max-width: 720px;
    }
    .venue-configured-text {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    .venue-route-photos {
        margin-top: 30px;

        h3 {
            color: $color-soft-amber;
        }
    }

    .ticket-perks {
        margin-top: 25px;
        padding-top: 15px;
        border-top: 1px solid rgba($color-gold, 0.15);
        display: flex;
        flex-wrap: wrap;
        gap: 15px;

        .perk-item {
            font-size: 0.85rem;
            color: rgba(255, 255, 255, 0.7);
            display: flex;
            align-items: center;
            gap: 8px;

            .lucide {
                color: $color-gold;
            }
        }
    }

    .venue-container {
        display: flex;
        flex-direction: column;
        gap: 24px;

        .venue-info-card {
            background: rgba(255, 255, 255, 0.03);
            padding: 32px 40px;
            border-radius: 24px;
            border: 1px solid rgba($color-gold, 0.1);

            .venue-detail {
                display: flex;
                gap: 20px;
                align-items: flex-start;

                > div {
                    min-width: 0;
                }

                .v-icon {
                    box-sizing: content-box;
                    width: 1.5rem;
                    height: 1.5rem;
                    color: $color-gold;
                    background: rgba($color-gold, 0.1);
                    padding: 12px;
                    border-radius: 12px;
                    flex-shrink: 0;
                }

                h4 {
                    color: #fff;
                    margin-bottom: 8px;
                    font-weight: 600;
                }
                p {
                    color: rgba(255, 255, 255, 0.6);
                    margin: 0;
                    line-height: 1.6;
                }
            }
        }

        .map-wrapper {
            border-radius: 24px;
            overflow: hidden;
            border: 1px solid rgba($color-gold, 0.2);
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
            iframe {
                display: block;
            }
            .map-consent-placeholder {
                padding: 24px;
                text-align: center;
                color: #e2e8f0;
            }
        }
    }

    .ticket-status-card {
        padding: clamp(24px, 5vw, 48px);
        text-align: center;
        background: $color-deep-bg;
        border: 1px solid rgba($color-gold, 0.3);
        border-radius: 24px;

        h2 {
            color: $color-soft-amber;
            font-size: clamp(1.35rem, 3vw, 2rem);
            margin: 8px 0 0;
        }

        p {
            color: #e2e8f0;
            margin: 8px 0 0;
        }

        .home-outline-button { margin-top: 16px; }
    }

    .home-outline-button.ant-btn {
        min-height: 44px;
        background: $color-night-blue;
        border-color: $color-gold;
        color: $color-soft-amber;

        &:not(:disabled):is(:hover, :active) {
            background: $color-gold;
            border-color: $color-gold;
            color: $color-deep-bg;
        }

        &:focus-visible {
            outline: 2px solid $color-gold;
            outline-offset: 3px;
        }
    }

    .lanna-divider {
        height: 40px;
        width: 100%;
        margin: 20px 0;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;

        &::before {
            content: "";
            position: absolute;
            width: 100%;
            height: 1px;
            background: linear-gradient(
                90deg,
                transparent,
                $color-gold,
                transparent
            );
            opacity: 0.3;
        }

        &::after {
            content: "✦ ✦ ✦";
            color: $color-gold;
            background: $color-night-blue;
            padding: 0 30px;
            letter-spacing: 15px;
            font-size: 1.2rem;
            z-index: 2;
            opacity: 0.8;
        }
    }

    .flex-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
    }

    .view-all-link {
        color: $color-gold;
        font-weight: 700;
        letter-spacing: 2px;
        font-size: 0.85rem;
        margin-bottom: 65px;
        border-bottom: 1px solid transparent;
        transition: 0.3s;
        display: flex;
        align-items: center;
        gap: 10px;
        &:hover {
            border-color: $color-gold;
            gap: 15px;
        }
        @media (max-width: 768px) {
            margin-bottom: 16px;
        }
    }

    .layout-wrapper {
        background: $color-night-blue;
        color: #fff;
        min-height: 100vh;
        overflow-x: hidden;
    }

    .content-container {
        max-width: 1100px;
        margin: 0 auto;
        padding: 0 24px;
        position: relative;
        z-index: 20;
    }

    .hero-premium {
        height: 100vh;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: radial-gradient(
            circle at 50% 100%,
            $color-deep-purple 0%,
            $color-night-blue 100%
        );

        .hero-inner {
            z-index: 30;
            text-align: center;
            padding: 0 20px;
        }

        &::after {
            content: "";
            position: absolute;
            inset: 0;
            z-index: 5;
            pointer-events: none;
            background: linear-gradient(
                to bottom,
                rgba($color-night-blue, 0.08) 0%,
                rgba($color-night-blue, 0.24) 50%,
                rgba($color-night-blue, 0.45) 100%
            );
        }

        .date-range {
            margin: 14px auto 0;
            color: $color-soft-amber;
            font-size: 1rem;
            font-weight: 600;
            letter-spacing: 2.5px;
            text-shadow: 0 2px 10px rgba(0, 0, 0, 0.65);
        }

        .location-tag {
            color: $color-gold;
            letter-spacing: 4px;
            font-size: 0.9rem;
            margin-bottom: 1.5rem;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
            text-transform: uppercase;
        }

        .main-title {
            font-family: "Playfair Display", serif;
            font-size: clamp(3.5rem, 12vw, 7rem);
            line-height: 0.9;
            margin: 0;
            font-weight: 800;
            color: $color-gold;
            text-shadow:
                0 4px 12px rgba(0, 0, 0, 0.6),
                0 2px 4px rgba(0, 0, 0, 0.8);
        }

        .gold-text {
            font-style: italic;
            color: white;
        }
        .main-subtitle {
            font-size: 1.2rem;
            color: $color-soft-amber;
            margin: 30px 0;
            letter-spacing: 3px;
            font-weight: 300;
        }
        .date-range {
            font-size: 1rem;
            color: rgba(255, 255, 255, 0.8);
            margin-top: 1.2rem;
            font-weight: 200;
        }
    }

    .sky-elements {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 1;
    }
    .moon-giant {
        position: absolute;
        top: -80px;
        right: -80px;
        width: min(300px, 80vw);
        height: min(300px, 80vw);
        background: radial-gradient(
            circle at 35% 35%,
            #fff 0%,
            $color-soft-amber 30%,
            rgba($color-gold, 0.8) 100%
        );
        border-radius: 50%;
        box-shadow:
            0 0 120px rgba($color-gold, 0.3),
            inset -20px -20px 60px rgba(0, 0, 0, 0.1);
        opacity: 1;
        filter: blur(0.8px);
    }

    .star-blink {
        position: absolute;
        background: #fff;
        border-radius: 50%;
        animation: blink math.random(3000) + 2000ms infinite ease-in-out;
        @for $i from 1 through 40 {
            &:nth-child(#{$i}) {
                $size: math.random(3) + 1px;
                width: $size;
                height: $size;
                top: math.random(100) * 1%;
                left: math.random(100) * 1%;
                animation-delay: math.random(5000) * 1ms;
                opacity: math.div(math.random(10), 10);
            }
        }
    }

    .lantern-stream {
        position: absolute;
        width: 100%;
        height: 100%;
        top: 0;
        left: 0;
        pointer-events: none;
        z-index: 10;
    }
    .floating-lantern {
        position: absolute;
        bottom: -100px;
        width: clamp(1.625rem, 6vw, 3.125rem);
        opacity: 0;
        animation: lanternFloat 22s linear infinite;

        @media (prefers-reduced-motion: reduce) {
            bottom: var(--lantern-rest-height);
            opacity: 0.65;
            animation: none;
        }

        @for $i from 1 through 12 {
            &:nth-child(#{$i}) {
                --lantern-glow-delay: #{-100s * ($i - 1)};
                --lantern-rest-height: #{15% + math.random(65) * 1%};
                left: math.random(95) * 1%;
                animation-delay: math.random(25) * 1s;
                animation-duration: 18s + math.random(10) * 1s;
            }
        }
    }

    .section-v2 {
        padding: 120px 0;
    }
    .section-v2[tabindex="-1"] {
        scroll-margin-top: 82px;

        @media (min-width: 768px) {
            scroll-margin-top: 92px;
        }
    }
    .section-status {
        color: #cbd5e1;
        margin-bottom: 0;
    }
    .sub-label {
        color: $color-gold;
        font-weight: 600;
        letter-spacing: 4px;
        font-size: 0.85rem;
        display: block;
    }
    .heritage-label {
        color: #b58a3d;
        font-size: 0.75rem;
        letter-spacing: 0.25em;
        text-transform: uppercase;
        margin: 0;
    }
    .title-v2 {
        font-family: "Playfair Display", serif;
        font-size: clamp(2.5rem, 5vw, 3.5rem);
        color: #fff;
        margin: 15px 0 60px;
        @media (max-width: 768px) {
            margin-bottom: 16px;
        }
    }

    .history-grid {
        display: grid;
        grid-template-columns: 1.4fr 1fr;
        gap: 60px;
        align-items: center;
        .main-text {
            font-size: 1.15rem;
            line-height: 1.9;
            color: rgba(255, 255, 255, 0.85);
            .drop-cap::first-letter {
                float: left;
                font-size: 4.5rem;
                line-height: 0.8;
                margin-right: 0.03em;
                color: $color-gold;
                font-family: "Playfair Display", serif;
                font-weight: 700;
            }
        }
        .stat-item {
            border-left: 3px solid $color-gold;
            padding: 10px 0 10px 30px;
            .num {
                display: block;
                font-size: 4rem;
                font-weight: 800;
                color: $color-gold;
                line-height: 1;
            }
            .lab {
                color: $color-soft-amber;
                font-size: 1rem;
                letter-spacing: 2px;
                text-transform: uppercase;
            }
            .craft-label {
                font-weight: 700;
            }
        }
    }

    .timeline-container {
        display: grid;
        gap: 24px;
        .timeline-item {
            display: flex;
            gap: 40px;
            background: rgba(255, 255, 255, 0.03);
            padding: 35px;
            border-radius: 20px;
            border: 1px solid rgba($color-gold, 0.1);
            transition: all 0.4s cubic-bezier(0.165, 0.84, 0.44, 1);
            &:hover {
                background: rgba($color-gold, 0.07);
                transform: translateX(15px);
                border-color: rgba($color-gold, 0.3);
            }
            .time-box {
                min-width: 120px;
                color: $color-gold;
                font-weight: 700;
                font-size: 1.3rem;
                font-family: "Playfair Display", serif;
            }
            .event-content {
                h3 {
                    color: #fff;
                    margin: 0 0 10px;
                    font-size: 1.5rem;
                    font-weight: 600;
                }
                p {
                    margin: 0;
                    color: rgba(255, 255, 255, 0.6);
                    font-size: 1rem;
                }
            }
        }
    }

    .ticket-card-v2 {
        position: relative;
        display: flex;
        max-width: 800px;
        height: 360px;
        margin: 0 auto;
        background: #0a0a0a;
        border: 1px solid rgba($color-gold, 0.4);
        border-radius: 8px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
        &::before {
            position: absolute;
            content: "";
            width: 100%;
            height: 100%;
            left: 0;
            top: 0;
            background:
                linear-gradient(rgba(255, 255, 255, 0.5), rgba(0, 0, 0, 0.2)),
                url("../assets/images/bg-ticket.png");
            background-position: center;
            background-size: cover;
            background-repeat: no-repeat;
            opacity: 30%;
        }
        .ticket-left {
            padding: 40px;
            flex-grow: 1;
            border-right: 2px dashed rgba($color-gold, 0.2);
            position: relative;
            &::before,
            &::after {
                content: "";
                position: absolute;
                right: -11px;
                width: 20px;
                height: 20px;
                background: $color-night-blue;
                border-radius: 50%;
                z-index: 5;
            }
            &::before {
                top: -11px;
            }
            &::after {
                bottom: -11px;
            }
        }
        .ticket-brand {
            font-size: 0.75rem;
            letter-spacing: 6px;
            color: $color-gold;
            font-weight: 700;
            margin-bottom: 25px;
        }
        .ticket-type {
            font-size: 2.2rem;
            margin: 10px 0;
            font-family: "Playfair Display", serif;
            color: #fff;
        }
        .detail-row {
            display: flex;
            gap: 40px;
            margin-top: 30px;
            label {
                display: block;
                font-size: 0.65rem;
                color: $color-gold;
                letter-spacing: 2px;
                margin-bottom: 5px;
            }
            span {
                font-size: 1rem;
                font-weight: 500;
            }
        }
        .ticket-footer {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            margin-top: 40px;
            .price {
                font-size: 1.8rem;
                font-weight: 800;
                color: $color-gold;
            }
            .serial {
                font-size: 0.7rem;
                opacity: 0.4;
                font-family: monospace;
            }
        }
        .ticket-right {
            padding: 40px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba($color-gold, 0.02);
            min-width: 200px;
            .qr-zone {
                text-align: center;
                p {
                    font-size: 0.6rem;
                    margin-top: 15px;
                    color: $color-gold;
                    letter-spacing: 2px;
                    font-weight: 700;
                }
            }
        }
        @media (max-width: 768px) {
            flex-direction: column;
            height: auto;
            max-width: 100%;
            .ticket-left {
                border-right: none;
                border-bottom: 2px dashed rgba($color-gold, 0.2);
                padding: 30px 24px;

                &::before,
                &::after {
                    right: auto;
                    bottom: -11px;
                    left: -11px;
                }
                &::after {
                    left: auto;
                    right: -11px;
                }
            }

            .ticket-type {
                font-size: 1.8rem;
            }

            .detail-row {
                gap: 20px;
                flex-wrap: wrap;
            }

            .ticket-right {
                padding: 30px;
                min-width: 100%;
                background: rgba($color-gold, 0.05);
            }

            .ticket-footer {
                margin-top: 30px;
                .price {
                    font-size: 1.5rem;
                }
            }
        }
    }

    @keyframes blink {
        0%,
        100% {
            opacity: 0.3;
            transform: scale(1);
        }
        50% {
            opacity: 1;
            transform: scale(1.2);
        }
    }
    @keyframes lanternFloat {
        0% {
            transform: translateY(0) rotate(0deg);
            opacity: 0;
        }
        10% {
            opacity: 0.8;
        }
        90% {
            opacity: 0.8;
        }
        100% {
            transform: translateY(-130vh) rotate(20deg);
            opacity: 0;
        }
    }
    .hero-actions {
        display: flex;
        justify-content: center;
    }
    .btn-reserve {
        position: relative;
        overflow: hidden;
        isolation: isolate;
        background: $color-gold !important;
        border: 1px solid $color-gold !important;
        color: $color-night-blue !important;
        height: 54px !important;
        padding: 0 36px !important;
        letter-spacing: 2px;
        font-weight: 800;
        border-radius: 999px !important;
        box-shadow: 0 10px 28px rgba($color-gold, 0.28);
        transition: all 0.25s ease !important;
        width: auto;
        min-width: 230px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        @media (prefers-reduced-motion: no-preference) {
            &::after {
                content: "";
                position: absolute;
                inset: 0;
                z-index: -1;
                pointer-events: none;
                background: linear-gradient(
                    110deg,
                    transparent 30%,
                    rgba(255, 255, 255, 0.38) 50%,
                    transparent 70%
                );
                animation: reserve-button-shine 5s ease-in-out infinite;
            }
        }
        &:hover {
            background: $color-soft-amber !important;
            border-color: $color-soft-amber !important;
            color: $color-night-blue !important;
            transform: translateY(-2px);
            box-shadow: 0 14px 32px rgba($color-gold, 0.4);
        }
        &:focus-visible {
            outline: 3px solid #fff;
            outline-offset: 3px;
            box-shadow:
                0 0 0 3px $color-night-blue,
                0 0 0 8px $color-night-blue;
        }
    }

    @keyframes reserve-button-shine {
        0% {
            transform: translateX(-100%);
        }
        55%,
        100% {
            transform: translateX(100%);
        }
    }

    .footer-modern {
        background: #050505;
        padding: 80px 24px 30px;
        margin-top: 100px;
        .footer-grid {
            max-width: 1100px;
            margin: 0 auto 60px;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
        }
        .brand-side h3 {
            color: $color-gold;
            letter-spacing: 4px;
            font-size: 1.5rem;
            margin-bottom: 15px;
        }
        .brand-side p {
            opacity: 0.5;
            max-width: 300px;
            font-size: 0.9rem;
        }
        .contact-side p {
            margin-bottom: 10px;
            font-size: 0.95rem;
            display: flex;
            align-items: center;
            gap: 10px;
            color: rgba(255, 255, 255, 0.7);
        }
        .footer-bottom {
            text-align: center;
            border-top: 1px solid rgba(255, 255, 255, 0.05);
            padding-top: 30px;
            font-size: 0.75rem;
            letter-spacing: 1px;
            opacity: 0.3;
        }
    }

    @media (max-width: 768px) {
        .section-v2 {
            padding: 56px 0;
        }
        .lanna-divider {
            height: 28px;
            margin: 8px 0;
            &::after {
                padding: 0 18px;
                letter-spacing: 10px;
                font-size: 0.95rem;
            }
        }
        .title-v2 {
            font-size: clamp(1.85rem, 7.5vw, 2.5rem);
            margin: 8px 0 24px;
        }
        .content-container {
            padding: 0 16px;
        }
        .venue-container {
            gap: 16px;
        }
        .venue-container .venue-info-card {
            padding: 20px 18px;
            border-radius: 18px;
            .venue-detail {
                gap: 14px;
            }
        }
        .history-grid {
            grid-template-columns: 1fr;
            gap: 28px;
            .main-text {
                font-size: 1rem;
                line-height: 1.75;
            }
            .history-stat {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 16px;
            }
            .stat-divider {
                display: none;
            }
            .stat-item {
                border-left-width: 2px;
                padding: 4px 0 4px 14px;
                .num {
                    font-size: 2.25rem;
                }
                .plus {
                    font-size: 0.85rem;
                }
                .lab {
                    font-size: 0.72rem;
                    letter-spacing: 1px;
                }
            }
        }
        .ticket-card-v2 {
            flex-direction: column;
            .ticket-left {
                border-right: none;
                border-bottom: 2px dashed rgba($color-gold, 0.2);
            }
        }
        .timeline-container {
            position: relative;
            gap: 0;
            padding-left: 22px;
            margin-left: 6px;
            border-left: 2px solid rgba($color-gold, 0.28);

            .timeline-item {
                position: relative;
                flex-direction: column;
                gap: 4px;
                padding: 0 0 22px;
                background: transparent;
                border: none;
                border-radius: 0;

                &:last-child {
                    padding-bottom: 0;
                }

                &:hover {
                    background: transparent;
                    transform: none;
                }

                &::before {
                    content: "";
                    position: absolute;
                    left: -29px;
                    top: 6px;
                    width: 12px;
                    height: 12px;
                    border-radius: 50%;
                    background: $color-gold;
                    box-shadow: 0 0 0 4px $color-night-blue;
                }

                .time-box {
                    min-width: 0;
                    font-size: 0.9rem;
                    letter-spacing: 0.5px;
                }

                .event-content {
                    h3 {
                        font-size: 1.15rem;
                        margin: 0 0 4px;
                    }
                    p {
                        font-size: 0.9rem;
                        line-height: 1.5;
                    }
                }
            }
        }
        .article-grid {
            padding: 0;
        }
        .article-modern-card {
            border-radius: 16px;
            .card-image {
                height: 185px;
            }
            .card-content {
                padding: 20px;
                .card-title {
                    font-size: 1.25rem;
                    margin-bottom: 10px;
                }
                .card-excerpt {
                    font-size: 0.88rem;
                    margin-bottom: 16px;
                }
                .card-footer {
                    padding-top: 14px;
                }
            }
        }
        .footer-grid {
            flex-direction: column;
            gap: 40px;
        }
    }

    /* Article Section Custom Style */
    .article-grid {
        padding: 0 20px;
    }

    .article-modern-card {
        background: rgba(255, 255, 255, 0.02);
        border: 1px solid rgba($color-gold, 0.15);
        border-radius: 20px;
        overflow: hidden;
        height: 100%;
        display: flex;
        flex-direction: column;
        transition: all 0.4s cubic-bezier(0.165, 0.84, 0.44, 1);

        &:hover {
            border-color: $color-gold;
            transform: translateY(-10px);
            background: rgba($color-gold, 0.05);
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
            .card-image img {
                transform: scale(1.1);
            }
            .arrow-icon {
                transform: translateX(5px);
            }
        }

        .card-image {
            position: relative;
            height: 240px;
            overflow: hidden;
            img {
                width: 100%;
                height: 100%;
                object-fit: cover;
                transition: transform 0.6s ease;
            }
            .card-date {
                position: absolute;
                bottom: 15px;
                left: 15px;
                background: rgba($color-night-blue, 0.8);
                color: $color-gold;
                padding: 5px 12px;
                border-radius: 6px;
                font-size: 0.75rem;
                backdrop-filter: blur(4px);
                border: 1px solid rgba($color-gold, 0.2);
            }
        }

        .card-content {
            padding: 28px;
            flex-grow: 1;
            display: flex;
            flex-direction: column;

            .category-info {
                color: $color-gold;
                font-size: 0.7rem;
                letter-spacing: 2px;
                margin-bottom: 12px;
                font-weight: 600;
            }

            .card-title {
                font-family: "Playfair Display", serif;
                font-size: 1.5rem;
                color: #fff;
                margin-bottom: 15px;
                line-height: 1.4;
                display: -webkit-box;
                -webkit-line-clamp: 3;
                -webkit-box-orient: vertical;
                overflow: hidden;
            }

            .card-excerpt {
                color: rgba(255, 255, 255, 0.5);
                font-size: 0.95rem;
                line-height: 1.7;
                margin-bottom: 25px;
                flex-grow: 1;
                display: -webkit-box;
                line-clamp: 3;
                -webkit-box-orient: vertical;
                overflow: hidden;
            }

            .card-footer {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding-top: 20px;
                border-top: 1px solid rgba($color-gold, 0.1);
                color: $color-gold;
                font-weight: 700;
                font-size: 0.8rem;
                letter-spacing: 1.5px;
                .arrow-icon {
                    transition: transform 0.3s ease;
                }
            }
        }
    }

    .article-modern-card:hover {
        transform: translateY(-10px);
        box-shadow: 0 12px 24px rgba(212, 175, 55, 0.15); /* เงาสีทอง */
    }

    .article-image-wrapper {
        position: relative;
        height: 200px;
        overflow: hidden;
    }

    .article-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    .article-date-tag {
        position: absolute;
        bottom: 10px;
        left: 10px;
        background: rgba(0, 0, 0, 0.6);
        color: #fff;
        padding: 4px 10px;
        border-radius: 4px;
        font-size: 12px;
        backdrop-filter: blur(4px);
    }

    .article-title-text {
        font-size: 18px;
        font-weight: 600;
        color: #2c3e50;
        margin-bottom: 8px;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

    .article-excerpt {
        font-size: 14px;
        color: #666;
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
        line-height: 1.6;
    }

    .article-card-link {
        text-decoration: none;
    }

    /* ปรับ View All Link ให้เหมือน Gallery */
    .view-all-link {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #d4af37;
        font-weight: 600;
        text-decoration: none;
        transition: color 0.3s;
        align-self: flex-end;
    }

    .view-all-link:hover {
        color: #b8952d;
    }

    .ticket-section-header {
        gap: 16px;
        flex-wrap: wrap;
    }
    .ticket-section-header .view-all-link:focus-visible {
        outline: 2px solid $color-gold;
        outline-offset: 4px;
    }

    @media (max-width: 768px) {
        .section-header--with-action {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            column-gap: 8px;
            row-gap: 0;
            align-items: center;
            text-align: start;

            > div {
                display: contents;
            }

            .sub-label {
                grid-area: 1 / 1 / 2 / -1;
                font-size: clamp(0.7rem, 3vw, 0.85rem);
                letter-spacing: clamp(1px, 0.6vw, 4px);
            }

            .title-v2 {
                grid-area: 2 / 1;
                margin-top: 6px;
                margin-bottom: 18px;
            }

            .view-all-link {
                grid-area: 2 / 2;
                align-self: end;
                justify-self: end;
                min-height: 36px;
                margin-top: 6px;
                margin-bottom: 20px;
                gap: 6px;
                font-size: clamp(0.7rem, 3vw, 0.8rem);
                letter-spacing: 1px;
                white-space: nowrap;

                &:focus-visible {
                    outline: 2px solid $color-gold;
                    outline-offset: 4px;
                }
            }
        }
    }

    .ticket-artistic-wrap {
        width: 100%;
        max-width: 800px;
        margin: 0 auto;
        padding: 0 10px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 20px;
        @media (max-width: 768px) {
            padding-top: 24px;
        }
    }
</style>

<style lang="scss">
    @media (prefers-reduced-motion: no-preference) {
        html:has(.hero-premium) {
            scroll-behavior: smooth;
        }
    }

    .lanna-soldout-modal {
        .ant-modal-confirm-title {
            font-weight: 800;
            font-size: 1.2rem;
        }
        .ant-modal-confirm-content {
            margin-top: 12px;
        }
    }
    .lanna-guest-modal {
        .ant-modal-content {
            background: #0f172a;
            border: 1px solid rgba(212, 175, 55, 0.35);
            border-radius: 18px;
            padding: 28px 28px 26px;
        }
        .ant-modal-header {
            background: transparent;
            border-color: rgba(212, 175, 55, 0.2);
            margin-bottom: 14px;
        }
        .ant-modal-title,
        .ant-modal-close {
            color: #d4af37;
        }
        .ant-form-item {
            margin-bottom: 22px;
        }
        .ant-form-item-label {
            padding-bottom: 8px;
        }
        .ant-form-item-label > label {
            color: rgba(255, 255, 255, 0.85);
        }
        .ant-form-item-explain-error {
            margin-top: 6px;
            font-size: 0.825rem;
            line-height: 1.4;
        }
        .guest-modal-desc {
            color: rgba(255, 255, 255, 0.72);
            margin: 0 0 24px;
            line-height: 1.6;
        }
        .guest-modal-alert {
            margin-bottom: 20px;
        }
        .guest-submit-btn {
            margin-top: 10px;
            height: 46px;
            background: #d4af37;
            border-color: #d4af37;
            color: #020617;
            font-weight: 800;
            letter-spacing: 0.5px;
            &:hover {
                background: #fff !important;
                border-color: #fff !important;
                color: #020617 !important;
            }
        }
        .guest-login-hint {
            margin: 20px 0 0;
            text-align: center;
            color: rgba(255, 255, 255, 0.65);
            font-size: 0.875rem;
            a {
                color: #d4af37;
                font-weight: 700;
            }
        }
    }
    .bg-version-1 {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        image-rendering: auto;
        z-index: 1;
    }
</style>
