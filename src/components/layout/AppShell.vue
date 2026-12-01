<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { LayoutDashboard, Terminal, GitCompareArrows, BookOpen, Database, Menu, X } from 'lucide-vue-next'
import ThemeToggle from '@/components/common/ThemeToggle.vue'
import { cn } from '@/lib/utils'

const route = useRoute()
const mobileOpen = ref(false)

const nav = [
  { name: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, to: '/' },
  { name: 'simulator', label: 'Simulador', icon: Terminal, to: '/simulator' },
  { name: 'comparison', label: 'Firestore vs DynamoDB', icon: GitCompareArrows, to: '/comparison' },
  { name: 'cheatsheets', label: 'Cheat Sheets', icon: BookOpen, to: '/cheatsheets' },
]

const isActive = (name: string) => {
  if (name === 'dashboard') return route.name === 'dashboard' || route.name === 'module' || route.name === 'challenge'
  return route.name === name
}

const currentLabel = computed(() => {
  const found = nav.find((n) => n.name === route.name)
  return found?.label ?? 'Módulo'
})
</script>

<template>
  <div class="flex min-h-screen">
    <aside
      :class="
        cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface-raised)] transition-transform duration-300 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )
      "
    >
      <div class="flex items-center gap-2.5 px-5 py-5">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-accent)]">
          <Database class="h-5 w-5 text-[var(--color-accent-contrast)]" />
        </div>
        <div>
          <div class="text-sm font-bold leading-tight">DynamoDB</div>
          <div class="text-xs font-medium text-[var(--color-text-muted)]">Mastery</div>
        </div>
        <button class="ml-auto lg:hidden" aria-label="Cerrar menú" @click="mobileOpen = false"><X class="h-5 w-5" /></button>
      </div>

      <nav class="flex-1 space-y-1 px-3">
        <RouterLink
          v-for="item in nav"
          :key="item.name"
          :to="item.to"
          :class="
            cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
              isActive(item.name)
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]',
            )
          "
          @click="mobileOpen = false"
        >
          <component :is="item.icon" class="h-4.5 w-4.5 shrink-0" />
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="border-t border-[var(--color-border)] p-3">
        <div class="rounded-xl bg-[var(--color-surface-muted)] p-3 text-xs text-[var(--color-text-muted)]">
          <div class="mb-1 font-semibold text-[var(--color-text)]">Modo Mock</div>
          Sin costos de AWS. Datos locales en tu navegador.
        </div>
      </div>
    </aside>

    <div v-if="mobileOpen" class="fixed inset-0 z-30 bg-black/40 lg:hidden" @click="mobileOpen = false" />

    <div class="flex flex-1 flex-col lg:pl-64">
      <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_80%,transparent)] px-4 backdrop-blur-lg lg:px-8">
        <button class="lg:hidden" aria-label="Abrir menú" @click="mobileOpen = true"><Menu class="h-5 w-5" /></button>
        <h1 class="text-sm font-semibold text-[var(--color-text-muted)]">{{ currentLabel }}</h1>
        <div class="ml-auto flex items-center gap-2">
          <ThemeToggle />
        </div>
      </header>

      <main class="flex-1 px-4 py-6 lg:px-8 lg:py-8">
        <slot />
      </main>
    </div>
  </div>
</template>
