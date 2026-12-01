import { Inject, Injectable, isDevMode } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import {
  AdminProfileInfo,
  AdminSessionRecord,
  CreateCategoryPayload,
  NotificationTemplateItem,
  PolicyHelpDocument,
  PrivacyIsolationRule,
  SavePolicyPayload,
  SaveTemplatePayload,
  ServiceCategoryItem,
  SettingsSnapshot,
  UpdateProfilePayload,
  validatePolicyPayload,
  validateProfilePayload,
  validateTemplatePayload,
} from '../app/features/settings/domain/settings.models';
import { RevokeSessionsResult, SettingsRepository } from '../app/features/settings/domain/settings.repository';

const INITIAL_TEMPLATES: readonly NotificationTemplateItem[] = [
  {
    id: 'tpl-01',
    templateKey: 'VERIFICATION_APPROVED',
    name: 'Business Verification Approved',
    channel: 'Email',
    subject: 'BuildZync Verification Approved — {{companyName}} ({{caseId}})',
    body: 'Dear {{fullName}}, your business profile for {{companyName}} under case {{caseId}} is verified. {{reasonSummary}}',
    status: 'Published',
    version: 2,
    updatedAtUtc: '2026-11-18T10:00:00Z',
  },
  {
    id: 'tpl-02',
    templateKey: 'VERIFICATION_NEEDS_INFO',
    name: 'Verification Clarification Requested',
    channel: 'InApp',
    subject: 'Action Required for {{caseId}}',
    body: 'Hello {{fullName}}, additional compliance documents are required for {{companyName}}: {{reasonSummary}}.',
    status: 'Draft',
    version: 1,
    updatedAtUtc: '2026-11-20T14:20:00Z',
  },
];

const INITIAL_POLICIES: readonly PolicyHelpDocument[] = [
  {
    id: 'pol-01',
    docType: 'Privacy Policy',
    title: 'Platform Admin Zero-Trust Privacy Policy',
    versionLabel: 'v2.4',
    language: 'en',
    contentMarkdown:
      '# Privacy Isolation\nPlatform Administrators cannot inspect private project chats, contractor internal wages, or commercial tender markups.',
    status: 'Published',
    revisionNumber: 3,
    publishedAtUtc: '2026-11-15T08:00:00Z',
  },
  {
    id: 'pol-02',
    docType: 'Verification Disclaimer',
    title: 'வணிகச் சரிபார்ப்பு பொறுப்புத்துறப்பு (Verification Disclaimer)',
    versionLabel: 'v1.2',
    language: 'ta',
    contentMarkdown:
      '# சரிபார்ப்பு வரம்பு\nBuildZync ஆவணச் சரிபார்ப்பு என்பது ஒப்பந்த அனுமதி அல்ல; சட்டப்பூர்வ இணக்கத்திற்கானது மட்டுமே.',
    status: 'Draft',
    revisionNumber: 1,
    publishedAtUtc: '2026-11-19T12:00:00Z',
  },
];

const INITIAL_PROFILE: AdminProfileInfo = {
  userId: 'adm-1',
  fullName: 'Anura Perera',
  email: 'admin@buildzync.lk',
  phone: '+94 11 245 8890',
  department: 'Platform Governance & Compliance',
  role: 'PlatformAdmin',
  accountState: 'Active',
  mfaEnabled: true,
  mfaMethod: 'Authenticator App (TOTP) Enforced',
  lastLoginUtc: '2026-11-22T05:00:00Z',
  activeSessionCount: 3,
};

const INITIAL_SESSIONS: readonly AdminSessionRecord[] = [
  {
    sessionId: 'ses-cur-01',
    deviceLabel: 'Chrome on Windows 11 (Current Console)',
    ipMasked: '103.247.***.14',
    issuedAtUtc: '2026-11-22T05:00:00Z',
    lastActiveUtc: '2026-11-22T07:05:00Z',
    isCurrent: true,
    status: 'Active',
  },
  {
    sessionId: 'ses-oth-02',
    deviceLabel: 'Edge on Compliance Workstation #2',
    ipMasked: '103.247.***.29',
    issuedAtUtc: '2026-11-21T09:12:00Z',
    lastActiveUtc: '2026-11-21T18:30:00Z',
    isCurrent: false,
    status: 'Active',
  },
  {
    sessionId: 'ses-oth-03',
    deviceLabel: 'Mobile Browser — Colombo HQ VPN',
    ipMasked: '103.247.***.88',
    issuedAtUtc: '2026-11-20T14:05:00Z',
    lastActiveUtc: '2026-11-20T20:10:00Z',
    isCurrent: false,
    status: 'Active',
  },
];

const INITIAL_CATEGORIES: readonly ServiceCategoryItem[] = [
  {
    id: 'cat-01',
    code: 'CIV-STRUCT',
    nameEn: 'Structural Civil Works',
    nameTa: 'கட்டமைப்பு சிவில் பணிகள்',
    nameSi: 'ව්‍යුහාත්මක සිවිල් ඉදිකිරීම්',
    status: 'Active',
    version: 1,
  },
  {
    id: 'cat-02',
    code: 'MEP-ELECT',
    nameEn: 'Electrical & MEP Systems',
    nameTa: 'மின்சாரம் மற்றும் MEP அமைப்புகள்',
    nameSi: 'විදුලි සහ MEP පද්ධති',
    status: 'Active',
    version: 1,
  },
  {
    id: 'cat-03',
    code: 'HVAC-IND',
    nameEn: 'Industrial HVAC Installation',
    nameTa: 'தொழில்துறை HVAC நிறுவல்',
    nameSi: 'කාර්මික HVAC ස්ථාපනය',
    status: 'Inactive',
    version: 2,
  },
];

const READONLY_PRIVACY_RULES: readonly PrivacyIsolationRule[] = [
  {
    key: 'PRIV_CHAT',
    label: 'Private Project & Tender Negotiation Messages',
    value: 'Enforced Deny',
    description: 'Platform Admin sessions cannot view private message threads between Clients and Contractors.',
  },
  {
    key: 'PRIV_FINANCE',
    label: 'Contractor Internal Wages & Commercial Markups',
    value: 'Strictly Segregated',
    description: 'Private cost sheets, payroll, and margin calculations remain isolated from Admin views.',
  },
  {
    key: 'PRIV_APPROVALS',
    label: 'Site Engineering & Contractual Sign-Offs',
    value: 'Read-Only Metadata',
    description: 'Admins govern account/verification compliance only and cannot execute project approvals.',
  },
];

@Injectable()
export class MockSettingsRepository implements SettingsRepository {
  private templates: NotificationTemplateItem[] = [...INITIAL_TEMPLATES];
  private policies: PolicyHelpDocument[] = [...INITIAL_POLICIES];
  private profile: AdminProfileInfo = { ...INITIAL_PROFILE };
  private sessions: AdminSessionRecord[] = [...INITIAL_SESSIONS];
  private categories: ServiceCategoryItem[] = [...INITIAL_CATEGORIES];

  constructor(
    @Inject(ADMIN_ALLOW_MOCK_ADAPTERS) private readonly allowMocks: boolean,
  ) {}

  private assertMockAccess(): Observable<never> | null {
    if (!isDevMode() || !this.allowMocks) {
      return throwError(() => ({
        status: 403,
        error: {
          code: 'MOCK_GOVERNANCE_DISABLED',
          detail: 'Development mock settings repository cannot execute outside dev mode.',
        },
      }));
    }
    return null;
  }

  getSettingsSnapshot(): Observable<SettingsSnapshot> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;
    return of({
      templates: [...this.templates],
      policies: [...this.policies],
      profile: { ...this.profile },
      sessions: [...this.sessions],
      categories: [...this.categories],
      privacyControls: READONLY_PRIVACY_RULES,
      isDevFixture: true,
    });
  }

  saveTemplate(payload: SaveTemplatePayload): Observable<NotificationTemplateItem> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const valid = validateTemplatePayload(payload);
    if (!valid.valid) {
      return throwError(() => ({
        status: 422,
        error: { code: 'INVALID_TEMPLATE', detail: valid.error },
      }));
    }

    const nowIso = new Date().toISOString();
    if (!payload.id) {
      if (this.templates.some((t) => t.templateKey === payload.templateKey.trim().toUpperCase())) {
        return throwError(() => ({
          status: 409,
          error: { code: 'DUPLICATE_TEMPLATE_KEY', detail: 'Template key already exists.' },
        }));
      }
      const created: NotificationTemplateItem = {
        id: `tpl-${String(this.templates.length + 1).padStart(2, '0')}`,
        templateKey: payload.templateKey.trim().toUpperCase(),
        name: payload.name.trim(),
        channel: payload.channel,
        subject: payload.subject.trim(),
        body: payload.body.trim(),
        status: payload.status,
        version: 1,
        updatedAtUtc: nowIso,
      };
      this.templates = [created, ...this.templates];
      return of(created);
    }

    const existing = this.templates.find((t) => t.id === payload.id);
    if (!existing) {
      return throwError(() => ({
        status: 404,
        error: { code: 'TEMPLATE_NOT_FOUND', detail: 'Template not found.' },
      }));
    }
    if (existing.version !== payload.expectedVersion) {
      return throwError(() => ({
        status: 409,
        error: {
          code: 'VERSION_CONFLICT',
          detail: `Template version conflict: expected v${payload.expectedVersion}, server has v${existing.version}.`,
        },
      }));
    }

    const updated: NotificationTemplateItem = {
      ...existing,
      name: payload.name.trim(),
      channel: payload.channel,
      subject: payload.subject.trim(),
      body: payload.body.trim(),
      status: payload.status,
      version: existing.version + 1,
      updatedAtUtc: nowIso,
    };
    this.templates = this.templates.map((t) => (t.id === updated.id ? updated : t));
    return of(updated);
  }

  savePolicy(payload: SavePolicyPayload): Observable<PolicyHelpDocument> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const valid = validatePolicyPayload(payload);
    if (!valid.valid) {
      return throwError(() => ({
        status: 422,
        error: { code: 'INVALID_POLICY', detail: valid.error },
      }));
    }

    const nowIso = new Date().toISOString();
    if (!payload.id) {
      const created: PolicyHelpDocument = {
        id: `pol-${String(this.policies.length + 1).padStart(2, '0')}`,
        docType: payload.docType,
        title: payload.title.trim(),
        versionLabel: payload.versionLabel.trim(),
        language: payload.language,
        contentMarkdown: payload.contentMarkdown.trim(),
        status: payload.status,
        revisionNumber: 1,
        publishedAtUtc: nowIso,
      };
      this.policies = [created, ...this.policies];
      return of(created);
    }

    const existing = this.policies.find((p) => p.id === payload.id);
    if (!existing) {
      return throwError(() => ({
        status: 404,
        error: { code: 'POLICY_NOT_FOUND', detail: 'Policy record not found.' },
      }));
    }
    if (existing.revisionNumber !== payload.expectedRevision) {
      return throwError(() => ({
        status: 409,
        error: {
          code: 'REVISION_CONFLICT',
          detail: `Policy revision conflict: expected r${payload.expectedRevision}, server has r${existing.revisionNumber}.`,
        },
      }));
    }

    const updated: PolicyHelpDocument = {
      ...existing,
      docType: payload.docType,
      title: payload.title.trim(),
      versionLabel: payload.versionLabel.trim(),
      language: payload.language,
      contentMarkdown: payload.contentMarkdown.trim(),
      status: payload.status,
      revisionNumber: existing.revisionNumber + 1,
      publishedAtUtc: nowIso,
    };
    this.policies = this.policies.map((p) => (p.id === updated.id ? updated : p));
    return of(updated);
  }

  updateProfile(payload: UpdateProfilePayload): Observable<AdminProfileInfo> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const valid = validateProfilePayload(payload);
    if (!valid.valid) {
      return throwError(() => ({
        status: 422,
        error: { code: 'INVALID_PROFILE', detail: valid.error },
      }));
    }

    // Explicitly ignores any client escalation attempts; email & role remain server-owned.
    this.profile = {
      ...this.profile,
      fullName: payload.fullName.trim(),
      phone: payload.phone.trim(),
      department: payload.department.trim(),
    };
    return of({ ...this.profile });
  }

  revokeOtherSessions(): Observable<RevokeSessionsResult> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const activeOthers = this.sessions.filter((s) => !s.isCurrent && s.status === 'Active').length;
    this.sessions = this.sessions.map((s) =>
      s.isCurrent ? s : { ...s, status: 'Revoked' as const },
    );
    this.profile = {
      ...this.profile,
      activeSessionCount: this.sessions.filter((s) => s.status === 'Active').length,
    };
    return of({
      revokedCount: activeOthers,
      sessions: [...this.sessions],
      simulationNote:
        'Development simulation: real backend JWT tokenVersion invalidation runs via DELETE /v1/me/sessions.',
    });
  }

  createCategory(payload: CreateCategoryPayload): Observable<ServiceCategoryItem> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const code = payload.code.trim().toUpperCase();
    const nameEn = payload.nameEn.trim();
    const nameTa = payload.nameTa.trim();
    const nameSi = payload.nameSi.trim();

    if (code.length < 3 || !nameEn || !nameTa || !nameSi) {
      return throwError(() => ({
        status: 422,
        error: {
          code: 'INVALID_CATEGORY',
          detail: 'Code plus all three trilingual labels (English, Tamil, Sinhala) are required.',
        },
      }));
    }
    if (this.categories.some((c) => c.code === code || c.nameEn.toLowerCase() === nameEn.toLowerCase())) {
      return throwError(() => ({
        status: 409,
        error: { code: 'DUPLICATE_CATEGORY', detail: 'Category code or English label already exists.' },
      }));
    }

    const created: ServiceCategoryItem = {
      id: `cat-${String(this.categories.length + 1).padStart(2, '0')}`,
      code,
      nameEn,
      nameTa,
      nameSi,
      status: 'Active',
      version: 1,
    };
    this.categories = [...this.categories, created];
    return of(created);
  }

  toggleCategoryStatus(categoryId: string, expectedVersion: number): Observable<ServiceCategoryItem> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const existing = this.categories.find((c) => c.id === categoryId);
    if (!existing) {
      return throwError(() => ({
        status: 404,
        error: { code: 'CATEGORY_NOT_FOUND', detail: 'Service category was not found.' },
      }));
    }
    if (existing.version !== expectedVersion) {
      return throwError(() => ({
        status: 409,
        error: {
          code: 'CATEGORY_VERSION_CONFLICT',
          detail: `Category version conflict: expected v${expectedVersion}, server has v${existing.version}.`,
        },
      }));
    }

    const updated: ServiceCategoryItem = {
      ...existing,
      status: existing.status === 'Active' ? 'Inactive' : 'Active',
      version: existing.version + 1,
    };
    this.categories = this.categories.map((c) => (c.id === updated.id ? updated : c));
    return of(updated);
  }
}
