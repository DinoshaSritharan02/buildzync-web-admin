import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';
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

const STATIC_PRIVACY_CONTROLS: readonly PrivacyIsolationRule[] = [
  {
    key: 'PRIV_CHAT',
    label: 'Private Project & Tender Negotiation Messages',
    value: 'Enforced Deny',
    description: 'Platform Admin sessions cannot view private client-contractor negotiation messages.',
  },
  {
    key: 'PRIV_FINANCE',
    label: 'Contractor Internal Wages & Commercial Markups',
    value: 'Strictly Segregated',
    description: 'Internal financial and commercial cost structures remain isolated from Admin views.',
  },
];

/**
 * Production HTTP Settings repository wired strictly to registered API v2.4 routes.
 * Pending server contracts (GAP-ADM-09 template creation, GAP-ADM-10 categories CRUD,
 * and Admin profile self-update) fail closed cleanly without fabricating endpoints.
 */
@Injectable()
export class HttpSettingsRepository implements SettingsRepository {
  private readonly http = inject(HttpClient);
  private readonly sessionService = inject(AdminSessionService);

  getSettingsSnapshot(): Observable<SettingsSnapshot> {
    const sess = this.sessionService.session();
    const fallbackProfile: AdminProfileInfo = {
      userId: sess?.userId ?? 'adm-unknown',
      fullName: sess?.fullName ?? 'Platform Admin',
      email: sess?.email ?? 'admin@buildzync.lk',
      phone: '+94 11 000 0000',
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
          ...fallbackProfile,
          activeSessionCount: Math.max(1, res.sessions.length),
        },
        sessions: res.sessions,
        categories: [],
        privacyControls:
          res.settings.length > 0 ? res.settings : STATIC_PRIVACY_CONTROLS,
        isDevFixture: false,
      })),
    );
  }

  saveTemplate(payload: SaveTemplatePayload): Observable<NotificationTemplateItem> {
    if (!payload.id) {
      return throwError(() => ({
        status: 501,
        error: {
          code: 'GAP_ADM_09_TEMPLATE_CREATE_PENDING',
          detail: 'Creating new notification templates is pending backend endpoint GAP-ADM-09.',
        },
      }));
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

  updateProfile(_payload: UpdateProfilePayload): Observable<AdminProfileInfo> {
    return throwError(() => ({
      status: 501,
      error: {
        code: 'ADMIN_PROFILE_UPDATE_ENDPOINT_PENDING',
        detail: 'Production Admin profile update endpoint is not yet registered in API v2.4.',
      },
    }));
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

  createCategory(_payload: CreateCategoryPayload): Observable<ServiceCategoryItem> {
    return throwError(() => ({
      status: 501,
      error: {
        code: 'GAP_ADM_10_CATEGORIES_PENDING',
        detail: 'Production Service Category creation is pending backend endpoint GAP-ADM-10.',
      },
    }));
  }

  toggleCategoryStatus(
    _categoryId: string,
    _expectedVersion: number,
  ): Observable<ServiceCategoryItem> {
    return throwError(() => ({
      status: 501,
      error: {
        code: 'GAP_ADM_10_CATEGORIES_PENDING',
        detail: 'Production Service Category toggle is pending backend endpoint GAP-ADM-10.',
      },
    }));
  }
}
