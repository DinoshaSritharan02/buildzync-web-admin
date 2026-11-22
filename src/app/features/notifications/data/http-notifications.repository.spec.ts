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

  it('loads announcements and linked delivery records from registered API v2.4 routes', async () => {
    const promise = firstValueFrom(repo.getNotificationsSnapshot());

    const annReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.announcements);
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

    const delReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.announcementDelivery('ann-1'));
    expect(delReq.request.method).toBe('GET');
    delReq.flush({ items: [] });

    const snap = await promise;
    expect(snap.announcements.length).toBe(1);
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

  it('fails closed on production delivery retry while GAP-ADM-07 is pending backend implementation', async () => {
    await expect(firstValueFrom(repo.retryDelivery('dlv-1'))).rejects.toMatchObject({
      status: 501,
      error: { code: 'GAP_ADM_07_RETRY_PENDING' },
    });
  });
});
