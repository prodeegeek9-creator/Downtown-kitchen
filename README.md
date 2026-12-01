# Downtown Kitchen

Home-style Nigerian meals, ordered the evening before and delivered across Lagos.

This repo holds the **customer ordering journey** and the **admin / kitchen operations** screens as a working,
mobile-first web app. It doubles as the clickable prototype for usability testing: real code, seeded data,
payments simulated. Customer site at `/`, admin at `/admin`.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build + type check
```

## What's built

| Screen | Route | Notes |
| --- | --- | --- |
| Home | `/` | Next orderable day's menu, cutoff countdown, preview of the following day, WhatsApp shortcut |
| Weekly menu | `/menu?day=YYYY-MM-DD` | Swipeable day strip (next 10 delivery days), closed days marked |
| Meal details | `/meal/[id]?day=` | Delivery day, size, swallow (plate sizes), proteins, quantity; sticky add bar |
| Cart | `/cart` | Grouped by delivery day, per-day delivery fee, availability problems flagged inline |
| Checkout | `/checkout` | Address, lunch/dinner window per day, wallet / Paystack / manual transfer, wallet + card split, top-up |
| Order tracking | `/orders/[id]` | Per-day timeline, cancel a day before cutoff (refund to wallet), transfer instructions |
| My orders | `/orders` | Upcoming / past, **Repeat order** (re-adds meals for the next day they're served, at current prices) |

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

Admin data: ~400 seeded demo orders from 40 customers over the past two weeks and the coming week (`src/lib/demo.ts`),
plus any orders you place on the customer site. "Reset demo data" in the sidebar regenerates them. There is no admin
login yet. Add one before this is deployed anywhere public.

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
src/lib/menu.ts       meals, weekly schedule, pricing, demo stock (shape of the future API)
src/lib/store.tsx     cart / wallet / orders state (localStorage for now) + shared clock
src/lib/tracking.ts   delivery status per day (admin-set stage, else clock estimate)
src/lib/admin.ts      day stats, production plan aggregation
src/lib/demo.ts       deterministic demo orders for the admin
src/components/admin/ admin shell, day picker, stage chips, revenue chart
src/components/       design-system components: Shell, MenuParts (day strip, cutoff banner, meal card, stepper), MealImage
src/app/              routes
```

Design tokens (cream, pepper red, palm orange, leaf green; compact type scale; 4px spacing; 44–48px touch targets)
live in `src/app/globals.css`.

## Not real yet

- Payments are simulated. Next: Paystack initialize → server-side verify → create order.
- Data lives in the browser. Next: database + auth (phone/OTP), menu & stock from the admin dashboard.
- Meal photos use a placeholder. Drop WebP/AVIF files in `public/meals/` and set `image` on each meal in `menu.ts`.
- No admin authentication or roles (kitchen vs. dispatch vs. owner) yet.
- Status changes don't send WhatsApp/SMS notifications yet; the customer sees them on their tracking page.
- Admin and customer share one browser's storage, so admin edits are only visible in that browser until there's a backend.
- WhatsApp bot, wallet page, meal plans, account pages, customers/payments/reports admin screens come next.
