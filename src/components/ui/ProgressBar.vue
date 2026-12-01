<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/lib/utils'

const props = withDefaults(defineProps<{ value: number; class?: string; tone?: 'accent' | 'success' | 'warning' }>(), { tone: 'accent' })
const pct = computed(() => Math.max(0, Math.min(100, props.value)))
const color = computed(() =>
  props.tone === 'success' ? 'var(--color-success)' : props.tone === 'warning' ? 'var(--color-warning)' : 'var(--color-accent)',
)
</script>

<template>
  <div :class="cn('h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-muted)]', $props.class)" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100">
    <div class="h-full rounded-full transition-all duration-500" :style="{ width: pct + '%', background: color }" />
  </div>
</template>
