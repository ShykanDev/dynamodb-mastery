<script setup lang="ts">
import { computed, ref } from 'vue'
import MonacoEditor from './MonacoEditor.vue'

const props = withDefaults(defineProps<{ modelValue: string; fileName?: string; height?: string }>(), {
  fileName: 'GetProducts.mjs',
  height: '380px',
})
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const line = ref(1)
const column = ref(1)

const tabs = [{ name: 'GetProducts.mjs', active: true }, { name: 'SeedPhones.mjs', active: false }]

const code = computed({
  get: () => props.modelValue,
  set: (v: string) => emit('update:modelValue', v),
})

function onStatus(s: { line: number; column: number }) {
  line.value = s.line
  column.value = s.column
}
</script>

<template>
  <div class="ide-frame select-none overflow-hidden rounded-xl border border-[#5a161c] shadow-2xl">
    <div class="ide-titlebar flex items-center gap-3 px-3 py-2.5">
      <div class="flex items-center gap-1.5">
        <span class="h-3 w-3 rounded-full bg-[#ff5f56]" />
        <span class="h-3 w-3 rounded-full bg-[#ffbd2e]" />
        <span class="h-3 w-3 rounded-full bg-[#27c93f]" />
      </div>
      <div class="mx-auto flex items-center gap-2 rounded-md bg-[#1f090b]/60 px-4 py-1 text-xs text-[#e7b9bd]">
        <span class="h-2 w-2 rounded-full border border-[#e7b9bd]" /> shop-api
      </div>
      <div class="text-[11px] font-medium text-[#f0c4c7]">Update</div>
    </div>

    <div class="ide-tabs flex items-center gap-1 px-2 pt-1.5">
      <div
        v-for="t in tabs"
        :key="t.name"
        class="flex items-center gap-2 rounded-t-md px-3 py-1.5 text-xs"
        :class="t.active ? 'bg-[#2b0d10] text-[#f7e9ea]' : 'bg-[#4a161b]/60 text-[#d9a3a9]'"
      >
        <span class="font-bold text-[11px]">JS</span>
        {{ t.name }}
        <span v-if="t.active" class="text-[#d9a3a9]">×</span>
      </div>
    </div>

    <div class="ide-breadcrumb flex items-center gap-1.5 px-4 py-1.5 text-[11px] text-[#c98b93]">
      <span>JS</span><span class="text-[#8f5a60]">›</span><span>{{ fileName }}</span><span class="text-[#8f5a60]">›</span><span class="text-[#e7b9bd]">...</span>
    </div>

    <div class="ide-editor" :style="{ height }">
      <MonacoEditor v-model="code" height="100%" @status="onStatus" />
    </div>

    <div class="ide-statusbar flex items-center gap-4 px-3 py-1 text-[11px] text-[#f0c4c7]">
      <span class="flex items-center gap-1">ⓘ</span>
      <span>ⓧ 0 △ 0</span>
      <span class="flex items-center gap-1">Line {{ line }}, Col {{ column }}</span>
      <span>Spaces: 2</span>
      <span>UTF-8</span>
      <span>LF</span>
      <span class="flex items-center gap-1">{ } JavaScript</span>
      <span class="ml-auto hidden sm:inline">Kiro IDE</span>
    </div>
  </div>
</template>

<style scoped>
.ide-frame {
  background: #2b0d10;
}
.ide-titlebar {
  background: #5a0f16;
  border-bottom: 1px solid #7a1a22;
}
.ide-tabs {
  background: #4a1217;
  border-bottom: 1px solid #6d1f27;
}
.ide-breadcrumb {
  background: #2b0d10;
  border-bottom: 1px solid #43161b;
}
.ide-editor {
  background: #2b0d10;
}
.ide-statusbar {
  background: #5a0f16;
  border-top: 1px solid #7a1a22;
}
</style>
