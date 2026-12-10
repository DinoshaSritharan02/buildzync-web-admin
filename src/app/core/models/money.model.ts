/**
 * Shared LKR minor-unit (cents) contract aligned with DB v3.2 & API v2.4 (M0-16 parity).
 * Amounts are transmitted across JSON as decimal strings representing signed 64-bit cents.
 * Note: Admin portal omits project contract sums by default (ADM-PRIV-01).
 */
export interface MoneyAmountDto {
  readonly currency: 'LKR';
  readonly minorUnits: string;
}

const SIGNED_INT_PATTERN = /^-?\d+$/;

export function isValidMinorUnitsString(value: string | null | undefined): value is string {
  return typeof value === 'string' && SIGNED_INT_PATTERN.test(value.trim());
}

export function parseMinorUnits(minorUnits: string | null | undefined): bigint | null {
  if (!isValidMinorUnitsString(minorUnits)) {
    return null;
  }
  return BigInt(minorUnits.trim());
}

export function formatLkrMinorUnits(minorUnits: string | bigint | null | undefined): string {
  if (minorUnits === null || minorUnits === undefined) {
    return 'Unpriced';
  }
  const value = typeof minorUnits === 'bigint' ? minorUnits : parseMinorUnits(minorUnits);
  if (value === null) {
    return 'Invalid LKR';
  }

  const isNegative = value < 0n;
  const abs = isNegative ? -value : value;
  const rupees = abs / 100n;
  const cents = (abs % 100n).toString().padStart(2, '0');
  const formattedRupees = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  return `${isNegative ? '-' : ''}LKR ${formattedRupees}.${cents}`;
}

export function formatLkrCompactMinorUnits(minorUnits: string | bigint | null | undefined): string {
  if (minorUnits === null || minorUnits === undefined) {
    return 'Unpriced';
  }
  const value = typeof minorUnits === 'bigint' ? minorUnits : parseMinorUnits(minorUnits);
  if (value === null) {
    return 'Invalid LKR';
  }

  const sign = value < 0n ? '-' : '';
  const absRupees = Number(value < 0n ? -value / 100n : value / 100n);
  if (absRupees >= 1_000_000) {
    return `${sign}LKR ${(absRupees / 1_000_000).toFixed(2)}M`;
  }
  if (absRupees >= 1_000) {
    return `${sign}LKR ${(absRupees / 1_000).toFixed(1)}K`;
  }
  return formatLkrMinorUnits(value);
}
