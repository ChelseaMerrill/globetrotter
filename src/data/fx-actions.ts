"use server";

import { getHomeCurrency } from "@/data/settings";
import { convertToHome, type Conversion } from "@/data/fx";
import { assertOwner } from "@/lib/auth-guard";
import { isCurrencyCode } from "@/lib/currencies";
import { parseMoney } from "@/lib/money/format";

export type PreviewResult = { ok: true; conversion: Conversion } | { ok: false; error: string };

/**
 * Live "€187.40 → $203.33" while entering a cost or payment (F18). Only a
 * preview: saving converts again on the server.
 */
export async function previewConversion(input: {
  amount: string;
  currency: string;
  date: string;
}): Promise<PreviewResult> {
  await assertOwner();
  if (!isCurrencyCode(input.currency)) return { ok: false, error: "Pick a supported currency." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { ok: false, error: "Pick a date." };
  const amountOrig = parseMoney(input.amount, input.currency);
  if (amountOrig === null) return { ok: false, error: "Enter an amount." };

  const conversion = await convertToHome({
    amountOrig,
    currencyOrig: input.currency,
    homeCurrency: await getHomeCurrency(),
    date: input.date,
  });
  return conversion
    ? { ok: true, conversion }
    : { ok: false, error: "No exchange rate is available yet. Try again when you’re online." };
}
