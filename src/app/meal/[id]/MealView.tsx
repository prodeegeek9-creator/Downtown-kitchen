"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { MealImage } from "@/components/MealImage";
import { StockBadge, Stepper } from "@/components/MenuParts";
import { Header, Page } from "@/components/Shell";
import {
  type DayKey,
  dateShort,
  describeCutoff,
  isOrderable,
  relativeDayName,
  upcomingDeliveryDays,
  weekdayShort,
} from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { PROTEINS, SWALLOWS, fromPrice, hasPriceRange, isExtra, mealById, mealsForDay, portionsLeft, unitPrice } from "@/lib/menu";
import { useNow, useStore } from "@/lib/store";

function OptionGroup({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-2">{/* fieldsets default to min-width: min-content; let the day chips scroll instead of widening the page */}
      <legend className="flex w-full items-baseline justify-between">
        <span className="text-[15px] font-bold">{title}</span>
        {hint && <span className="text-[12px] text-muted">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}

const choice = (active: boolean) =>
  cx(
    "rounded-xl border px-3 py-2.5 text-left transition-colors min-h-11",
    active ? "border-pepper bg-pepper-soft ring-1 ring-pepper" : "border-line bg-surface hover:border-palm",
  );

export function MealView({ mealId, requestedDay }: { mealId: string; requestedDay?: string }) {
  const meal = mealById(mealId)!;
  const now = useNow();
  const { addToCart } = useStore();

  const servingDays = upcomingDeliveryDays(now).filter((d) => mealsForDay(d).some((m) => m.id === mealId));
  const canOrder = (d: DayKey) => isOrderable(d, now) && portionsLeft(d, mealId) > 0;
  const initialDay =
    (requestedDay && servingDays.includes(requestedDay) && canOrder(requestedDay) && requestedDay) ||
    servingDays.find(canOrder) ||
    servingDays[0];

  const [day, setDay] = useState<DayKey | undefined>(initialDay);
  const [sizeId, setSizeId] = useState(meal.sizes[0].id);
  const [swallowId, setSwallowId] = useState(SWALLOWS[0].id);
  const [proteinIds, setProteinIds] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState<{ day: DayKey; qty: number } | null>(null);

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(null), 5000);
    return () => clearTimeout(t);
  }, [added]);

  const size = meal.sizes.find((s) => s.id === sizeId)!;
  const sel = { sizeId, proteinIds, swallowId: size.includesSwallow ? swallowId : undefined };
  const price = unitPrice(meal, sel);
  const left = day ? portionsLeft(day, mealId) : 0;
  const orderable = !!day && canOrder(day);
  const maxQty = Math.max(1, Math.min(left, 20));

  const toggleProtein = (id: string) =>
    setProteinIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const onAdd = () => {
    if (!day || !orderable) return;
    addToCart(meal.id, day, sel, Math.min(qty, left));
    setAdded({ day, qty });
    setQty(1);
  };

  const addBar = (
    <div className="flex items-center gap-3">
      <Stepper value={qty} onChange={setQty} max={maxQty} />
      <button type="button" className="btn-primary flex-1 text-[15px]" onClick={onAdd} disabled={!orderable}>
        {orderable ? (
          <>
            Add to cart <span className="font-medium opacity-80">·</span> {naira(price * qty)}
          </>
        ) : !day ? (
          "Not on the menu soon"
        ) : left === 0 ? (
          "Sold out for this day"
        ) : (
          "Ordering closed"
        )}
      </button>
    </div>
  );

  return (
    <>
      <Header title={meal.name} />
      <Page className="pt-3 md:pt-6">
        <div className="md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-8">
          <div className="md:sticky md:top-24 md:self-start">
            <div className="relative">
              <MealImage meal={meal} className="aspect-[16/10] w-full rounded-card md:aspect-[4/3]" sizes="(min-width: 768px) 45vw, 100vw" priority />
              {day && isOrderable(day, now) && <StockBadge left={left} className="absolute bottom-3 right-3 px-2.5 py-1 text-[12px]" />}
            </div>
          </div>

          <div className="mt-4 space-y-5 md:mt-0">
            <header>
              <h1 className="text-page font-extrabold tracking-tight">{meal.name}</h1>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">{meal.description}</p>
              <p className="mt-2 text-[17px] font-bold">
                {hasPriceRange(meal) && <span className="text-[12px] font-medium text-muted">from </span>}
                {naira(fromPrice(meal))}
              </p>
            </header>

            <OptionGroup
              title="Delivery day"
              hint={day && isOrderable(day, now) ? `Order by ${describeCutoff(day, now)}` : undefined}
            >
              {servingDays.length === 0 ? (
                <p className="rounded-xl bg-cream-deep p-3 text-[13px] text-ink-soft">
                  {meal.name} isn&apos;t on the menu in the next two weeks.{" "}
                  <Link href="/menu" className="font-semibold text-pepper">
                    See what&apos;s cooking
                  </Link>
                </p>
              ) : (
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
                  {servingDays.map((d) => {
                    const ok = canOrder(d);
                    const reason = !isOrderable(d, now) ? "Closed" : portionsLeft(d, mealId) === 0 ? "Sold out" : null;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!ok}
                        onClick={() => setDay(d)}
                        className={cx(choice(d === day), "min-w-[76px] shrink-0 text-center disabled:cursor-not-allowed disabled:opacity-50")}
                        aria-pressed={d === day}
                      >
                        <span className="block text-[13px] font-bold">
                          {["Today", "Tomorrow"].includes(relativeDayName(d, now)) ? relativeDayName(d, now) : weekdayShort(d)}
                        </span>
                        <span className="block text-[11px] text-muted">{reason ?? dateShort(d)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </OptionGroup>

            {meal.sizes.length > 1 && (
              <OptionGroup title={isExtra(meal) ? "Choose" : "Size"} hint="Required">
                <div className="grid grid-cols-2 gap-2">
                  {meal.sizes.map((s) => (
                    <button key={s.id} type="button" className={choice(s.id === sizeId)} onClick={() => setSizeId(s.id)} aria-pressed={s.id === sizeId}>
                      <span className="block text-[14px] font-bold">{s.label}</span>
                      {s.detail && <span className="block text-[12px] text-muted">{s.detail}</span>}
                      <span className="mt-1 block text-[14px] font-semibold text-pepper">{naira(s.price)}</span>
                    </button>
                  ))}
                </div>
              </OptionGroup>
            )}

            {size.includesSwallow && (
              <OptionGroup title="Swallow" hint="1 included">
                <div className="flex flex-wrap gap-2">
                  {SWALLOWS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={cx(choice(s.id === swallowId), "py-2")}
                      onClick={() => setSwallowId(s.id)}
                      aria-pressed={s.id === swallowId}
                    >
                      <span className="text-[13px] font-semibold">{s.label}</span>
                      {s.price > 0 && <span className="ml-1 text-[12px] text-muted">+{naira(s.price)}</span>}
                    </button>
                  ))}
                </div>
              </OptionGroup>
            )}

            {meal.proteins.length > 0 && (
              <OptionGroup title="Add protein" hint="Optional · pick any">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {PROTEINS.filter((p) => meal.proteins.includes(p.id)).map((p) => {
                    const on = proteinIds.includes(p.id);
                    return (
                      <button key={p.id} type="button" className={cx(choice(on), "flex items-center gap-2")} onClick={() => toggleProtein(p.id)} aria-pressed={on}>
                        <span
                          className={cx(
                            "grid size-5 shrink-0 place-items-center rounded-md border",
                            on ? "border-pepper bg-pepper text-white" : "border-line bg-surface",
                          )}
                        >
                          {on && <Icon name="check" size={13} strokeWidth={3} />}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold">{p.label}</span>
                          <span className="block text-[12px] text-muted">+{naira(p.price)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </OptionGroup>
            )}

            <div className="hidden md:block">{addBar}</div>
          </div>
        </div>
      </Page>

      {/* Mobile sticky add bar, above bottom nav */}
      <div
        className="fixed inset-x-0 z-30 border-t border-line bg-surface px-4 py-3 md:hidden"
        style={{ bottom: "calc(64px + env(safe-area-inset-bottom))", boxShadow: "var(--shadow-bar)" }}
      >
        <div className="mx-auto max-w-md">{addBar}</div>
      </div>
      <div className="h-20 md:hidden" aria-hidden />

      {added && (
        <div
          role="status"
          className="fixed inset-x-4 top-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-night px-4 py-3 text-white shadow-xl md:top-20"
        >
          <span className="grid size-7 place-items-center rounded-full bg-leaf">
            <Icon name="check" size={16} strokeWidth={3} />
          </span>
          <span className="min-w-0 flex-1 text-[13px]">
            <b>
              {added.qty} × {meal.name}
            </b>{" "}
            added for {relativeDayName(added.day, now)}
          </span>
          <Link href="/cart" className="shrink-0 rounded-lg bg-pepper px-3 py-1.5 text-[13px] font-bold">
            View cart
          </Link>
        </div>
      )}
    </>
  );
}
