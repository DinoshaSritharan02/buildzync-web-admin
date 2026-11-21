import { TestBed } from '@angular/core/testing';
import { LoadingStateService } from './loading-state.service';

describe('LoadingStateService', () => {
  it('tracks active count across overlapping requests and clamps at zero', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(LoadingStateService);

    expect(service.isLoading()).toBe(false);
    expect(service.activeCount()).toBe(0);

    service.begin();
    service.begin();
    expect(service.activeCount()).toBe(2);
    expect(service.isLoading()).toBe(true);

    service.end();
    expect(service.activeCount()).toBe(1);
    expect(service.isLoading()).toBe(true);

    service.end();
    expect(service.activeCount()).toBe(0);
    expect(service.isLoading()).toBe(false);

    service.end();
    expect(service.activeCount()).toBe(0);
  });

  it('resets active loading state immediately', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(LoadingStateService);

    service.begin();
    service.begin();
    service.reset();

    expect(service.activeCount()).toBe(0);
    expect(service.isLoading()).toBe(false);
  });
});
