// Supabase Auth "Send SMS" hook → delivers the login code over WhatsApp via WAHA.
//
// Supabase generates and verifies the OTP; this function only delivers it.
// Configure in the dashboard: Authentication → Hooks → Send SMS → HTTPS → this function's URL.
//
// Secrets (Edge Functions → Secrets):
//   SEND_SMS_HOOK_SECRET  the hook secret Supabase shows when you create the hook ("v1,whsec_...")
//   WAHA_URL              base URL of your WAHA server, e.g. https://waha.example.com
//   WAHA_API_KEY          WAHA API key (sent as X-Api-Key)
//   WAHA_SESSION          WAHA session name (default "default")

import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";

const WAHA_URL = (Deno.env.get("WAHA_URL") ?? "").replace(/\/+$/, "");
const WAHA_API_KEY = Deno.env.get("WAHA_API_KEY") ?? "";
const WAHA_SESSION = Deno.env.get("WAHA_SESSION") || "default";
const HOOK_SECRET = (Deno.env.get("SEND_SMS_HOOK_SECRET") ?? "").replace("v1,whsec_", "");

// Supabase Auth waits ~5s for hooks; fail fast so the user can retry.
const WAHA_TIMEOUT_MS = 4500;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

// Error shape Supabase Auth expects from hooks; `message` is shown to the user.
function fail(status: number, message: string) {
  return json({ error: { http_code: status, message } }, status);
}

type HookPayload = { user?: { phone?: string }; sms?: { otp?: string } };

Deno.serve(async (req) => {
  if (req.method !== "POST") return fail(405, "Method not allowed");
  if (!HOOK_SECRET || !WAHA_URL) {
    console.error("send-otp-whatsapp: missing SEND_SMS_HOOK_SECRET or WAHA_URL");
    return fail(500, "Login codes are temporarily unavailable.");
  }

  const raw = await req.text();
  let payload: HookPayload;
  try {
    payload = new Webhook(HOOK_SECRET).verify(raw, Object.fromEntries(req.headers)) as HookPayload;
  } catch {
    return fail(401, "Invalid hook signature");
  }

  const phone = String(payload.user?.phone ?? "").replace(/\D/g, "");
  const otp = String(payload.sms?.otp ?? "");
  if (!/^\d{8,15}$/.test(phone) || !/^\d{4,10}$/.test(otp)) return fail(400, "Invalid phone number or code");

  const text =
    `*${otp}* is your Downtown Cafeteria login code.\n\n` +
    `It expires in a few minutes. Never share this code with anyone, including our staff.`;

  try {
    const res = await fetch(`${WAHA_URL}/api/sendText`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": WAHA_API_KEY },
      body: JSON.stringify({ session: WAHA_SESSION, chatId: `${phone}@c.us`, text }),
      signal: AbortSignal.timeout(WAHA_TIMEOUT_MS),
    });
    if (!res.ok) {
      // Log status only: never the code or the full phone number.
      console.error(`send-otp-whatsapp: WAHA responded ${res.status} for ***${phone.slice(-4)}`);
      return fail(502, "We couldn't send your WhatsApp code. Check the number and try again.");
    }
  } catch (e) {
    console.error(`send-otp-whatsapp: WAHA unreachable (${e instanceof Error ? e.name : "error"})`);
    return fail(504, "WhatsApp is slow to respond right now. Please try again.");
  }

  return json({});
});
