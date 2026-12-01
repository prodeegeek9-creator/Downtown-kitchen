import { DELIVERY_WINDOWS } from "./config";
import { cutoffFor, dayKeyOf, isOrderable } from "./dates";
import type { Delivery, Order } from "./store";

export const STAGES = ["Order placed", "Locked in", "Preparing", "Out for delivery", "Delivered"] as const;

const OFFSET_MS = 3600_000; // WAT

function atHour(day: string, hour: number) {
  return Date.parse(`${day}T00:00:00Z`) - OFFSET_MS + hour * 3600_000;
}

export type DeliveryStatus = {
  stage: number; // index into STAGES, -1 = cancelled
  delayed: boolean;
  /** Timestamp each stage was (or will be) reached. */
  times: (number | null)[];
  editable: boolean;
  awaitingPayment: boolean;
  /** Unpaid transfer whose payment deadline passed: released, won't be cooked. */
  expired: boolean;
};

/**
 * Stage set by the admin team when present; otherwise a clock-based estimate
 * (so demo data moves along on its own). Stages never go backwards.
 */
export function deliveryStatus(order: Order, d: Delivery, now: number): DeliveryStatus {
  const win = DELIVERY_WINDOWS.find((w) => w.id === d.window) ?? DELIVERY_WINDOWS[0];
  const times = [
    order.createdAt,
    cutoffFor(d.day),
    atHour(d.day, win.startHour - 3),
    atHour(d.day, win.startHour),
    atHour(d.day, win.endHour) - 30 * 60_000,
  ];
  const awaitingPayment = order.payment.status === "awaiting_transfer";
  const expired = awaitingPayment && order.payment.dueAt !== null && now >= order.payment.dueAt;
  if (d.cancelled || expired) return { stage: -1, delayed: false, times, editable: false, awaitingPayment, expired };
  // Unpaid orders don't move along the timeline until the transfer is confirmed.
  if (awaitingPayment) return { stage: 0, delayed: false, times, editable: isOrderable(d.day, now), awaitingPayment, expired };
  let clock = 0;
  for (let i = 1; i < times.length; i++) if (now >= times[i]) clock = i;
  // A delay freezes progress where the team left it; otherwise never fall behind the clock.
  const stage = d.delayed ? (d.stage ?? Math.min(clock, 2)) : Math.max(d.stage ?? 0, clock);
  return { stage, delayed: !!d.delayed && stage < 4, times, editable: isOrderable(d.day, now), awaitingPayment, expired };
}

export function orderIsUpcoming(order: Order, now: number) {
  const today = dayKeyOf(now);
  return order.deliveries.some((d) => !d.cancelled && d.day >= today && deliveryStatus(order, d, now).stage < 4);
}
