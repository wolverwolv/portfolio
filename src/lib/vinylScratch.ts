/**
 * Real-time turntable playhead scrubber over /audio/scratch.mp3.
 *
 * Instead of re-triggering a one-shot from 0ms (which stutters on fast scrolls),
 * this maintains a single continuous playhead inside the trimmed real vinyl
 * audio buffer. Scrolling or rubbing down scrubs the playhead forward;
 * reversing direction immediately reverses the waveform from the exact sample
 * it just reached — matching how a real DJ turntable needle responds.
 */

let ctx: AudioContext | null = null;
let grooveSamples: Float32Array | null = null;
let loadingPromise: Promise<void> | null = null;
let processor: ScriptProcessorNode | null = null;

// Continuous turntable physics state
let playhead = 0;
let targetVelocity = 0; // samples per sample (1.0 = normal forward, -1.0 = normal reverse)
let currentVelocity = 0;

function trimSilence(channel: Float32Array): Float32Array {
  const threshold = 0.015;
  let start = 0;
  let end = channel.length - 1;
  while (start < end && Math.abs(channel[start]) < threshold) start++;
  while (end > start && Math.abs(channel[end]) < threshold) end--;
  const pad = Math.min(256, start);
  const slice = channel.slice(Math.max(0, start - pad), Math.min(channel.length, end + 256));
  return slice.length > 512 ? slice : channel;
}

function setupScrubberNode(audioCtx: AudioContext) {
  if (processor) return;

  // 512-sample buffer (~10ms) gives tight DJ scratch responsiveness with zero clicks
  const node = audioCtx.createScriptProcessor(512, 0, 1);

  const warmFilter = audioCtx.createBiquadFilter();
  warmFilter.type = "lowpass";
  warmFilter.frequency.value = 4800;

  const masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.34;

  node.onaudioprocess = (e) => {
    const out = e.outputBuffer.getChannelData(0);
    const samples = grooveSamples;
    if (!samples || samples.length < 2) {
      out.fill(0);
      return;
    }

    const len = samples.length;
    // Decay scroll/rub impulse smoothly when hand stops moving
    targetVelocity *= 0.78;
    if (Math.abs(targetVelocity) < 0.01) targetVelocity = 0;

    for (let i = 0; i < out.length; i++) {
      // Snappy per-sample smoothing keeps direction flips crisp without clicks
      currentVelocity += (targetVelocity - currentVelocity) * 0.012;
      const absVel = Math.abs(currentVelocity);

      if (absVel < 0.015) {
        out[i] = 0;
        continue;
      }

      playhead += currentVelocity;

      // Wrap cleanly inside the active vinyl groove
      if (playhead >= len - 1) {
        playhead -= len - 1;
      } else if (playhead < 0) {
        playhead += len - 1;
      }

      // Linear interpolation for smooth pitch bending at any scrub speed
      const idx = Math.floor(playhead);
      const frac = playhead - idx;
      const s0 = samples[idx];
      const s1 = samples[idx + 1 < len ? idx + 1 : 0];
      const interpolated = s0 + (s1 - s0) * frac;

      // Fade gain cleanly down to 0 as platter comes to rest
      const env = Math.min(1, (absVel - 0.015) * 2.2);
      out[i] = interpolated * env;
    }
  };

  node.connect(warmFilter);
  warmFilter.connect(masterGain);
  masterGain.connect(audioCtx.destination);
  processor = node;
}

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    setupScrubberNode(ctx);
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function loadScratchSample(audioCtx: AudioContext): Promise<void> {
  if (grooveSamples) return Promise.resolve();
  if (loadingPromise) return loadingPromise;

  loadingPromise = fetch("/audio/scratch.mp3")
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((arr) => audioCtx.decodeAudioData(arr))
    .then((decoded) => {
      // Mix down to mono and trim silence so 100% of the buffer is active vinyl groove
      const left = decoded.getChannelData(0);
      if (decoded.numberOfChannels > 1) {
        const right = decoded.getChannelData(1);
        const mono = new Float32Array(left.length);
        for (let i = 0; i < left.length; i++) {
          mono[i] = (left[i] + right[i]) * 0.5;
        }
        grooveSamples = trimSilence(mono);
      } else {
        grooveSamples = trimSilence(left);
      }
      playhead = 0;
    })
    .catch((err) => {
      console.error("Failed to load vinyl scratch sample:", err);
      loadingPromise = null;
    });

  return loadingPromise;
}

/** Call on pointerdown/keydown so browser audio unlocks and preloads the real MP3. */
export function unlockVinylAudio() {
  const audioCtx = ensureContext();
  if (audioCtx) {
    loadScratchSample(audioCtx);
  }
}

/**
 * Feeds real-time scroll/rub velocity into the turntable playhead.
 * @param delta Positive = scrub forward, Negative = scrub backward
 */
export function triggerVinylScratch(delta: number) {
  if (Math.abs(delta) < 2) return;

  const audioCtx = ensureContext();
  if (!audioCtx || audioCtx.state !== "running") return;

  if (!grooveSamples) {
    loadScratchSample(audioCtx);
    return;
  }

  // Keep playback right in the natural recorded scratch pocket (0.72x .. 1.2x)
  const norm = Math.max(-1, Math.min(1, delta / 140));
  const speed = Math.sign(norm) * (0.72 + Math.abs(norm) * 0.48);
  targetVelocity = Math.max(-1.25, Math.min(1.25, targetVelocity * 0.4 + speed * 0.6));
}
