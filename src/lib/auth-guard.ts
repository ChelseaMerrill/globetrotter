import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isOwnerEmail } from "./owner";

/**
 * Data Access Layer guard: call at the top of every page that loads data,
 * every Server Action and every Route Handler (including blob downloads).
 * Pages redirect to sign-in; actions and routes should use `assertOwner`.
 */
export const requireOwner = cache(async () => {
  await io(); // session reads are per-request; keep them out of the static shell
  const session = await auth();
  if (!isOwnerEmail(session?.user?.email)) redirect("/sign-in");
  return session!.user!;
});

export class NotAuthorizedError extends Error {
  constructor() {
    super("Not authorized");
  }
}

/** For Server Actions and Route Handlers: throws instead of redirecting. */
export async function assertOwner() {
  await io(); // session reads are per-request; keep them out of the static shell
  const session = await auth();
  if (!isOwnerEmail(session?.user?.email)) throw new NotAuthorizedError();
  return session!.user!;
}
