import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../../core/services/toast.service';
import { ToastContainerComponent } from './toast-container';

describe('ToastContainerComponent', () => {
  it('renders and dismisses toast messages via ToastService', () => {
    TestBed.configureTestingModule({ imports: [ToastContainerComponent] });
    const toastService = TestBed.inject(ToastService);
    const fixture = TestBed.createComponent(ToastContainerComponent);

    const id = toastService.show('Saved', 'Governance state updated.', 'success');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Governance state updated.');

    toastService.dismiss(id);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Governance state updated.');
  });
});
