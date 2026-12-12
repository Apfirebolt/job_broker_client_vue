<script setup lang="ts">
const currentYear = new Date().getFullYear();
</script>

<template>
  <footer class="bg-surface-card border-t border-secondary/20 mt-auto">
    <div
      class="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted"
    >
      <!-- Left: Brand & Policy Summary -->
      <div class="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
        <span class="font-heading font-semibold text-ink">
          Northwind Labs · Job Broker
        </span>
        <span class="hidden sm:inline text-secondary/40">|</span>
        <span>Max 10 Nodes · Per-Second Billing (10m min)</span>
      </div>

      <!-- Right: Quick Links & Status -->
      <div class="flex items-center gap-5">
        <span class="inline-flex items-center gap-1.5 text-ink">
          <span class="h-2 w-2 rounded-full bg-success" />
          Scheduler Online
        </span>
        <router-link to="/costs" class="hover:text-ink transition-colors">
          Cost Policy
        </router-link>
        <span>© {{ currentYear }} Northwind</span>
      </div>
    </div>
  </footer>
</template>