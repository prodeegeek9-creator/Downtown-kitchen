/**
 * Normalise a phone number to E.164. Nigerian formats are the default:
 * 0803 123 4567 · 803 123 4567 · 234 803 123 4567 · +234 803 123 4567 → +2348031234567.
 * Other countries must be typed with a leading +.
 */
export function toE164(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 13 && digits.startsWith("234")) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+234${digits.slice(1)}`;
  if (digits.length === 10 && /^[789]/.test(digits)) return `+234${digits}`;
  return null;
}

/** +2348031234567 → +234 803 123 4567 */
export function prettyPhone(e164: string): string {
  const d = e164.replace(/\D/g, "");
  if (d.startsWith("234") && d.length === 13) return `+234 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  return `+${d}`;
}
