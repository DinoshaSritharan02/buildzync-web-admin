import { TestBed } from '@angular/core/testing';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../../../testing/mock-admin-governance.adapter';
import { buildSafeAuditCsv } from '../../domain/audit.models';
import { AUDIT_REPOSITORY } from '../../domain/audit.repository';
import { MockAuditRepository } from '../../../../../testing/mock-audit.repository';
import { AdminAuditComponent } from './admin-audit';

describe('AdminAuditComponent (M7-09 / ADM-SCR-008)', () => {
  it('filters across 3 tabs, inspects redacted modal, and renders zero edit/delete actions', () => {
    TestBed.configureTestingModule({
      imports: [AdminAuditComponent],
      providers: [
        MockAuditRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: AUDIT_REPOSITORY, useExisting: MockAuditRepository },
      ],
    });

    const fixture = TestBed.createComponent(AdminAuditComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    expect(comp.store.pageResult().items.length).toBe(3);
    expect(fixture.nativeElement.textContent).not.toContain('Delete Audit');
    expect(fixture.nativeElement.textContent).not.toContain('Edit Audit');

    comp.store.switchTab('access');
    fixture.detectChanges();
    expect(comp.store.pageResult().items.every((e) => e.category === 'access')).toBe(true);

    const firstAccess = comp.store.pageResult().items[0];
    comp.store.inspectEvent(firstAccess);
    fixture.detectChanges();

    expect(comp.store.selectedDetail()?.id).toBe(firstAccess.id);
    expect(fixture.nativeElement.textContent).toContain('Redacted Safe Attributes');
    expect(fixture.nativeElement.textContent).not.toContain('CONFIDENTIAL_BID_NEGOTIATION');

    comp.store.exportDevCsv();
    expect(comp.store.csvMessage()).toContain('Dev fixture CSV');
  });

  it('neutralizes spreadsheet formula characters in CSV export and blocks HTTP production CSV export', () => {
    const csv = buildSafeAuditCsv([
      {
        id: 'aud-x',
        category: 'activity',
        actionType: '=HYPERLINK("http://evil")',
        actorName: '+cmd',
        actorRole: 'PlatformAdmin',
        targetEntity: 'User',
        targetRecordId: '@SUM(A1)',
        outcome: 'Success',
        correlationId: 'c1',
        summary: '-formula',
        timestampUtc: '2026-11-22T00:00:00Z',
      },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(`"'+cmd"`);
    expect(csv).toContain(`"'@SUM(A1)"`);

    TestBed.configureTestingModule({
      imports: [AdminAuditComponent],
      providers: [
        {
          provide: AUDIT_REPOSITORY,
          useValue: {
            getAuditEvents: () => ({
              subscribe: (o: { next: (v: unknown) => void }) =>
                o.next({ items: [], totalCount: 0, page: 1, pageSize: 5, totalPages: 1, hasPrevious: false, hasNext: false }),
            }),
            getAuditEventDetail: () => ({ subscribe: () => {} }),
            isDevCsvExportEnabled: () => false,
          },
        },
      ],
    });
    const prodFixture = TestBed.createComponent(AdminAuditComponent);
    prodFixture.detectChanges();
    prodFixture.componentInstance.store.exportDevCsv();
    expect(prodFixture.componentInstance.store.csvError()).toContain('GAP-ADM-08');
  });

  it('keeps filter popover open across combined filter selections and renders redactionNotice in modal', () => {
    TestBed.configureTestingModule({
      imports: [AdminAuditComponent],
      providers: [
        MockAuditRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: AUDIT_REPOSITORY, useExisting: MockAuditRepository },
      ],
    });

    const fixture = TestBed.createComponent(AdminAuditComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    comp.store.filterOpen.set(true);
    comp.store.outcomeFilter.set('Success');
    comp.store.applyFilters();
    fixture.detectChanges();

    expect(comp.store.filterOpen()).toBe(true);

    const first = comp.store.pageResult().items[0];
    if (first) {
      comp.store.inspectEvent(first);
      fixture.detectChanges();
      if (comp.store.selectedDetail()?.redactionNotice) {
        expect(fixture.nativeElement.textContent).toContain(
          comp.store.selectedDetail()!.redactionNotice,
        );
      }
    }
  });
});
