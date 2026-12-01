import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
    { path: '/module/:id', name: 'module', component: () => import('@/views/ModuleView.vue') },
    { path: '/simulator', name: 'simulator', component: () => import('@/views/SimulatorView.vue') },
    { path: '/challenge/:id', name: 'challenge', component: () => import('@/views/ChallengeView.vue') },
    { path: '/comparison', name: 'comparison', component: () => import('@/views/ComparisonView.vue') },
    { path: '/cheatsheets', name: 'cheatsheets', component: () => import('@/views/CheatsheetsView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

export default router
