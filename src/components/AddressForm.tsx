"use client";

import { useState } from "react";
import { cx } from "@/lib/format";
import { useStore } from "@/lib/store";

const AREAS = ["Lekki Phase 1", "Victoria Island", "Ikoyi", "Oniru", "Ajah", "Yaba", "Surulere", "Ikeja GRA"];

export function AddressForm({ onDone, onCancel, compact }: { onDone?: () => void; onCancel?: () => void; compact?: boolean }) {
  const { addAddress, addresses } = useStore();
  const [icon, setIcon] = useState<"home" | "office">(addresses.some((a) => a.icon === "home") ? "office" : "home");
  const [label, setLabel] = useState("");
  const [line, setLine] = useState("");
  const [area, setArea] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (line.trim().length < 5) return setError("Enter the street address, e.g. 14 Admiralty Way.");
    if (!area.trim()) return setError("Choose or type your area.");
    setBusy(true);
    setError(null);
    try {
      await addAddress({ label: label.trim() || (icon === "home" ? "Home" : "Office"), line: `${line.trim()}, ${area.trim()}`, area: area.trim(), icon });
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the address.");
    } finally {
      setBusy(false);
    }
  };

  const input = "mt-1 h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-pepper";

  return (
    <form onSubmit={submit} className={cx("space-y-3", !compact && "card p-4")}>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Address type">
        {(["home", "office"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={icon === k}
            onClick={() => setIcon(k)}
            className={cx(
              "min-h-10 rounded-xl border text-[14px] font-semibold capitalize",
              icon === k ? "border-pepper bg-pepper-soft text-pepper" : "border-line bg-surface",
            )}
          >
            {k}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="label">Street address</span>
        <input value={line} onChange={(e) => setLine(e.target.value)} autoComplete="street-address" placeholder="14 Admiralty Way, Flat 3" className={input} />
      </label>
      <label className="block">
        <span className="label">Area</span>
        <input value={area} onChange={(e) => setArea(e.target.value)} list="dk-areas" placeholder="Lekki Phase 1" className={input} />
        <datalist id="dk-areas">
          {AREAS.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      </label>
      <label className="block">
        <span className="label">Label (optional)</span>
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={30} placeholder={icon === "home" ? "Home" : "Office"} className={input} />
      </label>
      {error && <p role="alert" className="text-[13px] font-medium text-pepper">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary flex-1 text-[14px]">
          {busy ? "Saving…" : "Save address"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
