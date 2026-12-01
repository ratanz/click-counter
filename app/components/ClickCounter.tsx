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
import { playClickSound } from "./sound";
import { triggerHaptic } from "./haptics";
import { IosHapticOverlay } from "./IosHapticOverlay";

interface Ripple {
  id: number;
  x: number;
  y: number;
}

export function ClickCounter() {
  const [count, setCount] = useState<number>(0);
  const [isSoundOn, setIsSoundOn] = useState<boolean>(true);
  const [isPopAnimating, setIsPopAnimating] = useState<boolean>(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const heroCardRef = useRef<HTMLDivElement>(null);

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
    setTimeout(() => setIsPopAnimating(false), 200);
  }, []);

  // Spawn visual liquid ripple
  const addRipple = useCallback((clientX?: number, clientY?: number) => {
    if (!heroCardRef.current) return;
    const rect = heroCardRef.current.getBoundingClientRect();
    const x = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const y = clientY !== undefined ? clientY - rect.top : rect.height / 2;

    const id = Date.now() + Math.random();
    setRipples((prev) => [...prev.slice(-6), { id, x, y }]);
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 700);
  }, []);

  // Increment logic
  const handleIncrement = useCallback(
    (clientX?: number, clientY?: number) => {
      setCount((prev) => {
        const next = prev + 1;
        triggerMilestone(next);
        return next;
      });
      triggerPop();
      addRipple(clientX, clientY);

      const isMilestone = count > 0 && (count + 1) % 100 === 0;

      if (isSoundOn) {
        if (isMilestone) {
          playClickSound("milestone");
        } else {
          playClickSound("increase");
        }
      }

      // Haptic feedback enabled by default for mobile
      if (isMilestone) {
        triggerHaptic("milestone");
      } else {
        triggerHaptic("increase");
      }
    },
    [triggerPop, addRipple, isSoundOn, count, triggerMilestone]
  );

  // Decrement logic
  const handleDecrement = useCallback(() => {
    setCount((prev) => {
      const next = Math.max(0, prev - 1);
      return next;
    });
    triggerPop();

    if (isSoundOn) {
      playClickSound("decrease");
    }

    // Haptic feedback enabled by default for mobile
    triggerHaptic("decrease");
  }, [triggerPop, isSoundOn]);

  // Reset logic
  const handleReset = useCallback(() => {
    setCount(0);
    triggerPop();

    if (isSoundOn) {
      playClickSound("reset");
    }

    // Distinct double haptic pulse on reset
    triggerHaptic("reset");
  }, [triggerPop, isSoundOn]);

  // Desktop keyboard event listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is focusing an input or editable element
      const target = e.target as HTMLElement;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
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
      } else if (e.key === "r" || e.key === "R") {
        setActiveKey("KeyR");
        handleReset();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (
        e.code === "Space" ||
        e.key === " " ||
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "r" ||
        e.key === "R"
      ) {
        setActiveKey(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [handleIncrement, handleDecrement, handleReset]);

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-xl mx-auto px-4 sm:px-6">
      {/* Top Floating Action Controls: Sound & Reset */}
      <div className="flex items-center justify-end w-full mb-4 sm:mb-6 px-2 gap-2">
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

        <div className="relative group haptic-btn-group">
          <button
            onClick={handleReset}
            id="reset-counter-btn"
            aria-label="Reset counter"
            title="Reset counter (R)"
            className="p-2.5 rounded-2xl liquid-glass-btn cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-zinc-900 dark:text-zinc-100 group-hover:-rotate-90 transition-transform duration-300" />
          </button>
          <IosHapticOverlay
            onActivate={(e) => {
              e.stopPropagation();
              handleReset();
            }}
            className="z-10 rounded-2xl"
          />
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
        className="relative w-full aspect-[4/3] sm:aspect-[16/11] max-h-[380px] rounded-3xl sm:rounded-[36px] liquid-glass-hero flex flex-col items-center justify-center p-6 sm:p-10 cursor-pointer select-none touch-manipulation overflow-hidden group focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 dark:focus-visible:ring-zinc-600"
      >
        <IosHapticOverlay
          onActivate={(e) => handleIncrement(e.clientX, e.clientY)}
          className="z-20 rounded-3xl sm:rounded-[36px]"
        />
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
            Times Clicked
          </span>
        </div>

        {/* Large Highlighted Counter Display */}
        <div className="relative flex items-center justify-center z-10 my-1 sm:my-2">
          <span
            id="click-count-display"
            className={`text-7xl sm:text-8xl md:text-9xl font-extrabold tracking-tight tabular-nums transition-transform duration-100 text-zinc-950 dark:text-white drop-shadow-sm ${
              isPopAnimating ? "animate-number-pop" : ""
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

        <div className="relative group haptic-btn-group">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleReset();
            }}
            id="mobile-reset-btn"
            aria-label="Reset counter"
            className="w-full flex flex-col items-center justify-center py-4 rounded-2xl liquid-glass-btn active:scale-95 group-active:scale-95 transition-all text-zinc-900 dark:text-zinc-100"
          >
            <RotateCcw className="w-6 h-6 mb-1" />
            <span className="text-xs font-bold tracking-wide">Reset</span>
          </button>
          <IosHapticOverlay
            onActivate={() => handleReset()}
            className="z-10 rounded-2xl"
          />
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
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">+Count</span>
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
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">+Count</span>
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
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">-Count</span>
        </div>
      </div>
    </div>
  );
}
