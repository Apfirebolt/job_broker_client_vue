<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  useVoiceChatStore,
  type VoiceParticipant,
  type VoiceRoom,
} from '../stores/voiceroom';
import Loader from '../components/Loader.vue';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    // Once deployed behind coturn on your VPS, add your TURN server here:
    // { urls: 'turn:rtc.codewalk.in:3478', username: '...', credential: '...' },
  ],
};

const voiceStore = useVoiceChatStore();
const router = useRouter();

const searchQuery = ref('');
const isCreateOpen = ref(false);
const newRoomName = ref('');
const newRoomMax = ref(6);
const deletingId = ref<string | null>(null);

// Active WebRTC session state
const joinedRoomId = ref<string | null>(null);
const myPeerId = ref<string | null>(null);
const myDisplayName = ref<string | null>(null);
const livePeers = ref<VoiceParticipant[]>([]);
const isMuted = ref(false);
const isConnecting = ref(false);
const rtcError = ref<string | null>(null);

const wsRef = ref<WebSocket | null>(null);
const localStreamRef = ref<MediaStream | null>(null);
const peerConnections = new Map<string, RTCPeerConnection>();
const audioContainerRef = ref<HTMLDivElement | null>(null);

const displayedRooms = computed<VoiceRoom[]>(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return voiceStore.rooms;
  return voiceStore.rooms.filter(
    (room) =>
      room.name.toLowerCase().includes(query) ||
      room.id.toLowerCase().includes(query)
  );
});

const joinedRoom = computed<VoiceRoom | null>(() => {
  if (!joinedRoomId.value) return null;
  return voiceStore.rooms.find((r) => r.id === joinedRoomId.value) ?? voiceStore.activeRoom;
});

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function cleanupPeer(remotePeerId: string) {
  const pc = peerConnections.get(remotePeerId);
  if (pc) {
    pc.close();
    peerConnections.delete(remotePeerId);
  }
  const audioEl = document.getElementById(`voice-audio-${remotePeerId}`);
  if (audioEl) audioEl.remove();
  livePeers.value = livePeers.value.filter((p) => p.peer_id !== remotePeerId);
}

function joinRoom(room: VoiceRoom) {
  if (room.participant_count >= room.max_participants) return;
  void router.push(`/voice-chat-room/${room.id}`);
}

function leaveRoom() {
  if (wsRef.value) {
    wsRef.value.onclose = null;
    wsRef.value.close();
    wsRef.value = null;
  }

  Array.from(peerConnections.keys()).forEach((peerId) => cleanupPeer(peerId));

  if (localStreamRef.value) {
    localStreamRef.value.getTracks().forEach((track) => track.stop());
    localStreamRef.value = null;
  }

  joinedRoomId.value = null;
  voiceStore.setActiveRoom(null);
  myPeerId.value = null;
  myDisplayName.value = null;
  livePeers.value = [];
  isMuted.value = false;
  isConnecting.value = false;
  void voiceStore.fetchRooms();
}

function toggleMute() {
  if (!localStreamRef.value) return;
  const nextMuted = !isMuted.value;
  localStreamRef.value.getAudioTracks().forEach((track) => {
    track.enabled = !nextMuted;
  });
  isMuted.value = nextMuted;
}

async function handleCreateRoom() {
  const name = newRoomName.value.trim();
  if (!name) return;

  const created = await voiceStore.createRoom({
    name,
    max_participants: newRoomMax.value,
  });

  if (created) {
    newRoomName.value = '';
    newRoomMax.value = 6;
    isCreateOpen.value = false;
  }
}

async function handleDeleteRoom(roomId: string) {
  deletingId.value = roomId;
  if (joinedRoomId.value === roomId) {
    leaveRoom();
  }
  await voiceStore.deleteRoom(roomId);
  deletingId.value = null;
}

async function handleRefresh() {
  await voiceStore.fetchRooms();
}

onMounted(() => {
  void voiceStore.fetchRooms();
});

onUnmounted(() => {
  leaveRoom();
});
</script>

<template>
  <main class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
    <!-- Page Header -->
    <section class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-2.5">
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-info/10 border border-info/25 px-2.5 py-0.5 text-[11px] font-semibold text-info"
          >
            WebRTC Mesh · Anonymous
          </span>
          <span
            v-if="joinedRoomId"
            class="inline-flex items-center gap-1.5 rounded-full bg-success/10 border border-success/25 px-2.5 py-0.5 text-[11px] font-semibold text-success"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
            Connected
          </span>
        </div>

        <h1 class="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-ink">
          Voice Rooms
        </h1>
        <p class="font-body text-sm text-ink-muted">
          Create or join peer-to-peer audio rooms with zero external media servers.
        </p>
      </div>

      <div class="flex items-center gap-3 self-start sm:self-auto">
        <button
          type="button"
          @click="handleRefresh"
          :disabled="voiceStore.loading"
          class="font-button inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-all cursor-pointer disabled:opacity-50"
        >
          <svg
            :class="{ 'animate-spin': voiceStore.loading }"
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
          @click="isCreateOpen = !isCreateOpen"
          class="font-button inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white text-sm font-semibold px-4 py-2 rounded-lg transition-all shadow-xs cursor-pointer"
        >
          <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z"
            />
          </svg>
          <span>Create Room</span>
        </button>
      </div>
    </section>

    <!-- Error Banner -->
    <div
      v-if="voiceStore.error || rtcError"
      role="alert"
      class="rounded-xl bg-danger/10 border border-danger/25 px-4 py-3 flex items-center justify-between gap-4 text-xs font-medium text-danger"
    >
      <span>{{ rtcError || voiceStore.error }}</span>
      <button
        type="button"
        @click="voiceStore.clearError(); rtcError = null"
        class="font-button font-semibold underline shrink-0 cursor-pointer"
      >
        Dismiss
      </button>
    </div>

    <!-- Inline Create Room Panel -->
    <section
      v-if="isCreateOpen"
      class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs"
    >
      <form
        @submit.prevent="handleCreateRoom"
        class="flex flex-col sm:flex-row sm:items-end gap-4"
      >
        <div class="flex-1 space-y-1.5">
          <label for="room-name" class="block text-xs font-semibold text-ink">
            Room Name
          </label>
          <input
            id="room-name"
            v-model="newRoomName"
            type="text"
            maxlength="80"
            required
            placeholder="e.g. Ops Standup"
            class="w-full rounded-lg border border-secondary/25 bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div class="w-full sm:w-40 space-y-1.5">
          <label for="room-max" class="block text-xs font-semibold text-ink">
            Max Participants
          </label>
          <select
            id="room-max"
            v-model.number="newRoomMax"
            class="w-full rounded-lg border border-secondary/25 bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
          >
            <option :value="2">2 users</option>
            <option :value="4">4 users</option>
            <option :value="6">6 users</option>
            <option :value="8">8 users</option>
            <option :value="10">10 users</option>
          </select>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="submit"
            :disabled="voiceStore.actionLoading || !newRoomName.trim()"
            class="font-button bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            {{ voiceStore.actionLoading ? 'Creating...' : 'Create' }}
          </button>
          <button
            type="button"
            @click="isCreateOpen = false"
            class="font-button border border-secondary/30 bg-surface hover:bg-surface-card text-ink text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>

    <!-- Active Voice Session Card -->
    <section
      v-if="joinedRoomId"
      class="bg-surface-card border border-success/30 rounded-xl p-5 shadow-xs space-y-4"
    >
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <span class="h-2.5 w-2.5 rounded-full bg-success animate-pulse" />
            <h2 class="font-heading text-lg font-bold text-ink">
              {{ joinedRoom?.name ?? joinedRoomId }}
            </h2>
            <span class="font-mono text-xs text-ink-muted">({{ joinedRoomId }})</span>
          </div>
          <p class="text-xs text-ink-muted">
            Joined as <span class="font-semibold text-ink">{{ myDisplayName }}</span>
            · {{ livePeers.length + 1 }} participant{{ livePeers.length === 0 ? '' : 's' }} in room
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            @click="toggleMute"
            :class="
              isMuted
                ? 'bg-warning/15 text-warning border-warning/30'
                : 'bg-surface text-ink border-secondary/30 hover:bg-surface-card'
            "
            class="font-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>{{ isMuted ? 'Unmute Mic' : 'Mute Mic' }}</span>
          </button>

          <button
            type="button"
            @click="leaveRoom"
            class="font-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-danger hover:bg-danger-hover text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>Leave Room</span>
          </button>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 pt-2 border-t border-secondary/15">
        <span
          class="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 border border-primary/25 px-3 py-1.5 text-xs font-semibold text-primary"
        >
          <span
            :class="isMuted ? 'bg-warning' : 'bg-success'"
            class="h-1.5 w-1.5 rounded-full"
          />
          {{ myDisplayName }} (You{{ isMuted ? ', muted' : '' }})
        </span>

        <span
          v-for="peer in livePeers"
          :key="peer.peer_id"
          class="inline-flex items-center gap-1.5 rounded-lg bg-surface border border-secondary/20 px-3 py-1.5 text-xs font-medium text-ink"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-success" />
          {{ peer.display_name }}
        </span>
      </div>
    </section>

    <!-- KPI Strip -->
    <section class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Active Rooms
        </p>
        <p class="font-heading text-2xl font-bold text-ink tabular-nums mt-2">
          {{ voiceStore.totalRooms }}
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Connected Users
        </p>
        <p class="font-heading text-2xl font-bold text-primary tabular-nums mt-2">
          {{ voiceStore.totalActiveParticipants }}
        </p>
      </div>

      <div class="bg-surface-card border border-secondary/20 rounded-xl p-5 shadow-xs">
        <p class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Open Rooms
        </p>
        <p class="font-heading text-2xl font-bold text-success tabular-nums mt-2">
          {{ voiceStore.availableRooms.length }}
        </p>
      </div>
    </section>

    <!-- Rooms Table Card -->
    <section class="bg-surface-card border border-secondary/20 rounded-xl shadow-xs overflow-hidden">
      <div class="px-6 py-4 border-b border-secondary/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 class="font-heading text-sm font-semibold text-ink">
          Room Directory ({{ displayedRooms.length }})
        </h2>

        <input
          v-model="searchQuery"
          type="text"
          placeholder="Filter by room name or ID..."
          class="w-full sm:w-64 rounded-lg border border-secondary/25 bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <Loader
        v-if="voiceStore.loading && voiceStore.rooms.length === 0"
        label="Loading voice rooms..."
        sublabel="Fetching active rooms and participant counts."
      />

      <div v-else-if="displayedRooms.length === 0" class="py-16 px-6 text-center space-y-3">
        <p class="font-heading text-base font-semibold text-ink">
          No voice rooms found
        </p>
        <p class="font-body text-xs text-ink-muted max-w-md mx-auto">
          Create a new room to start an anonymous WebRTC voice session.
        </p>
        <div class="pt-2">
          <button
            type="button"
            @click="isCreateOpen = true"
            class="font-button bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            + Create First Room
          </button>
        </div>
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr
              class="border-b border-secondary/15 bg-surface/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              <th class="py-3 px-5">Room</th>
              <th class="py-3 px-4">Capacity</th>
              <th class="py-3 px-4">Created (UTC)</th>
              <th class="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody class="divide-y divide-secondary/15 text-sm">
            <tr
              v-for="room in displayedRooms"
              :key="room.id"
              :class="{ 'bg-success/5': joinedRoomId === room.id }"
              class="hover:bg-surface/40 transition-colors"
            >
              <td class="py-3.5 px-5">
                <p class="font-semibold text-ink">{{ room.name }}</p>
                <p class="font-mono text-[11px] text-ink-muted mt-0.5">{{ room.id }}</p>
              </td>

              <td class="py-3.5 px-4 tabular-nums">
                <span class="text-xs font-medium text-ink">
                  {{ room.participant_count }} / {{ room.max_participants }}
                </span>
              </td>

              <td class="py-3.5 px-4 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                {{ formatTimestamp(room.created_at) }}
              </td>

              <td class="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                <button
                  v-if="joinedRoomId !== room.id"
                  type="button"
                  @click="joinRoom(room)"
                  :disabled="isConnecting || room.participant_count >= room.max_participants"
                  class="font-button inline-flex items-center px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {{ room.participant_count >= room.max_participants ? 'Full' : 'Join' }}
                </button>
                <button
                  v-else
                  type="button"
                  @click="leaveRoom"
                  class="font-button inline-flex items-center px-3 py-1.5 rounded-lg border border-warning/30 text-warning hover:bg-warning/10 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Leave
                </button>

                <button
                  type="button"
                  @click="handleDeleteRoom(room.id)"
                  :disabled="deletingId === room.id"
                  class="font-button inline-flex items-center px-3 py-1.5 rounded-lg border border-danger/30 text-danger hover:bg-danger/10 disabled:opacity-50 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {{ deletingId === room.id ? 'Deleting...' : 'Delete' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Hidden container for remote WebRTC audio tracks -->
    <div ref="audioContainerRef" class="hidden" />
  </main>
</template>