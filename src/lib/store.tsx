"use client";

import type { RealtimeChannel, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { type Catalog, loadCatalog } from "./catalog";
import { BUSINESS, type DeliveryWindowId } from "./config";
import { type DayKey, isOrderable } from "./dates";
import { friendlyError } from "./errors";
import { mealById, portionsLeft, scheduledIds, type Selection, setCatalog, unitPrice } from "./menu";
import { supabase } from "./supabase";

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

export type CartItem = { key: string; mealId: string; day: DayKey; sel: Selection; qty: number };

export type Address = { id: string; label: string; line: string; area: string; icon: "home" | "office" };

export type PaymentMethod = "wallet" | "card" | "transfer";

export type OrderLine = { mealId: string; name: string; detail: string; sel: Selection; qty: number; unitPrice: number };

export type Delivery = {
  id: number;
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
    /** Bank transfers: pay by this time or the order is released (epoch ms). */
    dueAt: number | null;
  };
  refunded: number;
};

export type Profile = { id: string; fullName: string; phone: string; role: "customer" | "staff" | "admin" };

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

/* ───────────── DB → UI mapping ───────────── */

const ORDER_SELECT =
  "id,created_at,user_id,address,subtotal,fees,total,payment_method,from_wallet,from_card,from_transfer,payment_status,payment_due_at,refunded," +
  "profiles(full_name,phone)," +
  "deliveries(id,day,window,fee,stage,delayed,cancelled_at,order_lines(meal_id,name,detail,selection,qty,unit_price))";

type OrderRow = {
  id: string;
  created_at: string;
  user_id: string;
  address: { id: string; label: string; line: string; area: string; kind: "home" | "office" };
  subtotal: number;
  fees: number;
  total: number;
  payment_method: PaymentMethod;
  from_wallet: number;
  from_card: number;
  from_transfer: number;
  payment_status: "paid" | "awaiting_transfer";
  payment_due_at: string | null;
  refunded: number;
  profiles: { full_name: string; phone: string | null } | null;
  deliveries: {
    id: number;
    day: string;
    window: DeliveryWindowId;
    fee: number;
    stage: number | null;
    delayed: boolean;
    cancelled_at: string | null;
    order_lines: { meal_id: string; name: string; detail: string; selection: Selection; qty: number; unit_price: number }[];
  }[];
};

function toOrder(r: OrderRow): Order {
  const phone = r.profiles?.phone ? `+${r.profiles.phone.replace(/^\+/, "")}` : "";
  return {
    id: r.id,
    createdAt: Date.parse(r.created_at),
    customer: { id: r.user_id, name: r.profiles?.full_name || phone || "Customer", phone, area: r.address.area || r.address.label },
    address: { id: r.address.id, label: r.address.label, line: r.address.line, area: r.address.area, icon: r.address.kind },
    deliveries: [...r.deliveries]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((d) => ({
        id: d.id,
        day: d.day,
        window: d.window,
        fee: d.fee,
        stage: d.stage ?? undefined,
        delayed: d.delayed,
        cancelled: !!d.cancelled_at,
        lines: d.order_lines.map((l) => ({
          mealId: l.meal_id,
          name: l.name,
          detail: l.detail,
          sel: { sizeId: l.selection.sizeId, proteinIds: l.selection.proteinIds ?? [], swallowId: l.selection.swallowId },
          qty: l.qty,
          unitPrice: l.unit_price,
        })),
      })),
    subtotal: r.subtotal,
    fees: r.fees,
    total: r.total,
    payment: {
      method: r.payment_method,
      fromWallet: r.from_wallet,
      fromCard: r.from_card,
      fromTransfer: r.from_transfer,
      status: r.payment_status,
      dueAt: r.payment_due_at ? Date.parse(r.payment_due_at) : null,
    },
    refunded: r.refunded,
  };
}

/** Throw a friendly Error for a Supabase response error. */
function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(friendlyError(res.error));
  return res.data;
}

/* ───────────── Store ───────────── */

type PlaceOrderInput = {
  windows: Record<DayKey, DeliveryWindowId>;
  method: PaymentMethod;
  /** Use wallet balance first and pay the rest by card. */
  splitWithCard: boolean;
  /** One UUID per checkout attempt: a retried submit returns the same order instead of a duplicate. */
  clientRef: string;
};

type NewAddress = { label: string; line: string; area: string; icon: "home" | "office" };

type Store = {
  /* session */
  authReady: boolean;
  user: User | null;
  profile: Profile | null;
  isStaff: boolean;
  /** Update display name and/or contact phone (E.164, e.g. +2348031234567). */
  updateProfile: (changes: { fullName?: string; phone?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  /* catalog */
  catalog: Catalog;
  refreshCatalog: () => Promise<void>;
  /* cart (this device) */
  hydrated: boolean;
  cart: CartItem[];
  addToCart: (mealId: string, day: DayKey, sel: Selection, qty: number) => void;
  setQty: (key: string, qty: number) => void;
  removeItem: (key: string) => void;
  /* customer */
  wallet: number;
  addresses: Address[];
  address: Address | null;
  setAddress: (id: string) => void;
  addAddress: (a: NewAddress) => Promise<Address>;
  orders: Order[];
  placeOrder: (input: PlaceOrderInput) => Promise<string>;
  cancelDelivery: (orderId: string, day: DayKey) => Promise<number>;
  fundWallet: (amount: number) => Promise<void>;
  /* admin */
  adminReady: boolean;
  adminOrders: Order[];
  prep: Record<string, PrepStatus>;
  setDeliveryStage: (orderId: string, day: DayKey, stage: number) => Promise<void>;
  setDelayed: (orderId: string, day: DayKey, delayed: boolean) => Promise<void>;
  confirmTransfer: (orderId: string) => Promise<void>;
  dispatchWindow: (day: DayKey, window: DeliveryWindowId) => Promise<number>;
  setMealOnDay: (day: DayKey, mealId: string, on: boolean) => Promise<void>;
  setStock: (day: DayKey, mealId: string, portionsLeft: number | null) => Promise<void>;
  setPrice: (mealId: string, sizeId: string, price: number) => Promise<void>;
  setFeatured: (mealId: string, featured: boolean) => Promise<void>;
  setPrep: (day: DayKey, mealId: string, status: PrepStatus) => Promise<void>;
};

const StoreContext = createContext<Store | null>(null);
const LOCAL_KEY = "dk-local-v2"; // cart + chosen address, per device

export function StoreProvider({ initialCatalog, children }: { initialCatalog: Catalog; children: ReactNode }) {
  const [catalog, setCatalogState] = useState<Catalog>(initialCatalog);
  // Synchronous menu accessors read from the module catalog; keep it current every render.
  setCatalog(catalog);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [localReady, setLocalReady] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [customerReady, setCustomerReady] = useState(false);
  const [wallet, setWallet] = useState(0);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [adminReady, setAdminReady] = useState(false);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [prep, setPrepState] = useState<Record<string, PrepStatus>>({});

  const isStaff = profile?.role === "staff" || profile?.role === "admin";
  const uid = user?.id ?? null;

  /* ── device-local cart ── */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { cart?: CartItem[]; addressId?: string | null };
        setCart(saved.cart ?? []);
        setAddressId(saved.addressId ?? null);
      }
    } catch {
      /* private mode or corrupt data */
    }
    setLocalReady(true);
  }, []);
  useEffect(() => {
    if (!localReady) return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({ cart, addressId }));
    } catch {
      /* storage unavailable */
    }
  }, [cart, addressId, localReady]);

  /* ── auth session ── */
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  /* ── loaders ── */
  const refreshCatalog = useCallback(async () => {
    try {
      setCatalogState(await loadCatalog(supabase(), Date.now()));
    } catch {
      /* keep showing the last good menu */
    }
  }, []);

  const loadCustomer = useCallback(async (id: string) => {
    const sb = supabase();
    const [p, a, o, w] = await Promise.all([
      sb.from("profiles").select("id,full_name,phone,role").eq("id", id).maybeSingle(),
      sb.from("addresses").select("id,label,line,area,kind").eq("user_id", id).order("created_at"),
      sb.from("orders").select(ORDER_SELECT).eq("user_id", id).order("created_at", { ascending: false }).limit(100),
      sb.rpc("wallet_balance"),
    ]);
    if (p.data)
      setProfile({ id: p.data.id, fullName: p.data.full_name, phone: p.data.phone ?? "", role: p.data.role });
    setAddresses(
      ((a.data ?? []) as { id: string; label: string; line: string; area: string; kind: "home" | "office" }[]).map((r) => ({
        id: r.id,
        label: r.label,
        line: r.line,
        area: r.area,
        icon: r.kind,
      })),
    );
    setOrders(((o.data ?? []) as unknown as OrderRow[]).map(toOrder));
    setWallet(typeof w.data === "number" ? w.data : 0);
    setCustomerReady(true);
  }, []);

  const loadAdmin = useCallback(async () => {
    const sb = supabase();
    const since = new Date(Date.now() - 40 * 86_400_000).toISOString();
    const [o, p] = await Promise.all([
      sb.from("orders").select(ORDER_SELECT).gte("created_at", since).order("created_at", { ascending: false }).limit(3000),
      sb.from("prep").select("day,meal_id,status").gte("day", since.slice(0, 10)),
    ]);
    setAdminOrders(((o.data ?? []) as unknown as OrderRow[]).map(toOrder));
    const map: Record<string, PrepStatus> = {};
    for (const r of (p.data ?? []) as { day: string; meal_id: string; status: PrepStatus }[]) map[`${r.day}:${r.meal_id}`] = r.status;
    setPrepState(map);
    setAdminReady(true);
  }, []);

  // Load (or clear) personal data when the signed-in user changes.
  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setProfile(null);
      setAddresses([]);
      setOrders([]);
      setWallet(0);
      setAdminOrders([]);
      setAdminReady(false);
      setCustomerReady(true);
      return;
    }
    setCustomerReady(false);
    loadCustomer(uid);
  }, [authReady, uid, loadCustomer]);

  useEffect(() => {
    if (isStaff) loadAdmin();
  }, [isStaff, loadAdmin]);

  // Pick a default delivery address once addresses are known.
  useEffect(() => {
    if (addresses.length && !addresses.some((a) => a.id === addressId)) setAddressId(addresses[0].id);
  }, [addresses, addressId]);

  /* ── live updates: Realtime for my rows (RLS-filtered) + periodic menu refresh ── */
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      refreshCatalog();
      if (uid) loadCustomer(uid);
      if (isStaff) loadAdmin();
    }, 400);
  }, [uid, isStaff, refreshCatalog, loadCustomer, loadAdmin]);

  // If the server couldn't load the menu (e.g. a blip reaching Supabase), retry from the browser.
  useEffect(() => {
    if (initialCatalog.loadedAt === 0) refreshCatalog();
  }, [initialCatalog.loadedAt, refreshCatalog]);

  useEffect(() => {
    const sb = supabase();
    let channel: RealtimeChannel | null = sb.channel(`dk-${uid ?? "anon"}`);
    for (const table of ["orders", "deliveries", "wallet_transactions", "menu_days", "meal_sizes", "prep"])
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, scheduleRefresh);
    channel.subscribe();
    const poll = setInterval(refreshCatalog, 60_000);
    return () => {
      clearInterval(poll);
      if (channel) sb.removeChannel(channel);
    };
  }, [uid, scheduleRefresh, refreshCatalog]);

  /* ── cart actions ── */
  const addToCart = useCallback((mealId: string, day: DayKey, sel: Selection, qty: number) => {
    const key = cartKey(mealId, day, sel);
    setCart((c) => {
      const existing = c.find((i) => i.key === key);
      return existing ? c.map((i) => (i.key === key ? { ...i, qty: i.qty + qty } : i)) : [...c, { key, mealId, day, sel, qty }];
    });
  }, []);
  const setQty = useCallback((key: string, qty: number) => {
    setCart((c) => (qty <= 0 ? c.filter((i) => i.key !== key) : c.map((i) => (i.key === key ? { ...i, qty } : i))));
  }, []);
  const removeItem = useCallback((key: string) => setCart((c) => c.filter((i) => i.key !== key)), []);

  /* ── customer actions ── */
  const updateProfile = useCallback(
    async (changes: { fullName?: string; phone?: string }) => {
      if (!uid) throw new Error("Please sign in first.");
      const patch: Record<string, string> = {};
      if (changes.fullName !== undefined) patch.full_name = changes.fullName.trim().slice(0, 80);
      if (changes.phone !== undefined) patch.phone = changes.phone.replace(/\D/g, "");
      check(await supabase().from("profiles").update(patch).eq("id", uid));
      await loadCustomer(uid);
    },
    [uid, loadCustomer],
  );

  const addAddress = useCallback(
    async (a: NewAddress): Promise<Address> => {
      if (!uid) throw new Error("Please sign in first.");
      const row = check(
        await supabase()
          .from("addresses")
          .insert({ label: a.label.trim(), line: a.line.trim(), area: a.area.trim(), kind: a.icon })
          .select("id,label,line,area,kind")
          .single(),
      ) as { id: string; label: string; line: string; area: string; kind: "home" | "office" };
      const address: Address = { id: row.id, label: row.label, line: row.line, area: row.area, icon: row.kind };
      setAddresses((list) => [...list, address]);
      setAddressId(address.id);
      return address;
    },
    [uid],
  );

  const placeOrder = useCallback(
    async (input: PlaceOrderInput) => {
      if (!uid) throw new Error("Please sign in to place your order.");
      if (!addressId) throw new Error("Choose a delivery address.");
      const items = cart.map((i) => ({ mealId: i.mealId, day: i.day, qty: i.qty, sel: i.sel }));
      const windows = Object.fromEntries([...new Set(cart.map((i) => i.day))].map((d) => [d, input.windows[d] ?? "lunch"]));
      const orderId = check(
        await supabase().rpc("place_order", {
          p_items: items,
          p_windows: windows,
          p_address_id: addressId,
          p_method: input.method,
          p_split_with_card: input.splitWithCard,
          p_client_ref: input.clientRef,
        }),
      ) as string;
      setCart([]);
      await Promise.all([loadCustomer(uid), refreshCatalog()]);
      return orderId;
    },
    [uid, addressId, cart, loadCustomer, refreshCatalog],
  );

  const deliveryId = useCallback(
    (orderId: string, day: DayKey) => {
      const o = orders.find((x) => x.id === orderId) ?? adminOrders.find((x) => x.id === orderId);
      const d = o?.deliveries.find((x) => x.day === day);
      if (!d) throw new Error("Delivery not found.");
      return d.id;
    },
    [orders, adminOrders],
  );

  const cancelDelivery = useCallback(
    async (orderId: string, day: DayKey) => {
      const refund = check(await supabase().rpc("cancel_delivery", { p_delivery_id: deliveryId(orderId, day) })) as number;
      scheduleRefresh();
      if (uid) await loadCustomer(uid);
      return refund;
    },
    [deliveryId, scheduleRefresh, uid, loadCustomer],
  );

  const fundWallet = useCallback(async (amount: number) => {
    const balance = check(await supabase().rpc("fund_wallet", { p_amount: amount })) as number;
    setWallet(balance);
  }, []);

  /* ── admin actions (each re-checked on the server) ── */
  const adminCall = useCallback(
    async (fn: string, args: Record<string, unknown>) => {
      const data = check(await supabase().rpc(fn, args));
      await loadAdmin();
      return data;
    },
    [loadAdmin],
  );

  const setDeliveryStage = useCallback(
    async (orderId: string, day: DayKey, stage: number) => {
      await adminCall("set_delivery_stage", { p_delivery_id: deliveryId(orderId, day), p_stage: stage });
    },
    [adminCall, deliveryId],
  );
  const setDelayed = useCallback(
    async (orderId: string, day: DayKey, delayed: boolean) => {
      await adminCall("set_delivery_delayed", { p_delivery_id: deliveryId(orderId, day), p_delayed: delayed });
    },
    [adminCall, deliveryId],
  );
  const confirmTransfer = useCallback(async (orderId: string) => {
    await adminCall("confirm_transfer", { p_order_id: orderId });
  }, [adminCall]);
  const dispatchWindow = useCallback(
    async (day: DayKey, window: DeliveryWindowId) => (await adminCall("dispatch_window", { p_day: day, p_window: window })) as number,
    [adminCall],
  );
  const setMealOnDay = useCallback(
    async (day: DayKey, mealId: string, on: boolean) => {
      check(await supabase().rpc("set_meal_on_day", { p_day: day, p_meal: mealId, p_on: on }));
      await refreshCatalog();
    },
    [refreshCatalog],
  );
  const setStock = useCallback(
    async (day: DayKey, mealId: string, left: number | null) => {
      check(await supabase().rpc("set_portions_left", { p_day: day, p_meal: mealId, p_left: left }));
      await refreshCatalog();
    },
    [refreshCatalog],
  );
  const setPrice = useCallback(
    async (mealId: string, sizeId: string, price: number) => {
      check(await supabase().from("meal_sizes").update({ price: Math.round(price) }).eq("meal_id", mealId).eq("id", sizeId));
      await refreshCatalog();
    },
    [refreshCatalog],
  );
  const setFeatured = useCallback(
    async (mealId: string, featured: boolean) => {
      check(await supabase().from("meals").update({ featured }).eq("id", mealId));
      await refreshCatalog();
    },
    [refreshCatalog],
  );
  const setPrep = useCallback(async (day: DayKey, mealId: string, status: PrepStatus) => {
    setPrepState((p) => ({ ...p, [`${day}:${mealId}`]: status })); // optimistic
    check(
      await supabase()
        .from("prep")
        .upsert({ day, meal_id: mealId, status, updated_at: new Date().toISOString() }, { onConflict: "day,meal_id" }),
    );
  }, []);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut();
  }, []);

  const value = useMemo<Store>(
    () => ({
      authReady,
      user,
      profile,
      isStaff,
      updateProfile,
      signOut,
      catalog,
      refreshCatalog,
      hydrated: localReady && authReady && customerReady,
      cart,
      addToCart,
      setQty,
      removeItem,
      wallet,
      addresses,
      address: addresses.find((a) => a.id === addressId) ?? addresses[0] ?? null,
      setAddress: setAddressId,
      addAddress,
      orders,
      placeOrder,
      cancelDelivery,
      fundWallet,
      adminReady,
      adminOrders,
      prep,
      setDeliveryStage,
      setDelayed,
      confirmTransfer,
      dispatchWindow,
      setMealOnDay,
      setStock,
      setPrice,
      setFeatured,
      setPrep,
    }),
    [
      authReady, user, profile, isStaff, updateProfile, signOut, catalog, refreshCatalog, localReady, customerReady, cart,
      addToCart, setQty, removeItem, wallet, addresses, addressId, addAddress, orders, placeOrder, cancelDelivery,
      fundWallet, adminReady, adminOrders, prep, setDeliveryStage, setDelayed, confirmTransfer, dispatchWindow,
      setMealOnDay, setStock, setPrice, setFeatured, setPrep,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const s = useContext(StoreContext);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
