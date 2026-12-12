<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  useCloudStore,
  MAX_ACTIVE_NODES,
  type CloudNode,
  type NodeStatus,
} from '../stores/cloud';
import AddNodeModal from '../components/NodeModal.vue';
import Loader from '../components/Loader.vue';

const cloudStore = useCloudStore();

const isAddModalOpen = ref(false);
const filterTab = ref<'active' | 'all'>('active');
const terminatingId = ref<string | null>(null);

onMounted(async () => {
  await cloudStore.fetchNodes();
});

const displayedNodes = computed<CloudNode[]>(() => {
  if (filterTab.value === 'active') {
    return cloudStore.activeNodes;
  }
  return cloudStore.nodes;
});

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function calculateIdleMinutes(node: CloudNode): number | null {
  if (!node.last_idle_at || node.used_gpus > 0 || node.status !== 'ready') {
    return null;
  }
  const idleSince = new Date(node.last_idle_at).getTime();
  if (Number.isNaN(idleSince)) return null;
  const diffMin = Math.max(0, Math.floor((Date.now() - idleSince) / 60000));
  return diffMin;
}

function statusBadgeClass(status: NodeStatus): string {
  switch (status) {
    case 'ready':
      return 'bg-success/15 text-success';
    case 'launching':
      return 'bg-warning/15 text-warning';
    case 'draining':
      return 'bg-info/15 text-info';
    case 'failed':
      return 'bg-danger/15 text-danger';
    case 'terminated':
      return 'bg-secondary/15 text-ink-muted';
  }
}

function canTerminate(node: CloudNode): boolean {
  return !node.terminated_at && ['launching', 'ready', 'draining'].includes(node.status);
}

async function handleTerminate(nodeId: string) {
  terminatingId.value = nodeId;
  await cloudStore.terminateNode(nodeId);
  terminatingId.value = null;
}

async function handleRefresh() {
  await cloudStore.fetchNodes();
}
</script>

<template>
  <main class="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
    <!-- Page Header -->
    <section class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="font-heading text-2xl sm:text-3xl font-bold text-ink">
          Cluster Nodes
        </h1>
        <p class="font-body text-sm text-ink-muted mt-1">
          Provision, monitor, and terminate GPU instances across the Northwind cluster.
        </p>
      </div>

      <div class="flex items-center gap-3 self-start sm:self-auto">
        <button
          type="button"
          @click="handleRefresh"
          :disabled="cloudStore.loading"
          class="font-button px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-colors cursor-pointer disabled:opacity-50"
        >
          Refresh
        </button>

        <button
          type="button"
          @click="isAddModalOpen = true"
          :disabled="!cloudStore.canLaunchNode"
          class="font-button bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors shadow-xs cursor-pointer"
        >
          + Launch Node
        </button>
      </div>
    </section>

    <!-- Error Banner -->
    <div
      v-if="cloudStore.error"
      class="rounded-xl bg-danger/10 border border-danger/25 px-4 py-3 flex items-center justify-between text-xs font-medium text-danger"
    >
      <span>{{ cloudStore.error }}</span>
      <button
        type="button"
        @click="cloudStore.clearError()"
        class="font-button font-semibold underline ml-4 cursor-pointer"
      >
        Dismiss
      </button>
    </div>

    <!-- Cluster KPI Strip -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Alive Nodes
        </p>
        <p class="font-heading text-2xl font-bold text-ink mt-2">
          {{ cloudStore.activeNodeCount }}
          <span class="text-sm font-normal text-ink-muted">/ {{ MAX_ACTIVE_NODES }}</span>
        </p>
        <p class="text-xs text-ink-muted mt-1">
          {{ cloudStore.readyNodes.length }} ready · {{ cloudStore.activeNodeCount - cloudStore.readyNodes.length }} transitional
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Free Ready GPUs
        </p>
        <p class="font-heading text-2xl font-bold text-ink mt-2">
          {{ cloudStore.freeReadyGpus }}
          <span class="text-sm font-normal text-ink-muted">/ {{ cloudStore.totalClusterGpus }} GPUs</span>
        </p>
        <p class="text-xs text-ink-muted mt-1">
          Available for immediate placement
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Hourly Burn Rate
        </p>
        <p class="font-heading text-2xl font-bold text-primary mt-2">
          ${{ cloudStore.currentHourlyBurn.toFixed(2) }}<span class="text-sm font-normal text-ink-muted">/hr</span>
        </p>
        <p class="text-xs text-ink-muted mt-1">
          Per-second billing (10m minimum)
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Cumulative Node Spend
        </p>
        <p class="font-heading text-2xl font-bold text-ink mt-2">
          ${{ cloudStore.cumulativeSpend.toFixed(2) }}
        </p>
        <p class="text-xs text-ink-muted mt-1">
          Across {{ cloudStore.nodes.length }} total records
        </p>
      </div>
    </section>

    <!-- Nodes Table Card -->
    <section class="bg-surface-card border border-secondary/20 rounded-xl shadow-xs overflow-hidden">
      <!-- Card Header & Filter Tabs -->
      <div
        class="px-6 py-4 border-b border-secondary/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="filterTab = 'active'"
            :class="
              filterTab === 'active'
                ? 'bg-primary text-white font-semibold'
                : 'bg-surface text-ink-muted hover:text-ink'
            "
            class="font-button text-xs px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            Active ({{ cloudStore.activeNodeCount }})
          </button>
          <button
            type="button"
            @click="filterTab = 'all'"
            :class="
              filterTab === 'all'
                ? 'bg-primary text-white font-semibold'
                : 'bg-surface text-ink-muted hover:text-ink'
            "
            class="font-button text-xs px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            All History ({{ cloudStore.nodes.length }})
          </button>
        </div>

        <p class="text-xs text-ink-muted">
          Tenant isolation: each node is bound to a single team while active.
        </p>
      </div>

      <!-- Loading State -->
      <Loader
        v-if="cloudStore.loading && cloudStore.nodes.length === 0"
        label="Loading cluster nodes..."
        sublabel="Fetching GPU allocations, readiness states, and billing totals."
      />

      <!-- Empty State -->
      <div
        v-else-if="displayedNodes.length === 0"
        class="py-14 px-6 text-center space-y-3"
      >
        <p class="font-heading text-base font-semibold text-ink">
          No {{ filterTab === 'active' ? 'active' : '' }} nodes found
        </p>
        <p class="font-body text-xs text-ink-muted max-w-md mx-auto">
          Launch a gpu-s, gpu-m, or gpu-l instance to start scheduling queued jobs, or switch to All History to inspect terminated instances.
        </p>
        <div class="pt-2">
          <button
            type="button"
            @click="isAddModalOpen = true"
            class="font-button bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            + Launch First Node
          </button>
        </div>
      </div>

      <!-- Nodes Table -->
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr
              class="border-b border-secondary/15 bg-surface/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              <th class="py-3 px-5">Node ID / Type</th>
              <th class="py-3 px-4">Status</th>
              <th class="py-3 px-4">Tenant</th>
              <th class="py-3 px-4">GPU Allocation</th>
              <th class="py-3 px-4">Rate / Total Cost</th>
              <th class="py-3 px-4">Launched (UTC)</th>
              <th class="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody class="divide-y divide-secondary/15 text-sm">
            <tr
              v-for="node in displayedNodes"
              :key="node.id"
              class="hover:bg-surface/40 transition-colors"
            >
              <!-- ID & Type -->
              <td class="py-3.5 px-5">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-semibold text-ink">
                    {{ node.id }}
                  </span>
                  <span
                    v-if="node.is_interruptible"
                    class="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-info/15 text-info"
                  >
                    Spot
                  </span>
                </div>
                <span class="font-mono text-xs uppercase text-ink-muted">
                  {{ node.node_type }} ({{ node.total_gpus }} GPU{{ node.total_gpus > 1 ? 's' : '' }})
                </span>
              </td>

              <!-- Status & Idle Timer -->
              <td class="py-3.5 px-4">
                <span
                  :class="statusBadgeClass(node.status)"
                  class="inline-block text-xs font-semibold capitalize px-2.5 py-0.5 rounded"
                >
                  {{ node.status }}
                </span>
                <span
                  v-if="calculateIdleMinutes(node) !== null"
                  class="block text-[11px] text-warning mt-1"
                >
                  Idle {{ calculateIdleMinutes(node) }}m
                </span>
              </td>

              <!-- Assigned Team -->
              <td class="py-3.5 px-4">
                <span v-if="node.assigned_team" class="font-medium text-ink text-xs">
                  {{ node.assigned_team }}
                </span>
                <span v-else class="text-xs text-ink-muted">
                  Unassigned
                </span>
              </td>

              <!-- GPU Progress Bar -->
              <td class="py-3.5 px-4 min-w-36">
                <div class="flex justify-between text-xs text-ink-muted mb-1">
                  <span>{{ node.used_gpus }} / {{ node.total_gpus }} used</span>
                  <span>{{ node.free_gpus }} free</span>
                </div>
                <div class="w-full h-2 bg-secondary/20 rounded-full overflow-hidden">
                  <div
                    class="h-full bg-primary transition-all duration-300"
                    :style="{
                      width: node.total_gpus > 0 ? `${(node.used_gpus / node.total_gpus) * 100}%` : '0%',
                    }"
                  />
                </div>
              </td>

              <!-- Pricing & Accrued Cost -->
              <td class="py-3.5 px-4 text-xs">
                <p class="font-semibold text-ink">
                  ${{ node.total_cost.toFixed(2) }}
                </p>
                <p class="text-ink-muted">
                  ${{ node.price_per_hour.toFixed(2) }}/hr
                </p>
              </td>

              <!-- Timestamps -->
              <td class="py-3.5 px-4 text-xs text-ink-muted whitespace-nowrap">
                <p>{{ formatTimestamp(node.launched_at) }}</p>
                <p v-if="node.terminated_at" class="text-[11px] text-danger">
                  Ended: {{ formatTimestamp(node.terminated_at) }}
                </p>
              </td>

              <!-- Terminate Action -->
              <td class="py-3.5 px-5 text-right whitespace-nowrap">
                <button
                  v-if="canTerminate(node)"
                  type="button"
                  @click="handleTerminate(node.id)"
                  :disabled="terminatingId === node.id"
                  class="font-button inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-danger/30 text-xs font-semibold text-danger hover:bg-danger/10 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Loader
                    v-if="terminatingId === node.id"
                    variant="inline"
                    size="sm"
                    label="Stopping..."
                  />
                  <span v-else>Terminate</span>
                </button>
                <span v-else class="text-xs text-ink-muted">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Launch Node Modal -->
    <AddNodeModal
      :open="isAddModalOpen"
      @close="isAddModalOpen = false"
    />
  </main>
</template>