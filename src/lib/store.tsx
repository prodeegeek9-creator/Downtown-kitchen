"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BUSINESS, type DeliveryWindowId } from "./config";
import { type DayKey, isOrderable } from "./dates";
import { generateDemoOrders } from "./demo";
import {
  EMPTY_OVERRIDES,
  type MenuOverrides,
  describeSelection,
  mealById,
  portionsLeft,
  scheduledIds,
  type Selection,
  setMenuOverrides,
  unitPrice,
} from "./menu";

/* ───────────── Clock ───────────── */

const NowContext = createContext<number>(0);

/** Server passes its render time so the first client render matches; then we tick. */
export function NowProvider({ initialNow, children }: { initialNow: number; children: ReactNode }) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return <NowContext.Provider value={now}>{children}</NowContext.Provider>;
}

export const useNow = () => useContext(NowContext);

/* ───────────── Types ───────────── */

export type CartItem = {
  key: string;
  mealId: string;
  day: DayKey;
  sel: Selection;
  qty: number;
};

export type Address = { id: string; label: string; line: string; icon: "home" | "office" };

export type PaymentMethod = "wallet" | "card" | "transfer";

export type OrderLine = { mealId: string; name: string; detail: string; sel: Selection; qty: number; unitPrice: number };

export type Delivery = {
  day: DayKey;
  window: DeliveryWindowId;
  lines: OrderLine[];
  fee: number;
  cancelled?: boolean;
  /** Stage set by the kitchen/dispatch team; otherwise derived from the clock. */
  stage?: number;
  delayed?: boolean;
};

export type Customer = { id: string; name: string; phone: string; area: string };

/** The signed-in customer in this demo. */
export const ME: Customer = { id: "me", name: "Oluwafemi Peters", phone: "+234 803 123 4567", area: "Lekki Phase 1" };

export type PrepStatus = "todo" | "cooking" | "ready";

export type Order = {
  id: string;
  createdAt: number;
  customer: Customer;
  address: Address;
  deliveries: Delivery[];
  subtotal: number;
  fees: number;
  total: number;
  payment: {
    method: PaymentMethod;
    fromWallet: number;
    fromCard: number;
    fromTransfer: number;
    status: "paid" | "awaiting_transfer";
  };
  refunded: number;
};

type State = {
  cart: CartItem[];
  wallet: number;
  orders: Order[];
  addresses: Address[];
  addressId: string;
  orderSeq: number;
  /** Admin: menu schedule, stock and price overrides. */
  menu: MenuOverrides;
  /** Admin: kitchen prep status, keyed "day:mealId". */
  prep: Record<string, PrepStatus>;
  demoSeeded: boolean;
};

const INITIAL: State = {
  cart: [],
  wallet: 12500,
  orders: [],
  addresses: [
    { id: "home", label: "Home", line: "14 Admiralty Way, Lekki Phase 1", icon: "home" },
    { id: "office", label: "Office", line: "Plot 5, Adeola Odeku St, Victoria Island", icon: "office" },
  ],
  addressId: "home",
  orderSeq: 10428,
  menu: EMPTY_OVERRIDES,
  prep: {},
  demoSeeded: false,
};

const STORAGE_KEY = "dk-state-v1";

function withDemo(s: State, now: number): State {
  const mine = s.orders.filter((o) => o.customer.id === ME.id);
  const demo = generateDemoOrders(now, 10001);
  const lastDemo = demo.length ? Number(demo[demo.length - 1].id.slice(3)) : 10000;
  return { ...s, orders: [...mine, ...demo], orderSeq: Math.max(s.orderSeq, lastDemo + 1), demoSeeded: true };
}

/* ───────────── Helpers ───────────── */

export function cartKey(mealId: string, day: DayKey, sel: Selection) {
  return [mealId, day, sel.sizeId, [...sel.proteinIds].sort().join("+"), sel.swallowId ?? ""].join("|");
}

/** Why a cart line can't be checked out right now, if anything. */
export function lineProblem(item: CartItem, now: number): string | null {
  if (!mealById(item.mealId)) return "No longer on the menu";
  if (!isOrderable(item.day, now)) return "Ordering for this day has closed";
  if (!scheduledIds(item.day).includes(item.mealId)) return "No longer on this day's menu";
  const left = portionsLeft(item.day, item.mealId);
  if (left === 0) return "Sold out";
  if (item.qty > left) return `Only ${left} left`;
  return null;
}

export function linePrice(item: CartItem) {
  const meal = mealById(item.mealId);
  return meal ? unitPrice(meal, item.sel) : 0;
}

export function groupByDay<T extends { day: DayKey }>(items: T[]) {
  const map = new Map<DayKey, T[]>();
  for (const it of [...items].sort((a, b) => a.day.localeCompare(b.day))) {
    map.set(it.day, [...(map.get(it.day) ?? []), it]);
  }
  return [...map.entries()].map(([day, items]) => ({ day, items }));
}

export function cartTotals(cart: CartItem[]) {
  const subtotal = cart.reduce((s, i) => s + linePrice(i) * i.qty, 0);
  const days = new Set(cart.map((i) => i.day)).size;
  const fees = days * BUSINESS.deliveryFee;
  return { subtotal, fees, days, total: subtotal + fees, count: cart.reduce((s, i) => s + i.qty, 0) };
}

/* ───────────── Store ───────────── */

type PlaceOrderInput = {
  windows: Record<DayKey, DeliveryWindowId>;
  method: PaymentMethod;
  /** Use wallet balance first and pay the rest by card. */
  splitWithCard: boolean;
};

type Store = State & {
  hydrated: boolean;
  address: Address;
  addToCart: (mealId: string, day: DayKey, sel: Selection, qty: number) => void;
  setQty: (key: string, qty: number) => void;
  removeItem: (key: string) => void;
  setAddress: (id: string) => void;
  fundWallet: (amount: number) => void;
  placeOrder: (input: PlaceOrderInput) => Order;
  cancelDelivery: (orderId: string, day: DayKey) => number;
  /* Admin */
  setDeliveryStage: (orderId: string, day: DayKey, stage: number) => void;
  setDelayed: (orderId: string, day: DayKey, delayed: boolean) => void;
  confirmTransfer: (orderId: string) => void;
  setMealOnDay: (day: DayKey, mealId: string, on: boolean) => void;
  setStock: (day: DayKey, mealId: string, portions: number | null) => void;
  setPrice: (mealId: string, sizeId: string, price: number | null) => void;
  setPrep: (day: DayKey, mealId: string, status: PrepStatus) => void;
  resetDemo: () => void;
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(INITIAL);
  const [hydrated, setHydrated] = useState(false);

  // Menu reads go through module-level overrides; keep them in sync each render.
  setMenuOverrides(state.menu);

  useEffect(() => {
    let loaded = INITIAL;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<State>;
        loaded = {
          ...INITIAL,
          ...parsed,
          menu: { ...EMPTY_OVERRIDES, ...parsed.menu },
          // Orders saved before customers existed belong to the signed-in user.
          orders: (parsed.orders ?? []).map((o) => ({ ...o, customer: o.customer ?? ME })),
        };
      }
    } catch {
      /* private mode or corrupt data: start fresh */
    }
    setMenuOverrides(loaded.menu);
    setState(loaded.demoSeeded ? loaded : withDemo(loaded, Date.now()));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable */
    }
  }, [state, hydrated]);

  const addToCart = useCallback((mealId: string, day: DayKey, sel: Selection, qty: number) => {
    const key = cartKey(mealId, day, sel);
    setState((s) => {
      const existing = s.cart.find((i) => i.key === key);
      const cart = existing
        ? s.cart.map((i) => (i.key === key ? { ...i, qty: i.qty + qty } : i))
        : [...s.cart, { key, mealId, day, sel, qty }];
      return { ...s, cart };
    });
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setState((s) => ({
      ...s,
      cart: qty <= 0 ? s.cart.filter((i) => i.key !== key) : s.cart.map((i) => (i.key === key ? { ...i, qty } : i)),
    }));
  }, []);

  const removeItem = useCallback((key: string) => {
    setState((s) => ({ ...s, cart: s.cart.filter((i) => i.key !== key) }));
  }, []);

  const setAddress = useCallback((id: string) => setState((s) => ({ ...s, addressId: id })), []);

  const fundWallet = useCallback((amount: number) => setState((s) => ({ ...s, wallet: s.wallet + amount })), []);

  const placeOrder = useCallback(
    (input: PlaceOrderInput): Order => {
      const { subtotal, fees, total } = cartTotals(state.cart);
      const address = state.addresses.find((a) => a.id === state.addressId) ?? state.addresses[0];

      let fromWallet = 0;
      let fromCard = 0;
      let fromTransfer = 0;
      if (input.method === "wallet") {
        fromWallet = Math.min(state.wallet, total);
        if (fromWallet < total) {
          if (!input.splitWithCard) throw new Error("Insufficient wallet balance");
          fromCard = total - fromWallet;
        }
      } else if (input.method === "card") fromCard = total;
      else fromTransfer = total;

      const order: Order = {
        id: `DK-${state.orderSeq}`,
        createdAt: Date.now(),
        customer: ME,
        address,
        deliveries: groupByDay(state.cart).map(({ day, items }) => ({
          day,
          window: input.windows[day] ?? "lunch",
          fee: BUSINESS.deliveryFee,
          lines: items.map((i) => {
            const meal = mealById(i.mealId)!;
            return { mealId: i.mealId, name: meal.name, detail: describeSelection(meal, i.sel), sel: i.sel, qty: i.qty, unitPrice: linePrice(i) };
          }),
        })),
        subtotal,
        fees,
        total,
        payment: {
          method: input.method,
          fromWallet,
          fromCard,
          fromTransfer,
          status: input.method === "transfer" ? "awaiting_transfer" : "paid",
        },
        refunded: 0,
      };

      setState((s) => ({
        ...s,
        cart: [],
        wallet: s.wallet - fromWallet,
        orders: [order, ...s.orders],
        orderSeq: s.orderSeq + 1,
      }));
      return order;
    },
    [state],
  );

  /** Cancels one day's delivery; paid money for it goes back to the customer's wallet. */
  const cancelDelivery = useCallback(
    (orderId: string, day: DayKey) => {
      const order = state.orders.find((o) => o.id === orderId);
      const delivery = order?.deliveries.find((d) => d.day === day);
      if (!order || !delivery || delivery.cancelled) return 0;
      const amount =
        order.payment.status === "paid" ? delivery.fee + delivery.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0) : 0;
      setState((s) => ({
        ...s,
        wallet: order.customer.id === ME.id ? s.wallet + amount : s.wallet,
        orders: s.orders.map((o) =>
          o.id !== orderId
            ? o
            : {
                ...o,
                refunded: o.refunded + amount,
                deliveries: o.deliveries.map((d) => (d.day === day ? { ...d, cancelled: true } : d)),
              },
        ),
      }));
      return amount;
    },
    [state.orders],
  );

  /* ───── Admin actions ───── */

  const patchDelivery = useCallback((orderId: string, day: DayKey, patch: Partial<Delivery>) => {
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) =>
        o.id !== orderId ? o : { ...o, deliveries: o.deliveries.map((d) => (d.day === day ? { ...d, ...patch } : d)) },
      ),
    }));
  }, []);

  const setDeliveryStage = useCallback(
    (orderId: string, day: DayKey, stage: number) => patchDelivery(orderId, day, { stage, delayed: false }),
    [patchDelivery],
  );
  const setDelayed = useCallback(
    (orderId: string, day: DayKey, delayed: boolean) => patchDelivery(orderId, day, { delayed }),
    [patchDelivery],
  );

  const confirmTransfer = useCallback((orderId: string) => {
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) => (o.id === orderId ? { ...o, payment: { ...o.payment, status: "paid" } } : o)),
    }));
  }, []);

  const setMealOnDay = useCallback((day: DayKey, mealId: string, on: boolean) => {
    setState((s) => {
      setMenuOverrides(s.menu);
      const current = scheduledIds(day);
      const next = on ? [...new Set([...current, mealId])] : current.filter((id) => id !== mealId);
      return { ...s, menu: { ...s.menu, schedule: { ...s.menu.schedule, [day]: next } } };
    });
  }, []);

  const setStock = useCallback((day: DayKey, mealId: string, portions: number | null) => {
    setState((s) => {
      const stock = { ...s.menu.stock };
      if (portions === null) delete stock[`${day}:${mealId}`];
      else stock[`${day}:${mealId}`] = Math.max(0, Math.round(portions));
      return { ...s, menu: { ...s.menu, stock } };
    });
  }, []);

  const setPrice = useCallback((mealId: string, sizeId: string, price: number | null) => {
    setState((s) => {
      const prices = { ...s.menu.prices };
      if (price === null) delete prices[`${mealId}:${sizeId}`];
      else prices[`${mealId}:${sizeId}`] = Math.max(0, Math.round(price));
      return { ...s, menu: { ...s.menu, prices } };
    });
  }, []);

  const setPrep = useCallback((day: DayKey, mealId: string, status: PrepStatus) => {
    setState((s) => ({ ...s, prep: { ...s.prep, [`${day}:${mealId}`]: status } }));
  }, []);

  const resetDemo = useCallback(() => {
    setState((s) => withDemo({ ...s, menu: EMPTY_OVERRIDES, prep: {} }, Date.now()));
  }, []);

  const value = useMemo<Store>(
    () => ({
      ...state,
      hydrated,
      address: state.addresses.find((a) => a.id === state.addressId) ?? state.addresses[0],
      addToCart,
      setQty,
      removeItem,
      setAddress,
      fundWallet,
      placeOrder,
      cancelDelivery,
      setDeliveryStage,
      setDelayed,
      confirmTransfer,
      setMealOnDay,
      setStock,
      setPrice,
      setPrep,
      resetDemo,
    }),
    [
      state,
      hydrated,
      addToCart,
      setQty,
      removeItem,
      setAddress,
      fundWallet,
      placeOrder,
      cancelDelivery,
      setDeliveryStage,
      setDelayed,
      confirmTransfer,
      setMealOnDay,
      setStock,
      setPrice,
      setPrep,
      resetDemo,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const s = useContext(StoreContext);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
