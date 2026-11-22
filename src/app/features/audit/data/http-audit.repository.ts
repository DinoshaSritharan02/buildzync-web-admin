import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import {
  AdminAuditEvent,
  AdminAuditEventDetail,
  AuditLogQuery,
  AuditPageResult,
  redactAuditMetadata,
  sanitizeAuditValue,
} from '../domain/audit.models';
import { AuditRepository } from '../domain/audit.repository';

interface ApiAuditDetailPayload extends AdminAuditEvent {
  reason?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Production HTTP Audit Log repository wired strictly to registered API v2.4 audit endpoints.
 * Audited CSV export stays disabled in production pending server endpoint GAP-ADM-08.
 */
@Injectable()
export class HttpAuditRepository implements AuditRepository {
  private readonly http = inject(HttpClient);

  isDevCsvExportEnabled(): boolean {
    return false;
  }

  getAuditEvents(query: AuditLogQuery): Observable<AuditPageResult> {
    let params = new HttpParams()
      .set('category', query.category)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    if (query.search?.trim()) {
      params = params.set('search', query.search.trim());
    }
    if (query.outcome && query.outcome !== 'all') {
      params = params.set('outcome', query.outcome);
    }
    if (query.entity && query.entity !== 'all') {
      params = params.set('entity', query.entity);
    }
    if (query.dateFrom) {
      params = params.set('from', query.dateFrom);
    }
    if (query.dateTo) {
      params = params.set('to', query.dateTo);
    }

    return this.http.get<AuditPageResult>(ADMIN_API_ENDPOINTS.governance.auditLogs, { params });
  }

  getAuditEventDetail(auditEventId: string): Observable<AdminAuditEventDetail> {
    return this.http
      .get<ApiAuditDetailPayload>(ADMIN_API_ENDPOINTS.governance.auditLogById(auditEventId))
      .pipe(
        map((payload) => ({
          id: payload.id,
          category: payload.category,
          actionType: payload.actionType,
          actorName: payload.actorName,
          actorRole: payload.actorRole,
          targetEntity: payload.targetEntity,
          targetRecordId: payload.targetRecordId,
          outcome: payload.outcome,
          correlationId: payload.correlationId,
          summary: sanitizeAuditValue(payload.summary),
          timestampUtc: payload.timestampUtc,
          sourceIpMasked: payload.sourceIpMasked,
          reason: payload.reason ? sanitizeAuditValue(payload.reason) : undefined,
          redactedMetadata: redactAuditMetadata(payload.metadata),
          redactionNotice:
            'Authoritative server redaction applied; UI defense-in-depth filtered sensitive attributes.',
        })),
      );
  }
}
