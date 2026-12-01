"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  type DayKey,
  cutoffFor,
  dateShort,
  dayKeyOf,
  describeCutoff,
  formatCountdown,
  isOrderable,
  relativeDayName,
  upcomingDeliveryDays,
  weekdayShort,
} from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { LOW_STOCK, type Meal, fromPrice, hasPriceRange, portionsLeft } from "@/lib/menu";
import { useNow, useStore } from "@/lib/store";
import { Icon } from "./Icon";
import { MealImage } from "./MealImage";

/* ───────── Day strip ───────── */

export function DayStrip({ selected, hrefFor }: { selected: DayKey; hrefFor: (day: DayKey) => string }) {
  const now = useNow();
  const days = upcomingDeliveryDays(now);
  const today = dayKeyOf(now);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[aria-current='date']")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [selected]);

  return (
    <div ref={ref} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1" role="tablist" aria-label="Delivery day">
      {days.map((d) => {
        const active = d === selected;
        const open = isOrderable(d, now);
        return (
          <Link
            key={d}
            href={hrefFor(d)}
            scroll={false}
            role="tab"
            aria-selected={active}
            aria-current={active ? "date" : undefined}
            className={cx(
              "relative flex min-w-[58px] shrink-0 flex-col items-center rounded-xl border px-2.5 py-2 text-center transition-colors",
              active
                ? "border-pepper bg-pepper text-white"
                : "border-line bg-surface text-ink hover:border-palm",
            )}
          >
            <span className="text-[13px] font-bold leading-4">{d === today ? "Today" : weekdayShort(d)}</span>
            <span className={cx("mt-0.5 text-[11px] leading-4", active ? "text-white/80" : "text-muted")}>{dateShort(d)}</span>
            {!open && (
              <span className={cx("mt-1 text-[9px] font-semibold uppercase tracking-wide", active ? "text-white/80" : "text-muted")}>
                Closed
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/* ───────── Cutoff banner ───────── */

const possessiveDay = (rel: string) => (rel === "Today" || rel === "Tomorrow" ? `${rel.toLowerCase()}'s` : `${rel}'s`);

export function CutoffBanner({ day }: { day: DayKey }) {
  const now = useNow();
  const left = cutoffFor(day) - now;
  const open = left > 0;
  const urgent = open && left < 3 * 3600_000;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-night px-4 py-3 text-white">
      <Icon name="clock" size={22} className="shrink-0 text-palm" />
      <div className="min-w-0 flex-1 leading-tight">
        {open ? (
          <>
            <p className="text-[14px] font-bold">Order by {describeCutoff(day, now)}</p>
            <p className="text-[12px] text-white/70">
              for {possessiveDay(relativeDayName(day, now))} delivery
            </p>
          </>
        ) : (
          <>
            <p className="text-[14px] font-bold">Ordering closed for {relativeDayName(day, now)}</p>
            <p className="text-[12px] text-white/70">The kitchen is preparing these meals. Pick another day.</p>
          </>
        )}
      </div>
      {open && (
        <span
          className={cx(
            "shrink-0 rounded-lg px-2.5 py-1.5 text-[12px] font-bold",
            urgent ? "bg-pepper text-white" : "bg-palm text-night",
          )}
        >
          {formatCountdown(left)}
        </span>
      )}
    </div>
  );
}

/* ───────── Stock badge ───────── */

export function StockBadge({ left, className }: { left: number; className?: string }) {
  if (left === 0) return <span className={cx("chip bg-ink/80 text-white", className)}>Sold out</span>;
  if (left <= LOW_STOCK) return <span className={cx("chip bg-pepper text-white", className)}>Only {left} left</span>;
  return <span className={cx("chip bg-leaf-soft text-leaf", className)}>{left} left</span>;
}

/* ───────── Meal card (horizontal: fits more meals per screen) ───────── */

export function MealCard({ meal, day, priority }: { meal: Meal; day: DayKey; priority?: boolean }) {
  const now = useNow();
  const { cart, hydrated } = useStore();
  const left = portionsLeft(day, meal.id);
  const open = isOrderable(day, now);
  const soldOut = left === 0;
  const inCart = hydrated ? cart.filter((i) => i.mealId === meal.id && i.day === day).reduce((s, i) => s + i.qty, 0) : 0;
  const href = `/meal/${meal.id}?day=${day}`;
  const disabled = !open || soldOut;

  return (
    <article className={cx("card flex gap-3 p-2.5", disabled && "opacity-75")}>
      <Link href={href} className="relative shrink-0" tabIndex={-1} aria-hidden>
        <MealImage meal={meal} className={cx("size-[92px] rounded-[10px] md:size-[104px]", soldOut && "grayscale")} priority={priority} />
        {inCart > 0 && (
          <span className="absolute left-1.5 top-1.5 chip bg-leaf text-white">
            <Icon name="check" size={11} className="mr-0.5" strokeWidth={3} />
            {inCart}
          </span>
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-bold leading-5 md:text-[16px]">
            <Link href={href} className="hover:text-pepper">
              {meal.name}
            </Link>
          </h3>
          {open && <StockBadge left={left} className="mt-0.5 shrink-0" />}
        </div>
        <p className="mt-0.5 line-clamp-2 text-[13px] leading-[18px] text-muted">{meal.short}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
          <p className="text-[15px] font-bold leading-none">
            {hasPriceRange(meal) && <span className="text-[11px] font-medium text-muted">from </span>}
            {naira(fromPrice(meal))}
          </p>
          {disabled ? (
            <span className="text-[12px] font-semibold text-muted">{soldOut ? "Sold out" : "Closed"}</span>
          ) : (
            <Link
              href={href}
              className="btn min-h-9 rounded-lg bg-pepper px-3.5 text-[13px] text-white hover:bg-pepper-dark"
              aria-label={`Add ${meal.name}`}
            >
              <Icon name="plus" size={16} strokeWidth={2.5} />
              Add
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

/* ───────── Quantity stepper ───────── */

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  size = "md",
  label = "Quantity",
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "md";
  label?: string;
}) {
  const btn = size === "sm" ? "size-9" : "size-11";
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-surface" role="group" aria-label={label}>
      <button
        type="button"
        className={cx(btn, "grid place-items-center rounded-l-xl text-ink hover:bg-cream disabled:opacity-40")}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label={value === 1 && min === 0 ? "Remove" : "Decrease"}
      >
        <Icon name={value === 1 && min === 0 ? "trash" : "minus"} size={size === "sm" ? 16 : 18} />
      </button>
      <span className={cx("min-w-8 text-center font-bold tabular-nums", size === "sm" ? "text-[14px]" : "text-[16px]")} aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={cx(btn, "grid place-items-center rounded-r-xl text-ink hover:bg-cream disabled:opacity-40")}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="Increase"
      >
        <Icon name="plus" size={size === "sm" ? 16 : 18} />
      </button>
    </div>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <h2 className="text-section font-bold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}
