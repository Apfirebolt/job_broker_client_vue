<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();

const goBack = () => {
  if (window.history.length > 1) {
    router.back();
  } else {
    router.push('/');
  }
};
</script>

<template>
  <main class="min-h-screen bg-surface text-ink flex items-center justify-center px-6 py-12">
    <div
      class="max-w-lg w-full bg-surface-card border border-secondary/20 rounded-xl shadow-sm p-8 sm:p-10 text-center"
    >
      <!-- Status Badge -->
      <div
        class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-danger/10 text-danger text-xs font-semibold tracking-wide uppercase mb-6"
      >
        <span class="h-2 w-2 rounded-full bg-danger animate-pulse" />
        Node / Route Unreachable
      </div>

      <!-- 404 Hero Number -->
      <h1 class="font-heading text-6xl sm:text-7xl font-bold text-primary tracking-tight">
        404
      </h1>

      <!-- Title & Description -->
      <h2 class="font-heading text-xl sm:text-2xl font-semibold text-ink mt-4">
        Job or endpoint not found
      </h2>
      <p class="font-body text-ink-muted text-sm sm:text-base mt-3 leading-relaxed">
        The resource you requested isn’t scheduled on any active cluster node—it may have been
        reaped, terminated, or never existed in this broker instance.
      </p>

      <!-- Diagnostic Status Strip -->
      <div
        class="mt-6 rounded-lg bg-surface border border-secondary/15 px-4 py-3 text-left font-mono text-xs text-ink-muted flex items-center justify-between"
      >
        <span>STATUS: <strong class="text-warning font-semibold">404_NOT_FOUND</strong></span>
        <span>CLUSTER: <strong class="text-ink font-medium">NORTHWIND-01</strong></span>
      </div>

      <!-- Action Buttons -->
      <div class="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
        <router-link
          to="/"
          class="font-button w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-semibold transition-colors shadow-xs"
        >
          Back to Queue Overview
        </router-link>

        <button
          type="button"
          @click="goBack"
          class="font-button w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-ink text-sm font-medium transition-colors cursor-pointer"
        >
          Go Back
        </button>
      </div>
    </div>
  </main>
</template>