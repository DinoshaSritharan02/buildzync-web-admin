import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import { HttpNotificationsRepository } from './http-notifications.repository';

describe('HttpNotificationsRepository (M7-09)', () => {
  let repo: HttpNotificationsRepository;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpNotificationsRepository],
    });
    repo = TestBed.inject(HttpNotificationsRepository);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads announcements, inbox notifications, and linked delivery records from live Admin routes', async () => {
    const promise = firstValueFrom(repo.getNotificationsSnapshot());

    const annReq = httpMock.expectOne(
      (r) => r.url === ADMIN_API_ENDPOINTS.governance.announcements && r.params.get('format') === 'portal',
    );
    expect(annReq.request.method).toBe('GET');
    annReq.flush({
      items: [
        {
          id: 'ann-1',
          title: 'Notice',
          messageBody: 'Details',
          targetAudience: 'All Users',
          status: 'Published',
          createdByAdmin: 'Admin',
          createdAtUtc: '2026-11-22T00:00:00Z',
          recipientGroupCount: 10,
          version: 1,
        },
      ],
    });

    const inboxReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.notifications);
    expect(inboxReq.request.method).toBe('GET');
    inboxReq.flush({ items: [] });

    const delReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.announcementDelivery('ann-1'));
    expect(delReq.request.method).toBe('GET');
    delReq.flush({ items: [] });

    const snap = await promise;
    expect(snap.announcements.length).toBe(1);
    expect(snap.notifications).toEqual([]);
    expect(snap.deliveries).toEqual([]);
  });

  it('publishes an announcement via POST announcements followed by POST publish', async () => {
    const promise = firstValueFrom(
      repo.createOrPublishAnnouncement(
        {
          title: 'Tender Advisory',
          targetAudience: 'Verified Contractors',
          messageBody: 'Submit updated insurance certificates.',
          publishImmediately: true,
        },
        'idem-ann-1',
        'A. Perera',
      ),
    );

    const createReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.announcements);
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.headers.get('Idempotency-Key')).toBe('idem-ann-1');
    createReq.flush({ id: 'ann-77', status: 'Draft' });

    const pubReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.publishAnnouncement('ann-77'));
    expect(pubReq.request.method).toBe('POST');
    pubReq.flush({ id: 'ann-77', status: 'Published' });

    const result = await promise;
    expect(result.status).toBe('Published');
  });

  it('dispatches delivery retry via POST /v1/admin/announcements/deliveries/{id}/retry', async () => {
    const promise = firstValueFrom(repo.retryDelivery('dlv-1'));
    const req = httpMock.expectOne('/v1/admin/announcements/deliveries/dlv-1/retry');
    expect(req.request.method).toBe('POST');
    req.flush({
      id: 'dlv-1',
      announcementId: 'ann-1',
      sourceEventRef: 'ann-1',
      recipientDisplay: 'user@example.lk',
      recipientRole: 'ContractorPM',
      title: 'Notice',
      channel: 'Email',
      deliveryState: 'Delivered',
      attemptCount: 2,
      maxAttempts: 3,
      lastAttemptAtUtc: '2026-11-27T00:00:00Z',
    });

    const retried = await promise;
    expect(retried.deliveryState).toBe('Delivered');
  });

  it('normalizes lowercase backend notification categories to UI NotificationCategory values', async () => {
    const promise = firstValueFrom(repo.getNotificationsSnapshot());

    httpMock
      .expectOne((r) => r.url === ADMIN_API_ENDPOINTS.governance.announcements)
      .flush({ items: [] });
    httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.notifications).flush({
      items: [
        {
          id: 'ntf-v',
          title: 'Doc check',
          message: 'New case',
          category: 'verification',
          isRead: false,
          createdAtUtc: '2026-11-28T00:00:00Z',
          targetRoute: '/admin/verification',
          sourceLabel: 'VerificationRequest',
        },
        {
          id: 'ntf-a',
          title: 'Security',
          message: 'Account suspended',
          category: 'account',
          isRead: true,
          createdAtUtc: '2026-11-28T00:00:00Z',
          targetRoute: '/admin/users',
          sourceLabel: 'UserAccount',
        },
      ],
    });

    const snap = await promise;
    expect(snap.notifications.map((n) => n.category)).toEqual(['Verification', 'Governance']);
  });
});
