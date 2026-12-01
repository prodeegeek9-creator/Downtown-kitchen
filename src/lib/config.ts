/**
 * Business rules. Every rule the UI depends on lives here so it can be
 * changed in one place (and later moved to admin settings).
 */
export const BUSINESS = {
  name: "Downtown Cafeteria",
  timeZoneOffsetHours: 1, // Africa/Lagos (WAT, no DST)
  /** Ordering for a delivery day closes at this hour (24h) on the previous evening. */
  cutoffHour: 20,
  /** Weekdays the kitchen delivers on. 0 = Sunday … 6 = Saturday. */
  deliveryWeekdays: [1, 2, 3, 4, 5],
  /** How many upcoming delivery days customers can order for. */
  orderAheadDays: 10,
  /** Charged once per delivery day in an order. */
  deliveryFee: 1500,
  whatsappNumber: "2348000000000",
  bankTransfer: {
    bank: "Moniepoint MFB",
    accountName: "Downtown Cafeteria Ltd",
    accountNumber: "0000000000",
  },
} as const;

export const DELIVERY_WINDOWS = [
  { id: "lunch", label: "Lunch", time: "12:00 PM – 2:00 PM", startHour: 12, endHour: 14 },
  { id: "dinner", label: "Dinner", time: "6:00 PM – 8:00 PM", startHour: 18, endHour: 20 },
] as const;

export type DeliveryWindowId = (typeof DELIVERY_WINDOWS)[number]["id"];
