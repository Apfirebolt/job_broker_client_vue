<script setup lang="ts">
import { reactive, watch } from 'vue';
import { useJobsStore } from '../stores/jobs';
import Loader from './Loader.vue';

interface Props {
  open: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (e: 'close'): void }>();

const jobsStore = useJobsStore();

function toDateTimeLocal(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function resetRange() {
  const end = new Date();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
  form.startTime = toDateTimeLocal(start);
  form.endTime = toDateTimeLocal(end);
}

const form = reactive({
  startTime: '',
  endTime: '',
});

resetRange();

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetRange();
      jobsStore.costReport = null;
      jobsStore.clearError();
    }
  }
);

function handleClose() {
  if (jobsStore.actionLoading) return;
  emit('close');
}

async function handleSubmit() {
  if (!form.startTime || !form.endTime) return;

  await jobsStore.generateCostReport({
    start_time: new Date(form.startTime).toISOString(),
    end_time: new Date(form.endTime).toISOString(),
  });
}

function formatCurrency(value: number): string {
  return `$${value.toFixed(2)}`;
}

function formatDurationSeconds(seconds: number): string {
  if (!seconds || seconds <= 0) return '0s';
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return minutes === 0 ? `${remainingSeconds}s` : `${minutes}m ${remainingSeconds}s`;
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="props.open"
      @click.self="handleClose"
      class="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cost-report-modal-title"
        class="bg-surface-card border border-secondary/20 rounded-xl max-w-5xl w-full max-h-[90vh] shadow-md overflow-hidden flex flex-col"
      >
        <div class="px-6 py-4 border-b border-secondary/15 flex items-center justify-between">
          <div>
            <h2 id="cost-report-modal-title" class="font-heading text-lg font-bold text-ink">
              Job Cost Report
            </h2>
            <p class="font-body text-xs text-ink-muted mt-0.5">
              Generate cluster and team cost attribution for a time range.
            </p>
          </div>
          <button
            type="button"
            @click="handleClose"
            aria-label="Close modal"
            class="text-ink-muted hover:text-ink text-sm font-semibold p-1.5 rounded-lg hover:bg-surface transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form @submit.prevent="handleSubmit" class="px-6 py-4 border-b border-secondary/15">
          <div
            v-if="jobsStore.error"
            class="mb-4 rounded-lg bg-danger/10 border border-danger/25 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {{ jobsStore.error }}
          </div>

          <div class="flex flex-col sm:flex-row sm:items-end gap-3">
            <div class="flex-1">
              <label for="cost-report-start" class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
                Start Time
              </label>
              <input
                id="cost-report-start"
                v-model="form.startTime"
                type="datetime-local"
                required
                class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <div class="flex-1">
              <label for="cost-report-end" class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
                End Time
              </label>
              <input
                id="cost-report-end"
                v-model="form.endTime"
                type="datetime-local"
                required
                class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <button
              type="submit"
              :disabled="jobsStore.actionLoading"
              class="font-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 transition-colors cursor-pointer sm:min-w-32"
            >
              <Loader v-if="jobsStore.actionLoading" variant="inline" size="sm" label="Generating..." />
              <span v-else>Generate Report</span>
            </button>
          </div>
        </form>

        <div class="overflow-y-auto p-6">
          <Loader v-if="jobsStore.actionLoading && !jobsStore.costReport" label="Generating cost report..." />

          <div v-else-if="jobsStore.costReport" class="space-y-5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="bg-surface border border-secondary/15 rounded-lg p-4">
                <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">Total Cluster Cost</p>
                <p class="font-heading text-2xl font-bold text-primary mt-2">
                  {{ formatCurrency(jobsStore.costReport.total_cluster_cost) }}
                </p>
              </div>
              <div class="bg-surface border border-secondary/15 rounded-lg p-4">
                <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">Total Idle Cost</p>
                <p class="font-heading text-2xl font-bold text-warning mt-2">
                  {{ formatCurrency(jobsStore.costReport.total_idle_cost) }}
                </p>
              </div>
            </div>

            <div v-if="jobsStore.costReport.teams.length === 0" class="py-10 text-center text-sm text-ink-muted">
              No team cost data was found for this range.
            </div>

            <div v-else class="overflow-x-auto border border-secondary/15 rounded-lg">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-secondary/15 bg-surface/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th class="py-3 px-4">Team</th>
                    <th class="py-3 px-3">GPU Hours</th>
                    <th class="py-3 px-3">Job Cost</th>
                    <th class="py-3 px-3">Idle Cost</th>
                    <th class="py-3 px-3">Total</th>
                    <th class="py-3 px-3">Jobs</th>
                    <th class="py-3 px-3">Succeeded</th>
                    <th class="py-3 px-3">Failed</th>
                    <th class="py-3 px-3">Cancelled</th>
                    <th class="py-3 px-3">P50 / P95 / P99 Wait</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-secondary/15 text-xs">
                  <tr v-for="team in jobsStore.costReport.teams" :key="team.team" class="hover:bg-surface/40">
                    <td class="py-3.5 px-4 font-semibold text-ink">{{ team.team }}</td>
                    <td class="py-3.5 px-3">{{ team.gpu_hours.toFixed(3) }}</td>
                    <td class="py-3.5 px-3">{{ formatCurrency(team.direct_job_cost) }}</td>
                    <td class="py-3.5 px-3">{{ formatCurrency(team.idle_allocated_cost) }}</td>
                    <td class="py-3.5 px-3 font-semibold text-primary">{{ formatCurrency(team.total_cost) }}</td>
                    <td class="py-3.5 px-3">{{ team.total_jobs }}</td>
                    <td class="py-3.5 px-3 text-success">{{ team.succeeded_jobs }}</td>
                    <td class="py-3.5 px-3 text-danger">{{ team.failed_jobs }}</td>
                    <td class="py-3.5 px-3 text-ink-muted">{{ team.cancelled_jobs }}</td>
                    <td class="py-3.5 px-3 whitespace-nowrap">
                      {{ formatDurationSeconds(team.p50_wait_time_seconds) }} /
                      {{ formatDurationSeconds(team.p95_wait_time_seconds) }} /
                      {{ formatDurationSeconds(team.p99_wait_time_seconds) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div v-else class="py-12 text-center text-sm text-ink-muted">
            Select a time range and generate the report.
          </div>
        </div>

        <div class="px-6 py-3.5 bg-surface border-t border-secondary/15 flex justify-end">
          <button
            type="button"
            @click="handleClose"
            class="font-button px-4 py-1.5 rounded-lg border border-secondary/30 text-xs font-semibold text-ink hover:bg-surface-card cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
