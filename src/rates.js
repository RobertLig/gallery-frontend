import { locale } from "./i18n";

const STORAGE_KEY = "nurt.nbp.rates";
const REGION_CURRENCY = {
  AU: "AUD", BR: "BRL", CA: "CAD", CH: "CHF", CN: "CNY", CZ: "CZK",
  DK: "DKK", GB: "GBP", HK: "HKD", HU: "HUF", ID: "IDR", IL: "ILS",
  IN: "INR", JP: "JPY", KR: "KRW", MX: "MXN", MY: "MYR", NO: "NOK",
  NZ: "NZD", PH: "PHP", RO: "RON", SE: "SEK", SG: "SGD", TH: "THB",
  TR: "TRY", UA: "UAH", US: "USD", ZA: "ZAR", PL: "PLN", AT: "EUR",
  BE: "EUR", CY: "EUR", DE: "EUR", EE: "EUR", ES: "EUR", FI: "EUR",
  FR: "EUR", GR: "EUR", HR: "EUR", IE: "EUR", IT: "EUR", LT: "EUR",
  LU: "EUR", LV: "EUR", MT: "EUR", NL: "EUR", PT: "EUR", SI: "EUR",
  SK: "EUR",
};

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}

export function preferredCurrency(languageTag = locale) {
  try {
    const region = new Intl.Locale(languageTag).maximize().region;
    return REGION_CURRENCY[region] || "PLN";
  } catch {
    return "PLN";
  }
}

export function convertPlnMinor(priceMinor, currency, rates) {
  if (!currency || currency === "PLN") return null;
  const rate = rates?.rates?.[currency];
  if (!Number.isFinite(rate) || rate <= 0) return null;
  return (Number(priceMinor) / 100) / rate;
}

export async function loadNbpRates(fetcher = fetch, storage = getStorage()) {
  try {
    const response = await fetcher("https://api.nbp.pl/api/exchangerates/tables/A?format=json", {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`NBP request failed (${response.status})`);
    const [table] = await response.json();
    if (!table?.effectiveDate || !Array.isArray(table.rates)) throw new Error("Invalid NBP rate response");
    const rates = Object.fromEntries(table.rates.map(({ code, mid }) => [code, mid]));
    rates.PLN = 1;
    const result = { date: table.effectiveDate, rates };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(result));
    } catch {
      // Current rates are still usable when browser storage is unavailable.
    }
    return result;
  } catch {
    try {
      const cached = JSON.parse(storage.getItem(STORAGE_KEY) || "null");
      if (cached?.date && cached?.rates?.PLN === 1) return cached;
    } catch {
      // Ignore corrupt optional display-only cache; prices remain in PLN.
    }
    return null;
  }
}
