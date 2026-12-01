"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Header, Page, SignInPrompt } from "@/components/Shell";
import { BUSINESS, DELIVERY_WINDOWS } from "@/lib/config";
import { dateShort, dayKeyOf, describeCutoff, relativeDayName, timeOfDay, weekdayLong } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { useNow, useStore } from "@/lib/store";
import { STAGES, deliveryStatus } from "@/lib/tracking";

export function OrderView({ id, isNew }: { id: string; isNew: boolean }) {
  const now = useNow();
  const { orders, hydrated, user, cancelDelivery } = useStore();
  const [busy, setBusy] = useState(false);
  const order = orders.find((o) => o.id === id);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!hydrated) {
    return (
      <>
        <Header title={`Order #${id}`} back="/orders" />
        <Page className="pt-6">
          <div className="h-60 animate-pulse rounded-card bg-cream-deep" />
        </Page>
      </>
    );
  }

  if (!user) return <SignInPrompt next={`/orders/${id}`} />;

  if (!order) {
    return (
      <>
        <Header title="Order" back="/orders" />
        <Page className="pt-6">
          <div className="card mx-auto max-w-md p-8 text-center">
            <h1 className="text-section font-bold">We couldn&apos;t find that order</h1>
            <p className="mt-1 text-[14px] text-muted">It may have been placed on another device.</p>
            <Link href="/orders" className="btn-primary mt-5 w-full">
              My orders
            </Link>
          </div>
        </Page>
      </>
    );
  }

  const p = order.payment;
  const expired = p.status === "awaiting_transfer" && p.dueAt !== null && now >= p.dueAt;
  const whatsapp = `https://wa.me/${BUSINESS.whatsappNumber}?text=${encodeURIComponent(`Hi, I need help with order #${order.id}`)}`;

  return (
    <>
      <Header title={`Order #${order.id}`} back="/orders" />
      <Page className="mx-auto max-w-3xl space-y-4 pt-4">
        {isNew && (
          <div className="flex items-center gap-3 rounded-card bg-leaf p-4 text-white">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/20">
              <Icon name="check" size={22} strokeWidth={3} />
            </span>
            <div>
              <h1 className="text-[17px] font-bold">
                {p.status === "awaiting_transfer" ? "Order placed — awaiting payment" : "Order confirmed!"}
              </h1>
              <p className="text-[13px] text-white/85">
                #{order.id} · {order.deliveries.length} {order.deliveries.length === 1 ? "delivery" : "deliveries"} to {order.address.label}.
                We&apos;ll update you on WhatsApp.
              </p>
            </div>
          </div>
        )}
        {!isNew && <h1 className="hidden text-page font-extrabold tracking-tight md:block">Order #{order.id}</h1>}

        {p.status === "awaiting_transfer" && expired && (
          <section className="card space-y-1 border-line p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Icon name="clock" size={18} className="text-muted" /> Payment time ran out
            </h2>
            <p className="text-[13px] text-muted">
              We didn&apos;t receive the transfer in time, so this order was released and won&apos;t be cooked. Nothing was charged.
              If you already paid, chat with us and we&apos;ll sort it out.
            </p>
          </section>
        )}

        {p.status === "awaiting_transfer" && !expired && p.fromTransfer > 0 && (
          <section className="card space-y-2 border-palm p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Icon name="bank" size={18} className="text-pepper" /> Transfer {naira(p.fromTransfer)} to confirm
            </h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
              <dt className="text-muted">Bank</dt>
              <dd className="font-semibold">{BUSINESS.bankTransfer.bank}</dd>
              <dt className="text-muted">Account</dt>
              <dd className="font-semibold tabular-nums">{BUSINESS.bankTransfer.accountNumber}</dd>
              <dt className="text-muted">Name</dt>
              <dd className="font-semibold">{BUSINESS.bankTransfer.accountName}</dd>
              <dt className="text-muted">Reference</dt>
              <dd className="font-semibold">{order.id}</dd>
            </dl>
            {p.dueAt && (
              <p className="rounded-lg bg-palm-soft px-3 py-2 text-[13px] font-semibold text-ink">
                Pay by {timeOfDay(p.dueAt)}
                {dayKeyOf(p.dueAt) !== dayKeyOf(now) && ` on ${weekdayLong(dayKeyOf(p.dueAt))}`}. Unpaid orders are released after that.
              </p>
            )}
            <p className="text-[12px] text-muted">Use the reference so we can match your payment. Our team confirms within 30 minutes.</p>
          </section>
        )}

        {notice && (
          <p role="status" className="rounded-xl bg-leaf-soft p-3 text-[13px] font-medium text-leaf">
            {notice}
          </p>
        )}

        {order.deliveries.map((d) => {
          const st = deliveryStatus(order, d, now);
          const win = DELIVERY_WINDOWS.find((w) => w.id === d.window)!;
          const dayTotal = d.fee + d.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
          return (
            <section key={d.day} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-cream/60 px-4 py-3">
                <div>
                  <h2 className="text-[16px] font-bold">
                    {relativeDayName(d.day, now)}
                    {relativeDayName(d.day, now) !== weekdayLong(d.day) && <span className="font-medium text-muted"> · {weekdayLong(d.day)}</span>}
                    <span className="ml-1.5 text-[13px] font-medium text-muted">{dateShort(d.day)}</span>
                  </h2>
                  <p className="text-[12px] text-muted">
                    {win.label}, {win.time} · {order.address.label}
                  </p>
                </div>
                <span
                  className={cx(
                    "chip px-2.5 py-1 text-[12px]",
                    st.stage === -1 ? "bg-ink/10 text-ink-soft" : st.stage >= 4 ? "bg-leaf-soft text-leaf" : st.stage >= 2 ? "bg-palm-soft text-pepper-dark" : "bg-pepper-soft text-pepper",
                  )}
                >
                  {st.expired ? "Released" : st.stage === -1 ? "Cancelled" : st.awaitingPayment ? "Awaiting payment" : st.delayed ? "Running late" : STAGES[st.stage]}
                </span>
              </header>
              {st.delayed && (
                <p className="flex items-center gap-2 border-b border-line bg-palm-soft px-4 py-2.5 text-[13px] text-ink">
                  <Icon name="clock" size={16} className="shrink-0 text-pepper" />
                  Sorry, this delivery is running late. We&apos;ll message you on WhatsApp with a new time.
                </p>
              )}

              <div className="grid gap-4 p-4 md:grid-cols-2">
                {st.stage >= 0 ? (
                  <ol className="space-y-0" aria-label="Delivery progress">
                    {STAGES.map((label, i) => {
                      const done = i <= st.stage;
                      const t = st.times[i];
                      return (
                        <li key={label} className="relative flex gap-3 pb-4 last:pb-0">
                          {i < STAGES.length - 1 && (
                            <span className={cx("absolute left-[11px] top-6 h-[calc(100%-16px)] w-0.5", i < st.stage ? "bg-leaf" : "bg-line")} />
                          )}
                          <span
                            className={cx(
                              "relative z-10 grid size-6 shrink-0 place-items-center rounded-full",
                              done ? "bg-leaf text-white" : "border-2 border-line bg-surface",
                            )}
                          >
                            {done && <Icon name="check" size={14} strokeWidth={3} />}
                          </span>
                          <div className="leading-tight">
                            <p className={cx("text-[14px] font-semibold", !done && "text-muted")}>{label}</p>
                            {t && (
                              <p className="text-[12px] text-muted">
                                {done ? "" : "Expected "}
                                {i === 0 ? `${dateShort(dayKeyOf(t))}, ` : ""}
                                {timeOfDay(t)}
                                {i === 1 && !done && " (changes close)"}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="text-[13px] text-muted">
                    {st.expired
                      ? "Released because the transfer wasn't received in time. Nothing was charged."
                      : p.status === "paid"
                        ? "This delivery was cancelled. The payment for it went back to your food wallet."
                        : "This delivery was cancelled and taken off the amount due."}
                  </p>
                )}

                <div>
                  <ul className="space-y-2">
                    {d.lines.map((l, i) => (
                      <li key={i} className="flex justify-between gap-3 text-[14px]">
                        <span className="min-w-0">
                          <span className="font-semibold">
                            {l.qty} × {l.name}
                          </span>
                          <span className="block text-[12px] text-muted">{l.detail}</span>
                        </span>
                        <span className="shrink-0 font-semibold">{naira(l.unitPrice * l.qty)}</span>
                      </li>
                    ))}
                    <li className="flex justify-between border-t border-line pt-2 text-[13px] text-muted">
                      <span>Delivery</span>
                      <span>{naira(d.fee)}</span>
                    </li>
                  </ul>

                  {st.editable ? (
                    <div className="mt-3 rounded-xl bg-cream p-3">
                      <p className="text-[12px] text-ink-soft">
                        You can cancel until <b>{describeCutoff(d.day, now)}</b>.
                      </p>
                      {confirmCancel === d.day ? (
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            className="btn flex-1 bg-pepper px-3 text-[13px] text-white"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const refund = await cancelDelivery(order.id, d.day);
                                setNotice(
                                  refund > 0
                                    ? `${weekdayLong(d.day)}'s delivery cancelled. ${naira(refund)} returned to your food wallet.`
                                    : p.status === "awaiting_transfer"
                                      ? `${weekdayLong(d.day)}'s delivery cancelled. The amount to transfer has been updated.`
                                      : `${weekdayLong(d.day)}'s delivery cancelled.`,
                                );
                              } catch (e) {
                                setNotice(e instanceof Error ? e.message : "Couldn't cancel. Please try again.");
                              } finally {
                                setBusy(false);
                                setConfirmCancel(null);
                              }
                            }}
                          >
                            Yes, cancel {naira(dayTotal)}
                          </button>
                          <button type="button" className="btn-secondary flex-1 text-[13px]" onClick={() => setConfirmCancel(null)}>
                            Keep it
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn-ghost mt-1 -ml-3 min-h-9 text-[13px]" onClick={() => setConfirmCancel(d.day)}>
                          Cancel this day
                        </button>
                      )}
                    </div>
                  ) : (
                    st.stage >= 1 &&
                    st.stage < 4 && (
                      <p className="mt-3 rounded-xl bg-cream p-3 text-[12px] text-ink-soft">
                        The kitchen has started planning this day, so it can no longer be changed. Need help? Chat with us.
                      </p>
                    )
                  )}
                </div>
              </div>
            </section>
          );
        })}

        <section className="card space-y-1.5 p-4 text-[14px]">
          <h2 className="mb-1 text-[15px] font-bold">Payment</h2>
          <div className="flex justify-between">
            <span className="text-muted">Meals</span>
            <span>{naira(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Delivery</span>
            <span>{naira(order.fees)}</span>
          </div>
          <div className="flex justify-between font-bold">
            <span>Total</span>
            <span>{naira(order.total)}</span>
          </div>
          <div className="space-y-1 border-t border-line pt-2 text-[13px] text-muted">
            {p.fromWallet > 0 && (
              <div className="flex justify-between">
                <span>Food wallet</span>
                <span>{naira(p.fromWallet)}</span>
              </div>
            )}
            {p.fromCard > 0 && (
              <div className="flex justify-between">
                <span>Card (Paystack)</span>
                <span>{naira(p.fromCard)}</span>
              </div>
            )}
            {p.fromTransfer > 0 && (
              <div className="flex justify-between">
                <span>Bank transfer</span>
                <span>{p.status === "awaiting_transfer" ? "Awaiting" : naira(p.fromTransfer)}</span>
              </div>
            )}
            {order.refunded > 0 && (
              <div className="flex justify-between text-leaf">
                <span>Refunded to wallet</span>
                <span>{naira(order.refunded)}</span>
              </div>
            )}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn bg-[#25D366] px-4 text-white">
            <Icon name="whatsapp" size={18} /> Chat with us
          </a>
          <Link href="/" className="btn-secondary">
            Order more
          </Link>
        </div>
      </Page>
    </>
  );
}
