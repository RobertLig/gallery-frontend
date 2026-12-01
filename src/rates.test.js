import { convertPlnMinor, loadNbpRates, preferredCurrency } from "./rates";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
}

describe("display-only currency estimates", () => {
  test("selects a currency from the browser region", () => {
    expect(preferredCurrency("en-US")).toBe("USD");
    expect(preferredCurrency("pl-PL")).toBe("PLN");
  });

  test("converts PLN minor units using the NBP PLN-per-currency rate", () => {
    expect(convertPlnMinor(10_000, "EUR", { rates: { EUR: 4 } })).toBe(25);
    expect(convertPlnMinor(10_000, "PLN", { rates: { PLN: 1 } })).toBeNull();
    expect(convertPlnMinor(10_000, "USD", { rates: {} })).toBeNull();
  });

  test("stores current NBP rates and falls back to the last cached rates", async () => {
    const storage = memoryStorage();
    const fetcher = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ effectiveDate: "2026-12-01", rates: [{ code: "EUR", mid: 4.3 }] }],
    });
    const latest = await loadNbpRates(fetcher, storage);
    expect(latest).toEqual({ date: "2026-12-01", rates: { EUR: 4.3, PLN: 1 } });

    const cached = await loadNbpRates(jest.fn().mockRejectedValue(new Error("offline")), storage);
    expect(cached).toEqual(latest);
  });
});
