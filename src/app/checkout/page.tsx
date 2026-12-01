"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { AddressForm } from "@/components/AddressForm";
import { Header, Page, SignInPrompt } from "@/components/Shell";
import { BUSINESS, DELIVERY_WINDOWS, type DeliveryWindowId } from "@/lib/config";
import { type DayKey, dateShort, relativeDayName, weekdayLong } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { mealById } from "@/lib/menu";
import { type PaymentMethod, cartTotals, groupByDay, lineProblem, useNow, useStore } from "@/lib/store";

const FUND_PRESETS = [5000, 10000, 20000];

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5" aria-labelledby={`sec-${n}`}>
      <h2 id={`sec-${n}`} className="flex items-center gap-2 text-[16px] font-bold">
        <span className="grid size-6 place-items-center rounded-full bg-pepper text-[12px] text-white">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <span className={cx("grid size-5 shrink-0 place-items-center rounded-full border-2", on ? "border-pepper" : "border-line")}>
      {on && <span className="size-2.5 rounded-full bg-pepper" />}
    </span>
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const now = useNow();
  const store = useStore();
  const { cart, hydrated, user, wallet, addresses, address, setAddress, fundWallet, placeOrder, catalog } = store;
  // Card / top-ups only while the backend allows them (simulated until Paystack is connected).
  const cardPayments = catalog.cardPayments;

  const groups = groupByDay(cart);
  const totals = cartTotals(cart);
  const hasProblems = cart.some((i) => lineProblem(i, now));

  const [windows, setWindows] = useState<Record<DayKey, DeliveryWindowId>>({});
  const [method, setMethod] = useState<PaymentMethod>("wallet");
  const [splitWithCard, setSplitWithCard] = useState(true);
  // One reference per checkout attempt: a double tap or retry returns the same order, never a duplicate.
  const [clientRef] = useState(() => crypto.randomUUID());
  const [status, setStatus] = useState<"idle" | "processing" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [funding, setFunding] = useState<number | null>(null);
  const [addingAddress, setAddingAddress] = useState(false);

  useEffect(() => {
    if (hydrated && cart.length === 0 && status === "idle") router.replace("/cart");
  }, [hydrated, cart.length, status, router]);

  if (hydrated && !user) return <SignInPrompt next="/checkout" title="Sign in to check out" />;

  if (!hydrated || cart.length === 0) {
    return (
      <>
        <Header title="Checkout" back="/cart" />
        <Page className="pt-6">
          <div className="h-60 animate-pulse rounded-card bg-cream-deep" />
        </Page>
      </>
    );
  }

  const shortfall = Math.max(0, totals.total - wallet);
  if (!cardPayments && method === "card") setMethod("wallet");
  const walletShort = method === "wallet" && shortfall > 0;
  const canSplit = cardPayments && splitWithCard;
  const blocked = hasProblems || !address || (walletShort && !canSplit);

  const payLabel =
    method === "transfer"
      ? "Place order"
      : method === "card"
        ? `Pay ${naira(totals.total)} with Paystack`
        : walletShort
          ? `Pay ${naira(wallet)} wallet + ${naira(shortfall)} card`
          : `Pay ${naira(totals.total)} from wallet`;

  // Card payments are simulated server-side until Paystack is integrated (app_settings.simulate_card_payments).
  const onFund = async (amount: number) => {
    setFunding(amount);
    setError(null);
    try {
      await fundWallet(amount);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Top-up failed.");
    } finally {
      setFunding(null);
    }
  };

  const onConfirm = async () => {
    setStatus("processing");
    setError(null);
    try {
      const orderId = await placeOrder({ windows, method, splitWithCard: canSplit, clientRef });
      router.push(`/orders/${orderId}?new=1`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setStatus("failed"); // cart stays intact
    }
  };

  const methods: { id: PaymentMethod; icon: IconName; title: string; sub: string }[] = [
    { id: "wallet", icon: "wallet", title: "Food wallet", sub: `Balance ${naira(wallet)}` },
    ...(cardPayments
      ? [{ id: "card" as const, icon: "card" as IconName, title: "Card / bank", sub: "Card, bank transfer or USSD via Paystack" }]
      : []),
    { id: "transfer", icon: "bank", title: "Bank transfer", sub: "Pay into our account; confirmed by our team" },
  ];

  return (
    <>
      <Header title="Checkout" back="/cart" />
      <Page className="pt-4">
        <h1 className="mb-4 hidden text-page font-extrabold tracking-tight md:block">Checkout</h1>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
          <div className="space-y-6">
            <Section n={1} title="Deliver to">
              {addresses.length === 0 || addingAddress ? (
                <AddressForm onDone={() => setAddingAddress(false)} onCancel={addresses.length ? () => setAddingAddress(false) : undefined} />
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {addresses.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAddress(a.id)}
                      aria-pressed={a.id === address?.id}
                      className={cx(
                        "card flex items-start gap-3 p-3 text-left",
                        a.id === address?.id ? "border-pepper ring-1 ring-pepper" : "hover:border-palm",
                      )}
                    >
                      <Icon name={a.icon === "home" ? "home" : "building"} className="mt-0.5 shrink-0 text-pepper" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-bold">{a.label}</span>
                        <span className="block text-[13px] text-muted">{a.line}</span>
                      </span>
                      <Radio on={a.id === address?.id} />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAddingAddress(true)}
                    className="flex min-h-[64px] items-center justify-center gap-2 rounded-card border border-dashed border-line text-[14px] font-semibold text-pepper hover:border-pepper"
                  >
                    <Icon name="plus" size={16} /> Add address
                  </button>
                </div>
              )}
            </Section>

            <Section n={2} title="Delivery time">
              <div className="card divide-y divide-line">
                {groups.map(({ day, items }) => {
                  const w = windows[day] ?? "lunch";
                  return (
                    <div key={day} className="flex flex-wrap items-center justify-between gap-3 p-3">
                      <div>
                        <p className="text-[14px] font-bold">
                          {relativeDayName(day, now)} <span className="font-medium text-muted">· {dateShort(day)}</span>
                        </p>
                        <p className="text-[12px] text-muted">
                          {items.reduce((s, i) => s + i.qty, 0)} item{items.length > 1 || items[0].qty > 1 ? "s" : ""}
                        </p>
                      </div>
                      <div className="grid w-full grid-cols-2 rounded-xl bg-cream p-1 sm:inline-grid sm:w-auto" role="radiogroup" aria-label={`Delivery time for ${weekdayLong(day)}`}>
                        {DELIVERY_WINDOWS.map((dw) => (
                          <button
                            key={dw.id}
                            type="button"
                            role="radio"
                            aria-checked={w === dw.id}
                            onClick={() => setWindows((s) => ({ ...s, [day]: dw.id }))}
                            className={cx(
                              "min-h-10 rounded-lg px-3 text-left",
                              w === dw.id ? "bg-surface shadow-sm ring-1 ring-line" : "text-muted",
                            )}
                          >
                            <span className="block text-[13px] font-bold leading-4">{dw.label}</span>
                            <span className="block text-[11px] leading-4">{dw.time}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>

            <Section n={3} title="Payment">
              <div className="space-y-2">
                {methods.map((m) => {
                  const on = method === m.id;
                  return (
                    <div key={m.id} className={cx("card overflow-hidden", on && "border-pepper ring-1 ring-pepper")}>
                      <button
                        type="button"
                        onClick={() => setMethod(m.id)}
                        aria-pressed={on}
                        className="flex w-full items-center gap-3 p-3 text-left"
                      >
                        <span className={cx("grid size-9 place-items-center rounded-lg", on ? "bg-pepper text-white" : "bg-cream text-ink-soft")}>
                          <Icon name={m.icon} size={18} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-bold">{m.title}</span>
                          <span className="block text-[12px] text-muted">{m.sub}</span>
                        </span>
                        <Radio on={on} />
                      </button>

                      {on && m.id === "wallet" && shortfall > 0 && (
                        <div className="space-y-3 border-t border-line bg-palm-soft/60 p-3">
                          <p className="flex items-start gap-2 text-[13px] text-ink">
                            <Icon name="alert" size={16} className="mt-0.5 shrink-0 text-pepper" />
                            <span>
                              Your wallet is <b>{naira(shortfall)}</b> short for this order.
                            </span>
                          </p>
                          {!cardPayments ? (
                            <button type="button" onClick={() => setMethod("transfer")} className="btn-secondary min-h-10 w-full text-[13px]">
                              <Icon name="bank" size={16} /> Pay by bank transfer instead
                            </button>
                          ) : (
                          <>
                          <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-surface p-2.5">
                            <input
                              type="checkbox"
                              checked={splitWithCard}
                              onChange={(e) => setSplitWithCard(e.target.checked)}
                              className="size-5 accent-[var(--color-pepper)]"
                            />
                            <span className="text-[13px]">
                              Use {naira(wallet)} from wallet, pay <b>{naira(shortfall)}</b> by card
                            </span>
                          </label>
                          <div>
                            <p className="mb-1.5 text-[12px] font-semibold text-ink-soft">Or top up your wallet</p>
                            <div className="flex flex-wrap gap-2">
                              {[...new Set([Math.ceil(shortfall / 500) * 500, ...FUND_PRESETS])]
                                .filter((a) => a >= shortfall)
                                .slice(0, 3)
                                .map((a) => (
                                  <button
                                    key={a}
                                    type="button"
                                    disabled={funding !== null}
                                    onClick={() => onFund(a)}
                                    className="btn-secondary min-h-9 px-3 text-[13px]"
                                  >
                                    {funding === a ? "Funding…" : `+ ${naira(a)}`}
                                  </button>
                                ))}
                            </div>
                          </div>
                          </>
                          )}
                        </div>
                      )}

                      {on && m.id === "transfer" && (
                        <p className="border-t border-line bg-cream p-3 text-[13px] text-ink-soft">
                          You&apos;ll get our account details after placing the order. Meals are reserved for 2 hours or until the
                          cutoff, whichever is earlier.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </Section>
          </div>

          <aside className="mt-6 lg:mt-0">
            <div className="card space-y-3 p-4 lg:sticky lg:top-24">
              <h2 className="text-[16px] font-bold">Order summary</h2>
              <ul className="space-y-1.5 text-[13px]">
                {groups.map(({ day, items }) => (
                  <li key={day}>
                    <p className="font-semibold">
                      {weekdayLong(day)} <span className="text-muted">· {dateShort(day)}</span>
                    </p>
                    {items.map((i) => (
                      <p key={i.key} className="flex justify-between text-muted">
                        <span className="truncate">
                          {i.qty} × {mealById(i.mealId)?.name}
                        </span>
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
              <div className="space-y-1.5 border-t border-line pt-3 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-muted">Meals</span>
                  <span className="font-semibold">{naira(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Delivery ({totals.days}×)</span>
                  <span className="font-semibold">{naira(totals.fees)}</span>
                </div>
                <div className="flex justify-between pt-1 text-[17px] font-extrabold">
                  <span>Total</span>
                  <span>{naira(totals.total)}</span>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-lg bg-pepper-soft p-2.5 text-[13px] font-medium text-pepper-dark">
                  {error} Your cart is saved.
                </p>
              )}
              {hasProblems && (
                <p className="rounded-lg bg-pepper-soft p-2.5 text-[13px] font-medium text-pepper-dark">
                  Some items changed availability.{" "}
                  <Link href="/cart" className="underline">
                    Review cart
                  </Link>
                </p>
              )}

              <button type="button" className="btn-primary w-full" disabled={blocked || status === "processing"} onClick={onConfirm}>
                {status === "processing" ? (
                  <>
                    <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Processing…
                  </>
                ) : (
                  payLabel
                )}
              </button>
              <p className="text-center text-[11px] text-muted">
                You can change or cancel each day&apos;s meals until {BUSINESS.cutoffHour - 12} PM the evening before.
              </p>
            </div>
          </aside>
        </div>
      </Page>
    </>
  );
}
