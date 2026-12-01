import { defineStore } from 'pinia'
import { ref } from 'vue'
import { runCode, resetWorker, type RunResponse } from '@/engine/worker/runner'

export const useSimulatorStore = defineStore('simulator', () => {
  const code = ref('')
  const env = ref<Record<string, string>>({ AWS_REGION: 'us-east-1', TABLE_NAME: 'iPhone-Store', GSI_NAME: 'GSI-Category' })
  const running = ref(false)
  const lastResult = ref<RunResponse | null>(null)
  const history = ref<RunResponse[]>([])

  async function run() {
    if (running.value) return
    running.value = true
    try {
      const result = await runCode({
        code: code.value,
        env: { ...env.value },
        mode: 'mock',
      })
      lastResult.value = result
      history.value = [result, ...history.value].slice(0, 20)
    } finally {
      running.value = false
    }
  }

  function setPreset(presetCode: string, presetEnv?: Record<string, string>) {
    code.value = presetCode
    if (presetEnv) env.value = { ...env.value, ...presetEnv }
  }

  function reset() {
    resetWorker()
    lastResult.value = null
  }

  return { code, env, running, lastResult, history, run, setPreset, reset }
})
