import { Injectable, inject, isDevMode } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import { paginateItems } from '../app/core/models/admin-pagination.model';
import { ApiProblemError } from '../app/core/models/problem-details.model';
import {
  AdminProjectDetail,
  AdminProjectHoldRequest,
  AdminProjectsQuery,
  AdminProjectsQueryResponse,
} from '../app/features/projects/domain/projects.models';
import { ProjectsRepository } from '../app/features/projects/domain/projects.repository';

export function canExecuteMockProjects(devMode: boolean, allowMocksToken: boolean): boolean {
  return devMode && allowMocksToken;
}

function createInitialMockProjects(): AdminProjectDetail[] {
  return [
    {
      projectId: 'PRJ-2026-001',
      projectCode: 'BZ-2026-001',
      title: 'Nawala Two-Storey Residence',
      district: 'Colombo',
      categoryLabel: 'Residential New Build',
      originType: 'OwnerTender',
      lifecycleStatus: 'Active',
      complianceStatus: 'Standard',
      createdAtUtc: '2026-10-20T09:00:00Z',
      updatedAtUtc: '2026-11-15T14:20:00Z',
      ownerOrgRef: 'Owner Account USR-OWN-101 (Private Contact Redacted)',
      contractorOrgId: 'ORG-APEX-01',
      contractorOrgName: 'Apex Build Contractors (Pvt) Ltd',
      contractorCidaGrade: 'C1',
      lifecycleEvents: [
        {
          id: 'PRJEV-101',
          actionType: 'STATUS_ACTIVE',
          summary: 'Project moved to Active lifecycle status under owner/contractor workspace.',
          actorRoleLabel: 'Owner / Contractor Agreement',
          occurredAtUtc: '2026-10-25T10:30:00Z',
        },
        {
          id: 'PRJEV-102',
          actionType: 'PROJECT_REGISTERED',
          summary: 'Initial project record created in Colombo district registry.',
          actorRoleLabel: 'Project Owner',
          occurredAtUtc: '2026-10-20T09:00:00Z',
        },
      ],
    },
    {
      projectId: 'PRJ-2026-002',
      projectCode: 'BZ-2026-002',
      title: 'Peradeniya Boutique Annex',
      district: 'Kandy',
      categoryLabel: 'Residential Extension',
      originType: 'OwnerTender',
      lifecycleStatus: 'Tendering',
      complianceStatus: 'Standard',
      createdAtUtc: '2026-11-04T08:15:00Z',
      updatedAtUtc: '2026-11-16T09:45:00Z',
      ownerOrgRef: 'Owner Account USR-OWN-102 (Private Contact Redacted)',
      contractorOrgId: null,
      contractorOrgName: null,
      contractorCidaGrade: null,
      lifecycleEvents: [
        {
          id: 'PRJEV-201',
          actionType: 'TENDER_OPENED',
          summary: 'Project entered Tendering metadata stage.',
          actorRoleLabel: 'Project Owner',
          occurredAtUtc: '2026-11-05T11:00:00Z',
        },
      ],
    },
    {
      projectId: 'PRJ-2026-003',
      projectCode: 'BZ-2026-003',
      title: 'Kurunegala Logistics Warehouse',
      district: 'Kurunegala',
      categoryLabel: 'Industrial Warehouse',
      originType: 'OwnerTender',
      lifecycleStatus: 'Draft',
      complianceStatus: 'Standard',
      createdAtUtc: '2026-11-18T13:10:00Z',
      updatedAtUtc: '2026-11-18T13:10:00Z',
      ownerOrgRef: 'Owner Account USR-OWN-103 (Private Contact Redacted)',
      contractorOrgId: null,
      contractorOrgName: null,
      contractorCidaGrade: null,
      lifecycleEvents: [],
    },
    {
      projectId: 'PRJ-2026-004',
      projectCode: 'BZ-2026-004',
      title: 'Galle Fort Heritage Pavilion',
      district: 'Galle',
      categoryLabel: 'Commercial Restoration',
      originType: 'ContractorPrivate',
      lifecycleStatus: 'Completed',
      complianceStatus: 'Standard',
      createdAtUtc: '2026-06-15T07:30:00Z',
      updatedAtUtc: '2026-11-02T16:00:00Z',
      ownerOrgRef: 'Owner Account USR-OWN-104 (Private Contact Redacted)',
      contractorOrgId: 'ORG-GALLE-04',
      contractorOrgName: 'Southern Coast Builders (Pvt) Ltd',
      contractorCidaGrade: 'C1',
      lifecycleEvents: [
        {
          id: 'PRJEV-401',
          actionType: 'HANDOVER_COMPLETED',
          summary: 'Owner and Contractor confirmed project completion milestone.',
          actorRoleLabel: 'Owner / Contractor Agreement',
          occurredAtUtc: '2026-11-02T16:00:00Z',
        },
      ],
    },
    {
      projectId: 'PRJ-2026-005',
      projectCode: 'BZ-2026-005',
      title: 'Battaramulla Civic Wing',
      district: 'Colombo',
      categoryLabel: 'Commercial Office',
      originType: 'ContractorPrivate',
      lifecycleStatus: 'Active',
      complianceStatus: 'Standard',
      createdAtUtc: '2026-09-12T10:00:00Z',
      updatedAtUtc: '2026-11-14T15:00:00Z',
      ownerOrgRef: 'Verified Municipal Client Ref (Redacted)',
      contractorOrgId: 'ORG-APEX-01',
      contractorOrgName: 'Apex Build Contractors (Pvt) Ltd',
      contractorCidaGrade: 'C1',
      lifecycleEvents: [],
    },
    {
      projectId: 'PRJ-2026-006',
      projectCode: 'BZ-2026-006',
      title: 'Negombo Coastal Hub',
      district: 'Gampaha',
      categoryLabel: 'Hospitality Structural',
      originType: 'OwnerTender',
      lifecycleStatus: 'OnHold',
      complianceStatus: 'FlaggedMetadata',
      createdAtUtc: '2026-07-22T09:40:00Z',
      updatedAtUtc: '2026-11-08T12:15:00Z',
      ownerOrgRef: 'Owner Ref Redacted',
      contractorOrgId: 'ORG-NEG-07',
      contractorOrgName: 'LankaMetro MEP Solutions',
      contractorCidaGrade: 'SP',
      lifecycleEvents: [
        {
          id: 'PRJEV-601',
          actionType: 'STATUS_ON_HOLD',
          summary: 'Lifecycle placed On Hold pending contractor compliance clearance.',
          actorRoleLabel: 'System Policy Flag',
          occurredAtUtc: '2026-11-08T12:15:00Z',
        },
      ],
    },
    {
      projectId: 'PRJ-2026-007',
      projectCode: 'BZ-2026-007',
      title: 'Jaffna Cultural Annex',
      district: 'Jaffna',
      categoryLabel: 'Public Institutional',
      originType: 'OwnerTender',
      lifecycleStatus: 'OnHold',
      complianceStatus: 'FlaggedMetadata',
      createdAtUtc: '2026-10-05T08:00:00Z',
      updatedAtUtc: '2026-11-11T09:00:00Z',
      ownerOrgRef: 'Owner Ref Redacted',
      contractorOrgId: 'ORG-JAF-08',
      contractorOrgName: 'Northern Horizon Builders',
      contractorCidaGrade: 'C2',
      lifecycleEvents: [],
    },
    {
      projectId: 'PRJ-2026-008',
      projectCode: 'BZ-2026-008',
      title: 'Kandy Hillview Apartments Phase 1',
      district: 'Kandy',
      categoryLabel: 'Multi-Unit Residential',
      originType: 'ContractorPrivate',
      lifecycleStatus: 'Active',
      complianceStatus: 'Standard',
      createdAtUtc: '2026-08-30T11:25:00Z',
      updatedAtUtc: '2026-11-17T08:50:00Z',
      ownerOrgRef: 'Owner Ref Redacted',
      contractorOrgId: 'ORG-KANDY-03',
      contractorOrgName: 'Kandy Ridge Civil Engineering',
      contractorCidaGrade: 'C2',
      lifecycleEvents: [],
    },
    {
      projectId: 'PRJ-2026-009',
      projectCode: 'BZ-2026-009',
      title: 'Gampaha Medical Clinic Fit-Out',
      district: 'Gampaha',
      categoryLabel: 'Healthcare Interior',
      originType: 'OwnerTender',
      lifecycleStatus: 'Completed',
      complianceStatus: 'Standard',
      createdAtUtc: '2026-06-28T10:15:00Z',
      updatedAtUtc: '2026-10-19T14:30:00Z',
      ownerOrgRef: 'Owner Ref Redacted',
      contractorOrgId: 'ORG-SUMMIT-02',
      contractorOrgName: 'Summit Build Studio (Pvt) Ltd',
      contractorCidaGrade: 'C3',
      lifecycleEvents: [],
    },
  ];
}

/**
 * Development/test-only Projects Metadata Repository (M7-08 / ADM-SCR-005).
 * Strictly obeys ADM-PRIV-01: zero financial values, street addresses, chats, or attachments.
 * Fails closed whenever `!isDevMode()` or `!ADMIN_ALLOW_MOCK_ADAPTERS`.
 */
@Injectable()
export class MockProjectsRepository implements ProjectsRepository {
  private readonly allowMocks = inject(ADMIN_ALLOW_MOCK_ADAPTERS);
  private readonly projects: AdminProjectDetail[] = createInitialMockProjects();

  private isMockAllowed(): boolean {
    return canExecuteMockProjects(isDevMode(), this.allowMocks);
  }

  queryProjects(query: AdminProjectsQuery): Observable<AdminProjectsQueryResponse> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }

    const q = query.search.trim().toLowerCase();
    const filtered = this.projects.filter((project) => {
      if (
        query.lifecycleStatus !== 'ALL' &&
        project.lifecycleStatus !== query.lifecycleStatus
      ) {
        return false;
      }
      if (query.district !== 'ALL' && project.district !== query.district) {
        return false;
      }
      if (!q) {
        return true;
      }

      // Permitted metadata search keys only: ID, Code, Title, District
      return (
        project.projectId.toLowerCase().includes(q) ||
        project.projectCode.toLowerCase().includes(q) ||
        project.title.toLowerCase().includes(q) ||
        project.district.toLowerCase().includes(q)
      );
    });

    const listItems = filtered.map((p) => ({
      projectId: p.projectId,
      projectCode: p.projectCode,
      title: p.title,
      district: p.district,
      categoryLabel: p.categoryLabel,
      originType: p.originType,
      lifecycleStatus: p.lifecycleStatus,
      complianceStatus: p.complianceStatus,
      createdAtUtc: p.createdAtUtc,
    }));

    const availableDistricts = Array.from(new Set(this.projects.map((p) => p.district))).sort();

    return of({
      pageResult: paginateItems(listItems, query.page, query.pageSize),
      counts: {
        total: this.projects.length,
        draft: this.projects.filter((p) => p.lifecycleStatus === 'Draft').length,
        tendering: this.projects.filter((p) => p.lifecycleStatus === 'Tendering').length,
        active: this.projects.filter((p) => p.lifecycleStatus === 'Active').length,
        onHold: this.projects.filter((p) => p.lifecycleStatus === 'OnHold').length,
        completed: this.projects.filter((p) => p.lifecycleStatus === 'Completed').length,
      },
      availableDistricts,
    });
  }

  getProjectDetail(projectId: string): Observable<AdminProjectDetail> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }

    const found = this.projects.find((p) => p.projectId === projectId);
    if (!found) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/projects',
            title: 'Project not found',
            status: 404,
            detail: 'Requested project metadata record does not exist.',
            errorCode: 'PROJECT_NOT_FOUND',
          }),
      );
    }

    return of(structuredClone(found));
  }

  holdProject(
    projectId: string,
    request: AdminProjectHoldRequest,
  ): Observable<AdminProjectDetail> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }
    const idx = this.projects.findIndex((p) => p.projectId === projectId);
    if (idx < 0) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/projects',
            title: 'Project not found',
            status: 404,
            detail: 'Requested project metadata record does not exist.',
            errorCode: 'PROJECT_NOT_FOUND',
          }),
      );
    }
    const current = this.projects[idx];
    const now = new Date().toISOString();
    const updated: AdminProjectDetail = {
      ...current,
      lifecycleStatus: 'OnHold',
      updatedAtUtc: now,
      rowVersion: (current.rowVersion ?? 1) + 1,
      lifecycleEvents: [
        {
          id: `PRJEV-${Date.now()}`,
          actionType: `${current.lifecycleStatus} -> OnHold`,
          summary: `Platform Admin Hold: ${request.reason}`,
          actorRoleLabel: 'PlatformAdmin',
          occurredAtUtc: now,
        },
        ...current.lifecycleEvents,
      ],
    };
    this.projects[idx] = updated;
    return of(structuredClone(updated));
  }

  resumeProject(
    projectId: string,
    request: AdminProjectHoldRequest,
  ): Observable<AdminProjectDetail> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }
    const idx = this.projects.findIndex((p) => p.projectId === projectId);
    if (idx < 0) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/projects',
            title: 'Project not found',
            status: 404,
            detail: 'Requested project metadata record does not exist.',
            errorCode: 'PROJECT_NOT_FOUND',
          }),
      );
    }
    const current = this.projects[idx];
    const now = new Date().toISOString();
    const updated: AdminProjectDetail = {
      ...current,
      lifecycleStatus: 'Active',
      updatedAtUtc: now,
      rowVersion: (current.rowVersion ?? 1) + 1,
      lifecycleEvents: [
        {
          id: `PRJEV-${Date.now()}`,
          actionType: 'OnHold -> Active',
          summary: `Platform Admin Resume: ${request.reason}`,
          actorRoleLabel: 'PlatformAdmin',
          occurredAtUtc: now,
        },
        ...current.lifecycleEvents,
      ],
    };
    this.projects[idx] = updated;
    return of(structuredClone(updated));
  }

  private mockDisabledError<T>(): Observable<T> {
    return throwError(
      () =>
        new ApiProblemError({
          type: 'https://buildzync.example/problems/forbidden',
          title: 'Mock projects disabled',
          status: 403,
          detail: 'Development project metadata fixtures cannot execute in production builds.',
          errorCode: 'MOCK_GOVERNANCE_DISABLED',
        }),
    );
  }
}
