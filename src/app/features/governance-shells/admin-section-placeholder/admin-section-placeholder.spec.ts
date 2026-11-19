import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { AdminSectionPlaceholderComponent } from './admin-section-placeholder';

describe('AdminSectionPlaceholderComponent', () => {
  it('renders screen metadata and privacy boundary notice from route data', () => {
    TestBed.configureTestingModule({
      imports: [AdminSectionPlaceholderComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              data: {
                screenId: 'ADM-SCR-005',
                breadcrumb: 'Platform Admin > Projects',
                title: 'Projects Oversight',
                subtitle: 'Metadata-only construction oversight.',
                privacyNote: 'Contract sums and private chats are excluded.',
                milestoneRef: 'M7-08',
              },
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AdminSectionPlaceholderComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Projects Oversight');
    expect(fixture.nativeElement.textContent).toContain('ADM-SCR-005');
    expect(fixture.nativeElement.textContent).toContain('Contract sums and private chats are excluded.');
  });
});
