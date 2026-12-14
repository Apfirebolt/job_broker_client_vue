<script setup lang="ts">
const capabilities = [
  {
    title: 'Priority & Fair-Share Scheduling',
    description:
      'Automatically orders incoming GPU workloads by priority level and team fairness while preventing starvation across departments.',
  },
  {
    title: 'Tenant-Isolated Compute',
    description:
      'Enforces strict single-team isolation per compute node so sensitive workloads and datasets never share hardware across teams.',
  },
  {
    title: 'Lifecycle & Cost Optimization',
    description:
      'Dynamically provisions right-sized instances, leverages interruptible spot capacity, and reclaims idle infrastructure automatically.',
  },
];

const workflowSteps = [
  {
    step: '01',
    title: 'Submit Workloads',
    detail:
      'Teams submit compute tasks with GPU requirements, runtime estimates, and idempotency keys to prevent duplicate runs.',
  },
  {
    step: '02',
    title: 'Automated Placement',
    detail:
      'The background broker evaluates queue priorities, matches available capacity, and provisions new instances when needed.',
  },
  {
    step: '03',
    title: 'Track & Attribute Costs',
    detail:
      'Every second of compute and idle time is accounted for and attributed directly back to the requesting team.',
  },
];
</script>

<template>
  <div class="min-h-screen bg-surface text-ink">
    <main class="max-w-5xl mx-auto px-6 py-12 space-y-12">
      <!-- Hero Introduction -->
      <section class="bg-surface-card border border-secondary/20 rounded-xl p-8 sm:p-10 shadow-xs">
        <span
          class="inline-block text-xs font-semibold uppercase tracking-wider text-primary bg-primary/10 px-3 py-1 rounded-full"
        >
          Northwind Labs · Compute Orchestration
        </span>

        <h1 class="font-heading text-3xl sm:text-4xl font-bold text-ink mt-4 max-w-2xl leading-tight">
          Intelligent GPU Workload Scheduling &amp; Cloud Cost Control
        </h1>

        <p class="font-body text-sm sm:text-base text-ink-muted mt-4 max-w-2xl leading-relaxed">
          Northwind Job Broker is a centralized orchestration platform designed to manage shared GPU
          infrastructure across engineering and research teams. It automates workload queuing,
          enforces tenant isolation, and optimizes cloud spend without manual intervention.
        </p>

        <div class="mt-7 flex flex-wrap items-center gap-3">
          <router-link
            to="/login"
            class="font-button inline-flex items-center justify-center bg-primary hover:bg-primary-hover text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors shadow-xs"
          >
            Sign In to Console →
          </router-link>

          <router-link
            to="/register"
            class="font-button inline-flex items-center justify-center border border-secondary/30 bg-surface hover:bg-surface-card text-ink text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
          >
            Create Account
          </router-link>
        </div>
      </section>

      <!-- Core Capabilities -->
      <section class="space-y-4">
        <div>
          <h2 class="font-heading text-xl font-bold text-ink">
            Platform Capabilities
          </h2>
          <p class="font-body text-sm text-ink-muted mt-1">
            Built to balance fast turnaround times with strict budget and isolation guardrails.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div
            v-for="item in capabilities"
            :key="item.title"
            class="bg-surface-card border border-secondary/20 rounded-xl p-6 shadow-xs"
          >
            <h3 class="font-heading text-base font-semibold text-ink">
              {{ item.title }}
            </h3>
            <p class="font-body text-sm text-ink-muted mt-2 leading-relaxed">
              {{ item.description }}
            </p>
          </div>
        </div>
      </section>

      <!-- How It Works -->
      <section class="bg-surface-card border border-secondary/20 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
        <div>
          <h2 class="font-heading text-xl font-bold text-ink">
            How It Works
          </h2>
          <p class="font-body text-sm text-ink-muted mt-1">
            End-to-end automated execution from submission to cost attribution.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div
            v-for="item in workflowSteps"
            :key="item.step"
            class="border-t-2 border-primary/40 pt-4"
          >
            <span class="font-mono text-xs font-bold text-primary">
              STEP {{ item.step }}
            </span>
            <h3 class="font-heading text-base font-semibold text-ink mt-1">
              {{ item.title }}
            </h3>
            <p class="font-body text-xs sm:text-sm text-ink-muted mt-1.5 leading-relaxed">
              {{ item.detail }}
            </p>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>