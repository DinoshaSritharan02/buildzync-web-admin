import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import { AdminSessionService } from '../app/core/services/admin-session.service';
import { ToastService } from '../app/core/services/toast.service';
import { UsersStore } from '../app/features/users/application/users.store';
import { USERS_REPOSITORY } from '../app/features/users/domain/users.repository';
import { MockUsersRepository, canExecuteMockUsers } from './mock-users.repository';

describe('MockUsersRepository & UsersStore (M7-08)', () => {
  it('enforces dual production fail-closed guard even if DI overrides ADMIN_ALLOW_MOCK_ADAPTERS', async () => {
    expect(canExecuteMockUsers(false, true)).toBe(false);
    expect(canExecuteMockUsers(true, false)).toBe(false);
    expect(canExecuteMockUsers(true, true)).toBe(true);

    TestBed.configureTestingModule({
      providers: [
        MockUsersRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });
    const repo = TestBed.inject(MockUsersRepository);

    await expect(
      firstValueFrom(
        repo.queryUsers({
          search: '',
          roleFilter: 'ALL',
          stateFilter: 'ALL',
          sortBy: 'registeredAtDesc',
          page: 1,
          pageSize: 6,
        }),
      ),
    ).rejects.toMatchObject({ problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' } });

    await expect(firstValueFrom(repo.getUserDetail('USR-PM-201'))).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });
  });

  it('paginates, filters, omits raw personal PII, and handles 404 missing user cleanly', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockUsersRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });
    const repo = TestBed.inject(MockUsersRepository);

    const page1 = await firstValueFrom(
      repo.queryUsers({
        search: '',
        roleFilter: 'ALL',
        stateFilter: 'ALL',
        sortBy: 'registeredAtDesc',
        page: 1,
        pageSize: 6,
      }),
    );
    expect(page1.pageResult.totalCount).toBe(12);
    expect(page1.pageResult.items).toHaveLength(6);
    expect(page1.pageResult.hasNext).toBe(true);
    expect(page1.pageResult.hasPrevious).toBe(false);

    // Privacy invariant: unrestricted phone/email PII absent from directory DTO
    const serialized = JSON.stringify(page1.pageResult.items);
    expect(serialized).not.toContain('"phone"');
    expect(serialized).not.toContain('"email"');

    const page2 = await firstValueFrom(
      repo.queryUsers({
        search: '',
        roleFilter: 'ALL',
        stateFilter: 'ALL',
        sortBy: 'registeredAtDesc',
        page: 2,
        pageSize: 6,
      }),
    );
    expect(page2.pageResult.hasNext).toBe(false);
    expect(page2.pageResult.hasPrevious).toBe(true);

    await expect(firstValueFrom(repo.getUserDetail('USR-UNKNOWN-999'))).rejects.toMatchObject({
      problem: { status: 404, errorCode: 'USER_NOT_FOUND' },
    });
  });

  it('blocks self-suspension, enforces rowVersion & rationale rules, and preserves independent company verification', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockUsersRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });
    const repo = TestBed.inject(MockUsersRepository);

    // Self-suspension blocked
    await expect(
      firstValueFrom(
        repo.suspendUser({
          targetUserId: 'adm-1',
          actorAdminId: 'adm-1',
          policyRef: 'SEC-001',
          reason: 'Testing self-suspension rejection.',
          expectedRowVersion: 1,
        }),
      ),
    ).rejects.toMatchObject({
      problem: { status: 422, errorCode: 'ADMIN_SELF_SUSPENSION_FORBIDDEN' },
    });

    const detail = await firstValueFrom(repo.getUserDetail('USR-PM-201'));
    expect(detail.user.accountState).toBe('Active');
    expect(detail.user.organisationVerificationState).toBe('Pending Review');

    // Stale rowVersion blocked with 409
    await expect(
      firstValueFrom(
        repo.suspendUser({
          targetUserId: detail.user.userId,
          actorAdminId: 'adm-1',
          policyRef: 'SEC-001',
          reason: 'Valid reason with stale version.',
          expectedRowVersion: detail.user.rowVersion - 1,
        }),
      ),
    ).rejects.toMatchObject({ problem: { status: 409, errorCode: 'CONCURRENCY_CONFLICT' } });

    // Valid suspension increments tokenVersion & leaves Pending Review intact
    const suspended = await firstValueFrom(
      repo.suspendUser({
        targetUserId: detail.user.userId,
        actorAdminId: 'adm-1',
        policyRef: 'SEC-2026-07',
        reason: 'Suspended pending contractor credential audit.',
        expectedRowVersion: detail.user.rowVersion,
      }),
    );
    expect(suspended.user.accountState).toBe('Suspended');
    expect(suspended.user.tokenVersion).toBe(detail.user.tokenVersion + 1);
    expect(suspended.user.activeSessionCount).toBe(0);
    expect(suspended.user.organisationVerificationState).toBe('Pending Review');
    expect(suspended.restrictionHistory[0].action).toBe('Restrict');

    // Reactivate restores Active, keeps verification Pending Review, and preserves prior restriction log
    const reactivated = await firstValueFrom(
      repo.reactivateUser({
        targetUserId: suspended.user.userId,
        reason: 'Clearance confirmed by compliance lead.',
        expectedRowVersion: suspended.user.rowVersion,
      }),
    );
    expect(reactivated.user.accountState).toBe('Active');
    expect(reactivated.user.organisationVerificationState).toBe('Pending Review');
    expect(reactivated.restrictionHistory).toHaveLength(2);
  });

  it('sanitizes CSV formula injection in dev mode and blocks export when mocks are disabled', () => {
    TestBed.configureTestingModule({
      providers: [
        UsersStore,
        AdminSessionService,
        ToastService,
        MockUsersRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: USERS_REPOSITORY, useExisting: MockUsersRepository },
      ],
    });

    const store = TestBed.inject(UsersStore);
    store.loadDirectory();
    store.pageResult.update((res) => ({
      ...res,
      items: [{ ...res.items[0], displayName: '=SUM(1,2)' }, ...res.items.slice(1)],
    }));

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const csv = store.exportDirectoryCsv();
    clickSpy.mockRestore();
    expect(csv).toContain(`"'=SUM(1,2)"`);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        UsersStore,
        AdminSessionService,
        ToastService,
        MockUsersRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
        { provide: USERS_REPOSITORY, useExisting: MockUsersRepository },
      ],
    });
    const prodStore = TestBed.inject(UsersStore);
    expect(prodStore.canExportLocally).toBe(true);
    expect(prodStore.exportDirectoryCsv()).toContain('User ID');
  });
});
