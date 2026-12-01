import Image from "next/image";
import type { Meal } from "@/lib/menu";
import { cx } from "@/lib/format";

/**
 * The single image treatment for every meal. Uses the real photo when
 * `meal.image` is set; otherwise a warm "bowl" placeholder in the meal's
 * colours so layouts can be judged before photography exists.
 * Aspect ratio is fixed by the parent via className (e.g. aspect-square).
 */
export function MealImage({ meal, className, sizes = "120px", priority }: { meal: Meal; className?: string; sizes?: string; priority?: boolean }) {
  const [a, b] = meal.tone;
  return (
    <div className={cx("relative overflow-hidden bg-cream-deep", className)}>
      {meal.image ? (
        <Image src={meal.image} alt={meal.name} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <div
          role="img"
          aria-label={`${meal.name} (photo coming soon)`}
          className="absolute inset-0"
          style={{ background: `radial-gradient(circle at 30% 25%, #fff6e8 0%, #f6e3c8 55%, #ead2b0 100%)` }}
        >
          {/* bowl */}
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: "#fffaf3", boxShadow: "0 6px 18px rgb(43 26 18 / 0.18), inset 0 0 0 4px #f3e6d4" }}
          />
          {/* food */}
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[60%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background: `radial-gradient(circle at 35% 30%, ${a} 0%, ${b} 75%)`,
              boxShadow: "inset 0 -6px 14px rgb(0 0 0 / 0.18)",
            }}
          />
          <div
            className="absolute left-[44%] top-[40%] aspect-square w-[12%] rounded-full opacity-70"
            style={{ background: "#fff3df" }}
          />
          <div
            className="absolute left-[56%] top-[54%] aspect-square w-[9%] rounded-full opacity-50"
            style={{ background: b, filter: "brightness(0.7)" }}
          />
        </div>
      )}
    </div>
  );
}
