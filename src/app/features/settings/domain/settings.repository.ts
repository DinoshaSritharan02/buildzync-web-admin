import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminProfileInfo,
  AdminSessionRecord,
  CreateCategoryPayload,
  NotificationTemplateItem,
  PolicyHelpDocument,
  SavePolicyPayload,
  SaveTemplatePayload,
  ServiceCategoryItem,
  SettingsSnapshot,
  UpdateProfilePayload,
} from './settings.models';

export interface RevokeSessionsResult {
  readonly revokedCount: number;
  readonly sessions: readonly AdminSessionRecord[];
  readonly simulationNote?: string;
}

export interface SettingsRepository {
  getSettingsSnapshot(): Observable<SettingsSnapshot>;
  saveTemplate(payload: SaveTemplatePayload): Observable<NotificationTemplateItem>;
  savePolicy(payload: SavePolicyPayload): Observable<PolicyHelpDocument>;
  updateProfile(payload: UpdateProfilePayload): Observable<AdminProfileInfo>;
  revokeOtherSessions(): Observable<RevokeSessionsResult>;
  createCategory(payload: CreateCategoryPayload): Observable<ServiceCategoryItem>;
  toggleCategoryStatus(categoryId: string, expectedVersion: number): Observable<ServiceCategoryItem>;
}

export const SETTINGS_REPOSITORY = new InjectionToken<SettingsRepository>('SETTINGS_REPOSITORY');
