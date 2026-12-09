/**
 * Globetrotter has exactly one user: the owner named by OWNER_EMAIL.
 * Comparison ignores case and surrounding spaces. With no OWNER_EMAIL set,
 * nobody is the owner (fail closed).
 */
export function isOwnerEmail(
  email: string | null | undefined,
  ownerEmail: string | undefined = process.env.OWNER_EMAIL,
): boolean {
  const owner = ownerEmail?.trim().toLowerCase();
  const candidate = email?.trim().toLowerCase();
  return !!owner && !!candidate && candidate === owner;
}
