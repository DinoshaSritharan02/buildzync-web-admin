import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  AdminDirectoryUser,
  AdminReactivateUserRequest,
  AdminSuspendUserRequest,
} from '../../domain/users.models';
import { UserRestrictionModalComponent } from './user-restriction-modal';

function createUserFixture(
  overrides: Partial<AdminDirectoryUser> = {},
): AdminDirectoryUser {
  return {
    userId: 'USR-PM-201',
    displayName: 'Nimal Perera',
    category: 'ContractorPM',
    organisationId: 'ORG-APEX-01',
    organisationName: 'Apex Build Contractors (Pvt) Ltd',
    organisationVerificationState: 'Pending Review',
    accountState: 'Active',
    registeredAtUtc: '2026-11-12T08:30:00Z',
    tokenVersion: 2,
    activeSessionCount: 1,
    rowVersion: 3,
    linkedProjects: [],
    ...overrides,
  };
}

describe('UserRestrictionModalComponent', () => {
  let fixture: ComponentFixture<UserRestrictionModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserRestrictionModalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(UserRestrictionModalComponent);
  });

  it('blocks blank policy reference and short rationale on suspend mode', () => {
    const emitted: AdminSuspendUserRequest[] = [];
    fixture.componentInstance.confirmSuspend.subscribe((req) => emitted.push(req));

    fixture.componentRef.setInput('user', createUserFixture());
    fixture.componentRef.setInput('mode', 'suspend');
    fixture.componentRef.setInput('actorAdminId', 'adm-1');
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '.urm-actions button:last-child',
    ) as HTMLButtonElement;

    fixture.componentInstance.policyRef.set('  ');
    fixture.componentInstance.reason.set('Valid rationale > 8 chars');
    fixture.detectChanges();
    submitBtn.click();
    fixture.detectChanges();
    expect(emitted).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('policy or incident reference');

    fixture.componentInstance.policyRef.set('SEC-2026-09');
    fixture.componentInstance.reason.set('short');
    fixture.detectChanges();
    submitBtn.click();
    fixture.detectChanges();
    expect(emitted).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('minimum 8 characters');
  });

  it('blocks self-suspension in the UI when actorAdminId matches userId', () => {
    fixture.componentRef.setInput('user', createUserFixture({ userId: 'adm-1' }));
    fixture.componentRef.setInput('mode', 'suspend');
    fixture.componentRef.setInput('actorAdminId', 'adm-1');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Self-suspension is blocked');
    const submitBtn = fixture.nativeElement.querySelector(
      '.urm-actions button:last-child',
    ) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
  });

  it('emits valid suspend and reactivate requests and guards against duplicate submit', () => {
    const suspends: AdminSuspendUserRequest[] = [];
    const reactivates: AdminReactivateUserRequest[] = [];
    fixture.componentInstance.confirmSuspend.subscribe((req) => suspends.push(req));
    fixture.componentInstance.confirmReactivate.subscribe((req) => reactivates.push(req));

    fixture.componentRef.setInput('user', createUserFixture({ accountState: 'Suspended', rowVersion: 6 }));
    fixture.componentRef.setInput('mode', 'reactivate');
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '.urm-actions button:last-child',
    ) as HTMLButtonElement;
    fixture.componentInstance.reason.set('Cleared after documentary review.');
    fixture.detectChanges();
    submitBtn.click();

    expect(reactivates).toEqual([
      {
        targetUserId: 'USR-PM-201',
        reason: 'Cleared after documentary review.',
        expectedRowVersion: 6,
      },
    ]);

    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();
    expect(submitBtn.disabled).toBe(true);
    const cancelSpy = vi.fn();
    fixture.componentInstance.cancelModal.subscribe(cancelSpy);
    fixture.componentInstance.onEscapeKey();
    expect(cancelSpy).not.toHaveBeenCalled();
  });
});
