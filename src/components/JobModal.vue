<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import {
  useJobsStore,
  type GpuCount,
  type JobDetail,
  type JobPriority,
} from '../stores/jobs';
import Loader from '../components/Loader.vue';

const jobTeams = ['vision', 'nlp', 'forecast', 'platform', 'speech'] as const;
export type JobTeam = (typeof jobTeams)[number];

interface Props {
  open: boolean;
  defaultTeam?: JobTeam;
}

const props = withDefaults(defineProps<Props>(), {
  defaultTeam: 'vision',
});

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'created', job: JobDetail): void;
}>();

const jobsStore = useJobsStore();

const gpuOptions: GpuCount[] = [1, 2, 4, 8];
const priorityOptions: { value: JobPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

const showSimulationFields = ref(false);

const form = reactive({
  team: props.defaultTeam,
  gpus: 1 as GpuCount,
  estimated_minutes: 30,
  priority: 'normal' as JobPriority,
  idempotency_key: '',
  actual_minutes: undefined as number | undefined,
  outcome: '',
});

function generateIdempotencyKey(): string {
  return `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      jobsStore.clearError();
      form.team = props.defaultTeam;
      form.idempotency_key = generateIdempotencyKey();
      form.actual_minutes = undefined;
      form.outcome = '';
    }
  }
);

function handleClose() {
  if (jobsStore.actionLoading) return;
  emit('close');
}

async function handleSubmit() {
  if (!form.team.trim() || !form.idempotency_key.trim() || form.estimated_minutes < 1) {
    return;
  }

  const created = await jobsStore.submitJob({
    team: form.team.trim(),
    gpus: form.gpus,
    estimated_minutes: form.estimated_minutes,
    priority: form.priority,
    idempotency_key: form.idempotency_key.trim(),
    submitted_at: new Date().toISOString(),
    ...(form.actual_minutes !== undefined && form.actual_minutes > 0
      ? { actual_minutes: form.actual_minutes }
      : {}),
    ...(form.outcome.trim() ? { outcome: form.outcome.trim() } : {}),
  });

  if (created) {
    emit('created', created);
    emit('close');
  }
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
        aria-labelledby="add-job-modal-title"
        class="bg-surface-card border border-secondary/20 rounded-xl max-w-lg w-full shadow-md overflow-hidden"
      >
        <!-- Header -->
        <div class="px-6 py-4 border-b border-secondary/15 flex items-center justify-between">
          <div>
            <h2 id="add-job-modal-title" class="font-heading text-lg font-bold text-ink">
              Submit New Job
            </h2>
            <p class="font-body text-xs text-ink-muted mt-0.5">
              Enqueue a GPU workload with idempotent key protection.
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

        <!-- Form -->
        <form @submit.prevent="handleSubmit" class="p-6 space-y-5">
          <div
            v-if="jobsStore.error"
            class="rounded-lg bg-danger/10 border border-danger/25 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {{ jobsStore.error }}
          </div>

          <!-- Team Select -->
          <div>
            <label
              for="job-team"
              class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
            >
              Team
            </label>
            <select
              id="job-team"
              v-model="form.team"
              required
              class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-primary transition-colors"
            >
              <option
                v-for="team in jobTeams"
                :key="team"
                :value="team"
              >
                {{ team }}
              </option>
            </select>
          </div>

          <!-- GPU Selector -->
          <div>
            <span class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
              GPUs Requested
            </span>
            <div class="grid grid-cols-4 gap-2.5">
              <button
                v-for="count in gpuOptions"
                :key="count"
                type="button"
                @click="form.gpus = count"
                :class="
                  form.gpus === count
                    ? 'border-primary bg-primary/10 text-primary font-semibold'
                    : 'border-secondary/30 bg-surface text-ink hover:border-secondary'
                "
                class="font-button py-2 px-3 rounded-lg border text-sm transition-colors cursor-pointer"
              >
                {{ count }} GPU{{ count > 1 ? 's' : '' }}
              </button>
            </div>
          </div>

          <!-- Estimated Duration & Priority -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                for="job-duration"
                class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Est. Duration (min)
              </label>
              <input
                id="job-duration"
                v-model.number="form.estimated_minutes"
                type="number"
                min="1"
                required
                class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <div>
              <label
                for="job-priority"
                class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Priority
              </label>
              <select
                id="job-priority"
                v-model="form.priority"
                class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-primary transition-colors"
              >
                <option
                  v-for="opt in priorityOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </option>
              </select>
            </div>
          </div>

          <!-- Idempotency Key -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label
                for="job-idempotency"
                class="block text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Idempotency Key
              </label>
              <button
                type="button"
                @click="form.idempotency_key = generateIdempotencyKey()"
                class="font-button text-[11px] font-semibold text-primary hover:text-primary-hover cursor-pointer"
              >
                Regenerate
              </button>
            </div>
            <input
              id="job-idempotency"
              v-model="form.idempotency_key"
              type="text"
              required
              class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2 font-mono text-xs text-ink focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          <!-- Optional Trace / Simulation Overrides -->
          <div class="border-t border-secondary/15 pt-3">
            <button
              type="button"
              @click="showSimulationFields = !showSimulationFields"
              class="font-button text-xs font-medium text-ink-muted hover:text-ink flex items-center gap-1 cursor-pointer"
            >
              <span>{{ showSimulationFields ? '▾' : '▸' }}</span>
              <span>Simulation Overrides (optional)</span>
            </button>

            <div v-if="showSimulationFields" class="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  for="job-actual"
                  class="block text-[11px] font-semibold uppercase text-ink-muted mb-1"
                >
                  Actual Minutes
                </label>
                <input
                  id="job-actual"
                  v-model.number="form.actual_minutes"
                  type="number"
                  min="0"
                  placeholder="Auto"
                  class="w-full rounded-lg border border-secondary/30 bg-surface px-3 py-2 text-xs text-ink"
                />
              </div>

              <div>
                <label
                  for="job-outcome"
                  class="block text-[11px] font-semibold uppercase text-ink-muted mb-1"
                >
                  Outcome
                </label>
                <select
                  id="job-outcome"
                  v-model="form.outcome"
                  class="w-full rounded-lg border border-secondary/30 bg-surface px-3 py-2 text-xs text-ink"
                >
                  <option value="">Default (succeeded)</option>
                  <option value="succeeded">succeeded</option>
                  <option value="failed">failed</option>
                  <option value="cancelled">cancelled</option>
                </select>
              </div>
            </div>
          </div>

          <!-- Footer Buttons -->
          <div class="pt-2 flex items-center justify-end gap-3 border-t border-secondary/15">
            <button
              type="button"
              @click="handleClose"
              :disabled="jobsStore.actionLoading"
              class="font-button px-4 py-2 rounded-lg border border-secondary/30 text-sm font-medium text-ink hover:bg-surface transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="jobsStore.actionLoading"
              class="font-button inline-flex items-center justify-center bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-sm font-semibold px-5 py-2 rounded-lg transition-colors shadow-xs cursor-pointer"
            >
              <Loader
                v-if="jobsStore.actionLoading"
                variant="inline"
                size="sm"
                label="Submitting..."
              />
              <span v-else>Submit Job</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>