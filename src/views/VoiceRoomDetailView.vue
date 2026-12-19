<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  useVoiceChatStore,
  type VoiceParticipant,
  type VoiceRoom,
} from '../stores/voiceroom';
import { useActiveSpeaker } from '../composables/useActiveSpeaker';
import Loader from '../components/Loader.vue';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    // Once deployed behind coturn on your VPS, add your TURN server here:
    // { urls: 'turn:rtc.codewalk.in:3478', username: '...', credential: '...' },
  ],
};

function getWsBaseUrl(): string {
  const apiUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (apiUrl) {
    const url = new URL(apiUrl, window.location.origin);
    const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${url.host}/api/voicechat/ws`;
  }

  // Fallback for local dev when VITE_API_BASE_URL isn't set
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'wss://cloud.codewalk.in/api/voicechat/ws';
    // return 'ws://localhost:8000/api/voicechat/ws';
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/voicechat/ws`;
}

const route = useRoute();
const router = useRouter();
const voiceStore = useVoiceChatStore();
const { speakingIds, trackStream, untrackStream, cleanup: cleanupAudioAnalyser } =
  useActiveSpeaker(18);

const roomId = computed<string>(() => String(route.params.id ?? ''));
const room = ref<VoiceRoom | null>(null);
const loadingRoom = ref(true);
const loadError = ref<string | null>(null);

// Session state
const isConnected = ref(false);
const isConnecting = ref(false);
const rtcError = ref<string | null>(null);
const autoplayBlocked = ref(false);

const myPeerId = ref<string | null>(null);
const myDisplayName = ref<string | null>(null);
const remotePeers = ref<VoiceParticipant[]>([]);

const isMuted = ref(false);
const isDeafened = ref(false);
const copiedLink = ref(false);

const wsRef = ref<WebSocket | null>(null);
const localStreamRef = ref<MediaStream | null>(null);
const peerConnections = new Map<string, RTCPeerConnection>();
const audioContainerRef = ref<HTMLDivElement | null>(null);

const totalInRoom = computed<number>(() =>
  isConnected.value ? remotePeers.value.length + 1 : room.value?.participant_count ?? 0
);

function getInitials(name: string): string {
  const clean = name.replace(/^Guest-/, '').slice(0, 2);
  return clean.toUpperCase() || 'G';
}

function createPeerConnection(remotePeerId: string): RTCPeerConnection {
  const pc = new RTCPeerConnection(ICE_SERVERS);

  if (localStreamRef.value) {
    localStreamRef.value.getTracks().forEach((track) => {
      pc.addTrack(track, localStreamRef.value as MediaStream);
    });
  }

  pc.onicecandidate = (event) => {
    if (event.candidate && wsRef.value?.readyState === WebSocket.OPEN) {
      wsRef.value.send(
        JSON.stringify({
          type: 'ice-candidate',
          target: remotePeerId,
          candidate: event.candidate,
        })
      );
    }
  };

  pc.ontrack = (event) => {
    const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
    let audioEl = document.getElementById(
      `voice-audio-${remotePeerId}`
    ) as HTMLAudioElement | null;

    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.id = `voice-audio-${remotePeerId}`;
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      audioContainerRef.value?.appendChild(audioEl);
    }

    audioEl.muted = isDeafened.value;
    audioEl.srcObject = remoteStream;
    void audioEl.play().catch(() => {
      autoplayBlocked.value = true;
    });

    trackStream(remotePeerId, remoteStream);
  };

  peerConnections.set(remotePeerId, pc);
  return pc;
}

function cleanupPeer(remotePeerId: string) {
  const pc = peerConnections.get(remotePeerId);
  if (pc) {
    pc.close();
    peerConnections.delete(remotePeerId);
  }
  untrackStream(remotePeerId);

  const audioEl = document.getElementById(`voice-audio-${remotePeerId}`);
  if (audioEl) audioEl.remove();

  remotePeers.value = remotePeers.value.filter((p) => p.peer_id !== remotePeerId);
}

async function fetchRoomDetails() {
  if (!roomId.value) {
    loadError.value = 'Invalid room ID.';
    loadingRoom.value = false;
    return;
  }

  loadingRoom.value = true;
  loadError.value = null;

  const found = await voiceStore.fetchRoomById(roomId.value);
  if (!found) {
    room.value = null;
    loadError.value = voiceStore.error || 'Voice room not found or may have been deleted.';
  } else {
    room.value = found;
  }

  loadingRoom.value = false;
}

async function joinAudio() {
  if (isConnected.value || isConnecting.value || !room.value) {
    console.warn('[voice] Skipped joinAudio:', {
      isConnected: isConnected.value,
      isConnecting: isConnecting.value,
      hasRoom: !!room.value,
    });
    return;
  }

  isConnecting.value = true;
  rtcError.value = null;
  autoplayBlocked.value = false;

  try {
    console.log('[voice] 1. Requesting microphone...');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    console.log('[voice] 2. Microphone acquired:', stream.getAudioTracks()[0]?.label);

    localStreamRef.value = stream;
    trackStream('self', stream);

    const wsUrl = `${getWsBaseUrl()}/${roomId.value}`;
    console.log('[voice] 3. Opening WebSocket:', wsUrl);
    const ws = new WebSocket(wsUrl);
    wsRef.value = ws;

    ws.onopen = () => {
      console.log('[voice] 4. WebSocket OPEN (readyState:', ws.readyState, ')');
    };

    ws.onmessage = async (event) => {
      const msg = JSON.parse(event.data);
      console.log('[voice] 5. WS message received:', msg.type, msg);

      try {
        if (msg.type === 'joined') {
          isConnected.value = true;
          isConnecting.value = false;
          myPeerId.value = msg.peerId;
          myDisplayName.value = msg.displayName;
          remotePeers.value = msg.peers ?? [];

          for (const peer of remotePeers.value) {
            const pc = createPeerConnection(peer.peer_id);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            console.log('[voice] Sending offer to', peer.peer_id);
            ws.send(
              JSON.stringify({
                type: 'offer',
                target: peer.peer_id,
                sdp: pc.localDescription,
              })
            );
          }
        } else if (msg.type === 'peer-joined' && msg.peer) {
          if (!remotePeers.value.some((p) => p.peer_id === msg.peer.peer_id)) {
            remotePeers.value.push(msg.peer);
          }
        } else if (msg.type === 'offer' && msg.sender) {
          const pc = createPeerConnection(msg.sender);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          console.log('[voice] Sending answer to', msg.sender);
          ws.send(
            JSON.stringify({
              type: 'answer',
              target: msg.sender,
              sdp: pc.localDescription,
            })
          );
        } else if (msg.type === 'answer' && msg.sender) {
          const pc = peerConnections.get(msg.sender);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          }
        } else if (msg.type === 'ice-candidate' && msg.sender && msg.candidate) {
          const pc = peerConnections.get(msg.sender);
          if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          }
        } else if (msg.type === 'peer-left' && msg.peerId) {
          cleanupPeer(msg.peerId);
        }
      } catch (msgErr) {
        console.error('[voice] Error handling WS message:', msg.type, msgErr);
      }
    };

    ws.onerror = (err) => {
      console.error('[voice] WebSocket error:', err);
      rtcError.value = 'WebSocket signaling error. Check that the backend is reachable.';
      isConnecting.value = false;
    };

    ws.onclose = (event) => {
      console.warn('[voice] WebSocket closed:', {
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean,
      });
      if (event.code === 1008 && event.reason) {
        rtcError.value = event.reason;
      } else if (!isConnected.value && !rtcError.value) {
        rtcError.value = `WebSocket closed before joining (code ${event.code}).`;
      }
      isConnecting.value = false;
      leaveAudio();
    };
  } catch (err) {
    console.error('[voice] joinAudio caught error:', err);
    rtcError.value =
      err instanceof Error ? err.message : 'Could not access microphone or connect.';
    isConnecting.value = false;
    leaveAudio();
  }
}

function leaveAudio() {
  if (wsRef.value) {
    wsRef.value.onclose = null;
    wsRef.value.close();
    wsRef.value = null;
  }

  Array.from(peerConnections.keys()).forEach((peerId) => cleanupPeer(peerId));
  cleanupAudioAnalyser();

  if (localStreamRef.value) {
    localStreamRef.value.getTracks().forEach((track) => track.stop());
    localStreamRef.value = null;
  }

  isConnected.value = false;
  isConnecting.value = false;
  myPeerId.value = null;
  myDisplayName.value = null;
  remotePeers.value = [];
  isMuted.value = false;
  isDeafened.value = false;
  autoplayBlocked.value = false;
}

function toggleMute() {
  if (!localStreamRef.value) return;
  const nextMuted = !isMuted.value;
  localStreamRef.value.getAudioTracks().forEach((track) => {
    track.enabled = !nextMuted;
  });
  isMuted.value = nextMuted;
}

function toggleDeafen() {
  const nextDeafened = !isDeafened.value;
  isDeafened.value = nextDeafened;

  const container = audioContainerRef.value;
  if (!container) return;
  container.querySelectorAll('audio').forEach((el) => {
    el.muted = nextDeafened;
  });
}

function unlockAudioPlayback() {
  const container = audioContainerRef.value;
  if (!container) return;
  container.querySelectorAll('audio').forEach((el) => {
    void el.play().catch(() => {});
  });
  autoplayBlocked.value = false;
}

async function copyRoomLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    copiedLink.value = true;
    setTimeout(() => {
      copiedLink.value = false;
    }, 1500);
  } catch {
    // Clipboard unavailable
  }
}

function goBack() {
  leaveAudio();
  void router.push('/voicechat');
}

onMounted(() => {
  void fetchRoomDetails();
});

onUnmounted(() => {
  leaveAudio();
});
</script>

<template>
  <main class="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
    <!-- Top Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        @click="goBack"
        class="font-button inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink transition-colors cursor-pointer"
      >
        <span>&larr; Back to Voice Rooms</span>
      </button>

      <button
        type="button"
        @click="copyRoomLink"
        class="font-button inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-secondary/30 bg-surface-card hover:bg-surface text-xs font-semibold text-ink transition-colors cursor-pointer"
      >
        <span>{{ copiedLink ? 'Link Copied' : 'Copy Room Link' }}</span>
      </button>
    </div>

    <!-- Loading State -->
    <Loader
      v-if="loadingRoom"
      label="Loading voice room..."
      sublabel="Fetching room details and participant count."
    />

    <!-- Not Found State -->
    <section
      v-else-if="loadError"
      class="bg-surface-card border border-danger/25 rounded-xl p-10 text-center space-y-3"
    >
      <p class="font-heading text-lg font-bold text-ink">Room Unavailable</p>
      <p class="text-sm text-ink-muted">{{ loadError }}</p>
      <div class="pt-2">
        <button
          type="button"
          @click="goBack"
          class="font-button bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
        >
          Return to Directory
        </button>
      </div>
    </section>

    <!-- Room Content -->
    <template v-else-if="room">
      <!-- Header Card -->
      <section
        class="bg-surface-card border border-secondary/20 rounded-xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <span
              :class="
                isConnected
                  ? 'bg-success/10 border-success/25 text-success'
                  : 'bg-surface border-secondary/20 text-ink-muted'
              "
              class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            >
              <span
                :class="isConnected ? 'bg-success animate-pulse' : 'bg-ink-muted/60'"
                class="h-1.5 w-1.5 rounded-full"
              />
              {{ isConnected ? 'Live Audio Connected' : 'Not Connected' }}
            </span>
            <span class="font-mono text-[11px] text-ink-muted">ID: {{ room.id }}</span>
          </div>

          <h1 class="font-heading text-2xl font-bold text-ink">{{ room.name }}</h1>
          <p class="text-xs text-ink-muted">
            {{ totalInRoom }} / {{ room.max_participants }} participants
          </p>
        </div>

        <div class="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            v-if="!isConnected"
            type="button"
            @click="joinAudio"
            :disabled="isConnecting || room.participant_count >= room.max_participants"
            class="font-button inline-flex items-center gap-2 bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors cursor-pointer"
          >
            {{ isConnecting ? 'Connecting...' : 'Join Voice' }}
          </button>

          <button
            v-else
            type="button"
            @click="leaveAudio"
            class="font-button inline-flex items-center gap-2 bg-danger hover:bg-danger-hover text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors cursor-pointer"
          >
            Leave Voice
          </button>
        </div>
      </section>

      <!-- Errors / Autoplay Unlock Banner -->
      <div
        v-if="rtcError"
        role="alert"
        class="rounded-xl bg-danger/10 border border-danger/25 px-4 py-3 flex items-center justify-between gap-4 text-xs font-medium text-danger"
      >
        <span>{{ rtcError }}</span>
        <button
          type="button"
          @click="rtcError = null"
          class="font-button font-semibold underline shrink-0 cursor-pointer"
        >
          Dismiss
        </button>
      </div>

      <div
        v-if="autoplayBlocked"
        class="rounded-xl bg-warning/10 border border-warning/25 px-4 py-3 flex items-center justify-between gap-4 text-xs font-medium text-warning"
      >
        <span>Your browser paused incoming audio. Click to enable listening.</span>
        <button
          type="button"
          @click="unlockAudioPlayback"
          class="font-button font-semibold underline shrink-0 cursor-pointer"
        >
          Enable Audio
        </button>
      </div>

      <!-- Participant Stage -->
      <section class="bg-surface-card border border-secondary/20 rounded-xl p-6 shadow-xs space-y-5">
        <div class="flex items-center justify-between">
          <h2 class="font-heading text-sm font-semibold text-ink">
            Participants ({{ isConnected ? remotePeers.length + 1 : 0 }})
          </h2>
          <span v-if="isConnected" class="text-xs text-ink-muted">
            Green ring indicates active speaker
          </span>
        </div>

        <div v-if="!isConnected" class="py-12 text-center space-y-2">
          <p class="font-heading text-base font-semibold text-ink">
            Ready to join?
          </p>
          <p class="text-xs text-ink-muted max-w-sm mx-auto">
            Click <strong>Join Voice</strong> above and allow microphone access to talk and listen with everyone in this room.
          </p>
        </div>

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <!-- Self Card -->
          <div
            :class="
              speakingIds.has('self') && !isMuted
                ? 'border-success ring-2 ring-success/40 bg-success/5'
                : 'border-secondary/20 bg-surface'
            "
            class="rounded-xl border p-4 flex items-center gap-3.5 transition-all duration-150"
          >
            <div
              :class="
                speakingIds.has('self') && !isMuted
                  ? 'bg-success text-white'
                  : 'bg-primary/15 text-primary'
              "
              class="h-11 w-11 rounded-full flex items-center justify-center font-heading font-bold text-sm shrink-0 transition-colors"
            >
              {{ getInitials(myDisplayName ?? 'You') }}
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold text-ink truncate">
                {{ myDisplayName }} <span class="text-xs font-normal text-ink-muted">(You)</span>
              </p>
              <p class="text-xs mt-0.5" :class="isMuted ? 'text-warning' : speakingIds.has('self') ? 'text-success font-medium' : 'text-ink-muted'">
                {{ isMuted ? 'Muted' : speakingIds.has('self') ? 'Speaking...' : 'Listening' }}
              </p>
            </div>
          </div>

          <!-- Remote Peer Cards -->
          <div
            v-for="peer in remotePeers"
            :key="peer.peer_id"
            :class="
              speakingIds.has(peer.peer_id)
                ? 'border-success ring-2 ring-success/40 bg-success/5'
                : 'border-secondary/20 bg-surface'
            "
            class="rounded-xl border p-4 flex items-center gap-3.5 transition-all duration-150"
          >
            <div
              :class="
                speakingIds.has(peer.peer_id)
                  ? 'bg-success text-white'
                  : 'bg-secondary/20 text-ink'
              "
              class="h-11 w-11 rounded-full flex items-center justify-center font-heading font-bold text-sm shrink-0 transition-colors"
            >
              {{ getInitials(peer.display_name) }}
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold text-ink truncate">
                {{ peer.display_name }}
              </p>
              <p
                class="text-xs mt-0.5"
                :class="speakingIds.has(peer.peer_id) ? 'text-success font-medium' : 'text-ink-muted'"
              >
                {{ speakingIds.has(peer.peer_id) ? 'Speaking...' : 'Connected' }}
              </p>
            </div>
          </div>
        </div>

        <!-- Bottom Audio Controls -->
        <div
          v-if="isConnected"
          class="pt-4 border-t border-secondary/15 flex flex-wrap items-center justify-center gap-3"
        >
          <button
            type="button"
            @click="toggleMute"
            :class="
              isMuted
                ? 'bg-warning/15 text-warning border-warning/30'
                : 'bg-surface text-ink border-secondary/30 hover:bg-surface-card'
            "
            class="font-button px-4 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
          >
            {{ isMuted ? 'Unmute Mic' : 'Mute Mic' }}
          </button>

          <button
            type="button"
            @click="toggleDeafen"
            :class="
              isDeafened
                ? 'bg-warning/15 text-warning border-warning/30'
                : 'bg-surface text-ink border-secondary/30 hover:bg-surface-card'
            "
            class="font-button px-4 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
          >
            {{ isDeafened ? 'Undeafen' : 'Deafen' }}
          </button>
        </div>
      </section>
    </template>

    <!-- Hidden container for remote WebRTC audio playback -->
    <div ref="audioContainerRef" class="hidden" />
  </main>
</template>