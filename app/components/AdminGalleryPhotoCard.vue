<script setup>
const props = defineProps({
    photo: { type: Object, required: true },
    selected: Boolean,
    disabled: Boolean,
    attached: Boolean,
    manage: Boolean,
})
const emit = defineEmits(['select', 'edit', 'delete'])
const alt = computed(() => props.photo.caption || props.photo.original_name || `รูป #${props.photo.id}`)
</script>

<template>
    <article class="image-card" :class="{ selected: selected || attached }">
        <div class="card-top">
            <a-checkbox :checked="selected || attached" :disabled="disabled || attached"
                :aria-label="attached ? `แนบรูป #${photo.id} แล้ว` : `เลือกรูป #${photo.id}`" @change="emit('select', $event.target.checked)">
                {{ attached ? 'แนบแล้ว' : 'เลือกรูป' }}
            </a-checkbox>
            <span>#{{ photo.id }}</span>
        </div>
        <component :is="manage ? 'button' : 'div'" class="image-frame"
            v-bind="manage ? { type: 'button', 'aria-label': `ดูรูป #${photo.id}`, onClick: () => emit('edit') } : {}">
            <img :src="photo.url" :alt="alt" loading="lazy" />
        </component>
        <div class="card-details">
            <a-tag v-if="manage" :color="photo.event_year ? 'blue' : 'orange'">{{ photo.event_year || 'ยังไม่ระบุปี' }}</a-tag>
            <p class="filename" :title="photo.original_name">{{ photo.original_name || 'ไม่มีชื่อไฟล์เดิม' }}</p>
            <p class="image-caption" :title="photo.caption">{{ photo.caption || 'ยังไม่มีคำบรรยาย' }}</p>
            <a-space v-if="manage">
                <a-button size="small" @click="emit('edit')">ดู / แก้ไข</a-button>
                <a-button size="small" danger :disabled="disabled" @click="emit('delete')">ลบ</a-button>
            </a-space>
        </div>
    </article>
</template>

<style scoped lang="scss">
.image-card { min-width: 0; border: 1px solid #eee; border-radius: 8px; overflow: hidden; &.selected { border-color: #1677ff; box-shadow: 0 0 0 1px #1677ff; } }
.card-top { padding: 8px; display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #666; }
.image-frame { display: block; border: 0; padding: 0; width: 100%; background: #f5f5f5; aspect-ratio: 1; img { width: 100%; height: 100%; object-fit: cover; } }
button.image-frame { cursor: pointer; &:focus-visible { outline: 3px solid #1677ff; outline-offset: -3px; } }
.card-details { padding: 10px; }
.filename { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #777; margin: 8px 0; font-size: 12px; }
.image-caption { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; min-height: 40px; white-space: pre-wrap; font-size: 13px; }
</style>