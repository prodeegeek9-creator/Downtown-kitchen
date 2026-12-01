import type { DeliveryWindowId } from "./config";
import type { DayKey } from "./dates";
import { type Meal, PROTEINS, SWALLOWS, type YieldUnit, mealById } from "./menu";
import type { Delivery, Order } from "./store";
import { deliveryStatus } from "./tracking";

export type Stop = { order: Order; delivery: Delivery };

export const deliveryValue = (d: Delivery) => d.fee + d.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);

/** Every non-cancelled delivery on a day. */
const isPaid = (o: Order) => o.payment.status === "paid";
/** Unpaid transfer past its deadline: released, not cooked. */
const isExpired = (o: Order, now: number) => !isPaid(o) && o.payment.dueAt !== null && now >= o.payment.dueAt;

/** Every live delivery on a day (not cancelled, not expired). Includes unpaid ones. */
export function stopsOn(orders: Order[], day: DayKey, now: number = Date.now()): Stop[] {
  const out: Stop[] = [];
  for (const order of orders) {
    if (isExpired(order, now)) continue;
    for (const delivery of order.deliveries) if (delivery.day === day && !delivery.cancelled) out.push({ order, delivery });
  }
  return out;
}

/** Live deliveries the kitchen should cook and dispatch: paid only. */
export const paidStopsOn = (orders: Order[], day: DayKey, now: number = Date.now()) =>
  stopsOn(orders, day, now).filter((s) => isPaid(s.order));

export function dayStats(orders: Order[], day: DayKey, now: number) {
  const stops = stopsOn(orders, day, now);
  const paid = stops.filter((s) => isPaid(s.order));
  const delivered = stops.filter((s) => deliveryStatus(s.order, s.delivery, now).stage >= 4);
  const cancelled = orders.flatMap((o) => o.deliveries).filter((d) => d.day === day && d.cancelled).length;
  return {
    revenue: paid.reduce((s, x) => s + deliveryValue(x.delivery), 0),
    pendingRevenue: stops.filter((s) => s.order.payment.status !== "paid").reduce((s, x) => s + deliveryValue(x.delivery), 0),
    orders: stops.length,
    customers: new Set(stops.map((s) => s.order.customer.id)).size,
    // Kitchen-relevant portions: paid orders only.
    portions: paid.reduce((s, x) => s + x.delivery.lines.reduce((a, l) => a + l.qty, 0), 0),
    awaitingTransfer: stops.length - paid.length,
    delivered: delivered.length,
    delayed: stops.filter((s) => deliveryStatus(s.order, s.delivery, now).delayed).length,
    cancelled,
  };
}

/* ───────── Kitchen production ───────── */

export type SizeLine = { sizeId: string; label: string; qty: number; lunch: number; dinner: number };

export type MealPlan = {
  meal: Meal;
  qty: number;
  lunch: number;
  dinner: number;
  sizes: SizeLine[];
  /** Total to cook, e.g. 18.4 L or 32 plates. */
  yieldTotal: { unit: YieldUnit; amount: number };
  proteins: { label: string; qty: number }[];
  swallows: { label: string; qty: number }[];
  awaitingPayment: number;
};

export function productionPlan(orders: Order[], day: DayKey): MealPlan[] {
  const plans = new Map<string, MealPlan>();
  for (const { order, delivery } of stopsOn(orders, day)) {
    for (const line of delivery.lines) {
      const meal = mealById(line.mealId);
      if (!meal) continue;
      const size = meal.sizes.find((s) => s.id === line.sel.sizeId) ?? meal.sizes[0];
      let plan = plans.get(meal.id);
      if (!plan) {
        plan = {
          meal,
          qty: 0,
          lunch: 0,
          dinner: 0,
          sizes: meal.sizes.map((s) => ({ sizeId: s.id, label: s.label, qty: 0, lunch: 0, dinner: 0 })),
          yieldTotal: { unit: size.yield.unit, amount: 0 },
          proteins: [],
          swallows: [],
          awaitingPayment: 0,
        };
        plans.set(meal.id, plan);
      }
      // Unpaid transfers are shown as "awaiting payment" but never added to what gets cooked.
      if (!isPaid(order)) {
        plan.awaitingPayment += line.qty;
        continue;
      }
      const w: DeliveryWindowId = delivery.window;
      plan.qty += line.qty;
      plan[w] += line.qty;
      const sl = plan.sizes.find((s) => s.sizeId === size.id)!;
      sl.qty += line.qty;
      sl[w] += line.qty;
      plan.yieldTotal.amount += size.yield.amount * line.qty;
      for (const pid of line.sel.proteinIds) bump(plan.proteins, PROTEINS.find((p) => p.id === pid)?.label ?? pid, line.qty);
      if (size.includesSwallow && line.sel.swallowId)
        bump(plan.swallows, SWALLOWS.find((s) => s.id === line.sel.swallowId)?.label ?? line.sel.swallowId, line.qty);
    }
  }
  return [...plans.values()]
    .map((p) => ({
      ...p,
      sizes: p.sizes.filter((s) => s.qty > 0),
      proteins: p.proteins.sort((a, b) => b.qty - a.qty),
      swallows: p.swallows.sort((a, b) => b.qty - a.qty),
    }))
    .sort((a, b) => b.qty - a.qty);
}

function bump(list: { label: string; qty: number }[], label: string, qty: number) {
  const found = list.find((x) => x.label === label);
  if (found) found.qty += qty;
  else list.push({ label, qty });
}

export function formatYield(y: { unit: YieldUnit; amount: number }) {
  const n = Math.round(y.amount * 10) / 10;
  if (y.unit === "L") return `${n.toLocaleString()} L`;
  const word = { plates: "plate", pieces: "piece", bottles: "bottle" }[y.unit];
  return `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
