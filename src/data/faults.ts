import "server-only";
import { cookies } from "next/headers";

/** How long a slowed section holds its loading state. */
const SLOW_MS = 4000;

/**
 * Test-only faults for the error and loading states (F33). With E2E_FAULTS=1
 * (the Playwright dev server), cookies listing sections, e.g. "costs,ideas",
 * make those sections' loaders throw (`gt-fail`) or wait first (`gt-slow`), so
 * the skeleton shows. Does nothing otherwise.
 */
export async function failIfAsked(section: string): Promise<void> {
  if (process.env.E2E_FAULTS !== "1") return;
  const jar = await cookies();
  const listed = (name: string) => jar.get(name)?.value.split(",").includes(section) ?? false;
  if (listed("gt-slow")) await new Promise((r) => setTimeout(r, SLOW_MS));
  if (listed("gt-fail")) throw new Error(`Injected failure: ${section}`);
}
