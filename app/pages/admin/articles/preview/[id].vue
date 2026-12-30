<script setup>
import ArticleDetail from '../../../articles/[id].vue'

definePageMeta({ layout: 'admin' })
</script>

<template>
    <ArticleDetail admin-preview />
</template>