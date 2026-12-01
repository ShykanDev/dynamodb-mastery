<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ type: string }>()

const titles: Record<string, string> = {
  'pk-sk': 'Partition Key + Sort Key',
  gsi: 'Global Secondary Index',
  lsi: 'Local Secondary Index',
  'scan-query': 'Scan vs Query',
  crud: 'Operaciones CRUD',
  transact: 'Transacciones atómicas',
  pagination: 'Paginación por cursor',
  advanced: 'TTL, Streams y DAX',
}
const title = computed(() => titles[props.type] ?? props.type)
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-5">
    <div class="mb-4 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">{{ title }}</div>

    <div v-if="type === 'pk-sk'" class="grid grid-cols-2 gap-3">
      <div class="rounded-xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] p-3">
        <div class="text-xs font-bold text-[var(--color-accent)]">PK: USER#123</div>
        <div class="mt-2 space-y-1.5">
          <div class="rounded-lg bg-[var(--color-surface-raised)] px-2 py-1.5 font-mono text-xs">SK: PROFILE</div>
          <div class="rounded-lg bg-[var(--color-surface-raised)] px-2 py-1.5 font-mono text-xs">SK: ORDER#001</div>
          <div class="rounded-lg bg-[var(--color-surface-raised)] px-2 py-1.5 font-mono text-xs">SK: ORDER#002</div>
        </div>
      </div>
      <div class="flex flex-col justify-center gap-2 text-sm text-[var(--color-text-muted)]">
        <div class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-[var(--color-accent)]" /> Misma PK = misma partición</div>
        <div class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-[var(--color-success)]" /> SK ordena los items</div>
        <div class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-[var(--color-warning)]" /> Query por rango de SK</div>
      </div>
    </div>

    <div v-else-if="type === 'gsi'" class="space-y-3">
      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3">
          <div class="text-xs font-bold">Tabla base</div>
          <div class="mt-2 font-mono text-xs text-[var(--color-text-muted)]">PK: productId</div>
        </div>
        <div class="rounded-xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] p-3">
          <div class="text-xs font-bold text-[var(--color-accent)]">GSI-Category</div>
          <div class="mt-2 font-mono text-xs">PK: category / SK: price</div>
        </div>
      </div>
      <div class="flex items-center justify-center gap-2 text-xs text-[var(--color-text-muted)]">
        <span class="h-px w-12 bg-[var(--color-border-strong)]" /> replicación async <span class="h-px w-12 bg-[var(--color-border-strong)]" />
      </div>
      <p class="text-center text-xs text-[var(--color-text-muted)]">Consulta por category sin escanear la tabla</p>
    </div>

    <div v-else-if="type === 'lsi'" class="space-y-3">
      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3">
          <div class="text-xs font-bold">Tabla: PK / SK</div>
          <div class="mt-2 font-mono text-xs text-[var(--color-text-muted)]">PK compartida</div>
        </div>
        <div class="rounded-xl border border-[var(--color-warning)] bg-[var(--color-warning-soft)] p-3">
          <div class="text-xs font-bold text-[var(--color-warning)]">LSI: misma PK / SK alt</div>
          <div class="mt-2 font-mono text-xs">PK igual / SK: likes</div>
        </div>
      </div>
      <div class="rounded-lg border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs text-[var(--color-warning)]">
        Comparte item collection · límite 10GB por PK
      </div>
    </div>

    <div v-else-if="type === 'scan-query'" class="grid grid-cols-2 gap-3">
      <div class="rounded-xl border border-[var(--color-danger)] bg-[var(--color-danger-soft)] p-3">
        <div class="text-xs font-bold text-[var(--color-danger)]">Scan · O(n)</div>
        <div class="mt-2 grid grid-cols-4 gap-1">
          <span v-for="i in 16" :key="i" class="h-2 rounded-full bg-[var(--color-danger)]" />
        </div>
        <div class="mt-2 text-xs text-[var(--color-text-muted)]">Lee todos los items</div>
      </div>
      <div class="rounded-xl border border-[var(--color-success)] bg-[var(--color-success-soft)] p-3">
        <div class="text-xs font-bold text-[var(--color-success)]">Query · O(pk)</div>
        <div class="mt-2 flex gap-1">
          <span class="h-2 flex-1 rounded-full bg-[var(--color-success)]" />
          <span class="h-2 flex-1 rounded-full bg-[var(--color-border)]" />
          <span class="h-2 flex-1 rounded-full bg-[var(--color-border)]" />
          <span class="h-2 flex-1 rounded-full bg-[var(--color-border)]" />
        </div>
        <div class="mt-2 text-xs text-[var(--color-text-muted)]">Lee solo su partición</div>
      </div>
    </div>

    <div v-else-if="type === 'crud'" class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div v-for="op in ['Put', 'Get', 'Update', 'Delete']" :key="op" class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3 text-center">
        <div class="text-xs font-bold">{{ op }}Item</div>
        <div class="mt-1 text-[10px] text-[var(--color-text-muted)]">{{ op === 'Get' ? 'RCU' : 'WCU' }}</div>
      </div>
    </div>

    <div v-else-if="type === 'transact'" class="space-y-2">
      <div v-for="i in 3" :key="i" class="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 py-2">
        <span class="h-2 w-2 rounded-full bg-[var(--color-accent)]" />
        <span class="font-mono text-xs">Operación {{ i }}</span>
        <span class="ml-auto text-xs text-[var(--color-success)]">✓</span>
      </div>
      <div class="text-center text-xs text-[var(--color-text-muted)]">Todas o ninguna · máx 100 items</div>
    </div>

    <div v-else-if="type === 'pagination'" class="flex items-center gap-2">
      <div v-for="i in 3" :key="i" class="flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-2 text-center text-xs">
        Página {{ i }}
      </div>
      <div class="text-xs text-[var(--color-text-muted)]">→</div>
      <div class="rounded-lg border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-2 py-2 text-center text-xs font-semibold text-[var(--color-accent)]">LastEvaluatedKey</div>
    </div>

    <div v-else class="grid grid-cols-3 gap-2">
      <div v-for="f in ['DAX', 'TTL', 'Streams']" :key="f" class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3 text-center text-xs font-bold">{{ f }}</div>
    </div>
  </div>
</template>
