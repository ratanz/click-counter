// Haptic feedback utility for mobile devices using Web Vibration API

export type HapticType = "increase" | "decrease" | "reset" | "milestone";

export function triggerHaptic(type: HapticType = "increase") {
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
          // Distinct double-tap pattern for reset
          navigator.vibrate([25, 35, 25]);
          break;
        case "milestone":
          // Rhythmic celebration burst
          navigator.vibrate([35, 30, 35, 30, 75]);
          break;
        default:
          navigator.vibrate(15);
      }
    }
  } catch {
    // Graceful fallback if device permissions or hardware do not support vibration
  }
}
