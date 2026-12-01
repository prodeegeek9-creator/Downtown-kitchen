import { type DayKey, weekdayOf } from "./dates";

/**
 * Seed menu data plus admin overrides. Shaped like the future API/DB so
 * screens don't change when a real backend replaces this file.
 *
 * Overrides (schedule, stock, prices) are edited in /admin/menu and pushed
 * here by the store via setMenuOverrides(). Everything that reads menu data
 * goes through getMeals()/mealById()/mealsForDay()/portionsLeft().
 */

export type MealCategory = "soup" | "rice" | "other";

export type SizeOption = {
  id: string;
  label: string;
  detail?: string;
  price: number;
  /** Plate-sized soups come with one swallow the customer picks. */
  includesSwallow?: boolean;
  /** What the kitchen must cook for one of these, for production planning. */
  yield: { unit: "L" | "plates"; amount: number };
};

export type AddOn = { id: string; label: string; price: number };

export type Meal = {
  id: string;
  name: string;
  /** One line shown on cards. */
  short: string;
  description: string;
  category: MealCategory;
  sizes: SizeOption[];
  proteins: string[]; // AddOn ids from PROTEINS
  /** Two colours for the photo placeholder until real photography exists. */
  tone: [string, string];
  /** Real photo (WebP/AVIF in /public/meals). Optional until shot. */
  image?: string;
};

export const PROTEINS: AddOn[] = [
  { id: "beef", label: "Beef", price: 1000 },
  { id: "chicken", label: "Chicken", price: 800 },
  { id: "fish", label: "Fish", price: 1000 },
  { id: "assorted", label: "Assorted meat", price: 1500 },
  { id: "goat", label: "Goat meat", price: 1500 },
];

export const SWALLOWS: AddOn[] = [
  { id: "eba", label: "Eba", price: 0 },
  { id: "semo", label: "Semo", price: 0 },
  { id: "amala", label: "Amala", price: 0 },
  { id: "wheat", label: "Wheat", price: 200 },
  { id: "pounded-yam", label: "Pounded yam", price: 500 },
];

const soupSizes = (plate: number, litre: number): SizeOption[] => [
  { id: "plate", label: "Plate", detail: "With 1 swallow", price: plate, includesSwallow: true, yield: { unit: "L", amount: 0.4 } },
  { id: "1l", label: "1 Litre", detail: "Serves 3–4", price: litre, yield: { unit: "L", amount: 1 } },
  { id: "2l", label: "2 Litres", detail: "Serves 6–8", price: litre * 2, yield: { unit: "L", amount: 2 } },
  { id: "5l", label: "5 Litres", detail: "Family / freezer", price: Math.round(litre * 4.65 / 500) * 500, yield: { unit: "L", amount: 5 } },
];

const riceSizes = (regular: number): SizeOption[] => [
  { id: "regular", label: "Regular", detail: "1 plate", price: regular, yield: { unit: "plates", amount: 1 } },
  { id: "large", label: "Large", detail: "1.5 plates", price: Math.round(regular * 1.5 / 100) * 100, yield: { unit: "plates", amount: 1.5 } },
  { id: "1l", label: "1 Litre pack", detail: "Serves 3", price: regular * 3, yield: { unit: "plates", amount: 3 } },
];

const BASE_MEALS: Meal[] = [
  {
    id: "egusi",
    name: "Egusi Soup",
    short: "Melon seed soup, spinach, stockfish",
    description:
      "Rich ground-melon soup cooked in palm oil with fresh spinach, stockfish and crayfish. A slow-cooked weekday favourite.",
    category: "soup",
    sizes: soupSizes(3500, 4500),
    proteins: ["beef", "chicken", "fish", "assorted", "goat"],
    tone: ["#E8A33D", "#B5651D"],
  },
  {
    id: "oha",
    name: "Oha Soup",
    short: "Oha leaves, cocoyam thickened",
    description:
      "Traditional eastern soup with tender oha leaves, thickened with cocoyam and finished with ogiri and uziza.",
    category: "soup",
    sizes: soupSizes(4000, 6500),
    proteins: ["beef", "fish", "assorted", "goat"],
    tone: ["#6E8B3D", "#3F5E1F"],
  },
  {
    id: "ogbono",
    name: "Ogbono Soup",
    short: "Draw soup with assorted meat",
    description:
      "Silky draw soup made from ground ogbono seeds and palm oil, with ugu leaves and a deep crayfish flavour.",
    category: "soup",
    sizes: soupSizes(3500, 6000),
    proteins: ["beef", "chicken", "fish", "assorted"],
    tone: ["#8C6A3F", "#4E3B22"],
  },
  {
    id: "afang",
    name: "Afang Soup",
    short: "Okazi and waterleaf, periwinkle",
    description:
      "Calabar-style soup loaded with okazi and waterleaf, periwinkle and dried fish. Generous and leafy.",
    category: "soup",
    sizes: soupSizes(4500, 7000),
    proteins: ["beef", "fish", "assorted", "goat"],
    tone: ["#4F7A28", "#2B4A12"],
  },
  {
    id: "efo-riro",
    name: "Efo Riro",
    short: "Spinach stew with locust beans",
    description:
      "Yoruba vegetable stew of spinach and tatashe pepper base, seasoned with iru (locust beans) and smoked fish.",
    category: "soup",
    sizes: soupSizes(3500, 4500),
    proteins: ["beef", "chicken", "fish", "assorted"],
    tone: ["#3E7B3A", "#C2410C"],
  },
  {
    id: "jollof",
    name: "Jollof Rice",
    short: "Smoky party jollof, fried plantain",
    description:
      "Long-grain rice cooked down in a smoky tomato and pepper base, served with fried plantain (dodo) and coleslaw.",
    category: "rice",
    sizes: riceSizes(3000),
    proteins: ["chicken", "beef", "fish", "goat"],
    tone: ["#E2551C", "#A3300B"],
  },
  {
    id: "fried-rice",
    name: "Fried Rice",
    short: "Mixed veg, liver, plantain",
    description:
      "Nigerian-style fried rice with carrots, green beans, sweetcorn and diced liver. Served with dodo.",
    category: "rice",
    sizes: riceSizes(3200),
    proteins: ["chicken", "beef", "fish"],
    tone: ["#D9A520", "#7C8F2A"],
  },
  {
    id: "ofada",
    name: "Ofada Rice & Ayamase",
    short: "Local rice, green pepper sauce",
    description:
      "Unpolished ofada rice with ayamase — a bold green-pepper and locust-bean sauce with assorted meat and boiled egg.",
    category: "rice",
    sizes: riceSizes(3800),
    proteins: ["assorted", "beef", "goat"],
    tone: ["#5C7F2E", "#C9A66B"],
  },
  {
    id: "beans-plantain",
    name: "Beans & Plantain",
    short: "Ewa riro with fried dodo",
    description:
      "Honey beans slow-cooked in palm oil and pepper sauce, served with sweet fried plantain.",
    category: "other",
    sizes: [
      { id: "regular", label: "Regular", detail: "1 plate", price: 2500, yield: { unit: "plates", amount: 1 } },
      { id: "large", label: "Large", detail: "1.5 plates", price: 3700, yield: { unit: "plates", amount: 1.5 } },
    ],
    proteins: ["fish", "chicken"],
    tone: ["#B4532A", "#E8B04A"],
  },
  {
    id: "pepper-soup",
    name: "Goat Meat Pepper Soup",
    short: "Spicy broth, scent leaf",
    description:
      "Light, fiery broth with tender goat meat, scent leaf and pepper-soup spice. Comes with a side of white rice.",
    category: "other",
    sizes: [
      { id: "bowl", label: "Bowl", detail: "With white rice", price: 5000, yield: { unit: "L", amount: 0.5 } },
      { id: "1l", label: "1 Litre", detail: "Serves 2–3", price: 9500, yield: { unit: "L", amount: 1 } },
    ],
    proteins: [],
    tone: ["#A0461F", "#5C2410"],
  },
];

/* ───────── Admin overrides ───────── */

export type MenuOverrides = {
  /** Meal ids served on a specific date, replacing the weekly rotation. */
  schedule: Record<DayKey, string[]>;
  /** Portions available, keyed "day:mealId". Replaces the seeded number. */
  stock: Record<string, number>;
  /** Price per size, keyed "mealId:sizeId". */
  prices: Record<string, number>;
};

export const EMPTY_OVERRIDES: MenuOverrides = { schedule: {}, stock: {}, prices: {} };

let overrides: MenuOverrides = EMPTY_OVERRIDES;
let mealsCache: { src: MenuOverrides["prices"]; meals: Meal[] } | null = null;

export function setMenuOverrides(next: MenuOverrides) {
  overrides = next;
}

export function getMeals(): Meal[] {
  if (mealsCache?.src === overrides.prices) return mealsCache.meals;
  const meals = BASE_MEALS.map((m) => ({
    ...m,
    sizes: m.sizes.map((s) => ({ ...s, price: overrides.prices[`${m.id}:${s.id}`] ?? s.price })),
  }));
  mealsCache = { src: overrides.prices, meals };
  return meals;
}

export const mealById = (id: string) => getMeals().find((m) => m.id === id);

/** Rotating weekly schedule by weekday (1 = Monday). */
export const WEEKLY_SCHEDULE: Record<number, string[]> = {
  1: ["egusi", "jollof", "efo-riro", "beans-plantain"],
  2: ["oha", "ogbono", "jollof", "fried-rice", "pepper-soup"],
  3: ["egusi", "afang", "ofada", "beans-plantain"],
  4: ["ogbono", "efo-riro", "jollof", "pepper-soup"],
  5: ["afang", "oha", "fried-rice", "ofada", "jollof"],
  6: ["egusi", "jollof", "pepper-soup"],
  0: [],
};

/** Meals served on a day, available ones first (sold-out sink to the bottom). */
export function scheduledIds(day: DayKey): string[] {
  return overrides.schedule[day] ?? WEEKLY_SCHEDULE[weekdayOf(day)] ?? [];
}

export function mealsForDay(day: DayKey): Meal[] {
  return scheduledIds(day)
    .map((id) => mealById(id)!)
    .filter(Boolean)
    .sort((a, b) => Number(portionsLeft(day, a.id) === 0) - Number(portionsLeft(day, b.id) === 0));
}

/** Stable pseudo-random portions left per (day, meal) for the demo. */
export function seededPortions(day: DayKey, mealId: string): number {
  let h = 2166136261;
  for (const c of `${day}:${mealId}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const n = Math.abs(h) % 34;
  return n < 3 ? 0 : n; // ~9% sold out
}

export function portionsLeft(day: DayKey, mealId: string): number {
  return overrides.stock[`${day}:${mealId}`] ?? seededPortions(day, mealId);
}

export const LOW_STOCK = 8;

export function fromPrice(meal: Meal) {
  return Math.min(...meal.sizes.map((s) => s.price));
}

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
