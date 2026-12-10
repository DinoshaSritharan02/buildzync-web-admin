import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../../../testing/mock-admin-governance.adapter';
import { ApiProblemError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { MockVerificationRepository } from '../../../../../testing/mock-verification.repository';
import { VERIFICATION_REPOSITORY, VerificationRepository } from '../../domain/verification.repository';
import { AdminVerificationComponent } from './admin-verification';

describe('AdminVerificationComponent (ADM-SCR-006 / M7-07)', () => {
  let fixture: ComponentFixture<AdminVerificationComponent>;

  function setupWithMockRepo(allowMocks = true) {
    TestBed.configureTestingModule({
      imports: [AdminVerificationComponent],
      providers: [
        ToastService,
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: allowMocks },
        { provide: VERIFICATION_REPOSITORY, useExisting: MockVerificationRepository },
      ],
    });
    fixture = TestBed.createComponent(AdminVerificationComponent);
    fixture.detectChanges();
  }

  function clickButtonByText(text: string): HTMLButtonElement {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const target = buttons.find((b) => b.textContent?.includes(text));
    if (!target) {
      throw new Error(`Button containing "${text}" not found.`);
    }
    target.click();
    fixture.detectChanges();
    return target;
  }

  function openCaseById(caseId: string): void {
    const rows = Array.from(
      fixture.nativeElement.querySelectorAll('.av-queue-table tbody tr'),
    ) as HTMLTableRowElement[];
    const row = rows.find((r) => r.textContent?.includes(caseId));
    if (!row) {
      throw new Error(`Queue row for ${caseId} not found.`);
    }
    const btn = Array.from(row.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Review Case'),
    ) as HTMLButtonElement;
    btn.click();
    fixture.detectChanges();
  }

  it('renders 7 KPI cards, card count header, combined popover filters (status + account), and Policy/Export controls', () => {
    setupWithMockRepo(true);

    expect(fixture.nativeElement.textContent).toContain('Verification Requests');
    expect(fixture.nativeElement.textContent).toContain('Showing 8 of 8 requests');

    const kpiCards = Array.from(
      fixture.nativeElement.querySelectorAll('.ap-kpi-cell'),
    ) as HTMLButtonElement[];
    expect(kpiCards).toHaveLength(7);
    expect(fixture.nativeElement.querySelectorAll('.av-queue-table tbody tr')).toHaveLength(8);

    // Filter by KPI Pending Review -> 2 cases (VER-2026-101, VER-2026-102)
    kpiCards[0].click();
    fixture.detectChanges();
    expect(kpiCards[0].getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('Showing 2 of 8 requests');

    // Search narrows by BRN
    const searchInput = fixture.nativeElement.querySelector('.av-search-input') as HTMLInputElement;
    searchInput.value = 'PV-00184920';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.av-queue-table tbody tr')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Apex Build Contractors');

    // Clear all filters via empty state
    searchInput.value = 'ZZZZ-NONE';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No Matching Verification Cases');
    clickButtonByText('Clear Filters');
    expect(fixture.nativeElement.querySelectorAll('.av-queue-table tbody tr')).toHaveLength(8);

    // Open Filter popover & combine Account State = Suspended + Verification = Appealed
    clickButtonByText('Filter');
    const popoverChips = Array.from(
      fixture.nativeElement.querySelectorAll('.ap-filter-popover .ap-chip-opt'),
    ) as HTMLButtonElement[];
    popoverChips.find((c) => c.textContent?.trim() === 'Suspended')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.av-queue-table tbody tr')).toHaveLength(2);

    popoverChips.find((c) => c.textContent?.trim() === 'Appealed')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.av-queue-table tbody tr')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('VER-2026-108');

    clickButtonByText('Done');
    expect(fixture.nativeElement.querySelector('.ap-filter-popover')).toBeNull();

    // CSV Export button works in dev fixture mode
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    clickButtonByText('Export Queue');
    clickSpy.mockRestore();

    // Policy & Checklist modal opens and closes cleanly on Escape
    clickButtonByText('Policy & Checklist');
    expect(fixture.nativeElement.querySelector('#policy-modal-title')?.textContent).toContain(
      'Verification Policy & Compliance Checklist',
    );
    expect(fixture.nativeElement.textContent).toContain('CHK-BRN, CHK-CIDA, CHK-TAX, CHK-ID');
    fixture.componentInstance.onEscapeKey();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#policy-modal-title')).toBeNull();
  }, 15000);

  it('disables Export Queue button when mock adapters / local export are disallowed', () => {
    setupWithMockRepo(false);
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const exportBtn = buttons.find((b) => b.textContent?.includes('Export Queue'))!;
    expect(exportBtn.disabled).toBe(true);
  });

  it('opens queue load error empty state and retries successfully', () => {
    let calls = 0;

    TestBed.configureTestingModule({
      imports: [AdminVerificationComponent],
      providers: [
        ToastService,
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        {
          provide: VERIFICATION_REPOSITORY,
          useFactory: (realRepo: MockVerificationRepository): VerificationRepository => ({
            listCases: () => {
              calls += 1;
              if (calls === 1) {
                return throwError(
                  () =>
                    new ApiProblemError({
                      type: 'about:blank',
                      title: 'Server Error',
                      status: 500,
                      detail: 'Simulated queue outage',
                    }),
                );
              }
              return realRepo.listCases();
            },
            updateChecklistItem: (req) => realRepo.updateChecklistItem(req),
            submitDecision: (req) => realRepo.submitDecision(req),
            loadEvidencePreview: (c, f) => realRepo.loadEvidencePreview(c, f),
          }),
          deps: [MockVerificationRepository],
        },
      ],
    });
    fixture = TestBed.createComponent(AdminVerificationComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Simulated queue outage');
    clickButtonByText('Retry');

    expect(calls).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.av-queue-table tbody tr')).toHaveLength(8);
  });

  it('completes checklist with reviewer notes, enforces Approve gate, and approves VER-2026-101 cleanly', () => {
    setupWithMockRepo(true);
    openCaseById('VER-2026-101');

    expect(fixture.nativeElement.textContent).toContain('Apex Build Contractors');
    expect(fixture.nativeElement.textContent.toLowerCase()).not.toContain('contract sum');

    const approveBtn = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => b.textContent?.includes('Approve & Assign Badge'))!;
    const revokeBtn = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => b.textContent?.includes('Revoke Verification'))!;
    expect(approveBtn.disabled).toBe(true);
    expect(revokeBtn.disabled).toBe(true);

    clickButtonByText('Compliance Checklist');
    const noteInputs = Array.from(
      fixture.nativeElement.querySelectorAll('.av-check-note'),
    ) as HTMLInputElement[];
    noteInputs[2].value = 'IRD TIN 2026 verified against scan';
    noteInputs[2].dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const checkboxes = Array.from(
      fixture.nativeElement.querySelectorAll('.av-checklist input[type="checkbox"]'),
    ) as HTMLInputElement[];
    expect(checkboxes).toHaveLength(4);
    for (const box of checkboxes) {
      if (!box.checked) {
        box.click();
        fixture.detectChanges();
      }
    }

    expect(approveBtn.disabled).toBe(false);
    expect(fixture.componentInstance.store.selectedCase()?.checklist[2].notes).toBe(
      'IRD TIN 2026 verified against scan',
    );

    approveBtn.click();
    fixture.detectChanges();

    const reasonTextarea = fixture.nativeElement.querySelector(
      '#vdm-reason-input',
    ) as HTMLTextAreaElement;
    reasonTextarea.value = 'All Form 20, CIDA C1, TIN, and signatory ID documents verified.';
    reasonTextarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const modalConfirmBtn = fixture.nativeElement.querySelector(
      '.ap-modal-foot button:last-child',
    ) as HTMLButtonElement;
    modalConfirmBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Verification status updated to Verified');

    clickButtonByText('Decision History & Appeals');
    expect(fixture.nativeElement.textContent).toContain(
      'All Form 20, CIDA C1, TIN, and signatory ID documents verified.',
    );
  });

  it('supports Needs Information and Rejected workflows end-to-end including history preservation', () => {
    setupWithMockRepo(true);

    // 1. Needs Information on VER-2026-102
    openCaseById('VER-2026-102');
    clickButtonByText('Request Correction');
    const infoReason = fixture.nativeElement.querySelector('#vdm-reason-input') as HTMLTextAreaElement;
    infoReason.value = 'Please re-upload legible CIDA grade certificate.';
    infoReason.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButtonByText('Send Correction Request');
    expect(fixture.nativeElement.textContent).toContain(
      'Verification status updated to Needs Information',
    );
    clickButtonByText('Decision History & Appeals');
    expect(fixture.nativeElement.textContent).toContain(
      'Please re-upload legible CIDA grade certificate.',
    );

    // 2. Reject on VER-2026-102 (Needs Information -> Rejected) leaving Pending account intact
    clickButtonByText('Reject with Reason');
    const rejectReason = fixture.nativeElement.querySelector('#vdm-reason-input') as HTMLTextAreaElement;
    rejectReason.value = 'Invalid registration entity submitted twice.';
    rejectReason.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButtonByText('Confirm Rejection');
    expect(fixture.nativeElement.textContent).toContain('Verification status updated to Rejected');
    expect(fixture.componentInstance.store.selectedCase()?.accountState).toBe('Pending');
    expect(fixture.nativeElement.textContent).toContain('Invalid registration entity submitted twice.');
  });

  it('supports Revoke Verification from Verified (VER-2026-104) while keeping Account State Active', () => {
    setupWithMockRepo(true);
    openCaseById('VER-2026-104');

    expect(fixture.componentInstance.store.selectedCase()?.verificationState).toBe('Verified');
    expect(fixture.componentInstance.store.selectedCase()?.accountState).toBe('Active');

    clickButtonByText('Revoke Verification');
    expect(fixture.nativeElement.querySelector('#decision-modal-title')?.textContent).toContain(
      'Revoke Verification Badge',
    );

    const reasonInput = fixture.nativeElement.querySelector(
      '#vdm-reason-input',
    ) as HTMLTextAreaElement;
    reasonInput.value = 'CIDA grade revoked following regulatory compliance notice.';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButtonByText('Confirm Revocation');
    expect(fixture.nativeElement.textContent).toContain('Verification status updated to Revoked');
    expect(fixture.componentInstance.store.selectedCase()?.verificationState).toBe('Revoked');
    expect(fixture.componentInstance.store.selectedCase()?.accountState).toBe('Active');

    clickButtonByText('Decision History & Appeals');
    expect(fixture.nativeElement.textContent).toContain(
      'CIDA grade revoked following regulatory compliance notice.',
    );
  });

  it('displays Suspended account separation alongside Appeals tab on VER-2026-108', () => {
    setupWithMockRepo(true);
    openCaseById('VER-2026-108');

    expect(fixture.nativeElement.textContent).toContain('Appealed');
    expect(fixture.nativeElement.textContent).toContain('Suspended');
    expect(fixture.nativeElement.textContent).toContain('Active Appeal (APL-2026-08)');

    clickButtonByText('Decision History & Appeals');
    expect(fixture.nativeElement.textContent).toContain('Appeal Submission · APL-2026-08');
    expect(fixture.nativeElement.textContent).toContain('does not automatically unsuspend');
  });

  it('displays evidence version history, zoomable available preview, and recovers via Retry Preview', () => {
    let previewCalls = 0;

    TestBed.configureTestingModule({
      imports: [AdminVerificationComponent],
      providers: [
        ToastService,
        MockVerificationRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        {
          provide: VERIFICATION_REPOSITORY,
          useFactory: (realRepo: MockVerificationRepository): VerificationRepository => ({
            listCases: () => realRepo.listCases(),
            updateChecklistItem: (req) => realRepo.updateChecklistItem(req),
            submitDecision: (req) => realRepo.submitDecision(req),
            loadEvidencePreview: (caseId, fileId) => {
              previewCalls += 1;
              if (fileId === 'evf-101-brn-v2' && previewCalls === 2) {
                return throwError(
                  () =>
                    new ApiProblemError({
                      type: 'about:blank',
                      title: 'Gateway Timeout',
                      status: 504,
                      detail: 'Temporary storage grant timeout.',
                    }),
                );
              }
              return realRepo.loadEvidencePreview(caseId, fileId);
            },
          }),
          deps: [MockVerificationRepository],
        },
      ],
    });
    fixture = TestBed.createComponent(AdminVerificationComponent);
    fixture.detectChanges();

    openCaseById('VER-2026-101');
    clickButtonByText('Evidence Documents');

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Submission Evidence v2');
    expect(text).toContain('Submission Evidence v1');

    const previewBtns = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).filter((b) => b.textContent?.includes('Open Preview'));

    // First call succeeds + Zoom 135%
    previewBtns[0].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Grant Verified');
    clickButtonByText('Zoom (135%)');
    expect(
      fixture.nativeElement.querySelector('.av-preview-sheet')?.classList.contains('is-zoomed'),
    ).toBe(true);
    fixture.componentInstance.onEscapeKey();
    fixture.detectChanges();

    // Second call simulates transient failure -> Retry Preview recovers
    previewBtns[0].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Preview Unavailable (HTTP 504)');
    clickButtonByText('Retry Preview');
    expect(fixture.nativeElement.textContent).toContain('Grant Verified');
    fixture.componentInstance.onEscapeKey();
    fixture.detectChanges();

    // Unsupported DWG error
    previewBtns[3].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Preview Unavailable (HTTP 415)');
  });

  it('prevents double-submit, handles HTTP 403/409 decision failures and checklist stale 409 without false state mutations', () => {
    const decisionSubject = new Subject<never>();
    const checklistSubject = new Subject<never>();
    const baseCase = {
      id: 'VER-2026-999',
      orgId: 'ORG-TEST',
      companyName: 'Lanka Civil Works',
      legalName: 'Lanka Civil Works Ltd',
      applicantName: 'Kasun Silva',
      district: 'Galle',
      yearsInBusiness: 7,
      businessRegNo: 'PV-99999',
      cidaGrade: 'C3',
      accountState: 'Active' as const,
      verificationState: 'Pending Review' as const,
      currentEvidenceVersion: 1,
      rowVersion: 2,
      submittedAtUtc: '2026-11-19T10:00:00Z',
      evidenceHistory: [],
      checklist: [
        { code: 'CHK-BRN' as const, label: 'BRN', description: '', checked: true, notes: '' },
        { code: 'CHK-CIDA' as const, label: 'CIDA', description: '', checked: true, notes: '' },
        { code: 'CHK-TAX' as const, label: 'TAX', description: '', checked: true, notes: '' },
        { code: 'CHK-ID' as const, label: 'ID', description: '', checked: true, notes: '' },
      ],
      decisionHistory: [],
    };
    let submitCalls = 0;
    let checklistCalls = 0;
    const repoStub: VerificationRepository = {
      listCases: () => of([baseCase]),
      updateChecklistItem: () => {
        checklistCalls += 1;
        return checklistSubject.asObservable();
      },
      submitDecision: () => {
        submitCalls += 1;
        return decisionSubject.asObservable();
      },
      loadEvidencePreview: () => throwError(() => new Error('unused')),
    };

    TestBed.configureTestingModule({
      imports: [AdminVerificationComponent],
      providers: [
        ToastService,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: VERIFICATION_REPOSITORY, useValue: repoStub },
      ],
    });
    fixture = TestBed.createComponent(AdminVerificationComponent);
    fixture.detectChanges();

    openCaseById('VER-2026-999');

    // Checklist concurrent lock & stale 409 check
    clickButtonByText('Compliance Checklist');
    const boxes = Array.from(
      fixture.nativeElement.querySelectorAll('.av-checklist input[type="checkbox"]'),
    ) as HTMLInputElement[];
    boxes[0].click();
    fixture.detectChanges();
    expect(boxes.every((b) => b.disabled)).toBe(true);
    boxes[1].click();
    expect(checklistCalls).toBe(1);

    checklistSubject.error(
      new ApiProblemError({
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        detail: 'Checklist rowVersion mismatch.',
      }),
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Checklist rowVersion mismatch.');

    // Decision double-submit lock + 403 Forbidden
    clickButtonByText('Reject with Reason');
    const reasonInput = fixture.nativeElement.querySelector('#vdm-reason-input') as HTMLTextAreaElement;
    reasonInput.value = 'Forged CIDA grade signature.';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButtonByText('Confirm Rejection');
    const confirmBtn = fixture.nativeElement.querySelector(
      '.ap-modal-foot button:last-child',
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
    confirmBtn.click();
    expect(submitCalls).toBe(1);

    decisionSubject.error(
      new ApiProblemError({
        type: 'about:blank',
        title: 'Forbidden',
        status: 403,
        detail: 'Administrator lacks verification adjudication role.',
      }),
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Administrator lacks verification adjudication role.',
    );
    expect(fixture.componentInstance.store.selectedCase()?.verificationState).toBe('Pending Review');
    expect(fixture.componentInstance.store.selectedCase()?.decisionHistory).toHaveLength(0);
  });

  it('clears unsaved local checklistNotes when switching between verification cases', () => {
    setupWithMockRepo(true);
    openCaseById('VER-2026-101');
    fixture.componentInstance.updateChecklistNote('CHK-BRN', 'Temporary note on 101');
    fixture.detectChanges();
    expect(fixture.componentInstance.checklistNotes()['CHK-BRN']).toBe('Temporary note on 101');

    fixture.componentInstance.store.closeCase();
    fixture.detectChanges();
    expect(fixture.componentInstance.checklistNotes()['CHK-BRN']).toBeUndefined();
  });
});
