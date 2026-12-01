<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Lightbulb, Trophy, CircleCheck, CircleX, Eye, EyeOff } from 'lucide-vue-next'
import confetti from 'canvas-confetti'
import { getChallenge } from '@/content/challenges'
import { useProgressStore } from '@/stores/progress'
import { useSimulatorStore } from '@/stores/simulator'
import BaseCard from '@/components/ui/BaseCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import SimulatorPanel from '@/components/simulator/SimulatorPanel.vue'

const route = useRoute()
const router = useRouter()
const progress = useProgressStore()
const sim = useSimulatorStore()

const challenge = computed(() => getChallenge(route.params.id as string))
const code = ref('')
const showHint = ref(false)
const showSolution = ref(false)
const feedback = ref<{ pass: boolean; message: string } | null>(null)

watch(
  challenge,
  (c) => {
    if (!c) return
    code.value = c.starterCode
    sim.env = { ...sim.env, TABLE_NAME: c.tableName }
    feedback.value = null
  },
  { immediate: true },
)

function onResult(result: unknown) {
  if (!challenge.value) return
  const verdict = challenge.value.assert(result)
  feedback.value = verdict
  if (verdict.pass) {
    progress.setChallengeResult(challenge.value.id, `m${challenge.value.id.replace('c', '')}`, true)
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } })
  }
}
</script>

<template>
  <div v-if="challenge" class="mx-auto max-w-4xl space-y-6">
    <BaseButton variant="ghost" size="sm" @click="router.push('/')"><ArrowLeft class="h-4 w-4" /> Dashboard</BaseButton>

    <div>
      <div class="flex items-center gap-2">
        <span class="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">{{ challenge.difficulty }}</span>
        <span v-if="progress.challengeResults[challenge.id]" class="flex items-center gap-1 text-xs font-semibold text-[var(--color-success)]">
          <CircleCheck class="h-3.5 w-3.5" /> Completado
        </span>
      </div>
      <h1 class="mt-2 flex items-center gap-2 text-2xl font-bold tracking-tight"><Trophy class="h-6 w-6 text-[var(--color-warning)]" /> {{ challenge.title }}</h1>
    </div>

    <BaseCard>
      <p class="whitespace-pre-line text-sm leading-relaxed text-[var(--color-text-muted)]">{{ challenge.prompt }}</p>
    </BaseCard>

    <div class="flex flex-wrap gap-2">
      <BaseButton variant="secondary" size="sm" @click="showHint = !showHint"><Lightbulb class="h-3.5 w-3.5" /> {{ showHint ? 'Ocultar pista' : 'Ver pista' }}</BaseButton>
      <BaseButton variant="ghost" size="sm" @click="showSolution = !showSolution">
        <component :is="showSolution ? EyeOff : Eye" class="h-3.5 w-3.5" /> {{ showSolution ? 'Ocultar solución' : 'Ver solución' }}
      </BaseButton>
    </div>

    <BaseCard v-if="showHint" class="border-[var(--color-warning)] bg-[var(--color-warning-soft)]">
      <p class="text-sm text-[var(--color-warning)]">{{ challenge.hint }}</p>
    </BaseCard>

    <BaseCard v-if="showSolution">
      <div class="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">Solución</div>
      <pre class="overflow-auto rounded-xl border border-[var(--color-border)] bg-[#0d1117] p-4 font-mono text-[13px] text-[#d6deeb]"><code>{{ challenge.solutionCode }}</code></pre>
    </BaseCard>

    <BaseCard :glass="false" class="p-4">
      <SimulatorPanel v-model:code="code" hide-presets @result="onResult" />
    </BaseCard>

    <BaseCard v-if="feedback" :class="feedback.pass ? 'border-[var(--color-success)] bg-[var(--color-success-soft)]' : 'border-[var(--color-danger)] bg-[var(--color-danger-soft)]'">
      <div class="flex items-center gap-2 font-semibold" :class="feedback.pass ? 'text-[var(--color-success)]' : 'text-[var(--color-danger)]'">
        <component :is="feedback.pass ? CircleCheck : CircleX" class="h-5 w-5" />
        {{ feedback.pass ? '¡Reto superado!' : 'Aún no' }}
      </div>
      <p class="mt-1 text-sm text-[var(--color-text)]">{{ feedback.message }}</p>
    </BaseCard>
  </div>
  <div v-else class="text-center text-[var(--color-text-muted)]">Reto no encontrado.</div>
</template>
