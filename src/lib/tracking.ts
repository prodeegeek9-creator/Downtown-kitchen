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
  /** Timestamp each stage was (or will be) reached. */
  times: (number | null)[];
  editable: boolean;
  awaitingPayment: boolean;
};

/**
 * Demo status derived from the clock. In production this comes from the
 * kitchen/delivery modules in the admin dashboard.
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
  if (d.cancelled) return { stage: -1, times, editable: false, awaitingPayment };
  let stage = 0;
  for (let i = 1; i < times.length; i++) if (now >= times[i]) stage = i;
  return { stage, times, editable: isOrderable(d.day, now), awaitingPayment };
}

export function orderIsUpcoming(order: Order, now: number) {
  const today = dayKeyOf(now);
  return order.deliveries.some((d) => !d.cancelled && d.day >= today && deliveryStatus(order, d, now).stage < 4);
}
