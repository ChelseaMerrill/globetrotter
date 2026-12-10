"use server";

import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { assertOwner } from "@/lib/auth-guard";
import { isCurrencyCode } from "@/lib/currencies";

export type SaveResult = { ok: true } | { ok: false; error: string };

/**
 * Changes the home currency. Once costs exist (Phase 4, #18–#21), this must
 * also convert saved costs, splits and payments again from their stored
 * original amounts, in the same transaction (build plan, section 3).
 */
export async function setHomeCurrency(code: string): Promise<SaveResult> {
  await assertOwner();
  if (!isCurrencyCode(code)) return { ok: false, error: "That currency isn’t supported." };

  await db()
    .insert(schema.userSettings)
    .values({ id: 1, homeCurrency: code })
    .onConflictDoUpdate({
      target: schema.userSettings.id,
      set: { homeCurrency: code, updatedAt: new Date() },
    });

  revalidatePath("/", "layout");
  return { ok: true };
}
