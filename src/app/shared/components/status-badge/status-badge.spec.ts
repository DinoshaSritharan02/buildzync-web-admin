import { TestBed } from '@angular/core/testing';
import { StatusBadgeComponent } from './status-badge';

describe('StatusBadgeComponent', () => {
  it('applies green tone for Verified and red tone for Suspended', () => {
    TestBed.configureTestingModule({ imports: [StatusBadgeComponent] });
    const fixture = TestBed.createComponent(StatusBadgeComponent);

    fixture.componentRef.setInput('status', 'Verified');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ap-badge--green')).toBeTruthy();

    fixture.componentRef.setInput('status', 'Suspended');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ap-badge--red')).toBeTruthy();
  });

  it('applies purple tone for Appealed verification cases', () => {
    TestBed.configureTestingModule({ imports: [StatusBadgeComponent] });
    const fixture = TestBed.createComponent(StatusBadgeComponent);

    fixture.componentRef.setInput('status', 'Appealed');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ap-badge--purple')).toBeTruthy();
  });

  it('formats OnHold cleanly as On Hold with slate tone', () => {
    TestBed.configureTestingModule({ imports: [StatusBadgeComponent] });
    const fixture = TestBed.createComponent(StatusBadgeComponent);

    fixture.componentRef.setInput('status', 'OnHold');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('On Hold');
    expect(fixture.nativeElement.querySelector('.ap-badge--slate')).toBeTruthy();
  });

  it('normalizes backend PendingReview and NeedsInformation to amber badges with spaces', () => {
    TestBed.configureTestingModule({ imports: [StatusBadgeComponent] });
    const fixture = TestBed.createComponent(StatusBadgeComponent);

    fixture.componentRef.setInput('status', 'PendingReview');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ap-badge--amber')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Pending Review');

    fixture.componentRef.setInput('status', 'NeedsInformation');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ap-badge--amber')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Needs Information');
  });
});
