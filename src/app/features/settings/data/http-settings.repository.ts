import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import { AdminSessionService } from '../../../core/services/admin-session.service';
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
} from '../domain/settings.models';
import { RevokeSessionsResult, SettingsRepository } from '../domain/settings.repository';

interface ApiListResponse<T> {
  items?: readonly T[];
  sessions?: readonly unknown[];
}

function mapApiSessions(rawList: readonly unknown[]): readonly AdminSessionRecord[] {
  return rawList.map((entry, idx): AdminSessionRecord => {
    const s = (entry ?? {}) as Record<string, unknown>;
    if (typeof s['sessionId'] === 'string' && typeof s['lastActiveUtc'] === 'string') {
      return entry as AdminSessionRecord;
    }
    const isCurrent = Boolean(s['isCurrent']);
    const issuedAtUtc =
      (s['issuedAtUtc'] as string | undefined) ??
      (s['createdAt'] as string | undefined) ??
      new Date().toISOString();
    const lastActiveUtc =
      (s['lastActiveUtc'] as string | undefined) ??
      (s['lastActiveAtUtc'] as string | undefined) ??
      (s['lastActiveAt'] as string | undefined) ??
      issuedAtUtc;
    return {
      sessionId: typeof s['id'] === 'string' ? s['id'] : `sess-${idx + 1}`,
      deviceLabel: isCurrent ? 'Current Admin Browser Session' : `Secondary Session #${idx + 1}`,
      ipMasked: 'Protected',
      issuedAtUtc,
      lastActiveUtc,
      isCurrent,
      status: 'Active',
    };
  });
}

function mapApiSettings(raw: unknown): readonly PrivacyIsolationRule[] {
  const list = Array.isArray(raw) ? raw : ((raw as ApiListResponse<unknown>)?.items ?? []);
  return list.map((entry) => {
    const r = (entry ?? {}) as Record<string, unknown>;
    if (typeof r['key'] === 'string' && typeof r['label'] === 'string') {
      return entry as PrivacyIsolationRule;
    }
    const key = String(r['settingKey'] ?? r['key'] ?? 'setting');
    const kind = String(r['kind'] ?? 'OperationalToggle');
    const value = String(r['valueText'] ?? r['value'] ?? '');
    const rowVersion = Number(r['rowVersion'] ?? 1);
    return {
      key,
      label: key,
      value,
      description: `${kind} (v${rowVersion})`,
    };
  });
}

/**
 * Production HTTP Settings repository wired strictly to BuildZync Admin endpoints.
 */
@Injectable()
export class HttpSettingsRepository implements SettingsRepository {
  private readonly http = inject(HttpClient);
  private readonly sessionService = inject(AdminSessionService);

  getSettingsSnapshot(): Observable<SettingsSnapshot> {
    const sess = this.sessionService.session();
    const fallbackProfile: AdminProfileInfo = {
      userId: sess?.userId ?? '',
      fullName: sess?.fullName ?? '',
      email: sess?.email ?? '',
      phone: '',
      department: 'Platform Governance',
      role: 'PlatformAdmin',
      accountState: sess?.accountState === 'Suspended' ? 'Suspended' : 'Active',
      mfaEnabled: true,
      mfaMethod: 'Email OTP / Authenticator (Enforced)',
      lastLoginUtc: new Date().toISOString(),
      activeSessionCount: 1,
    };

    return forkJoin({
      templates: this.http
        .get<ApiListResponse<NotificationTemplateItem>>(
          ADMIN_API_ENDPOINTS.governance.notificationTemplates,
        )
        .pipe(map((r) => r?.items ?? [])),
      policies: this.http
        .get<ApiListResponse<PolicyHelpDocument>>(ADMIN_API_ENDPOINTS.governance.policies)
        .pipe(map((r) => r?.items ?? [])),
      sessions: this.http
        .get<ApiListResponse<AdminSessionRecord>>(ADMIN_API_ENDPOINTS.auth.sessions)
        .pipe(
          map((r) => mapApiSessions(r?.items ?? r?.sessions ?? [])),
          catchError(() => of([] as readonly AdminSessionRecord[])),
        ),
      categories: this.http
        .get<ApiListResponse<ServiceCategoryItem>>(ADMIN_API_ENDPOINTS.governance.categories)
        .pipe(
          map((r) => r?.items ?? []),
          catchError(() => of([] as readonly ServiceCategoryItem[])),
        ),
      settings: this.http
        .get<unknown>(ADMIN_API_ENDPOINTS.governance.settings)
        .pipe(
          map((r) => mapApiSettings(r)),
          catchError(() => of([] as readonly PrivacyIsolationRule[])),
        ),
      profile: this.http
        .get<Partial<AdminProfileInfo>>(ADMIN_API_ENDPOINTS.governance.profile)
        .pipe(catchError(() => of(null))),
    }).pipe(
      map((res) => ({
        templates: res.templates,
        policies: res.policies,
        profile: {
          ...fallbackProfile,
          ...(res.profile ?? {}),
          role: 'PlatformAdmin' as const,
          accountState:
            res.profile?.accountState === 'Suspended' ? ('Suspended' as const) : fallbackProfile.accountState,
          activeSessionCount: Math.max(
            1,
            res.sessions.length || res.profile?.activeSessionCount || 1,
          ),
        },
        sessions: res.sessions,
        categories: res.categories,
        privacyControls: res.settings,
        isDevFixture: false,
      })),
    );
  }

  saveTemplate(payload: SaveTemplatePayload): Observable<NotificationTemplateItem> {
    if (!payload.id) {
      return this.http.post<NotificationTemplateItem>(
        ADMIN_API_ENDPOINTS.governance.notificationTemplates,
        {
          templateKey: payload.templateKey?.trim() || undefined,
          name: payload.name.trim(),
          channel: payload.channel,
          subject: payload.subject.trim(),
          body: payload.body.trim(),
          status: payload.status,
        },
      );
    }
    return this.http
      .patch<NotificationTemplateItem>(
        ADMIN_API_ENDPOINTS.governance.notificationTemplateById(payload.id),
        {
          templateKey: payload.templateKey?.trim() || undefined,
          name: payload.name.trim(),
          channel: payload.channel,
          subject: payload.subject.trim(),
          body: payload.body.trim(),
          expectedVersion: payload.expectedVersion,
        },
      )
      .pipe(
        switchMap((patched) => {
          if (payload.status !== 'Published') {
            return of(patched);
          }
          return this.http.post<NotificationTemplateItem>(
            ADMIN_API_ENDPOINTS.governance.publishNotificationTemplate(patched.id),
            { expectedVersion: patched.version },
          );
        }),
      );
  }

  savePolicy(payload: SavePolicyPayload): Observable<PolicyHelpDocument> {
    return this.http.post<PolicyHelpDocument>(ADMIN_API_ENDPOINTS.governance.policies, {
      id: payload.id,
      docType: payload.docType,
      title: payload.title.trim(),
      versionLabel: payload.versionLabel.trim(),
      language: payload.language,
      contentMarkdown: payload.contentMarkdown.trim(),
      status: payload.status,
      expectedRevision: payload.expectedRevision,
    });
  }

  updateProfile(payload: UpdateProfilePayload): Observable<AdminProfileInfo> {
    return this.http
      .patch<AdminProfileInfo>(ADMIN_API_ENDPOINTS.governance.profile, payload)
      .pipe(
        map((updated) => {
          const current = this.sessionService.session();
          if (current && updated.fullName) {
            this.sessionService.setSession({ ...current, fullName: updated.fullName });
          }
          return updated;
        }),
      );
  }

  revokeOtherSessions(): Observable<RevokeSessionsResult> {
    return this.http
      .delete<{ revokedCount?: number }>(ADMIN_API_ENDPOINTS.auth.sessions)
      .pipe(
        switchMap((res) =>
          this.http.get<ApiListResponse<AdminSessionRecord>>(ADMIN_API_ENDPOINTS.auth.sessions).pipe(
            map((listRes) => ({
              revokedCount: res?.revokedCount ?? 0,
              sessions: mapApiSessions(listRes?.items ?? listRes?.sessions ?? []),
            })),
          ),
        ),
      );
  }

  createCategory(payload: CreateCategoryPayload): Observable<ServiceCategoryItem> {
    return this.http.post<ServiceCategoryItem>(ADMIN_API_ENDPOINTS.governance.categories, payload);
  }

  toggleCategoryStatus(
    categoryId: string,
    expectedVersion: number,
  ): Observable<ServiceCategoryItem> {
    return this.http.post<ServiceCategoryItem>(
      ADMIN_API_ENDPOINTS.governance.toggleCategory(categoryId),
      { expectedVersion },
    );
  }
}
