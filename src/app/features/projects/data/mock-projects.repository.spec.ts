import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../core/adapters/mock-admin-governance.adapter';
import { MockProjectsRepository, canExecuteMockProjects } from './mock-projects.repository';

const FORBIDDEN_PROJECT_KEYS = [
  'contractSum',
  'budgetLkr',
  'financialProgress',
  'sitePlotAddress',
  'ownerEmail',
  'ownerPhone',
  'boqItems',
  'wageRates',
  'margin',
  'bankSlips',
  'privateChats',
  'companyAiVault',
  'sitePhotos',
];

describe('MockProjectsRepository Privacy & Security (M7-08)', () => {
  it('enforces dual production fail-closed guard even when DI overrides ADMIN_ALLOW_MOCK_ADAPTERS', async () => {
    expect(canExecuteMockProjects(false, true)).toBe(false);
    expect(canExecuteMockProjects(true, false)).toBe(false);
    expect(canExecuteMockProjects(true, true)).toBe(true);

    TestBed.configureTestingModule({
      providers: [
        MockProjectsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });
    const repo = TestBed.inject(MockProjectsRepository);

    await expect(
      firstValueFrom(
        repo.queryProjects({
          search: '',
          lifecycleStatus: 'ALL',
          district: 'ALL',
          page: 1,
          pageSize: 6,
        }),
      ),
    ).rejects.toMatchObject({ problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' } });

    await expect(firstValueFrom(repo.getProjectDetail('PRJ-2026-001'))).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });
  });

  it('returns paginated Sri Lankan metadata projections omitting all forbidden private/commercial keys', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockProjectsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });
    const repo = TestBed.inject(MockProjectsRepository);

    const page1 = await firstValueFrom(
      repo.queryProjects({
        search: '',
        lifecycleStatus: 'ALL',
        district: 'ALL',
        page: 1,
        pageSize: 6,
      }),
    );

    expect(page1.pageResult.totalCount).toBe(9);
    expect(page1.pageResult.items).toHaveLength(6);
    expect(page1.availableDistricts).toContain('Colombo');
    expect(page1.availableDistricts).toContain('Kandy');
    expect(page1.availableDistricts).toContain('Galle');

    const serializedList = JSON.stringify(page1.pageResult.items);
    for (const forbidden of FORBIDDEN_PROJECT_KEYS) {
      expect(serializedList).not.toContain(`"${forbidden}"`);
    }

    const detail = await firstValueFrom(repo.getProjectDetail('PRJ-2026-001'));
    const serializedDetail = JSON.stringify(detail);
    for (const forbidden of FORBIDDEN_PROJECT_KEYS) {
      expect(serializedDetail).not.toContain(`"${forbidden}"`);
    }

    // Search cannot infer private contacts or contract numbers
    const hiddenSearch = await firstValueFrom(
      repo.queryProjects({
        search: '+9477',
        lifecycleStatus: 'ALL',
        district: 'ALL',
        page: 1,
        pageSize: 6,
      }),
    );
    expect(hiddenSearch.pageResult.totalCount).toBe(0);

    await expect(firstValueFrom(repo.getProjectDetail('PRJ-MISSING'))).rejects.toMatchObject({
      problem: { status: 404, errorCode: 'PROJECT_NOT_FOUND' },
    });
  });
});
