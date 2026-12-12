// Cross-platform haptic feedback utility:
// - Android & supporting browsers: Web Vibration API (`navigator.vibrate`)
// - iOS / iPadOS (WebKit does not support `navigator.vibrate`): native `<input type="checkbox" switch>`
//   Taptic Engine trigger, supporting both direct-tap overlays (iOS 17.4–26.5+) and programmatic fallback.

export type HapticType = "increase" | "decrease" | "reset" | "milestone";

const IOS_FALLBACK_SWITCH_ID = "ios-haptic-fallback-switch";
const DIRECT_SWITCH_GRACE_MS = 100;

let fallbackLabel: HTMLLabelElement | null = null;
let lastDirectSwitchTapMs = -Infinity;
const scheduledTimeouts = new Set<number>();

/**
 * Detects iOS / iPadOS devices (including iPadOS reporting as MacIntel with touch points).
 */
export function isIOSDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const ua = navigator.userAgent || "";
  const isStandardIOS = /iPad|iPhone|iPod/i.test(ua);
  const isIPadOS =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const hasMSStream = Boolean(
    (window as unknown as { MSStream?: unknown }).MSStream
  );

  return (isStandardIOS || isIPadOS) && !hasMSStream;
}

/**
 * Returns true when WebKit switch-based haptics should be used instead of `navigator.vibrate`.
 */
export function shouldUseIOSSwitchHaptics(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  if ("vibrate" in navigator && typeof navigator.vibrate === "function") {
    return false;
  }
  return isIOSDevice();
}

/**
 * Marks that a direct physical tap on an `<input type="checkbox" switch>` overlay
 * already triggered the primary native Taptic Engine pulse for this interaction.
 */
export function notifyDirectSwitchHaptic(): void {
  if (typeof performance !== "undefined") {
    lastDirectSwitchTapMs = performance.now();
  } else {
    lastDirectSwitchTapMs = Date.now();
  }
}

function getNowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function getOrCreateFallbackLabel(): HTMLLabelElement | null {
  if (typeof document === "undefined" || !document.body) {
    return null;
  }

  if (fallbackLabel && document.body.contains(fallbackLabel)) {
    return fallbackLabel;
  }

  let checkbox = document.getElementById(
    IOS_FALLBACK_SWITCH_ID
  ) as HTMLInputElement | null;

  if (!checkbox) {
    checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = IOS_FALLBACK_SWITCH_ID;
    checkbox.setAttribute("switch", "");
    checkbox.setAttribute("aria-hidden", "true");
    checkbox.tabIndex = -1;
    // Keep rendered in-viewport with opacity 0 (never display:none) so Safari can toggle it without scrolling.
    Object.assign(checkbox.style, {
      position: "fixed",
      top: "0",
      left: "0",
      width: "1px",
      height: "1px",
      opacity: "0",
      pointerEvents: "none",
      margin: "0",
    });
    document.body.appendChild(checkbox);
  }

  let label = document.querySelector<HTMLLabelElement>(
    `label[for="${IOS_FALLBACK_SWITCH_ID}"]`
  );

  if (!label) {
    label = document.createElement("label");
    label.htmlFor = IOS_FALLBACK_SWITCH_ID;
    label.setAttribute("aria-hidden", "true");
    Object.assign(label.style, {
      position: "fixed",
      top: "0",
      left: "0",
      width: "1px",
      height: "1px",
      opacity: "0",
      pointerEvents: "none",
      margin: "0",
    });
    document.body.appendChild(label);
  }

  fallbackLabel = label;
  return fallbackLabel;
}

function fireProgrammaticSwitch(): void {
  const label = getOrCreateFallbackLabel();
  if (label) {
    label.click();
  }
}

function clearScheduledHaptics(): void {
  if (typeof window === "undefined") return;
  for (const id of scheduledTimeouts) {
    window.clearTimeout(id);
  }
  scheduledTimeouts.clear();
}

function triggerIOSSwitchPattern(type: HapticType): void {
  const usedDirectOverlay =
    getNowMs() - lastDirectSwitchTapMs < DIRECT_SWITCH_GRACE_MS;

  clearScheduledHaptics();

  // Single-pulse actions: if a direct switch overlay was just tapped, the native
  // haptic already fired; skip programmatic click to avoid double-haptics on iOS < 26.5.
  if (type === "increase" || type === "decrease") {
    if (!usedDirectOverlay) {
      fireProgrammaticSwitch();
    }
    return;
  }

  // Multi-pulse patterns for reset / milestone (on iOS 17.4–26.4 follow-up pulses fire;
  // on iOS 26.5+ the initial direct tap still produces a clean native haptic).
  const pulseDelays =
    type === "reset"
      ? [0, 70]
      : type === "milestone"
        ? [0, 70, 140]
        : [0];

  for (const delay of pulseDelays) {
    if (delay === 0) {
      if (!usedDirectOverlay) {
        fireProgrammaticSwitch();
      }
      continue;
    }

    const timeoutId = window.setTimeout(() => {
      scheduledTimeouts.delete(timeoutId);
      fireProgrammaticSwitch();
    }, delay);
    scheduledTimeouts.add(timeoutId);
  }
}

/**
 * Fires an escalating tactile tick during a hold gesture (e.g. 3-second hold-to-reset).
 * Progress should be in [0, 1].
 */
export function triggerHoldTickHaptic(progress: number): void {
  if (typeof window === "undefined" || !("navigator" in window)) {
    return;
  }

  const clamped = Math.max(0, Math.min(1, progress));

  try {
    if ("vibrate" in navigator && typeof navigator.vibrate === "function") {
      // Escalate pulse duration from subtle 8ms to firm 24ms as hold nears completion
      const durationMs = Math.round(8 + clamped * 16);
      navigator.vibrate(durationMs);
      return;
    }

    if (isIOSDevice()) {
      fireProgrammaticSwitch();
    }
  } catch {
    // Graceful fallback if vibration is unavailable
  }
}

export function triggerHaptic(type: HapticType = "increase"): void {
  if (typeof window === "undefined" || !("navigator" in window)) {
    return;
  }

  try {
    if ("vibrate" in navigator && typeof navigator.vibrate === "function") {
      switch (type) {
        case "increase":
          // Crisp, snappy tactile mechanical click
          navigator.vibrate(18);
          break;
        case "decrease":
          // Subtler, lighter single pulse
          navigator.vibrate(10);
          break;
        case "reset":
          // Distinct celebratory double-tap burst for completed hold-to-reset
          navigator.vibrate([35, 40, 70]);
          break;
        case "milestone":
          // Rhythmic celebration burst
          navigator.vibrate([35, 30, 35, 30, 75]);
          break;
        default:
          navigator.vibrate(15);
      }
      return;
    }

    if (isIOSDevice()) {
      triggerIOSSwitchPattern(type);
    }
  } catch {
    // Graceful fallback if device permissions or hardware do not support vibration
  }
}
