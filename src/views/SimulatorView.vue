<script setup lang="ts">
import { ref } from 'vue'
import { presets } from '@/content/presets'
import { useSimulatorStore } from '@/stores/simulator'
import SimulatorPanel from '@/components/simulator/SimulatorPanel.vue'
import BaseCard from '@/components/ui/BaseCard.vue'

const sim = useSimulatorStore()
if (!sim.code) sim.code = presets[0].code
const code = ref(sim.code)
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight">Simulador IDE</h1>
      <p class="mt-1 text-sm text-[var(--color-text-muted)]">
        Ejecuta código real contra un motor DynamoDB local. Misma API que el SDK v3, sin costos.
      </p>
    </div>

    <BaseCard :glass="false" class="p-4">
      <SimulatorPanel v-model:code="code" />
    </BaseCard>

    <BaseCard>
      <h3 class="mb-2 text-sm font-semibold">¿Qué pasa cuando ejecutas?</h3>
      <p class="text-sm text-[var(--color-text-muted)]">
        El código corre en un Web Worker aislado. El shim de <code class="rounded bg-[var(--color-surface-muted)] px-1 font-mono text-xs">DynamoDBDocumentClient</code> intercepta cada
        <code class="rounded bg-[var(--color-surface-muted)] px-1 font-mono text-xs">send()</code>, aplica validación, capacity math (RCU/WCU), paginación 1MB y errores reales — pero todo contra
        IndexedDB en tu navegador.
      </p>
    </BaseCard>
  </div>
</template>
