import { PaginatedResult } from '../../../core/models/admin-pagination.model';

export type AuditCategoryTab = 'activity' | 'signin' | 'access';

export type AuditOutcome = 'Success' | 'Denied' | 'Failed';

export interface AdminAuditEvent {
  readonly id: string;
  readonly category: AuditCategoryTab;
  readonly actionType: string;
  readonly actorName: string;
  readonly actorRole: string;
  readonly targetEntity: string;
  readonly targetRecordId: string;
  readonly outcome: AuditOutcome;
  readonly correlationId: string;
  readonly summary: string;
  readonly timestampUtc: string;
  readonly sourceIpMasked?: string;
}

export interface RedactedAuditAttribute {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

export interface AdminAuditEventDetail extends AdminAuditEvent {
  readonly reason?: string;
  readonly redactedMetadata: readonly RedactedAuditAttribute[];
  readonly redactionNotice: string;
}

export interface AuditLogQuery {
  readonly category: AuditCategoryTab;
  readonly search?: string;
  readonly outcome?: 'all' | AuditOutcome;
  readonly entity?: string;
  readonly dateFrom?: string;
  readonly dateTo?: string;
  readonly page: number;
  readonly pageSize: number;
}

export type AuditPageResult = PaginatedResult<AdminAuditEvent>;

const SENSITIVE_KEY_PATTERN =
  /token|secret|password|hash|otp|mfa|totp|seed|margin|wage|payroll|bank|slip|chat|message|payload|authorization|cookie|nic|passport|email|phone|private/i;

export function sanitizeAuditValue(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return '-';
  if (/eyJ[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]{3,}/i.test(str) || /Bearer\s+[A-Za-z0-9._-]+/i.test(str)) {
    return '[REDACTED_CREDENTIAL]';
  }
  return str.replace(/[<>]/g, '');
}

export function redactAuditMetadata(
  rawMeta: Record<string, unknown> | null | undefined,
): readonly RedactedAuditAttribute[] {
  if (!rawMeta || typeof rawMeta !== 'object') {
    return [];
  }
  const attrs: RedactedAuditAttribute[] = [];
  for (const [key, value] of Object.entries(rawMeta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    const cleanVal = sanitizeAuditValue(value);
    if (cleanVal === '[REDACTED_CREDENTIAL]') {
      continue;
    }
    attrs.push({
      key,
      label: key
        .replace(/([A-Z])/g, ' $1')
        .replace(/[_-]+/g, ' ')
        .trim()
        .replace(/^./, (c) => c.toUpperCase()),
      value: cleanVal,
    });
  }
  return attrs;
}

export function neutralizeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  const formulaNeutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = formulaNeutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildSafeAuditCsv(events: readonly AdminAuditEvent[]): string {
  const headers = [
    'EventId',
    'Category',
    'TimestampUtc',
    'Action',
    'Actor',
    'ActorRole',
    'TargetEntity',
    'TargetRecordId',
    'Outcome',
    'CorrelationId',
    'Summary',
  ];
  const rows = events.map((ev) =>
    [
      ev.id,
      ev.category,
      ev.timestampUtc,
      ev.actionType,
      ev.actorName,
      ev.actorRole,
      ev.targetEntity,
      ev.targetRecordId,
      ev.outcome,
      ev.correlationId,
      ev.summary,
    ]
      .map(neutralizeCsvCell)
      .join(','),
  );
  return [headers.map(neutralizeCsvCell).join(','), ...rows].join('\r\n');
}
