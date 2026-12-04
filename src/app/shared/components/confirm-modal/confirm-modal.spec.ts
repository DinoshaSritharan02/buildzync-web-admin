import { TestBed } from '@angular/core/testing';
import { ConfirmModalComponent } from './confirm-modal';

describe('ConfirmModalComponent', () => {
  it('blocks confirmation when mandatory audit reason is shorter than minimum length', () => {
    TestBed.configureTestingModule({ imports: [ConfirmModalComponent] });
    const fixture = TestBed.createComponent(ConfirmModalComponent);
    fixture.componentRef.setInput('title', 'Suspend Account');
    fixture.componentRef.setInput('message', 'Confirm suspension.');
    fixture.componentRef.setInput('requireReason', true);
    fixture.componentRef.setInput('minReasonLength', 5);

    let confirmed = false;
    fixture.componentInstance.confirm.subscribe(() => {
      confirmed = true;
    });
    fixture.detectChanges();

    fixture.componentInstance.reasonValue.set('abc');
    fixture.componentInstance.handleConfirm();
    fixture.detectChanges();

    expect(confirmed).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Enter at least 5 characters');
  });

  it('emits trimmed reason when valid', () => {
    TestBed.configureTestingModule({ imports: [ConfirmModalComponent] });
    const fixture = TestBed.createComponent(ConfirmModalComponent);
    fixture.componentRef.setInput('title', 'Suspend Account');
    fixture.componentRef.setInput('message', 'Confirm suspension.');
    fixture.componentRef.setInput('requireReason', true);

    let emitted = '';
    fixture.componentInstance.confirm.subscribe((val) => {
      emitted = val;
    });
    fixture.detectChanges();

    fixture.componentInstance.reasonValue.set('  Policy SEC-2026-001 violation  ');
    fixture.componentInstance.handleConfirm();

    expect(emitted).toBe('Policy SEC-2026-001 violation');
  });

  it('supports custom cancelLabel and closes on Escape key', () => {
    TestBed.configureTestingModule({ imports: [ConfirmModalComponent] });
    const fixture = TestBed.createComponent(ConfirmModalComponent);
    fixture.componentRef.setInput('title', 'Unsaved Changes');
    fixture.componentRef.setInput('message', 'Discard edits?');
    fixture.componentRef.setInput('cancelLabel', 'Keep Editing');

    let cancelCount = 0;
    fixture.componentInstance.cancel.subscribe(() => {
      cancelCount += 1;
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Keep Editing');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(cancelCount).toBe(1);
  });
});
