import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClockViewPreferencesService } from './clock.facade';

describe('ClockViewPreferencesService animation resets', () => {
  let service: ClockViewPreferencesService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    });
    service = new ClockViewPreferencesService();
  });

  afterEach(() => {
    service.cancelTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('does not let an earlier add-animation timeout clear a newer add', () => {
    service.triggerAddAnimation('Jakarta');

    vi.advanceTimersByTime(600);
    service.triggerAddAnimation('Bandung');

    vi.advanceTimersByTime(600);
    expect(service.recentlyAdded()).toBe('Bandung');

    vi.advanceTimersByTime(400);
    expect(service.recentlyAdded()).toBeNull();
  });

  it('does not let an earlier theme-animation timeout clear a newer theme toggle', () => {
    service.triggerThemeAnimation();

    vi.advanceTimersByTime(300);
    service.triggerThemeAnimation();

    vi.advanceTimersByTime(300);
    expect(service.recentlyToggledTheme()).toBe(true);

    vi.advanceTimersByTime(200);
    expect(service.recentlyToggledTheme()).toBe(false);
  });

  it('keeps timers for different animation states independent', () => {
    service.triggerAddAnimation('Tokyo');
    service.triggerThemeAnimation();

    vi.advanceTimersByTime(500);
    expect(service.recentlyToggledTheme()).toBe(false);
    expect(service.recentlyAdded()).toBe('Tokyo');

    vi.advanceTimersByTime(500);
    expect(service.recentlyAdded()).toBeNull();
  });
});
