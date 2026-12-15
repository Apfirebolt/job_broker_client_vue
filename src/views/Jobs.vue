<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  useJobsStore,
  type JobPriority,
  type JobStatus,
  type JobSummary,
} from '../stores/jobs';
import AddJobModal from '../components/JobModal.vue';
import CostReportModal from '../components/CostReportModal.vue';
import ReplayTraceModal from '../components/ReplayTraceModal.vue';
import Loader from '../components/Loader.vue';

const POLL_INTERVAL_MS = 30_000;

const jobsStore = useJobsStore();

const isAddModalOpen = ref(false);
const isCostReportModalOpen = ref(false);
const isReplayTraceModalOpen = ref(false);
const activeTab = ref<'all' | 'queue' | 'running' | 'completed'>('all');
const priorityFilter = ref<'all' | JobPriority>('all');
const teamFilter = ref('');
const activeActionJobId = ref<string | null>(null);
const isDetailModalOpen = ref(false);
const copiedText = ref<string | null>(null);

let pollTimer: ReturnType<typeof setInterval> | null = null;

async function syncJobsData() {
  if (jobsStore.loading) return;

  const tasks: Promise<unknown>[] = [
    jobsStore.fetchJobs(),
    jobsStore.fetchQueue(),
  ];

  if (isDetailModalOpen.value && jobsStore.selectedJob?.id) {
    tasks.push(jobsStore.fetchJobById(jobsStore.selectedJob.id));
  }

  await Promise.all(tasks);
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void syncJobsData();
  }
}

onMounted(async () => {
  await syncJobsData();

  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      void syncJobsData();
    }
  }, POLL_INTERVAL_MS);

  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onUnmounted(() => {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});

const baseJobs = computed<JobSummary[]>(() => {
  switch (activeTab.value) {
    case 'queue':
      return jobsStore.queue;
    case 'running':
      return jobsStore.runningJobs;
    case 'completed':
      return jobsStore.completedJobs;
    default:
      return jobsStore.jobs;
  }
});

const displayedJobs = computed<JobSummary[]>(() => {
  const query = teamFilter.value.trim().toLowerCase();

  return baseJobs.value.filter((job) => {
    const matchesPriority =
      priorityFilter.value === 'all' || job.priority === priorityFilter.value;

    if (!matchesPriority) return false;
    if (!query) return true;

    return (
      job.team.toLowerCase().includes(query) ||
      job.id.toLowerCase().includes(query) ||
      (job.node_id && job.node_id.toLowerCase().includes(query))
    );
  });
});

const activeWorkloadsTotal = computed<number>(() => {
  return jobsStore.queuedCount + jobsStore.runningCount;
});

const queueSharePercent = computed<number>(() => {
  if (activeWorkloadsTotal.value <= 0) return 0;
  return Math.min(100, Math.round((jobsStore.queuedCount / activeWorkloadsTotal.value) * 100));
});

const runningSharePercent = computed<number>(() => {
  if (activeWorkloadsTotal.value <= 0) return 0;
  return Math.min(100, Math.round((jobsStore.runningCount / activeWorkloadsTotal.value) * 100));
});

const selectedJobProgressPercent = computed<number>(() => {
  const job = jobsStore.selectedJob;
  if (!job) return 0;
  if (job.status === 'succeeded') return 100;
  if (!job.estimated_minutes || job.estimated_minutes <= 0) return 0;
  return Math.min(100, Math.round((job.actual_minutes / job.estimated_minutes) * 100));
});

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function formatDurationSeconds(seconds: number): string {
  if (!seconds || seconds <= 0) return '0s';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function priorityBadgeClass(priority: JobPriority): string {
  switch (priority) {
    case 'high':
      return 'bg-danger/10 text-danger border-danger/25';
    case 'normal':
      return 'bg-primary/10 text-primary border-primary/25';
    case 'low':
      return 'bg-secondary/15 text-ink-muted border-secondary/25';
  }
}

function statusBadgeClass(status: JobStatus): string {
  switch (status) {
    case 'running':
      return 'bg-success/15 text-success border-success/25';
    case 'queued':
      return 'bg-warning/15 text-warning border-warning/25';
    case 'succeeded':
      return 'bg-info/15 text-info border-info/25';
    case 'failed':
      return 'bg-danger/15 text-danger border-danger/25';
    case 'cancelled':
      return 'bg-secondary/15 text-ink-muted border-secondary/20';
  }
}

function statusDotClass(status: JobStatus): string {
  switch (status) {
    case 'running':
      return 'bg-success animate-pulse';
    case 'queued':
      return 'bg-warning animate-pulse';
    case 'succeeded':
      return 'bg-info';
    case 'failed':
      return 'bg-danger';
    case 'cancelled':
      return 'bg-ink-muted/60';
  }
}

function canCancel(status: JobStatus): boolean {
  return status === 'queued' || status === 'running';
}

async function copyToClipboard(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    copiedText.value = value;
    setTimeout(() => {
      if (copiedText.value === value) {
        copiedText.value = null;
      }
    }, 1500);
  } catch {
    // Clipboard access unavailable
  }
}

async function handleRefresh() {
  await syncJobsData();
}

async function handleInspect(jobId: string) {
  isDetailModalOpen.value = true;
  await jobsStore.fetchJobById(jobId);
}

function closeDetailModal() {
  isDetailModalOpen.value = false;
  jobsStore.clearSelectedJob();
}

async function handleCancel(jobId: string) {
  activeActionJobId.value = jobId;
  await jobsStore.cancelJob({
    job_id: jobId,
    reason: 'Cancelled by user from web console',
  });
  activeActionJobId.value = null;
}

async function handleDelete(jobId: string) {
  activeActionJobId.value = jobId;
  await jobsStore.deleteJobById(jobId);
  activeActionJobId.value = null;
}

async function handleJobCreated() {
  await jobsStore.fetchQueue();
}

function resetFilters() {
  teamFilter.value = '';
  priorityFilter.value = 'all';
}
</script>

<template>
  <main class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
    <!-- Page Header -->
    <section class="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-2">
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-success/10 border border-success/25 px-2.5 py-0.5 text-[11px] font-semibold text-success"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
            Auto-sync · 30s
          </span>
          <span
            v-if="jobsStore.queuedCount > 0"
            class="inline-flex items-center rounded-full bg-warning/15 border border-warning/25 px-2.5 py-0.5 text-[11px] font-semibold text-warning"
          >
            {{ jobsStore.queuedCount }} Pending Dispatch
          </span>
        </div>

        <h1 class="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-ink">
          Job Queue &amp; Workloads
        </h1>
        <p class="font-body text-sm text-ink-muted">
          Submit GPU jobs, inspect scheduler queue order, and monitor execution lifecycle.
        </p>
      </div>

      <!-- Primary & Secondary Actions -->
      <div class="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
        <button
          type="button"
          @click="isReplayTraceModalOpen = true"
          class="font-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-all cursor-pointer"
        >
          <svg class="h-3.5 w-3.5 text-ink-muted" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z"
            />
          </svg>
          <span>Replay Trace</span>
        </button>

        <!-- Delete All Jobs -->
        <button
          type="button"
          @click="jobsStore.deleteAllJobs()"
          class="font-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-all cursor-pointer"
        >
          <svg class="h-3.5 w-3.5 text-ink-muted" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M6 2a1 1 0 00-1 1v1H3.5A1.5 1.5 0 002 5.5v11A1.5 1.5 0 003.5 18h13a1.5 1.5 0 001.5-1.5v-11A1.5 1.5 0 0016.5 4H15V3a1 1 0 00-1-1H6zm2 4a.5.5 0 011 0v8a.5.5 0 01-1 0V6zm4 0a.5.5 0 011 0v8a.5.5 0 01-1 0V6z"
            />
          </svg>
          <span>Delete All Jobs</span>
        </button>

        <button
          type="button"
          @click="isCostReportModalOpen = true"
          class="font-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-all cursor-pointer"
        >
          <svg class="h-3.5 w-3.5 text-ink-muted" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M15.5 2A1.5 1.5 0 0014 3.5v13a1.5 1.5 0 001.5 1.5h1a1.5 1.5 0 001.5-1.5v-13A1.5 1.5 0 0016.5 2h-1zM9.5 6A1.5 1.5 0 008 7.5v9A1.5 1.5 0 009.5 18h1a1.5 1.5 0 001.5-1.5v-9A1.5 1.5 0 0010.5 6h-1zM3.5 10A1.5 1.5 0 002 11.5v5A1.5 1.5 0 003.5 18h1A1.5 1.5 0 006 16.5v-5A1.5 1.5 0 004.5 10h-1z"
            />
          </svg>
          <span>Cost Report</span>
        </button>

        <button
          type="button"
          @click="handleRefresh"
          :disabled="jobsStore.loading"
          class="font-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-all cursor-pointer disabled:opacity-50"
        >
          <svg
            :class="{ 'animate-spin': jobsStore.loading }"
            class="h-3.5 w-3.5 text-ink-muted"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M15.312 11.424a5.5 5.5 0 01-9.201 2.466l-.312-.311h2.433a.75.75 0 000-1.5H3.989a.75.75 0 00-.75.75v4.242a.75.75 0 001.5 0v-2.43l.31.31a7 7 0 0011.712-3.138.75.75 0 00-1.449-.39zm1.23-3.723a.75.75 0 00.219-.53V2.929a.75.75 0 00-1.5 0V5.36l-.31-.31A7 7 0 003.239 8.188a.75.75 0 101.448.389A5.5 5.5 0 0113.89 6.11l.311.31h-2.432a.75.75 0 000 1.5h4.243a.75.75 0 00.53-.219z"
              clip-rule="evenodd"
            />
          </svg>
          <span>Refresh</span>
        </button>

        <button
          type="button"
          @click="isAddModalOpen = true"
          class="font-button inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white text-sm font-semibold px-4 py-2 rounded-lg transition-all shadow-xs cursor-pointer"
        >
          <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z"
            />
          </svg>
          <span>Submit Job</span>
        </button>
      </div>
    </section>

    <!-- Error Banner -->
    <div
      v-if="jobsStore.error"
      role="alert"
      class="rounded-xl bg-danger/10 border border-danger/25 px-4 py-3 flex items-center justify-between gap-4 text-xs font-medium text-danger"
    >
      <div class="flex items-center gap-2.5">
        <svg class="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path
            fill-rule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z"
            clip-rule="evenodd"
          />
        </svg>
        <span>{{ jobsStore.error }}</span>
      </div>
      <button
        type="button"
        @click="jobsStore.clearError()"
        class="font-button font-semibold underline shrink-0 cursor-pointer"
      >
        Dismiss
      </button>
    </div>

    <!-- Workload KPI Strip -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <!-- Queued Jobs -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Queued Jobs
            </p>
            <span class="h-8 w-8 rounded-lg bg-warning/10 text-warning flex items-center justify-center">
              <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fill-rule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm.75-13a.75.75 0 00-1.5 0v5c0 .414.336.75.75.75h4a.75.75 0 000-1.5h-3.25V5z"
                  clip-rule="evenodd"
                />
              </svg>
            </span>
          </div>
          <p class="font-heading text-2xl font-bold text-warning tabular-nums mt-2">
            {{ jobsStore.queuedCount }}
          </p>
        </div>

        <div class="mt-3 space-y-1.5">
          <div class="w-full h-1.5 bg-secondary/20 rounded-full overflow-hidden">
            <div
              class="h-full bg-warning transition-all duration-300"
              :style="{ width: `${queueSharePercent}%` }"
            />
          </div>
          <p class="text-xs text-ink-muted">
            Awaiting node placement
          </p>
        </div>
      </div>

      <!-- Running Jobs -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Running Jobs
            </p>
            <span class="h-8 w-8 rounded-lg bg-success/10 text-success flex items-center justify-center">
              <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fill-rule="evenodd"
                  d="M2 10a8 8 0 1116 0 8 8 0 01-16 0zm6.39-2.908a.75.75 0 01.766.027l3.5 2.25a.75.75 0 010 1.262l-3.5 2.25A.75.75 0 018 12.25v-4.5a.75.75 0 01.39-.658z"
                  clip-rule="evenodd"
                />
              </svg>
            </span>
          </div>
          <p class="font-heading text-2xl font-bold text-success tabular-nums mt-2">
            {{ jobsStore.runningCount }}
          </p>
        </div>

        <div class="mt-3 space-y-1.5">
          <div class="w-full h-1.5 bg-secondary/20 rounded-full overflow-hidden">
            <div
              class="h-full bg-success transition-all duration-300"
              :style="{ width: `${runningSharePercent}%` }"
            />
          </div>
          <p class="text-xs text-ink-muted">
            Currently executing on ready nodes
          </p>
        </div>
      </div>

      <!-- Allocated GPUs -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Allocated GPUs
            </p>
            <span class="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  d="M11.983 1.907a.75.75 0 00-1.292-.657l-8.5 9.5A.75.75 0 002.75 12h6.572l-1.305 6.093a.75.75 0 001.292.657l8.5-9.5A.75.75 0 0017.25 8h-6.572l1.305-6.093z"
                />
              </svg>
            </span>
          </div>
          <p class="font-heading text-2xl font-bold text-primary tabular-nums mt-2">
            {{ jobsStore.totalAllocatedGpus }}
            <span class="text-sm font-normal text-ink-muted">GPUs</span>
          </p>
        </div>

        <p class="text-xs text-ink-muted mt-3">
          Across {{ jobsStore.runningCount }} active workload{{ jobsStore.runningCount === 1 ? '' : 's' }}
        </p>
      </div>

      <!-- Completed / Ended -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Completed / Ended
            </p>
            <span class="h-8 w-8 rounded-lg bg-info/10 text-info flex items-center justify-center">
              <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fill-rule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z"
                  clip-rule="evenodd"
                />
              </svg>
            </span>
          </div>
          <p class="font-heading text-2xl font-bold text-ink tabular-nums mt-2">
            {{ jobsStore.completedJobs.length }}
          </p>
        </div>

        <p class="text-xs text-ink-muted mt-3">
          Succeeded, failed, or cancelled
        </p>
      </div>
    </section>

    <!-- Jobs Table Card -->
    <section class="bg-surface-card border border-secondary/20 rounded-xl shadow-xs overflow-hidden">
      <!-- Filter Bar -->
      <div class="px-6 py-4 border-b border-secondary/15 space-y-3">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <!-- Segmented View Tabs -->
          <div class="inline-flex flex-wrap items-center p-1 rounded-lg bg-surface border border-secondary/20 self-start">
            <button
              type="button"
              @click="activeTab = 'all'"
              :class="
                activeTab === 'all'
                  ? 'bg-primary text-white font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              "
              class="font-button text-xs px-3 py-1.5 rounded-md transition-all cursor-pointer"
            >
              All ({{ jobsStore.jobs.length }})
            </button>

            <button
              type="button"
              @click="activeTab = 'queue'"
              :class="
                activeTab === 'queue'
                  ? 'bg-primary text-white font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              "
              class="font-button text-xs px-3 py-1.5 rounded-md transition-all cursor-pointer"
            >
              Scheduler Queue ({{ jobsStore.queue.length }})
            </button>

            <button
              type="button"
              @click="activeTab = 'running'"
              :class="
                activeTab === 'running'
                  ? 'bg-primary text-white font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              "
              class="font-button text-xs px-3 py-1.5 rounded-md transition-all cursor-pointer"
            >
              Running ({{ jobsStore.runningCount }})
            </button>

            <button
              type="button"
              @click="activeTab = 'completed'"
              :class="
                activeTab === 'completed'
                  ? 'bg-primary text-white font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              "
              class="font-button text-xs px-3 py-1.5 rounded-md transition-all cursor-pointer"
            >
              History ({{ jobsStore.completedJobs.length }})
            </button>
          </div>

          <!-- Search & Priority Filter Controls -->
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div class="relative">
              <svg
                class="h-3.5 w-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fill-rule="evenodd"
                  d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
                  clip-rule="evenodd"
                />
              </svg>
              <input
                v-model="teamFilter"
                type="text"
                placeholder="Filter team, job ID, or node..."
                class="w-full sm:w-60 rounded-lg border border-secondary/25 bg-surface pl-8 pr-7 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
              />
              <button
                v-if="teamFilter"
                type="button"
                @click="teamFilter = ''"
                aria-label="Clear search"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink text-xs px-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <select
              v-model="priorityFilter"
              aria-label="Filter by priority"
              class="rounded-lg border border-secondary/25 bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer"
            >
              <option value="all">All Priorities</option>
              <option value="high">High Priority</option>
              <option value="normal">Normal Priority</option>
              <option value="low">Low Priority</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <p v-if="activeTab === 'queue'">
            Ordered by scheduler dispatch priority (high → normal → low) and submission timestamp.
          </p>
          <p v-else>
            Click any Job ID or Details button to inspect wait time, GPU-hours, and attributed cost.
          </p>
          <p v-if="teamFilter || priorityFilter !== 'all'" class="font-medium text-ink">
            Showing {{ displayedJobs.length }} of {{ baseJobs.length }} jobs
          </p>
        </div>
      </div>

      <!-- Loading State -->
      <Loader
        v-if="jobsStore.loading && jobsStore.jobs.length === 0"
        label="Loading broker jobs..."
        sublabel="Fetching queued, running, and completed workloads."
      />

      <!-- Empty State -->
      <div
        v-else-if="displayedJobs.length === 0"
        class="py-16 px-6 text-center space-y-3"
      >
        <div
          class="mx-auto h-11 w-11 rounded-xl bg-surface border border-secondary/20 flex items-center justify-center text-ink-muted"
        >
          <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              fill-rule="evenodd"
              d="M6 3.75A2.75 2.75 0 018.75 1h2.5A2.75 2.75 0 0114 3.75v.443c.572.055 1.14.122 1.706.2C17.053 4.582 18 5.75 18 7.07v3.469c0 1.126-.694 2.191-1.83 2.54-1.952.599-4.024.921-6.17.921s-4.219-.322-6.17-.921C2.694 12.73 2 11.665 2 10.539V7.07c0-1.321.947-2.489 2.294-2.676A41.047 41.047 0 016 4.193V3.75zm6.5 0v.325a41.622 41.622 0 00-5 0V3.75c0-.69.56-1.25 1.25-1.25h2.5c.69 0 1.25.56 1.25 1.25zM10 10a1 1 0 00-1 1v.01a1 1 0 001 1h.01a1 1 0 001-1V11a1 1 0 00-1-1H10z"
              clip-rule="evenodd"
            />
          </svg>
        </div>

        <template v-if="baseJobs.length > 0">
          <p class="font-heading text-base font-semibold text-ink">
            No matching jobs
          </p>
          <p class="font-body text-xs text-ink-muted max-w-md mx-auto">
            No workloads match your current search query or priority filter.
          </p>
          <div class="pt-2">
            <button
              type="button"
              @click="resetFilters"
              class="font-button border border-secondary/30 bg-surface hover:bg-surface-card text-ink text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        </template>

        <template v-else>
          <p class="font-heading text-base font-semibold text-ink">
            No jobs in this view
          </p>
          <p class="font-body text-xs text-ink-muted max-w-md mx-auto">
            Submit a new GPU job to enqueue it for scheduling across available cluster nodes.
          </p>
          <div class="pt-2">
            <button
              type="button"
              @click="isAddModalOpen = true"
              class="font-button bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
            >
              + Submit First Job
            </button>
          </div>
        </template>
      </div>

      <!-- Jobs Table -->
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr
              class="border-b border-secondary/15 bg-surface/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              <th v-if="activeTab === 'queue'" class="py-3 pl-5 pr-2 w-12">Pos</th>
              <th class="py-3 px-5">Job ID</th>
              <th class="py-3 px-4">Team</th>
              <th class="py-3 px-4">GPU Request</th>
              <th class="py-3 px-4">Priority</th>
              <th class="py-3 px-4">Status</th>
              <th class="py-3 px-4">Assigned Node</th>
              <th class="py-3 px-4">Timeline (UTC)</th>
              <th class="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody class="divide-y divide-secondary/15 text-sm">
            <tr
              v-for="(job, index) in displayedJobs"
              :key="job.id"
              :class="{ 'opacity-75': ['succeeded', 'failed', 'cancelled'].includes(job.status) }"
              class="group hover:bg-surface/40 transition-colors"
            >
              <!-- Queue Dispatch Rank -->
              <td v-if="activeTab === 'queue'" class="py-3.5 pl-5 pr-2 whitespace-nowrap">
                <span
                  class="inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded-md bg-surface border border-secondary/20 font-mono text-[11px] font-bold text-ink-muted tabular-nums"
                >
                  #{{ index + 1 }}
                </span>
              </td>

              <!-- Job ID (clickable for details + hover copy) -->
              <td class="py-3.5 px-5 whitespace-nowrap">
                <div class="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    @click="handleInspect(job.id)"
                    class="font-mono text-xs font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer"
                  >
                    {{ job.id }}
                  </button>

                  <button
                    type="button"
                    @click.stop="copyToClipboard(job.id)"
                    title="Copy Job ID"
                    class="opacity-0 group-hover:opacity-100 focus:opacity-100 text-[10px] font-medium px-1.5 py-0.5 rounded bg-surface border border-secondary/20 text-ink-muted hover:text-ink transition-all cursor-pointer"
                  >
                    {{ copiedText === job.id ? 'Copied' : 'Copy' }}
                  </button>
                </div>
              </td>

              <!-- Team -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <span
                  class="inline-flex items-center gap-1.5 rounded-md bg-surface border border-secondary/20 px-2 py-0.5 font-medium text-ink text-xs"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-primary" />
                  {{ job.team }}
                </span>
              </td>

              <!-- GPUs with Slot Pips -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-ink tabular-nums">
                    {{ job.gpus }} GPU{{ job.gpus > 1 ? 's' : '' }}
                  </span>
                  <div v-if="job.gpus > 0 && job.gpus <= 8" class="flex items-center gap-0.5">
                    <span
                      v-for="pip in job.gpus"
                      :key="pip"
                      :class="job.status === 'running' ? 'bg-success' : 'bg-primary/60'"
                      class="h-2 w-1.5 rounded-2xs"
                    />
                  </div>
                </div>
              </td>

              <!-- Priority -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <span
                  :class="priorityBadgeClass(job.priority)"
                  class="inline-block text-xs font-semibold capitalize px-2.5 py-0.5 rounded-full border"
                >
                  {{ job.priority }}
                </span>
              </td>

              <!-- Status -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <span
                  :class="statusBadgeClass(job.status)"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold capitalize px-2.5 py-0.5 rounded-full border"
                >
                  <span :class="statusDotClass(job.status)" class="h-1.5 w-1.5 rounded-full" />
                  {{ job.status }}
                </span>
              </td>

              <!-- Node ID -->
              <td class="py-3.5 px-4 font-mono text-xs whitespace-nowrap">
                <span
                  v-if="job.node_id"
                  class="inline-block px-2 py-0.5 rounded bg-surface border border-secondary/20 text-ink"
                >
                  {{ job.node_id }}
                </span>
                <span v-else class="font-sans italic text-ink-muted">Unassigned</span>
              </td>

              <!-- Submitted / Started Timestamps -->
              <td class="py-3.5 px-4 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                <p>{{ formatTimestamp(job.submitted_at) }}</p>
                <p v-if="job.started_at" class="text-[11px] text-ink-muted/80 mt-0.5">
                  Started: {{ formatTimestamp(job.started_at) }}
                </p>
              </td>

              <!-- Actions -->
              <td class="py-3.5 px-5 text-right whitespace-nowrap">
                <div class="inline-flex items-center gap-2">
                  <button
                    type="button"
                    @click="handleInspect(job.id)"
                    class="font-button px-2.5 py-1 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-medium text-ink transition-colors cursor-pointer"
                  >
                    Details
                  </button>

                  <button
                    v-if="canCancel(job.status)"
                    type="button"
                    @click="handleCancel(job.id)"
                    :disabled="activeActionJobId === job.id"
                    class="font-button inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-warning/40 text-xs font-semibold text-warning hover:bg-warning/10 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Loader
                      v-if="activeActionJobId === job.id"
                      variant="inline"
                      size="sm"
                      label="Cancelling..."
                    />
                    <span v-else>Cancel</span>
                  </button>

                  <button
                    v-else
                    type="button"
                    @click="handleDelete(job.id)"
                    :disabled="activeActionJobId === job.id"
                    class="font-button inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-danger/30 text-xs font-semibold text-danger hover:bg-danger/10 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Loader
                      v-if="activeActionJobId === job.id"
                      variant="inline"
                      size="sm"
                      label="Deleting..."
                    />
                    <span v-else>Delete</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Submit Job Modal -->
    <AddJobModal
      :open="isAddModalOpen"
      @close="isAddModalOpen = false"
      @created="handleJobCreated"
    />

    <CostReportModal
      :open="isCostReportModalOpen"
      @close="isCostReportModalOpen = false"
    />

    <ReplayTraceModal
      :open="isReplayTraceModalOpen"
      @close="isReplayTraceModalOpen = false"
    />

    <!-- Job Detail Modal -->
    <Teleport to="body">
      <div
        v-if="isDetailModalOpen"
        @click.self="closeDetailModal"
        class="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div
          role="dialog"
          aria-modal="true"
          class="bg-surface-card border border-secondary/20 rounded-2xl max-w-xl w-full shadow-lg overflow-hidden"
        >
          <div class="px-6 py-4 border-b border-secondary/15 flex items-center justify-between">
            <div>
              <h2 class="font-heading text-lg font-bold text-ink">
                Job Execution Details
              </h2>
              <p class="text-xs text-ink-muted">
                Telemetry, placement metadata, and cost attribution
              </p>
            </div>
            <button
              type="button"
              @click="closeDetailModal"
              aria-label="Close modal"
              class="text-ink-muted hover:text-ink text-sm font-semibold h-8 w-8 rounded-lg hover:bg-surface flex items-center justify-center transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div class="p-6">
            <Loader
              v-if="jobsStore.loading && !jobsStore.selectedJob"
              label="Fetching job telemetry..."
            />

            <div v-else-if="jobsStore.selectedJob" class="space-y-5 text-xs">
              <!-- Top Summary Header -->
              <div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-secondary/15">
                <div class="space-y-1">
                  <div class="flex items-center gap-2">
                    <p class="font-mono text-sm font-bold text-ink">
                      {{ jobsStore.selectedJob.id }}
                    </p>
                    <button
                      type="button"
                      @click="copyToClipboard(jobsStore.selectedJob.id)"
                      class="text-[11px] font-medium px-2 py-0.5 rounded bg-surface border border-secondary/20 text-ink-muted hover:text-ink transition-colors cursor-pointer"
                    >
                      {{ copiedText === jobsStore.selectedJob.id ? 'Copied' : 'Copy ID' }}
                    </button>
                  </div>
                  <p class="text-ink-muted">
                    Idempotency Key:
                    <span class="font-mono text-ink">{{ jobsStore.selectedJob.idempotency_key }}</span>
                  </p>
                </div>

                <span
                  :class="statusBadgeClass(jobsStore.selectedJob.status)"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold capitalize px-3 py-1 rounded-full border"
                >
                  <span :class="statusDotClass(jobsStore.selectedJob.status)" class="h-1.5 w-1.5 rounded-full" />
                  {{ jobsStore.selectedJob.status }}
                </span>
              </div>

              <!-- Runtime Progress Meter -->
              <div class="rounded-xl bg-surface border border-secondary/15 p-3.5 space-y-2">
                <div class="flex items-center justify-between text-xs tabular-nums">
                  <span class="font-semibold text-ink">Runtime Progress</span>
                  <span class="text-ink-muted">
                    {{ jobsStore.selectedJob.actual_minutes }}m / {{ jobsStore.selectedJob.estimated_minutes }}m est.
                    ({{ selectedJobProgressPercent }}%)
                  </span>
                </div>
                <div class="w-full h-2 bg-secondary/20 rounded-full overflow-hidden">
                  <div
                    :class="jobsStore.selectedJob.status === 'failed' ? 'bg-danger' : 'bg-primary'"
                    class="h-full transition-all duration-300"
                    :style="{ width: `${selectedJobProgressPercent}%` }"
                  />
                </div>
              </div>

              <!-- Telemetry Grid -->
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div class="bg-surface p-3.5 rounded-xl border border-secondary/15">
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Team</span>
                  <strong class="text-ink text-sm mt-0.5 block">{{ jobsStore.selectedJob.team }}</strong>
                </div>

                <div class="bg-surface p-3.5 rounded-xl border border-secondary/15">
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Assigned Node</span>
                  <strong class="font-mono text-ink text-sm mt-0.5 block">
                    {{ jobsStore.selectedJob.node_id ?? 'Unassigned' }}
                  </strong>
                </div>

                <div class="bg-surface p-3.5 rounded-xl border border-secondary/15">
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Resources</span>
                  <strong class="text-ink capitalize text-sm mt-0.5 block">
                    {{ jobsStore.selectedJob.gpus }} GPU{{ jobsStore.selectedJob.gpus > 1 ? 's' : '' }} · {{ jobsStore.selectedJob.priority }}
                  </strong>
                </div>

                <div class="bg-surface p-3.5 rounded-xl border border-secondary/15">
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Queue Wait</span>
                  <strong class="text-ink text-sm tabular-nums mt-0.5 block">
                    {{ formatDurationSeconds(jobsStore.selectedJob.wait_time_seconds) }}
                  </strong>
                </div>

                <div class="bg-surface p-3.5 rounded-xl border border-secondary/15">
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Execution Time</span>
                  <strong class="text-ink text-sm tabular-nums mt-0.5 block">
                    {{ formatDurationSeconds(jobsStore.selectedJob.execution_time_seconds) }}
                  </strong>
                </div>

                <div class="bg-surface p-3.5 rounded-xl border border-secondary/15">
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Attributed Cost</span>
                  <strong class="text-primary text-sm tabular-nums mt-0.5 block">
                    ${{ jobsStore.selectedJob.cost.toFixed(2) }}
                    <span class="text-[11px] font-normal text-ink-muted">
                      ({{ jobsStore.selectedJob.gpu_hours.toFixed(3) }} GPU-h)
                    </span>
                  </strong>
                </div>
              </div>

              <!-- Error Message -->
              <div
                v-if="jobsStore.selectedJob.error_message"
                class="rounded-xl bg-danger/10 border border-danger/25 p-3.5 text-danger space-y-1"
              >
                <p class="font-semibold">Execution Error</p>
                <p class="font-mono text-[11px] break-words">{{ jobsStore.selectedJob.error_message }}</p>
              </div>

              <!-- Lifecycle Timestamps -->
              <div class="rounded-xl bg-surface/60 border border-secondary/15 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                <div>
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Submitted</span>
                  <span class="font-medium text-ink mt-0.5 block">
                    {{ formatTimestamp(jobsStore.selectedJob.submitted_at) }}
                  </span>
                </div>
                <div>
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Started</span>
                  <span class="font-medium text-ink mt-0.5 block">
                    {{ formatTimestamp(jobsStore.selectedJob.started_at) }}
                  </span>
                </div>
                <div>
                  <span class="text-[11px] uppercase tracking-wider text-ink-muted block">Finished</span>
                  <span class="font-medium text-ink mt-0.5 block">
                    {{ formatTimestamp(jobsStore.selectedJob.finished_at) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="px-6 py-3.5 bg-surface border-t border-secondary/15 flex justify-end gap-2.5">
            <button
              v-if="jobsStore.selectedJob && canCancel(jobsStore.selectedJob.status)"
              type="button"
              @click="handleCancel(jobsStore.selectedJob.id)"
              :disabled="activeActionJobId === jobsStore.selectedJob.id"
              class="font-button px-4 py-1.5 rounded-lg border border-warning/40 text-xs font-semibold text-warning hover:bg-warning/10 disabled:opacity-50 transition-colors cursor-pointer"
            >
              Cancel Job
            </button>
            <button
              type="button"
              @click="closeDetailModal"
              class="font-button px-4 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </main>
</template>