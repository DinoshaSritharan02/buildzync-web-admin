import { Inject, Injectable, isDevMode } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import { paginateItems } from '../app/core/models/admin-pagination.model';
import {
  AdminAuditEvent,
  AdminAuditEventDetail,
  AuditLogQuery,
  AuditPageResult,
  redactAuditMetadata,
} from '../app/features/audit/domain/audit.models';
import { AuditRepository } from '../app/features/audit/domain/audit.repository';

interface SeededRawAuditRecord extends AdminAuditEvent {
  readonly reason: string;
  readonly rawMetadata: Record<string, unknown>;
}

const SEEDED_AUDIT_EVENTS: readonly SeededRawAuditRecord[] = [
  {
    id: 'aud-901',
    category: 'activity',
    actionType: 'VERIFICATION_APPROVED',
    actorName: 'A. Perera',
    actorRole: 'PlatformAdmin',
    targetEntity: 'BusinessVerification',
    targetRecordId: 'VER-2026-104',
    outcome: 'Success',
    correlationId: 'corr-ver-901a',
    summary: 'Approved CIDA Grade C2 verification certificate following manual review.',
    timestampUtc: '2026-11-22T06:30:00Z',
    sourceIpMasked: '103.247.***.14',
    reason: 'All mandatory CIDA & BR documents verified against compliance checklist.',
    rawMetadata: {
      previousState: 'PendingReview',
      newState: 'Verified',
      rowVersion: 3,
      accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.fake.sig',
      internalMarginNote: 'SHOULD_BE_STRIPPED',
    },
  },
  {
    id: 'aud-902',
    category: 'activity',
    actionType: 'ACCOUNT_RESTRICTED',
    actorName: 'A. Perera',
    actorRole: 'PlatformAdmin',
    targetEntity: 'UserAccount',
    targetRecordId: 'USR-CON-208',
    outcome: 'Success',
    correlationId: 'corr-usr-902b',
    summary: 'Suspended account login access due to expired statutory registration.',
    timestampUtc: '2026-11-21T15:45:00Z',
    sourceIpMasked: '103.247.***.14',
    reason: 'Safety compliance notice unacknowledged for 21 days.',
    rawMetadata: {
      previousState: 'Active',
      newState: 'Suspended',
      rowVersion: 2,
      passwordHash: '$2a$12$never_expose',
    },
  },
  {
    id: 'aud-903',
    category: 'activity',
    actionType: 'ANNOUNCEMENT_PUBLISHED',
    actorName: 'N. Jayawardena',
    actorRole: 'PlatformAdmin',
    targetEntity: 'Announcement',
    targetRecordId: 'ANN-2026-01',
    outcome: 'Success',
    correlationId: 'corr-ann-903c',
    summary: 'Published Mandatory CIDA Renewal announcement to Verified Contractors.',
    timestampUtc: '2026-11-20T09:00:00Z',
    sourceIpMasked: '103.247.***.22',
    reason: 'Q4 compliance advisory broadcast.',
    rawMetadata: {
      audienceCohort: 'Verified Contractors',
      recipientCount: 142,
    },
  },
  {
    id: 'aud-904',
    category: 'signin',
    actionType: 'ADMIN_MFA_VERIFIED',
    actorName: 'A. Perera',
    actorRole: 'PlatformAdmin',
    targetEntity: 'AdminSession',
    targetRecordId: 'SES-1042',
    outcome: 'Success',
    correlationId: 'corr-auth-904d',
    summary: 'Completed two-step authenticator MFA verification for governance console.',
    timestampUtc: '2026-11-22T05:00:00Z',
    sourceIpMasked: '103.247.***.14',
    reason: 'Recognised corporate workstation TOTP validation.',
    rawMetadata: {
      sessionScope: 'PlatformAdmin',
      tokenVersion: 4,
      totpSeed: 'JBSWY3DPEHPK3PXP',
      mfaCode: '482910',
    },
  },
  {
    id: 'aud-905',
    category: 'signin',
    actionType: 'ADMIN_SIGNIN_DENIED',
    actorName: 'Unknown Caller',
    actorRole: 'Unauthenticated',
    targetEntity: 'AdminSession',
    targetRecordId: 'AUTH-CHALLENGE-88',
    outcome: 'Failed',
    correlationId: 'corr-auth-905e',
    summary: 'Rejected invalid credential attempt against Admin sign-in endpoint.',
    timestampUtc: '2026-11-21T22:18:00Z',
    sourceIpMasked: '198.51.***.44',
    reason: 'Invalid credentials threshold warning logged.',
    rawMetadata: {
      attemptNumber: 3,
      clientSecret: 'strip_me',
    },
  },
  {
    id: 'aud-906',
    category: 'access',
    actionType: 'PRIVATE_CHAT_ACCESS_BLOCKED',
    actorName: 'Support Inspector',
    actorRole: 'PlatformAdmin',
    targetEntity: 'ProjectPrivateThread',
    targetRecordId: 'PRJ-2026-001',
    outcome: 'Denied',
    correlationId: 'corr-sec-906f',
    summary: 'Blocked direct query to private contractor-client negotiation messages.',
    timestampUtc: '2026-11-22T04:12:00Z',
    sourceIpMasked: '103.247.***.14',
    reason: 'Zero-trust privacy boundary prohibits Admin inspection of private project chats.',
    rawMetadata: {
      policyRule: 'PRIVACY_ISOLATION_CHAT_DENY',
      httpStatus: 403,
      privateChatPayload: 'CONFIDENTIAL_BID_NEGOTIATION',
      contractorWageMargin: 'LKR_HIDDEN',
    },
  },
  {
    id: 'aud-907',
    category: 'access',
    actionType: 'COMMERCIAL_LEDGER_EXPORT_BLOCKED',
    actorName: 'N. Jayawardena',
    actorRole: 'PlatformAdmin',
    targetEntity: 'ContractorBankSlip',
    targetRecordId: 'BNK-7712',
    outcome: 'Denied',
    correlationId: 'corr-sec-907g',
    summary: 'Denied cross-tenant commercial payroll & bank slip retrieval attempt.',
    timestampUtc: '2026-11-20T17:40:00Z',
    sourceIpMasked: '103.247.***.22',
    reason: 'Commercial financial proofs belong strictly to Finance/Verification scoped views.',
    rawMetadata: {
      policyRule: 'COMMERCIAL_SEPARATION',
      bankSlipUrl: 'https://private.bucket/strip',
    },
  },
];

@Injectable()
export class MockAuditRepository implements AuditRepository {
  constructor(
    @Inject(ADMIN_ALLOW_MOCK_ADAPTERS) private readonly allowMocks: boolean,
  ) {}

  private assertMockAccess(): Observable<never> | null {
    if (!isDevMode() || !this.allowMocks) {
      return throwError(() => ({
        status: 403,
        error: {
          code: 'MOCK_GOVERNANCE_DISABLED',
          detail: 'Development mock audit repository cannot execute outside dev mode.',
        },
      }));
    }
    return null;
  }

  isDevCsvExportEnabled(): boolean {
    return isDevMode() && this.allowMocks;
  }

  getAuditEvents(query: AuditLogQuery): Observable<AuditPageResult> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const q = (query.search ?? '').trim().toLowerCase();
    const entity = (query.entity ?? '').trim();
    const fromMs = query.dateFrom ? Date.parse(query.dateFrom) : NaN;
    const toMs = query.dateTo ? Date.parse(`${query.dateTo}T23:59:59Z`) : NaN;

    const filtered = SEEDED_AUDIT_EVENTS.filter((ev) => {
      if (ev.category !== query.category) return false;
      if (query.outcome && query.outcome !== 'all' && ev.outcome !== query.outcome) return false;
      if (entity && entity !== 'all' && ev.targetEntity !== entity) return false;
      const evMs = Date.parse(ev.timestampUtc);
      if (Number.isFinite(fromMs) && evMs < fromMs) return false;
      if (Number.isFinite(toMs) && evMs > toMs) return false;
      if (!q) return true;
      return (
        ev.id.toLowerCase().includes(q) ||
        ev.actionType.toLowerCase().includes(q) ||
        ev.actorName.toLowerCase().includes(q) ||
        ev.targetRecordId.toLowerCase().includes(q) ||
        ev.correlationId.toLowerCase().includes(q)
      );
    }).map(({ reason: _r, rawMetadata: _m, ...summary }) => summary);

    return of(paginateItems(filtered, query.page, query.pageSize));
  }

  getAuditEventDetail(auditEventId: string): Observable<AdminAuditEventDetail> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const match = SEEDED_AUDIT_EVENTS.find((ev) => ev.id === auditEventId);
    if (!match) {
      return throwError(() => ({
        status: 404,
        error: { code: 'AUDIT_EVENT_NOT_FOUND', detail: 'Audit record was not found.' },
      }));
    }

    const { reason, rawMetadata, ...base } = match;
    return of({
      ...base,
      reason,
      redactedMetadata: redactAuditMetadata(rawMetadata),
      redactionNotice:
        'Tokens, secrets, credentials, commercial margins, and private chat payloads are stripped before display.',
    });
  }
}
