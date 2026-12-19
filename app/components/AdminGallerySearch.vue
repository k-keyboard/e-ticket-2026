<template>
    <a-input-search class="admin-gallery-search" :maxlength="200" allow-clear />
</template>

<style scoped>
.admin-gallery-search {
    --search-height: 36px;
    min-width: 0;
}

/* The global input height must not inflate Ant's padded clearable wrapper. */
.admin-gallery-search :deep(.ant-input-affix-wrapper) {
    box-sizing: border-box;
    height: var(--search-height);
    align-items: center;
    padding-block: 0;
}

.admin-gallery-search :deep(.ant-input-affix-wrapper > input.ant-input) {
    height: auto;
    min-height: 0;
    padding-block: 0;
    line-height: 22px;
}

.admin-gallery-search :deep(.ant-input-search-button) {
    height: var(--search-height);
}
</style>