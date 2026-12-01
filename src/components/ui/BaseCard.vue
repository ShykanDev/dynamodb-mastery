<script setup lang="ts">
import { cn } from '@/lib/utils'

withDefaults(defineProps<{ class?: string; glass?: boolean; hover?: boolean }>(), { glass: true, hover: false })
</script>

<template>
  <div
    :class="
      cn(
        'rounded-2xl border p-5',
        glass ? 'glass' : 'bg-[var(--color-surface-raised)] border-[var(--color-border)]',
        hover && 'card-hover',
        $props.class,
      )
    "
  >
    <slot />
  </div>
</template>
