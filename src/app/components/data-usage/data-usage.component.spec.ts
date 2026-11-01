import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DataUsageComponent } from './data-usage.component';
import { AnalyticsServiceService } from '../../service/analytics-service.service';

describe('DataUsageComponent', () => {
  let component: DataUsageComponent;
  let fixture: ComponentFixture<DataUsageComponent>;
  let analyticsService: jasmine.SpyObj<AnalyticsServiceService>;

  beforeEach(async () => {
    analyticsService = jasmine.createSpyObj<AnalyticsServiceService>('AnalyticsServiceService', ['getUsageData']);
    analyticsService.getUsageData.and.resolveTo([]);

    await TestBed.configureTestingModule({
      imports: [DataUsageComponent],
      providers: [
        {
          provide: AnalyticsServiceService,
          useValue: analyticsService
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DataUsageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('starts a new billing cycle on the 23rd', async () => {
    await component.loadUsageData();
    const today = new Date();
    const expectedStart = today.getDate() < 23
      ? new Date(today.getFullYear(), today.getMonth() - 1, 23)
      : new Date(today.getFullYear(), today.getMonth(), 23);

    expect(component.billingCycleStart).toEqual(expectedStart);
  });

  it('uses the latest cycle total and calculates daily usage from cumulative readings', async () => {
    const today = new Date();
    const todayReading = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    const cycleStart = new Date(component.billingCycleStart);
    const previousCycleReading = new Date(cycleStart);
    previousCycleReading.setDate(previousCycleReading.getDate() - 1);
    previousCycleReading.setHours(12);
    const firstCycleReading = new Date(cycleStart);
    firstCycleReading.setHours(1);
    const intermediateReading = new Date(cycleStart);
    intermediateReading.setDate(intermediateReading.getDate() + 1);
    if (intermediateReading > todayReading) {
      intermediateReading.setTime(todayReading.getTime());
    }
    intermediateReading.setHours(9);

    const createReading = (id: number, recordedAt: Date, total: number) => ({
      id,
      recorded_at: recordedAt.toISOString(),
      uptime: null,
      uptime_days: null,
      downloaded_gb: null,
      uploaded_gb: null,
      total_gb: null,
      total_data_usage_in_cycle: total,
      note: null
    });

    analyticsService.getUsageData.and.resolveTo([
      createReading(4, todayReading, 23),
      createReading(2, firstCycleReading, 10),
      createReading(1, previousCycleReading, 80),
      createReading(3, intermediateReading, 15)
    ]);

    await component.loadUsageData();

    expect(component.currentUsageGb).toBe(23);

    const cycleStartUsage = component.lastSevenDays.find(day =>
      day.date.toDateString() === firstCycleReading.toDateString()
    );
    const intermediateUsage = component.lastSevenDays.find(day =>
      day.date.toDateString() === intermediateReading.toDateString()
    );
    const todayUsage = component.lastSevenDays.find(day =>
      day.date.getFullYear() === today.getFullYear() &&
      day.date.getMonth() === today.getMonth() &&
      day.date.getDate() === today.getDate()
    );
    const cycleStartIsToday = cycleStart.toDateString() === today.toDateString();
    expect(cycleStartUsage?.amount).toBe(cycleStartIsToday ? 23 : 10);
    if (cycleStartIsToday) {
      expect(todayUsage?.amount).toBe(23);
    } else if (intermediateReading.toDateString() === todayReading.toDateString()) {
      expect(todayUsage?.amount).toBe(13);
    } else {
      expect(intermediateUsage?.amount).toBe(5);
      expect(todayUsage?.amount).toBe(8);
    }
  });

  it('treats a lower cumulative value as a counter reset instead of negative usage', async () => {
    const today = new Date();
    const earlierReading = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9);
    const laterReading = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    const createReading = (id: number, recordedAt: Date, total: number) => ({
      id,
      recorded_at: recordedAt.toISOString(),
      uptime: null,
      uptime_days: null,
      downloaded_gb: null,
      uploaded_gb: null,
      total_gb: null,
      total_data_usage_in_cycle: total,
      note: null
    });
    analyticsService.getUsageData.and.resolveTo([
      createReading(1, earlierReading, 25),
      createReading(2, laterReading, 3)
    ]);

    await component.loadUsageData();

    expect(component.currentUsageGb).toBe(3);
    expect(component.lastSevenDays[6].amount).toBe(28);
  });

  it('does not show a cumulative cycle total as one day of usage without a same-cycle baseline', async () => {
    const today = new Date();
    const cycleStart = new Date(component.billingCycleStart);
    const previousCycleReading = new Date(cycleStart);
    previousCycleReading.setDate(previousCycleReading.getDate() - 1);
    previousCycleReading.setHours(12);
    const todayReading = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    const createReading = (id: number, recordedAt: Date, total: number) => ({
      id,
      recorded_at: recordedAt.toISOString(),
      uptime: null,
      uptime_days: null,
      downloaded_gb: null,
      uploaded_gb: null,
      total_gb: null,
      total_data_usage_in_cycle: total,
      note: null
    });
    analyticsService.getUsageData.and.resolveTo([
      createReading(1, previousCycleReading, 200),
      createReading(2, todayReading, 814.22)
    ]);

    await component.loadUsageData();

    expect(component.currentUsageGb).toBe(814.22);

    const todayUsage = component.lastSevenDays.find(day =>
      day.date.toDateString() === today.toDateString()
    );
    if (today.toDateString() === cycleStart.toDateString()) {
      expect(todayUsage?.amount).toBe(814.22);
    } else {
      expect(todayUsage?.hasReadings).toBeFalse();
    }
  });
});
