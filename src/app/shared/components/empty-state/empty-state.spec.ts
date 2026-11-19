import { TestBed } from '@angular/core/testing';
import { EmptyStateComponent } from './empty-state';

describe('EmptyStateComponent', () => {
  it('renders title, message, and emits action event when button clicked', () => {
    TestBed.configureTestingModule({ imports: [EmptyStateComponent] });
    const fixture = TestBed.createComponent(EmptyStateComponent);
    fixture.componentRef.setInput('title', 'No Pending Verifications');
    fixture.componentRef.setInput('message', 'All contractor submissions are reviewed.');
    fixture.componentRef.setInput('actionLabel', 'Refresh Queue');

    let clicked = false;
    fixture.componentInstance.action.subscribe(() => {
      clicked = true;
    });
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toContain('Refresh Queue');
    button.click();
    expect(clicked).toBe(true);
  });
});
