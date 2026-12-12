import { ClickCounter } from "./components/ClickCounter";
import { ThemeToggle } from "./components/ThemeToggle";
import { MousePointerClick } from "lucide-react";

export default function Home() {
  return (
    <div className="relative min-h-screen flex flex-col justify-between items-center px-4 py-6 sm:py-8 sm:px-8 overflow-hidden select-none">
      {/* Dynamic Ambient Liquid Glass Background Blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        {/* Blob 1 */}
        <div
          className="absolute -top-32 -left-32 w-96 h-96 sm:w-[540px] sm:h-[540px] rounded-full blur-[90px] sm:blur-[120px] animate-blob-1"
          style={{ background: "var(--blob-1)" }}
        />
        {/* Blob 2 */}
        <div
          className="absolute top-1/2 -right-32 w-80 h-80 sm:w-[500px] sm:h-[500px] rounded-full blur-[90px] sm:blur-[130px] animate-blob-2"
          style={{ background: "var(--blob-2)" }}
        />
        {/* Blob 3 */}
        <div
          className="absolute -bottom-32 left-1/3 w-96 h-96 sm:w-[600px] sm:h-[600px] rounded-full blur-[100px] sm:blur-[140px] animate-blob-3"
          style={{ background: "var(--blob-3)" }}
        />
      </div>

      {/* Header Bar */}
      <header className="w-full max-w-4xl flex items-center justify-between z-20">
        {/* App Logo & Branding */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl liquid-glass-surface flex items-center justify-center shadow-sm">
            <MousePointerClick className="w-5 h-5 text-zinc-950 dark:text-zinc-100" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-100">
              Click Counter
            </h1>
          </div>
        </div>

        {/* Right Navigation & Dark/Light Switch */}
        <div className="flex items-center gap-3">
          <ThemeToggle />
        </div>
      </header>

      {/* Main Counter Centered Arena */}
      <main className="w-full flex-1 flex flex-col items-center justify-center my-6 sm:my-8 z-10">
        <ClickCounter />
      </main>

      {/* Minimal Monochrome Footer */}
      <footer className="w-full max-w-4xl flex items-center justify-center text-xs py-2 z-20">
        <div className="text-[11px] text-center text-zinc-500 dark:text-zinc-400 font-mono font-medium">
          Space / ▲ to add • ▼ to subtract • Hold R (3s) to reset
        </div>
      </footer>
    </div>
  );
}
