/**
 * Formats ISO UTC timestamps into clean human-readable local strings without throwing on blank/invalid values.
 */
export function formatAdminDateTime(isoUtc: string | undefined | null): string {
  const value = isoUtc?.trim() ?? '';
  if (!value) {
    return '-';
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
