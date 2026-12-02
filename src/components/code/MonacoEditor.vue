<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import loader from '@monaco-editor/loader'
import type * as Monaco from 'monaco-editor'

const props = withDefaults(defineProps<{ modelValue: string; language?: string; height?: string }>(), {
  language: 'javascript',
  height: '320px',
})
const emit = defineEmits<{ 'update:modelValue': [value: string]; status: [value: { line: number; column: number; selection: number }] }>()

const container = ref<HTMLElement | null>(null)
let editor: Monaco.editor.IStandaloneCodeEditor | null = null
let suppress = false

const ideTheme: Monaco.editor.IStandaloneThemeData = {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: 'c98b93', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'ff8fa3', fontStyle: 'bold' },
    { token: 'string', foreground: 'ffcf9e' },
    { token: 'number', foreground: 'ffd28a' },
    { token: 'type', foreground: 'ffc4a3' },
    { token: 'identifier', foreground: 'f7e9ea' },
    { token: 'delimiter', foreground: 'd9a3a9' },
    { token: 'tag', foreground: 'ff8fa3' },
  ],
  colors: {
    'editor.background': '#2b0d10',
    'editor.foreground': '#f7e9ea',
    'editorLineNumber.foreground': '#8f5a60',
    'editorLineNumber.activeForeground': '#ffcf9e',
    'editor.lineHighlightBackground': '#3a1216',
    'editor.selectionBackground': '#6d1f27',
    'editor.inactiveSelectionBackground': '#4a161b',
    'editorCursor.foreground': '#ffcf9e',
    'editor.selectionHighlightBackground': '#5a1a20',
    'editorIndentGuide.background1': '#43161b',
    'editorIndentGuide.activeBackground1': '#6d1f27',
    'editorWidget.background': '#2b0d10',
    'editorWidget.border': '#6d1f27',
    'editorSuggestWidget.background': '#2b0d10',
    'editorSuggestWidget.selectedBackground': '#4a161b',
    'scrollbarSlider.background': '#6d1f2755',
    'scrollbarSlider.hoverBackground': '#8f5a6080',
    'scrollbarSlider.activeBackground': '#ffcf9e55',
  },
}

onMounted(async () => {
  const monaco = await loader.init()
  monaco.languages.typescript?.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
  })
  monaco.editor.defineTheme('ddb-ide', ideTheme)

  if (!container.value) return
  const instance = monaco.editor.create(container.value, {
    value: props.modelValue,
    language: props.language,
    theme: 'ddb-ide',
    automaticLayout: true,
    minimap: { enabled: false },
    fontSize: 13,
    lineHeight: 20,
    fontFamily: "'JetBrains Mono', ui-monospace, monospace",
    scrollBeyondLastLine: false,
    padding: { top: 10, bottom: 10 },
    lineNumbersMinChars: 3,
    renderLineHighlight: 'all',
    tabSize: 2,
    cursorBlinking: 'smooth',
    scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
  })

  editor = instance
  instance.onDidChangeModelContent(() => {
    if (suppress) return
    emit('update:modelValue', instance.getValue())
  })
  instance.onDidChangeCursorPosition((e: Monaco.editor.ICursorPositionChangedEvent) => {
    const pos = e.position
    emit('status', { line: pos.lineNumber, column: pos.column, selection: instance.getModel()?.getValueLength() ?? 0 })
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

onBeforeUnmount(() => editor?.dispose())
</script>

<template>
  <div ref="container" class="h-full w-full overflow-hidden" :style="{ height }" />
</template>
