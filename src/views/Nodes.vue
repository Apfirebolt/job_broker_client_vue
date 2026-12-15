<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  useCloudStore,
  MAX_ACTIVE_NODES,
  type CloudNode,
  type NodeStatus,
} from '../stores/cloud';
import AddNodeModal from '../components/NodeModal.vue';
import Loader from '../components/Loader.vue';

const POLL_INTERVAL_MS = 30_000;

const cloudStore = useCloudStore();

const isAddModalOpen = ref(false);
const filterTab = ref<'active' | 'all'>('active');
const statusFilter = ref<'all' | NodeStatus>('all');
const searchQuery = ref('');
const terminatingId = ref<string | null>(null);
const copiedNodeId = ref<string | null>(null);

const knownNodeIds = ref<Set<string>>(new Set());
const newlySpawnedIds = ref<Set<string>>(new Set());
const newNodesNoticeCount = ref(0);

let pollTimer: ReturnType<typeof setInterval> | null = null;
let highlightClearTimer: ReturnType<typeof setTimeout> | null = null;

async function syncNodesData(isInitial = false) {
  if (cloudStore.loading) return;

  await cloudStore.fetchNodes();

  const currentIds = new Set(cloudStore.nodes.map((n) => n.id));

  if (isInitial) {
    knownNodeIds.value = currentIds;
    return;
  }

  const discovered = cloudStore.nodes.filter((n) => !knownNodeIds.value.has(n.id));
  knownNodeIds.value = currentIds;

  if (discovered.length > 0) {
    newNodesNoticeCount.value = discovered.length;
    newlySpawnedIds.value = new Set(discovered.map((n) => n.id));

    if (highlightClearTimer !== null) {
      clearTimeout(highlightClearTimer);
    }
    highlightClearTimer = setTimeout(() => {
      newlySpawnedIds.value = new Set();
      newNodesNoticeCount.value = 0;
    }, 15_000);
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void syncNodesData(false);
  }
}

function handleTerminateAllNodes() {
  void cloudStore.terminateAllNodes();
}

onMounted(async () => {
  await syncNodesData(true);

  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      void syncNodesData(false);
    }
  }, POLL_INTERVAL_MS);

  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onUnmounted(() => {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (highlightClearTimer !== null) {
    clearTimeout(highlightClearTimer);
    highlightClearTimer = null;
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});

const baseNodes = computed<CloudNode[]>(() => {
  return filterTab.value === 'active' ? cloudStore.activeNodes : cloudStore.nodes;
});

const displayedNodes = computed<CloudNode[]>(() => {
  const query = searchQuery.value.trim().toLowerCase();

  return baseNodes.value.filter((node) => {
    const matchesStatus =
      statusFilter.value === 'all' || node.status === statusFilter.value;

    if (!matchesStatus) return false;
    if (!query) return true;

    return (
      node.id.toLowerCase().includes(query) ||
      node.node_type.toLowerCase().includes(query) ||
      (node.assigned_team && node.assigned_team.toLowerCase().includes(query))
    );
  });
});

const nodeCapacityPercent = computed<number>(() => {
  if (MAX_ACTIVE_NODES <= 0) return 0;
  return Math.min(100, Math.round((cloudStore.activeNodeCount / MAX_ACTIVE_NODES) * 100));
});

const freeGpuPercent = computed<number>(() => {
  if (cloudStore.totalClusterGpus <= 0) return 0;
  return Math.min(100, Math.round((cloudStore.freeReadyGpus / cloudStore.totalClusterGpus) * 100));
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
  return Math.max(0, Math.floor((Date.now() - idleSince) / 60000));
}

function statusBadgeClass(status: NodeStatus): string {
  switch (status) {
    case 'ready':
      return 'bg-success/15 text-success border-success/25';
    case 'launching':
      return 'bg-warning/15 text-warning border-warning/25';
    case 'draining':
      return 'bg-info/15 text-info border-info/25';
    case 'failed':
      return 'bg-danger/15 text-danger border-danger/25';
    case 'terminated':
      return 'bg-secondary/15 text-ink-muted border-secondary/20';
  }
}

function statusDotClass(status: NodeStatus): string {
  switch (status) {
    case 'ready':
      return 'bg-success';
    case 'launching':
      return 'bg-warning animate-pulse';
    case 'draining':
      return 'bg-info animate-pulse';
    case 'failed':
      return 'bg-danger';
    case 'terminated':
      return 'bg-ink-muted/60';
  }
}

function canTerminate(node: CloudNode): boolean {
  return !node.terminated_at && ['launching', 'ready', 'draining'].includes(node.status);
}

async function copyNodeId(nodeId: string) {
  try {
    await navigator.clipboard.writeText(nodeId);
    copiedNodeId.value = nodeId;
    setTimeout(() => {
      if (copiedNodeId.value === nodeId) {
        copiedNodeId.value = null;
      }
    }, 1500);
  } catch {
    // Clipboard access unavailable
  }
}

async function handleTerminate(nodeId: string) {
  terminatingId.value = nodeId;
  await cloudStore.terminateNode(nodeId);
  terminatingId.value = null;
}

async function handleRefresh() {
  await syncNodesData(false);
}

function dismissNewNodesNotice() {
  newNodesNoticeCount.value = 0;
  newlySpawnedIds.value = new Set();
}

function resetFilters() {
  searchQuery.value = '';
  statusFilter.value = 'all';
}
</script>

<template>
  <main class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
    <!-- Page Header -->
    <section class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-2.5">
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-success/10 border border-success/25 px-2.5 py-0.5 text-[11px] font-semibold text-success"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
            Auto-sync · 30s
          </span>
          <span
            v-if="!cloudStore.canLaunchNode"
            class="inline-flex items-center rounded-full bg-warning/15 border border-warning/25 px-2.5 py-0.5 text-[11px] font-semibold text-warning"
          >
            Node Quota Reached ({{ MAX_ACTIVE_NODES }} max)
          </span>
        </div>

        <h1 class="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-ink">
          Cluster Nodes
        </h1>
        <p class="font-body text-sm text-ink-muted">
          Provision, monitor, and terminate GPU instances across the Northwind cluster.
        </p>
      </div>

      <div class="flex items-center gap-3 self-start sm:self-auto">
        <button
          type="button"
          @click="handleRefresh"
          :disabled="cloudStore.loading"
          class="font-button inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-all cursor-pointer disabled:opacity-50"
        >
          <svg
            :class="{ 'animate-spin': cloudStore.loading }"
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
          :disabled="!cloudStore.canLaunchNode"
          :title="!cloudStore.canLaunchNode ? `Maximum of ${MAX_ACTIVE_NODES} active nodes reached` : 'Provision a new GPU node'"
          class="font-button inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-all shadow-xs cursor-pointer"
        >
          <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z"
            />
          </svg>
          <span>Launch Node</span>
        </button>

        <!-- Delete all nodes -->
        <button
          type="button"
          @click="handleTerminateAllNodes"
          :disabled="cloudStore.nodes.length === 0"
          class="font-button inline-flex items-center gap-1.5 bg-danger hover:bg-danger-hover disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-all shadow-xs cursor-pointer"
        >
          <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M6 2a1 1 0 00-1 1v1H3.5a.5.5 0 000 1H4v10a2 2 0 002 2h8a2 2 0 002-2V5h.5a.5.5 0 000-1H15V3a1 1 0 00-1-1H6zm2 4a.5.5 0 011 0v8a.5.5 0 01-1 0V6zm4 0a.5.5 0 011 0v8a.5.5 0 01-1 0V6z"
            />
          </svg>
          <span>Terminate All Nodes</span>
        </button>
      </div>
    </section>

    <!-- New Spawned Nodes Notice Banner -->
    <div
      v-if="newNodesNoticeCount > 0"
      role="status"
      class="rounded-xl bg-info/10 border border-info/25 px-4 py-3 flex items-center justify-between gap-4 text-xs font-medium text-info"
    >
      <div class="flex items-center gap-2.5">
        <span class="h-2 w-2 rounded-full bg-info animate-ping" />
        <span>
          {{ newNodesNoticeCount }} new node{{ newNodesNoticeCount > 1 ? 's' : '' }} spawned in the cluster.
        </span>
      </div>
      <button
        type="button"
        @click="dismissNewNodesNotice"
        class="font-button font-semibold underline shrink-0 cursor-pointer"
      >
        Dismiss
      </button>
    </div>

    <!-- Error Banner -->
    <div
      v-if="cloudStore.error"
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
        <span>{{ cloudStore.error }}</span>
      </div>
      <button
        type="button"
        @click="cloudStore.clearError()"
        class="font-button font-semibold underline shrink-0 cursor-pointer"
      >
        Dismiss
      </button>
    </div>

    <!-- Cluster KPI Strip -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <!-- Alive Nodes -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Alive Nodes
            </p>
            <span class="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  d="M4.5 2A2.5 2.5 0 002 4.5v2A2.5 2.5 0 004.5 9h11A2.5 2.5 0 0018 6.5v-2A2.5 2.5 0 0015.5 2h-11zM4.5 11A2.5 2.5 0 002 13.5v2A2.5 2.5 0 004.5 18h11a2.5 2.5 0 002.5-2.5v-2a2.5 2.5 0 00-2.5-2.5h-11z"
                />
              </svg>
            </span>
          </div>
          <p class="font-heading text-2xl font-bold text-ink tabular-nums mt-2">
            {{ cloudStore.activeNodeCount }}
            <span class="text-sm font-normal text-ink-muted">/ {{ MAX_ACTIVE_NODES }}</span>
          </p>
        </div>

        <div class="mt-3 space-y-1.5">
          <div class="w-full h-1.5 bg-secondary/20 rounded-full overflow-hidden">
            <div
              class="h-full bg-primary transition-all duration-300"
              :style="{ width: `${nodeCapacityPercent}%` }"
            />
          </div>
          <p class="text-xs text-ink-muted">
            {{ cloudStore.readyNodes.length }} ready ·
            {{ cloudStore.activeNodeCount - cloudStore.readyNodes.length }} transitional
          </p>
        </div>
      </div>

      <!-- Free Ready GPUs -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Free Ready GPUs
            </p>
            <span class="h-8 w-8 rounded-lg bg-success/10 text-success flex items-center justify-center">
              <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  d="M11.983 1.907a.75.75 0 00-1.292-.657l-8.5 9.5A.75.75 0 002.75 12h6.572l-1.305 6.093a.75.75 0 001.292.657l8.5-9.5A.75.75 0 0017.25 8h-6.572l1.305-6.093z"
                />
              </svg>
            </span>
          </div>
          <p class="font-heading text-2xl font-bold text-ink tabular-nums mt-2">
            {{ cloudStore.freeReadyGpus }}
            <span class="text-sm font-normal text-ink-muted">/ {{ cloudStore.totalClusterGpus }} GPUs</span>
          </p>
        </div>

        <div class="mt-3 space-y-1.5">
          <div class="w-full h-1.5 bg-secondary/20 rounded-full overflow-hidden">
            <div
              class="h-full bg-success transition-all duration-300"
              :style="{ width: `${freeGpuPercent}%` }"
            />
          </div>
          <p class="text-xs text-ink-muted">
            {{ freeGpuPercent }}% cluster capacity unallocated
          </p>
        </div>
      </div>

      <!-- Hourly Burn Rate -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Hourly Burn Rate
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
          <p class="font-heading text-2xl font-bold text-primary tabular-nums mt-2">
            ${{ cloudStore.currentHourlyBurn.toFixed(2) }}<span class="text-sm font-normal text-ink-muted">/hr</span>
          </p>
        </div>

        <p class="text-xs text-ink-muted mt-3">
          Per-second billing (10m minimum)
        </p>
      </div>

      <!-- Cumulative Node Spend -->
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Cumulative Spend
            </p>
            <span class="h-8 w-8 rounded-lg bg-info/10 text-info flex items-center justify-center">
              <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  d="M10.75 10.818v2.614A3.13 3.13 0 0011.888 13c.482-.315.612-.648.612-.875 0-.227-.13-.56-.612-.875a3.13 3.13 0 00-1.138-.432zM8.33 8.62c.053.055.115.11.184.164.208.16.46.284.736.363V6.603a2.45 2.45 0 00-.35.13c-.14.065-.27.143-.386.233-.377.292-.514.627-.514.909 0 .184.058.39.202.592.037.051.08.102.128.152z"
                />
                <path
                  fill-rule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-6a.75.75 0 01.75.75v.316a3.78 3.78 0 011.653.713c.426.33.744.74.925 1.2a.75.75 0 01-1.395.55 1.35 1.35 0 00-.447-.563 2.187 2.187 0 00-.736-.363V9.3c.698.093 1.383.32 1.959.696.787.514 1.29 1.27 1.29 2.13 0 .86-.504 1.616-1.29 2.13-.576.377-1.261.603-1.96.696v.299a.75.75 0 11-1.5 0v-.3c-.697-.092-1.382-.318-1.958-.695-.482-.315-.857-.717-1.078-1.188a.75.75 0 111.359-.636c.08.173.245.376.54.569.313.205.706.353 1.138.432v-2.748a3.782 3.782 0 01-1.653-.713C6.9 9.433 6.5 8.681 6.5 7.875c0-.805.4-1.558 1.097-2.096a3.78 3.78 0 011.653-.713V4.75A.75.75 0 0110 4z"
                  clip-rule="evenodd"
                />
              </svg>
            </span>
          </div>
          <p class="font-heading text-2xl font-bold text-ink tabular-nums mt-2">
            ${{ cloudStore.cumulativeSpend.toFixed(2) }}
          </p>
        </div>

        <p class="text-xs text-ink-muted mt-3">
          Across {{ cloudStore.nodes.length }} total records
        </p>
      </div>
    </section>

    <!-- Nodes Table Card -->
    <section class="bg-surface-card border border-secondary/20 rounded-xl shadow-xs overflow-hidden">
      <!-- Card Header: Tabs, Search & Status Filter -->
      <div class="px-6 py-4 border-b border-secondary/15 space-y-3">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <!-- Primary View Switcher -->
          <div class="inline-flex items-center p-1 rounded-lg bg-surface border border-secondary/20 self-start">
            <button
              type="button"
              @click="filterTab = 'active'; statusFilter = 'all'"
              :class="
                filterTab === 'active'
                  ? 'bg-primary text-white font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              "
              class="font-button text-xs px-3.5 py-1.5 rounded-md transition-all cursor-pointer"
            >
              Active ({{ cloudStore.activeNodeCount }})
            </button>
            <button
              type="button"
              @click="filterTab = 'all'; statusFilter = 'all'"
              :class="
                filterTab === 'all'
                  ? 'bg-primary text-white font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              "
              class="font-button text-xs px-3.5 py-1.5 rounded-md transition-all cursor-pointer"
            >
              All History ({{ cloudStore.nodes.length }})
            </button>
          </div>

          <!-- Search & Status Filter Controls -->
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
                v-model="searchQuery"
                type="text"
                placeholder="Filter ID, type, or team..."
                class="w-full sm:w-56 rounded-lg border border-secondary/25 bg-surface pl-8 pr-3 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>

            <select
              v-model="statusFilter"
              aria-label="Filter by node status"
              class="rounded-lg border border-secondary/25 bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="ready">Ready</option>
              <option value="launching">Launching</option>
              <option value="draining">Draining</option>
              <option value="failed">Failed</option>
              <option v-if="filterTab === 'all'" value="terminated">Terminated</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <p>
            Tenant isolation: each active node is dedicated to a single team until drained and terminated.
          </p>
          <p v-if="searchQuery || statusFilter !== 'all'" class="font-medium text-ink">
            Showing {{ displayedNodes.length }} of {{ baseNodes.length }} nodes
          </p>
        </div>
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
        class="py-16 px-6 text-center space-y-3"
      >
        <div
          class="mx-auto h-11 w-11 rounded-xl bg-surface border border-secondary/20 flex items-center justify-center text-ink-muted"
        >
          <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M4.5 2A2.5 2.5 0 002 4.5v2A2.5 2.5 0 004.5 9h11A2.5 2.5 0 0018 6.5v-2A2.5 2.5 0 0015.5 2h-11zM4.5 11A2.5 2.5 0 002 13.5v2A2.5 2.5 0 004.5 18h11a2.5 2.5 0 002.5-2.5v-2a2.5 2.5 0 00-2.5-2.5h-11z"
            />
          </svg>
        </div>

        <template v-if="baseNodes.length > 0">
          <p class="font-heading text-base font-semibold text-ink">
            No matching nodes
          </p>
          <p class="font-body text-xs text-ink-muted max-w-md mx-auto">
            No instances match your current search or status filter.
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
            No {{ filterTab === 'active' ? 'active' : '' }} nodes found
          </p>
          <p class="font-body text-xs text-ink-muted max-w-md mx-auto">
            Launch a gpu-s, gpu-m, or gpu-l instance to start scheduling queued jobs, or switch to All History to inspect terminated instances.
          </p>
          <div class="pt-2">
            <button
              type="button"
              @click="isAddModalOpen = true"
              :disabled="!cloudStore.canLaunchNode"
              class="font-button bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
            >
              + Launch First Node
            </button>
          </div>
        </template>
      </div>

      <!-- Nodes Table -->
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr
              class="border-b border-secondary/15 bg-surface/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              <th class="py-3 px-5">Node ID / Spec</th>
              <th class="py-3 px-4">Status</th>
              <th class="py-3 px-4">Tenant</th>
              <th class="py-3 px-4">GPU Allocation</th>
              <th class="py-3 px-4">Rate / Accrued</th>
              <th class="py-3 px-4">Lifecycle (UTC)</th>
              <th class="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody class="divide-y divide-secondary/15 text-sm">
            <tr
              v-for="node in displayedNodes"
              :key="node.id"
              :class="[
                { 'opacity-70': node.status === 'terminated' },
                { 'bg-info/5': newlySpawnedIds.has(node.id) },
              ]"
              class="group hover:bg-surface/40 transition-colors"
            >
              <!-- ID & Type -->
              <td class="py-3.5 px-5">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    @click="copyNodeId(node.id)"
                    title="Click to copy Node ID"
                    class="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink hover:text-primary transition-colors cursor-pointer"
                  >
                    <span>{{ node.id }}</span>
                    <span
                      v-if="copiedNodeId === node.id"
                      class="font-sans text-[10px] font-semibold px-1.5 py-0.2 rounded bg-success/15 text-success"
                    >
                      Copied
                    </span>
                  </button>

                  <span
                    v-if="newlySpawnedIds.has(node.id)"
                    class="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/25"
                  >
                    New
                  </span>

                  <span
                    v-if="node.is_interruptible"
                    class="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-info/15 text-info border border-info/25"
                  >
                    Spot
                  </span>
                </div>
                <div class="mt-1 flex items-center gap-1.5">
                  <span
                    class="font-mono text-[11px] font-medium uppercase px-1.5 py-0.5 rounded bg-surface border border-secondary/20 text-ink-muted"
                  >
                    {{ node.node_type }}
                  </span>
                  <span class="text-xs text-ink-muted">
                    {{ node.total_gpus }} GPU{{ node.total_gpus > 1 ? 's' : '' }}
                  </span>
                </div>
              </td>

              <!-- Status & Idle Timer -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <span
                  :class="statusBadgeClass(node.status)"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold capitalize px-2.5 py-0.5 rounded-full border"
                >
                  <span :class="statusDotClass(node.status)" class="h-1.5 w-1.5 rounded-full" />
                  {{ node.status }}
                </span>
                <span
                  v-if="calculateIdleMinutes(node) !== null"
                  class="flex items-center gap-1 text-[11px] font-medium text-warning mt-1.5"
                >
                  Idle {{ calculateIdleMinutes(node) }}m
                </span>
              </td>

              <!-- Assigned Team -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <span
                  v-if="node.assigned_team"
                  class="inline-flex items-center gap-1.5 rounded-md bg-surface border border-secondary/20 px-2 py-0.5 font-medium text-ink text-xs"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-primary" />
                  {{ node.assigned_team }}
                </span>
                <span v-else class="text-xs italic text-ink-muted">
                  Unassigned
                </span>
              </td>

              <!-- GPU Slot Pips + Progress Bar -->
              <td class="py-3.5 px-4 min-w-44">
                <div class="flex items-center justify-between text-xs tabular-nums mb-1.5">
                  <span class="font-medium text-ink">
                    {{ node.used_gpus }} / {{ node.total_gpus }} used
                  </span>
                  <span class="text-ink-muted">
                    {{ node.free_gpus }} free
                  </span>
                </div>

                <!-- Discrete GPU Slots (up to 8 GPUs) + Smooth Fallback Bar -->
                <div v-if="node.total_gpus > 0 && node.total_gpus <= 8" class="flex gap-1">
                  <span
                    v-for="slot in node.total_gpus"
                    :key="slot"
                    :class="slot <= node.used_gpus ? 'bg-primary' : 'bg-secondary/20'"
                    class="h-2 flex-1 rounded-xs transition-colors duration-300"
                  />
                </div>
                <div v-else class="w-full h-2 bg-secondary/20 rounded-full overflow-hidden">
                  <div
                    class="h-full bg-primary transition-all duration-300"
                    :style="{
                      width: node.total_gpus > 0 ? `${(node.used_gpus / node.total_gpus) * 100}%` : '0%',
                    }"
                  />
                </div>
              </td>

              <!-- Pricing & Accrued Cost -->
              <td class="py-3.5 px-4 text-xs tabular-nums whitespace-nowrap">
                <p class="font-semibold text-ink">
                  ${{ node.total_cost.toFixed(2) }}
                </p>
                <p class="text-ink-muted">
                  ${{ node.price_per_hour.toFixed(2) }}/hr
                </p>
              </td>

              <!-- Timestamps -->
              <td class="py-3.5 px-4 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                <p>{{ formatTimestamp(node.launched_at) }}</p>
                <p v-if="node.terminated_at" class="text-[11px] text-danger mt-0.5">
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