import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../core/adapters/mock-admin-governance.adapter';
import { MockSettingsRepository } from './mock-settings.repository';

describe('MockSettingsRepository (M7-09)', () => {
  it('blocks settings reads and mutations when ADMIN_ALLOW_MOCK_ADAPTERS is false', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockSettingsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });

    const repo = TestBed.inject(MockSettingsRepository);
    await expect(firstValueFrom(repo.getSettingsSnapshot())).rejects.toMatchObject({
      status: 403,
      error: { code: 'MOCK_GOVERNANCE_DISABLED' },
    });
  });

  it('enforces version conflict detection on templates/policies and rejects script injection', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockSettingsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });

    const repo = TestBed.inject(MockSettingsRepository);

    await expect(
      firstValueFrom(
        repo.saveTemplate({
          id: 'tpl-01',
          templateKey: 'VERIFICATION_APPROVED',
          name: 'XSS Test',
          channel: 'Email',
          subject: 'Hello <script>alert(1)</script>',
          body: 'Long enough body text for check',
          status: 'Draft',
          expectedVersion: 2,
        }),
      ),
    ).rejects.toMatchObject({ status: 422, error: { code: 'INVALID_TEMPLATE' } });

    await expect(
      firstValueFrom(
        repo.saveTemplate({
          id: 'tpl-01',
          templateKey: 'VERIFICATION_APPROVED',
          name: 'Stale Version Check',
          channel: 'Email',
          subject: 'Valid {{companyName}}',
          body: 'Updated valid template body {{caseId}}',
          status: 'Draft',
          expectedVersion: 1, // current is 2
        }),
      ),
    ).rejects.toMatchObject({ status: 409, error: { code: 'VERSION_CONFLICT' } });

    await expect(
      firstValueFrom(
        repo.savePolicy({
          id: 'pol-01',
          docType: 'Privacy Policy',
          title: 'Stale Policy',
          versionLabel: 'v2.4',
          language: 'en',
          contentMarkdown: '# Updated markdown content safely',
          status: 'Published',
          expectedRevision: 1, // current is 3
        }),
      ),
    ).rejects.toMatchObject({ status: 409, error: { code: 'REVISION_CONFLICT' } });
  });

  it('prevents duplicate category creation and simulates revoking only non-current sessions', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockSettingsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });

    const repo = TestBed.inject(MockSettingsRepository);

    await expect(
      firstValueFrom(
        repo.createCategory({
          code: 'CIV-STRUCT',
          nameEn: 'Structural Civil Works',
          nameTa: 'Ta',
          nameSi: 'Si',
        }),
      ),
    ).rejects.toMatchObject({ status: 409, error: { code: 'DUPLICATE_CATEGORY' } });

    const revResult = await firstValueFrom(repo.revokeOtherSessions());
    expect(revResult.revokedCount).toBe(2);
    expect(revResult.sessions.find((s) => s.isCurrent)?.status).toBe('Active');
    expect(revResult.sessions.filter((s) => !s.isCurrent).every((s) => s.status === 'Revoked')).toBe(
      true,
    );
  });
});
