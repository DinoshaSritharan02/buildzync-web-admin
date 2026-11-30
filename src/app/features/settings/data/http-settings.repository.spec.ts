import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import { AdminSessionService } from '../../../core/services/admin-session.service';
import { HttpSettingsRepository } from './http-settings.repository';

describe('HttpSettingsRepository (M7-09)', () => {
  let repo: HttpSettingsRepository;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpSettingsRepository],
    });
    TestBed.inject(AdminSessionService).setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'A. Perera',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    });
    repo = TestBed.inject(HttpSettingsRepository);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads registered templates, policies, sessions, settings, categories, and profile cleanly', async () => {
    const snapPromise = firstValueFrom(repo.getSettingsSnapshot());

    httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.notificationTemplates).flush({ items: [] });
    httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.policies).flush({ items: [] });
    httpMock.expectOne(ADMIN_API_ENDPOINTS.auth.sessions).flush({ sessions: [] });
    httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.categories).flush({ items: [] });
    httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.settings).flush([]);
    httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.profile).flush({
      userId: 'adm-1',
      fullName: 'A. Perera',
      email: 'admin@buildzync.lk',
      phone: '+94771234567',
      department: 'Platform Governance',
    });

    const snap = await snapPromise;
    expect(snap.isDevFixture).toBe(false);
    expect(snap.privacyControls).toEqual([]);
    expect(snap.profile.phone).toBe('+94771234567');
  });

  it('patches and publishes notification templates and creates categories via live endpoints', async () => {
    const savePromise = firstValueFrom(
      repo.saveTemplate({
        id: 'tpl-01',
        templateKey: 'VERIFICATION_APPROVED',
        name: 'Updated Name',
        channel: 'Email',
        subject: 'Subject {{caseId}}',
        body: 'Valid template body {{companyName}}',
        status: 'Published',
        expectedVersion: 2,
      }),
    );

    const patchReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.notificationTemplateById('tpl-01'));
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ id: 'tpl-01', version: 3, status: 'Draft' });

    const pubReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.publishNotificationTemplate('tpl-01'));
    expect(pubReq.request.method).toBe('POST');
    pubReq.flush({ id: 'tpl-01', version: 3, status: 'Published' });

    const res = await savePromise;
    expect(res.status).toBe('Published');

    const catPromise = firstValueFrom(
      repo.createCategory({ code: 'X1', nameEn: 'En', nameTa: 'Ta', nameSi: 'Si' }),
    );
    const catReq = httpMock.expectOne('/v1/admin/categories');
    expect(catReq.request.method).toBe('POST');
    catReq.flush({ id: 'cat-x1', code: 'X1', nameEn: 'En', nameTa: 'Ta', nameSi: 'Si', status: 'Active', contractorsCount: 0, updatedAtUtc: '2026-11-27T00:00:00Z' });
    const createdCat = await catPromise;
    expect(createdCat.code).toBe('X1');
  });
});
