import { ref } from 'vue';

interface AnalyserEntry {
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  data: Uint8Array<ArrayBuffer>;
}

export function useActiveSpeaker(threshold = 18) {
  const speakingIds = ref<Set<string>>(new Set());
  let audioCtx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const entries = new Map<string, AnalyserEntry>();

  function ensureContext() {
    if (!audioCtx) {
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    if (timer === null) {
      timer = setInterval(pollLevels, 120);
    }
  }

  function pollLevels() {
    const next = new Set<string>();
    entries.forEach(({ analyser, data }, peerId) => {
      analyser.getByteFrequencyData(data);
      const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
      if (avg > threshold) {
        next.add(peerId);
      }
    });
    speakingIds.value = next;
  }

  function trackStream(peerId: string, stream: MediaStream) {
    untrackStream(peerId);
    ensureContext();
    if (!audioCtx || stream.getAudioTracks().length === 0) return;

    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);

    entries.set(peerId, {
      source,
      analyser,
      data: new Uint8Array(analyser.frequencyBinCount),
    });
  }

  function untrackStream(peerId: string) {
    const entry = entries.get(peerId);
    if (entry) {
      entry.source.disconnect();
      entry.analyser.disconnect();
      entries.delete(peerId);
    }
    const next = new Set(speakingIds.value);
    next.delete(peerId);
    speakingIds.value = next;
  }

  function cleanup() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    entries.forEach((_, peerId) => untrackStream(peerId));
    if (audioCtx) {
      void audioCtx.close();
      audioCtx = null;
    }
    speakingIds.value = new Set();
  }

  return { speakingIds, trackStream, untrackStream, cleanup };
}