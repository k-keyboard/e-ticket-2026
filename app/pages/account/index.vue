<script setup>
definePageMeta({ middleware: 'auth-user' })
useHead({ title: 'ข้อมูลส่วนตัว | Lanna' })
</script>
<template><main class="account-page"><AccountSettings /></main></template>
<style scoped>.account-page { background: #f5f7fa; min-height: 80vh; padding: 100px 0 40px; }</style>