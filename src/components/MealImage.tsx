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
      ) : meal.category === "drink" ? (
        // Bottle placeholder for drinks
        <div
          role="img"
          aria-label={`${meal.name} (photo coming soon)`}
          className="absolute inset-0"
          style={{ background: `radial-gradient(circle at 30% 25%, #ffffff 0%, #f1f3f6 55%, #e3e6eb 100%)` }}
        >
          <div className="absolute left-1/2 top-[14%] h-[12%] w-[11%] -translate-x-1/2 rounded-t-md" style={{ background: b }} />
          <div
            className="absolute bottom-[10%] left-1/2 h-[62%] w-[30%] -translate-x-1/2 rounded-[30%_30%_14%_14%/18%_18%_10%_10%]"
            style={{ background: `linear-gradient(90deg, ${b} 0%, ${a} 45%, ${b} 100%)`, boxShadow: "0 6px 14px rgb(16 24 40 / 0.18)" }}
          />
          <div className="absolute bottom-[34%] left-1/2 h-[14%] w-[30%] -translate-x-1/2 bg-white/80" />
          <div className="absolute bottom-[18%] left-[42%] h-[40%] w-[4%] rounded-full bg-white/35" />
        </div>
      ) : (
        <div
          role="img"
          aria-label={`${meal.name} (photo coming soon)`}
          className="absolute inset-0"
          style={{ background: `radial-gradient(circle at 30% 25%, #ffffff 0%, #f1f3f6 55%, #e3e6eb 100%)` }}
        >
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: "#ffffff", boxShadow: "0 6px 18px rgb(16 24 40 / 0.14), inset 0 0 0 4px #eef0f3" }}
          />
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[60%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: `radial-gradient(circle at 35% 30%, ${a} 0%, ${b} 75%)`, boxShadow: "inset 0 -6px 14px rgb(0 0 0 / 0.18)" }}
          />
          <div className="absolute left-[44%] top-[40%] aspect-square w-[12%] rounded-full opacity-70" style={{ background: "#ffffff" }} />
          <div
            className="absolute left-[56%] top-[54%] aspect-square w-[9%] rounded-full opacity-50"
            style={{ background: b, filter: "brightness(0.7)" }}
          />
        </div>
      )}
    </div>
  );
}
