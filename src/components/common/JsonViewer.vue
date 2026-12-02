<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ data: unknown; label?: string }>()

const formatted = computed(() => {
  try {
    const json = JSON.stringify(
      props.data,
      (_k, v) => {
        if (v instanceof Set) return [...v]
        if (typeof v === 'bigint') return v.toString()
        return v
      },
      2,
    )
    return json === undefined ? String(props.data) : json
  } catch {
    return String(props.data)
  }
})

function highlight(json: string): string {
  return json
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g, (match) => {
      let cls = 'text-[#f78c6c]'
      if (/^"/.test(match)) {
        if (/:$/.test(match)) cls = 'text-[#82aaff]'
        else cls = 'text-[#c3e88d]'
      } else if (/true|false/.test(match)) cls = 'text-[#f78c6c]'
      else if (/null/.test(match)) cls = 'text-[#8b95a5]'
      return `<span class="${cls}">${match}</span>`
    })
}
</script>

<template>
  <div class="relative">
    <div v-if="label" class="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">{{ label }}</div>
    <pre
      class="max-h-[420px] overflow-auto rounded-xl border border-[var(--color-border)] bg-[#0d1117] p-4 font-mono text-[13px] leading-relaxed text-[#d6deeb]"
    ><code v-html="highlight(formatted)" /></pre>
  </div>
</template>
