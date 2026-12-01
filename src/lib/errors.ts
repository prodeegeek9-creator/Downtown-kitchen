import { dateShort, weekdayLong } from "./dates";
import { mealById } from "./menu";

/** Turn database error codes ("SOLD_OUT:egusi:2026-12-02:3") into customer-friendly text. */
export function friendlyError(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  const [code, a, b, c] = raw.split(":");
  const day = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${weekdayLong(d)} ${dateShort(d)}` : "that day");
  const meal = (id?: string) => (id && mealById(id)?.name) || "That meal";
  switch (code) {
    case "NOT_AUTHENTICATED":
      return "Please sign in again to continue.";
    case "ADDRESS_NOT_FOUND":
      return "Choose a delivery address.";
    case "EMPTY_CART":
      return "Your cart is empty.";
    case "ORDERING_CLOSED":
      return `Ordering for ${day(a)} has closed.`;
    case "NOT_A_DELIVERY_DAY":
      return `We don't deliver on ${day(a)}.`;
    case "TOO_FAR_AHEAD":
      return `${day(a)} is too far ahead to order yet.`;
    case "NOT_ON_MENU":
      return `${meal(a)} is no longer on the menu for ${day(b)}.`;
    case "SOLD_OUT":
      return Number(c) > 0 ? `Only ${c} ${meal(a)} left for ${day(b)}.` : `${meal(a)} just sold out for ${day(b)}.`;
    case "INSUFFICIENT_WALLET":
      return "Your wallet balance isn't enough for this order.";
    case "CARD_NOT_AVAILABLE":
      return "Card payments aren't available right now. Use your wallet or a bank transfer.";
    case "CHANGES_CLOSED":
      return "Changes for this day have closed.";
    case "ALREADY_CANCELLED":
      return "That delivery was already cancelled.";
    case "ALREADY_DISPATCHED":
      return "That delivery is already on its way.";
    case "DAY_LOCKED":
      return "That day is locked: ordering has closed.";
    case "NOT_PAID":
      return "This order isn't paid yet. Confirm the transfer first.";
    case "ORDER_EXPIRED":
      return "This order was released because payment didn't arrive in time.";
    case "FORBIDDEN":
      return "You don't have permission to do that.";
    case "BAD_AMOUNT":
      return "Enter an amount between ₦500 and ₦1,000,000.";
    default:
      if (/fetch|network/i.test(raw)) return "Can't reach the server. Check your connection and try again.";
      return "Something went wrong. Please try again.";
  }
}
