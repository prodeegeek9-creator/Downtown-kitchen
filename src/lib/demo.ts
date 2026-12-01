import { BUSINESS, type DeliveryWindowId } from "./config";
import { type DayKey, addDays, cutoffFor, dayKeyOf, isDeliveryDay } from "./dates";
import { PROTEINS, SWALLOWS, describeSelection, mealById, scheduledIds, unitPrice, type Selection } from "./menu";
import type { Customer, Order, PaymentMethod } from "./store";

/**
 * Deterministic demo orders so the admin screens have realistic volume
 * before a backend exists. Seeded once per browser; "Reset demo data" in
 * the admin regenerates them.
 */

const FIRST = ["Adaeze", "Tunde", "Chioma", "Emeka", "Funmi", "Ibrahim", "Ngozi", "Segun", "Aisha", "Kelechi", "Bisi", "Uche", "Yemi", "Zainab", "Obinna", "Tolu", "Amaka", "Femi", "Halima", "Chidi"];
const LAST = ["Okafor", "Adeyemi", "Balogun", "Eze", "Bello", "Nwosu", "Oyelaran", "Abubakar", "Okoro", "Lawal", "Obi", "Adebayo"];
const AREAS = [
  { area: "Lekki Phase 1", street: "Admiralty Way" },
  { area: "Victoria Island", street: "Adeola Odeku St" },
  { area: "Ikoyi", street: "Bourdillon Rd" },
  { area: "Yaba", street: "Herbert Macaulay Way" },
  { area: "Surulere", street: "Adeniran Ogunsanya St" },
  { area: "Ikeja GRA", street: "Isaac John St" },
  { area: "Ajah", street: "Addo Rd" },
  { area: "Oniru", street: "Palace Rd" },
];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_CUSTOMERS: (Customer & { line: string })[] = Array.from({ length: 40 }, (_, i) => {
  const r = rng(i * 7919 + 13);
  const place = AREAS[Math.floor(r() * AREAS.length)];
  return {
    id: `c${100 + i}`,
    name: `${FIRST[i % FIRST.length]} ${LAST[(i * 5) % LAST.length]}`,
    phone: `+234 80${Math.floor(10000000 + r() * 89999999)}`,
    area: place.area,
    line: `${Math.floor(2 + r() * 40)} ${place.street}, ${place.area}`,
  };
});

const pick = <T,>(r: () => number, arr: readonly T[]) => arr[Math.floor(r() * arr.length)];

export function generateDemoOrders(now: number, firstSeq: number, limit = 420): Order[] {
  const today = dayKeyOf(now);
  const r = rng(Number(today.replace(/-/g, "")));
  const drafts: Omit<Order, "id">[] = [];

  for (let offset = -16; offset <= 6; offset++) {
    const day = addDays(today, offset);
    if (!isDeliveryDay(day)) continue;
    const menu = scheduledIds(day);
    if (!menu.length) continue;

    // Past days are full; future days are still filling up.
    const base = offset <= 1 ? 22 + Math.floor(r() * 14) : Math.max(3, 18 - offset * 4 + Math.floor(r() * 4));
    for (let n = 0; n < base; n++) {
      const cust = pick(r, DEMO_CUSTOMERS);
      const lines = Array.from({ length: 1 + Math.floor(r() * r() * 3) }, () => {
        const meal = mealById(pick(r, menu))!;
        const sizeRoll = r();
        const size = sizeRoll < 0.6 ? meal.sizes[0] : sizeRoll < 0.85 ? meal.sizes[1] ?? meal.sizes[0] : pick(r, meal.sizes);
        const allowed = PROTEINS.filter((p) => meal.proteins.includes(p.id));
        const sel: Selection = {
          sizeId: size.id,
          proteinIds: allowed.length && r() < 0.7 ? [pick(r, allowed).id] : [],
          swallowId: size.includesSwallow ? pick(r, SWALLOWS).id : undefined,
        };
        return {
          mealId: meal.id,
          name: meal.name,
          detail: describeSelection(meal, sel),
          sel,
          qty: r() < 0.8 ? 1 : 2,
          unitPrice: unitPrice(meal, sel),
        };
      });

      const window: DeliveryWindowId = r() < 0.6 ? "lunch" : "dinner";
      const cut = cutoffFor(day);
      // Placed sometime in the 3 days before cutoff, never in the future.
      const latest = Math.min(cut, now) - 60_000;
      const createdAt = latest - Math.floor(r() * 3 * 86_400_000);
      const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
      const total = subtotal + BUSINESS.deliveryFee;
      const mRoll = r();
      const method: PaymentMethod = mRoll < 0.45 ? "wallet" : mRoll < 0.85 ? "card" : "transfer";
      const awaiting = method === "transfer" && offset >= 1 && r() < 0.5;
      const cancelled = r() < 0.04;

      drafts.push({
        createdAt,
        customer: { id: cust.id, name: cust.name, phone: cust.phone, area: cust.area },
        address: { id: "home", label: cust.area, line: cust.line, icon: "home" },
        deliveries: [{ day, window, lines, fee: BUSINESS.deliveryFee, cancelled }],
        subtotal,
        fees: BUSINESS.deliveryFee,
        total,
        payment: {
          method,
          fromWallet: method === "wallet" ? total : 0,
          fromCard: method === "card" ? total : 0,
          fromTransfer: method === "transfer" ? total : 0,
          status: awaiting ? "awaiting_transfer" : "paid",
        },
        refunded: cancelled && !awaiting ? total : 0,
      });
    }
  }

  return drafts
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-limit)
    .map((d, i) => ({ ...d, id: `DK-${firstSeq + i}` }));
}
