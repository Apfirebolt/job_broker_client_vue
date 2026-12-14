<script setup lang="ts">
import { ref, watch } from 'vue';
import { useJobsStore } from '../stores/jobs';
import Loader from './Loader.vue';

interface Props {
  open: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (e: 'close'): void }>();

const jobsStore = useJobsStore();
const selectedFile = ref<File | null>(null);
const validationError = ref<string | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      selectedFile.value = null;
      validationError.value = null;
      jobsStore.clearReplayResult();
      jobsStore.clearError();
    }
  }
);

function handleClose() {
  if (jobsStore.actionLoading) return;
  emit('close');
}

function selectFile(file: File | undefined) {
  validationError.value = null;

  if (!file) {
    selectedFile.value = null;
    return;
  }

  const isCsv = file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv';
  if (!isCsv) {
    selectedFile.value = null;
    validationError.value = 'Please select a CSV file.';
    if (fileInput.value) fileInput.value.value = '';
    return;
  }

  selectedFile.value = file;
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  selectFile(input.files?.[0]);
}

function handleDrop(event: DragEvent) {
  if (jobsStore.actionLoading) return;
  selectFile(event.dataTransfer?.files?.[0]);
}

async function handleSubmit() {
  if (!selectedFile.value) {
    validationError.value = 'Select a CSV file before replaying.';
    return;
  }

  await jobsStore.replayTraceCsv(selectedFile.value);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
        aria-labelledby="replay-trace-modal-title"
        class="bg-surface-card border border-secondary/20 rounded-xl max-w-lg w-full shadow-md overflow-hidden"
      >
        <div class="px-6 py-4 border-b border-secondary/15 flex items-center justify-between">
          <div>
            <h2 id="replay-trace-modal-title" class="font-heading text-lg font-bold text-ink">
              Replay Trace CSV
            </h2>
            <p class="font-body text-xs text-ink-muted mt-0.5">
              Upload a trace file to submit jobs in batch.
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

        <form @submit.prevent="handleSubmit" class="p-6 space-y-5">
          <div
            v-if="validationError || jobsStore.error"
            class="rounded-lg bg-danger/10 border border-danger/25 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {{ validationError || jobsStore.error }}
          </div>

          <div
            @dragover.prevent
            @drop.prevent="handleDrop"
            class="rounded-lg border-2 border-dashed border-secondary/30 bg-surface px-5 py-8 text-center"
          >
            <input
              ref="fileInput"
              id="trace-csv-file"
              type="file"
              accept=".csv,text/csv"
              class="sr-only"
              @change="handleFileChange"
            />

            <template v-if="selectedFile">
              <p class="text-sm font-semibold text-ink break-all">{{ selectedFile.name }}</p>
              <p class="text-xs text-ink-muted mt-1">{{ formatFileSize(selectedFile.size) }}</p>
              <button
                type="button"
                @click="fileInput?.click()"
                class="font-button mt-3 text-xs font-semibold text-primary hover:text-primary-hover cursor-pointer"
              >
                Replace file
              </button>
            </template>

            <template v-else>
              <p class="text-sm font-semibold text-ink">Drop your CSV trace here</p>
              <p class="text-xs text-ink-muted mt-1">or</p>
              <button
                type="button"
                @click="fileInput?.click()"
                class="font-button mt-3 px-4 py-2 rounded-lg border border-secondary/30 bg-surface-card text-xs font-semibold text-ink hover:bg-surface transition-colors cursor-pointer"
              >
                Choose CSV File
              </button>
            </template>
          </div>

          <div v-if="jobsStore.replayResult" class="grid grid-cols-2 gap-3">
            <div class="rounded-lg bg-surface border border-secondary/15 p-3">
              <p class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Jobs Submitted</p>
              <p class="font-heading text-xl font-bold text-success mt-1">
                {{ jobsStore.replayResult.jobs_submitted }}
              </p>
            </div>
            <div class="rounded-lg bg-surface border border-secondary/15 p-3">
              <p class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Jobs Failed</p>
              <p class="font-heading text-xl font-bold text-danger mt-1">
                {{ jobsStore.replayResult.jobs_failed }}
              </p>
            </div>
            <div class="rounded-lg bg-surface border border-secondary/15 p-3">
              <p class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Unique Teams</p>
              <p class="font-heading text-xl font-bold text-primary mt-1">
                {{ jobsStore.replayResult.unique_teams }}
              </p>
            </div>
            <div class="rounded-lg bg-surface border border-secondary/15 p-3">
              <p class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Teams</p>
              <p class="text-xs font-medium text-ink mt-2">
                {{ jobsStore.replayResult.teams.join(', ') || 'None' }}
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-1">
            <button
              type="button"
              @click="handleClose"
              class="font-button px-4 py-2 rounded-lg border border-secondary/30 text-xs font-semibold text-ink hover:bg-surface cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              :disabled="!selectedFile || jobsStore.actionLoading"
              class="font-button inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover disabled:opacity-50 transition-colors cursor-pointer min-w-28"
            >
              <Loader v-if="jobsStore.actionLoading" variant="inline" size="sm" label="Uploading..." />
              <span v-else>Replay Trace</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
