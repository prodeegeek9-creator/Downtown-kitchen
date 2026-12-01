"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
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
  const { authReady, user, profile, hydrated, isStaff, signOut } = useStore();

  return (
    <div className="min-h-screen bg-cream lg:pl-60 print:bg-white print:pl-0">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-night text-white lg:flex print:hidden">
        <Link href="/admin" className="block px-5 py-5" aria-label="Admin dashboard">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-on-dark.webp" alt="Downtown Cafeteria" width={455} height={132} className="h-11 w-auto" />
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
          {profile && (
            <div className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-white/80">{profile.fullName || "Staff"}</span>
                <span className="block text-[11px] uppercase tracking-wide text-white/40">{profile.role}</span>
              </span>
              <button type="button" onClick={() => signOut()} className="rounded-lg px-2 py-1 text-white/60 hover:bg-white/5 hover:text-white">
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="sticky top-0 z-30 bg-night text-white lg:hidden print:hidden">
        <div className="flex h-14 items-center gap-2.5 px-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-on-dark.webp" alt="Downtown Cafeteria" width={455} height={132} className="h-8 w-auto" />
          <span className="text-[13px] font-semibold text-white/60">Admin</span>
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

      <main className="mx-auto max-w-7xl px-4 py-5 md:px-6 lg:px-8 lg:py-7 print:max-w-none print:p-0">
        {!authReady || (user && !hydrated) ? (
          <div className="h-96 animate-pulse rounded-card bg-cream-deep" />
        ) : !user ? (
          <AccessCard title="Staff sign-in" body="Sign in with the email or WhatsApp number on your staff account.">
            <Link href={`/login?next=${encodeURIComponent(path)}`} className="btn-primary mt-5 w-full">
              Sign in
            </Link>
          </AccessCard>
        ) : !isStaff ? (
          <AccessCard
            title="No staff access"
            body={`${user.email || (profile?.phone ? `+${profile.phone.replace(/^\+/, "")}` : "This account")} isn't a staff account. Ask the owner to give you access, then reload this page.`}
          >
            <button type="button" onClick={() => signOut()} className="btn-secondary mt-5 w-full">
              Sign out
            </button>
          </AccessCard>
        ) : (
          <RunnerProvider>{children}</RunnerProvider>
        )}
      </main>
    </div>
  );
}

/* ───────── Action runner + toast (errors from the server are always shown) ───────── */

type Toast = { id: number; text: string; tone: "ok" | "error" };
const RunnerContext = createContext<(fn: () => Promise<unknown>, ok?: string) => Promise<boolean>>(async () => false);

/** Run an admin action; shows the success message or the server's error. Returns true on success. */
export const useRun = () => useContext(RunnerContext);

function RunnerProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const push = useCallback((text: string, tone: Toast["tone"]) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3000);
  }, []);
  const run = useCallback(
    async (fn: () => Promise<unknown>, ok?: string) => {
      try {
        await fn();
        if (ok) push(ok, "ok");
        return true;
      } catch (e) {
        push(e instanceof Error ? e.message : "Something went wrong.", "error");
        return false;
      }
    },
    [push],
  );
  return (
    <RunnerContext.Provider value={run}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 lg:left-64 print:hidden" aria-live="polite">
        {toasts.map((t) => (
          <p
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={cx(
              "pointer-events-auto max-w-md rounded-xl px-4 py-2.5 text-[13px] font-semibold shadow-lg",
              t.tone === "error" ? "bg-pepper text-white" : "bg-night text-white",
            )}
          >
            {t.text}
          </p>
        ))}
      </div>
    </RunnerContext.Provider>
  );
}

function AccessCard({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="card mx-auto mt-10 max-w-md p-8 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-pepper-soft text-pepper">
        <Icon name="user" size={26} />
      </span>
      <h1 className="mt-4 text-section font-bold">{title}</h1>
      <p className="mt-1 text-[14px] text-muted">{body}</p>
      {children}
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

export function StageChip({
  status,
  className,
}: {
  status: Pick<DeliveryStatus, "stage" | "delayed"> & Partial<Pick<DeliveryStatus, "awaitingPayment" | "expired">>;
  className?: string;
}) {
  if (status.expired) return <span className={cx("chip bg-ink/10 text-muted", className)}>Expired (unpaid)</span>;
  if (status.stage === -1) return <span className={cx("chip bg-ink/10 text-muted", className)}>Cancelled</span>;
  if (status.awaitingPayment) return <span className={cx("chip bg-palm-soft text-pepper-dark", className)}>Awaiting payment</span>;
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
