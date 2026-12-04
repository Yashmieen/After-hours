/**
 * Decimal-safe monetary helpers.
 * All financial values are persisted and calculated in integer minor units
 * (e.g., paise for INR, cents for USD) to avoid IEEE-754 floating-point drift.
 */

export const CURRENCY_META: Record<
  string,
  { symbol: string; locale: string; decimals: number }
> = {
  INR: { symbol: "₹", locale: "en-IN", decimals: 2 },
  USD: { symbol: "$", locale: "en-US", decimals: 2 },
  EUR: { symbol: "€", locale: "de-DE", decimals: 2 },
  GBP: { symbol: "£", locale: "en-GB", decimals: 2 },
  AUD: { symbol: "A$", locale: "en-AU", decimals: 2 },
  CAD: { symbol: "C$", locale: "en-CA", decimals: 2 },
  SGD: { symbol: "S$", locale: "en-SG", decimals: 2 },
};

/**
 * Converts a major-unit string or number (e.g. "1234.56" or 1234.56)
 * into integer minor units (123456) without floating-point accumulation errors.
 */
export function parseDecimalToMinor(value: number | string): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("Invalid monetary amount");
    }
    // Convert via fixed string to avoid 19.99 * 100 === 1998.9999999999998
    return parseDecimalToMinor(value.toFixed(2));
  }

  const trimmed = value.trim().replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error("Invalid monetary format");
  }

  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [wholePart, fracPart = ""] = unsigned.split(".");
  const paddedFrac = (fracPart + "00").slice(0, 2);
  const thirdDigit = fracPart.length > 2 ? Number(fracPart[2]) : 0;

  let minor = Number(wholePart) * 100 + Number(paddedFrac);
  if (thirdDigit >= 5) {
    minor += 1;
  }

  if (!Number.isSafeInteger(minor)) {
    throw new Error("Monetary amount exceeds safe integer range");
  }

  return negative ? -minor : minor;
}

export function minorToMajor(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

export function formatMoney(
  minor: number,
  currency = "INR",
  options?: { compact?: boolean; showZeroDecimals?: boolean }
): string {
  const meta = CURRENCY_META[currency] ?? {
    symbol: currency + " ",
    locale: "en-IN",
    decimals: 2,
  };
  const major = minorToMajor(minor);

  if (options?.compact && Math.abs(major) >= 1000) {
    return new Intl.NumberFormat(meta.locale, {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(major);
  }

  const isWhole = Math.round(minor) % 100 === 0;
  return new Intl.NumberFormat(meta.locale, {
    style: "currency",
    currency,
    minimumFractionDigits: options?.showZeroDecimals === false && isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(major);
}

/**
 * Safely computes percentage change rounded to 1 decimal place.
 * Returns null if previous period is zero (avoids misleading division by zero).
 */
export function computePctChange(current: number, previous: number): number | null {
  if (previous === 0) {
    if (current === 0) return 0;
    return null;
  }
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

/**
 * Safe division returning rounded percentage (0..100+ with 1 decimal).
 */
export function safeMarginPct(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}
