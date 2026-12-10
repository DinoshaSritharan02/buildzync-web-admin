import { ComponentFixture, TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../../../testing/mock-admin-governance.adapter';
import { ApiProblemError } from '../../../../core/models/problem-details.model';
import { MockProjectsRepository } from '../../../../../testing/mock-projects.repository';
import { PROJECTS_REPOSITORY, ProjectsRepository } from '../../domain/projects.repository';
import { AdminProjectsComponent } from './admin-projects';

describe('AdminProjectsComponent (ADM-SCR-005 / M7-08)', () => {
  let fixture: ComponentFixture<AdminProjectsComponent>;

  function setupWithMockRepo() {
    TestBed.configureTestingModule({
      imports: [AdminProjectsComponent],
      providers: [
        MockProjectsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: PROJECTS_REPOSITORY, useExisting: MockProjectsRepository },
      ],
    });
    fixture = TestBed.createComponent(AdminProjectsComponent);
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

  it('renders metadata-only project cards, paginates, and combines lifecycle tabs, district select, and safe search', () => {
    setupWithMockRepo();

    const cards = fixture.nativeElement.querySelectorAll('.apr-proj-card');
    expect(cards).toHaveLength(6);
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');
    expect(fixture.nativeElement.textContent).toContain('Privacy Redacted');

    // Pagination Next / Previous
    clickButton('Next →');
    expect(fixture.nativeElement.textContent).toContain('Page 2 of 2');
    expect(fixture.nativeElement.querySelectorAll('.apr-proj-card')).toHaveLength(3);
    clickButton('← Previous');
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');

    // Lifecycle tab Active -> 3 projects
    clickButton('Active');
    expect(fixture.nativeElement.querySelectorAll('.apr-proj-card')).toHaveLength(3);

    // Combine District = Colombo -> 2 Active Colombo projects
    const districtSelect = fixture.nativeElement.querySelector(
      '.apr-district-select',
    ) as HTMLSelectElement;
    districtSelect.value = 'Colombo';
    districtSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.apr-proj-card')).toHaveLength(2);

    // Safe search narrows to Battaramulla Civic Wing
    const searchInput = fixture.nativeElement.querySelector(
      '.apr-search-input',
    ) as HTMLInputElement;
    searchInput.value = 'Battaramulla';
    searchInput.dispatchEvent(new Event('input'));
    searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.apr-proj-card')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('PRJ-2026-005');

    // Clear resets back cleanly
    clickButton('Clear Filters');
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');
  }, 15000);

  it('opens read-only project detail with 3 tabs, excludes commercial/address secrets, and offers zero mutation powers', () => {
    setupWithMockRepo();

    clickButton('Inspect Project →');
    expect(fixture.nativeElement.textContent).toContain('Monitoring Permissions');
    expect(fixture.nativeElement.textContent).toContain('Privacy Redacted (ADM-PRIV-01)');

    // Read-only invariant: no buttons for approving agreements, variations, claims, BOQ edits, or lifecycle transitions
    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Approve Milestone');
    expect(text).not.toContain('Approve Variation');
    expect(text).not.toContain('Edit BOQ');
    expect(text).not.toContain('Sign Agreement');

    // Switch across Participants and History tabs
    clickButton('Participants');
    expect(fixture.nativeElement.textContent).toContain('Direct phone, email & billing remain hidden');
    expect(fixture.nativeElement.textContent).toContain('Apex Build Contractors');

    clickButton('History & Compliance');
    expect(fixture.nativeElement.textContent).toContain('STATUS_ACTIVE');

    clickButton('← Back to Project Registry');
    expect(fixture.nativeElement.querySelectorAll('.apr-proj-card')).toHaveLength(6);
  });

  it('displays error empty state on repository failure and recovers cleanly on Retry', () => {
    let calls = 0;
    TestBed.configureTestingModule({
      imports: [AdminProjectsComponent],
      providers: [
        MockProjectsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        {
          provide: PROJECTS_REPOSITORY,
          useFactory: (real: MockProjectsRepository): ProjectsRepository => ({
            queryProjects: (q) => {
              calls += 1;
              if (calls === 1) {
                return throwError(
                  () =>
                    new ApiProblemError({
                      type: 'about:blank',
                      title: 'Forbidden',
                      status: 403,
                      detail: 'Project projection unavailable.',
                    }),
                );
              }
              return real.queryProjects(q);
            },
            getProjectDetail: (id) => real.getProjectDetail(id),
            holdProject: (id, req) => real.holdProject(id, req),
            resumeProject: (id, req) => real.resumeProject(id, req),
          }),
          deps: [MockProjectsRepository],
        },
      ],
    });
    fixture = TestBed.createComponent(AdminProjectsComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Project projection unavailable.');
    clickButton('Retry');

    expect(calls).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.apr-proj-card')).toHaveLength(6);
  });

  it('renders keyboard-accessible KPI buttons with aria-pressed state instead of clickable divs', () => {
    setupWithMockRepo();

    const kpiButtons = Array.from(
      fixture.nativeElement.querySelectorAll('button.ap-kpi-cell'),
    ) as HTMLButtonElement[];
    expect(kpiButtons).toHaveLength(4);
    expect(kpiButtons[0].getAttribute('aria-pressed')).toBe('true');

    kpiButtons[2].click();
    fixture.detectChanges();
    expect(kpiButtons[2].getAttribute('aria-pressed')).toBe('true');
  });

  it('renders a curated architectural cover image on every project card without private sitePhotos', () => {
    setupWithMockRepo();

    const cards = Array.from(
      fixture.nativeElement.querySelectorAll('.apr-proj-card'),
    ) as HTMLElement[];
    expect(cards).toHaveLength(6);

    for (const card of cards) {
      const img = card.querySelector('img.apr-cover-img') as HTMLImageElement | null;
      expect(img).not.toBeNull();
      expect(img?.getAttribute('src')).toMatch(/^\/assets\/images\/projects\/.+\.(png|jpg)$/);
      expect(img?.getAttribute('alt')).toContain('showcase cover');
    }
  });

  it('allows Platform Admin governance Hold and Resume with mandatory rationale', () => {
    setupWithMockRepo();

    clickButton('Inspect Project →');
    const reasonInput = fixture.nativeElement.querySelector('#admin-hold-reason') as HTMLInputElement;
    expect(reasonInput).not.toBeNull();

    reasonInput.value = 'Safety inspection hold pending permit renewal';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButton('Place Project On Hold');
    expect(fixture.nativeElement.textContent).toContain('Resume Project');

    reasonInput.value = 'Permit verified and cleared';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    clickButton('Resume Project');
    expect(fixture.nativeElement.textContent).toContain('Place Project On Hold');
  });
});
