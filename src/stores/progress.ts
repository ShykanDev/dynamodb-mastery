import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import type { Difficulty } from '@/content/types'

interface ModuleProgress {
  theoryRead: boolean
  quizScore: number
  challengePassed: boolean
}

const STORAGE_KEY = 'ddb-progress'

export const useProgressStore = defineStore('progress', () => {
  const difficulty = ref<Difficulty>('beginner')
  const modules = ref<Record<string, ModuleProgress>>({})
  const challengeResults = ref<Record<string, boolean>>({})

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw)
      difficulty.value = parsed.difficulty ?? 'beginner'
      modules.value = parsed.modules ?? {}
      challengeResults.value = parsed.challengeResults ?? {}
    } catch {
      /* ignore */
    }
  }

  function persist() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ difficulty: difficulty.value, modules: modules.value, challengeResults: challengeResults.value }),
    )
  }

  function ensureModule(id: string): ModuleProgress {
    if (!modules.value[id]) modules.value[id] = { theoryRead: false, quizScore: 0, challengePassed: false }
    return modules.value[id]
  }

  function markTheoryRead(id: string) {
    ensureModule(id).theoryRead = true
  }

  function setQuizScore(id: string, score: number) {
    const m = ensureModule(id)
    m.quizScore = Math.max(m.quizScore, score)
  }

  function setChallengeResult(challengeId: string, moduleId: string, passed: boolean) {
    challengeResults.value[challengeId] = passed
    if (passed) ensureModule(moduleId).challengePassed = true
  }

  const moduleProgress = (id: string): number => {
    const m = modules.value[id]
    if (!m) return 0
    let score = 0
    if (m.theoryRead) score += 40
    if (m.quizScore > 0) score += 30 * m.quizScore
    if (m.challengePassed) score += 30
    return Math.round(score)
  }

  const overallProgress = computed(() => {
    const ids = Object.keys(modules.value)
    if (ids.length === 0) return 0
    return Math.round(ids.reduce((acc, id) => acc + moduleProgress(id), 0) / ids.length)
  })

  const completedChallenges = computed(() => Object.values(challengeResults.value).filter(Boolean).length)

  load()
  watch([difficulty, modules, challengeResults], persist, { deep: true })

  return {
    difficulty,
    modules,
    challengeResults,
    ensureModule,
    markTheoryRead,
    setQuizScore,
    setChallengeResult,
    moduleProgress,
    overallProgress,
    completedChallenges,
    reset: () => {
      modules.value = {}
      challengeResults.value = {}
      difficulty.value = 'beginner'
    },
  }
})
