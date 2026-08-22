"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-black text-white">
        <div className="flex flex-col items-center gap-4">
          <h2 className="text-xl font-bold">Something went wrong!</h2>
          <button
            onClick={() => reset()}
            className="px-4 py-2 bg-white text-black rounded-lg cursor-pointer"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
