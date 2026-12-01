import type { Meal } from "@/lib/menu";
import { cx } from "@/lib/format";

/**
 * The single image treatment for every meal.
 *
 * `meal.image` is either a base path for our two WebP renditions
 * (e.g. "/meals/egusi" → /meals/egusi-480.webp + /meals/egusi-1200.webp),
 * or a full image URL (used as-is). Without one, a warm "bowl" placeholder in
 * the meal's colours keeps layouts intact. The parent fixes the aspect ratio.
 */
export function MealImage({
  meal,
  className,
  sizes = "120px",
  priority,
}: {
  meal: Meal;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const [a, b] = meal.tone;
  const img = meal.image;
  const isFullUrl = !!img && /\.(webp|avif|jpe?g|png)(\?|$)/i.test(img);

  return (
    <div className={cx("relative overflow-hidden bg-cream-deep", className)}>
      {img ? (
        // Plain <img> with our own renditions: Workers has no Next image optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={isFullUrl ? img : `${img}-1200.webp`}
          srcSet={isFullUrl ? undefined : `${img}-480.webp 480w, ${img}-1200.webp 1200w`}
          sizes={sizes}
          alt={meal.name}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label={`${meal.name} (photo coming soon)`}
          className="absolute inset-0"
          style={{ background: `radial-gradient(circle at 30% 25%, #fff6e8 0%, #f6e3c8 55%, #ead2b0 100%)` }}
        >
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: "#fffaf3", boxShadow: "0 6px 18px rgb(43 26 18 / 0.18), inset 0 0 0 4px #f3e6d4" }}
          />
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[60%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: `radial-gradient(circle at 35% 30%, ${a} 0%, ${b} 75%)`, boxShadow: "inset 0 -6px 14px rgb(0 0 0 / 0.18)" }}
          />
          <div className="absolute left-[44%] top-[40%] aspect-square w-[12%] rounded-full opacity-70" style={{ background: "#fff3df" }} />
          <div
            className="absolute left-[56%] top-[54%] aspect-square w-[9%] rounded-full opacity-50"
            style={{ background: b, filter: "brightness(0.7)" }}
          />
        </div>
      )}
    </div>
  );
}
