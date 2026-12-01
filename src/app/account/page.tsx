"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AddressForm } from "@/components/AddressForm";
import { Icon } from "@/components/Icon";
import { Header, Page, SignInPrompt } from "@/components/Shell";
import { naira } from "@/lib/format";
import { prettyPhone } from "@/lib/phone";
import { useStore } from "@/lib/store";

const TOP_UPS = [5000, 10000, 20000];

export default function AccountPage() {
  const router = useRouter();
  const { hydrated, user, profile, wallet, addresses, isStaff, fundWallet, signOut, catalog } = useStore();
  const [adding, setAdding] = useState(false);
  const [funding, setFunding] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (hydrated && !user) return <SignInPrompt next="/account" />;
  if (!hydrated || !profile) {
    return (
      <>
        <Header title="Account" back="/" />
        <Page className="pt-6">
          <div className="h-60 animate-pulse rounded-card bg-cream-deep" />
        </Page>
      </>
    );
  }

  const topUp = async (amount: number) => {
    setFunding(amount);
    setMsg(null);
    try {
      await fundWallet(amount);
      setMsg(`${naira(amount)} added to your wallet.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Top-up failed.");
    } finally {
      setFunding(null);
    }
  };

  return (
    <>
      <Header title="Account" back="/" />
      <Page className="mx-auto max-w-2xl space-y-4 pt-4">
        <h1 className="hidden text-page font-extrabold tracking-tight md:block">Account</h1>

        <section className="card flex items-center gap-3 p-4">
          <span className="grid size-12 place-items-center rounded-full bg-pepper-soft text-[16px] font-bold text-pepper">
            {(profile.fullName || "?").slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-bold">{profile.fullName || "Add your name"}</p>
            <p className="text-[13px] text-muted">
              {[profile.phone ? prettyPhone(`+${profile.phone.replace(/^\+/, "")}`) : "", user?.email ?? ""].filter(Boolean).join(" · ")}
            </p>
          </div>
          {isStaff && (
            <Link href="/admin" className="btn-secondary min-h-10 text-[13px]">
              Kitchen admin
            </Link>
          )}
        </section>

        <section className="card p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[13px] font-semibold text-muted">Food wallet</p>
              <p className="text-[26px] font-extrabold tabular-nums">{naira(wallet)}</p>
            </div>
            <Icon name="wallet" size={28} className="text-pepper" />
          </div>
          {catalog.cardPayments ? (
            <>
              <p className="mb-2 mt-3 text-[12px] font-semibold text-ink-soft">Top up</p>
              <div className="flex flex-wrap gap-2">
                {TOP_UPS.map((a) => (
                  <button key={a} type="button" disabled={funding !== null} onClick={() => topUp(a)} className="btn-secondary min-h-10 px-4 text-[14px]">
                    {funding === a ? "Adding…" : `+ ${naira(a)}`}
                  </button>
                ))}
              </div>
              {msg && (
                <p role="status" className="mt-2 text-[13px] font-medium text-ink-soft">
                  {msg}
                </p>
              )}
              <p className="mt-2 text-[11px] text-muted">Card top-ups are simulated until Paystack is connected.</p>
            </>
          ) : (
            <p className="mt-2 text-[12px] text-muted">
              Refunds for cancelled deliveries land here and are used automatically at checkout. Card top-ups are coming soon.
            </p>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-bold">Delivery addresses</h2>
            {!adding && (
              <button type="button" onClick={() => setAdding(true)} className="btn-ghost min-h-9 text-[13px]">
                <Icon name="plus" size={16} /> Add
              </button>
            )}
          </div>
          {adding && <AddressForm onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />}
          {addresses.length === 0 && !adding && <p className="card p-4 text-[14px] text-muted">No saved addresses yet.</p>}
          {addresses.map((a) => (
            <div key={a.id} className="card flex items-start gap-3 p-3">
              <Icon name={a.icon === "home" ? "home" : "building"} className="mt-0.5 shrink-0 text-pepper" />
              <span className="min-w-0">
                <span className="block text-[14px] font-bold">{a.label}</span>
                <span className="block text-[13px] text-muted">{a.line}</span>
              </span>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-2 gap-2 pt-2">
          <Link href="/orders" className="btn-secondary">
            My orders
          </Link>
          <button
            type="button"
            className="btn-secondary text-pepper"
            onClick={async () => {
              await signOut();
              router.replace("/");
            }}
          >
            Sign out
          </button>
        </div>
      </Page>
    </>
  );
}
