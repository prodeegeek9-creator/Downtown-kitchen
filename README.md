# Downtown Kitchen

Home-style Nigerian meals, ordered the evening before and delivered across Lagos.

This repo currently holds the **customer ordering journey** as a working, mobile-first web app. It doubles as the
clickable prototype for usability testing: real code, seeded data, payments simulated.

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
src/lib/tracking.ts   delivery status per day
src/components/       design-system components: Shell, MenuParts (day strip, cutoff banner, meal card, stepper), MealImage
src/app/              routes
```

Design tokens (cream, pepper red, palm orange, leaf green; compact type scale; 4px spacing; 44–48px touch targets)
live in `src/app/globals.css`.

## Not real yet

- Payments are simulated. Next: Paystack initialize → server-side verify → create order.
- Data lives in the browser. Next: database + auth (phone/OTP), menu & stock from the admin dashboard.
- Meal photos use a placeholder. Drop WebP/AVIF files in `public/meals/` and set `image` on each meal in `menu.ts`.
- WhatsApp bot, wallet page, meal plans, account pages and the admin dashboard come after this journey is tested.
