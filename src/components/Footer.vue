<script setup lang="ts">
const currentYear = new Date().getFullYear();

const navigation = [
  { label: 'Overview', to: '/' },
  { label: 'Jobs & Queue', to: '/jobs' },
  { label: 'Cluster Nodes', to: '/nodes' },
  { label: 'Cost & Trace', to: '/costs' },
];
</script>

<template>
  <footer class="bg-surface-card border-t border-secondary/20 mt-auto text-ink-muted">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-secondary/15">
        <!-- Column 1: Brand & Description -->
        <div class="space-y-3">
          <div class="flex items-center gap-2.5">
            <div
              class="h-7 w-7 rounded-lg bg-primary flex items-center justify-center text-white font-heading font-bold text-xs"
            >
              JB
            </div>
            <span class="font-heading font-bold text-base text-ink">
              Northwind Jobs
            </span>
          </div>
          <p class="font-body text-xs leading-relaxed max-w-xs">
            Tenant-isolated GPU workload scheduling, automated node lifecycle management, and per-team cost accounting.
          </p>
        </div>

        <!-- Column 2: Platform Links -->
        <div>
          <h3 class="font-heading text-xs font-semibold uppercase tracking-wider text-ink mb-3">
            Console
          </h3>
          <ul class="space-y-2 text-xs">
            <li v-for="item in navigation" :key="item.to">
              <router-link
                :to="item.to"
                class="hover:text-primary transition-colors"
              >
                {{ item.label }}
              </router-link>
            </li>
          </ul>
        </div>

        <!-- Column 3: Cluster Rules Summary -->
        <div>
          <h3 class="font-heading text-xs font-semibold uppercase tracking-wider text-ink mb-3">
            Cluster Policies
          </h3>
          <ul class="space-y-2 text-xs">
            <li class="flex justify-between">
              <span>Node Cap</span>
              <span class="font-medium text-ink">10 Alive Max</span>
            </li>
            <li class="flex justify-between">
              <span>Billing Granularity</span>
              <span class="font-medium text-ink">Per-Second (10m min)</span>
            </li>
            <li class="flex justify-between">
              <span>Isolation Policy</span>
              <span class="font-medium text-ink">Single-Team per Node</span>
            </li>
          </ul>
        </div>
      </div>

      <!-- Bottom Status & Copyright Bar -->
      <div
        class="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs"
      >
        <div class="flex items-center gap-2 text-ink">
          <span class="relative flex h-2 w-2">
            <span
              class="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"
            />
            <span class="relative inline-flex rounded-full h-2 w-2 bg-success" />
          </span>
          <span class="font-medium">Scheduler &amp; Idle Reaper Active</span>
          <span class="text-secondary/50">·</span>
          <span class="text-ink-muted">UTC Clock</span>
        </div>

        <p>© {{ currentYear }} Northwind Labs. All rights reserved.</p>
      </div>
    </div>
  </footer>
</template>