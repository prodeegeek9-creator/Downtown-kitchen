"use client";

import Link from "next/link";
import { useState } from "react";
import { DayPicker, PageHeader, StageChip, useAdminDay, useRun } from "@/components/admin/AdminShell";
import { Icon } from "@/components/Icon";
import { MealImage } from "@/components/MealImage";
import { type MealPlan, type Stop, formatYield, paidStopsOn, productionPlan, stopsOn } from "@/lib/admin";
import { DELIVERY_WINDOWS } from "@/lib/config";
import { type DayKey, cutoffFor, dateShort, dayKeyOf, describeCutoff, isOrderable, timeOfDay, weekdayLong } from "@/lib/dates";
import { cx } from "@/lib/format";
import { type PrepStatus, useNow, useStore } from "@/lib/store";
import { deliveryStatus } from "@/lib/tracking";

const PREP: { id: PrepStatus; label: string; on: string }[] = [
  { id: "todo", label: "Not started", on: "bg-surface text-ink shadow-sm ring-1 ring-line" },
  { id: "cooking", label: "Cooking", on: "bg-palm text-night shadow-sm" },
  { id: "ready", label: "Ready", on: "bg-leaf text-white shadow-sm" },
];

export function KitchenView({ requestedDay, view }: { requestedDay?: string; view: "cook" | "packing" }) {
  const now = useNow();
  const day = useAdminDay(requestedDay);
  const { adminOrders: orders, adminReady: hydrated } = useStore();

  if (!hydrated) return <div className="h-96 animate-pulse rounded-card bg-cream-deep" />;

  const plan = productionPlan(orders, day).filter((p) => p.qty > 0); // paid portions only
  // The kitchen cooks and dispatches PAID orders only; unpaid transfers are flagged separately.
  const stops = paidStopsOn(orders, day, now);
  const unpaid = stopsOn(orders, day, now).length - stops.length;
  const totals = plan.reduce(
    (t, p) => ({ qty: t.qty + p.qty, lunch: t.lunch + p.lunch, dinner: t.dinner + p.dinner }),
    { qty: 0, lunch: 0, dinner: 0 },
  );
  const open = isOrderable(day, now);

  return (
    <>
      <PageHeader title="Kitchen production" sub={`${weekdayLong(day)}, ${dateShort(day)}`}>
        <DayPicker day={day} basePath="/admin/kitchen" query={view === "packing" ? "view=packing" : undefined} />
        <button type="button" onClick={() => window.print()} className="btn-secondary min-h-10 print:hidden">
          <Icon name="receipt" size={16} /> Print
        </button>
      </PageHeader>

      {/* Lock status: the single most important fact for the kitchen */}
      <div
        className={cx(
          "mb-4 flex items-start gap-3 rounded-xl px-4 py-3 text-[14px]",
          open ? "border border-palm bg-palm-soft text-ink" : "bg-night text-white",
        )}
      >
        <Icon name={open ? "clock" : "check"} size={20} className={cx("mt-0.5 shrink-0", open ? "text-pepper" : "text-palm")} />
        <p>
          {open ? (
            <>
              <b>Still taking orders.</b> These numbers can change until {describeCutoff(day, now)}. Shop and prep from the final list after
              cutoff.
            </>
          ) : (
            <>
              <b>Final numbers.</b> Orders locked at {timeOfDay(cutoffFor(day))} on {weekdayLong(dayKeyOf(cutoffFor(day)))}. No more
              changes for this day.
            </>
          )}
        </p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Summary label="Portions" value={totals.qty} />
        <Summary label="Lunch (12–2 PM)" value={totals.lunch} />
        <Summary label="Dinner (6–8 PM)" value={totals.dinner} />
        <Summary label="Deliveries (paid)" value={stops.length} />
      </div>

      {unpaid > 0 && (
        <Link
          href={`/admin/orders?day=${day}&status=awaiting`}
          className="mb-4 flex items-center gap-2 rounded-xl border border-palm bg-palm-soft px-4 py-3 text-[14px] font-semibold hover:border-pepper print:hidden"
        >
          <Icon name="bank" size={18} className="text-pepper" />
          {unpaid} unpaid {unpaid === 1 ? "order isn't" : "orders aren't"} included. Confirm the transfer to add {unpaid === 1 ? "it" : "them"}.
          <Icon name="chevronRight" size={16} className="ml-auto text-muted" />
        </Link>
      )}

      <div className="mb-4 inline-flex rounded-xl bg-cream-deep p-1 print:hidden" role="tablist">
        {(
          [
            ["cook", "Cook list"],
            ["packing", "Packing & dispatch"],
          ] as const
        ).map(([id, label]) => (
          <Link
            key={id}
            href={`/admin/kitchen?day=${day}${id === "packing" ? "&view=packing" : ""}`}
            scroll={false}
            role="tab"
            aria-selected={view === id}
            className={cx("flex min-h-10 items-center rounded-lg px-4 text-[14px] font-semibold", view === id ? "bg-surface shadow-sm" : "text-muted")}
          >
            {label}
          </Link>
        ))}
      </div>

      {plan.length === 0 ? (
        <div className="card p-10 text-center">
          <Icon name="pot" size={32} className="mx-auto text-muted" />
          <p className="mt-3 text-[15px] font-semibold">No orders for {weekdayLong(day)} yet</p>
          <p className="text-[13px] text-muted">The cook list fills in as customers order.</p>
        </div>
      ) : view === "cook" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {plan.map((p) => (
            <CookCard key={p.meal.id} plan={p} day={day} />
          ))}
        </div>
      ) : (
        <PackingList stops={stops} day={day} />
      )}
    </>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="card px-4 py-3">
      <p className="text-[12px] font-semibold text-muted">{label}</p>
      <p className="text-[22px] font-extrabold tabular-nums">{value}</p>
    </div>
  );
}

function CookCard({ plan: p, day }: { plan: MealPlan; day: DayKey }) {
  const { prep, setPrep } = useStore();
  const run = useRun();
  const status = prep[`${day}:${p.meal.id}`] ?? "todo";
  return (
    <article className={cx("card break-inside-avoid overflow-hidden", status === "ready" && "border-leaf")}>
      <header className="flex items-center gap-3 p-4">
        <MealImage meal={p.meal} className="size-14 shrink-0 rounded-xl print:hidden" sizes="56px" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-bold leading-tight">{p.meal.name}</h2>
          <p className="text-[13px] text-muted">
            Cook <b className="text-ink">{formatYield(p.yieldTotal)}</b>
            {p.awaitingPayment > 0 && <> · +{p.awaitingPayment} awaiting payment (not included)</>}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[28px] font-extrabold leading-none tabular-nums">{p.qty}</p>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">portions</p>
        </div>
      </header>

      <div className="px-4">
        <table className="w-full text-[14px]">
          <thead>
            <tr className="border-y border-line text-left text-[12px] text-muted">
              <th className="py-1.5 font-semibold">Size</th>
              <th className="py-1.5 text-right font-semibold">Lunch</th>
              <th className="py-1.5 text-right font-semibold">Dinner</th>
              <th className="py-1.5 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {p.sizes.map((s) => (
              <tr key={s.sizeId} className="border-b border-line/60 last:border-0">
                <td className="py-1.5 font-semibold">{s.label}</td>
                <td className="py-1.5 text-right">{s.lunch || "–"}</td>
                <td className="py-1.5 text-right">{s.dinner || "–"}</td>
                <td className="py-1.5 text-right font-bold">{s.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(p.proteins.length > 0 || p.swallows.length > 0) && (
        <div className="space-y-2 px-4 pt-3">
          {p.proteins.length > 0 && <Tally title="Protein" items={p.proteins} />}
          {p.swallows.length > 0 && <Tally title="Swallow" items={p.swallows} />}
        </div>
      )}

      <footer className="mt-3 border-t border-line bg-cream/50 p-3 print:hidden">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-cream-deep p-1" role="radiogroup" aria-label={`${p.meal.name} prep status`}>
          {PREP.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={status === o.id}
              onClick={() => run(() => setPrep(day, p.meal.id, o.id))}
              className={cx("min-h-10 rounded-lg text-[13px] font-semibold", status === o.id ? o.on : "text-muted hover:text-ink")}
            >
              {o.id === "ready" && status === "ready" && <Icon name="check" size={14} strokeWidth={3} className="mr-1 inline" />}
              {o.label}
            </button>
          ))}
        </div>
      </footer>
    </article>
  );
}

function Tally({ title, items }: { title: string; items: { label: string; qty: number }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-16 text-[12px] font-semibold text-muted">{title}</span>
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1 rounded-lg bg-cream-deep px-2 py-1 text-[13px]">
          {i.label} <b className="tabular-nums">×{i.qty}</b>
        </span>
      ))}
    </div>
  );
}

function PackingList({ stops, day }: { stops: Stop[]; day: DayKey }) {
  const now = useNow();
  const { dispatchWindow } = useStore();
  const run = useRun();
  const [packed, setPacked] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-6">
      {DELIVERY_WINDOWS.map((w) => {
        const inWindow = stops.filter((s) => s.delivery.window === w.id);
        if (!inWindow.length) return null;
        const areas = [...new Set(inWindow.map((s) => s.order.customer.area))].sort();
        const notOut = inWindow.filter((s) => deliveryStatus(s.order, s.delivery, now).stage < 3);
        const packedCount = inWindow.filter((s) => packed[s.order.id]).length;
        return (
          <section key={w.id} className="break-inside-avoid">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-section font-bold">
                {w.label} <span className="text-[14px] font-medium text-muted">{w.time} · {inWindow.length} drops</span>
              </h2>
              <div className="flex items-center gap-2 print:hidden">
                <span className="text-[13px] text-muted">
                  {packedCount}/{inWindow.length} packed
                </span>
                <button
                  type="button"
                  disabled={notOut.length === 0}
                  onClick={() => run(() => dispatchWindow(day, w.id), `${w.label} dispatched: ${notOut.length} drops out for delivery.`)}
                  className="btn-primary min-h-10 px-4 text-[13px]"
                >
                  <Icon name="truck" size={16} />
                  {notOut.length ? `Dispatch ${w.label.toLowerCase()} (${notOut.length})` : "All dispatched"}
                </button>
              </div>
            </div>
            <div className="space-y-3">
              {areas.map((area) => (
                <div key={area} className="card overflow-hidden">
                  <h3 className="flex items-center gap-2 border-b border-line bg-cream/60 px-4 py-2 text-[13px] font-bold">
                    <Icon name="pin" size={14} className="text-pepper" /> {area}
                  </h3>
                  <ul className="divide-y divide-line">
                    {inWindow
                      .filter((s) => s.order.customer.area === area)
                      .map((s) => {
                        const st = deliveryStatus(s.order, s.delivery, now);
                        const isPacked = !!packed[s.order.id] || st.stage >= 3;
                        return (
                          <li key={s.order.id} className="flex items-start gap-3 px-4 py-2.5">
                            <input
                              type="checkbox"
                              checked={isPacked}
                              disabled={st.stage >= 3}
                              onChange={(e) => setPacked((p) => ({ ...p, [s.order.id]: e.target.checked }))}
                              className="mt-1 size-5 shrink-0 accent-[var(--color-leaf)]"
                              aria-label={`Packed ${s.order.id}`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-semibold">
                                {s.order.customer.name}{" "}
                                <Link href={`/admin/orders/${s.order.id}`} className="font-normal text-muted hover:text-pepper">
                                  #{s.order.id}
                                </Link>
                              </p>
                              <p className="text-[13px] text-ink-soft">
                                {s.delivery.lines.map((l) => `${l.qty}× ${l.name} (${l.detail})`).join(" · ")}
                              </p>
                              <p className="text-[12px] text-muted">
                                {s.order.address.line} · {s.order.customer.phone}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <StageChip status={st} />
                              {s.order.payment.status === "awaiting_transfer" && <span className="chip bg-palm-soft text-pepper-dark">Unpaid</span>}
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
