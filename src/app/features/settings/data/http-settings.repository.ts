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
    const profile: AdminProfileInfo = {
      userId: sess?.userId ?? '',
      fullName: sess?.fullName ?? '',
      email: sess?.email ?? '',
      phone: '',
      department: 'Platform Governance',
      role: 'PlatformAdmin',
      accountState: sess?.accountState === 'Suspended' ? 'Suspended' : 'Active',
      mfaEnabled: true,
      mfaMethod: 'Authenticator App (TOTP) Enforced',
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
          map((r) => r?.items ?? []),
          catchError(() => of([] as readonly AdminSessionRecord[])),
        ),
      categories: this.http
        .get<ApiListResponse<ServiceCategoryItem>>('/v1/admin/categories')
        .pipe(
          map((r) => r?.items ?? []),
          catchError(() => of([] as readonly ServiceCategoryItem[])),
        ),
      settings: this.http
        .get<ApiListResponse<PrivacyIsolationRule>>(ADMIN_API_ENDPOINTS.governance.settings)
        .pipe(
          map((r) => r?.items ?? []),
          catchError(() => of([] as readonly PrivacyIsolationRule[])),
        ),
    }).pipe(
      map((res) => ({
        templates: res.templates,
        policies: res.policies,
        profile: {
          ...profile,
          activeSessionCount: Math.max(1, res.sessions.length),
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
          name: payload.name.trim(),
          channel: payload.channel,
          subject: payload.subject.trim(),
          body: payload.body.trim(),
        },
      );
    }
    return this.http
      .patch<NotificationTemplateItem>(
        ADMIN_API_ENDPOINTS.governance.notificationTemplateById(payload.id),
        {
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
    return this.http.patch<AdminProfileInfo>('/v1/admin/profile', payload);
  }

  revokeOtherSessions(): Observable<RevokeSessionsResult> {
    return this.http
      .delete<{ revokedCount?: number }>(ADMIN_API_ENDPOINTS.auth.sessions)
      .pipe(
        switchMap((res) =>
          this.http.get<ApiListResponse<AdminSessionRecord>>(ADMIN_API_ENDPOINTS.auth.sessions).pipe(
            map((listRes) => ({
              revokedCount: res?.revokedCount ?? 0,
              sessions: listRes?.items ?? [],
            })),
          ),
        ),
      );
  }

  createCategory(payload: CreateCategoryPayload): Observable<ServiceCategoryItem> {
    return this.http.post<ServiceCategoryItem>('/v1/admin/categories', payload);
  }

  toggleCategoryStatus(
    categoryId: string,
    expectedVersion: number,
  ): Observable<ServiceCategoryItem> {
    return this.http.post<ServiceCategoryItem>(
      `/v1/admin/categories/${encodeURIComponent(categoryId)}/toggle`,
      { expectedVersion },
    );
  }
}
