import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../core/adapters/mock-admin-governance.adapter';
import { ToastService } from '../../../core/services/toast.service';
import { VerificationStore } from '../application/verification.store';
import { DEFAULT_VERIFICATION_SCOPE } from '../domain/verification.models';
import { VERIFICATION_REPOSITORY } from '../domain/verification.repository';
import {
  MockVerificationRepository,
  canExecuteMockVerification,
} from './mock-verification.repository';

describe('MockVerificationRepository Production Security Guard', () => {
  it('fails closed in non-dev mode regardless of ADMIN_ALLOW_MOCK_ADAPTERS DI override', () => {
    expect(canExecuteMockVerification(false, true)).toBe(false);
    expect(canExecuteMockVerification(false, false)).toBe(false);
    expect(canExecuteMockVerification(true, false)).toBe(false);
    expect(canExecuteMockVerification(true, true)).toBe(true);
  });

  it('rejects all repository mutations and disables CSV export when ADMIN_ALLOW_MOCK_ADAPTERS is false', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockVerificationRepository,
        VerificationStore,
        ToastService,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
        { provide: VERIFICATION_REPOSITORY, useExisting: MockVerificationRepository },
      ],
    });

    const repo = TestBed.inject(MockVerificationRepository);
    const store = TestBed.inject(VerificationStore);

    await expect(firstValueFrom(repo.listCases())).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });

    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: 'VER-2026-101',
          decision: 'Verified',
          reason: 'Should never succeed when mocks disabled',
          expectedRowVersion: 3,
          verifiedScope: DEFAULT_VERIFICATION_SCOPE,
          expiresAtUtc: '2028-01-01T23:59:59Z',
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });

    expect(store.canExportLocally).toBe(false);
    expect(store.exportQueueCsv()).toBeNull();
    expect(store.actionError()).toContain('Production CSV export is disabled');
  });
});
