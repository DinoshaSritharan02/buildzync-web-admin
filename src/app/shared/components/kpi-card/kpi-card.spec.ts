import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { KpiCardComponent } from './kpi-card';

describe('KpiCardComponent', () => {
  it('renders a clickable anchor when routeLink is provided', () => {
    TestBed.configureTestingModule({
      imports: [KpiCardComponent],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(KpiCardComponent);
    fixture.componentRef.setInput('label', 'Pending Verification');
    fixture.componentRef.setInput('value', 5);
    fixture.componentRef.setInput('routeLink', '/admin/verification');
    fixture.detectChanges();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(anchor).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Pending Verification');
    expect(fixture.nativeElement.textContent).toContain('5');
  });
});
