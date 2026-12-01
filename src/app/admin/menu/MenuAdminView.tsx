"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader, Panel, useRun } from "@/components/admin/AdminShell";
import { Icon } from "@/components/Icon";
import { MealImage } from "@/components/MealImage";
import { BUSINESS } from "@/lib/config";
import { type DayKey, addDays, cutoffFor, dateShort, dayKeyOf, isOrderable, timeOfDay, weekdayOf, weekdayShort } from "@/lib/dates";
import { cx } from "@/lib/format";
import { getMeals, portionsLeft, portionsSold, rotationIds, scheduledIds } from "@/lib/menu";
import { useNow, useStore } from "@/lib/store";

function weekDays(now: number, offset: number): DayKey[] {
  const today = dayKeyOf(now);
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7) + offset * 7);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) =>
    (BUSINESS.deliveryWeekdays as readonly number[]).includes(weekdayOf(d)),
  );
}

// The loaded catalog covers ±3 weeks around today.
const MIN_WEEK = -2;
const MAX_WEEK = 2;

export function MenuAdminView({ weekOffset: requested }: { weekOffset: number }) {
  const now = useNow();
  const { catalog, setMealOnDay, setStock } = useStore();
  const run = useRun();
  const weekOffset = Math.min(MAX_WEEK, Math.max(MIN_WEEK, requested));

  const days = weekDays(now, weekOffset);
  const meals = getMeals();
  const edits = catalog.menuDays;
  const label = weekOffset === 0 ? "This week" : weekOffset === 1 ? "Next week" : weekOffset === -1 ? "Last week" : `Week of ${dateShort(days[0])}`;

  return (
    <>
      <PageHeader title="Menu" sub="Plan what's cooking each day and how many portions you can sell.">
        <div className="inline-flex items-center rounded-xl border border-line bg-surface">
          <Link
            href={`/admin/menu?week=${weekOffset - 1}`}
            scroll={false}
            aria-disabled={weekOffset <= MIN_WEEK}
            className={cx("grid size-10 place-items-center rounded-l-xl hover:bg-cream", weekOffset <= MIN_WEEK && "pointer-events-none opacity-30")}
            aria-label="Previous week"
          >
            <Icon name="chevronLeft" size={18} />
          </Link>
          <span className="min-w-[150px] px-2 text-center text-[14px] font-bold">
            {label} <span className="font-medium text-muted">{dateShort(days[0])}–{dateShort(days[days.length - 1]).split(" ")[1]}</span>
          </span>
          <Link
            href={`/admin/menu?week=${weekOffset + 1}`}
            scroll={false}
            aria-disabled={weekOffset >= MAX_WEEK}
            className={cx("grid size-10 place-items-center rounded-r-xl hover:bg-cream", weekOffset >= MAX_WEEK && "pointer-events-none opacity-30")}
            aria-label="Next week"
          >
            <Icon name="chevronRight" size={18} />
          </Link>
        </div>
      </PageHeader>

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-separate border-spacing-0 text-[14px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-56 border-b border-line bg-surface px-4 py-3 text-left text-[12px] font-semibold text-muted">Meal</th>
                {days.map((d) => {
                  const open = isOrderable(d, now);
                  const custom = edits.some((r) => r.day === d);
                  return (
                    <th key={d} className="border-b border-l border-line px-3 py-2.5 text-left align-top">
                      <span className="block text-[14px] font-bold">
                        {weekdayShort(d)} <span className="font-medium text-muted">{dateShort(d)}</span>
                      </span>
                      <span className={cx("block text-[11px] font-semibold", open ? "text-leaf" : "text-muted")}>
                        {open ? `Open till ${weekdayShort(dayKeyOf(cutoffFor(d)))} ${timeOfDay(cutoffFor(d))}` : "Locked"}
                      </span>
                      <span className="block text-[11px] font-medium text-muted">
                        {scheduledIds(d).length} meals{custom ? " · edited" : ""}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {meals.map((m) => (
                <tr key={m.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 border-b border-line bg-surface px-4 py-2.5 text-left font-normal group-hover:bg-cream">
                    <span className="flex items-center gap-2.5">
                      <MealImage meal={m} className="size-9 shrink-0 rounded-lg" sizes="36px" />
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold">{m.name}</span>
                        <span className="block text-[12px] capitalize text-muted">{m.category}</span>
                      </span>
                    </span>
                  </th>
                  {days.map((d) => (
                    <Cell
                      key={d}
                      on={scheduledIds(d).includes(m.id)}
                      inRotation={rotationIds(d).includes(m.id)}
                      open={isOrderable(d, now)}
                      left={portionsLeft(d, m.id)}
                      overridden={edits.some((r) => r.day === d && r.mealId === m.id && r.portions !== null)}
                      ordered={portionsSold(d, m.id)}
                      onToggle={(on) => run(() => setMealOnDay(d, m.id, on), `${m.name} ${on ? "added to" : "removed from"} ${weekdayShort(d)}.`)}
                      onStock={(n) => run(() => setStock(d, m.id, n), n === 0 ? `${m.name} marked sold out for ${weekdayShort(d)}.` : undefined)}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-4 py-3 text-[12px] text-muted">
          <span>Tick a meal to put it on that day&apos;s menu. The number is portions still for sale.</span>
          <span>Changes show on the customer site straight away.</span>
          <span>Locked days can&apos;t be edited: orders are final.</span>
        </p>
      </Panel>

      <PriceEditor />
    </>
  );
}

function Cell({
  on,
  inRotation,
  open,
  left,
  overridden,
  ordered,
  onToggle,
  onStock,
}: {
  on: boolean;
  inRotation: boolean;
  open: boolean;
  left: number;
  overridden: boolean;
  ordered: number;
  onToggle: (on: boolean) => void;
  onStock: (n: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = parseInt(draft, 10);
    onStock(Number.isFinite(n) ? n : null);
    setDraft(null);
  };
  return (
    <td className={cx("group/cell border-b border-l border-line px-3 py-2 align-middle", on ? "bg-surface" : "bg-cream/40", !open && "opacity-70")}>
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={on}
          disabled={!open}
          onChange={(e) => onToggle(e.target.checked)}
          className="size-5 shrink-0 accent-[var(--color-pepper)]"
          aria-label={on ? "Remove from this day" : "Add to this day"}
          title={!inRotation && on ? "Added outside the usual rotation" : undefined}
        />
        {on ? (
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                disabled={!open}
                value={draft ?? String(left)}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className={cx(
                  "h-8 w-14 rounded-lg border px-1.5 text-right text-[14px] font-semibold tabular-nums outline-none focus:border-pepper",
                  left === 0 ? "border-pepper text-pepper" : "border-line",
                  overridden && "bg-palm-soft",
                )}
                aria-label="Portions left"
              />
              {open && left > 0 && (
                <button type="button" onClick={() => onStock(0)} className="rounded-md px-1 text-[11px] font-semibold text-muted opacity-0 hover:text-pepper focus:opacity-100 group-hover/cell:opacity-100" title="Mark sold out">
                  Sold out
                </button>
              )}
            </div>
            <span className="block text-[11px] text-muted">
              {ordered} ordered{!inRotation && " · extra"}
            </span>
          </div>
        ) : (
          <span className="text-[12px] text-muted">{inRotation ? "Removed" : "–"}</span>
        )}
      </div>
    </td>
  );
}

function PriceEditor() {
  const { setPrice, setFeatured } = useStore();
  const run = useRun();
  const meals = getMeals();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  return (
    <Panel title="Prices" className="mt-4" action={<span className="text-[12px] text-muted">Applies to new orders only</span>}>
      <ul className="divide-y divide-line">
        {meals.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="flex w-full items-center justify-between gap-2 sm:w-56">
              <span className="text-[14px] font-semibold">{m.name}</span>
              <button
                type="button"
                role="switch"
                aria-checked={m.featured}
                onClick={() => run(() => setFeatured(m.id, !m.featured), `${m.name} ${m.featured ? "removed from" : "added to"} Featured.`)}
                className={cx(
                  "chip shrink-0 gap-1 px-2.5 py-1 text-[12px]",
                  m.featured ? "bg-palm text-night" : "bg-cream-deep text-muted hover:text-ink",
                )}
                title="Show in the home page Featured row"
              >
                <Icon name="flame" size={12} strokeWidth={2.5} />
                {m.featured ? "Featured" : "Feature"}
              </button>
            </span>
            <div className="flex flex-wrap gap-2">
              {m.sizes.map((s) => {
                const key = `${m.id}:${s.id}`;
                const commit = () => {
                  const raw = drafts[key];
                  if (raw === undefined) return;
                  const n = parseInt(raw.replace(/\D/g, ""), 10);
                  setDrafts(({ [key]: _, ...rest }) => rest);
                  if (Number.isFinite(n) && n > 0 && n !== s.price)
                    run(() => setPrice(m.id, s.id, n), `${m.name} ${s.label} is now ₦${n.toLocaleString("en-NG")}.`);
                };
                return (
                  <label key={s.id} className="flex items-center gap-1.5 rounded-xl border border-line px-2 py-1 focus-within:border-pepper">
                    <span className="text-[12px] font-semibold text-muted">{s.label}</span>
                    <span className="text-[13px] text-muted">₦</span>
                    <input
                      inputMode="numeric"
                      value={drafts[key] ?? s.price.toLocaleString("en-NG")}
                      onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                      onBlur={commit}
                      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                      className="h-8 w-20 bg-transparent text-right text-[14px] font-semibold tabular-nums outline-none"
                      aria-label={`${m.name} ${s.label} price`}
                    />
                  </label>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-[12px] text-muted">Type a new price and press Enter. Orders already placed keep the price they were placed at.</p>
    </Panel>
  );
}
