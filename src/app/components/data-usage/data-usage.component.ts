import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { AnalyticsServiceService } from '../../service/analytics-service.service';
import { UsageReading } from '../../model/Usage';

interface DailyUsage {
  date: Date;
  amount: number;
  hasReadings: boolean;
}

@Component({
  selector: 'app-data-usage',
  imports: [CommonModule],
  templateUrl: './data-usage.component.html',
  styleUrl: './data-usage.component.css'
})
export class DataUsageComponent {
  private readonly analyticsService = inject(AnalyticsServiceService);
  usageData: UsageReading[] = [];
  lastSevenDays: DailyUsage[] = [];
  readonly monthlyCapGb = 1000;
  currentUsageGb = 0;
  billingCycleStart = this.getBillingCycleStart(new Date());
  billingCycleEnd = this.getBillingCycleEnd(this.billingCycleStart);
  latestReadingAt: Date | null = null;
  loading = true;
  errorMessage = '';

  async ngOnInit(): Promise<void> {
    await this.loadUsageData();
  }

  async loadUsageData(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';

    try {
      this.usageData = await this.analyticsService.getUsageData();
      this.updateUsageSummary();
    } catch (error) {
      console.error('Failed to load usage data:', error);
      this.errorMessage = 'Usage data could not be loaded. Please try again.';
    } finally {
      this.loading = false;
    }
  }

  get usagePercent(): number {
    return Math.min((this.currentUsageGb / this.monthlyCapGb) * 100, 100);
  }

  get remainingAllowanceGb(): number {
    return Math.max(this.monthlyCapGb - this.currentUsageGb, 0);
  }

  get overAllowanceGb(): number {
    return Math.max(this.currentUsageGb - this.monthlyCapGb, 0);
  }

  get hasLastSevenDaysReadings(): boolean {
    return this.lastSevenDays.some(day => day.hasReadings);
  }

  getBarHeight(amount: number): number {
    const maximum = Math.max(...this.lastSevenDays.map(day => day.amount), 0);
    if (amount <= 0 || maximum === 0) {
      return 0;
    }

    return Math.max((amount / maximum) * 100, 6);
  }

  private updateUsageSummary(): void {
    const today = new Date();
    this.billingCycleStart = this.getBillingCycleStart(today);
    this.billingCycleEnd = this.getBillingCycleEnd(this.billingCycleStart);

    this.currentUsageGb = 0;
    this.latestReadingAt = null;

    const dailyTotals = new Map<string, { amount: number; hasReadings: boolean }>();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);

    for (let offset = 0; offset < 7; offset++) {
      const date = new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + offset);
      dailyTotals.set(this.getDateKey(date), { amount: 0, hasReadings: false });
    }

    const readings = this.usageData
      .map(reading => ({ reading, recordedAt: new Date(reading.recorded_at) }))
      .filter(item => !Number.isNaN(item.recordedAt.getTime()))
      .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());

    let previousReading: { cycleStartKey: string; total: number } | null = null;

    for (const { reading, recordedAt } of readings) {
      if (!this.latestReadingAt || recordedAt > this.latestReadingAt) {
        this.latestReadingAt = recordedAt;
      }

      const total = reading.total_data_usage_in_cycle;
      if (total === null || !Number.isFinite(total) || total < 0) {
        continue;
      }

      const readingCycleStartKey = this.getDateKey(this.getBillingCycleStart(recordedAt));
      const dateKey = this.getDateKey(recordedAt);
      const dailyUsage = this.getDailyUsage(
        total,
        previousReading?.cycleStartKey === readingCycleStartKey ? previousReading.total : null,
        dateKey === readingCycleStartKey
      );
      previousReading = { cycleStartKey: readingCycleStartKey, total };

      if (
        readingCycleStartKey === this.getDateKey(this.billingCycleStart) &&
        dateKey <= this.getDateKey(today)
      ) {
        this.currentUsageGb = total;
      }

      const dailyTotal = dailyTotals.get(dateKey);
      if (dailyTotal && dailyUsage !== null) {
        dailyTotal.amount += dailyUsage;
        dailyTotal.hasReadings = true;
      }
    }

    this.lastSevenDays = Array.from(dailyTotals, ([dateKey, usage]) => ({
      date: this.dateFromKey(dateKey),
      amount: usage.amount,
      hasReadings: usage.hasReadings
    }));
  }

  private getDailyUsage(
    total: number,
    previousCycleTotal: number | null,
    isCycleStartDate: boolean
  ): number | null {
    if (previousCycleTotal === null) {
      return isCycleStartDate ? total : null;
    }

    if (total < previousCycleTotal) {
      return total;
    }

    return total - previousCycleTotal;
  }

  private getBillingCycleStart(date: Date): Date {
    const monthOffset = date.getDate() < 23 ? -1 : 0;
    return new Date(date.getFullYear(), date.getMonth() + monthOffset, 23);
  }

  private getBillingCycleEnd(start: Date): Date {
    const nextStart = new Date(start.getFullYear(), start.getMonth() + 1, 23);
    return new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate() - 1);
  }

  private getDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private dateFromKey(dateKey: string): Date {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
}
