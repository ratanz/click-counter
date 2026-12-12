"use client";

import React, { useRef, useCallback, useSyncExternalStore } from "react";
import {
  shouldUseIOSSwitchHaptics,
  notifyDirectSwitchHaptic,
} from "./haptics";

const emptySubscribe = () => () => {};

/**
 * Hydration-safe hook that returns true on iOS/iPadOS devices without `navigator.vibrate`.
 */
export function useIsIOSSwitchHaptics(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    shouldUseIOSSwitchHaptics,
    () => false
  );
}

interface IosHapticOverlayProps {
  onActivate?: (e: React.MouseEvent<HTMLElement>) => void;
  className?: string;
}

/**
 * Transparent native `<input type="checkbox" switch>` overlay for iOS Safari.
 * Direct physical taps hit the native switch/label control, triggering the Taptic Engine
 * even on iOS 26.5+ where programmatic `.click()` on hidden switches is blocked.
 */
export function IosHapticOverlay({
  onActivate,
  className = "",
}: IosHapticOverlayProps) {
  const isIOS = useIsIOSSwitchHaptics();
  const labelRef = useRef<HTMLLabelElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const skipNextInputClickRef = useRef(false);

  const setSwitchRef = useCallback((el: HTMLInputElement | null) => {
    inputRef.current = el;
    if (el) {
      el.setAttribute("switch", "");
    }
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLLabelElement>) => {
      e.stopPropagation();

      // If the user tapped the <label> outside the <input>, the browser fires a click
      // on <label> and then synchronously dispatches a synthetic click on <input>.
      // Deduplicate so `onActivate` only runs once per physical tap.
      if (e.target === inputRef.current && skipNextInputClickRef.current) {
        skipNextInputClickRef.current = false;
        return;
      }

      if (e.target === labelRef.current) {
        skipNextInputClickRef.current = true;
        queueMicrotask(() => {
          skipNextInputClickRef.current = false;
        });
      }

      notifyDirectSwitchHaptic();
      onActivate?.(e);
    },
    [onActivate]
  );

  if (!isIOS) {
    return null;
  }

  return (
    <label
      ref={labelRef}
      aria-hidden="true"
      onClick={handleClick}
      onContextMenu={(e) => e.preventDefault()}
      className={`absolute inset-0 w-full h-full opacity-0 cursor-pointer select-none overflow-hidden touch-manipulation [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] ${className}`}
    >
      <input
        ref={setSwitchRef}
        type="checkbox"
        aria-hidden="true"
        tabIndex={-1}
        className="absolute inset-0 w-full h-full opacity-0 m-0 cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
      />
    </label>
  );
}
