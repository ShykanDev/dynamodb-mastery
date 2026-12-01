<script setup lang="ts">
import { ref, computed } from 'vue'
import { ArrowRightLeft, Ban } from 'lucide-vue-next'
import { comparisons, noEquivalents } from '@/content/comparison'
import BaseCard from '@/components/ui/BaseCard.vue'
import { cn } from '@/lib/utils'

const direction = ref<'dynamo' | 'firestore'>('dynamo')
const selectedId = ref(comparisons[0].id)
const selected = computed(() => comparisons.find((c) => c.id === selectedId.value)!)

const categories = ['read', 'write', 'query', 'schema', 'advanced'] as const
const categoryLabel: Record<string, string> = {
  read: 'Lectura',
  write: 'Escritura',
  query: 'Query',
  schema: 'Esquema/Índice',
  advanced: 'Avanzado',
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight">Firestore ↔ DynamoDB</h1>
      <p class="mt-1 text-sm text-[var(--color-text-muted)]">Mapea cada operación entre ambos motores. Elige dirección y explora.</p>
    </div>

    <div class="flex items-center gap-2">
      <button
        class="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors"
        :class="direction === 'dynamo' ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : 'border-[var(--color-border)]'"
        @click="direction = 'dynamo'"
      >
        DynamoDB → Firestore
      </button>
      <ArrowRightLeft class="h-4 w-4 text-[var(--color-text-subtle)]" />
      <button
        class="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors"
        :class="direction === 'firestore' ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : 'border-[var(--color-border)]'"
        @click="direction = 'firestore'"
      >
        Firestore → DynamoDB
      </button>
    </div>

    <div class="grid gap-4 lg:grid-cols-[280px_1fr]">
      <div class="space-y-4">
        <div v-for="cat in categories" :key="cat">
          <div class="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">{{ categoryLabel[cat] }}</div>
          <div class="space-y-1">
            <button
              v-for="c in comparisons.filter((x) => x.category === cat)"
              :key="c.id"
              :class="
                cn(
                  'w-full rounded-lg px-3 py-2 text-left text-sm transition-colors',
                  selectedId === c.id ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]' : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]',
                )
              "
              @click="selectedId = c.id"
            >
              {{ direction === 'dynamo' ? c.dynamoOperation : c.firestoreOperation }}
            </button>
          </div>
        </div>
      </div>

      <BaseCard class="animate-fade-rise">
        <div class="grid gap-4 sm:grid-cols-2">
          <div :class="direction === 'dynamo' ? '' : 'sm:order-2'">
            <div class="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-accent)]">
              <span class="h-2 w-2 rounded-full bg-[var(--color-accent)]" /> DynamoDB · {{ selected.dynamoOperation }}
            </div>
            <pre class="overflow-auto rounded-xl border border-[var(--color-border)] bg-[#0d1117] p-3 font-mono text-xs text-[#d6deeb]"><code>{{ selected.dynamoCode }}</code></pre>
          </div>
          <div :class="direction === 'dynamo' ? '' : 'sm:order-1'">
            <div class="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-warning)]">
              <span class="h-2 w-2 rounded-full bg-[var(--color-warning)]" /> Firestore · {{ selected.firestoreOperation }}
            </div>
            <pre class="overflow-auto rounded-xl border border-[var(--color-border)] bg-[#0d1117] p-3 font-mono text-xs text-[#d6deeb]"><code>{{ selected.firestoreCode }}</code></pre>
          </div>
        </div>
        <div class="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
          <div class="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--color-text-subtle)]">Diferencia clave</div>
          <p class="text-sm text-[var(--color-text-muted)]">{{ selected.difference }}</p>
        </div>
      </BaseCard>
    </div>

    <BaseCard>
      <h2 class="mb-3 flex items-center gap-2 font-semibold"><Ban class="h-5 w-5 text-[var(--color-danger)]" /> Sin equivalente directo</h2>
      <div class="space-y-2">
        <div v-for="(n, i) in noEquivalents" :key="i" class="rounded-xl border border-[var(--color-border)] p-3">
          <div class="text-sm font-semibold">{{ n.feature }}</div>
          <div class="mt-1 grid gap-2 text-xs sm:grid-cols-2">
            <div class="text-[var(--color-text-muted)]"><span class="font-semibold">Firestore:</span> {{ n.firestore }}</div>
            <div class="text-[var(--color-text-muted)]"><span class="font-semibold">DynamoDB:</span> {{ n.dynamo }}</div>
          </div>
        </div>
      </div>
    </BaseCard>
  </div>
</template>
