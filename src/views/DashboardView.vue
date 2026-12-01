<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, Trophy, Flame, Layers, CircleCheck } from 'lucide-vue-next'
import { modules } from '@/content/modules'
import { challenges } from '@/content/challenges'
import { useProgressStore } from '@/stores/progress'
import BaseCard from '@/components/ui/BaseCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import type { Difficulty } from '@/content/types'

const router = useRouter()
const progress = useProgressStore()

const difficulties: { value: Difficulty; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
]

const visibleModules = computed(() => modules)

const difficultyColor: Record<Difficulty, string> = {
  beginner: 'var(--color-success)',
  intermediate: 'var(--color-warning)',
  advanced: 'var(--color-danger)',
}

function difficultyTone(d: Difficulty): string {
  return difficultyColor[d]
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-8">
    <section class="animate-fade-rise">
      <div class="flex flex-wrap items-center gap-2">
        <span class="rounded-full bg-[var(--color-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-accent)]">Mock 100% local</span>
        <span class="rounded-full bg-[var(--color-surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--color-text-muted)]">Sin costos AWS</span>
      </div>
      <h1 class="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
        Domina <span class="gradient-text">DynamoDB</span> desde cero
      </h1>
      <p class="mt-3 max-w-2xl text-[var(--color-text-muted)]">
        Simulador interactivo, retos prácticos y comparativas directas con Firestore. Aprende el modelado de datos, no solo la API.
      </p>
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <BaseCard class="animate-fade-rise">
        <div class="flex items-center gap-3">
          <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-accent-soft)]">
            <Layers class="h-5 w-5 text-[var(--color-accent)]" />
          </div>
          <div>
            <div class="text-2xl font-bold">{{ progress.overallProgress }}%</div>
            <div class="text-xs text-[var(--color-text-muted)]">Progreso global</div>
          </div>
        </div>
        <ProgressBar :value="progress.overallProgress" class="mt-3" />
      </BaseCard>

      <BaseCard class="animate-fade-rise">
        <div class="flex items-center gap-3">
          <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-success-soft)]">
            <CircleCheck class="h-5 w-5 text-[var(--color-success)]" />
          </div>
          <div>
            <div class="text-2xl font-bold">{{ progress.completedChallenges }}/{{ challenges.length }}</div>
            <div class="text-xs text-[var(--color-text-muted)]">Retos completados</div>
          </div>
        </div>
      </BaseCard>

      <BaseCard class="animate-fade-rise">
        <div class="flex items-center gap-3">
          <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-warning-soft)]">
            <Flame class="h-5 w-5 text-[var(--color-warning)]" />
          </div>
          <div>
            <div class="text-2xl font-bold">{{ modules.length }}</div>
            <div class="text-xs text-[var(--color-text-muted)]">Módulos disponibles</div>
          </div>
        </div>
      </BaseCard>
    </section>

    <section>
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-semibold">Módulos</h2>
        <div class="flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1">
          <button
            v-for="d in difficulties"
            :key="d.value"
            class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
            :class="progress.difficulty === d.value ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-sm' : 'text-[var(--color-text-muted)]'"
            @click="progress.difficulty = d.value"
          >
            {{ d.label }}
          </button>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <BaseCard
          v-for="m in visibleModules"
          :key="m.id"
          hover
          class="animate-fade-rise flex cursor-pointer flex-col"
          @click="router.push(`/module/${m.id}`)"
        >
          <div class="mb-3 flex items-center justify-between">
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-surface-muted)] text-sm font-bold">{{ m.number }}</span>
            <span class="flex items-center gap-1.5 text-xs font-semibold" :style="{ color: difficultyTone(m.difficulty) }">
              <span class="h-1.5 w-1.5 rounded-full" :style="{ background: difficultyTone(m.difficulty) }" />
              {{ m.difficulty }}
            </span>
          </div>
          <h3 class="font-semibold leading-tight">{{ m.title }}</h3>
          <p class="mt-1.5 line-clamp-2 text-sm text-[var(--color-text-muted)]">{{ m.summary }}</p>
          <div class="mt-auto pt-4">
            <div class="mb-1.5 flex items-center justify-between text-xs text-[var(--color-text-subtle)]">
              <span>Progreso</span>
              <span>{{ progress.moduleProgress(m.id) }}%</span>
            </div>
            <ProgressBar :value="progress.moduleProgress(m.id)" tone="accent" />
          </div>
        </BaseCard>
      </div>
    </section>

    <section>
      <h2 class="mb-4 flex items-center gap-2 text-lg font-semibold"><Trophy class="h-5 w-5 text-[var(--color-warning)]" /> Retos interactivos</h2>
      <div class="grid gap-4 sm:grid-cols-2">
        <BaseCard
          v-for="c in challenges"
          :key="c.id"
          hover
          class="animate-fade-rise flex cursor-pointer items-center justify-between gap-4"
          @click="router.push(`/challenge/${c.id}`)"
        >
          <div>
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold uppercase" :style="{ color: difficultyTone(c.difficulty) }">{{ c.difficulty }}</span>
              <span v-if="progress.challengeResults[c.id]" class="flex items-center gap-1 text-xs font-semibold text-[var(--color-success)]">
                <CircleCheck class="h-3.5 w-3.5" /> Completado
              </span>
            </div>
            <h3 class="mt-1 font-semibold">{{ c.title }}</h3>
          </div>
          <ArrowRight class="h-5 w-5 shrink-0 text-[var(--color-text-subtle)]" />
        </BaseCard>
      </div>
    </section>

    <section class="flex flex-wrap gap-3">
      <BaseButton size="lg" @click="router.push('/simulator')">
        Abrir simulador <ArrowRight class="h-4 w-4" />
      </BaseButton>
      <BaseButton size="lg" variant="secondary" @click="router.push('/comparison')">Firestore vs DynamoDB</BaseButton>
    </section>
  </div>
</template>
