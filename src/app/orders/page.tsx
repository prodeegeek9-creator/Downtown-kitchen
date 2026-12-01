"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Header, Page, SignInPrompt } from "@/components/Shell";
import { dateShort, isOrderable, upcomingDeliveryDays, weekdayShort } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { mealsForDay, portionsLeft } from "@/lib/menu";
import { type Order, useNow, useStore } from "@/lib/store";
import { orderIsUpcoming } from "@/lib/tracking";

type Tab = "upcoming" | "past";

export default function OrdersPage() {
  const now = useNow();
  const router = useRouter();
  const { orders, hydrated, user, addToCart } = useStore();
  const [tab, setTab] = useState<Tab>("upcoming");
  const [repeatMsg, setRepeatMsg] = useState<string | null>(null);

  const mine = orders; // own orders only (filtered by user in the store)
  const upcoming = mine.filter((o) => orderIsUpcoming(o, now));
  const past = mine.filter((o) => !orderIsUpcoming(o, now));
  const list = tab === "upcoming" ? upcoming : past;

  /** Flow C: re-add each meal for the next day it's on the menu, at today's prices. */
  const repeat = (order: Order) => {
    const days = upcomingDeliveryDays(now).filter((d) => isOrderable(d, now));
    let added = 0;
    let missing = 0;
    for (const line of order.deliveries.flatMap((d) => d.lines)) {
      const day = days.find((d) => mealsForDay(d).some((m) => m.id === line.mealId) && portionsLeft(d, line.mealId) >= line.qty);
      if (day) {
        addToCart(line.mealId, day, line.sel, line.qty);
        added++;
      } else missing++;
    }
    if (added) router.push("/cart");
    else setRepeatMsg(missing ? "None of those meals are on the menu in the coming days." : null);
  };

  if (hydrated && !user) return <SignInPrompt next="/orders" />;

  return (
    <>
      <Header title="My orders" back="/" />
      <Page className="mx-auto max-w-3xl space-y-4 pt-4">
        <h1 className="hidden text-page font-extrabold tracking-tight md:block">My orders</h1>
        <div className="inline-flex rounded-xl bg-cream-deep p-1" role="tablist">
          {(["upcoming", "past"] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cx("min-h-10 rounded-lg px-4 text-[14px] font-semibold capitalize", tab === t ? "bg-surface shadow-sm" : "text-muted")}
            >
              {t} {hydrated && <span className="text-muted">({t === "upcoming" ? upcoming.length : past.length})</span>}
            </button>
          ))}
        </div>

        {repeatMsg && (
          <p role="status" className="rounded-xl bg-palm-soft p-3 text-[13px]">
            {repeatMsg}
          </p>
        )}

        {!hydrated ? (
          <div className="h-32 animate-pulse rounded-card bg-cream-deep" />
        ) : list.length === 0 ? (
          <div className="card p-8 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-pepper-soft text-pepper">
              <Icon name="receipt" size={26} />
            </span>
            <h2 className="mt-4 text-section font-bold">{tab === "upcoming" ? "No upcoming orders" : "No past orders yet"}</h2>
            <p className="mt-1 text-[14px] text-muted">Orders you place will show here with live delivery status.</p>
            <Link href="/" className="btn-primary mt-5 w-full sm:w-auto">
              Browse the menu
            </Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {list.map((o) => {
              const live = o.deliveries.filter((d) => !d.cancelled);
              const items = o.deliveries.flatMap((d) => d.lines);
              return (
                <li key={o.id} className="card p-3">
                  <Link href={`/orders/${o.id}`} className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-pepper-soft text-pepper">
                      <Icon name="receipt" size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold">#{o.id}</span>
                        <span className="text-[15px] font-bold">{naira(o.total - o.refunded)}</span>
                      </span>
                      <span className="block truncate text-[13px] text-muted">
                        {items.map((l) => `${l.qty}× ${l.name}`).join(", ")}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {o.deliveries.map((d) => (
                          <span key={d.day} className={cx("chip", d.cancelled ? "bg-ink/10 text-muted line-through" : "bg-cream-deep text-ink-soft")}>
                            {weekdayShort(d.day)} {dateShort(d.day)}
                          </span>
                        ))}
                        {o.payment.status === "awaiting_transfer" && <span className="chip bg-palm-soft text-pepper-dark">Awaiting payment</span>}
                        {live.length === 0 && <span className="chip bg-ink/10 text-muted">Cancelled</span>}
                      </span>
                    </span>
                  </Link>
                  <div className="mt-2 flex justify-end border-t border-line pt-2">
                    <button type="button" className="btn-ghost min-h-9 text-[13px]" onClick={() => repeat(o)}>
                      <Icon name="repeat" size={16} /> Repeat order
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Page>
    </>
  );
}
