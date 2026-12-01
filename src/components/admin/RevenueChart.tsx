"use client";

import { useState } from "react";
import { type DayKey, dateShort, weekdayShort } from "@/lib/dates";
import { cx, naira } from "@/lib/format";

type Point = { day: DayKey; value: number; orders: number };

function niceMax(v: number) {
  if (v <= 0) return 10000;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

const short = (v: number) => (v >= 1_000_000 ? `₦${(v / 1_000_000).toFixed(1)}m` : `₦${Math.round(v / 1000)}k`);

/**
 * Single-series column chart (one hue, no legend: the title names it).
 * Bars ≤24px, 4px rounded tops, hairline grid, hover/focus tooltip per bar,
 * table view for screen readers and exact numbers.
 */
export function RevenueChart({ points, selected, onSelect }: { points: Point[]; selected: DayKey; onSelect?: (d: DayKey) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(...points.map((p) => p.value)));
  const ticks = [0, max / 2, max];

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button type="button" className="text-[12px] font-semibold text-pepper hover:underline" onClick={() => setTable((t) => !t)}>
          {table ? "Show chart" : "Show table"}
        </button>
      </div>
      {table ? (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1.5 font-semibold">Day</th>
              <th className="py-1.5 text-right font-semibold">Orders</th>
              <th className="py-1.5 text-right font-semibold">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.day} className={cx("border-t border-line", p.day === selected && "font-bold")}>
                <td className="py-1.5">
                  {weekdayShort(p.day)} {dateShort(p.day)}
                </td>
                <td className="py-1.5 text-right tabular-nums">{p.orders}</td>
                <td className="py-1.5 text-right tabular-nums">{naira(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="flex gap-2" aria-hidden>
          {/* y-axis */}
          <div className="relative h-44 w-10 shrink-0 text-right text-[11px] text-muted tabular-nums">
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (t / max) * 100}%` }}>
                {short(t)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-44">
              {ticks.map((t) => (
                <div key={t} className="absolute inset-x-0 h-px bg-line" style={{ top: `${100 - (t / max) * 100}%` }} />
              ))}
              <div className="absolute inset-0 flex">
                {points.map((p, i) => {
                  const h = (p.value / max) * 100;
                  const active = p.day === selected;
                  return (
                    <button
                      key={p.day}
                      type="button"
                      className="group relative flex h-full flex-1 items-end justify-center outline-none"
                      onMouseEnter={() => setHover(i)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(null)}
                      onClick={() => onSelect?.(p.day)}
                      tabIndex={0}
                      aria-label={`${weekdayShort(p.day)} ${dateShort(p.day)}: ${naira(p.value)}, ${p.orders} orders`}
                    >
                      <span
                        className={cx(
                          "w-full max-w-6 rounded-t-[4px] transition-opacity",
                          active ? "bg-pepper" : "bg-pepper/45 group-hover:bg-pepper/70",
                        )}
                        style={{ height: `${Math.max(h, p.value > 0 ? 1.5 : 0)}%` }}
                      />
                      {hover === i && (
                        <span
                          role="tooltip"
                          className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg bg-night px-2.5 py-1.5 text-left text-[12px] text-white shadow-lg"
                          style={{ bottom: `${h}%` }}
                        >
                          <span className="block font-semibold">
                            {weekdayShort(p.day)} {dateShort(p.day)}
                          </span>
                          <span className="block tabular-nums">{naira(p.value)}</span>
                          <span className="block text-white/70">{p.orders} orders</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-1.5 flex">
              {points.map((p) => (
                <span key={p.day} className={cx("flex-1 text-center text-[11px]", p.day === selected ? "font-bold text-ink" : "text-muted")}>
                  {weekdayShort(p.day)}
                  <span className="hidden sm:inline"> {dateShort(p.day).split(" ")[1]}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
