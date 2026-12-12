// Synthesized Web Audio API sound effects for tactile clicks and hold-to-reset whoosh
let audioCtx: AudioContext | null = null;
let cachedWhooshBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function getWhooshNoiseBuffer(
  ctx: AudioContext,
  minDurationSec: number
): AudioBuffer {
  if (cachedWhooshBuffer && cachedWhooshBuffer.length >= ctx.sampleRate * minDurationSec) {
    return cachedWhooshBuffer;
  }

  const frameCount = Math.ceil(ctx.sampleRate * minDurationSec);
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const channelData = buffer.getChannelData(0);

  // One-pole smoothed noise for a silky, breathy airy whoosh
  let lastOut = 0;
  for (let i = 0; i < frameCount; i++) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.1 * white) / 1.1;
    channelData[i] = lastOut * 3.4;
  }

  cachedWhooshBuffer = buffer;
  return buffer;
}

export interface ResetHoldSoundHandle {
  cancel: () => void;
  complete: () => void;
}

/**
 * Starts a synthesized rising airy "whoosh" + subtle harmonic riser immediately on press
 * over `durationMs` for the hold-to-reset gesture.
 */
export function startResetHoldSound(
  durationMs = 3000
): ResetHoldSoundHandle | null {
  try {
    const ctx = getAudioContext();
    if (!ctx) return null;

    const now = ctx.currentTime;
    const durationSec = Math.max(0.5, durationMs / 1000);
    const attackSec = 0.045;

    // 1. Airy filtered noise whoosh layer (immediate soft attack, then smooth swell)
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = getWhooshNoiseBuffer(ctx, durationSec + 0.25);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.setValueAtTime(1.2, now);
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + durationSec);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.065, now + attackSec);
    noiseGain.gain.exponentialRampToValueAtTime(0.24, now + durationSec * 0.94);

    noiseSource.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    // 2. Subtle warm rising undertone right from press
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + durationSec);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.025, now + attackSec);
    oscGain.gain.exponentialRampToValueAtTime(0.075, now + durationSec * 0.95);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    noiseSource.start(now);
    osc.start(now);

    let finished = false;

    const tearDown = (fadeSec: number) => {
      if (finished) return;
      finished = true;
      try {
        const stopAt = ctx.currentTime;
        noiseGain.gain.cancelScheduledValues(stopAt);
        noiseGain.gain.setValueAtTime(
          Math.max(0.0001, noiseGain.gain.value),
          stopAt
        );
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, stopAt + fadeSec);

        oscGain.gain.cancelScheduledValues(stopAt);
        oscGain.gain.setValueAtTime(
          Math.max(0.0001, oscGain.gain.value),
          stopAt
        );
        oscGain.gain.exponentialRampToValueAtTime(0.0001, stopAt + fadeSec);

        noiseSource.stop(stopAt + fadeSec + 0.02);
        osc.stop(stopAt + fadeSec + 0.02);
      } catch {
        // Ignore already-stopped AudioNodes
      }
    };

    return {
      cancel: () => tearDown(0.08),
      complete: () => tearDown(0.04),
    };
  } catch {
    return null;
  }
}

export function playClickSound(
  type: "increase" | "decrease" | "reset" | "milestone" = "increase"
) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;

    if (type === "increase") {
      // Crisp, tactile mechanical click
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.04);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === "decrease") {
      // Lower pitch subtle pop
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.04);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === "reset") {
      // Crisp downward whoosh-release confirmation
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === "milestone") {
      // Pleasant harmonic chime
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.06); // A5
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch {
    // AudioContext blocked or not supported
  }
}
