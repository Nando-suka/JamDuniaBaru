import { Injectable, signal, computed } from '@angular/core';

export interface AnalogClockConfig {
  showLabels: boolean;
  showSeconds: boolean;
  size: 'small' | 'medium' | 'large';
  design: 'traditional' | 'modern' | 'minimal';
  use24Hour: boolean;
}

export interface ClockHandAngles {
  hour: number;
  minute: number;
  second: number;
}

@Injectable({
  providedIn: 'root',
})
export class AnalogClockService {
  private readonly timeFormatters = new Map<string, Intl.DateTimeFormat>();
  private readonly twelveHourFormatters = new Map<string, Intl.DateTimeFormat>();
  private readonly resolvedTimeZones = new Map<string, string>();

  // Shared animation-frame scheduler: one rAF loop drives every subscribed clock
  // instead of each clock running its own 60 FPS loop.
  private readonly frameSubscribers = new Set<() => void>();
  private frameHandle: number | null = null;

  // Configuration signals
  clockConfig = signal<AnalogClockConfig>({
    showLabels: true,
    showSeconds: true,
    size: 'medium',
    design: 'modern',
    use24Hour: true,
  });

  /**
   * Subscribe a per-frame callback to the shared animation loop.
   * @returns Unsubscribe function that also stops the loop when the last subscriber leaves.
   */
  subscribeToFrames(callback: () => void): () => void {
    this.frameSubscribers.add(callback);
    this.ensureFrameLoop();
    return () => this.unsubscribeFromFrames(callback);
  }

  private ensureFrameLoop(): void {
    if (this.frameHandle !== null || typeof requestAnimationFrame !== 'function') {
      return;
    }
    const loop = () => {
      this.frameHandle = requestAnimationFrame(loop);
      for (const subscriber of Array.from(this.frameSubscribers)) {
        subscriber();
      }
    };
    this.frameHandle = requestAnimationFrame(loop);
  }

  private unsubscribeFromFrames(callback: () => void): void {
    this.frameSubscribers.delete(callback);
    if (this.frameSubscribers.size === 0) {
      this.stopFrameLoop();
    }
  }

  private stopFrameLoop(): void {
    if (this.frameHandle !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.frameHandle);
      }
      this.frameHandle = null;
    }
  }

  /**
   * Calculate clock hand angles based on time
   * @param date Date to calculate from
   * @returns Object with hour, minute, second angles in degrees
   */
  getClockHandAngles(date: Date, timeZone = 'UTC'): ClockHandAngles {
    const safeDate = this.normalizeDate(date);
    const { hours, minutes, seconds } = this.getTimeParts(safeDate, timeZone);
    const milliseconds = safeDate.getMilliseconds();

    // Calculate smooth second hand angle (30 degrees per second + milliseconds)
    const secondAngle = (seconds + milliseconds / 1000) * 6; // 360 / 60 = 6 degrees per second

    // Calculate minute hand angle (6 degrees per minute + seconds adjustment)
    const minuteAngle = (minutes + seconds / 60) * 6; // 360 / 60 = 6 degrees per minute

    // Calculate hour hand angle (30 degrees per hour + minutes adjustment)
    const hours12 = hours % 12;
    const hourAngle = (hours12 + minutes / 60) * 30; // 360 / 12 = 30 degrees per hour

    return {
      hour: hourAngle,
      minute: minuteAngle,
      second: secondAngle,
    };
  }

  /**
   * Get size class for clock styling
   */
  getSizeClass(): string {
    const size = this.clockConfig().size;
    switch (size) {
      case 'small':
        return 'clock-small';
      case 'large':
        return 'clock-large';
      case 'medium':
      default:
        return 'clock-medium';
    }
  }

  /**
   * Get design class for clock styling
   */
  getDesignClass(): string {
    const design = this.clockConfig().design;
    switch (design) {
      case 'traditional':
        return 'clock-traditional';
      case 'minimal':
        return 'clock-minimal';
      case 'modern':
      default:
        return 'clock-modern';
    }
  }

  /**
   * Toggle clock size
   */
  toggleSize(): void {
    const sizes: Array<'small' | 'medium' | 'large'> = ['small', 'medium', 'large'];
    const current = this.clockConfig().size;
    const nextIndex = (sizes.indexOf(current) + 1) % sizes.length;
    this.clockConfig.update((config) => ({
      ...config,
      size: sizes[nextIndex],
    }));
  }

  /**
   * Toggle clock design
   */
  toggleDesign(): void {
    const designs: Array<'traditional' | 'modern' | 'minimal'> = [
      'traditional',
      'modern',
      'minimal',
    ];
    const current = this.clockConfig().design;
    const nextIndex = (designs.indexOf(current) + 1) % designs.length;
    this.clockConfig.update((config) => ({
      ...config,
      design: designs[nextIndex],
    }));
  }

  /**
   * Set specific configuration
   */
  setConfig(config: Partial<AnalogClockConfig>): void {
    this.clockConfig.update((current) => ({
      ...current,
      ...config,
    }));
  }

  /**
   * Toggle seconds visibility
   */
  toggleSeconds(): void {
    this.clockConfig.update((config) => ({
      ...config,
      showSeconds: !config.showSeconds,
    }));
  }

  /**
   * Toggle labels visibility
   */
  toggleLabels(): void {
    this.clockConfig.update((config) => ({
      ...config,
      showLabels: !config.showLabels,
    }));
  }

  /**
   * Format time for display in analog clock
   */
  formatTimeForClock(date: Date, use24Hour: boolean, timeZone = 'UTC', locale = 'en-US'): string {
    const safeDate = this.normalizeDate(date);
    const { hours, minutes, seconds } = this.getTimeParts(safeDate, timeZone);

    if (use24Hour) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    } else {
      const resolvedTimeZone = this.getDisplayTimeZone(timeZone);
      const formatterKey = JSON.stringify([locale, resolvedTimeZone]);
      let formatter = this.twelveHourFormatters.get(formatterKey);

      if (!formatter) {
        const options: Intl.DateTimeFormatOptions = {
          timeZone: resolvedTimeZone,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        };
        if (locale === 'id-ID') {
          options.dayPeriod = 'short';
        }
        formatter = new Intl.DateTimeFormat(locale, options);
        this.twelveHourFormatters.set(formatterKey, formatter);
      }

      return formatter.format(safeDate);
    }
  }

  getDisplayTimeZone(timeZone = 'UTC'): string {
    this.getTimeFormatter(timeZone);
    return this.resolvedTimeZones.get(timeZone) ?? 'UTC';
  }

  /**
   * Normalize a Date so invalid input (e.g. new Date(NaN)) cannot throw
   * inside Intl.formatToParts. Falls back to the Unix epoch deterministically.
   */
  private normalizeDate(date: Date): Date {
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date(0);
  }

  private getTimeParts(
    date: Date,
    timeZone: string
  ): { hours: number; minutes: number; seconds: number } {
    const parts = this.getTimeFormatter(timeZone).formatToParts(this.normalizeDate(date));
    const getPart = (type: 'hour' | 'minute' | 'second') =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);

    return { hours: getPart('hour'), minutes: getPart('minute'), seconds: getPart('second') };
  }

  private getTimeFormatter(timeZone: string): Intl.DateTimeFormat {
    let formatter = this.timeFormatters.get(timeZone);
    if (!formatter) {
      try {
        formatter = this.createTimeFormatter(timeZone);
      } catch (error) {
        if (!(error instanceof RangeError)) {
          throw error;
        }
        formatter = this.createTimeFormatter('UTC');
      }

      this.timeFormatters.set(timeZone, formatter);
      this.resolvedTimeZones.set(timeZone, formatter.resolvedOptions().timeZone);
    }
    return formatter;
  }

  private createTimeFormatter(timeZone: string): Intl.DateTimeFormat {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  }

  /**
   * Get Roman numerals for clock (traditional design)
   */
  getRomanNumerals(): string[] {
    return ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  }

  /**
   * Get array of hour markers (1-12)
   */
  getHourMarkers(): number[] {
    return Array.from({ length: 12 }, (_, i) => (i === 0 ? 12 : i));
  }
}
