<script setup lang="ts">
import { computed, ref } from 'vue'
import { Play, RotateCcw, Settings2, ChevronDown, Cloud, CloudOff, CheckCircle2, XCircle, Info, AlertTriangle, Coins, Clock } from 'lucide-vue-next'
import MonacoEditor from '@/components/code/MonacoEditor.vue'
import JsonViewer from '@/components/common/JsonViewer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useSimulatorStore } from '@/stores/simulator'
import { presets } from '@/content/presets'
import { cn } from '@/lib/utils'

const props = defineProps<{ code: string; tableName?: string; hidePresets?: boolean }>()
const emit = defineEmits<{ 'update:code': [value: string]; result: [value: unknown] }>()

const sim = useSimulatorStore()
const showSettings = ref(false)
const activeTab = ref<'response' | 'request' | 'logs'>('response')

const localCode = computed({
  get: () => props.code,
  set: (v: string) => emit('update:code', v),
})

const logIcon = { log: Info, info: Info, warn: AlertTriangle, error: XCircle, success: CheckCircle2 }
const logColor: Record<string, string> = {
  log: 'text-[var(--color-text-muted)]',
  info: 'text-[var(--color-info)]',
  warn: 'text-[var(--color-warning)]',
  error: 'text-[var(--color-danger)]',
  success: 'text-[var(--color-success)]',
}

async function run() {
  sim.code = localCode.value
  await sim.run()
  const result = sim.lastResult
  if (result?.ok) emit('result', result.response)
  activeTab.value = 'logs'
}

function loadPreset(id: string) {
  const preset = presets.find((p) => p.id === id)
  if (!preset) return
  sim.setPreset(preset.code, preset.env)
  localCode.value = preset.code
  sim.lastResult = null
}

const result = computed(() => sim.lastResult)
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative">
        <select
          v-if="!hidePresets"
          class="h-9 appearance-none rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] pl-3 pr-8 text-sm font-medium outline-none focus:border-[var(--color-accent)]"
          @change="loadPreset(($event.target as HTMLSelectElement).value)"
        >
          <option value="" disabled selected>Presets…</option>
          <option v-for="p in presets" :key="p.id" :value="p.id">{{ p.label }}</option>
        </select>
        <ChevronDown v-if="!hidePresets" class="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-subtle)]" />
      </div>

      <div class="ml-auto flex items-center gap-2">
        <span class="flex items-center gap-1.5 rounded-lg bg-[var(--color-surface-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-muted)]">
          <CloudOff class="h-3.5 w-3.5" /> Mock Mode
        </span>
        <BaseButton size="sm" variant="secondary" :disabled="true" title="Deshabilitado para no generar costos reales de AWS">
          <Cloud class="h-3.5 w-3.5" /> Run in AWS
        </BaseButton>
        <BaseButton size="sm" variant="ghost" aria-label="Configuración" @click="showSettings = !showSettings">
          <Settings2 class="h-4 w-4" />
        </BaseButton>
      </div>
    </div>

    <div v-if="showSettings" class="grid gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4 sm:grid-cols-3">
      <label v-for="(_, key) in sim.env" :key="key" class="block">
        <span class="mb-1 block text-xs font-semibold text-[var(--color-text-muted)]">{{ key }}</span>
        <input v-model="sim.env[key]" class="h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 font-mono text-xs outline-none focus:border-[var(--color-accent)]" />
      </label>
    </div>

    <div class="flex flex-col gap-4">
      <div class="min-w-0">
        <div class="mb-2 flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">Código (JS)</span>
          <div class="flex items-center gap-2">
            <BaseButton :disabled="sim.running" size="sm" @click="run">
              <Play class="h-3.5 w-3.5" /> {{ sim.running ? 'Ejecutando…' : 'Run (Mock)' }}
            </BaseButton>
            <BaseButton size="sm" variant="ghost" @click="localCode = ''"><RotateCcw class="h-3.5 w-3.5" /> Limpiar</BaseButton>
          </div>
        </div>
        <MonacoEditor v-model="localCode" height="380px" />
      </div>

      <div class="min-w-0">
        <div class="mb-2 flex gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1">
          <button
            v-for="tab in ['response', 'request', 'logs'] as const"
            :key="tab"
            class="flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors"
            :class="activeTab === tab ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-sm' : 'text-[var(--color-text-muted)]'"
            @click="activeTab = tab"
          >
            {{ tab }}
          </button>
        </div>

        <div v-if="!result" class="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-[var(--color-border)] text-sm text-[var(--color-text-subtle)]">
          Ejecuta el código para ver el resultado
        </div>

        <div v-else class="space-y-3">
          <div class="flex flex-wrap gap-2">
            <span
              :class="
                cn(
                  'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold',
                  result.ok ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]' : 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]',
                )
              "
            >
              <component :is="result.ok ? CheckCircle2 : XCircle" class="h-3.5 w-3.5" />
              {{ result.ok ? 'Éxito' : result.error?.name }}
            </span>
            <span class="flex items-center gap-1.5 rounded-lg bg-[var(--color-surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--color-text-muted)]">
              <Clock class="h-3.5 w-3.5" /> {{ result.durationMs.toFixed(0) }}ms
            </span>
            <span class="flex items-center gap-1.5 rounded-lg bg-[var(--color-surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--color-text-muted)]">
              <Coins class="h-3.5 w-3.5" /> {{ result.consumed?.capacityUnits ?? 0 }} CU
            </span>
          </div>

          <div v-if="activeTab === 'response'">
            <JsonViewer v-if="result.ok" :data="result.response" label="Response" />
            <div v-else class="rounded-xl border border-[var(--color-danger)] bg-[var(--color-danger-soft)] p-4 text-sm">
              <div class="font-mono font-semibold text-[var(--color-danger)]">{{ result.error?.name }}</div>
              <div class="mt-1 text-[var(--color-text)]">{{ result.error?.message }}</div>
              <div v-if="result.error?.__type" class="mt-2 font-mono text-xs text-[var(--color-text-muted)]">{{ result.error.__type }}</div>
            </div>
          </div>

          <div v-else-if="activeTab === 'request'">
            <JsonViewer :data="result.request ?? {}" label="Request enviado" />
          </div>

          <div v-else class="max-h-[320px] space-y-1.5 overflow-auto rounded-xl border border-[var(--color-border)] bg-[#0d1117] p-3 font-mono text-[12px]">
            <div v-for="(log, i) in result.logs" :key="i" class="flex items-start gap-2">
              <component :is="logIcon[log.level]" :class="cn('mt-0.5 h-3.5 w-3.5 shrink-0', logColor[log.level])" />
              <span :class="cn('whitespace-pre-wrap break-words', logColor[log.level])">{{ log.message }}</span>
            </div>
            <div v-if="result.logs.length === 0" class="text-[var(--color-text-subtle)]">Sin logs</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
