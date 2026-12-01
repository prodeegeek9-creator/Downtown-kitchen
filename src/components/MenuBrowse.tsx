"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { type DayKey, dateShort, isOrderable, relativeDayName, upcomingDeliveryDays, weekdayShort } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { type Meal, type MealCategory, fromPrice, hasPriceRange, getMeals, groupByCategory, portionsLeft, scheduledIds } from "@/lib/menu";
import { useNow } from "@/lib/store";
import { Icon } from "./Icon";
import { MealImage } from "./MealImage";
import { MealCard } from "./MenuParts";

/* ───────── Featured carousel ───────── */

/** Featured meals (combos etc.), each linked to the next day it can still be ordered. */
export function FeaturedCarousel() {
  const now = useNow();
  const days = upcomingDeliveryDays(now).filter((d) => isOrderable(d, now));
  const items = getMeals()
    .filter((m) => m.featured)
    .map((meal) => ({ meal, day: days.find((d) => scheduledIds(d).includes(meal.id) && portionsLeft(d, meal.id) > 0) }))
    .filter((x): x is { meal: Meal; day: DayKey } => !!x.day)
    .sort((a, b) => a.day.localeCompare(b.day));

  if (items.length === 0) return null;

  return (
    <section aria-labelledby="featured-title" className="space-y-3">
      <h2 id="featured-title" className="flex items-center gap-2 text-section font-bold tracking-tight">
        Featured
        <span className="grid size-6 place-items-center rounded-full bg-palm text-night">
          <Icon name="flame" size={14} strokeWidth={2.5} />
        </span>
      </h2>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1">
        {items.map(({ meal, day }, i) => {
          const rel = relativeDayName(day, now);
          return (
            <Link
              key={meal.id}
              href={`/meal/${meal.id}?day=${day}`}
              className="group w-[82%] max-w-[340px] shrink-0 snap-start sm:w-[300px]"
            >
              <div className="relative">
                <MealImage
                  meal={meal}
                  className="aspect-[16/10] w-full rounded-card"
                  sizes="(min-width: 640px) 300px, 82vw"
                  priority={i < 2}
                />
                <span className="absolute left-2.5 top-2.5 chip bg-night/85 px-2.5 py-1 text-[11px] text-white backdrop-blur">
                  {meal.category === "combo" ? "Combo" : "Featured"}
                </span>
              </div>
              <div className="mt-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-[16px] font-bold group-hover:text-pepper">{meal.name}</h3>
                  <p className="truncate text-[13px] text-muted">{meal.short}</p>
                </div>
              </div>
              <p className="mt-1 flex items-center gap-2 text-[13px]">
                <span className="font-bold">
                  {hasPriceRange(meal) && <span className="font-medium text-muted">from </span>}
                  {naira(fromPrice(meal))}
                </span>
                <span className="h-3 w-px bg-line" aria-hidden />
                <span className="font-semibold text-leaf">
                  {rel === "Today" || rel === "Tomorrow" ? rel : `${weekdayShort(day)} ${dateShort(day)}`}
                </span>
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/* ───────── Category tabs + meal list ───────── */

type Tab = "all" | MealCategory;

/**
 * Sticky, horizontally scrolling category tabs over a day's meals.
 * "All" shows every category as its own section; a tab shows just that category.
 */
export function CategoryMenu({ meals, day }: { meals: Meal[]; day: DayKey }) {
  const [tab, setTab] = useState<Tab>("all");
  const groups = groupByCategory(meals);
  const id = useId();

  // A category can disappear when the day changes; fall back to All.
  useEffect(() => {
    if (tab !== "all" && !groups.some((g) => g.id === tab)) setTab("all");
  }, [tab, groups]);

  if (meals.length === 0) {
    return <p className="card p-6 text-center text-[14px] text-muted">Nothing on the menu for this day yet.</p>;
  }

  const tabs: { id: Tab; label: string }[] = [{ id: "all", label: "All" }, ...groups.map((g) => ({ id: g.id as Tab, label: g.label }))];
  const shown = tab === "all" ? groups : groups.filter((g) => g.id === tab);

  return (
    <div>
      <div className="sticky top-14 z-20 -mx-4 border-b border-line bg-surface/95 px-4 backdrop-blur md:top-16">
        <div role="tablist" aria-label="Menu categories" className="no-scrollbar flex gap-6 overflow-x-auto">
          {tabs.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`${id}-panel`}
                onClick={() => setTab(t.id)}
                className={cx(
                  "relative shrink-0 whitespace-nowrap py-3 text-[15px] transition-colors",
                  active ? "font-bold text-ink" : "font-medium text-muted hover:text-ink",
                )}
              >
                {t.label}
                <span
                  aria-hidden
                  className={cx(
                    "absolute inset-x-0 -bottom-px h-[3px] rounded-full transition-colors",
                    active ? "bg-pepper" : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div id={`${id}-panel`} role="tabpanel" className="space-y-6 pt-4">
        {shown.map((g) => (
          <section key={g.id} aria-label={g.label}>
            {tab === "all" && (
              <h3 className="mb-2.5 text-[16px] font-bold">
                {g.label} <span className="text-[13px] font-medium text-muted">{g.meals.length}</span>
              </h3>
            )}
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {g.meals.map((m, i) => (
                <MealCard key={m.id} meal={m} day={day} priority={i < 2 && g === shown[0]} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
