"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { DayPicker, PageHeader, Panel, StageChip, stepDeliveryDay, useAdminDay } from "@/components/admin/AdminShell";
import { RevenueChart } from "@/components/admin/RevenueChart";
import { Icon, type IconName } from "@/components/Icon";
import { MealImage } from "@/components/MealImage";
import { dayStats, deliveryValue, formatYield, initials, productionPlan, stopsOn } from "@/lib/admin";
import { DELIVERY_WINDOWS } from "@/lib/config";
import { type DayKey, dateShort, timeOfDay, weekdayLong } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { mealsForDay, portionsLeft } from "@/lib/menu";
import { useNow, useStore } from "@/lib/store";
import { STAGES, deliveryStatus } from "@/lib/tracking";

function Kpi({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: IconName }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-muted">{label}</p>
        <Icon name={icon} size={18} className="text-muted" />
      </div>
      <p className="mt-1.5 text-[24px] font-extrabold leading-none tracking-tight tabular-nums">{value}</p>
      {sub && <p className="mt-1.5 text-[12px] text-muted">{sub}</p>}
    </div>
  );
}

export function DashboardView({ requestedDay }: { requestedDay?: string }) {
  const now = useNow();
  const router = useRouter();
  const day = useAdminDay(requestedDay);
  const { adminOrders: orders, prep, adminReady: hydrated } = useStore();

  if (!hydrated) return <div className="h-96 animate-pulse rounded-card bg-cream-deep" />;

  const stats = dayStats(orders, day, now);
  const plan = productionPlan(orders, day).filter((p) => p.qty > 0); // paid portions only
  const stops = stopsOn(orders, day);

  // Last 10 delivery days ending on the selected day.
  const series: DayKey[] = [day];
  while (series.length < 10) series.unshift(stepDeliveryDay(series[0], -1));
  const points = series.map((d) => {
    const s = dayStats(orders, d, now);
    return { day: d, value: s.revenue, orders: s.orders };
  });
  const prevDay = series[series.length - 2];
  const prev = dayStats(orders, prevDay, now);
  const change = prev.revenue ? Math.round(((stats.revenue - prev.revenue) / prev.revenue) * 100) : null;

  const nextDay = stepDeliveryDay(day, 1);
  const soldOutNext = mealsForDay(nextDay).filter((m) => portionsLeft(nextDay, m.id) === 0);

  const byStage = STAGES.map((label, i) => ({
    label,
    count: stops.filter((s) => {
      const st = deliveryStatus(s.order, s.delivery, now);
      return st.stage === i && !st.delayed;
    }).length,
  }));

  const recent = [...orders].sort((a, b) => b.createdAt - a.createdAt).slice(0, 7);

  const alerts = [
    stats.awaitingTransfer > 0 && {
      href: `/admin/orders?day=${day}&status=awaiting`,
      icon: "bank" as IconName,
      text: `${stats.awaitingTransfer} bank transfer${stats.awaitingTransfer > 1 ? "s" : ""} to confirm`,
    },
    stats.delayed > 0 && {
      href: `/admin/orders?day=${day}&status=delayed`,
      icon: "clock" as IconName,
      text: `${stats.delayed} deliver${stats.delayed > 1 ? "ies" : "y"} marked late`,
    },
    soldOutNext.length > 0 && {
      href: `/admin/menu`,
      icon: "alert" as IconName,
      text: `${soldOutNext.map((m) => m.name).join(", ")} sold out for ${weekdayLong(nextDay)}`,
    },
  ].filter(Boolean) as { href: string; icon: IconName; text: string }[];

  return (
    <>
      <PageHeader title="Dashboard" sub={`${weekdayLong(day)}, ${dateShort(day)}`}>
        <DayPicker day={day} basePath="/admin" />
      </PageHeader>

      {alerts.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {alerts.map((a) => (
            <Link key={a.href + a.text} href={a.href} className="flex items-center gap-2 rounded-xl border border-palm bg-palm-soft px-3 py-2 text-[13px] font-semibold hover:border-pepper">
              <Icon name={a.icon} size={16} className="text-pepper" />
              {a.text}
              <Icon name="chevronRight" size={14} className="text-muted" />
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Revenue (paid)"
          icon="wallet"
          value={naira(stats.revenue)}
          sub={[change !== null && `${change >= 0 ? "+" : ""}${change}% vs ${weekdayLong(prevDay).slice(0, 3)}`, stats.pendingRevenue > 0 && `${naira(stats.pendingRevenue)} pending`]
            .filter(Boolean)
            .join(" · ")}
        />
        <Kpi label="Deliveries" icon="truck" value={String(stats.orders)} sub={`${stats.delivered} delivered · ${stats.cancelled} cancelled`} />
        <Kpi label="Customers" icon="user" value={String(stats.customers)} />
        <Kpi label="Portions to cook" icon="flame" value={String(stats.portions)} sub={`${plan.length} meals`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Revenue, last 10 delivery days">
          <div className="p-4 pt-2">
            <RevenueChart points={points} selected={day} onSelect={(d) => router.push(`/admin?day=${d}`, { scroll: false })} />
          </div>
        </Panel>

        <Panel title="Delivery progress">
          <ul className="divide-y divide-line">
            {byStage.map((s, i) => (
              <li key={s.label} className="flex items-center gap-3 px-4 py-2.5">
                <StageChip status={{ stage: i, delayed: false }} />
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream-deep">
                  <div className="h-full rounded-full bg-ink-soft/60" style={{ width: `${stops.length ? (s.count / stops.length) * 100 : 0}%` }} />
                </div>
                <span className="w-8 text-right text-[14px] font-bold tabular-nums">{s.count}</span>
              </li>
            ))}
            {stats.delayed > 0 && (
              <li className="flex items-center gap-3 px-4 py-2.5">
                <StageChip status={{ stage: 2, delayed: true }} />
                <span className="flex-1" />
                <span className="w-8 text-right text-[14px] font-bold tabular-nums">{stats.delayed}</span>
              </li>
            )}
          </ul>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel
          title="Production"
          action={
            <Link href={`/admin/kitchen?day=${day}`} className="text-[13px] font-semibold text-pepper hover:underline">
              Open kitchen
            </Link>
          }
        >
          {plan.length === 0 ? (
            <p className="p-4 text-[14px] text-muted">No orders for this day yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {plan.map((p) => {
                const st = prep[`${day}:${p.meal.id}`] ?? "todo";
                return (
                  <li key={p.meal.id} className="flex items-center gap-3 px-4 py-2.5">
                    <MealImage meal={p.meal} className="size-10 shrink-0 rounded-lg" sizes="40px" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">{p.meal.name}</p>
                      <p className="text-[12px] text-muted">
                        {p.qty} portions · {formatYield(p.yieldTotal)}
                      </p>
                    </div>
                    <span
                      className={cx(
                        "chip",
                        st === "ready" ? "bg-leaf-soft text-leaf" : st === "cooking" ? "bg-palm-soft text-pepper-dark" : "bg-cream-deep text-muted",
                      )}
                    >
                      {st === "ready" ? "Ready" : st === "cooking" ? "Cooking" : "Not started"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title="Recent orders"
          action={
            <Link href="/admin/orders" className="text-[13px] font-semibold text-pepper hover:underline">
              See all
            </Link>
          }
        >
          <ul className="divide-y divide-line">
            {recent.map((o) => {
              const d = o.deliveries[0];
              const st = deliveryStatus(o, d, now);
              return (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-cream/60">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cream-deep text-[12px] font-bold text-ink-soft">
                      {initials(o.customer.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">
                        {o.customer.name} <span className="font-normal text-muted">#{o.id}</span>
                      </p>
                      <p className="truncate text-[12px] text-muted">
                        {weekdayLong(d.day).slice(0, 3)} {DELIVERY_WINDOWS.find((w) => w.id === d.window)?.label} · placed {timeOfDay(o.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[14px] font-bold tabular-nums">{naira(o.deliveries.reduce((s, x) => s + deliveryValue(x), 0))}</p>
                      <StageChip status={st} className="mt-0.5" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </>
  );
}
