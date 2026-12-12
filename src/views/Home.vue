<script setup lang="ts">
const stats = [
  { label: 'Active Nodes', value: '4 / 10', detail: '17 total GPUs provisioned' },
  { label: 'Running Jobs', value: '3', detail: '2 queued waiting' },
  { label: 'Current Burn Rate', value: '$15.58/hr', detail: 'Includes spot discounts' },
  { label: '24h Total Spend', value: '$157.95', detail: 'Across 4 active teams' },
];

const quickLinks = [
  {
    title: 'Job Queue & Submissions',
    description: 'Submit new GPU workloads, inspect queue order, and manage active or queued jobs.',
    to: '/jobs',
    cta: 'Manage Jobs',
  },
  {
    title: 'Cluster Nodes',
    description: 'Monitor node readiness, GPU slot allocation, spot status, and idle reaper timers.',
    to: '/nodes',
    cta: 'View Nodes',
  },
  {
    title: 'Cost & Trace Reports',
    description: 'Review GPU-hours, idle cost attribution per team, and replay the 01a_trace dataset.',
    to: '/costs',
    cta: 'Open Reports',
  },
];
</script>

<template>
  <div class="min-h-screen bg-surface text-ink">
    <!-- Main Content -->
    <main class="max-w-5xl mx-auto px-6 py-10 space-y-10">
      <!-- Intro Banner -->
      <section class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="font-heading text-2xl sm:text-3xl font-bold text-ink">
            Cluster Overview
          </h1>
          <p class="text-ink-muted text-sm mt-1">
            Automated GPU scheduling, node lifecycle management, and per-team cost accounting.
          </p>
        </div>

        <router-link
          to="/jobs"
          class="font-button inline-flex items-center justify-center bg-primary hover:bg-primary-hover text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors shadow-xs self-start sm:self-auto"
        >
          Go to Jobs →
        </router-link>
      </section>

      <!-- 4 High-Level KPIs -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          v-for="stat in stats"
          :key="stat.label"
          class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs"
        >
          <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {{ stat.label }}
          </p>
          <p class="font-heading text-2xl font-bold text-ink mt-2">
            {{ stat.value }}
          </p>
          <p class="text-xs text-ink-muted mt-1">
            {{ stat.detail }}
          </p>
        </div>
      </section>

      <!-- Navigation Cards to Dedicated Pages -->
      <section class="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div
          v-for="item in quickLinks"
          :key="item.to"
          class="bg-surface-card border border-secondary/20 rounded-xl p-6 shadow-xs flex flex-col justify-between"
        >
          <div>
            <h2 class="font-heading text-lg font-semibold text-ink">
              {{ item.title }}
            </h2>
            <p class="text-sm text-ink-muted mt-2 leading-relaxed">
              {{ item.description }}
            </p>
          </div>

          <div class="mt-6">
            <router-link
              :to="item.to"
              class="font-button inline-flex items-center text-sm font-semibold text-primary hover:text-primary-hover transition-colors"
            >
              {{ item.cta }} →
            </router-link>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>