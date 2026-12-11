import type { BrowserContext } from "@playwright/test";

/**
 * Makes the named sections' loaders fail (see src/data/faults.ts), until cleared.
 * Sections: "home", "year", "itinerary", "ideas", "costs", "map", ...
 */
export async function failSections(context: BrowserContext, sections: string[]) {
  await context.addCookies([
    { name: "gt-fail", value: sections.join(","), domain: "localhost", path: "/", sameSite: "Lax" },
  ]);
}

export async function clearFailures(context: BrowserContext) {
  await context.clearCookies({ name: "gt-fail" });
}
