"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { type DayKey, addDays, dateShort, dayKeyOf, isDeliveryDay, weekdayLong } from "@/lib/dates";
import { cx } from "@/lib/format";
import { useNow, useStore } from "@/lib/store";
import { STAGES, type DeliveryStatus } from "@/lib/tracking";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "Dashboard", icon: "home" },
  { href: "/admin/orders", label: "Orders", icon: "receipt" },
  { href: "/admin/kitchen", label: "Kitchen", icon: "flame" },
  { href: "/admin/menu", label: "Menu", icon: "calendar" },
];

const isActive = (href: string, path: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));

export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { resetDemo } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="min-h-screen bg-cream lg:pl-60 print:bg-white print:pl-0">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-night text-white lg:flex print:hidden">
        <Link href="/admin" className="flex items-center gap-2.5 px-5 py-5">
          <span className="grid size-9 place-items-center rounded-xl bg-pepper">
            <Icon name="pot" size={20} />
          </span>
          <span className="leading-none">
            <span className="block text-[15px] font-extrabold">Downtown</span>
            <span className="block text-[15px] font-extrabold text-palm">Kitchen</span>
          </span>
        </Link>
        <p className="px-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-white/40">Operations</p>
        <nav className="flex-1 space-y-0.5 px-3" aria-label="Admin">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(n.href, path) ? "page" : undefined}
              className={cx(
                "flex h-11 items-center gap-3 rounded-xl px-3 text-[14px] font-semibold",
                isActive(n.href, path) ? "bg-pepper text-white" : "text-white/70 hover:bg-white/5 hover:text-white",
              )}
            >
              <Icon name={n.icon} size={18} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3 text-[13px]">
          <Link href="/" className="flex h-10 items-center gap-3 rounded-xl px-3 text-white/70 hover:bg-white/5 hover:text-white">
            <Icon name="bag" size={16} /> View customer site
          </Link>
          {confirmReset ? (
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-white/80">Regenerate demo orders and clear menu changes?</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="h-9 flex-1 rounded-lg bg-pepper font-semibold"
                  onClick={() => {
                    resetDemo();
                    setConfirmReset(false);
                  }}
                >
                  Reset
                </button>
                <button type="button" className="h-9 flex-1 rounded-lg bg-white/10 font-semibold" onClick={() => setConfirmReset(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-white/50 hover:bg-white/5 hover:text-white"
            >
              <Icon name="repeat" size={16} /> Reset demo data
            </button>
          )}
        </div>
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="sticky top-0 z-30 bg-night text-white lg:hidden print:hidden">
        <div className="flex h-14 items-center gap-2.5 px-4">
          <span className="grid size-8 place-items-center rounded-lg bg-pepper">
            <Icon name="pot" size={18} />
          </span>
          <span className="text-[15px] font-extrabold">Kitchen admin</span>
          <Link href="/" className="ml-auto text-[13px] font-semibold text-white/70">
            Customer site
          </Link>
        </div>
        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-2" aria-label="Admin">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(n.href, path) ? "page" : undefined}
              className={cx(
                "flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold",
                isActive(n.href, path) ? "bg-pepper" : "text-white/70",
              )}
            >
              <Icon name={n.icon} size={16} />
              {n.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 md:px-6 lg:px-8 lg:py-7 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}

/* ───────── Shared admin pieces ───────── */

/** Today if it's a delivery day, else the next delivery day. */
export function defaultAdminDay(now: number): DayKey {
  let d = dayKeyOf(now);
  for (let i = 0; i < 7 && !isDeliveryDay(d); i++) d = addDays(d, 1);
  return d;
}

export function stepDeliveryDay(day: DayKey, dir: 1 | -1): DayKey {
  let d = addDays(day, dir);
  for (let i = 0; i < 7 && !isDeliveryDay(d); i++) d = addDays(d, dir);
  return d;
}

export function useAdminDay(requested?: string): DayKey {
  const now = useNow();
  return requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : defaultAdminDay(now);
}

export function DayPicker({ day, basePath, query }: { day: DayKey; basePath: string; query?: string }) {
  const now = useNow();
  const router = useRouter();
  const today = dayKeyOf(now);
  const go = (d: DayKey) => router.push(`${basePath}?day=${d}${query ? `&${query}` : ""}`, { scroll: false });
  const label = day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : day === addDays(today, -1) ? "Yesterday" : weekdayLong(day);
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-surface print:hidden">
      <button type="button" className="grid size-10 place-items-center rounded-l-xl hover:bg-cream" onClick={() => go(stepDeliveryDay(day, -1))} aria-label="Previous delivery day">
        <Icon name="chevronLeft" size={18} />
      </button>
      <label className="relative flex min-w-[148px] cursor-pointer items-center justify-center gap-1.5 px-2 text-[14px] font-bold">
        <Icon name="calendar" size={16} className="text-pepper" />
        {label}
        <span className="font-medium text-muted">{dateShort(day)}</span>
        <input
          type="date"
          value={day}
          onChange={(e) => e.target.value && go(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Choose date"
        />
      </label>
      <button type="button" className="grid size-10 place-items-center rounded-r-xl hover:bg-cream" onClick={() => go(stepDeliveryDay(day, 1))} aria-label="Next delivery day">
        <Icon name="chevronRight" size={18} />
      </button>
    </div>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-page font-extrabold tracking-tight">{title}</h1>
        {sub && <p className="mt-0.5 text-[14px] text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

const STAGE_STYLE = [
  "bg-cream-deep text-ink-soft", // placed
  "bg-pepper-soft text-pepper", // locked in
  "bg-palm-soft text-pepper-dark", // preparing
  "bg-[#E5EEFB] text-[#1F4E8C]", // out for delivery
  "bg-leaf-soft text-leaf", // delivered
];

export function StageChip({ status, className }: { status: Pick<DeliveryStatus, "stage" | "delayed">; className?: string }) {
  if (status.stage === -1) return <span className={cx("chip bg-ink/10 text-muted", className)}>Cancelled</span>;
  if (status.delayed)
    return (
      <span className={cx("chip bg-pepper text-white", className)}>
        <Icon name="clock" size={11} className="mr-1" strokeWidth={2.5} />
        Delayed
      </span>
    );
  return <span className={cx("chip", STAGE_STYLE[status.stage], className)}>{STAGES[status.stage]}</span>;
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("card", className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-[15px] font-bold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
