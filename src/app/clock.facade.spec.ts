import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ClockFacade,
  ClockPaginationService,
  ClockViewPreferencesService,
  INITIAL_PAGE_SIZE,
  PAGE_SIZE,
} from './clock.facade';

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

  it('clears active animation states when timers are canceled', () => {
    service.triggerAddAnimation('Tokyo');
    service.triggerRemoveAnimation('Paris');
    service.triggerThemeAnimation();

    service.cancelTimers();

    expect(service.recentlyAdded()).toBeNull();
    expect(service.recentlyRemoved()).toBeNull();
    expect(service.recentlyToggledTheme()).toBe(false);

    vi.advanceTimersByTime(1000);
    expect(service.recentlyAdded()).toBeNull();
    expect(service.recentlyRemoved()).toBeNull();
    expect(service.recentlyToggledTheme()).toBe(false);
  });

  it('exposes animation state as read-only signals', () => {
    expect('set' in service.recentlyAdded).toBe(false);
    expect('update' in service.recentlyAdded).toBe(false);
    expect('set' in service.recentlyToggledTheme).toBe(false);
  });
});

describe('ClockPaginationService pagination', () => {
  let service: ClockPaginationService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = new ClockPaginationService();
  });

  afterEach(() => {
    service.cancelPending();
    vi.useRealTimers();
  });

  it('loadMore sets loading and increments items after the timer fires', () => {
    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE);
    expect(service.isLoading()).toBe(false);

    service.loadMore();

    expect(service.isLoading()).toBe(true);
    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE);

    vi.advanceTimersByTime(1000);

    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE + PAGE_SIZE);
    expect(service.isLoading()).toBe(false);
  });

  it('ignores overlapping load calls while a load is pending', () => {
    service.loadMore();
    service.loadMore();
    service.loadMore();

    vi.advanceTimersByTime(1000);

    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE + PAGE_SIZE);
    expect(service.isLoading()).toBe(false);
  });

  it('increments one page for each successive completed load', () => {
    service.loadMore();
    vi.advanceTimersByTime(1000);
    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE + PAGE_SIZE);

    service.loadMore();
    expect(service.isLoading()).toBe(true);
    vi.advanceTimersByTime(1000);

    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE + PAGE_SIZE * 2);
    expect(service.isLoading()).toBe(false);
  });

  it('reset cancels a pending load and restores the initial count', () => {
    service.loadMore();
    vi.advanceTimersByTime(500);

    service.reset();

    expect(service.isLoading()).toBe(false);
    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE);

    vi.advanceTimersByTime(1000);

    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE);
    expect(service.isLoading()).toBe(false);
  });

  it('cancelPending cancels the timer and clears the loading flag', () => {
    service.loadMore();
    vi.advanceTimersByTime(500);

    service.cancelPending();

    expect(service.isLoading()).toBe(false);

    vi.advanceTimersByTime(1000);

    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE);
    expect(service.isLoading()).toBe(false);
  });

  it('a canceled load allows a subsequent load to complete', () => {
    service.loadMore();
    service.cancelPending();

    service.loadMore();
    vi.advanceTimersByTime(1000);

    expect(service.itemsToShow()).toBe(INITIAL_PAGE_SIZE + PAGE_SIZE);
    expect(service.isLoading()).toBe(false);
  });

  it('exposes pagination state as read-only signals', () => {
    expect('set' in service.itemsToShow).toBe(false);
    expect('update' in service.itemsToShow).toBe(false);
    expect('set' in service.isLoading).toBe(false);
  });
});
describe('ClockFacade locations', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    });
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns copies that cannot mutate the internal location list', () => {
    const facade = TestBed.inject(ClockFacade);
    const returned = facade.getAllLocations();
    const originalLength = returned.length;
    const originalFirst = returned[0]!;
    const originalName = originalFirst.name;
    const originalTimeZone = originalFirst.timeZone;

    returned[0]!.name = 'Mutated City';
    returned[0]!.timeZone = 'Invalid/Zone';
    returned.pop();
    returned.push({ name: 'Injected City', lat: 0, lon: 0, timeZone: 'UTC' });

    const nextReturned = facade.getAllLocations();
    expect(nextReturned).not.toBe(returned);
    expect(nextReturned[0]).not.toBe(originalFirst);
    expect(nextReturned).toHaveLength(originalLength);
    expect(nextReturned[0]).toMatchObject({
      name: originalName,
      timeZone: originalTimeZone,
    });
    expect(facade.filteredLocations()[0]?.timeZone).toBe('Pacific/Honolulu');
  });

  it('exposes favorites filter state as read-only and changes it through actions', () => {
    const facade = TestBed.inject(ClockFacade);

    expect('set' in facade.showFavoritesOnly).toBe(false);
    expect('update' in facade.showFavoritesOnly).toBe(false);

    facade.toggleFavoritesOnly();
    expect(facade.showFavoritesOnly()).toBe(true);

    facade.showAllCities();
    expect(facade.showFavoritesOnly()).toBe(false);
  });

  it('exposes facade view state as read-only signals', () => {
    const facade = TestBed.inject(ClockFacade);

    expect('set' in facade.viewMode).toBe(false);
    expect('set' in facade.animationEnabled).toBe(false);
    expect('set' in facade.recentlyAdded).toBe(false);
  });
});
