"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Header, Page } from "@/components/Shell";
import { cx } from "@/lib/format";
import { prettyPhone, toE164 } from "@/lib/phone";
import { useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase";

const RESEND_SECONDS = 30;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Method = "whatsapp" | "email";

// Email first until WhatsApp codes are live (WAHA session pending); switch back to "whatsapp" then.
const DEFAULT_METHOD: Method = "email";

function authMessage(e: unknown, method: Method) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/rate|too many|security purposes/i.test(msg)) return "Too many attempts. Please wait a minute and try again.";
  if (/expired|invalid|token/i.test(msg))
    return `That code is wrong or has expired. Check ${method === "email" ? "your email" : "WhatsApp"} or request a new one.`;
  if (/phone.*(disabled|provider)|unsupported phone|hook/i.test(msg)) return "WhatsApp codes aren't available right now. Please use email instead.";
  if (/email.*(disabled|provider)|signups not allowed/i.test(msg)) return "Email sign-in isn't available right now.";
  if (/sending|smtp|send.*email/i.test(msg)) return "We couldn't send the email. Please try again shortly.";
  if (/fetch|network/i.test(msg)) return "Can't reach the server. Check your connection.";
  return msg || "Something went wrong. Please try again.";
}

const field = "h-12 w-full rounded-xl border border-line bg-surface px-3 text-[16px] outline-none focus:border-pepper";

export function LoginView({ next }: { next: string }) {
  const router = useRouter();
  const { user, profile, authReady, hydrated, updateProfile } = useStore();
  const [method, setMethod] = useState<Method>(DEFAULT_METHOD);
  const [step, setStep] = useState<"start" | "code">("start");
  const [input, setInput] = useState("");
  const [target, setTarget] = useState<string | null>(null); // E.164 phone or email the code went to
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  // First sign-in: we need a name, and a phone number for delivery (email sign-ups don't have one).
  const needsProfile = !!user && hydrated && !!profile && (!profile.fullName || !profile.phone);
  useEffect(() => {
    if (authReady && user && hydrated && profile?.fullName && profile.phone) router.replace(next);
  }, [authReady, user, hydrated, profile, next, router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const switchMethod = (m: Method) => {
    setMethod(m);
    setStep("start");
    setInput("");
    setError(null);
  };

  const sendCode = async (to: string) => {
    setBusy(true);
    setError(null);
    try {
      const { error } =
        method === "email"
          ? await supabase().auth.signInWithOtp({ email: to, options: { shouldCreateUser: true } })
          : await supabase().auth.signInWithOtp({ phone: to });
      if (error) throw error;
      setTarget(to);
      setStep("code");
      setCode("");
      setResendIn(RESEND_SECONDS);
    } catch (e) {
      setError(authMessage(e, method));
    } finally {
      setBusy(false);
    }
  };

  const onStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (method === "email") {
      const email = input.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return setError("Enter a valid email address.");
      return sendCode(email);
    }
    const e164 = toE164(input);
    if (!e164) return setError("Enter a valid WhatsApp number, e.g. 0803 123 4567.");
    sendCode(e164);
  };

  const verify = async (token: string) => {
    if (!target || token.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const { error } =
        method === "email"
          ? await supabase().auth.verifyOtp({ email: target, token, type: "email" })
          : await supabase().auth.verifyOtp({ phone: target, token, type: "sms" });
      if (error) throw error;
      // The store picks up the session; the effect above redirects (or we ask for details).
    } catch (e) {
      setError(authMessage(e, method));
      setCode("");
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const changes: { fullName?: string; phone?: string } = {};
    if (!profile?.fullName) {
      if (name.trim().length < 2) return setError("Please enter your name.");
      changes.fullName = name;
    }
    if (!profile?.phone) {
      const e164 = toE164(contactPhone);
      if (!e164) return setError("Enter the phone number our rider should call, e.g. 0803 123 4567.");
      changes.phone = e164;
    }
    setBusy(true);
    setError(null);
    try {
      await updateProfile(changes);
      router.replace(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your details.");
    } finally {
      setBusy(false);
    }
  };

  const errorLine = error && (
    <p role="alert" className="text-[13px] font-medium text-pepper">
      {error}
    </p>
  );

  return (
    <>
      <Header title="Sign in" />
      <Page className="pt-6">
        <div className="card mx-auto max-w-md p-6 sm:p-8">
          {needsProfile ? (
            <form onSubmit={onProfile} className="space-y-4">
              <div>
                <h1 className="text-section font-bold">Welcome! A couple of details</h1>
                <p className="mt-1 text-[14px] text-muted">Our riders use these when they deliver.</p>
              </div>
              {!profile?.fullName && (
                <label className="block">
                  <span className="label">Your name</span>
                  <input autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} className={cx("mt-1", field)} placeholder="e.g. Adaeze Okafor" />
                </label>
              )}
              {!profile?.phone && (
                <label className="block">
                  <span className="label">Phone number for delivery</span>
                  <input
                    autoFocus={!!profile?.fullName}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className={cx("mt-1", field)}
                    placeholder="0803 123 4567"
                  />
                </label>
              )}
              {errorLine}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? "Saving…" : "Continue"}
              </button>
            </form>
          ) : step === "start" ? (
            <form onSubmit={onStart} className="space-y-4">
              <div className="text-center">
                <span
                  className={cx(
                    "mx-auto grid size-14 place-items-center rounded-full",
                    method === "whatsapp" ? "bg-[#25D366]/15 text-[#128C4B]" : "bg-pepper-soft text-pepper",
                  )}
                >
                  <Icon name={method === "whatsapp" ? "whatsapp" : "receipt"} size={28} />
                </span>
                <h1 className="mt-3 text-section font-bold">Sign in or create an account</h1>
                <p className="mt-1 text-[14px] text-muted">
                  We&apos;ll send you a 6-digit code{method === "whatsapp" ? " on WhatsApp" : " by email"}. No password needed.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-cream-deep p-1" role="tablist" aria-label="Sign-in method">
                {(
                  [
                    ["whatsapp", "WhatsApp"],
                    ["email", "Email"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={method === m}
                    onClick={() => switchMethod(m)}
                    className={cx("min-h-10 rounded-lg text-[14px] font-semibold", method === m ? "bg-surface shadow-sm" : "text-muted")}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {method === "whatsapp" ? (
                <label className="block">
                  <span className="label">WhatsApp number</span>
                  <div className="mt-1 flex h-12 items-center rounded-xl border border-line bg-surface focus-within:border-pepper">
                    <span className="border-r border-line px-3 text-[15px] font-semibold text-ink-soft">🇳🇬</span>
                    <input
                      autoFocus
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none"
                      placeholder="0803 123 4567"
                    />
                  </div>
                  <span className="mt-1 block text-[12px] text-muted">Outside Nigeria? Start with + and your country code.</span>
                </label>
              ) : (
                <label className="block">
                  <span className="label">Email address</span>
                  <input
                    autoFocus
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    className={cx("mt-1", field)}
                    placeholder="you@example.com"
                  />
                </label>
              )}
              {errorLine}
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
                  Sent to <b className="text-ink">{target && (method === "email" ? target : prettyPhone(target))}</b>
                  {method === "email" ? " (check spam too)." : " on WhatsApp."}{" "}
                  <button type="button" className="font-semibold text-pepper underline" onClick={() => switchMethod(method)}>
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
              {errorLine}
              <button type="submit" disabled={busy || code.length !== 6} className="btn-primary w-full">
                {busy ? "Checking…" : "Verify"}
              </button>
              <p className="text-center text-[13px] text-muted">
                Didn&apos;t get it?{" "}
                {resendIn > 0 ? (
                  <span>Resend in {resendIn}s</span>
                ) : (
                  <button type="button" disabled={busy} onClick={() => target && sendCode(target)} className="font-semibold text-pepper underline">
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
