"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BUSINESS, type DeliveryWindowId } from "./config";
import { type DayKey, isOrderable } from "./dates";
import { describeSelection, mealById, portionsLeft, type Selection, unitPrice } from "./menu";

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
};

export type Order = {
  id: string;
  createdAt: number;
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
};

const STORAGE_KEY = "dk-state-v1";

/* ───────────── Helpers ───────────── */

export function cartKey(mealId: string, day: DayKey, sel: Selection) {
  return [mealId, day, sel.sizeId, [...sel.proteinIds].sort().join("+"), sel.swallowId ?? ""].join("|");
}

/** Why a cart line can't be checked out right now, if anything. */
export function lineProblem(item: CartItem, now: number): string | null {
  if (!mealById(item.mealId)) return "No longer on the menu";
  if (!isOrderable(item.day, now)) return "Ordering for this day has closed";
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
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(INITIAL);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setState({ ...INITIAL, ...JSON.parse(raw) });
    } catch {
      /* private mode or corrupt data: start fresh */
    }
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

  /** Cancels one day's delivery; paid money for it goes back to the wallet. */
  const cancelDelivery = useCallback(
    (orderId: string, day: DayKey) => {
      const order = state.orders.find((o) => o.id === orderId);
      const delivery = order?.deliveries.find((d) => d.day === day);
      if (!order || !delivery || delivery.cancelled) return 0;
      const amount =
        order.payment.status === "paid" ? delivery.fee + delivery.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0) : 0;
      setState((s) => ({
        ...s,
        wallet: s.wallet + amount,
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
    }),
    [state, hydrated, addToCart, setQty, removeItem, setAddress, fundWallet, placeOrder, cancelDelivery],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const s = useContext(StoreContext);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
