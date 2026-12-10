import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  DEFAULT_VERIFICATION_SCOPE,
  VerificationCaseDetail,
  VerificationDecisionRequest,
} from '../../domain/verification.models';
import { VerificationDecisionModalComponent } from './verification-decision-modal';

function createCaseFixture(
  overrides: Partial<VerificationCaseDetail> = {},
): VerificationCaseDetail {
  return {
    id: 'VER-2026-101',
    orgId: 'ORG-APEX-01',
    companyName: 'Apex Build Contractors (Pvt) Ltd',
    legalName: 'Apex Build Contractors Private Limited',
    applicantName: 'Nimal Perera',
    district: 'Colombo',
    yearsInBusiness: 11,
    businessRegNo: 'PV-00184920',
    cidaGrade: 'C1',
    accountState: 'Active',
    verificationState: 'Pending Review',
    currentEvidenceVersion: 2,
    rowVersion: 3,
    submittedAtUtc: '2026-11-18T08:30:00Z',
    evidenceHistory: [],
    checklist: [
      { code: 'CHK-BRN', label: 'BRN', description: 'BRN check', checked: true, notes: '' },
      { code: 'CHK-CIDA', label: 'CIDA', description: 'CIDA check', checked: true, notes: '' },
      { code: 'CHK-TAX', label: 'TAX', description: 'TIN check', checked: true, notes: '' },
      { code: 'CHK-ID', label: 'ID', description: 'ID check', checked: true, notes: '' },
    ],
    decisionHistory: [],
    ...overrides,
  };
}

describe('VerificationDecisionModalComponent', () => {
  let fixture: ComponentFixture<VerificationDecisionModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VerificationDecisionModalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(VerificationDecisionModalComponent);
  });

  it('disables Approve confirmation when checklist is incomplete and surfaces remaining count', () => {
    fixture.componentRef.setInput(
      'caseDetail',
      createCaseFixture({
        checklist: [
          { code: 'CHK-BRN', label: 'BRN', description: 'BRN check', checked: true, notes: '' },
          { code: 'CHK-CIDA', label: 'CIDA', description: 'CIDA check', checked: false, notes: '' },
          { code: 'CHK-TAX', label: 'TAX', description: 'TIN check', checked: false, notes: '' },
          { code: 'CHK-ID', label: 'ID', description: 'ID check', checked: true, notes: '' },
        ],
      }),
    );
    fixture.componentRef.setInput('mode', 'Approve');
    fixture.componentRef.setInput('checklistComplete', false);
    fixture.componentRef.setInput('remainingChecks', 2);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('2 required checklist item(s)');

    const submitBtn = fixture.nativeElement.querySelector(
      '.ap-modal-foot button:last-child',
    ) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
  });

  it('validates Approve rationale length and future certificate expiry date before emitting', () => {
    const emitted: VerificationDecisionRequest[] = [];
    fixture.componentInstance.confirmDecision.subscribe((req) => emitted.push(req));

    fixture.componentRef.setInput('caseDetail', createCaseFixture());
    fixture.componentRef.setInput('mode', 'Approve');
    fixture.componentRef.setInput('checklistComplete', true);
    fixture.componentRef.setInput('remainingChecks', 0);
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '.ap-modal-foot button:last-child',
    ) as HTMLButtonElement;

    // Short rationale blocked
    fixture.componentInstance.reason.set('ok');
    fixture.detectChanges();
    submitBtn.click();
    fixture.detectChanges();
    expect(emitted).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('Enter at least 5 characters');

    // Past expiry date blocked
    fixture.componentInstance.reason.set('All documents verified against Form 20.');
    fixture.componentInstance.expiresAtDate.set('2020-01-01');
    fixture.detectChanges();
    submitBtn.click();
    fixture.detectChanges();
    expect(emitted).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('Certificate expiry date must be in the future.');
  });

  it('emits Approve payload with default scope, expiry date, reason, and expectedRowVersion', () => {
    const emitted: VerificationDecisionRequest[] = [];
    fixture.componentInstance.confirmDecision.subscribe((req) => emitted.push(req));

    fixture.componentRef.setInput('caseDetail', createCaseFixture({ rowVersion: 7 }));
    fixture.componentRef.setInput('mode', 'Approve');
    fixture.componentRef.setInput('checklistComplete', true);
    fixture.componentRef.setInput('remainingChecks', 0);
    fixture.detectChanges();

    fixture.componentInstance.reason.set('Verified Form 20, CIDA C1 certificate, and TIN extract.');
    fixture.componentInstance.expiresAtDate.set('2028-01-15');
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '.ap-modal-foot button:last-child',
    ) as HTMLButtonElement;
    submitBtn.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toEqual({
      caseId: 'VER-2026-101',
      decision: 'Verified',
      reason: 'Verified Form 20, CIDA C1 certificate, and TIN extract.',
      expectedRowVersion: 7,
      verifiedScope: 'CIDA Verified • Grade C1',
      expiresAtUtc: '2028-01-15T23:59:59Z',
      approvedTier: 'CidaVerified',
      cidaGrade: 'C1',
      cidaRegNo: undefined,
      cidaSpecialty: 'Building Construction',
      cidaExpiresAt: '2028-01-15',
    });
  });

  it('requires rationale and emits Needs Information, Rejected, and Revoked payloads cleanly with account notice', () => {
    const emitted: VerificationDecisionRequest[] = [];
    fixture.componentInstance.confirmDecision.subscribe((req) => emitted.push(req));

    // Needs Information
    fixture.componentRef.setInput('caseDetail', createCaseFixture());
    fixture.componentRef.setInput('mode', 'Needs Information');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Request Correction');

    const submitBtn = fixture.nativeElement.querySelector(
      '.ap-modal-foot button:last-child',
    ) as HTMLButtonElement;
    fixture.componentInstance.reason.set('Please upload legible TIN certificate.');
    fixture.detectChanges();
    submitBtn.click();

    // Rejected
    fixture.componentRef.setInput('mode', 'Rejected');
    fixture.componentInstance.reason.set('no');
    fixture.detectChanges();
    submitBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Enter at least 5 characters');

    fixture.componentInstance.reason.set('Mismatch between BRN entity and CIDA licensee.');
    fixture.detectChanges();
    submitBtn.click();

    // Revoked (from Verified case)
    fixture.componentRef.setInput(
      'caseDetail',
      createCaseFixture({ verificationState: 'Verified', accountState: 'Active', rowVersion: 9 }),
    );
    fixture.componentRef.setInput('mode', 'Revoked');
    fixture.componentInstance.reason.set('CIDA certificate withdrawn after quarterly audit.');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Revoke Verification Badge');
    submitBtn.click();

    expect(emitted).toEqual([
      {
        caseId: 'VER-2026-101',
        decision: 'Needs Information',
        reason: 'Please upload legible TIN certificate.',
        expectedRowVersion: 3,
        verifiedScope: undefined,
        expiresAtUtc: undefined,
        approvedTier: undefined,
        cidaGrade: undefined,
        cidaRegNo: undefined,
        cidaSpecialty: undefined,
        cidaExpiresAt: undefined,
      },
      {
        caseId: 'VER-2026-101',
        decision: 'Rejected',
        reason: 'Mismatch between BRN entity and CIDA licensee.',
        expectedRowVersion: 3,
        verifiedScope: undefined,
        expiresAtUtc: undefined,
        approvedTier: undefined,
        cidaGrade: undefined,
        cidaRegNo: undefined,
        cidaSpecialty: undefined,
        cidaExpiresAt: undefined,
      },
      {
        caseId: 'VER-2026-101',
        decision: 'Revoked',
        reason: 'CIDA certificate withdrawn after quarterly audit.',
        expectedRowVersion: 9,
        verifiedScope: undefined,
        expiresAtUtc: undefined,
        approvedTier: undefined,
        cidaGrade: undefined,
        cidaRegNo: undefined,
        cidaSpecialty: undefined,
        cidaExpiresAt: undefined,
      },
    ]);
  });

  it('prevents duplicate confirm emission when submitting is true, moves focus to rationale input, and closes on Escape when idle', async () => {
    const cancelSpy = vi.fn();
    const emitted: VerificationDecisionRequest[] = [];
    fixture.componentInstance.cancelModal.subscribe(cancelSpy);
    fixture.componentInstance.confirmDecision.subscribe((req) => emitted.push(req));

    const reasonInput = fixture.nativeElement.querySelector(
      '#vdm-reason-input',
    ) as HTMLTextAreaElement;
    const focusSpy = vi.spyOn(reasonInput, 'focus');

    fixture.componentRef.setInput('caseDetail', createCaseFixture());
    fixture.componentRef.setInput('mode', 'Needs Information');
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();

    await Promise.resolve();
    expect(focusSpy).toHaveBeenCalled();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    expect(buttons.every((btn) => btn.disabled)).toBe(true);

    fixture.componentInstance.reason.set('Valid rationale text');
    fixture.componentInstance.handleSubmit();
    expect(emitted).toHaveLength(0);

    fixture.componentInstance.onEscapeKey();
    expect(cancelSpy).not.toHaveBeenCalled();

    fixture.componentRef.setInput('submitting', false);
    fixture.detectChanges();
    fixture.componentInstance.onEscapeKey();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });
});
