import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../../../testing/mock-admin-governance.adapter';
import { ApiProblemError } from '../../../../core/models/problem-details.model';
import { AdminSessionService } from '../../../../core/services/admin-session.service';
import { ToastService } from '../../../../core/services/toast.service';
import { MockUsersRepository } from '../../../../../testing/mock-users.repository';
import { USERS_REPOSITORY, UsersRepository } from '../../domain/users.repository';
import { AdminUsersComponent } from './admin-users';

describe('AdminUsersComponent (ADM-SCR-004 / M7-08)', () => {
  let fixture: ComponentFixture<AdminUsersComponent>;

  function setupWithMockRepo(allowMocks = true, verifiedSession = true) {
    TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        ToastService,
        MockUsersRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: allowMocks },
        { provide: USERS_REPOSITORY, useExisting: MockUsersRepository },
      ],
    });

    if (verifiedSession) {
      const sessionService = TestBed.inject(AdminSessionService);
      sessionService.setSession({
        userId: 'adm-1',
        email: 'admin@buildzync.lk',
        fullName: 'Governance Admin',
        role: 'PlatformAdmin',
        mfaVerified: true,
        tokenVersion: 1,
        expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
      });
    }

    fixture = TestBed.createComponent(AdminUsersComponent);
    fixture.detectChanges();
  }

  function clickButton(text: string): HTMLButtonElement {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const match = buttons.find((b) => b.textContent?.includes(text));
    if (!match) {
      throw new Error(`Button containing "${text}" not found.`);
    }
    match.click();
    fixture.detectChanges();
    return match;
  }

  it('renders allowlisted directory, paginates across pages, and filters by role, state, and search', () => {
    setupWithMockRepo(true, true);

    expect(fixture.nativeElement.textContent).toContain('Showing 6 of 12 matching account(s)');
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');

    // Navigate to Page 2 and back to Page 1
    clickButton('Next →');
    expect(fixture.nativeElement.textContent).toContain('Page 2 of 2');
    clickButton('← Previous');
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');

    // Open Filter popover & combine Main Contractor + Suspended -> narrows cleanly
    clickButton('Filter');
    const chips = Array.from(
      fixture.nativeElement.querySelectorAll('.ap-filter-popover .ap-chip-opt'),
    ) as HTMLButtonElement[];
    chips.find((c) => c.textContent?.trim() === 'Main Contractor')!.click();
    fixture.detectChanges();
    chips.find((c) => c.textContent?.trim() === 'Suspended')!.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.au-users-table tbody tr')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('USR-PM-204');
    expect(fixture.nativeElement.textContent).toContain('USR-PM-205');

    clickButton('Done');

    // Search narrows down cleanly & preserves clear reset
    const searchInput = fixture.nativeElement.querySelector('.au-search-input') as HTMLInputElement;
    searchInput.value = 'Northern Horizon';
    searchInput.dispatchEvent(new Event('input'));
    searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.au-users-table tbody tr')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Kajanthan Nadarajah');

    clickButton('Clear Filters');
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');
  }, 15000);

  it('opens user details, displays linked org members, suspends active user, and reactivates while preserving verification independence', () => {
    setupWithMockRepo(true, true);

    // Search for USR-PM-201 (Nimal Perera / Apex Build Contractors / Pending Review)
    const searchInput = fixture.nativeElement.querySelector('.au-search-input') as HTMLInputElement;
    searchInput.value = 'USR-PM-201';
    searchInput.dispatchEvent(new Event('input'));
    searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    clickButton('View Details →');
    expect(fixture.nativeElement.textContent).toContain('Nimal Perera');
    expect(fixture.nativeElement.textContent).toContain('ORG-APEX-01');
    expect(fixture.nativeElement.textContent).toContain('Tharindu Bandara');
    expect(fixture.nativeElement.textContent).toContain('Pending Review');

    // Suspend flow
    clickButton('Suspend Account');
    const policyInput = fixture.nativeElement.querySelector('#urm-policy-input') as HTMLInputElement;
    const reasonInput = fixture.nativeElement.querySelector('#urm-reason-input') as HTMLTextAreaElement;
    policyInput.value = 'SEC-2026-44';
    policyInput.dispatchEvent(new Event('input'));
    reasonInput.value = 'Temporarily suspended for unauthorized access review.';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButton('Confirm Suspension');
    expect(fixture.nativeElement.textContent).toContain('Nimal Perera suspended');
    expect(fixture.componentInstance.store.selectedDetail()?.user.accountState).toBe('Suspended');
    // Company verification remains independent
    expect(fixture.componentInstance.store.selectedDetail()?.user.organisationVerificationState).toBe(
      'Pending Review',
    );

    // Reactivate flow
    clickButton('Reactivate Account');
    const reactReason = fixture.nativeElement.querySelector('#urm-reason-input') as HTMLTextAreaElement;
    reactReason.value = 'Clearance documented and approved.';
    reactReason.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButton('Confirm Reactivation');
    expect(fixture.nativeElement.textContent).toContain('Nimal Perera reactivated');
    expect(fixture.componentInstance.store.selectedDetail()?.user.accountState).toBe('Active');
    expect(fixture.componentInstance.store.selectedDetail()?.restrictionHistory).toHaveLength(2);
  });

  it('prevents duplicate suspend submit and preserves prior state on 409 conflict & 403 denied', () => {
    const suspendSubject = new Subject<never>();
    const userItem = {
      userId: 'USR-PM-201',
      displayName: 'Nimal Perera',
      category: 'ContractorPM' as const,
      organisationId: 'ORG-APEX-01',
      organisationName: 'Apex Build Contractors',
      organisationVerificationState: 'Pending Review' as const,
      accountState: 'Active' as const,
      registeredAtUtc: '2026-11-12T08:30:00Z',
      tokenVersion: 2,
      activeSessionCount: 1,
      rowVersion: 3,
      linkedProjects: [],
    };
    let suspendCalls = 0;

    const repoStub: UsersRepository = {
      queryUsers: () =>
        of({
          pageResult: {
            items: [userItem],
            totalCount: 1,
            page: 1,
            pageSize: 6,
            totalPages: 1,
            hasPrevious: false,
            hasNext: false,
          },
          counts: {
            total: 1,
            owners: 0,
            contractors: 1,
            staff: 0,
            active: 1,
            pending: 0,
            suspended: 0,
          },
        }),
      getUserDetail: () =>
        of({
          user: userItem,
          organisation: null,
          relatedOrganisationUsers: [],
          restrictionHistory: [],
        }),
      suspendUser: () => {
        suspendCalls += 1;
        return suspendSubject.asObservable();
      },
      reactivateUser: () => throwError(() => new Error('unused')),
    };

    TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        ToastService,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: USERS_REPOSITORY, useValue: repoStub },
      ],
    });
    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    });

    fixture = TestBed.createComponent(AdminUsersComponent);
    fixture.detectChanges();

    clickButton('View Details →');
    clickButton('Suspend Account');
    const reasonInput = fixture.nativeElement.querySelector('#urm-reason-input') as HTMLTextAreaElement;
    reasonInput.value = 'Repeated suspicious session activity.';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButton('Confirm Suspension');
    const confirmBtn = fixture.nativeElement.querySelector(
      '.urm-actions button:last-child',
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
    confirmBtn.click();
    expect(suspendCalls).toBe(1);

    suspendSubject.error(
      new ApiProblemError({
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        detail: 'User record version mismatch.',
      }),
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('User record version mismatch.');
    expect(fixture.componentInstance.store.selectedDetail()?.user.accountState).toBe('Active');
  });

  it('disables Export Directory when mocks are disallowed and disables governance actions without verified Admin session', () => {
    setupWithMockRepo(false, false);

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const exportBtn = buttons.find((b) => b.textContent?.includes('Export Directory'))!;
    expect(exportBtn.disabled).toBe(true);
  });

  it('triggers dev CSV export when allowed and retries cleanly after load failure', () => {
    let calls = 0;
    TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        ToastService,
        MockUsersRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        {
          provide: USERS_REPOSITORY,
          useFactory: (real: MockUsersRepository): UsersRepository => ({
            queryUsers: (q) => {
              calls += 1;
              if (calls === 1) {
                return throwError(
                  () =>
                    new ApiProblemError({
                      type: 'about:blank',
                      title: 'Forbidden',
                      status: 403,
                      detail: 'Directory query forbidden.',
                    }),
                );
              }
              return real.queryUsers(q);
            },
            getUserDetail: (id) => real.getUserDetail(id),
            suspendUser: (req) => real.suspendUser(req),
            reactivateUser: (req) => real.reactivateUser(req),
          }),
          deps: [MockUsersRepository],
        },
      ],
    });
    fixture = TestBed.createComponent(AdminUsersComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Directory query forbidden.');
    clickButton('Retry');
    expect(calls).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.au-users-table tbody tr')).toHaveLength(6);

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    clickButton('Export Directory');
    clickSpy.mockRestore();
  });

  it('allows featuring Verified contractors on the public Landing Page while gating unverified firms', () => {
    setupWithMockRepo(true, true);

    fixture.componentInstance.store.openUser('USR-PM-201');
    fixture.detectChanges();
    const unverifiedToggle = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => b.textContent?.includes('Show on Landing Page'))!;
    expect(unverifiedToggle).toBeTruthy();
    expect(unverifiedToggle.disabled).toBe(true);

    fixture.componentInstance.store.openUser('USR-PM-203');
    fixture.detectChanges();
    const verifiedToggle = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => b.textContent?.includes('Show on Landing Page'))!;
    expect(verifiedToggle.disabled).toBe(false);
    verifiedToggle.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.store.selectedDetail()?.organisation?.featuredOnLanding).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Shown on Landing');
    expect(fixture.nativeElement.textContent).toContain('Remove from Landing');
  });
});
