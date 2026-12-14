import { describe, expect, it } from 'vitest';
import { AnalogClockService } from './analog-clock.service';

describe('AnalogClockService invalid date handling', () => {
  it('returns epoch-based hand angles for an invalid date without throwing', () => {
    const service = new AnalogClockService();
    const invalid = new Date(NaN);

    let angles: { hour: number; minute: number; second: number } | undefined;
    expect(() => {
      angles = service.getClockHandAngles(invalid, 'UTC');
    }).not.toThrow();

    expect(angles).toEqual({ hour: 0, minute: 0, second: 0 });
  });

  it('formats an invalid date as epoch time without throwing', () => {
    const service = new AnalogClockService();
    const invalid = new Date(NaN);

    expect(() => service.formatTimeForClock(invalid, true, 'UTC')).not.toThrow();
    expect(service.formatTimeForClock(invalid, true, 'UTC')).toBe('00:00:00');
    expect(() => service.formatTimeForClock(invalid, false, 'UTC', 'en-US')).not.toThrow();
  });
});
