<script setup lang="ts">
import { ref, computed } from 'vue'
import { CheckCircle2, XCircle } from 'lucide-vue-next'
import type { QuizQuestion } from '@/content/types'
import { cn } from '@/lib/utils'

const props = defineProps<{ questions: QuizQuestion[]; moduleId: string }>()
const emit = defineEmits<{ complete: [score: number] }>()

const answers = ref<Record<number, number>>({})
const submitted = ref<Record<number, boolean>>({})

const correctCount = computed(() => props.questions.filter((q, i) => answers.value[i] === q.correctIndex).length)

function choose(qIndex: number, optIndex: number) {
  if (submitted.value[qIndex]) return
  answers.value[qIndex] = optIndex
  submitted.value[qIndex] = true
  if (Object.keys(submitted.value).length === props.questions.length) {
    emit('complete', correctCount.value / props.questions.length)
  }
}
</script>

<template>
  <div class="space-y-4">
    <div v-for="(q, qi) in questions" :key="qi" class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
      <div class="mb-3 flex items-start gap-2 text-sm font-semibold">
        <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface-muted)] text-xs">{{ qi + 1 }}</span>
        {{ q.question }}
      </div>
      <div class="space-y-2">
        <button
          v-for="(opt, oi) in q.options"
          :key="oi"
          :disabled="submitted[qi]"
          :class="
            cn(
              'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
              !submitted[qi] && 'border-[var(--color-border)] hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]',
              submitted[qi] && oi === q.correctIndex && 'border-[var(--color-success)] bg-[var(--color-success-soft)]',
              submitted[qi] && oi === answers[qi] && oi !== q.correctIndex && 'border-[var(--color-danger)] bg-[var(--color-danger-soft)]',
              submitted[qi] && oi !== q.correctIndex && oi !== answers[qi] && 'border-[var(--color-border)] opacity-50',
            )
          "
          @click="choose(qi, oi)"
        >
          <CheckCircle2 v-if="submitted[qi] && oi === q.correctIndex" class="h-4 w-4 shrink-0 text-[var(--color-success)]" />
          <XCircle v-else-if="submitted[qi] && oi === answers[qi]" class="h-4 w-4 shrink-0 text-[var(--color-danger)]" />
          <span v-else class="h-4 w-4 shrink-0 rounded-full border border-[var(--color-border-strong)]" />
          {{ opt }}
        </button>
      </div>
      <div v-if="submitted[qi]" class="mt-3 rounded-lg bg-[var(--color-surface-muted)] px-3 py-2 text-xs text-[var(--color-text-muted)]">
        {{ q.explanation }}
      </div>
    </div>
  </div>
</template>
