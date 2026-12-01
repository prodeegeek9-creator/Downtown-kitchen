"use client";

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { MealImage } from "@/components/MealImage";
import { Stepper } from "@/components/MenuParts";
import { Header, Page } from "@/components/Shell";
import { BUSINESS } from "@/lib/config";
import { dateShort, describeCutoff, isOrderable, relativeDayName, weekdayLong } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { describeSelection, mealById, portionsLeft } from "@/lib/menu";
import { cartTotals, groupByDay, linePrice, lineProblem, useNow, useStore } from "@/lib/store";

export default function CartPage() {
  const now = useNow();
  const { cart, hydrated, setQty, removeItem } = useStore();
  const groups = groupByDay(cart);
  const totals = cartTotals(cart);
  const problems = cart.filter((i) => lineProblem(i, now)).length;

  if (!hydrated) {
    return (
      <>
        <Header title="Cart" />
        <Page className="pt-6">
          <div className="h-40 animate-pulse rounded-card bg-cream-deep" />
        </Page>
      </>
    );
  }

  return (
    <>
      <Header title={`My cart${totals.count ? ` (${totals.count})` : ""}`} />
      <Page className="pt-4">
        <h1 className="mb-4 hidden text-page font-extrabold tracking-tight md:block">My cart</h1>

        {cart.length === 0 ? (
          <div className="card mx-auto mt-6 max-w-md p-8 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-pepper-soft text-pepper">
              <Icon name="bag" size={26} />
            </span>
            <h2 className="mt-4 text-section font-bold">Your cart is empty</h2>
            <p className="mt-1 text-[14px] text-muted">Pick meals for one or more days, then check out once.</p>
            <Link href="/" className="btn-primary mt-5 w-full">
              Browse the menu
            </Link>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
            <div className="space-y-5">
              {groups.map(({ day, items }) => {
                const open = isOrderable(day, now);
                return (
                  <section key={day} aria-labelledby={`day-${day}`}>
                    <div className="mb-2">
                      <h2 id={`day-${day}`} className="text-[16px] font-bold">
                        {relativeDayName(day, now)}
                        <span className="ml-2 text-[13px] font-medium text-muted">
                          {relativeDayName(day, now) !== weekdayLong(day) && `${weekdayLong(day)}, `}
                          {dateShort(day)}
                        </span>
                      </h2>
                      <p className={cx("text-[12px] font-medium", open ? "text-muted" : "text-pepper")}>
                        {open ? `Changes allowed until ${describeCutoff(day, now)}` : "Ordering closed for this day"}
                      </p>
                    </div>
                    <ul className="card divide-y divide-line">
                      {items.map((item) => {
                        const meal = mealById(item.mealId);
                        if (!meal) return null;
                        const problem = lineProblem(item, now);
                        const left = portionsLeft(item.day, item.mealId);
                        return (
                          <li key={item.key} className="flex gap-3 p-3">
                            <MealImage meal={meal} className="size-16 shrink-0 rounded-lg" sizes="64px" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-[15px] font-bold">{meal.name}</p>
                                  <p className="text-[12px] text-muted">{describeSelection(meal, item.sel)}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeItem(item.key)}
                                  className="-mr-1 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-cream hover:text-pepper"
                                  aria-label={`Remove ${meal.name}`}
                                >
                                  <Icon name="x" size={18} />
                                </button>
                              </div>
                              {problem && (
                                <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-pepper">
                                  <Icon name="alert" size={14} />
                                  {problem}
                                  {problem.startsWith("Only") && (
                                    <button type="button" className="ml-1 underline" onClick={() => setQty(item.key, left)}>
                                      Update to {left}
                                    </button>
                                  )}
                                </p>
                              )}
                              <div className="mt-2 flex items-center justify-between">
                                <Stepper size="sm" min={0} value={item.qty} max={Math.max(left, item.qty)} onChange={(n) => setQty(item.key, n)} />
                                <span className="text-[15px] font-bold">{naira(linePrice(item) * item.qty)}</span>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                      <li className="flex items-center justify-between px-3 py-2.5 text-[13px] text-muted">
                        <span className="flex items-center gap-1.5">
                          <Icon name="truck" size={16} /> Delivery for {weekdayLong(day)}
                        </span>
                        <span className="font-semibold text-ink">{naira(BUSINESS.deliveryFee)}</span>
                      </li>
                    </ul>
                  </section>
                );
              })}
              <Link href="/menu" className="btn-secondary w-full">
                <Icon name="plus" size={18} /> Add meals for another day
              </Link>
            </div>

            <aside className="mt-6 lg:mt-0">
              <div className="card space-y-2 p-4 lg:sticky lg:top-24">
                <h2 className="text-[16px] font-bold">Summary</h2>
                <Row label={`Meals (${totals.count})`} value={naira(totals.subtotal)} />
                <Row label={`Delivery (${totals.days} ${totals.days === 1 ? "day" : "days"})`} value={naira(totals.fees)} />
                <div className="flex justify-between border-t border-line pt-2 text-[17px] font-extrabold">
                  <span>Total</span>
                  <span>{naira(totals.total)}</span>
                </div>
                {problems > 0 && (
                  <p className="rounded-lg bg-pepper-soft p-2.5 text-[13px] font-medium text-pepper-dark">
                    Fix {problems === 1 ? "1 item" : `${problems} items`} above before checking out.
                  </p>
                )}
                {problems > 0 ? (
                  <button type="button" disabled className="btn-primary w-full">
                    Proceed to checkout
                  </button>
                ) : (
                  <Link href="/checkout" className="btn-primary w-full">
                    Proceed to checkout <Icon name="chevronRight" size={18} />
                  </Link>
                )}
              </div>
            </aside>
          </div>
        )}
      </Page>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-[14px]">
      <span className="text-muted">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}
