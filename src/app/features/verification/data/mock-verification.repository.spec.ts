import { TestBed } from '@angular/core/testing';
import { firstValueFrom, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../core/adapters/mock-admin-governance.adapter';
import { ApiProblemError } from '../../../core/models/problem-details.model';
import { ToastService } from '../../../core/services/toast.service';
import { VerificationStore } from '../application/verification.store';
import { DEFAULT_VERIFICATION_SCOPE } from '../domain/verification.models';
import { VERIFICATION_REPOSITORY, VerificationRepository } from '../domain/verification.repository';
import { MockVerificationRepository } from './mock-verification.repository';

describe('MockVerificationRepository & VerificationStore (M7-07)', () => {
  it('fails closed with 403 MOCK_GOVERNANCE_DISABLED when ADMIN_ALLOW_MOCK_ADAPTERS is false', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });

    const repo = TestBed.inject(MockVerificationRepository);

    await expect(firstValueFrom(repo.listCases())).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });
    await expect(
      firstValueFrom(
        repo.updateChecklistItem({
          caseId: 'VER-2026-101',
          code: 'CHK-BRN',
          checked: true,
          notes: 'Checked',
          expectedRowVersion: 3,
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });
    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: 'VER-2026-101',
          decision: 'Rejected',
          reason: 'Invalid document',
          expectedRowVersion: 3,
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });
    await expect(
      firstValueFrom(repo.loadEvidencePreview('VER-2026-101', 'evf-101-brn-v2')),
    ).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });
  });

  it('enforces checklist completion, notes, stale checklist 409, Approve concurrency, and appeal separation', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });
    const repo = TestBed.inject(MockVerificationRepository);

    const cases = await firstValueFrom(repo.listCases());
    expect(cases).toHaveLength(8);

    const case101 = cases.find((c) => c.id === 'VER-2026-101')!;
    expect(case101.verificationState).toBe('Pending Review');

    // Stale checklist rowVersion returns 409 CONCURRENCY_CONFLICT without mutating state
    await expect(
      firstValueFrom(
        repo.updateChecklistItem({
          caseId: 'VER-2026-101',
          code: 'CHK-TAX',
          checked: true,
          notes: 'Stale write',
          expectedRowVersion: case101.rowVersion - 1,
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 409, errorCode: 'CONCURRENCY_CONFLICT' },
    });

    // Approving with incomplete checklist returns 422 CHECKLIST_INCOMPLETE
    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: 'VER-2026-101',
          decision: 'Verified',
          reason: 'Trying early approval',
          expectedRowVersion: case101.rowVersion,
          verifiedScope: DEFAULT_VERIFICATION_SCOPE,
          expiresAtUtc: '2028-01-01T23:59:59Z',
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 422, errorCode: 'CHECKLIST_INCOMPLETE' },
    });

    // Complete remaining checklist items with notes & bumped rowVersion
    let current = case101;
    for (const item of current.checklist.filter((c) => !c.checked)) {
      current = await firstValueFrom(
        repo.updateChecklistItem({
          caseId: current.id,
          code: item.code,
          checked: true,
          notes: `Verified ${item.code} note`,
          expectedRowVersion: current.rowVersion,
        }),
      );
    }
    expect(current.checklist.find((c) => c.code === 'CHK-TAX')?.notes).toBe('Verified CHK-TAX note');

    // Missing expiry date returns 422 EXPIRY_DATE_REQUIRED
    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: current.id,
          decision: 'Verified',
          reason: 'Verified documents without expiry',
          expectedRowVersion: current.rowVersion,
          verifiedScope: DEFAULT_VERIFICATION_SCOPE,
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 422, errorCode: 'EXPIRY_DATE_REQUIRED' },
    });

    // Stale rowVersion fails with 409 CONCURRENCY_CONFLICT
    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: current.id,
          decision: 'Verified',
          reason: 'Approved',
          expectedRowVersion: current.rowVersion - 1,
          verifiedScope: DEFAULT_VERIFICATION_SCOPE,
          expiresAtUtc: '2028-01-01T23:59:59Z',
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 409, errorCode: 'CONCURRENCY_CONFLICT' },
    });

    // Appealed case with Suspended account approves verification without un-suspending account
    const appealed = (await firstValueFrom(repo.listCases())).find((c) => c.id === 'VER-2026-108')!;
    expect(appealed.accountState).toBe('Suspended');
    let appealedUpdated = appealed;
    for (const item of appealed.checklist.filter((c) => !c.checked)) {
      appealedUpdated = await firstValueFrom(
        repo.updateChecklistItem({
          caseId: appealedUpdated.id,
          code: item.code,
          checked: true,
          notes: 'Appeal checked',
          expectedRowVersion: appealedUpdated.rowVersion,
        }),
      );
    }
    const decidedAppeal = await firstValueFrom(
      repo.submitDecision({
        caseId: appealedUpdated.id,
        decision: 'Verified',
        reason: 'Appeal evidence verified',
        expectedRowVersion: appealedUpdated.rowVersion,
        verifiedScope: DEFAULT_VERIFICATION_SCOPE,
        expiresAtUtc: '2028-06-30T23:59:59Z',
      }),
    );
    expect(decidedAppeal.verificationState).toBe('Verified');
    expect(decidedAppeal.accountState).toBe('Suspended');
    expect(decidedAppeal.appeal?.status).toBe('AppealReviewed');
  });

  it('supports Needs Information, Rejected, and Revoked transitions with state validation and account independence', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });
    const repo = TestBed.inject(MockVerificationRepository);
    const cases = await firstValueFrom(repo.listCases());

    // 1. Needs Information (VER-2026-102, Pending Review -> Needs Information)
    const case102 = cases.find((c) => c.id === 'VER-2026-102')!;
    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: case102.id,
          decision: 'Needs Information',
          reason: 'ok',
          expectedRowVersion: case102.rowVersion,
        }),
      ),
    ).rejects.toMatchObject({ problem: { status: 422, errorCode: 'DECISION_REASON_REQUIRED' } });

    const infoUpdated = await firstValueFrom(
      repo.submitDecision({
        caseId: case102.id,
        decision: 'Needs Information',
        reason: 'Upload missing CIDA renewal slip for 2026.',
        expectedRowVersion: case102.rowVersion,
      }),
    );
    expect(infoUpdated.verificationState).toBe('Needs Information');
    expect(infoUpdated.accountState).toBe('Pending');
    expect(infoUpdated.decisionHistory[0].decision).toBe('Needs Information');

    // Duplicate Needs Information returns 409 ALREADY_DECIDED
    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: infoUpdated.id,
          decision: 'Needs Information',
          reason: 'Repeat request.',
          expectedRowVersion: infoUpdated.rowVersion,
        }),
      ),
    ).rejects.toMatchObject({ problem: { status: 409, errorCode: 'ALREADY_DECIDED' } });

    // 2. Rejected (Needs Information -> Rejected)
    const rejected = await firstValueFrom(
      repo.submitDecision({
        caseId: infoUpdated.id,
        decision: 'Rejected',
        reason: 'Contractor failed to submit genuine ROC certificate.',
        expectedRowVersion: infoUpdated.rowVersion,
      }),
    );
    expect(rejected.verificationState).toBe('Rejected');
    expect(rejected.accountState).toBe('Pending');
    expect(rejected.decisionHistory).toHaveLength(infoUpdated.decisionHistory.length + 1);

    // 3. Revoked (VER-2026-104 Verified -> Revoked; invalid from Pending Review -> 422)
    const case101 = cases.find((c) => c.id === 'VER-2026-101')!;
    await expect(
      firstValueFrom(
        repo.submitDecision({
          caseId: case101.id,
          decision: 'Revoked',
          reason: 'Cannot revoke unverified firm.',
          expectedRowVersion: case101.rowVersion,
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 422, errorCode: 'INVALID_VERIFICATION_TRANSITION' },
    });

    const verifiedCase = cases.find((c) => c.id === 'VER-2026-104')!;
    expect(verifiedCase.accountState).toBe('Active');
    const revoked = await firstValueFrom(
      repo.submitDecision({
        caseId: verifiedCase.id,
        decision: 'Revoked',
        reason: 'CIDA grade suspended by regulatory notice.',
        expectedRowVersion: verifiedCase.rowVersion,
      }),
    );
    expect(revoked.verificationState).toBe('Revoked');
    expect(revoked.accountState).toBe('Active');
    expect(revoked.decisionHistory[0].reason).toContain('CIDA grade suspended');
  });

  it('maps Missing, Unsupported, ExpiredAccess, DeniedAccess, and Available evidence previews accurately', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });
    const repo = TestBed.inject(MockVerificationRepository);

    await expect(
      firstValueFrom(repo.loadEvidencePreview('VER-2026-102', 'evf-102-cida-v1')),
    ).rejects.toMatchObject({ problem: { status: 404, errorCode: 'EVIDENCE_MISSING' } });

    await expect(
      firstValueFrom(repo.loadEvidencePreview('VER-2026-101', 'evf-101-comp-v2')),
    ).rejects.toMatchObject({ problem: { status: 415, errorCode: 'EVIDENCE_UNSUPPORTED_FORMAT' } });

    await expect(
      firstValueFrom(repo.loadEvidencePreview('VER-2026-103', 'evf-103-tax-v1')),
    ).rejects.toMatchObject({ problem: { status: 410, errorCode: 'EVIDENCE_GRANT_EXPIRED' } });

    await expect(
      firstValueFrom(repo.loadEvidencePreview('VER-2026-105', 'evf-105-denied')),
    ).rejects.toMatchObject({ problem: { status: 403, errorCode: 'EVIDENCE_ACCESS_DENIED' } });

    const okPreview = await firstValueFrom(
      repo.loadEvidencePreview('VER-2026-101', 'evf-101-brn-v2'),
    );
    expect(okPreview.fileName).toBe('Apex-ROC-Form20-v2.pdf');
    expect(okPreview.summaryText).toContain('PV-00184920');
  });

  it('sanitizes CSV formula injection in dev mode and blocks local CSV export when mocks are disabled', () => {
    TestBed.configureTestingModule({
      providers: [
        VerificationStore,
        ToastService,
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: VERIFICATION_REPOSITORY, useExisting: MockVerificationRepository },
      ],
    });
    const store = TestBed.inject(VerificationStore);
    store.loadQueue();
    store.cases.update((items) => [
      { ...items[0], companyName: '=CMD("calc")' },
      ...items.slice(1),
    ]);

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const csv = store.exportQueueCsv();
    clickSpy.mockRestore();
    expect(csv).toContain(`"'=CMD(""calc"")"`);

    TestBed.resetTestingModule();
    const disabledRepo: VerificationRepository = {
      listCases: () =>
        throwError(
          () =>
            new ApiProblemError({
              type: 'about:blank',
              title: 'Forbidden',
              status: 403,
              detail: 'Disabled',
            }),
        ),
      updateChecklistItem: () => throwError(() => new Error('unused')),
      submitDecision: () => throwError(() => new Error('unused')),
      loadEvidencePreview: () => throwError(() => new Error('unused')),
    };

    TestBed.configureTestingModule({
      providers: [
        VerificationStore,
        ToastService,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
        { provide: VERIFICATION_REPOSITORY, useValue: disabledRepo },
      ],
    });
    const prodStore = TestBed.inject(VerificationStore);
    expect(prodStore.canExportLocally).toBe(false);
    expect(prodStore.exportQueueCsv()).toBeNull();
    expect(prodStore.actionError()).toContain('Production CSV export is disabled');
  });
});
