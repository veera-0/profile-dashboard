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

  it('totals reading deltas in the billing cycle and daily buckets', async () => {
    const today = new Date();
    const todayReading = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    const beforeCycleStart = new Date(component.billingCycleStart);
    beforeCycleStart.setDate(beforeCycleStart.getDate() - 1);
    analyticsService.getUsageData.and.resolveTo([
      {
        id: 1,
        recorded_at: beforeCycleStart.toISOString(),
        uptime: null,
        uptime_days: null,
        downloaded_gb: null,
        uploaded_gb: null,
        total_gb: null,
        used_since_last_gb: 80,
        note: null
      },
      {
        id: 2,
        recorded_at: todayReading.toISOString(),
        uptime: null,
        uptime_days: null,
        downloaded_gb: null,
        uploaded_gb: null,
        total_gb: null,
        used_since_last_gb: 12.5,
        note: null
      }
    ]);

    await component.loadUsageData();

    expect(component.currentUsageGb).toBe(12.5);
    expect(component.lastSevenDays[6].amount).toBe(12.5);
  });
});
