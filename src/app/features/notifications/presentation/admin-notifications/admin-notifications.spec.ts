import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../../../testing/mock-admin-governance.adapter';
import { AdminSessionService } from '../../../../core/services/admin-session.service';
import { MockNotificationsRepository } from '../../../../../testing/mock-notifications.repository';
import { NOTIFICATIONS_REPOSITORY } from '../../domain/notifications.repository';
import { AdminNotificationsComponent } from './admin-notifications';

describe('AdminNotificationsComponent (M7-09 / ADM-SCR-007)', () => {
  const futureUtc = () => new Date(Date.now() + 3600_000).toISOString();

  function setup(authenticated = true) {
    TestBed.configureTestingModule({
      imports: [AdminNotificationsComponent],
      providers: [
        provideRouter([]),
        MockNotificationsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: NOTIFICATIONS_REPOSITORY, useExisting: MockNotificationsRepository },
      ],
    });

    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.clearSession();
    if (authenticated) {
      sessionService.setSession({
        userId: 'adm-1',
        email: 'admin@buildzync.lk',
        fullName: 'A. Perera',
        role: 'PlatformAdmin',
        mfaVerified: true,
        tokenVersion: 1,
        expiresAtUtc: futureUtc(),
      });
    }

    const fixture = TestBed.createComponent(AdminNotificationsComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, sessionService };
  }

  it('renders inbox notifications, filters unread items, and marks notifications read', () => {
    const { fixture, component } = setup();
    expect(component.store.unreadCount()).toBe(3);

    component.store.inboxReadFilter.set('unread');
    fixture.detectChanges();
    expect(component.store.filteredNotifications().length).toBe(3);

    const firstUnread = component.store.filteredNotifications()[0];
    component.store.selectNotification(firstUnread);
    fixture.detectChanges();

    expect(component.store.unreadCount()).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Inspect Related');
  });

  it('blocks unsafe external deep links and navigates only to allowlisted internal routes with MFA session', () => {
    const { component, sessionService } = setup();
    const router = TestBed.inject(Router);
    let navigatedUrl = '';
    router.navigateByUrl = ((url: string) => {
      navigatedUrl = url;
      return Promise.resolve(true);
    }) as typeof router.navigateByUrl;

    component.store.navigateToNotificationSource({
      id: 'bad-1',
      title: 'Suspicious',
      message: 'Unsafe target',
      category: 'System',
      isRead: false,
      createdAtUtc: new Date().toISOString(),
      targetRoute: 'https://evil.example.com/phish',
      sourceLabel: 'EXT',
    });
    expect(navigatedUrl).toBe('');
    expect(component.store.actionError()).toContain('Blocked unsafe deep-link target');

    const safe = component.store.notifications()[0];
    component.store.navigateToNotificationSource(safe);
    expect(navigatedUrl).toBe('/admin/verification');

    sessionService.clearSession();
    navigatedUrl = '';
    component.store.navigateToNotificationSource(safe);
    expect(navigatedUrl).toBe('');
    expect(component.store.actionError()).toContain('MFA-verified PlatformAdmin');
  });

  it('validates announcement composer, protects unsaved edits, and publishes through confirm modal', () => {
    const { fixture, component } = setup();
    component.store.requestTabSwitch('announcements');
    component.store.toggleComposer(true);
    fixture.detectChanges();

    component.store.updateComposerField('title', 'No');
    component.store.requestAnnouncementPublish();
    expect(component.store.actionError()).toContain('between 5 and 140');
    expect(component.store.publishConfirmOpen()).toBe(false);

    // Dirty check prompts confirmation on tab switch
    component.store.requestTabSwitch('inbox');
    expect(component.store.unsavedModalOpen()).toBe(true);
    component.store.stayOnEditor();
    expect(component.store.activeTab()).toBe('announcements');
    expect(component.store.composeMode()).toBe(true);

    // Valid submit
    component.store.updateComposerField('title', 'Scheduled Tender Freeze Advisory');
    component.store.updateComposerField('body', 'All tender clarifications must go through official portal threads.');
    component.store.requestAnnouncementPublish();
    expect(component.store.publishConfirmOpen()).toBe(true);

    component.store.confirmAnnouncementPublish();
    fixture.detectChanges();

    expect(component.store.composeMode()).toBe(false);
    expect(component.store.formDirty()).toBe(false);
    expect(component.store.announcements()[0].title).toBe('Scheduled Tender Freeze Advisory');
  });

  it('requires confirmation to retry Failed deliveries and disables retry on Delivered records', () => {
    const { fixture, component } = setup();
    component.store.requestTabSwitch('delivery');
    fixture.detectChanges();

    const delivered = component.store.deliveries().find((d) => d.deliveryState === 'Delivered')!;
    expect(component.store.canRetry(delivered)).toBe(false);
    component.store.requestDeliveryRetry(delivered);
    expect(component.store.pendingRetryRecord()).toBeNull();

    const failed = component.store.deliveries().find((d) => d.id === 'dlv-501')!;
    expect(component.store.canRetry(failed)).toBe(true);
    component.store.requestDeliveryRetry(failed);
    expect(component.store.pendingRetryRecord()?.id).toBe('dlv-501');

    component.store.confirmDeliveryRetry();
    fixture.detectChanges();

    const updated = component.store.deliveries().find((d) => d.id === 'dlv-501')!;
    expect(updated.deliveryState).toBe('Queued');
    expect(updated.attemptCount).toBe(2);
  });
});
