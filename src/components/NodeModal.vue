<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import {
  useCloudStore,
  NODE_PRICING,
  MAX_ACTIVE_NODES,
  type CloudNode,
  type NodeType,
} from '../stores/cloud';
import Loader from '../components/Loader.vue';

interface Props {
  open: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'created', node: CloudNode): void;
}>();

const cloudStore = useCloudStore();

const nodeTypes: { type: NodeType; label: string; description: string }[] = [
  { type: 'gpu-s', label: 'Small', description: 'Single-GPU jobs & lightweight inference' },
  { type: 'gpu-m', label: 'Medium', description: 'Multi-GPU training & shared team packing' },
  { type: 'gpu-l', label: 'Large', description: 'Heavy 8-GPU distributed workloads' },
];

const form = reactive({
  node_type: 'gpu-s' as NodeType,
  is_interruptible: false,
});

const estimatedHourlyRate = computed(() => {
  const pricing = NODE_PRICING[form.node_type];
  return form.is_interruptible ? pricing.spot : pricing.onDemand;
});

const minimumTenMinCost = computed(() =>
  ((estimatedHourlyRate.value * 10) / 60).toFixed(3)
);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      cloudStore.clearError();
      form.node_type = 'gpu-s';
      form.is_interruptible = false;
    }
  }
);

function handleClose() {
  if (cloudStore.actionLoading) return;
  emit('close');
}

async function handleSubmit() {
  const launched = await cloudStore.launchNode({
    node_type: form.node_type,
    is_interruptible: form.is_interruptible,
  });

  if (launched) {
    emit('created', launched);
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
        aria-labelledby="add-node-modal-title"
        class="bg-surface-card border border-secondary/20 rounded-xl max-w-lg w-full shadow-md overflow-hidden"
      >
        <!-- Header -->
        <div class="px-6 py-4 border-b border-secondary/15 flex items-center justify-between">
          <div>
            <h2 id="add-node-modal-title" class="font-heading text-lg font-bold text-ink">
              Launch Compute Node
            </h2>
            <p class="font-body text-xs text-ink-muted mt-0.5">
              Active cluster capacity: {{ cloudStore.activeNodeCount }} / {{ MAX_ACTIVE_NODES }} nodes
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
            v-if="cloudStore.error"
            class="rounded-lg bg-danger/10 border border-danger/25 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {{ cloudStore.error }}
          </div>

          <!-- Node Type Selection Cards -->
          <div>
            <span class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
              Instance Type
            </span>
            <div class="space-y-2.5">
              <button
                v-for="item in nodeTypes"
                :key="item.type"
                type="button"
                @click="form.node_type = item.type"
                :class="
                  form.node_type === item.type
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'border-secondary/25 bg-surface hover:border-secondary/50'
                "
                class="w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-sm font-bold text-ink uppercase">
                      {{ item.type }}
                    </span>
                    <span class="text-xs font-medium px-2 py-0.5 rounded bg-secondary/15 text-ink">
                      {{ NODE_PRICING[item.type].gpus }} GPU{{ NODE_PRICING[item.type].gpus > 1 ? 's' : '' }}
                    </span>
                  </div>
                  <p class="text-xs text-ink-muted mt-1">
                    {{ item.description }}
                  </p>
                </div>

                <div class="text-right shrink-0 ml-4">
                  <p class="font-heading text-sm font-bold text-ink">
                    ${{
                      (form.is_interruptible
                        ? NODE_PRICING[item.type].spot
                        : NODE_PRICING[item.type].onDemand
                      ).toFixed(2)
                    }}/hr
                  </p>
                  <p class="text-[11px] text-ink-muted">
                    {{ form.is_interruptible ? 'Spot rate' : 'On-demand' }}
                  </p>
                </div>
              </button>
            </div>
          </div>

          <!-- Interruptible (Spot) Toggle -->
          <label
            class="flex items-start gap-3 p-3.5 rounded-xl border border-secondary/20 bg-surface cursor-pointer"
          >
            <input
              v-model="form.is_interruptible"
              type="checkbox"
              class="mt-0.5 h-4 w-4 rounded border-secondary/40 text-primary focus:ring-primary"
            />
            <div class="text-xs">
              <span class="font-semibold text-ink">
                Use interruptible (spot) instance — 65% discount
              </span>
              <p class="text-ink-muted mt-0.5 leading-relaxed">
                Billed at 35% of standard price. Can be reclaimed by the provider with 2 minutes’ notice (~5% of node-hours).
              </p>
            </div>
          </label>

          <!-- Provider Cost & Readiness Notice -->
          <div
            class="rounded-lg bg-surface border border-secondary/15 px-4 py-3 text-xs text-ink-muted flex items-center justify-between"
          >
            <span>Ready in ~4–8 min · 10m minimum billing</span>
            <span class="font-semibold text-ink">
              Min: ${{ minimumTenMinCost }}
            </span>
          </div>

          <!-- Footer Buttons -->
          <div class="pt-2 flex items-center justify-end gap-3 border-t border-secondary/15">
            <button
              type="button"
              @click="handleClose"
              :disabled="cloudStore.actionLoading"
              class="font-button px-4 py-2 rounded-lg border border-secondary/30 text-sm font-medium text-ink hover:bg-surface transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="cloudStore.actionLoading || !cloudStore.canLaunchNode"
              class="font-button inline-flex items-center justify-center bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-sm font-semibold px-5 py-2 rounded-lg transition-colors shadow-xs cursor-pointer"
            >
              <Loader
                v-if="cloudStore.actionLoading"
                variant="inline"
                size="sm"
                label="Launching..."
              />
              <span v-else>Launch Node</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>