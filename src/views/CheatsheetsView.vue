<script setup lang="ts">
import { ref, computed } from 'vue'
import { Search } from 'lucide-vue-next'
import Fuse from 'fuse.js'
import { cheatSheets } from '@/content/cheatsheets'
import BaseCard from '@/components/ui/BaseCard.vue'

const query = ref('')
const activeSection = ref(cheatSheets[0].id)

interface FlatEntry {
  label: string
  code: string
  note?: string
  sectionId: string
  sectionTitle: string
}

const flatEntries = computed<FlatEntry[]>(() =>
  cheatSheets.flatMap((s) => s.entries.map((e) => ({ ...e, sectionId: s.id, sectionTitle: s.title }))),
)
const fuse = computed(() => new Fuse(flatEntries.value, { keys: ['label', 'code', 'note'], threshold: 0.4 }))
const results = computed(() => (query.value ? fuse.value.search(query.value).map((r) => r.item) : null))

const section = computed(() => cheatSheets.find((s) => s.id === activeSection.value)!)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight">Cheat Sheets</h1>
      <p class="mt-1 text-sm text-[var(--color-text-muted)]">Referencia rápida: comandos, tipos y patrones.</p>
    </div>

    <div class="relative">
      <Search class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-subtle)]" />
      <input
        v-model="query"
        placeholder="Buscar en cheat sheets…"
        class="h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] pl-10 pr-4 text-sm outline-none focus:border-[var(--color-accent)]"
      />
    </div>

    <div v-if="results" class="space-y-3">
      <div v-for="(e, i) in results" :key="i" class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
        <div class="mb-1 text-xs font-semibold text-[var(--color-accent)]">{{ e.sectionTitle }}</div>
        <div class="text-sm font-semibold">{{ e.label }}</div>
        <pre class="mt-2 overflow-auto rounded-lg bg-[#0d1117] p-3 font-mono text-xs text-[#d6deeb]"><code>{{ e.code }}</code></pre>
        <p v-if="e.note" class="mt-2 text-xs text-[var(--color-text-muted)]">{{ e.note }}</p>
      </div>
      <p v-if="results.length === 0" class="text-center text-sm text-[var(--color-text-subtle)]">Sin resultados.</p>
    </div>

    <template v-else>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="s in cheatSheets"
          :key="s.id"
          class="rounded-xl px-3 py-2 text-sm font-semibold transition-colors"
          :class="activeSection === s.id ? 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)]' : 'bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]'"
          @click="activeSection = s.id"
        >
          {{ s.title }}
        </button>
      </div>

      <BaseCard>
        <p class="mb-4 text-sm text-[var(--color-text-muted)]">{{ section.description }}</p>
        <div class="space-y-3">
          <div v-for="(e, i) in section.entries" :key="i" class="rounded-xl border border-[var(--color-border)] p-3">
            <div class="text-sm font-semibold">{{ e.label }}</div>
            <pre class="mt-2 overflow-auto rounded-lg bg-[#0d1117] p-3 font-mono text-xs text-[#d6deeb]"><code>{{ e.code }}</code></pre>
            <p v-if="e.note" class="mt-2 text-xs text-[var(--color-text-muted)]">{{ e.note }}</p>
          </div>
        </div>
      </BaseCard>
    </template>
  </div>
</template>
