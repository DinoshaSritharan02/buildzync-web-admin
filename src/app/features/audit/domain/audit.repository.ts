import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminAuditEventDetail, AuditLogQuery, AuditPageResult } from './audit.models';

/**
 * Append-only read-only Audit Log repository boundary.
 * Mutation, deletion, and purge operations are intentionally absent per governance policy.
 */
export interface AuditRepository {
  getAuditEvents(query: AuditLogQuery): Observable<AuditPageResult>;
  getAuditEventDetail(auditEventId: string): Observable<AdminAuditEventDetail>;
  isDevCsvExportEnabled(): boolean;
}

export const AUDIT_REPOSITORY = new InjectionToken<AuditRepository>('AUDIT_REPOSITORY');
