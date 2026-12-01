# Downtown Cafeteria

Home-style Nigerian meals, ordered the evening before and delivered across Lagos.

Mobile-first Next.js app with a **Supabase** backend: customer ordering at `/`, kitchen admin at `/admin`,
WhatsApp-code login, server-enforced prices/stock/cutoffs, wallet ledger and live updates.
Card payments and wallet top-ups are still **simulated** until Paystack is connected.

```bash
npm install
npm run dev        # http://localhost:3000 (reads .env for the Supabase URL + publishable key)
npm run build      # production build + type check
```

## Deploy (Cloudflare Workers via OpenNext)

The app runs on Cloudflare Workers using [OpenNext](https://opennext.js.org/cloudflare) (`wrangler.jsonc`,
`open-next.config.ts`). Pages render per request, so it needs a Worker, not a static Pages site.

One-time setup in the Cloudflare dashboard (**Workers & Pages → Create → Import a repository**):

| Setting | Value |
| --- | --- |
| Repository | `prodeegeek9-creator/downtown-kitchen` |
| Project name | `downtown-kitchen` (must match `name` in `wrangler.jsonc`) |
| Production branch | the branch you deploy from (e.g. `main`) |
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx opennextjs-cloudflare deploy` |
| Environment variables | none needed: the public Supabase URL/key are in `.env` |

After that, every push to the production branch deploys. Manual deploy from a machine logged in to Cloudflare:
`npm run deploy`. Local Worker preview: `npm run preview`.

## Backend (Supabase project `htmjxbqcobscdamzwdpo`)

Everything lives in `supabase/` and is already applied to the project:

| File | What it does |
| --- | --- |
| `migrations/…01_schema.sql` | Tables (profiles, addresses, meals/sizes/add-ons, weekly rotation, per-day menu, orders → deliveries → lines, wallet ledger, prep), RLS policies, realtime |
| `migrations/…02_functions.sql` | Business rules: `cutoff_for`, `day_menu`, `menu_window`, `place_order`, `cancel_delivery`, `fund_wallet`, staff actions (`set_delivery_stage`, `dispatch_window`, `confirm_transfer`, `set_meal_on_day`, `set_portions_left`, …) |
| `migrations/…03_seed_menu.sql` | The 10 meals, sizes, proteins, swallows and weekly rotation |
| `migrations/…04_grants.sql` | Least-privilege table grants (this project doesn't auto-expose tables) |
| `migrations/…05_followups.sql` | FK indexes; `place_order` keeps only known selection fields |
| `migrations/…06_contact_phone.sql` | `profiles.phone` is the delivery contact (editable by its owner, digits only) |
| `migrations/…07_meal_photos.sql` – `…08_more_dishes.sql` | Real photos (`public/meals/*-480/1200.webp`); Banga, Okra, Ewedu, Gbegiri, Abula, Chicken Stew, Akara & Pap |
| `migrations/…09_featured_combos.sql` | `meals.featured`, `combo` category, three rice + chicken combos |
| `migrations/…10_proteins_sides_drinks.sql` | Standalone Proteins, Sides and Drinks (own tabs, every weekday); kitchen units `pieces`/`bottles` |
| `migrations/…11_payment_integrity.sql` | Transfer payment deadline + automatic expiry (pg_cron, 5 min) and stock release; unpaid-cancel reduces amount due; staff actions on paid deliveries only; idempotent `place_order` (`p_client_ref`) with ordered stock locks; staff-only sales counts; deny-by-default function EXECUTE; 14-day order-ahead |
| `tests/order_rules.sql` | Business-rule regression suite (18 checks). Run as one statement; it rolls itself back and reports PASS/FAIL |
| `functions/send-otp-whatsapp` | Auth "Send SMS" hook → sends the login code via your WAHA server |

How it's protected:
- **Prices, stock, cutoff, menu and wallet are enforced in `place_order`**, not the browser. A tampered cart
  (fake price, extra protein, closed day, oversold meal, empty wallet) is rejected. Stock and wallet are locked per
  meal/day and per user, so two checkouts can't oversell or double-spend.
- **Row-level security**: customers only see their own orders, addresses and wallet; staff (`profiles.role` =
  `staff`/`admin`) see everything. Customers can't change their role, insert wallet money or write orders directly.
- `app_settings.simulate_card_payments` is `true` for now. **Set it to `false` before launch** (and wire Paystack),
  otherwise top-ups and card payments are free.

### Finish setup in the Supabase dashboard (one-time)

1. **Authentication → Sign In / Providers → Phone**: enable phone sign-in.
2. **Authentication → Hooks → Send SMS hook**: type *HTTPS*, URL
   `https://htmjxbqcobscdamzwdpo.supabase.co/functions/v1/send-otp-whatsapp`. Generate the secret and copy it.
3. **Edge Functions → Secrets**: add `SEND_SMS_HOOK_SECRET` (from step 2), `WAHA_URL` (e.g. `https://waha.example.com`),
   `WAHA_API_KEY`, and optionally `WAHA_SESSION` (defaults to `default`).
4. Optional for testing without WhatsApp: **Authentication → Sign In / Providers → Phone → Test phone numbers**
   (e.g. `2348000000001=123456`).
5. **Email codes**: Authentication → Emails → templates *Magic Link* and *Confirm signup*: put the code in the
   message, e.g. `Your Downtown Cafeteria code is {{ .Token }}`. Then Authentication → SMTP → use Resend
   (`smtp.resend.com`, port `465`, user `resend`, password = Resend API key, sender on a verified domain).
   Without custom SMTP, Supabase only emails your own team members, a few per hour.
6. Make yourself admin after your first sign-in (SQL editor):
   `update public.profiles set role = 'admin' where phone = '234XXXXXXXXXX';`
   Kitchen staff get `role = 'staff'`.

## What's built

| Screen | Route | Notes |
| --- | --- | --- |
| Home | `/` | Featured combos carousel, next orderable day's menu with category tabs (All · Combos · Soups · Rice · Beans, stews & more · Proteins · Sides · Drinks), cutoff countdown, preview of the following day, WhatsApp shortcut |
| Weekly menu | `/menu?day=YYYY-MM-DD` | Swipeable day strip (next 10 delivery days), closed days marked |
| Meal details | `/meal/[id]?day=` | Delivery day, size, swallow (plate sizes), proteins, quantity; sticky add bar |
| Cart | `/cart` | Grouped by delivery day, per-day delivery fee, availability problems flagged inline |
| Checkout | `/checkout` | Address, lunch/dinner window per day, wallet / Paystack / manual transfer, wallet + card split, top-up |
| Order tracking | `/orders/[id]` | Per-day timeline, cancel a day before cutoff (refund to wallet), transfer instructions |
| My orders | `/orders` | Upcoming / past, **Repeat order** (re-adds meals for the next day they're served, at current prices) |
| Sign in | `/login` | Email **or** WhatsApp → 6-digit code → name + delivery phone (first time) → back to where you were. Opens on Email until WhatsApp codes are live (`DEFAULT_METHOD` in `LoginView.tsx`). |
| Account | `/account` | Name, phone, wallet + top-up (simulated), saved addresses, sign out, link to admin for staff |

States covered: available / low stock / sold out, ordering closed, empty cart, unavailable cart item, insufficient
wallet, payment processing / failed (cart kept), awaiting transfer, cancelled delivery, order not found.

## Admin (`/admin`)

| Screen | Route | What it's for |
| --- | --- | --- |
| Dashboard | `/admin?day=` | Paid revenue, deliveries, customers, portions; 10-day revenue chart (hover / table view); delivery progress; production snapshot; alerts for unconfirmed transfers, late deliveries and tomorrow's sold-out meals |
| Kitchen production | `/admin/kitchen?day=` | **Cook list**: per meal, total to cook (litres or plates), size × lunch/dinner breakdown, protein and swallow tallies, prep status (Not started / Cooking / Ready). Banner says whether numbers are final (after cutoff) or still moving. Printable. |
| Packing & dispatch | `/admin/kitchen?view=packing` | Drops grouped by delivery window then area, packed checkboxes, one-tap "Dispatch lunch/dinner" |
| Orders | `/admin/orders?day=` | Filter by status (in progress, awaiting payment, delayed, delivered, cancelled), window and search; quick Dispatch / Delivered actions |
| Order detail | `/admin/orders/[id]` | Set Preparing / Out for delivery / Delivered, mark late (customer sees a delay notice), cancel with refund, confirm bank transfer, call / WhatsApp customer |
| Menu | `/admin/menu?week=` | Week grid: put meals on/off each day, set portions for sale, mark sold out; locked days are read-only. Price editor per size. Changes show on the customer site straight away. |

The admin needs a signed-in account with `role` = `staff` or `admin`; everyone else sees "No staff access".
All admin screens read live data from Supabase and update in real time when orders or the menu change.

## Business rules (src/lib/config.ts)

- **Cutoff:** ordering and changes for a delivery day close at **8 PM the previous evening** (Lagos time).
- **Delivery days:** Monday–Friday (configurable). Order up to 10 delivery days ahead.
- **Multi-day checkout:** one payment, one delivery per day, ₦1,500 delivery fee per day.
- **Payments:** food wallet, Paystack (card/bank/USSD), manual transfer, and wallet + card split.
- **Cancellation:** a day can be cancelled until its cutoff; money paid goes back to the food wallet.

## Structure

```
src/lib/config.ts     business rules
src/lib/dates.ts      Lagos-time calendar, cutoffs, countdowns (device-timezone independent)
src/lib/supabase.ts   browser + server Supabase clients
src/lib/catalog.ts    loads menu, sizes, add-ons, rotation and live availability (±3 weeks)
src/lib/menu.ts       menu types + sync accessors over the loaded catalog
src/lib/store.tsx     auth session, profile, cart (device), orders, wallet, admin data, realtime, RPC actions
src/lib/errors.ts     maps database error codes to customer-friendly messages
src/lib/phone.ts      Nigerian phone normalisation (0803… → +234803…)
src/lib/tracking.ts   delivery status per day (admin-set stage, else clock estimate)
src/lib/admin.ts      day stats, production plan aggregation
src/components/admin/ admin shell, day picker, stage chips, revenue chart
src/components/       design-system components: Shell, MenuParts (day strip, cutoff banner, meal card, stepper), MealImage
src/app/              routes
```

Design tokens (cream, pepper red, palm orange, leaf green; compact type scale; 4px spacing; 44–48px touch targets)
live in `src/app/globals.css`.

## Not real yet

- **Unpaid bank transfers** must be paid within 2 hours (or by the day's cutoff, if sooner). Until then they are
  shown as "Awaiting payment", kept out of the cook list and dispatch, and released automatically afterwards.
- **Payments are simulated** (`simulate_card_payments`). When it is `false`, checkout and the account page hide card
  payments and wallet top-ups automatically (bank transfer and wallet balance still work). Next: Paystack initialize → verify in an edge function
  (webhook) → mark paid / credit wallet.
- Order status changes don't send WhatsApp messages yet; customers see them on their tracking page (live).
- WAHA is unofficial WhatsApp automation: use a dedicated business number; consider the official WhatsApp Cloud API
  as volume grows (only `send-otp-whatsapp` changes).
- Proteins, sides and drinks still use placeholder art; add photos to `public/meals/` and set `meals.image`.
- The cutoff hour / delivery fee also live in `src/lib/config.ts` for display; keep them in sync with `app_settings`.
- Running in a sandbox that forces an HTTPS proxy? Start the server with `NODE_USE_ENV_PROXY=1` so server-side
  fetches to Supabase use it. Normal hosting (Vercel etc.) doesn't need this.
