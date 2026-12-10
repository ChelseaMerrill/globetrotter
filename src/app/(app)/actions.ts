"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { assertOwner } from "@/lib/auth-guard";
import { parseYear } from "@/lib/years";

export type AddYearState = { error?: string };

/** "+" in the navigation bar: remember a year with no trips yet, then open it. */
export async function addYear(_prev: AddYearState, form: FormData): Promise<AddYearState> {
  await assertOwner();
  const year = parseYear(form.get("year"));
  if (year === null) return { error: "Enter a year between 1950 and 2100." };

  await db()
    .insert(schema.userSettings)
    .values({ id: 1, extraYears: [year] })
    .onConflictDoUpdate({
      target: schema.userSettings.id,
      set: {
        extraYears: sql`(select array_agg(distinct y order by y) from unnest(array_append(${schema.userSettings.extraYears}, ${year}::int)) as y)`,
      },
    });

  revalidatePath("/", "layout");
  redirect(`/year/${year}`);
}
