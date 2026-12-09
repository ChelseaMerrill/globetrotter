import { describe, expect, test } from "vitest";
import { isOwnerEmail } from "./owner";

describe("isOwnerEmail", () => {
  const owner = "owner@example.com";

  test("accepts the owner, ignoring case and spaces", () => {
    expect(isOwnerEmail("owner@example.com", owner)).toBe(true);
    expect(isOwnerEmail("  Owner@Example.COM ", owner)).toBe(true);
  });

  test("rejects any other account", () => {
    expect(isOwnerEmail("someone@example.com", owner)).toBe(false);
    expect(isOwnerEmail("owner@example.com.evil", owner)).toBe(false);
  });

  test("rejects missing emails", () => {
    expect(isOwnerEmail(undefined, owner)).toBe(false);
    expect(isOwnerEmail("", owner)).toBe(false);
  });

  test("fails closed when no owner is configured", () => {
    expect(isOwnerEmail("owner@example.com", undefined)).toBe(false);
    expect(isOwnerEmail("owner@example.com", "  ")).toBe(false);
  });
});
