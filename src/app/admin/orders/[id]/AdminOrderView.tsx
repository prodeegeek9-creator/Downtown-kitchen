"use client";

import Link from "next/link";
import { useState } from "react";
import { Panel, StageChip, useRun } from "@/components/admin/AdminShell";
import { Icon } from "@/components/Icon";
import { deliveryValue, initials } from "@/lib/admin";
import { DELIVERY_WINDOWS } from "@/lib/config";
import { dateShort, describeCutoff, timeOfDay, weekdayLong, dayKeyOf } from "@/lib/dates";
import { cx, naira } from "@/lib/format";
import { useNow, useStore } from "@/lib/store";
import { STAGES, deliveryStatus } from "@/lib/tracking";

export function AdminOrderView({ id }: { id: string }) {
  const now = useNow();
  const { adminOrders: orders, adminReady: hydrated, setDeliveryStage, setDelayed, confirmTransfer, cancelDelivery } = useStore();
  const run = useRun();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!hydrated) return <div className="h-96 animate-pulse rounded-card bg-cream-deep" />;
  const order = orders.find((o) => o.id === id);
  if (!order)
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="text-[15px] font-semibold">Order #{id} not found</p>
        <Link href="/admin/orders" className="btn-primary mt-4">
          Back to orders
        </Link>
      </div>
    );

  const p = order.payment;
  const phone = order.customer.phone.replace(/\D/g, "");
  const firstDay = order.deliveries[0].day;

  return (
    <>
      <div className="mb-5">
        <Link href={`/admin/orders?day=${firstDay}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-pepper">
          <Icon name="chevronLeft" size={16} /> Orders
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-page font-extrabold tracking-tight">Order #{order.id}</h1>
          {p.status === "awaiting_transfer" && <span className="chip bg-palm-soft px-2.5 py-1 text-[12px] text-pepper-dark">Awaiting transfer</span>}
        </div>
        <p className="text-[13px] text-muted">
          Placed {dateShort(dayKeyOf(order.createdAt))}, {timeOfDay(order.createdAt)}
        </p>
      </div>

      {notice && (
        <p role="status" className="mb-4 rounded-xl bg-leaf-soft p-3 text-[13px] font-medium text-leaf">
          {notice}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {order.deliveries.map((d) => {
            const st = deliveryStatus(order, d, now);
            const win = DELIVERY_WINDOWS.find((w) => w.id === d.window)!;
            const key = `${order.id}:${d.day}`;
            return (
              <Panel
                key={d.day}
                title={`${weekdayLong(d.day)}, ${dateShort(d.day)} · ${win.label} ${win.time}`}
                action={<StageChip status={st} />}
              >
                <div className="p-4">
                  <ul className="space-y-2">
                    {d.lines.map((l, i) => (
                      <li key={i} className="flex justify-between gap-3 text-[14px]">
                        <span>
                          <b>
                            {l.qty} × {l.name}
                          </b>
                          <span className="block text-[12px] text-muted">{l.detail}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{naira(l.unitPrice * l.qty)}</span>
                      </li>
                    ))}
                    <li className="flex justify-between border-t border-line pt-2 text-[13px] text-muted">
                      <span>Delivery</span>
                      <span>{naira(d.fee)}</span>
                    </li>
                  </ul>

                  {st.stage >= 0 && (
                    <>
                      {st.awaitingPayment ? (
                        <p className="mt-4 flex items-start gap-2 rounded-xl bg-palm-soft p-3 text-[13px] text-ink">
                          <Icon name="bank" size={16} className="mt-0.5 shrink-0 text-pepper" />
                          <span>
                            Awaiting bank transfer. Confirm the payment (right) before this delivery can be prepared or dispatched.
                            {p.dueAt && <> Released automatically at {timeOfDay(p.dueAt)} if unpaid.</>}
                          </span>
                        </p>
                      ) : (
                        <>
                      <p className="mb-2 mt-4 text-[12px] font-semibold uppercase tracking-wide text-muted">Update status</p>
                        <div className="grid grid-cols-3 gap-2">
                          {[2, 3, 4].map((stage) => {
                            const done = st.stage >= stage && !(st.delayed && st.stage === stage);
                            const isNext = stage === st.stage + 1 || (st.delayed && stage === Math.max(st.stage, 2));
                            return (
                              <button
                                key={stage}
                                type="button"
                                disabled={st.stage > stage && !st.delayed}
                                onClick={() =>
                                  run(
                                    () => setDeliveryStage(order.id, d.day, stage),
                                    `#${order.id} marked “${STAGES[stage]}”. The customer’s tracking page shows it.`,
                                  )
                                }
                                className={cx(
                                  "flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-[13px] font-semibold disabled:opacity-50",
                                  done
                                    ? "border-leaf bg-leaf-soft text-leaf"
                                    : isNext
                                      ? "border-pepper bg-pepper text-white hover:bg-pepper-dark"
                                      : "border-line bg-surface hover:border-palm",
                                )}
                              >
                                {done && <Icon name="check" size={14} strokeWidth={3} />}
                                {STAGES[stage]}
                              </button>
                            );
                          })}
                        </div>
                        </>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {st.stage < 4 && !st.awaitingPayment && (
                          <button
                            type="button"
                            onClick={() =>
                              run(
                                () => setDelayed(order.id, d.day, !st.delayed),
                                st.delayed ? `Delay cleared for #${order.id}.` : `#${order.id} marked late. The customer sees a delay notice.`,
                              )
                            }
                            className={cx("btn min-h-10 border px-3 text-[13px]", st.delayed ? "border-pepper bg-pepper-soft text-pepper" : "border-line bg-surface")}
                          >
                            <Icon name="clock" size={16} />
                            {st.delayed ? "Clear delay" : "Mark as late"}
                          </button>
                        )}
                        {st.stage < 3 &&
                          (confirm === key ? (
                            <span className="flex items-center gap-2 rounded-xl bg-pepper-soft px-3 py-1.5 text-[13px]">
                              Refund {p.status === "paid" ? naira(deliveryValue(d)) : "nothing (unpaid)"}?
                              <button
                                type="button"
                                className="rounded-lg bg-pepper px-2.5 py-1 font-semibold text-white"
                                onClick={async () => {
                                  setConfirm(null);
                                  let amt = 0;
                                  const ok = await run(async () => {
                                    amt = await cancelDelivery(order.id, d.day);
                                  });
                                  if (ok) setNotice(`${weekdayLong(d.day)} cancelled.${amt ? ` ${naira(amt)} refunded to the customer's wallet.` : ""}`);
                                }}
                              >
                                Cancel delivery
                              </button>
                              <button type="button" className="font-semibold text-muted" onClick={() => setConfirm(null)}>
                                Keep
                              </button>
                            </span>
                          ) : (
                            <button type="button" onClick={() => setConfirm(key)} className="btn-ghost min-h-10 text-[13px]">
                              <Icon name="x" size={16} /> Cancel delivery
                            </button>
                          ))}
                      </div>
                      {st.editable && (
                        <p className="mt-3 text-[12px] text-muted">Customer can still change this day until {describeCutoff(d.day, now)}.</p>
                      )}
                    </>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>

        <div className="space-y-4">
          <Panel title="Customer">
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-cream-deep text-[14px] font-bold text-ink-soft">
                  {initials(order.customer.name)}
                </span>
                <div>
                  <p className="text-[15px] font-bold">{order.customer.name}</p>
                  <p className="text-[13px] text-muted">{order.customer.phone}</p>
                </div>
              </div>
              <p className="flex gap-2 text-[13px] text-ink-soft">
                <Icon name="pin" size={16} className="mt-0.5 shrink-0 text-pepper" />
                {order.address.line}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <a href={`tel:+${phone}`} className="btn-secondary min-h-10 text-[13px]">
                  Call
                </a>
                <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" className="btn min-h-10 bg-[#25D366] px-3 text-[13px] text-white">
                  <Icon name="whatsapp" size={16} /> WhatsApp
                </a>
              </div>
            </div>
          </Panel>

          <Panel title="Payment">
            <div className="space-y-1.5 p-4 text-[14px]">
              <Row label="Meals" value={naira(order.subtotal)} />
              <Row label="Delivery" value={naira(order.fees)} />
              <Row label="Total" value={naira(order.total)} bold />
              <div className="space-y-1 border-t border-line pt-2 text-[13px] text-muted">
                {p.fromWallet > 0 && <Row label="Food wallet" value={naira(p.fromWallet)} />}
                {p.fromCard > 0 && <Row label="Card (Paystack)" value={naira(p.fromCard)} />}
                {p.fromTransfer > 0 && <Row label="Bank transfer" value={p.status === "paid" ? naira(p.fromTransfer) : "Not received"} />}
                {order.refunded > 0 && <Row label="Refunded to wallet" value={`−${naira(order.refunded)}`} />}
              </div>
              {p.status === "awaiting_transfer" && (
                <button
                  type="button"
                  className="btn-primary mt-2 w-full text-[14px]"
                  onClick={() => run(() => confirmTransfer(order.id), `Transfer of ${naira(p.fromTransfer)} confirmed for #${order.id}.`)}
                >
                  <Icon name="check" size={16} strokeWidth={3} /> Confirm transfer received
                </button>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={cx("flex justify-between", bold && "font-bold")}>
      <span className={bold ? "" : "text-muted"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
