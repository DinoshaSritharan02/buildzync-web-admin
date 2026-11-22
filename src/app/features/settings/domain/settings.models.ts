export type SettingsSection = 'hub' | 'templates' | 'policies' | 'taxonomy' | 'profile';
export type ProfileSubTab = 'info' | 'security' | 'sessions';
export type ConfigStatus = 'Draft' | 'Published';
export type PolicyDocType =
  | 'Terms of Service'
  | 'Privacy Policy'
  | 'Verification Disclaimer'
  | 'Field Operations FAQ';
export type SupportedLanguage = 'en' | 'ta' | 'si';

export interface NotificationTemplateItem {
  readonly id: string;
  readonly templateKey: string;
  readonly name: string;
  readonly channel: 'Email' | 'SMS' | 'InApp';
  readonly subject: string;
  readonly body: string;
  readonly status: ConfigStatus;
  readonly version: number;
  readonly updatedAtUtc: string;
}

export interface SaveTemplatePayload {
  readonly id?: string;
  readonly templateKey: string;
  readonly name: string;
  readonly channel: 'Email' | 'SMS' | 'InApp';
  readonly subject: string;
  readonly body: string;
  readonly status: ConfigStatus;
  readonly expectedVersion: number;
}

export interface PolicyHelpDocument {
  readonly id: string;
  readonly docType: PolicyDocType;
  readonly title: string;
  readonly versionLabel: string;
  readonly language: SupportedLanguage;
  readonly contentMarkdown: string;
  readonly status: ConfigStatus;
  readonly revisionNumber: number;
  readonly publishedAtUtc: string;
}

export interface SavePolicyPayload {
  readonly id?: string;
  readonly docType: PolicyDocType;
  readonly title: string;
  readonly versionLabel: string;
  readonly language: SupportedLanguage;
  readonly contentMarkdown: string;
  readonly status: ConfigStatus;
  readonly expectedRevision: number;
}

export interface AdminProfileInfo {
  readonly userId: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly department: string;
  readonly role: 'PlatformAdmin';
  readonly accountState: 'Active' | 'Suspended';
  readonly mfaEnabled: true;
  readonly mfaMethod: string;
  readonly lastLoginUtc: string;
  readonly activeSessionCount: number;
}

export interface UpdateProfilePayload {
  readonly fullName: string;
  readonly phone: string;
  readonly department: string;
}

export interface AdminSessionRecord {
  readonly sessionId: string;
  readonly deviceLabel: string;
  readonly ipMasked: string;
  readonly issuedAtUtc: string;
  readonly lastActiveUtc: string;
  readonly isCurrent: boolean;
  readonly status: 'Active' | 'Revoked';
}

export interface ServiceCategoryItem {
  readonly id: string;
  readonly code: string;
  readonly nameEn: string;
  readonly nameTa: string;
  readonly nameSi: string;
  readonly status: 'Active' | 'Inactive';
  readonly version: number;
}

export interface CreateCategoryPayload {
  readonly code: string;
  readonly nameEn: string;
  readonly nameTa: string;
  readonly nameSi: string;
}

export interface PrivacyIsolationRule {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly description: string;
}

export interface SettingsSnapshot {
  readonly templates: readonly NotificationTemplateItem[];
  readonly policies: readonly PolicyHelpDocument[];
  readonly profile: AdminProfileInfo;
  readonly sessions: readonly AdminSessionRecord[];
  readonly categories: readonly ServiceCategoryItem[];
  readonly privacyControls: readonly PrivacyIsolationRule[];
  readonly isDevFixture: boolean;
}

export const ALLOWED_TEMPLATE_TOKENS: readonly string[] = [
  'fullName',
  'companyName',
  'caseId',
  'projectCode',
  'reasonSummary',
  'portalUrl',
];

const UNSAFE_HTML_PATTERN = /<\s*\/?\s*(script|iframe|object|embed|svg|style|link)|on\w+\s*=|javascript:/i;

export function containsUnsafeHtmlOrScript(raw: string): boolean {
  return UNSAFE_HTML_PATTERN.test(raw);
}

export function extractTemplateTokens(text: string): string[] {
  const matches = text.match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) ?? [];
  return matches.map((m) => m.replace(/^\{\{\s*|\s*\}\}$/g, ''));
}

export function validateTemplatePayload(
  payload: SaveTemplatePayload,
): { valid: boolean; error?: string } {
  if (payload.name.trim().length < 3 || payload.templateKey.trim().length < 3) {
    return { valid: false, error: 'Template key and name must each be at least 3 characters.' };
  }
  if (payload.subject.trim().length < 3 || payload.body.trim().length < 10) {
    return { valid: false, error: 'Subject and template body must be complete.' };
  }
  if (containsUnsafeHtmlOrScript(payload.subject) || containsUnsafeHtmlOrScript(payload.body)) {
    return { valid: false, error: 'Script tags, iframes, and inline event handlers are prohibited in templates.' };
  }
  const usedTokens = [
    ...extractTemplateTokens(payload.subject),
    ...extractTemplateTokens(payload.body),
  ];
  const unknown = usedTokens.find((tok) => !ALLOWED_TEMPLATE_TOKENS.includes(tok));
  if (unknown) {
    return {
      valid: false,
      error: `Disallowed placeholder token "{{${unknown}}}". Allowed: ${ALLOWED_TEMPLATE_TOKENS.join(', ')}.`,
    };
  }
  return { valid: true };
}

export function renderSafeTemplatePreview(
  subject: string,
  body: string,
  sampleVars: Record<string, string> = {
    fullName: 'A. Perera',
    companyName: 'Kandy Apex Builders Ltd',
    caseId: 'VER-2026-101',
    projectCode: 'PRJ-2026-001',
    reasonSummary: 'CIDA Grade C3 certificate valid until 2027-12-31',
    portalUrl: 'https://portal.buildzync.lk',
  },
): { subjectPreview: string; bodyPreview: string } {
  const replaceTokens = (input: string) =>
    input
      .replace(/[<>]/g, '')
      .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_full, key: string) =>
        ALLOWED_TEMPLATE_TOKENS.includes(key)
          ? (sampleVars[key] ?? `[${key}]`).replace(/[<>]/g, '')
          : `[BLOCKED:${key}]`,
      );
  return {
    subjectPreview: replaceTokens(subject),
    bodyPreview: replaceTokens(body),
  };
}

export function validatePolicyPayload(
  payload: SavePolicyPayload,
): { valid: boolean; error?: string } {
  if (payload.title.trim().length < 4 || payload.versionLabel.trim().length < 2) {
    return { valid: false, error: 'Policy title and version label are required.' };
  }
  if (payload.contentMarkdown.trim().length < 15) {
    return { valid: false, error: 'Policy Markdown content must be at least 15 characters.' };
  }
  if (containsUnsafeHtmlOrScript(payload.contentMarkdown)) {
    return {
      valid: false,
      error: 'Policy content contains blocked HTML script or event handler syntax.',
    };
  }
  return { valid: true };
}

export function sanitizePolicyPreviewText(markdown: string): string {
  return markdown
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '[BLOCKED_SCRIPT]')
    .replace(/<[^>]+>/g, '')
    .replace(/javascript:/gi, '[BLOCKED_URI]');
}

export function validateProfilePayload(
  payload: UpdateProfilePayload,
): { valid: boolean; error?: string } {
  if (payload.fullName.trim().length < 2) {
    return { valid: false, error: 'Full name must be at least 2 characters.' };
  }
  if (!/^[+\d\s()-]{7,20}$/.test(payload.phone.trim())) {
    return { valid: false, error: 'Provide a valid contact phone number (7–20 characters).' };
  }
  if (payload.department.trim().length < 2) {
    return { valid: false, error: 'Department label is required.' };
  }
  return { valid: true };
}
