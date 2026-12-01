"use client";

import Link from "next/link";
import { useState } from "react";
import { DayPicker, PageHeader, StageChip, useAdminDay, useRun } from "@/components/admin/AdminShell";
import { Icon } from "@/components/Icon";
import { type Stop, deliveryValue } from "@/lib/admin";
import { DELIVERY_WINDOWS } from "@/lib/config";
import { dateShort, weekdayLong } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { useNow, useStore } from "@/lib/store";
import { deliveryStatus } from "@/lib/tracking";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "In progress" },
  { id: "awaiting", label: "Awaiting payment" },
  { id: "delayed", label: "Delayed" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

export function OrdersAdminView({ requestedDay, initialStatus }: { requestedDay?: string; initialStatus?: string }) {
  const now = useNow();
  const day = useAdminDay(requestedDay);
  const { adminOrders: orders, adminReady: hydrated, setDeliveryStage } = useStore();
  const run = useRun();
  const [filter, setFilter] = useState<FilterId>((FILTERS.find((f) => f.id === initialStatus)?.id ?? "all") as FilterId);
  const [win, setWin] = useState<"all" | "lunch" | "dinner">("all");
  const [q, setQ] = useState("");

  if (!hydrated) return <div className="h-96 animate-pulse rounded-card bg-cream-deep" />;

  // Include cancelled deliveries here (unlike stopsOn) so they can be filtered.
  const all: Stop[] = orders.flatMap((order) => order.deliveries.filter((d) => d.day === day).map((delivery) => ({ order, delivery })));

  const matches = (s: Stop, id: FilterId) => {
    const st = deliveryStatus(s.order, s.delivery, now);
    switch (id) {
      case "active":
        return st.stage >= 0 && st.stage < 4;
      case "awaiting":
        return st.awaitingPayment && st.stage >= 0;
      case "delayed":
        return st.delayed;
      case "delivered":
        return st.stage === 4;
      case "cancelled":
        return st.stage === -1;
      default:
        return true;
    }
  };
  const count = (id: FilterId) => all.filter((s) => matches(s, id)).length;
  const needle = q.trim().toLowerCase();
  const rows = all
    .filter((s) => matches(s, filter))
    .filter((s) => win === "all" || s.delivery.window === win)
    .filter(
      (s) =>
        !needle ||
        s.order.id.toLowerCase().includes(needle) ||
        s.order.customer.name.toLowerCase().includes(needle) ||
        s.order.customer.phone.replace(/\s/g, "").includes(needle.replace(/\s/g, "")) ||
        s.order.customer.area.toLowerCase().includes(needle),
    )
    .sort((a, b) => a.delivery.window.localeCompare(b.delivery.window) || a.order.customer.area.localeCompare(b.order.customer.area));

  return (
    <>
      <PageHeader title="Orders" sub={`${all.length} deliveries for ${weekdayLong(day)}, ${dateShort(day)}`}>
        <DayPicker day={day} basePath="/admin/orders" />
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={cx(
                "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold",
                filter === f.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-soft hover:border-palm",
              )}
            >
              {f.label}
              <span className={cx("tabular-nums", filter === f.id ? "text-white/70" : "text-muted")}>{count(f.id)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-0 flex-1 sm:max-w-xs">
          <span className="sr-only">Search orders</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, phone, order #, area"
            className="h-10 w-full rounded-xl border border-line bg-surface pl-3 pr-3 text-[14px] outline-none focus:border-pepper"
          />
        </label>
        <select
          value={win}
          onChange={(e) => setWin(e.target.value as typeof win)}
          className="h-10 rounded-xl border border-line bg-surface px-3 text-[14px] font-semibold"
          aria-label="Delivery window"
        >
          <option value="all">All windows</option>
          {DELIVERY_WINDOWS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label} ({w.time})
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="card p-10 text-center text-[14px] text-muted">No orders match these filters.</div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-[14px]">
              <thead className="bg-cream/70 text-left text-[12px] text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Order</th>
                  <th className="px-4 py-2.5 font-semibold">Customer</th>
                  <th className="px-4 py-2.5 font-semibold">Items</th>
                  <th className="px-4 py-2.5 font-semibold">Window</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Amount</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((s) => {
                  const st = deliveryStatus(s.order, s.delivery, now);
                  const next = st.stage >= 2 && st.stage < 4 && !st.delayed ? st.stage + 1 : null;
                  return (
                    <tr key={s.order.id + s.delivery.day} className="hover:bg-cream/50">
                      <td className="px-4 py-2.5">
                        <Link href={`/admin/orders/${s.order.id}`} className="font-semibold text-pepper hover:underline">
                          #{s.order.id}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold">{s.order.customer.name}</p>
                        <p className="text-[12px] text-muted">{s.order.customer.area}</p>
                      </td>
                      <td className="max-w-[280px] px-4 py-2.5">
                        <p className="truncate text-ink-soft">{s.delivery.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</p>
                      </td>
                      <td className="px-4 py-2.5 text-ink-soft">{DELIVERY_WINDOWS.find((w) => w.id === s.delivery.window)?.label}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {naira(deliveryValue(s.delivery))}
                        {st.awaitingPayment && st.stage >= 0 && <span className="block text-[11px] font-semibold text-pepper">Unpaid</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        <StageChip status={st} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {next !== null && (
                          <button
                            type="button"
                            onClick={() => run(() => setDeliveryStage(s.order.id, s.delivery.day, next))}
                            className="btn-secondary min-h-8 px-2.5 text-[12px]"
                          >
                            {next === 3 ? "Dispatch" : "Delivered"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-2 md:hidden">
            {rows.map((s) => {
              const st = deliveryStatus(s.order, s.delivery, now);
              return (
                <li key={s.order.id + s.delivery.day}>
                  <Link href={`/admin/orders/${s.order.id}`} className="card flex items-start gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold">
                        {s.order.customer.name} <span className="font-normal text-muted">#{s.order.id}</span>
                      </p>
                      <p className="truncate text-[13px] text-ink-soft">{s.delivery.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</p>
                      <p className="text-[12px] text-muted">
                        {DELIVERY_WINDOWS.find((w) => w.id === s.delivery.window)?.label} · {s.order.customer.area}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[14px] font-bold tabular-nums">{naira(deliveryValue(s.delivery))}</span>
                      <StageChip status={st} />
                    </div>
                    <Icon name="chevronRight" size={16} className="mt-1 text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
