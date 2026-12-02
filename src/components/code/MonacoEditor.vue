<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import loader from '@monaco-editor/loader'
import type * as Monaco from 'monaco-editor'
import { useThemeStore } from '@/stores/theme'

const props = withDefaults(defineProps<{ modelValue: string; language?: string; height?: string }>(), {
  language: 'javascript',
  height: '320px',
})
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const container = ref<HTMLElement | null>(null)
const themeStore = useThemeStore()
let editor: Monaco.editor.IStandaloneCodeEditor | null = null
let suppress = false

const lightTheme: Monaco.editor.IStandaloneThemeData = {
  base: 'vs',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '8b95a5', fontStyle: 'italic' },
    { token: 'keyword', foreground: '2563eb', fontStyle: 'bold' },
    { token: 'string', foreground: '0f9d58' },
    { token: 'number', foreground: 'b45309' },
  ],
  colors: { 'editor.background': '#ffffff', 'editor.lineHighlightBackground': '#f6f7f9' },
}

const darkTheme: Monaco.editor.IStandaloneThemeData = {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '6c7585', fontStyle: 'italic' },
    { token: 'keyword', foreground: '5b8cff', fontStyle: 'bold' },
    { token: 'string', foreground: '34d399' },
    { token: 'number', foreground: 'fbbf24' },
  ],
  colors: { 'editor.background': '#0d1117', 'editor.lineHighlightBackground': '#111827' },
}

onMounted(async () => {
  const monaco = await loader.init()
  monaco.languages.typescript?.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
  })
  monaco.editor.defineTheme('ddb-light', lightTheme)
  monaco.editor.defineTheme('ddb-dark', darkTheme)

  if (!container.value) return
  const instance = monaco.editor.create(container.value, {
    value: props.modelValue,
    language: props.language,
    theme: themeStore.theme === 'dark' ? 'ddb-dark' : 'ddb-light',
    automaticLayout: true,
    minimap: { enabled: false },
    fontSize: 13,
    fontFamily: "'JetBrains Mono', ui-monospace, monospace",
    scrollBeyondLastLine: false,
    padding: { top: 12, bottom: 12 },
    lineNumbersMinChars: 3,
    renderLineHighlight: 'all',
    tabSize: 2,
    scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
  })

  editor = instance
  instance.onDidChangeModelContent(() => {
    if (suppress) return
    emit('update:modelValue', instance.getValue())
  })
})

watch(
  () => props.modelValue,
  (val) => {
    if (editor && editor.getValue() !== val) {
      suppress = true
      editor.setValue(val)
      suppress = false
    }
  },
)

watch(
  () => themeStore.theme,
  (t) => {
    loader.init().then((monaco) => monaco.editor.setTheme(t === 'dark' ? 'ddb-dark' : 'ddb-light'))
  },
)

onBeforeUnmount(() => editor?.dispose())
</script>

<template>
  <div ref="container" class="w-full overflow-hidden rounded-xl border border-[var(--color-border)]" :style="{ height }" />
</template>
