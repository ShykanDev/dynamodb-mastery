import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

type Theme = 'light' | 'dark'

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<Theme>('light')

  function apply() {
    document.documentElement.classList.toggle('dark', theme.value === 'dark')
  }

  function init() {
    const stored = localStorage.getItem('ddb-theme') as Theme | null
    if (stored) theme.value = stored
    else if (window.matchMedia('(prefers-color-scheme: dark)').matches) theme.value = 'dark'
    apply()
  }

  function toggle() {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
  }

  watch(theme, () => {
    localStorage.setItem('ddb-theme', theme.value)
    apply()
  })

  return { theme, init, toggle }
})
