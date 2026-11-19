import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import {
  AdminDashboardSummary,
  AdminProjectMetadata,
  AdminUserSummary,
  AuditLogSummary,
  DashboardPeriod,
  VerificationQueueSummary,
} from '../models/admin-governance.model';
import { AdminGovernanceGateway } from '../ports/admin-governance.port';

/**
 * Synthetic M0/M7 metadata fixtures for isolated UI & unit testing.
 * Strictly obeys ADM-PRIV-01: no contract sums, private contacts, or site diaries.
 */
@Injectable()
export class MockAdminGovernanceAdapter implements AdminGovernanceGateway {
  getDashboardSummary(period: DashboardPeriod): Observable<AdminDashboardSummary> {
    const multiplier = period === '30d' ? 1 : period === '90d' ? 2 : 3;
    const totalNonAdminUsers = 48 * multiplier;
    return of({
      period,
      totalNonAdminUsers,
      totalProjectsCount: 18 * multiplier,
      pendingVerificationCount: 5,
      unreadNotificationsCount: 3,
      userGrowthPercent: 12,
      projectGrowthPercent: 15,
      roleDistribution: [
        { roleLabel: 'Project Owners', count: 24 * multiplier, percentage: 50, colorToken: 'var(--bz-orange)' },
        { roleLabel: 'Main Contractors', count: 14 * multiplier, percentage: 29, colorToken: 'var(--bz-blue)' },
        { roleLabel: 'Contractor Staff', count: 10 * multiplier, percentage: 21, colorToken: 'var(--bz-purple)' },
      ],
    });
  }

  getUsers(): Observable<readonly AdminUserSummary[]> {
    return of([
      {
        userId: 'usr-own-101',
        fullName: 'Nimal Perera',
        email: 'nimal.fixture@example.lk',
        category: 'ProjectOwner',
        organisationName: null,
        accountState: 'Active',
        registeredAtUtc: '2026-10-12T08:30:00Z',
        tokenVersion: 2,
      },
      {
        userId: 'usr-pm-201',
        fullName: 'Kavinda Silva',
        email: 'kavinda.fixture@example.lk',
        category: 'ContractorPM',
        organisationName: 'LankaBuild Engineering (Pvt) Ltd',
        accountState: 'Active',
        registeredAtUtc: '2026-10-14T10:15:00Z',
        tokenVersion: 1,
      },
    ]);
  }

  getProjectsMetadata(): Observable<readonly AdminProjectMetadata[]> {
    return of([
      {
        projectId: 'proj-meta-001',
        projectCode: 'BZ-2026-001',
        title: 'Two-Storey Residence — Nawala',
        district: 'Colombo',
        originType: 'OwnerTender',
        lifecycleStatus: 'Active',
        contractorOrgName: 'LankaBuild Engineering (Pvt) Ltd',
        createdAtUtc: '2026-10-20T09:00:00Z',
        complianceStatus: 'Standard',
      },
    ]);
  }

  getVerificationQueue(): Observable<readonly VerificationQueueSummary[]> {
    return of([
      {
        submissionId: 'VER-2026-014',
        organisationId: 'org-014',
        companyName: 'Serendib Civil Works (Pvt) Ltd',
        brn: 'PV-00248190',
        cidaGrade: 'C2',
        verificationState: 'Pending Review',
        accountState: 'Active',
        evidenceVersion: 2,
        submittedAtUtc: '2026-11-18T06:45:00Z',
        rowVersion: 1,
      },
    ]);
  }

  getAuditLogs(): Observable<readonly AuditLogSummary[]> {
    return of([
      {
        auditEventId: 'AUD-9001',
        occurredAtUtc: '2026-11-19T08:00:00Z',
        actorDisplay: 'System Policy Engine',
        actionType: 'MFA_POLICY_ENFORCED',
        targetEntity: 'AdminSession',
        targetId: 'sess-001',
        outcome: 'Success',
        correlationId: 'corr-m0-001',
      },
    ]);
  }
}
