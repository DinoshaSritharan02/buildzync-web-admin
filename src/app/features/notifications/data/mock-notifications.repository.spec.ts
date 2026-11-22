import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../core/adapters/mock-admin-governance.adapter';
import { MockNotificationsRepository } from './mock-notifications.repository';

describe('MockNotificationsRepository (M7-09)', () => {
  it('blocks mock notifications operations when ADMIN_ALLOW_MOCK_ADAPTERS is false', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockNotificationsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });

    const repo = TestBed.inject(MockNotificationsRepository);

    await expect(firstValueFrom(repo.getNotificationsSnapshot())).rejects.toMatchObject({
      status: 403,
      error: { code: 'MOCK_GOVERNANCE_DISABLED' },
    });

    await expect(firstValueFrom(repo.retryDelivery('dlv-501', 'k1'))).rejects.toMatchObject({
      status: 403,
      error: { code: 'MOCK_GOVERNANCE_DISABLED' },
    });
  });

  it('prevents retry on Delivered records and allows idempotent retry once per key on Failed records', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockNotificationsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });

    const repo = TestBed.inject(MockNotificationsRepository);

    await expect(firstValueFrom(repo.retryDelivery('dlv-502', 'key-delivered'))).rejects.toMatchObject({
      status: 409,
      error: { code: 'DELIVERY_NOT_RETRYABLE' },
    });

    const retried = await firstValueFrom(repo.retryDelivery('dlv-501', 'key-fail-1'));
    expect(retried.deliveryState).toBe('Queued');
    expect(retried.attemptCount).toBe(2);

    await expect(firstValueFrom(repo.retryDelivery('dlv-501', 'key-fail-1'))).rejects.toMatchObject({
      status: 409,
      error: { code: 'DUPLICATE_RETRY_REQUEST' },
    });
  });

  it('validates announcement schedule and rejects duplicate idempotency key submission', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockNotificationsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
      ],
    });

    const repo = TestBed.inject(MockNotificationsRepository);

    await expect(
      firstValueFrom(
        repo.createOrPublishAnnouncement(
          {
            title: 'Short',
            targetAudience: 'All Users',
            messageBody: 'Valid announcement message body.',
            publishImmediately: false,
            scheduledForUtc: '2020-01-01T00:00:00Z',
          },
          'ann-bad',
          'Admin',
        ),
      ),
    ).rejects.toMatchObject({ status: 422 });

    const created = await firstValueFrom(
      repo.createOrPublishAnnouncement(
        {
          title: 'Valid Scheduled Advisory',
          targetAudience: 'Verified Contractors',
          messageBody: 'Valid compliance advisory notice body for contractors.',
          publishImmediately: true,
        },
        'ann-dup-key',
        'A. Perera',
      ),
    );
    expect(created.status).toBe('Published');

    await expect(
      firstValueFrom(
        repo.createOrPublishAnnouncement(
          {
            title: 'Valid Scheduled Advisory',
            targetAudience: 'Verified Contractors',
            messageBody: 'Valid compliance advisory notice body for contractors.',
            publishImmediately: true,
          },
          'ann-dup-key',
          'A. Perera',
        ),
      ),
    ).rejects.toMatchObject({ status: 409, error: { code: 'DUPLICATE_ANNOUNCEMENT_SUBMISSION' } });
  });
});
