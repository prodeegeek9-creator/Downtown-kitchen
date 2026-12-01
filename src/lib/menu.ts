import type { Catalog } from "./catalog";
import { EMPTY_CATALOG } from "./catalog";
import { type DayKey, weekdayOf } from "./dates";

/**
 * Menu types and synchronous accessors over the catalog loaded from Supabase.
 * The store calls setCatalog() whenever fresh data arrives; screens keep using
 * mealById()/mealsForDay()/portionsLeft() without knowing where data lives.
 * Prices shown here are for display; the server recomputes them on checkout.
 */

export type MealCategory = "combo" | "soup" | "rice" | "other" | "protein" | "side" | "drink";

/** Display order and labels for the category tabs. */
export const CATEGORIES: { id: MealCategory; label: string }[] = [
  { id: "combo", label: "Combos" },
  { id: "soup", label: "Soups" },
  { id: "rice", label: "Rice" },
  { id: "other", label: "Beans, stews & more" },
  { id: "protein", label: "Proteins" },
  { id: "side", label: "Sides" },
  { id: "drink", label: "Drinks" },
];

/** Add-on style items: picking a variant ("Coke", "Grilled") rather than a portion size. */
export const isExtra = (m: Meal) => m.category === "protein" || m.category === "side" || m.category === "drink";

export type YieldUnit = "L" | "plates" | "pieces" | "bottles";

/** Group meals by category in tab order (empty categories dropped). */
export function groupByCategory(meals: Meal[]) {
  return CATEGORIES.map((c) => ({ ...c, meals: meals.filter((m) => m.category === c.id) })).filter((g) => g.meals.length);
}

export type SizeOption = {
  id: string;
  label: string;
  detail?: string;
  price: number;
  /** Plate-sized soups come with one swallow the customer picks. */
  includesSwallow?: boolean;
  /** What the kitchen must cook for one of these, for production planning. */
  yield: { unit: YieldUnit; amount: number };
};

export type AddOn = { id: string; label: string; price: number };

export type Meal = {
  id: string;
  name: string;
  short: string;
  description: string;
  category: MealCategory;
  sizes: SizeOption[];
  proteins: string[]; // AddOn ids
  /** Two colours for the photo placeholder until real photography exists. */
  tone: [string, string];
  /** Real photo URL (optional until shot). */
  image?: string;
  /** Shown in the home page's Featured carousel. */
  featured: boolean;
};

let catalog: Catalog = EMPTY_CATALOG;

// Live bindings: importers always see the current catalog's add-ons.
export let PROTEINS: AddOn[] = [];
export let SWALLOWS: AddOn[] = [];

export function setCatalog(next: Catalog) {
  if (next === catalog) return;
  catalog = next;
  PROTEINS = next.proteins;
  SWALLOWS = next.swallows;
}

export const getCatalog = () => catalog;
export const getMeals = () => catalog.meals;
export const mealById = (id: string) => catalog.meals.find((m) => m.id === id);

const inWindow = (day: DayKey) => day >= catalog.window.from && day <= catalog.window.to;

/** Weekly-rotation meal ids for a date (ignores per-date changes). */
export function rotationIds(day: DayKey): string[] {
  return catalog.weekly[weekdayOf(day)] ?? [];
}

/** Meal ids on the menu for a date (rotation + per-date changes), in menu order. */
export function scheduledIds(day: DayKey): string[] {
  const ids = inWindow(day) ? Object.keys(catalog.menu[day] ?? {}) : rotationIds(day);
  const order = new Map(catalog.meals.map((m, i) => [m.id, i]));
  return ids.filter((id) => order.has(id)).sort((a, b) => order.get(a)! - order.get(b)!);
}

/** Meals served on a day, available ones first (sold-out sink to the bottom). */
export function mealsForDay(day: DayKey): Meal[] {
  return scheduledIds(day)
    .map((id) => mealById(id)!)
    .sort((a, b) => Number(portionsLeft(day, a.id) === 0) - Number(portionsLeft(day, b.id) === 0));
}

export function portionsLeft(day: DayKey, mealId: string): number {
  return catalog.menu[day]?.[mealId]?.left ?? 0;
}

export function portionsSold(day: DayKey, mealId: string): number {
  return catalog.menu[day]?.[mealId]?.sold ?? 0;
}

export const LOW_STOCK = 8;

export function fromPrice(meal: Meal) {
  return Math.min(...meal.sizes.map((s) => s.price));
}

/** True when options cost different amounts (so "from ₦…" is accurate). */
export const hasPriceRange = (meal: Meal) => new Set(meal.sizes.map((s) => s.price)).size > 1;

export type Selection = {
  sizeId: string;
  proteinIds: string[];
  swallowId?: string;
};

export function unitPrice(meal: Meal, sel: Selection) {
  const size = meal.sizes.find((s) => s.id === sel.sizeId) ?? meal.sizes[0];
  const proteins = sel.proteinIds.reduce((sum, id) => sum + (PROTEINS.find((p) => p.id === id)?.price ?? 0), 0);
  const swallow = size.includesSwallow ? SWALLOWS.find((s) => s.id === sel.swallowId)?.price ?? 0 : 0;
  return size.price + proteins + swallow;
}

export function describeSelection(meal: Meal, sel: Selection) {
  const size = meal.sizes.find((s) => s.id === sel.sizeId) ?? meal.sizes[0];
  const parts = [size.label];
  if (size.includesSwallow && sel.swallowId) parts.push(SWALLOWS.find((s) => s.id === sel.swallowId)?.label ?? "");
  for (const id of sel.proteinIds) parts.push(PROTEINS.find((p) => p.id === id)?.label ?? "");
  return parts.filter(Boolean).join(" · ");
}
