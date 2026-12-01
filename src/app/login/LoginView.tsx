"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Header, Page } from "@/components/Shell";
import { prettyPhone, toE164 } from "@/lib/phone";
import { useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase";

const RESEND_SECONDS = 30;

function authMessage(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/rate|too many|security purposes/i.test(msg)) return "Too many attempts. Please wait a minute and try again.";
  if (/expired|invalid|token/i.test(msg)) return "That code is wrong or has expired. Check WhatsApp or request a new one.";
  if (/phone.*(disabled|provider)|unsupported phone/i.test(msg)) return "Phone sign-in isn't switched on yet. Please contact us on WhatsApp.";
  if (/fetch|network/i.test(msg)) return "Can't reach the server. Check your connection.";
  return msg || "Something went wrong. Please try again.";
}

export function LoginView({ next }: { next: string }) {
  const router = useRouter();
  const { user, profile, authReady, hydrated, updateName } = useStore();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  // Signed in with a name already → go where they were heading.
  const needsName = !!user && hydrated && !!profile && !profile.fullName;
  useEffect(() => {
    if (authReady && user && hydrated && profile?.fullName) router.replace(next);
  }, [authReady, user, hydrated, profile, next, router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const sendCode = async (target: string) => {
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase().auth.signInWithOtp({ phone: target });
      if (error) throw error;
      setPhone(target);
      setStep("code");
      setCode("");
      setResendIn(RESEND_SECONDS);
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onPhone = (e: React.FormEvent) => {
    e.preventDefault();
    const e164 = toE164(phoneInput);
    if (!e164) {
      setError("Enter a valid WhatsApp number, e.g. 0803 123 4567.");
      return;
    }
    sendCode(e164);
  };

  const verify = async (token: string) => {
    if (!phone || token.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase().auth.verifyOtp({ phone, token, type: "sms" });
      if (error) throw error;
      // Store picks up the session; the effect above redirects (or we ask for a name).
    } catch (e) {
      setError(authMessage(e));
      setCode("");
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateName(name);
      router.replace(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your name.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Header title="Sign in" />
      <Page className="pt-6">
        <div className="card mx-auto max-w-md p-6 sm:p-8">
          {needsName ? (
            <form onSubmit={onName} className="space-y-4">
              <div>
                <h1 className="text-section font-bold">Welcome! What should we call you?</h1>
                <p className="mt-1 text-[14px] text-muted">Our riders use this name when they deliver.</p>
              </div>
              <label className="block">
                <span className="label">Your name</span>
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  maxLength={80}
                  className="mt-1 h-12 w-full rounded-xl border border-line bg-surface px-3 text-[16px] outline-none focus:border-pepper"
                  placeholder="e.g. Adaeze Okafor"
                />
              </label>
              {error && <p role="alert" className="text-[13px] font-medium text-pepper">{error}</p>}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? "Saving…" : "Continue"}
              </button>
            </form>
          ) : step === "phone" ? (
            <form onSubmit={onPhone} className="space-y-4">
              <div className="text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#25D366]/15 text-[#128C4B]">
                  <Icon name="whatsapp" size={28} />
                </span>
                <h1 className="mt-3 text-section font-bold">Sign in with WhatsApp</h1>
                <p className="mt-1 text-[14px] text-muted">We&apos;ll send a 6-digit code to your WhatsApp. No password needed.</p>
              </div>
              <label className="block">
                <span className="label">WhatsApp number</span>
                <div className="mt-1 flex h-12 items-center rounded-xl border border-line bg-surface focus-within:border-pepper">
                  <span className="border-r border-line px-3 text-[15px] font-semibold text-ink-soft">🇳🇬</span>
                  <input
                    autoFocus
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none"
                    placeholder="0803 123 4567"
                    aria-describedby="phone-hint"
                  />
                </div>
                <span id="phone-hint" className="mt-1 block text-[12px] text-muted">
                  Outside Nigeria? Start with + and your country code.
                </span>
              </label>
              {error && <p role="alert" className="text-[13px] font-medium text-pepper">{error}</p>}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? "Sending code…" : "Send code"}
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                verify(code);
              }}
              className="space-y-4"
            >
              <div>
                <h1 className="text-section font-bold">Enter your code</h1>
                <p className="mt-1 text-[14px] text-muted">
                  Sent to <b className="text-ink">{phone && prettyPhone(phone)}</b> on WhatsApp.{" "}
                  <button
                    type="button"
                    className="font-semibold text-pepper underline"
                    onClick={() => {
                      setStep("phone");
                      setError(null);
                    }}
                  >
                    Change
                  </button>
                </p>
              </div>
              <input
                ref={codeRef}
                value={code}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(v);
                  if (v.length === 6) verify(v);
                }}
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label="6-digit code"
                className="h-14 w-full rounded-xl border border-line bg-surface text-center text-[26px] font-bold tracking-[0.5em] tabular-nums outline-none focus:border-pepper"
                placeholder="••••••"
              />
              {error && <p role="alert" className="text-[13px] font-medium text-pepper">{error}</p>}
              <button type="submit" disabled={busy || code.length !== 6} className="btn-primary w-full">
                {busy ? "Checking…" : "Verify"}
              </button>
              <p className="text-center text-[13px] text-muted">
                Didn&apos;t get it?{" "}
                {resendIn > 0 ? (
                  <span>Resend in {resendIn}s</span>
                ) : (
                  <button type="button" disabled={busy} onClick={() => phone && sendCode(phone)} className="font-semibold text-pepper underline">
                    Resend code
                  </button>
                )}
              </p>
            </form>
          )}
        </div>
      </Page>
    </>
  );
}
