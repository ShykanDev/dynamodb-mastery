<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, Copy, Check, AlertTriangle, GitCompareArrows, Target, Trophy } from 'lucide-vue-next'
import { getModule } from '@/content/modules'
import { getChallenge } from '@/content/challenges'
import { useProgressStore } from '@/stores/progress'
import { useSimulatorStore } from '@/stores/simulator'
import BaseCard from '@/components/ui/BaseCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConceptDiagram from '@/components/common/ConceptDiagram.vue'
import QuizBlock from '@/components/common/QuizBlock.vue'
import JsonViewer from '@/components/common/JsonViewer.vue'
import SimulatorPanel from '@/components/simulator/SimulatorPanel.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'

const route = useRoute()
const router = useRouter()
const progress = useProgressStore()
const sim = useSimulatorStore()

const moduleData = computed(() => getModule(route.params.id as string))
const code = ref('')
const copied = ref(false)

watch(
  moduleData,
  (m) => {
    if (!m) return
    code.value = m.preset.code
    sim.env = { ...sim.env, ...m.preset.env }
    progress.ensureModule(m.id)
    progress.markTheoryRead(m.id)
  },
  { immediate: true },
)

onMounted(() => {
  if (moduleData.value) progress.markTheoryRead(moduleData.value.id)
})

const challenge = computed(() => (moduleData.value?.challengeId ? getChallenge(moduleData.value.challengeId) : undefined))

const prev = computed(() => (moduleData.value ? getModule(`m${moduleData.value.number - 1}`) : undefined))
const next = computed(() => (moduleData.value ? getModule(`m${moduleData.value.number + 1}`) : undefined))

async function copyCode() {
  if (!moduleData.value) return
  await navigator.clipboard.writeText(moduleData.value.codeSnippet)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}
</script>

<template>
  <div v-if="moduleData" class="mx-auto max-w-5xl space-y-6">
    <BaseButton variant="ghost" size="sm" @click="router.push('/')"><ArrowLeft class="h-4 w-4" /> Dashboard</BaseButton>

    <div>
      <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
        Módulo {{ moduleData.number }} · {{ moduleData.difficulty }}
      </div>
      <h1 class="mt-2 text-3xl font-bold tracking-tight">{{ moduleData.title }}</h1>
      <p class="mt-1 text-[var(--color-text-muted)]">{{ moduleData.subtitle }}</p>
      <div class="mt-4">
        <div class="mb-1.5 flex justify-between text-xs text-[var(--color-text-subtle)]">
          <span>Progreso del módulo</span><span>{{ progress.moduleProgress(moduleData.id) }}%</span>
        </div>
        <ProgressBar :value="progress.moduleProgress(moduleData.id)" />
      </div>
    </div>

    <BaseCard>
      <p class="leading-relaxed text-[var(--color-text-muted)]">{{ moduleData.summary }}</p>
    </BaseCard>

    <ConceptDiagram :type="moduleData.diagram" />

    <div class="space-y-4">
      <BaseCard v-for="(section, i) in moduleData.theory" :key="i">
        <h2 class="mb-2 font-semibold">{{ section.heading }}</h2>
        <p class="text-sm leading-relaxed text-[var(--color-text-muted)]">{{ section.body }}</p>
        <ul v-if="section.bullets" class="mt-3 space-y-1.5">
          <li v-for="(b, bi) in section.bullets" :key="bi" class="flex items-start gap-2 text-sm text-[var(--color-text-muted)]">
            <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-accent)]" />{{ b }}
          </li>
        </ul>
      </BaseCard>
    </div>

    <div>
      <div class="mb-2 flex items-center justify-between">
        <h2 class="font-semibold">Código (AWS SDK v3)</h2>
        <BaseButton size="sm" variant="secondary" @click="copyCode">
          <Check v-if="copied" class="h-3.5 w-3.5" /><Copy v-else class="h-3.5 w-3.5" /> {{ copied ? 'Copiado' : 'Copiar' }}
        </BaseButton>
      </div>
      <pre class="overflow-auto rounded-xl border border-[var(--color-border)] bg-[#0d1117] p-4 font-mono text-[13px] text-[#d6deeb]"><code>{{ moduleData.codeSnippet }}</code></pre>
    </div>

    <div v-if="moduleData.schema">
      <h2 class="mb-3 font-semibold">{{ moduleData.schema.title }}</h2>
      <p class="mb-3 text-sm text-[var(--color-text-muted)]">{{ moduleData.schema.description }}</p>
      <JsonViewer :data="JSON.parse(moduleData.schema.json)" label="Estructura y datos de la tabla" />
    </div>

    <div>
      <h2 class="mb-3 font-semibold">Simulador interactivo</h2>
      <BaseCard :glass="false" class="p-4"><SimulatorPanel v-model:code="code" hide-presets /></BaseCard>
    </div>

    <BaseCard>
      <h2 class="mb-3 flex items-center gap-2 font-semibold"><GitCompareArrows class="h-5 w-5 text-[var(--color-accent)]" /> Firestore vs DynamoDB</h2>
      <div class="space-y-3">
        <div v-for="(note, i) in moduleData.firestoreNotes" :key="i" class="rounded-xl border border-[var(--color-border)] p-3">
          <div class="text-sm font-semibold">{{ note.concept }}</div>
          <div class="mt-2 grid gap-2 text-xs sm:grid-cols-2">
            <div class="rounded-lg bg-[var(--color-surface-muted)] p-2"><span class="font-semibold">Firestore:</span> {{ note.firestore }}</div>
            <div class="rounded-lg bg-[var(--color-accent-soft)] p-2"><span class="font-semibold">DynamoDB:</span> {{ note.dynamo }}</div>
          </div>
          <p class="mt-2 text-xs text-[var(--color-text-muted)]">{{ note.difference }}</p>
        </div>
      </div>
    </BaseCard>

    <BaseCard>
      <h2 class="mb-3 flex items-center gap-2 font-semibold"><AlertTriangle class="h-5 w-5 text-[var(--color-warning)]" /> Lo que no te cuenta AWS</h2>
      <div class="space-y-3">
        <div v-for="(p, i) in moduleData.pitfalls" :key="i">
          <div class="text-sm font-semibold">{{ p.title }}</div>
          <p class="text-sm text-[var(--color-text-muted)]">{{ p.body }}</p>
        </div>
      </div>
    </BaseCard>

    <BaseCard>
      <h2 class="mb-3 flex items-center gap-2 font-semibold"><Target class="h-5 w-5 text-[var(--color-accent)]" /> Quiz rápido</h2>
      <QuizBlock :questions="moduleData.quiz" :module-id="moduleData.id" @complete="(s: number) => progress.setQuizScore(moduleData!.id, s)" />
    </BaseCard>

    <BaseCard v-if="challenge" class="flex items-center justify-between gap-4">
      <div>
        <div class="flex items-center gap-2 text-sm font-semibold"><Trophy class="h-4 w-4 text-[var(--color-warning)]" /> Reto del módulo</div>
        <p class="mt-1 text-sm text-[var(--color-text-muted)]">{{ challenge.title }}</p>
      </div>
      <BaseButton @click="router.push(`/challenge/${challenge.id}`)">Resolver <ArrowRight class="h-4 w-4" /></BaseButton>
    </BaseCard>

    <div class="flex items-center justify-between border-t border-[var(--color-border)] pt-4">
      <BaseButton v-if="prev" variant="secondary" @click="router.push(`/module/${prev.id}`)"><ArrowLeft class="h-4 w-4" /> {{ prev.title }}</BaseButton>
      <span v-else />
      <BaseButton v-if="next" @click="router.push(`/module/${next.id}`)">{{ next.title }} <ArrowRight class="h-4 w-4" /></BaseButton>
    </div>
  </div>
  <div v-else class="text-center text-[var(--color-text-muted)]">Módulo no encontrado.</div>
</template>
