import "server-only";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import { DEFAULT_HOME_CURRENCY, isCurrencyCode, type CurrencyCode } from "@/lib/currencies";

export async function getHomeCurrency(): Promise<CurrencyCode> {
  await requireOwner();
  const [row] = await db()
    .select({ homeCurrency: schema.userSettings.homeCurrency })
    .from(schema.userSettings)
    .limit(1);
  return isCurrencyCode(row?.homeCurrency) ? row.homeCurrency : DEFAULT_HOME_CURRENCY;
}
