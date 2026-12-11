import { minorDigits } from "@/lib/money/convert";

/** A traveler as the scan steps show them. */
export type ScanTraveler = { id: string; name: string; isMe: boolean; colorIndex: number };

/** Minor units → "38.00" for an input; null → "". */
export const toText = (minor: number | null, currency: string) =>
  minor === null ? "" : (minor / 10 ** minorDigits(currency)).toFixed(minorDigits(currency));
