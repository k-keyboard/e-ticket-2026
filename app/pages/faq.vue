<script setup>
import { ArrowLeft, Search } from "lucide-vue-next"
import { faqAnswerText } from "#shared/faqAnswer"
import WebsiteMarkdown from "../components/WebsiteMarkdown"
const searchInput = ref(null)
const goBack = () => useRouter().push("/")
const handleSearch = () => searchInput.value?.focus()

const { data: faqs, pending, error, refresh } = await useFetch("/api/faqs")
const faqJsonLd = computed(() => {
 const list = (faqs.value || []).filter(item => item.question && item.answer)
 if (!list.length) return null
 return JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: list.map(item => ({
   "@type": "Question",
   name: item.question,
   acceptedAnswer: {
    "@type": "Answer",
    text: faqAnswerText(item.answer, item.answer_format),
   },
  })),
 })
})
useHead(() => ({
 title: "FAQ | Yi Peng Chiang Mai Fest",
 meta: [
  { name: "description", content: "Frequently asked questions about Yi Peng Festival tickets, check-in, event schedule, and venue in Chiang Mai." },
 ],
 script: faqJsonLd.value ? [{ type: "application/ld+json", innerHTML: faqJsonLd.value }] : [],
}))
const search = ref("")
const filtered = computed(() => {
 const term = search.value.trim().toLowerCase()
 return (faqs.value || []).filter(item => !term || (item.question + " " + faqAnswerText(item.answer, item.answer_format)).toLowerCase().includes(term))
})
</script>
<template>
 <main class="faq-page">
        <section class="faq-hero">
            <div class="sky-bg" aria-hidden="true">
                <div v-for="i in 20" :key="'as' + i" class="star-static"></div>
            </div>

            <div class="header-content">
                <a-button type="link" class="back-btn" @click="goBack"> <ArrowLeft /> BACK TO HOME </a-button>
                <div class="title-wrap">
                    <span class="sub-label">HELP & INFORMATION</span>
                    <h1 class="faq-title">Frequently Asked <span class="gold-text">Questions</span></h1>
                </div>

                <div class="search-wrapper">
                    <form class="lanna-search-bar" role="search" @submit.prevent="handleSearch">
                        <div class="input-inner">
                            <Search class="search-icon" />
                            <input
                                v-model="search"
                                ref="searchInput"
                                aria-label="Search frequently asked questions"
                                type="text"
                                placeholder="Search questions…"
                                class="custom-input"
                            />
                        </div>
                        <button type="submit" class="search-btn">SEARCH</button>
                    </form>
                </div>

                <div class="lanna-divider-small"></div>
            </div>
        </section>

        <div class="faq-container">
  <div v-if="pending" class="state"><a-spin /></div>
  <div v-else-if="error" class="state" role="alert"><p>Unable to load FAQs</p><a-button @click="refresh()">Try again</a-button></div>
  <p v-else-if="!filtered.length" class="state">{{ search.trim() ? "No matching questions" : "FAQs coming soon" }}</p>
  <section v-else aria-label="Questions and answers">
   <details v-for="item in filtered" :key="item.id">
    <summary>{{ item.question }}</summary>
    <WebsiteMarkdown v-if="item.answer_format === 'markdown'" class="answer answer-rich" :body="item.answer" allow-links />
    <p v-else class="answer answer-text">{{ item.answer }}</p>
   </details>
  </section>
        </div>
 </main>
</template>
<style scoped lang="scss">
@use 'sass:math';

.faq-page {
    background: $color-night-blue;
    min-height: 100vh;
    color: #fff;
    padding-bottom: 60px;
}

.faq-hero {
    padding: 120px 24px 60px;
    text-align: center;
    position: relative;
    overflow: hidden;
    background: linear-gradient(to bottom, $color-deep-purple 0%, $color-night-blue 100%);

    .header-content {
        position: relative;
        z-index: 10;
    }

    .back-btn {
        color: $color-gold;
        letter-spacing: 2px;
        font-weight: 600;
        margin-bottom: 40px;
        &:hover {
            opacity: 0.7;
            transform: translateX(-5px);
        }
    }

    .faq-title {
        font-family: 'Playfair Display', serif;
        font-size: clamp(2.5rem, 8vw, 4.5rem);
        margin: 10px 0;
        .gold-text {
            color: $color-gold;
            font-style: italic;
        }
    }
}

.search-wrapper {
    max-width: 550px;
    margin: 40px auto 0;

    .lanna-search-bar {
        display: flex;
        background: rgba(255, 255, 255, 0.05);
        backdrop-filter: blur(10px);
        border: 1px solid rgba($color-gold, 0.3);
        border-radius: 100px;
        padding: 6px;
        transition: all 0.3s ease;

        &:focus-within {
            border-color: $color-gold;
            box-shadow: 0 0 20px rgba($color-gold, 0.2);
        }

        .input-inner {
            flex: 1;
            display: flex;
            align-items: center;
            padding-left: 20px;
            .search-icon {
                color: $color-gold;
                font-size: 1.1rem;
            }
            .custom-input {
                width: 100%;
                background: transparent;
                border: none;
                padding: 10px 15px;
                color: #fff;
                outline: none;
                font-size: 1rem;
                &::placeholder {
                    color: rgba(255, 255, 255, 0.4);
                }
            }
        }

        .search-btn {
            background: $color-gold;
            color: $color-night-blue;
            border: none;
            padding: 0 30px;
            border-radius: 100px;
            font-weight: 800;
            letter-spacing: 1px;
            cursor: pointer;
            transition: all 0.3s ease;
            &:hover {
                background: #fff;
                transform: scale(1.05);
            }
        }
    }
}

.faq-container {
    max-width: 1100px;
    margin: 0 auto;
    padding: 60px 24px;
}

.sky-bg {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    .star-static {
        position: absolute;
        background: #fff;
        border-radius: 50%;
        opacity: 0.3;
        width: 2px;
        height: 2px;
        @for $i from 1 through 20 {
            &:nth-child(#{$i}) {
                top: math.random(100) * 1%;
                left: math.random(100) * 1%;
            }
        }
    }
}

.lanna-divider-small {
    width: 100px;
    height: 2px;
    background: $color-gold;
    margin: 40px auto;
    position: relative;
    &::after {
        content: '✦';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: $color-night-blue;
        padding: 0 10px;
        color: $color-gold;
    }
}

details { border: 1px solid rgba(212,175,55,.3); border-radius: 12px; margin-bottom: 16px; background: rgba(255,255,255,.03); }
summary { cursor: pointer; padding: 20px; font-weight: 600; color: #f1e2b3; white-space: pre-wrap; overflow-wrap: anywhere; }
summary:focus-visible { outline: 2px solid #d4af37; border-radius: 12px; }
.answer { overflow-wrap: anywhere; padding: 0 20px 20px; margin: 0; line-height: 1.85; }
.answer-text, .answer-rich :deep(p), .answer-rich :deep(li) { white-space: pre-wrap; }
.answer-rich :deep(ul) { padding-inline-start: 1.4em; }
.answer-rich :deep(code) { color: inherit; }
.answer-rich :deep(a) { color: inherit; text-decoration: underline; }
.answer-rich :deep(> :last-child) { margin-bottom: 0; }
.state { text-align: center; padding: 40px 0; }

.input-inner { min-width: 0; }
.custom-input { min-width: 0; }
@media (max-width: 480px) {
    .search-wrapper .lanna-search-bar .input-inner { padding-left: 10px; }
    .search-wrapper .lanna-search-bar .input-inner .custom-input { padding: 10px 8px; font-size: 0.875rem; }
    .search-wrapper .lanna-search-bar .search-btn { padding: 0 16px; font-size: 0.75rem; }
}
</style>
