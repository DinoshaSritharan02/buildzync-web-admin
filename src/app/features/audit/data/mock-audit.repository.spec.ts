import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../core/adapters/mock-admin-governance.adapter';
import { MockAuditRepository } from './mock-audit.repository';

describe('MockAuditRepository (M7-09)', () => {
  it('blocks audit reads when ADMIN_ALLOW_MOCK_ADAPTERS is false and disables dev CSV export', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockAuditRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });

    const repo = TestBed.inject(MockAuditRepository);
    expect(repo.isDevCsvExportEnabled()).toBe(false);

    await expect(
      firstValueFrom(repo.getAuditEvents({ category: 'activity', page: 1, pageSize: 5 })),
    ).rejects.toMatchObject({ status: 403, error: { code: 'MOCK_GOVERNANCE_DISABLED' } });
  });

  it('strips sensitive tokens, secrets, MFA codes, and commercial wages from detail metadata', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockAuditRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });

    const repo = TestBed.inject(MockAuditRepository);
    const verDetail = await firstValueFrom(repo.getAuditEventDetail('aud-901'));
    const verKeys = verDetail.redactedMetadata.map((a) => a.key);
    expect(verKeys).toContain('previousState');
    expect(verKeys).not.toContain('accessToken');
    expect(verKeys).not.toContain('internalMarginNote');

    const secDetail = await firstValueFrom(repo.getAuditEventDetail('aud-906'));
    const secKeys = secDetail.redactedMetadata.map((a) => a.key);
    expect(secKeys).toContain('policyRule');
    expect(secKeys).not.toContain('privateChatPayload');
    expect(secKeys).not.toContain('contractorWageMargin');
  });
});
