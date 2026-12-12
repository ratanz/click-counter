"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import confetti from "canvas-confetti";
import {
  RotateCcw,
  Volume2,
  VolumeX,
  Plus,
  Minus,
  Sparkles,
} from "lucide-react";
import {
  playClickSound,
  playHoldTickSound,
  startResetHoldSound,
  unlockAudioContext,
  type ResetHoldSoundHandle,
} from "./sound";
import { triggerHaptic, triggerHoldTickHaptic } from "./haptics";
import { IosHapticOverlay } from "./IosHapticOverlay";
import { usePersistedCount, updatePersistedCount } from "./counterStorage";

interface Ripple {
  id: number;
  x: number;
  y: number;
}

type HoldSource = "top" | "mobile" | "key" | null;

const RESET_HOLD_DURATION_MS = 3000;
const HOLD_TICK_PROGRESS_THRESHOLDS = [
  0, 0.12, 0.24, 0.36, 0.47, 0.57, 0.66, 0.74, 0.81, 0.87, 0.92, 0.96,
];

export function ClickCounter() {
  const count = usePersistedCount();
  const [isSoundOn, setIsSoundOn] = useState<boolean>(true);
  const [isPopAnimating, setIsPopAnimating] = useState<boolean>(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const [holdSource, setHoldSource] = useState<HoldSource>(null);
  const [holdProgress, setHoldProgress] = useState<number>(0);
  const [showHoldHint, setShowHoldHint] = useState<boolean>(false);
  const [isResetFlashing, setIsResetFlashing] = useState<boolean>(false);

  const heroCardRef = useRef<HTMLDivElement>(null);
  const holdActiveRef = useRef<boolean>(false);
  const holdRafRef = useRef<number | null>(null);
  const holdStartTimeRef = useRef<number>(0);
  const holdTickIndexRef = useRef<number>(0);
  const holdSoundRef = useRef<ResetHoldSoundHandle | null>(null);
  const holdHintTimeoutRef = useRef<number | null>(null);
  const resetFlashTimeoutRef = useRef<number | null>(null);

  // Trigger milestone confetti and celebration
  const triggerMilestone = useCallback((newCount: number) => {
    if (newCount > 0 && (newCount % 100 === 0 || newCount === 50)) {
      try {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.6 },
          colors: ["#18181b", "#52525b", "#a1a1aa", "#ffffff"],
          disableForReducedMotion: true,
        });
      } catch {}
    }
  }, []);

  // Animate number pop
  const triggerPop = useCallback(() => {
    setIsPopAnimating(true);
    window.setTimeout(() => setIsPopAnimating(false), 200);
  }, []);

  // Spawn visual liquid ripple
  const addRipple = useCallback((clientX?: number, clientY?: number) => {
    if (!heroCardRef.current) return;
    const rect = heroCardRef.current.getBoundingClientRect();
    const x = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const y = clientY !== undefined ? clientY - rect.top : rect.height / 2;

    const id = Date.now() + Math.random();
    setRipples((prev) => [...prev.slice(-6), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 700);
  }, []);

  // Increment logic (persisted to localStorage)
  const handleIncrement = useCallback(
    (clientX?: number, clientY?: number) => {
      const next = updatePersistedCount((prev) => prev + 1);
      triggerMilestone(next);
      triggerPop();
      addRipple(clientX, clientY);

      const isMilestone = next > 0 && next % 100 === 0;

      if (isSoundOn) {
        playClickSound(isMilestone ? "milestone" : "increase");
      }

      triggerHaptic(isMilestone ? "milestone" : "increase");
    },
    [triggerPop, addRipple, isSoundOn, triggerMilestone]
  );

  // Decrement logic (persisted to localStorage)
  const handleDecrement = useCallback(() => {
    updatePersistedCount((prev) => Math.max(0, prev - 1));
    triggerPop();

    if (isSoundOn) {
      playClickSound("decrease");
    }

    triggerHaptic("decrease");
  }, [triggerPop, isSoundOn]);

  // Reset logic (executed only after completing the 3-second hold)
  const handleReset = useCallback(() => {
    updatePersistedCount(0);

    if (isSoundOn) {
      playClickSound("reset");
    }

    triggerHaptic("reset");
  }, [isSoundOn]);

  const stopHoldLoop = useCallback(() => {
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
  }, []);

  const cancelResetHold = useCallback(
    (showHintIfEarly = true) => {
      if (!holdActiveRef.current) return;

      holdActiveRef.current = false;
      stopHoldLoop();

      holdSoundRef.current?.cancel();
      holdSoundRef.current = null;

      setHoldSource(null);
      setHoldProgress(0);

      if (showHintIfEarly) {
        if (holdHintTimeoutRef.current !== null) {
          window.clearTimeout(holdHintTimeoutRef.current);
        }
        setShowHoldHint(true);
        holdHintTimeoutRef.current = window.setTimeout(() => {
          setShowHoldHint(false);
          holdHintTimeoutRef.current = null;
        }, 1800);
      }
    },
    [stopHoldLoop]
  );

  const completeResetHold = useCallback(() => {
    if (!holdActiveRef.current) return;

    holdActiveRef.current = false;
    stopHoldLoop();

    holdSoundRef.current?.complete();
    holdSoundRef.current = null;

    setHoldSource(null);
    setHoldProgress(0);
    setShowHoldHint(false);

    if (holdHintTimeoutRef.current !== null) {
      window.clearTimeout(holdHintTimeoutRef.current);
      holdHintTimeoutRef.current = null;
    }

    if (resetFlashTimeoutRef.current !== null) {
      window.clearTimeout(resetFlashTimeoutRef.current);
    }
    setIsResetFlashing(true);
    resetFlashTimeoutRef.current = window.setTimeout(() => {
      setIsResetFlashing(false);
      resetFlashTimeoutRef.current = null;
    }, 700);

    handleReset();
  }, [handleReset, stopHoldLoop]);

  const startResetHold = useCallback(
    (source: Exclude<HoldSource, null>) => {
      if (holdActiveRef.current) return;

      holdActiveRef.current = true;
      holdStartTimeRef.current = performance.now();
      holdTickIndexRef.current = 1;

      if (holdHintTimeoutRef.current !== null) {
        window.clearTimeout(holdHintTimeoutRef.current);
        holdHintTimeoutRef.current = null;
      }
      setShowHoldHint(false);
      setHoldSource(source);
      setHoldProgress(0);

      // Fire initial tick synchronously within the user gesture for immediate mobile response
      triggerHoldTickHaptic(0);

      if (isSoundOn) {
        holdSoundRef.current = startResetHoldSound(RESET_HOLD_DURATION_MS);
        playHoldTickSound(0);
      }

      const tick = (now: number) => {
        if (!holdActiveRef.current) return;

        const elapsed = now - holdStartTimeRef.current;
        const progress = Math.min(1, elapsed / RESET_HOLD_DURATION_MS);
        setHoldProgress(progress);

        while (
          holdTickIndexRef.current < HOLD_TICK_PROGRESS_THRESHOLDS.length &&
          progress >= HOLD_TICK_PROGRESS_THRESHOLDS[holdTickIndexRef.current]
        ) {
          triggerHoldTickHaptic(progress);
          if (isSoundOn) {
            playHoldTickSound(progress);
          }
          holdTickIndexRef.current += 1;
        }

        if (progress >= 1) {
          completeResetHold();
          return;
        }

        holdRafRef.current = window.requestAnimationFrame(tick);
      };

      holdRafRef.current = window.requestAnimationFrame(tick);
    },
    [completeResetHold, isSoundOn]
  );

  // Pre-unlock Web Audio on first user touch/click (critical for iOS Safari)
  useEffect(() => {
    const handleFirstUnlock = () => {
      if (isSoundOn) {
        unlockAudioContext();
      }
    };

    window.addEventListener("touchstart", handleFirstUnlock, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchend", handleFirstUnlock, {
      capture: true,
      passive: true,
    });
    window.addEventListener("click", handleFirstUnlock, {
      capture: true,
      passive: true,
    });

    return () => {
      window.removeEventListener("touchstart", handleFirstUnlock, {
        capture: true,
      });
      window.removeEventListener("touchend", handleFirstUnlock, {
        capture: true,
      });
      window.removeEventListener("click", handleFirstUnlock, {
        capture: true,
      });
    };
  }, [isSoundOn]);

  // Cancel active hold cleanly if pointer releases outside or window loses focus
  useEffect(() => {
    if (!holdSource) return;

    const handleWindowRelease = () => {
      cancelResetHold(true);
    };

    window.addEventListener("pointerup", handleWindowRelease);
    window.addEventListener("pointercancel", handleWindowRelease);
    window.addEventListener("blur", handleWindowRelease);

    return () => {
      window.removeEventListener("pointerup", handleWindowRelease);
      window.removeEventListener("pointercancel", handleWindowRelease);
      window.removeEventListener("blur", handleWindowRelease);
    };
  }, [holdSource, cancelResetHold]);

  // Clean up any active RAF/timeouts/audio on unmount
  useEffect(() => {
    return () => {
      stopHoldLoop();
      holdSoundRef.current?.cancel();
      if (holdHintTimeoutRef.current !== null) {
        window.clearTimeout(holdHintTimeoutRef.current);
      }
      if (resetFlashTimeoutRef.current !== null) {
        window.clearTimeout(resetFlashTimeoutRef.current);
      }
    };
  }, [stopHoldLoop]);

  // Desktop keyboard event listener (Hold R for 3s to reset)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space" || e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        setActiveKey("Space");
        handleIncrement();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveKey("ArrowUp");
        handleIncrement();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveKey("ArrowDown");
        handleDecrement();
      } else if ((e.key === "r" || e.key === "R") && !e.repeat) {
        setActiveKey("KeyR");
        startResetHold("key");
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (
        e.code === "Space" ||
        e.key === " " ||
        e.key === "ArrowUp" ||
        e.key === "ArrowDown"
      ) {
        setActiveKey(null);
      } else if (e.key === "r" || e.key === "R") {
        setActiveKey(null);
        cancelResetHold(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [handleIncrement, handleDecrement, startResetHold, cancelResetHold]);

  const isHoldingAny = holdSource !== null;
  const isTopOrKeyHolding = holdSource === "top" || holdSource === "key";
  const isMobileHolding = holdSource === "mobile";
  const remainingSeconds = Math.max(
    0,
    (RESET_HOLD_DURATION_MS * (1 - holdProgress)) / 1000
  ).toFixed(1);

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-xl mx-auto px-4 sm:px-6">
      {/* Top Floating Action Controls: Sound & 3s Hold-to-Reset */}
      <div className="flex items-center justify-end w-full mb-4 sm:mb-6 px-2 gap-2">
        {(holdSource !== null || showHoldHint || isResetFlashing) && (
          <div
            role="status"
            aria-live="polite"
            className="px-3 py-1.5 rounded-full liquid-glass-pill text-[11px] font-bold tracking-wide text-zinc-800 dark:text-zinc-100 flex items-center gap-2 transition-all"
          >
            {holdSource !== null ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-950 dark:bg-white animate-pulse" />
                <span>Hold to reset</span>
              </>
            ) : isResetFlashing ? (
              <span>Counter reset</span>
            ) : (
              <span>Hold 3s to reset</span>
            )}
          </div>
        )}

        <button
          onClick={() => setIsSoundOn(!isSoundOn)}
          id="sound-toggle-btn"
          aria-label={isSoundOn ? "Mute sounds" : "Unmute sounds"}
          title={isSoundOn ? "Sound: On" : "Sound: Off"}
          className="p-2.5 rounded-2xl liquid-glass-btn cursor-pointer"
        >
          {isSoundOn ? (
            <Volume2 className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
          ) : (
            <VolumeX className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
          )}
        </button>

        <div
          className="relative group haptic-btn-group touch-none select-none [-webkit-touch-callout:none]"
          onTouchStart={() => {
            if (isSoundOn) unlockAudioContext();
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            if (isSoundOn) unlockAudioContext();
            startResetHold("top");
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            cancelResetHold(true);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            cancelResetHold(false);
          }}
          onPointerLeave={() => {
            if (holdSource === "top") {
              cancelResetHold(true);
            }
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            type="button"
            id="reset-counter-btn"
            aria-label="Hold 3 seconds to reset counter"
            title="Hold 3s to reset (Hold R)"
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
                e.preventDefault();
                startResetHold("top");
              }
            }}
            onKeyUp={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                cancelResetHold(true);
              }
            }}
            className={`relative overflow-hidden p-2.5 rounded-2xl liquid-glass-btn cursor-pointer select-none touch-none [-webkit-touch-callout:none] transition-transform ${
              isTopOrKeyHolding ? "scale-95" : ""
            } ${showHoldHint ? "animate-hold-nudge" : ""} ${
              isResetFlashing ? "animate-reset-complete-flash" : ""
            }`}
          >
            {/* Rising liquid fill during 3s hold */}
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 bg-zinc-950/20 dark:bg-white/25 pointer-events-none"
              style={{
                height: `${(isTopOrKeyHolding ? holdProgress : 0) * 100}%`,
              }}
            />

            {/* Progress border ring during 3s hold */}
            {isTopOrKeyHolding && (
              <svg
                aria-hidden="true"
                viewBox="0 0 40 40"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <rect
                  x="1.5"
                  y="1.5"
                  width="37"
                  height="37"
                  rx="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  pathLength={100}
                  strokeDasharray={100}
                  strokeDashoffset={100 - holdProgress * 100}
                  className="text-zinc-950 dark:text-white"
                />
              </svg>
            )}

            <RotateCcw
              className={`relative z-10 w-4 h-4 text-zinc-900 dark:text-zinc-100 transition-transform ${
                isTopOrKeyHolding
                  ? "duration-0"
                  : "duration-300 group-hover:-rotate-90"
              }`}
              style={
                isTopOrKeyHolding
                  ? { transform: `rotate(${-holdProgress * 360}deg)` }
                  : undefined
              }
            />
          </button>
        </div>
      </div>

      {/* Main Central Liquid Glass Highlighted Counter Card */}
      <div
        ref={heroCardRef}
        onClick={(e) => handleIncrement(e.clientX, e.clientY)}
        id="counter-hero-card"
        role="button"
        tabIndex={0}
        aria-label="Click to increase counter"
        onKeyDown={(e) => {
          if (e.key === "Enter") handleIncrement();
        }}
        style={
          isHoldingAny
            ? { transform: `scale(${1 - holdProgress * 0.025})` }
            : undefined
        }
        className={`relative w-full aspect-[4/3] sm:aspect-[16/11] max-h-[380px] rounded-3xl sm:rounded-[36px] liquid-glass-hero flex flex-col items-center justify-center p-6 sm:p-10 cursor-pointer select-none touch-manipulation overflow-hidden group focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 dark:focus-visible:ring-zinc-600 ${
          isResetFlashing ? "animate-hero-reset-recoil" : ""
        }`}
      >
        <IosHapticOverlay
          onActivate={(e) => handleIncrement(e.clientX, e.clientY)}
          className="z-20 rounded-3xl sm:rounded-[36px]"
        />

        {/* Hold-to-reset charging vignette */}
        {isHoldingAny && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none bg-radial from-transparent via-zinc-950/5 to-zinc-950/20 dark:via-white/5 dark:to-white/15"
            style={{ opacity: 0.25 + holdProgress * 0.75 }}
          />
        )}

        {/* Dramatic shockwave rings & specular sweep on reset completion */}
        {isResetFlashing && (
          <>
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 w-36 h-36 rounded-full border-2 border-zinc-950/45 dark:border-white/55 pointer-events-none animate-reset-shockwave"
            />
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 w-36 h-36 rounded-full border border-zinc-950/25 dark:border-white/35 bg-zinc-950/10 dark:bg-white/15 pointer-events-none animate-reset-shockwave-delayed"
            />
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 dark:via-white/25 to-transparent pointer-events-none animate-reset-glint-sweep"
            />
          </>
        )}

        {/* Dynamic Ripple waves */}
        {ripples.map((ripple) => (
          <span
            key={ripple.id}
            className="animate-ripple"
            style={{
              left: `${ripple.x}px`,
              top: `${ripple.y}px`,
              width: "160px",
              height: "160px",
            }}
          />
        ))}

        {/* Ambient Specular Glass Glint */}
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/80 dark:via-white/40 to-transparent pointer-events-none" />
        <div className="absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-black/10 dark:via-white/10 to-transparent pointer-events-none" />

        {/* Badge / Label Above Counter */}
        <div className="flex items-center gap-2 mb-3 sm:mb-4 px-3.5 py-1.5 rounded-full liquid-glass-pill z-10 border border-black/5 dark:border-white/10">
          <Sparkles className="w-3.5 h-3.5 text-zinc-800 dark:text-zinc-200" />
          <span className="text-[11px] sm:text-xs font-bold tracking-widest uppercase text-zinc-800 dark:text-zinc-200">
            {isHoldingAny ? `Resetting · ${remainingSeconds}s` : "Times Clicked"}
          </span>
        </div>

        {/* Large Highlighted Counter Display */}
        <div
          className={`relative flex items-center justify-center z-10 my-1 sm:my-2 ${
            isHoldingAny && holdProgress > 0.35 ? "animate-hold-tremor" : ""
          }`}
        >
          <span
            id="click-count-display"
            style={
              isHoldingAny
                ? {
                    transform: `scale(${1 - holdProgress * 0.16})`,
                    opacity: 1 - holdProgress * 0.35,
                    filter:
                      holdProgress > 0.3
                        ? `blur(${(((holdProgress - 0.3) / 0.7) * 2.5).toFixed(2)}px)`
                        : undefined,
                  }
                : undefined
            }
            className={`text-7xl sm:text-8xl md:text-9xl font-extrabold tracking-tight tabular-nums text-zinc-950 dark:text-white drop-shadow-sm ${
              isHoldingAny
                ? ""
                : isResetFlashing
                  ? "animate-value-reset"
                  : isPopAnimating
                    ? "animate-number-pop transition-transform duration-100"
                    : "transition-transform duration-100"
            }`}
          >
            {count.toLocaleString()}
          </span>
        </div>

        {/* Subtle Tap Hint */}
        <div className="mt-3 sm:mt-4 text-xs font-semibold text-zinc-600 dark:text-zinc-300 z-10 flex items-center gap-1.5 transition-opacity group-hover:opacity-100 opacity-80">
          <span>Click anywhere or tap to increase</span>
        </div>
      </div>

      {/* Mobile Touch Action Dock (Enhanced for mobile tapping) */}
      <div className="grid grid-cols-3 gap-3 w-full mt-5 sm:hidden">
        <div className="relative group haptic-btn-group">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDecrement();
            }}
            id="mobile-decrement-btn"
            aria-label="Decrease count"
            className="w-full flex flex-col items-center justify-center py-4 rounded-2xl liquid-glass-btn active:scale-95 group-active:scale-95 transition-all text-zinc-900 dark:text-zinc-100"
          >
            <Minus className="w-6 h-6 mb-1" />
            <span className="text-xs font-bold tracking-wide">Decrease</span>
          </button>
          <IosHapticOverlay
            onActivate={() => handleDecrement()}
            className="z-10 rounded-2xl"
          />
        </div>

        <div className="relative group haptic-btn-group col-span-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleIncrement();
            }}
            id="mobile-increment-btn"
            aria-label="Increase count"
            className="w-full flex flex-col items-center justify-center py-4 rounded-2xl liquid-glass-btn bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 active:scale-95 group-active:scale-95 transition-all font-bold shadow-md"
          >
            <Plus className="w-7 h-7 mb-1" />
            <span className="text-xs font-bold tracking-wide">Increase</span>
          </button>
          <IosHapticOverlay
            onActivate={() => handleIncrement()}
            className="z-10 rounded-2xl"
          />
        </div>

        <div
          className="relative group haptic-btn-group touch-none select-none [-webkit-touch-callout:none]"
          onTouchStart={() => {
            if (isSoundOn) unlockAudioContext();
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            if (isSoundOn) unlockAudioContext();
            startResetHold("mobile");
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            cancelResetHold(true);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            cancelResetHold(false);
          }}
          onPointerLeave={() => {
            if (holdSource === "mobile") {
              cancelResetHold(true);
            }
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            type="button"
            id="mobile-reset-btn"
            aria-label="Hold 3 seconds to reset counter"
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
                e.preventDefault();
                startResetHold("mobile");
              }
            }}
            onKeyUp={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                cancelResetHold(true);
              }
            }}
            className={`relative overflow-hidden w-full flex flex-col items-center justify-center py-4 rounded-2xl liquid-glass-btn transition-all text-zinc-900 dark:text-zinc-100 select-none touch-none [-webkit-touch-callout:none] ${
              isMobileHolding ? "scale-95" : "active:scale-95 group-active:scale-95"
            } ${showHoldHint ? "animate-hold-nudge" : ""} ${
              isResetFlashing ? "animate-reset-complete-flash" : ""
            }`}
          >
            {/* Rising liquid fill during 3s hold */}
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 bg-zinc-950/20 dark:bg-white/25 pointer-events-none"
              style={{
                height: `${(isMobileHolding ? holdProgress : 0) * 100}%`,
              }}
            />

            {/* Progress border sweep during 3s hold */}
            {isMobileHolding && (
              <svg
                aria-hidden="true"
                viewBox="0 0 100 80"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <rect
                  x="1.5"
                  y="1.5"
                  width="97"
                  height="77"
                  rx="15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  pathLength={100}
                  strokeDasharray={100}
                  strokeDashoffset={100 - holdProgress * 100}
                  className="text-zinc-950 dark:text-white"
                />
              </svg>
            )}

            <RotateCcw
              className={`relative z-10 w-6 h-6 mb-1 ${
                isMobileHolding ? "" : "transition-transform duration-300"
              }`}
              style={
                isMobileHolding
                  ? { transform: `rotate(${-holdProgress * 360}deg)` }
                  : undefined
              }
            />
            <span className="relative z-10 text-xs font-bold tracking-wide">
              {isMobileHolding
                ? "Holding…"
                : isResetFlashing
                  ? "Reset!"
                  : showHoldHint
                    ? "Hold 3s"
                    : "Reset"}
            </span>
          </button>
        </div>
      </div>

      {/* Desktop Quick Interactive Actions */}
      <div className="hidden sm:flex items-center justify-center gap-4 w-full mt-6">
        <div className="relative group haptic-btn-group">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDecrement();
            }}
            id="desktop-decrement-btn"
            className="flex items-center gap-2 px-5 py-2.5 rounded-2xl liquid-glass-btn text-xs font-bold cursor-pointer text-zinc-900 dark:text-zinc-100"
          >
            <Minus className="w-4 h-4" />
            <span>Decrease</span>
          </button>
          <IosHapticOverlay
            onActivate={() => handleDecrement()}
            className="z-10 rounded-2xl"
          />
        </div>

        <div className="relative group haptic-btn-group">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleIncrement();
            }}
            id="desktop-increment-btn"
            className="flex items-center gap-2 px-6 py-2.5 rounded-2xl liquid-glass-btn bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 font-bold text-xs cursor-pointer shadow-md hover:scale-105 group-hover:scale-105"
          >
            <Plus className="w-4 h-4" />
            <span>Increase</span>
          </button>
          <IosHapticOverlay
            onActivate={() => handleIncrement()}
            className="z-10 rounded-2xl"
          />
        </div>
      </div>

      {/* Desktop Keyboard Shortcuts Guide with Active Key States */}
      <div className="hidden md:flex items-center justify-center gap-6 mt-8 p-3 px-6 rounded-2xl liquid-glass-surface">
        <div className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 tracking-wider uppercase">
          Shortcuts
        </div>

        {/* Spacebar */}
        <div className="flex items-center gap-2">
          <kbd
            className={`px-2.5 py-1 text-[11px] font-mono rounded-lg transition-all duration-150 border font-semibold ${
              activeKey === "Space"
                ? "bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white shadow-md scale-95"
                : "bg-white dark:bg-white/10 text-zinc-900 dark:text-zinc-100 border-zinc-300 dark:border-white/15 shadow-xs"
            }`}
          >
            Space
          </kbd>
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            +Count
          </span>
        </div>

        {/* Arrow Up */}
        <div className="flex items-center gap-2">
          <kbd
            className={`px-2 py-1 text-[11px] font-mono rounded-lg transition-all duration-150 border font-semibold ${
              activeKey === "ArrowUp"
                ? "bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white shadow-md scale-95"
                : "bg-white dark:bg-white/10 text-zinc-900 dark:text-zinc-100 border-zinc-300 dark:border-white/15 shadow-xs"
            }`}
          >
            ▲ Up
          </kbd>
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            +Count
          </span>
        </div>

        {/* Arrow Down */}
        <div className="flex items-center gap-2">
          <kbd
            className={`px-2 py-1 text-[11px] font-mono rounded-lg transition-all duration-150 border font-semibold ${
              activeKey === "ArrowDown"
                ? "bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white shadow-md scale-95"
                : "bg-white dark:bg-white/10 text-zinc-900 dark:text-zinc-100 border-zinc-300 dark:border-white/15 shadow-xs"
            }`}
          >
            ▼ Down
          </kbd>
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            -Count
          </span>
        </div>
      </div>
    </div>
  );
}
