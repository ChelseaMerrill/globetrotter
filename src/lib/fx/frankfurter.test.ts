import { afterEach, describe, expect, test, vi } from "vitest";
import { fetchFrankfurterRate, formatRate } from "./frankfurter";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(status: number, body: unknown) {
  const fn = vi.fn<(url: string | URL) => Promise<Response>>(
    async () => new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("fetchFrankfurterRate", () => {
  test("asks for one pair on one date and returns the rate's own date", async () => {
    const fn = stubFetch(200, {
      amount: 1,
      base: "EUR",
      date: "2026-12-04",
      rates: { USD: 1.0801 },
    });
    expect(await fetchFrankfurterRate("2026-12-05", "EUR", "USD")).toEqual({
      date: "2026-12-04",
      rate: "1.0801",
    });
    expect(String(fn.mock.calls[0][0])).toBe(
      "https://api.frankfurter.dev/v1/2026-12-05?base=EUR&symbols=USD",
    );
  });

  test("404 means no rate for that date", async () => {
    stubFetch(404, { message: "not found" });
    expect(await fetchFrankfurterRate("1990-01-01", "EUR", "USD")).toBeNull();
  });

  test("server errors and malformed answers throw (so callers fall back)", async () => {
    stubFetch(500, {});
    await expect(fetchFrankfurterRate("2026-12-05", "EUR", "USD")).rejects.toThrow();
    stubFetch(200, { date: "2026-12-04", rates: {} });
    await expect(fetchFrankfurterRate("2026-12-05", "EUR", "USD")).rejects.toThrow();
    stubFetch(200, { date: "nope", rates: { USD: 1 } });
    await expect(fetchFrankfurterRate("2026-12-05", "EUR", "USD")).rejects.toThrow();
  });

  test("rejects bad input before calling out", async () => {
    const fn = stubFetch(200, {});
    await expect(fetchFrankfurterRate("12/05/2026", "EUR", "USD")).rejects.toThrow();
    await expect(fetchFrankfurterRate("2026-12-05", "eur", "USD")).rejects.toThrow();
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("formatRate", () => {
  test("plain decimals, never exponents", () => {
    expect(formatRate(1.0801)).toBe("1.0801");
    expect(formatRate(161.19)).toBe("161.19");
    expect(formatRate(0.00006123)).toBe("0.00006123");
    expect(formatRate(1)).toBe("1");
  });
});
