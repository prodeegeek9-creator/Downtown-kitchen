import type { SupabaseClient } from "@supabase/supabase-js";
import { type DayKey, addDays, dayKeyOf } from "./dates";
import type { AddOn, Meal, MealCategory, YieldUnit } from "./menu";

/**
 * Everything the UI needs to render menus, loaded from Supabase in one go.
 * The window covers recent history (admin charts) and the order-ahead period.
 */
export type Catalog = {
  meals: Meal[];
  proteins: AddOn[];
  swallows: AddOn[];
  /** weekday (0 = Sunday) → meal ids in the regular rotation */
  weekly: Record<number, string[]>;
  /** day → meal id → live availability (only days inside the window) */
  menu: Record<DayKey, Record<string, { left: number; sold: number }>>;
  /** Raw per-date changes, so admin can show what was edited. */
  menuDays: { day: DayKey; mealId: string; available: boolean; portions: number | null }[];
  window: { from: DayKey; to: DayKey };
  /** Card payments / wallet top-ups available (app_settings.simulate_card_payments until Paystack). */
  cardPayments: boolean;
  loadedAt: number;
};

export const EMPTY_CATALOG: Catalog = {
  meals: [],
  proteins: [],
  swallows: [],
  weekly: {},
  menu: {},
  menuDays: [],
  window: { from: "1970-01-01", to: "1970-01-01" },
  cardPayments: false,
  loadedAt: 0,
};

export function catalogWindow(now: number) {
  const today = dayKeyOf(now);
  return { from: addDays(today, -21), to: addDays(today, 21) };
}

type MealRow = {
  id: string;
  name: string;
  short: string;
  description: string;
  category: MealCategory;
  tone: string[];
  image: string | null;
  sort: number;
  active: boolean;
  featured: boolean;
};
type SizeRow = {
  meal_id: string;
  id: string;
  label: string;
  detail: string | null;
  price: number;
  includes_swallow: boolean;
  yield_unit: YieldUnit;
  yield_amount: number;
  sort: number;
};

export async function loadCatalog(client: SupabaseClient, now: number): Promise<Catalog> {
  const win = catalogWindow(now);
  const [meals, sizes, addons, mp, weekly, menuDays, avail, settings] = await Promise.all([
    client.from("meals").select("id,name,short,description,category,tone,image,sort,active,featured").order("sort"),
    client.from("meal_sizes").select("*").order("sort"),
    client.from("addons").select("id,kind,label,price,sort").order("sort"),
    client.from("meal_proteins").select("meal_id,addon_id"),
    client.from("weekly_schedule").select("weekday,meal_id"),
    client.from("menu_days").select("day,meal_id,available,portions").gte("day", win.from).lte("day", win.to),
    client.rpc("menu_window", { p_from: win.from, p_to: win.to }),
    client.from("app_settings").select("simulate_card_payments").maybeSingle(),
  ]);
  const err = [meals, sizes, addons, mp, weekly, menuDays, avail, settings].find((r) => r.error)?.error;
  if (err) throw new Error(`Couldn't load the menu: ${err.message}`);

  const sizesByMeal = new Map<string, SizeRow[]>();
  for (const s of (sizes.data ?? []) as SizeRow[]) sizesByMeal.set(s.meal_id, [...(sizesByMeal.get(s.meal_id) ?? []), s]);
  const proteinsByMeal = new Map<string, string[]>();
  for (const r of (mp.data ?? []) as { meal_id: string; addon_id: string }[])
    proteinsByMeal.set(r.meal_id, [...(proteinsByMeal.get(r.meal_id) ?? []), r.addon_id]);

  const catalog: Catalog = {
    meals: ((meals.data ?? []) as MealRow[])
      .filter((m) => m.active)
      .map((m) => ({
        id: m.id,
        name: m.name,
        short: m.short,
        description: m.description,
        category: m.category,
        tone: [m.tone[0] ?? "#E8A33D", m.tone[1] ?? "#B5651D"] as [string, string],
        image: m.image ?? undefined,
        featured: !!m.featured,
        proteins: proteinsByMeal.get(m.id) ?? [],
        sizes: (sizesByMeal.get(m.id) ?? []).map((s) => ({
          id: s.id,
          label: s.label,
          detail: s.detail ?? undefined,
          price: s.price,
          includesSwallow: s.includes_swallow,
          yield: { unit: s.yield_unit, amount: Number(s.yield_amount) },
        })),
      }))
      .filter((m) => m.sizes.length > 0),
    proteins: [],
    swallows: [],
    weekly: {},
    menu: {},
    menuDays: ((menuDays.data ?? []) as { day: string; meal_id: string; available: boolean; portions: number | null }[]).map((r) => ({
      day: r.day,
      mealId: r.meal_id,
      available: r.available,
      portions: r.portions,
    })),
    window: win,
    cardPayments: !!(settings.data as { simulate_card_payments?: boolean } | null)?.simulate_card_payments,
    loadedAt: Date.now(),
  };
  for (const a of (addons.data ?? []) as { id: string; kind: "protein" | "swallow"; label: string; price: number }[]) {
    (a.kind === "protein" ? catalog.proteins : catalog.swallows).push({ id: a.id, label: a.label, price: a.price });
  }
  for (const w of (weekly.data ?? []) as { weekday: number; meal_id: string }[]) {
    catalog.weekly[w.weekday] = [...(catalog.weekly[w.weekday] ?? []), w.meal_id];
  }
  for (const r of (avail.data ?? []) as { day: string; meal_id: string; portions_left: number; portions_sold: number }[]) {
    (catalog.menu[r.day] ??= {})[r.meal_id] = { left: r.portions_left, sold: r.portions_sold };
  }
  return catalog;
}
