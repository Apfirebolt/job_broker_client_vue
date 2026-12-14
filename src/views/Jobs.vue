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
const teamFilter = ref('');
const activeActionJobId = ref<string | null>(null);
const isDetailModalOpen = ref(false);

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

const displayedJobs = computed<JobSummary[]>(() => {
  let list: JobSummary[];

  switch (activeTab.value) {
    case 'queue':
      list = jobsStore.queue;
      break;
    case 'running':
      list = jobsStore.runningJobs;
      break;
    case 'completed':
      list = jobsStore.completedJobs;
      break;
    default:
      list = jobsStore.jobs;
  }

  const query = teamFilter.value.trim().toLowerCase();
  if (!query) return list;

  return list.filter(
    (job) =>
      job.team.toLowerCase().includes(query) ||
      job.id.toLowerCase().includes(query)
  );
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
      return 'bg-danger/10 text-danger';
    case 'normal':
      return 'bg-primary/10 text-primary';
    case 'low':
      return 'bg-secondary/15 text-ink-muted';
  }
}

function statusBadgeClass(status: JobStatus): string {
  switch (status) {
    case 'running':
      return 'bg-success/15 text-success';
    case 'queued':
      return 'bg-warning/15 text-warning';
    case 'succeeded':
      return 'bg-info/15 text-info';
    case 'failed':
      return 'bg-danger/15 text-danger';
    case 'cancelled':
      return 'bg-secondary/15 text-ink-muted';
  }
}

function canCancel(status: JobStatus): boolean {
  return status === 'queued' || status === 'running';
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
</script>

<template>
  <main class="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
    <!-- Page Header -->
    <section class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="font-heading text-2xl sm:text-3xl font-bold text-ink">
          Job Queue &amp; Workloads
        </h1>
        <p class="font-body text-sm text-ink-muted mt-1">
          Submit GPU jobs, inspect scheduler queue order, and monitor execution lifecycle.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3 self-start sm:self-auto">
        <button
          type="button"
          @click="isReplayTraceModalOpen = true"
          class="font-button px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-colors cursor-pointer"
        >
          Replay Trace
        </button>

        <button
          type="button"
          @click="isCostReportModalOpen = true"
          class="font-button px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-colors cursor-pointer"
        >
          Cost Report
        </button>

        <button
          type="button"
          @click="handleRefresh"
          :disabled="jobsStore.loading"
          class="font-button px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-colors cursor-pointer disabled:opacity-50"
        >
          Refresh
        </button>

        <button
          type="button"
          @click="isAddModalOpen = true"
          class="font-button bg-primary hover:bg-primary-hover text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors shadow-xs cursor-pointer"
        >
          + Submit Job
        </button>
      </div>
    </section>

    <!-- Error Banner -->
    <div
      v-if="jobsStore.error"
      class="rounded-xl bg-white border border-danger/25 px-4 py-3 flex items-center justify-between text-xs font-medium text-danger"
    >
      <span>{{ jobsStore.error }}</span>
      <button
        type="button"
        @click="jobsStore.clearError()"
        class="font-button font-semibold underline ml-4 cursor-pointer"
      >
        Dismiss
      </button>
    </div>

    <!-- Workload KPI Strip -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Queued Jobs
        </p>
        <p class="font-heading text-2xl font-bold text-warning mt-2">
          {{ jobsStore.queuedCount }}
        </p>
        <p class="text-xs text-ink-muted mt-1">
          Awaiting node placement
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Running Jobs
        </p>
        <p class="font-heading text-2xl font-bold text-success mt-2">
          {{ jobsStore.runningCount }}
        </p>
        <p class="text-xs text-ink-muted mt-1">
          Currently executing on ready nodes
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Allocated GPUs
        </p>
        <p class="font-heading text-2xl font-bold text-primary mt-2">
          {{ jobsStore.totalAllocatedGpus }}
          <span class="text-sm font-normal text-ink-muted">GPUs</span>
        </p>
        <p class="text-xs text-ink-muted mt-1">
          Across active workloads
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Completed / Ended
        </p>
        <p class="font-heading text-2xl font-bold text-ink mt-2">
          {{ jobsStore.completedJobs.length }}
        </p>
        <p class="text-xs text-ink-muted mt-1">
          Succeeded, failed, or cancelled
        </p>
      </div>
    </section>

    <!-- Jobs Table Card -->
    <section class="bg-surface-card border border-secondary/20 rounded-xl shadow-xs overflow-hidden">
      <!-- Filter Bar -->
      <div
        class="px-6 py-4 border-b border-secondary/15 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
      >
        <!-- Status Filter Pills -->
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            @click="activeTab = 'all'"
            :class="
              activeTab === 'all'
                ? 'bg-primary text-white font-semibold'
                : 'bg-surface text-ink-muted hover:text-ink'
            "
            class="font-button text-xs px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            All ({{ jobsStore.jobs.length }})
          </button>

          <button
            type="button"
            @click="activeTab = 'queue'"
            :class="
              activeTab === 'queue'
                ? 'bg-primary text-white font-semibold'
                : 'bg-surface text-ink-muted hover:text-ink'
            "
            class="font-button text-xs px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            Scheduler Queue ({{ jobsStore.queue.length }})
          </button>

          <button
            type="button"
            @click="activeTab = 'running'"
            :class="
              activeTab === 'running'
                ? 'bg-primary text-white font-semibold'
                : 'bg-surface text-ink-muted hover:text-ink'
            "
            class="font-button text-xs px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            Running ({{ jobsStore.runningCount }})
          </button>

          <button
            type="button"
            @click="activeTab = 'completed'"
            :class="
              activeTab === 'completed'
                ? 'bg-primary text-white font-semibold'
                : 'bg-surface text-ink-muted hover:text-ink'
            "
            class="font-button text-xs px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            History ({{ jobsStore.completedJobs.length }})
          </button>
        </div>

        <!-- Team / ID Search -->
        <div class="w-full md:w-64">
          <input
            v-model="teamFilter"
            type="text"
            placeholder="Filter by team or job ID..."
            class="w-full rounded-lg border border-secondary/30 bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary transition-colors"
          />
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
        class="py-14 px-6 text-center space-y-3"
      >
        <p class="font-heading text-base font-semibold text-ink">
          No jobs match the current view
        </p>
        <p class="font-body text-xs text-ink-muted max-w-md mx-auto">
          Submit a new GPU job to enqueue it for scheduling, or clear your search filter.
        </p>
        <div class="pt-2">
          <button
            type="button"
            @click="isAddModalOpen = true"
            class="font-button bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            + Submit Job
          </button>
        </div>
      </div>

      <!-- Jobs Table -->
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr
              class="border-b border-secondary/15 bg-surface/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              <th class="py-3 px-5">Job ID</th>
              <th class="py-3 px-4">Team</th>
              <th class="py-3 px-4">GPUs</th>
              <th class="py-3 px-4">Priority</th>
              <th class="py-3 px-4">Status</th>
              <th class="py-3 px-4">Assigned Node</th>
              <th class="py-3 px-4">Submitted (UTC)</th>
              <th class="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody class="divide-y divide-secondary/15 text-sm">
            <tr
              v-for="job in displayedJobs"
              :key="job.id"
              class="hover:bg-surface/40 transition-colors"
            >
              <!-- Job ID (clickable for details) -->
              <td class="py-3.5 px-5">
                <button
                  type="button"
                  @click="handleInspect(job.id)"
                  class="font-mono text-xs font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer"
                >
                  {{ job.id }}
                </button>
              </td>

              <!-- Team -->
              <td class="py-3.5 px-4 font-medium text-xs text-ink">
                {{ job.team }}
              </td>

              <!-- GPUs -->
              <td class="py-3.5 px-4 text-xs text-ink">
                {{ job.gpus }} GPU{{ job.gpus > 1 ? 's' : '' }}
              </td>

              <!-- Priority -->
              <td class="py-3.5 px-4">
                <span
                  :class="priorityBadgeClass(job.priority)"
                  class="inline-block text-xs font-semibold capitalize px-2 py-0.5 rounded"
                >
                  {{ job.priority }}
                </span>
              </td>

              <!-- Status -->
              <td class="py-3.5 px-4">
                <span
                  :class="statusBadgeClass(job.status)"
                  class="inline-block text-xs font-semibold capitalize px-2.5 py-0.5 rounded"
                >
                  {{ job.status }}
                </span>
              </td>

              <!-- Node ID -->
              <td class="py-3.5 px-4 font-mono text-xs">
                <span v-if="job.node_id" class="text-ink">{{ job.node_id }}</span>
                <span v-else class="text-ink-muted">—</span>
              </td>

              <!-- Submitted / Started Timestamps -->
              <td class="py-3.5 px-4 text-xs text-ink-muted whitespace-nowrap">
                <p>{{ formatTimestamp(job.submitted_at) }}</p>
                <p v-if="job.started_at" class="text-[11px] text-ink-muted/80">
                  Started: {{ formatTimestamp(job.started_at) }}
                </p>
              </td>

              <!-- Actions -->
              <td class="py-3.5 px-5 text-right whitespace-nowrap">
                <div class="inline-flex items-center gap-2">
                  <button
                    type="button"
                    @click="handleInspect(job.id)"
                    class="font-button px-2.5 py-1 rounded-lg border border-secondary/30 text-xs font-medium text-ink hover:bg-surface transition-colors cursor-pointer"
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
          class="bg-surface-card border border-secondary/20 rounded-xl max-w-lg w-full shadow-md overflow-hidden"
        >
          <div class="px-6 py-4 border-b border-secondary/15 flex items-center justify-between">
            <h2 class="font-heading text-lg font-bold text-ink">
              Job Execution Details
            </h2>
            <button
              type="button"
              @click="closeDetailModal"
              class="text-ink-muted hover:text-ink text-sm font-semibold p-1.5 rounded-lg hover:bg-surface cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div class="p-6">
            <Loader
              v-if="jobsStore.loading && !jobsStore.selectedJob"
              label="Fetching job telemetry..."
            />

            <div v-else-if="jobsStore.selectedJob" class="space-y-4 text-xs">
              <div class="flex items-center justify-between pb-3 border-b border-secondary/15">
                <div>
                  <p class="font-mono text-sm font-bold text-ink">
                    {{ jobsStore.selectedJob.id }}
                  </p>
                  <p class="text-ink-muted mt-0.5">
                    Key: <span class="font-mono">{{ jobsStore.selectedJob.idempotency_key }}</span>
                  </p>
                </div>
                <span
                  :class="statusBadgeClass(jobsStore.selectedJob.status)"
                  class="text-xs font-semibold capitalize px-2.5 py-1 rounded"
                >
                  {{ jobsStore.selectedJob.status }}
                </span>
              </div>

              <div class="grid grid-cols-2 gap-3 bg-surface p-4 rounded-lg border border-secondary/15">
                <div>
                  <span class="text-ink-muted block">Team</span>
                  <strong class="text-ink text-sm">{{ jobsStore.selectedJob.team }}</strong>
                </div>
                <div>
                  <span class="text-ink-muted block">Node</span>
                  <strong class="font-mono text-ink text-sm">
                    {{ jobsStore.selectedJob.node_id ?? 'Unassigned' }}
                  </strong>
                </div>
                <div>
                  <span class="text-ink-muted block">GPUs / Priority</span>
                  <strong class="text-ink capitalize">
                    {{ jobsStore.selectedJob.gpus }} GPUs · {{ jobsStore.selectedJob.priority }}
                  </strong>
                </div>
                <div>
                  <span class="text-ink-muted block">Est. / Actual</span>
                  <strong class="text-ink">
                    {{ jobsStore.selectedJob.estimated_minutes }}m / {{ jobsStore.selectedJob.actual_minutes }}m
                  </strong>
                </div>
                <div>
                  <span class="text-ink-muted block">Wait Time</span>
                  <strong class="text-ink">
                    {{ formatDurationSeconds(jobsStore.selectedJob.wait_time_seconds) }}
                  </strong>
                </div>
                <div>
                  <span class="text-ink-muted block">Execution Time</span>
                  <strong class="text-ink">
                    {{ formatDurationSeconds(jobsStore.selectedJob.execution_time_seconds) }}
                  </strong>
                </div>
                <div>
                  <span class="text-ink-muted block">GPU-Hours</span>
                  <strong class="text-ink">
                    {{ jobsStore.selectedJob.gpu_hours.toFixed(3) }} hrs
                  </strong>
                </div>
                <div>
                  <span class="text-ink-muted block">Attributed Cost</span>
                  <strong class="text-primary text-sm">
                    ${{ jobsStore.selectedJob.cost.toFixed(2) }}
                  </strong>
                </div>
              </div>

              <div
                v-if="jobsStore.selectedJob.error_message"
                class="rounded-lg bg-danger/10 border border-danger/25 p-3 text-danger"
              >
                <strong>Error:</strong> {{ jobsStore.selectedJob.error_message }}
              </div>

              <div class="space-y-1 text-ink-muted pt-1">
                <p><strong>Submitted:</strong> {{ formatTimestamp(jobsStore.selectedJob.submitted_at) }}</p>
                <p><strong>Started:</strong> {{ formatTimestamp(jobsStore.selectedJob.started_at) }}</p>
                <p><strong>Finished:</strong> {{ formatTimestamp(jobsStore.selectedJob.finished_at) }}</p>
              </div>
            </div>
          </div>

          <div class="px-6 py-3.5 bg-surface border-t border-secondary/15 flex justify-end gap-2">
            <button
              v-if="jobsStore.selectedJob && canCancel(jobsStore.selectedJob.status)"
              type="button"
              @click="handleCancel(jobsStore.selectedJob.id)"
              class="font-button px-4 py-1.5 rounded-lg border border-warning/40 text-xs font-semibold text-warning hover:bg-warning/10 cursor-pointer"
            >
              Cancel Job
            </button>
            <button
              type="button"
              @click="closeDetailModal"
              class="font-button px-4 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </main>
</template>