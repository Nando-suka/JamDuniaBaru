import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlarmTimerService } from './alarm-timer.service';
import { FavoritesService } from './favorites.service';
import { City } from './search.service';
import { ThemeService } from './theme.service';

/**
 * Chaos experiments for JamDuniaBaru. See CHAOS_EXPERIMENTS.md for the
 * catalog, steady-state definition, abort conditions, and kill switch.
 *
 * Steady state (user-facing): the app boots, renders clocks, and schedules
 * alarms/timers correctly; the full unit suite is green.
 *
 * Blast radius: each experiment runs in isolation via
 * `npx ng test --include src/app/chaos-experiments.spec.ts`.
 * Abort condition: any pre-existing spec regresses -> stop and revert.
 * Kill switch: delete this file (experiments are additive specs only).
 */

const throwingStorage = {
  getItem: vi.fn(() => {
    throw new Error('storage unavailable');
  }),
  setItem: vi.fn(() => {
    throw new Error('storage unavailable');
  }),
  removeItem: vi.fn(() => {
    throw new Error('storage unavailable');
  }),
  clear: vi.fn(() => {
    throw new Error('storage unavailable');
  }),
  key: vi.fn(() => {
    throw new Error('storage unavailable');
  }),
  length: 0,
};

function mapStorage(initial: Record<string, string> = {}) {
  const storage = new Map<string, string>(Object.entries(initial));
  return {
    getItem: vi.fn((key: string) => storage.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      storage.set(key, String(value));
    }),
    removeItem: vi.fn((key: string) => {
      storage.delete(key);
    }),
    clear: vi.fn(() => storage.clear()),
    key: vi.fn((index: number) => Array.from(storage.keys())[index] ?? null),
    get length() {
      return storage.size;
    },
  };
}

function stubAlarmWindow(storage: unknown, withNotification: boolean) {
  const fakeWindow: Record<string, unknown> = {
    localStorage: storage,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
    AudioContext: undefined,
  };
  if (withNotification) {
    fakeWindow['Notification'] = {
      permission: 'granted',
      requestPermission: vi.fn().mockResolvedValue('granted'),
    };
  }
  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('localStorage', storage);
  return fakeWindow;
}

const jakarta: City = { name: 'Jakarta', lat: -6.2088, lon: 106.8456, timeZone: 'Asia/Jakarta' };

describe('EXP-01 storage unavailable (localStorage throws)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('hypothesis: theme falls back to system/default and toggling still works in-memory', () => {
    vi.stubGlobal('localStorage', throwingStorage);
    TestBed.configureTestingModule({});

    const theme = TestBed.inject(ThemeService);

    expect(['light', 'dark']).toContain(theme.currentTheme());
    expect(() => theme.toggleTheme()).not.toThrow();
    expect(['light', 'dark']).toContain(theme.currentTheme());
  });

  it('hypothesis: favorites keep working in-memory when persistence throws', () => {
    vi.stubGlobal('localStorage', throwingStorage);

    const favorites = new FavoritesService();
    expect(() => favorites.addFavorite(jakarta)).not.toThrow();
    expect(favorites.isFavorite(jakarta)).toBe(true);
    expect(favorites.getFavoritesCount()).toBe(1);
  });

  it('hypothesis: alarms still schedule in-memory when persistence throws', () => {
    stubAlarmWindow(throwingStorage, true);

    const service = new AlarmTimerService();
    expect(service.alarms()).toHaveLength(0);

    service.addAlarm('07:30', 'Wake up', true, ['mon', 'wed'], 'chime', 10);
    expect(service.alarms()).toHaveLength(1);
    expect(service.alarms()[0]).toMatchObject({ label: 'Wake up', repeat: true });
  });
});

describe('EXP-02 corrupt persisted state', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('hypothesis: non-array favorites payload is discarded instead of breaking rendering', () => {
    vi.stubGlobal('localStorage', mapStorage({ 'jam-dunia-favorites': '{"oops":true}' }));

    const favorites = new FavoritesService();
    expect(Array.isArray(favorites.getFavorites())).toBe(true);
    expect(favorites.getFavorites()).toEqual([]);
    expect(favorites.getFavoritesCount()).toBe(0);
    expect(() => favorites.isFavorite(jakarta)).not.toThrow();
    expect(favorites.isFavorite(jakarta)).toBe(false);
  });

  it('hypothesis: malformed favorites entries are dropped, valid entries kept', () => {
    vi.stubGlobal(
      'localStorage',
      mapStorage({
        'jam-dunia-favorites': JSON.stringify([
          jakarta,
          { name: 42, lat: 'x', lon: null },
          null,
          'not-a-city',
        ]),
      })
    );

    const favorites = new FavoritesService();
    expect(favorites.getFavorites()).toHaveLength(1);
    expect(favorites.getFavorites()[0]).toMatchObject({ name: 'Jakarta' });
  });

  it('drops unknown persisted favorites and restores the canonical timezone for known cities', () => {
    vi.stubGlobal(
      'localStorage',
      mapStorage({
        'jam-dunia-favorites': JSON.stringify([
          { ...jakarta, timeZone: 'America/New_York' },
          { name: 'Atlantis', lat: 0, lon: 0, timeZone: 'UTC' },
        ]),
      })
    );

    const favorites = new FavoritesService();

    expect(favorites.getFavoritesCount()).toBe(1);
    expect(favorites.getFavorites()).toEqual([
      { name: 'Jakarta', lat: -6.2088, lon: 106.8456, timeZone: 'Asia/Jakarta' },
    ]);
  });

  it('deduplicates persisted favorites and rejects coordinates outside valid ranges', () => {
    vi.stubGlobal(
      'localStorage',
      mapStorage({
        'jam-dunia-favorites': JSON.stringify([
          jakarta,
          jakarta,
          { name: 'Paris', lat: 91, lon: 2.3522 },
        ]),
      })
    );

    const favorites = new FavoritesService();

    expect(favorites.getFavoritesCount()).toBe(1);
    expect(favorites.getFavorites()).toEqual([
      { name: 'Jakarta', lat: -6.2088, lon: 106.8456, timeZone: 'Asia/Jakarta' },
    ]);
  });

  it('returns copies of favorite cities so callers cannot mutate signal state', () => {
    vi.stubGlobal('localStorage', mapStorage());
    const favorites = new FavoritesService();
    favorites.addFavorite(jakarta);

    const returned = favorites.getFavorites();
    returned[0].name = 'Changed';

    expect(favorites.getFavorites()[0].name).toBe('Jakarta');
  });

  it('hypothesis: unparsable favorites JSON falls back to an empty list', () => {
    vi.stubGlobal('localStorage', mapStorage({ 'jam-dunia-favorites': '{oops' }));

    const favorites = new FavoritesService();
    expect(favorites.getFavorites()).toEqual([]);
  });

  it('hypothesis: an unrecognized stored theme value falls back to light/dark', () => {
    vi.stubGlobal('localStorage', mapStorage({ 'app-theme': 'banana' }));
    TestBed.configureTestingModule({});

    const theme = TestBed.inject(ThemeService);
    expect(['light', 'dark']).toContain(theme.currentTheme());
  });
});

describe('EXP-03 Notification API absent', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('hypothesis: timers still expire and clean up with no Notification constructor available', () => {
    stubAlarmWindow(mapStorage(), false);
    const service = new AlarmTimerService();

    expect(service.isNotificationSupported()).toBe(false);

    vi.useFakeTimers();
    (window as any).setInterval = globalThis.setInterval.bind(globalThis);
    (window as any).clearInterval = globalThis.clearInterval.bind(globalThis);
    (window as any).setTimeout = globalThis.setTimeout.bind(globalThis);
    (window as any).clearTimeout = globalThis.clearTimeout.bind(globalThis);

    service.startTimer(2, 'EXP-03');
    expect(service.timers()[0]).toMatchObject({ label: 'EXP-03', state: 'running' });

    vi.advanceTimersByTime(2000);
    expect(service.timers()).toHaveLength(1);
    expect(service.timers()[0]).toMatchObject({ remaining: 0, state: 'expired' });

    vi.runOnlyPendingTimers();
    expect(service.timers()).toHaveLength(0);
    expect(service.activeTimers()).toHaveLength(0);
  });
});
