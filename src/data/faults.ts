import "server-only";
import { cookies } from "next/headers";

/**
 * Test-only fault injection for error states (F33). With E2E_FAULTS=1 (the
 * Playwright dev server), a `gt-fail` cookie listing sections, e.g.
 * "costs,ideas", makes those sections' loaders throw. Does nothing otherwise.
 */
export async function failIfAsked(section: string): Promise<void> {
  if (process.env.E2E_FAULTS !== "1") return;
  const asked = (await cookies()).get("gt-fail")?.value.split(",") ?? [];
  if (asked.includes(section)) throw new Error(`Injected failure: ${section}`);
}
