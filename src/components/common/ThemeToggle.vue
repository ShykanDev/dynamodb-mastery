<script setup lang="ts">
import { Sun, Moon } from 'lucide-vue-next'
import { useThemeStore } from '@/stores/theme'
import BaseButton from '@/components/ui/BaseButton.vue'

const theme = useThemeStore()
</script>

<template>
  <BaseButton variant="ghost" size="icon" :aria-label="theme.theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'" @click="theme.toggle()">
    <Sun v-if="theme.theme === 'dark'" class="h-5 w-5" />
    <Moon v-else class="h-5 w-5" />
  </BaseButton>
</template>
