import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiProblemError } from '../app/core/models/problem-details.model';
import {
  ADMIN_ALLOW_MOCK_ADAPTERS,
  MockAdminGovernanceAdapter,
  canExecuteMockGovernance,
} from './mock-admin-governance.adapter';

describe('MockAdminGovernanceAdapter', () => {
  it('fails closed in non-dev mode regardless of ADMIN_ALLOW_MOCK_ADAPTERS DI override', () => {
    expect(canExecuteMockGovernance(false, true)).toBe(false);
    expect(canExecuteMockGovernance(false, false)).toBe(false);
    expect(canExecuteMockGovernance(true, false)).toBe(false);
    expect(canExecuteMockGovernance(true, true)).toBe(true);
  });

  it('fails closed with 403 MOCK_GOVERNANCE_DISABLED when mock adapters are disallowed', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockAdminGovernanceAdapter,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });

    const adapter = TestBed.inject(MockAdminGovernanceAdapter);

    const calls: readonly Observable<unknown>[] = [
      adapter.getDashboardSummary('30d'),
      adapter.getUsers(),
      adapter.getProjectsMetadata(),
      adapter.getVerificationQueue(),
      adapter.getAuditLogs(),
    ];

    for (const obs$ of calls) {
      let caught: unknown = null;
      try {
        await firstValueFrom(obs$);
      } catch (err) {
        caught = err;
      }
      expect(caught instanceof ApiProblemError).toBe(true);
      expect((caught as ApiProblemError).problem.status).toBe(403);
      expect((caught as ApiProblemError).problem.errorCode).toBe('MOCK_GOVERNANCE_DISABLED');
    }
  });

  it('returns synthetic metadata-only fixtures when mock adapters are explicitly allowed', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockAdminGovernanceAdapter,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });

    const adapter = TestBed.inject(MockAdminGovernanceAdapter);
    const summary = await firstValueFrom(adapter.getDashboardSummary('30d'));
    const projects = await firstValueFrom(adapter.getProjectsMetadata());

    expect(summary.totalNonAdminUsers).toBeGreaterThan(0);
    expect(projects.length).toBeGreaterThan(0);
    expect('contractSum' in projects[0]).toBe(false);
  });
});
