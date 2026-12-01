"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-4 text-center">
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-wide text-pepper">Something went wrong</p>
        <h1 className="mt-1 text-page font-extrabold">We couldn&apos;t load this page</h1>
        <p className="mt-2 text-[14px] text-muted">Check your connection and try again. Your cart is safe.</p>
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" onClick={reset} className="btn-primary">
            Try again
          </button>
          <Link href="/" className="btn-secondary">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
