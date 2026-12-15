import { TestBed } from '@angular/core/testing';
import { City } from './search.service';
import { TimezoneConverterService } from './timezone-converter.service';

describe('TimezoneConverterService', () => {
  let service: TimezoneConverterService;

  const newYork: City = {
    name: 'New York',
    lat: 40.7128,
    lon: -74.006,
    timeZone: 'America/New_York',
  };
  const phoenix: City = {
    name: 'Phoenix',
    lat: 33.4484,
    lon: -112.074,
    timeZone: 'America/Phoenix',
  };

  beforeEach(() => {
    const storage = new Map<string, string>();
    const fakeLocalStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
      clear: () => {
        storage.clear();
      },
    };
    Object.defineProperty(globalThis, 'localStorage', {
      value: fakeLocalStorage,
      configurable: true,
    });
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(TimezoneConverterService);
    service.reset();
  });

  it('uses daylight-saving offsets for current city offsets', () => {
    const summer = new Date('2024-07-01T16:00:00Z');
    const winter = new Date('2024-01-01T17:00:00Z');

    expect(service.getCityOffset(newYork, summer)).toBe(-4);
    expect(service.getCityOffset(newYork, winter)).toBe(-5);
    expect(service.getCityOffset(phoenix, summer)).toBe(-7);
  });

  it('converts a manual source time using the source and target IANA zones', () => {
    service.setFromCity(newYork);
    service.setToCity(phoenix);
    service.setInputDate('2024-07-01');
    service.setInputTime('12:00');

    const result = service.convertedResult();

    expect(result).toBeTruthy();
    expect(service.formatTime(result!.sourceTime, '24h', 'America/New_York')).toMatch(/12[.:]00/);
    expect(service.formatTime(result!.convertedTime, '24h', 'America/Phoenix')).toMatch(/09[.:]00/);
    expect(result!.offsetDifference).toBe(-3);

    service.setInputDate('2024-01-01');
    const winterResult = service.convertedResult();

    expect(winterResult).toBeTruthy();
    expect(service.formatTime(winterResult!.sourceTime, '24h', 'America/New_York')).toMatch(
      /12[.:]00/
    );
    expect(service.formatTime(winterResult!.convertedTime, '24h', 'America/Phoenix')).toMatch(
      /10[.:]00/
    );
    expect(winterResult!.offsetDifference).toBe(-2);
  });

  it('rejects nonexistent spring-forward times instead of inventing a conversion', () => {
    service.setFromCity(newYork);
    service.setToCity(phoenix);
    service.setInputDate('2024-03-10');
    service.setInputTime('02:30');

    expect(service.convertedResult()).toBeNull();
  });

  it('resolves ambiguous fall-back times to their first occurrence', () => {
    service.setFromCity(newYork);
    service.setToCity(phoenix);
    service.setInputDate('2024-11-03');
    service.setInputTime('01:30');

    const result = service.convertedResult();

    expect(result).toBeTruthy();
    // First 01:30 is EDT (UTC-4) = 05:30Z; Phoenix is UTC-7, so -3h.
    expect(result!.sourceTime.getUTCHours()).toBe(5);
    expect(service.formatTime(result!.sourceTime, '24h', 'America/New_York')).toMatch(/01[.:]30/);
    expect(result!.offsetDifference).toBe(-3);
    expect(service.formatTime(result!.convertedTime, '24h', 'America/Phoenix')).toMatch(/22[.:]30/);
  });

  it('returns no result for invalid manual dates and times', () => {
    service.setFromCity(newYork);
    service.setToCity(phoenix);

    const invalidInputs: Array<[string, string]> = [
      ['2024-02-30', '12:00'],
      ['2024-13-01', '12:00'],
      ['not-a-date', '12:00'],
      ['2024-01-01', '25:00'],
      ['2024-01-01', '12:60'],
      ['2024-01-01', 'noon'],
    ];

    for (const [date, time] of invalidInputs) {
      service.setInputDate(date);
      service.setInputTime(time);
      expect(service.convertedResult()).toBeNull();
    }
  });

  it('switches between manual input and current time', () => {
    service.setFromCity(newYork);
    service.setToCity(phoenix);
    service.currentTime.set(new Date('2024-07-01T16:00:00Z'));

    service.setUseCurrentTime(true);
    let result = service.convertedResult();
    expect(result).toBeTruthy();
    expect(service.formatTime(result!.sourceTime, '24h', 'America/New_York')).toMatch(/12[.:]00/);

    service.setInputTime('09:00');
    expect(service.useCurrentTime()).toBe(false);
    result = service.convertedResult();
    expect(result).toBeTruthy();
    expect(service.formatTime(result!.sourceTime, '24h', 'America/New_York')).toMatch(/09[.:]00/);

    service.setUseCurrentTime(true);
    expect(service.useCurrentTime()).toBe(true);
    result = service.convertedResult();
    expect(result).toBeTruthy();
    expect(service.formatTime(result!.sourceTime, '24h', 'America/New_York')).toMatch(/12[.:]00/);
  });

  it('canonicalizes persisted cities and rejects impossible coordinates', () => {
    const storageKey = 'jam-dunia-timezone-converter';
    const base = { inputTime: '12:00', inputDate: '2024-07-01', useCurrentTime: false };
    const loadFrom = (payload: unknown) => {
      localStorage.setItem(storageKey, JSON.stringify(payload));
      return new TimezoneConverterService();
    };

    const canonical = loadFrom({
      ...base,
      fromCity: { name: 'Jakarta', lat: -6.2088, lon: 106.8456, timeZone: 'America/New_York' },
      toCity: { name: 'Tokyo', lat: 35.6895, lon: 139.6917, timeZone: 'Asia/Tokyo' },
    });
    expect(canonical.selectedFromCity()).toMatchObject({
      name: 'Jakarta',
      lat: -6.2088,
      lon: 106.8456,
      timeZone: 'Asia/Jakarta',
    });
    expect(canonical.selectedToCity()?.timeZone).toBe('Asia/Tokyo');

    const impossibleLatitude = loadFrom({
      ...base,
      fromCity: { name: 'Jakarta', lat: 999, lon: 106.8456, timeZone: 'Asia/Jakarta' },
      toCity: null,
    });
    expect(impossibleLatitude.selectedFromCity()).toBeNull();

    const impossibleLongitude = loadFrom({
      ...base,
      fromCity: { name: 'Jakarta', lat: -6.2088, lon: -181, timeZone: 'Asia/Jakarta' },
      toCity: null,
    });
    expect(impossibleLongitude.selectedFromCity()).toBeNull();

    const unknownCity = loadFrom({
      ...base,
      fromCity: { name: 'Atlantis', lat: 0, lon: 0, timeZone: 'UTC' },
      toCity: null,
    });
    expect(unknownCity.selectedFromCity()).toBeNull();
  });
});
