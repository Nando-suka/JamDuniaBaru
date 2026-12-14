import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';
import { App } from './app';
import { City } from './search.service';
import { AlarmTimerService } from './alarm-timer.service';
import { AlarmTimerComponent } from './alarm-timer.component';
import { TimezoneConverterComponent } from './timezone-converter.component';
import { ToastService } from './toast.service';

describe('App', () => {
  let fixture: any;

  beforeEach(async () => {
    // Install a complete in-memory storage stub before Angular creates any
    // services (e.g. ThemeService reads localStorage during construction).
    const storage = new Map<string, string>();
    const fakeLocalStorage = {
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
    vi.stubGlobal('localStorage', fakeLocalStorage);

    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
    fixture = TestBed.createComponent(App);
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should create the app', () => {
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render search input with correct placeholder', async () => {
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const input = compiled.querySelector('.search-input') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(input.placeholder).toContain('Cari');
  });

  it('should associate the city search input with a label', async () => {
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const input = compiled.querySelector('#city-search-input') as HTMLInputElement;
    const label = compiled.querySelector('label[for="city-search-input"]');

    expect(input).toBeTruthy();
    expect(label?.textContent).toContain('Search cities');
  });

  it('keeps the ticking clock out of live announcements and announces minute changes separately', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-10-12T10:34:58'));
      fixture.detectChanges();

      const visibleStatus = fixture.nativeElement.querySelector('.clock-status') as HTMLElement;
      const liveStatus = fixture.nativeElement.querySelector(
        '.clock-status + .visually-hidden'
      ) as HTMLElement;
      expect(visibleStatus.textContent).toContain('Local time now:');
      expect(visibleStatus.textContent).not.toContain('Last updated:');
      expect(visibleStatus.hasAttribute('aria-live')).toBe(false);
      expect(liveStatus.getAttribute('aria-live')).toBe('polite');
      expect(liveStatus.textContent?.trim()).toBe('');

      vi.advanceTimersByTime(1000);
      fixture.detectChanges();
      expect(liveStatus.textContent?.trim()).toBe('');

      vi.advanceTimersByTime(1000);
      fixture.detectChanges();
      expect(liveStatus.textContent).toContain('Local time changed:');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not display a last-updated time when no data refresh occurs', async () => {
    await fixture.whenStable();

    const status = fixture.nativeElement.querySelector('.clock-status') as HTMLElement;
    expect(status.textContent).toContain('Local time now:');
    expect(status.textContent).not.toContain('Last updated:');
    expect(status.hasAttribute('aria-live')).toBe(false);
    expect(status.hasAttribute('role')).toBe(false);
  });

  it('formats city clocks using IANA timezone daylight-saving rules', () => {
    const app = fixture.componentInstance;
    const cities = app.facade.getAllLocations();
    const newYork = cities.find((city: City) => city.name === 'New York')!;
    const sydney = cities.find((city: City) => city.name === 'Sydney')!;
    expect(newYork.timeZone).toBe('America/New_York');
    expect(sydney.timeZone).toBe('Australia/Sydney');
    app.timeFormat.set('24h');

    app.currentTime.set(new Date('2024-07-01T16:00:00Z'));
    expect(app.getFormattedTime(newYork)).toMatch(/12[.:]00[.:]00/);
    expect(app.getFormattedTime(sydney)).toMatch(/02[.:]00[.:]00/);

    app.currentTime.set(new Date('2024-01-01T16:00:00Z'));
    expect(app.getFormattedTime(newYork)).toMatch(/11[.:]00[.:]00/);
    expect(app.getFormattedTime(sydney)).toMatch(/03[.:]00[.:]00/);
  });

  it('reuses city time formatters for repeated clock updates', () => {
    const app = fixture.componentInstance;
    const newYork = app.facade.getAllLocations().find((city: City) => city.name === 'New York')!;
    const formatterCache = (
      app as unknown as {
        cityTimeFormatters: Map<string, Intl.DateTimeFormat>;
      }
    ).cityTimeFormatters;

    app.getFormattedTime(newYork);
    expect(formatterCache.size).toBe(1);
    app.getFormattedTime(newYork);

    expect(formatterCache.size).toBe(1);
  });

  it('names the time-format button by the format it will switch to', () => {
    const app = fixture.componentInstance;
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector(
      '.floating-controls .control-btn'
    ) as HTMLButtonElement;
    const initialFormat = app.timeFormat();
    expect(button.getAttribute('aria-label')).toBe(
      initialFormat === '24h' ? 'Switch to 12-hour format' : 'Switch to 24-hour format'
    );

    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-label')).toBe(
      initialFormat === '24h' ? 'Switch to 24-hour format' : 'Switch to 12-hour format'
    );
  });

  it('assigns a valid IANA timezone to every clock location', () => {
    const app = fixture.componentInstance;

    for (const city of app.facade.getAllLocations()) {
      expect(city.timeZone).toBeTruthy();
      expect(() =>
        new Intl.DateTimeFormat('en-US', { timeZone: city.timeZone }).format(new Date())
      ).not.toThrow();
    }
  });

  it('keeps city names unique for template tracking', () => {
    const cityNames = fixture.componentInstance.facade
      .getAllLocations()
      .map((city: City) => city.name);

    expect(new Set(cityNames).size).toBe(cityNames.length);
  });

  it('should give each favorite toggle a city-specific accessible name and pressed state', async () => {
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('.favorite-btn') as HTMLButtonElement;
    const cityName = fixture.nativeElement.querySelector('.city-name')?.textContent?.trim();

    expect(button.getAttribute('aria-label')).toBe(`Add ${cityName} to favorites`);
    expect(button.getAttribute('aria-pressed')).toBe('false');

    button.click();
    fixture.detectChanges();

    expect(button.getAttribute('aria-label')).toContain(`Remove ${cityName} from favorites`);
    expect(button.getAttribute('aria-pressed')).toBe('true');

    button.click();
    fixture.detectChanges();
  });

  it('should dismiss favorite confirmation feedback after a short delay', async () => {
    const app = fixture.componentInstance;
    const city = app.facade.getAllLocations()[0];
    const wasFavorite = app.favoritesService.isFavorite(city);

    vi.useFakeTimers();
    try {
      app.toggleFavorite(city);
      fixture.detectChanges();
      expect(app.actionFeedback()).toContain(city.name);
      expect(fixture.nativeElement.querySelector('.action-feedback')).toBeTruthy();

      vi.advanceTimersByTime(2500);
      fixture.detectChanges();
      expect(app.actionFeedback()).toBe('');
      expect(fixture.nativeElement.querySelector('.action-feedback')).toBeNull();
    } finally {
      if (app.favoritesService.isFavorite(city) !== wasFavorite) {
        app.favoritesService.toggleFavorite(city);
      }
      vi.useRealTimers();
    }
  });

  it('should offer a show-all action when favorites are empty', async () => {
    const app = fixture.componentInstance;
    app.facade.showFavoritesOnly.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const emptyState = fixture.nativeElement.querySelector('.favorites-empty-state') as HTMLElement;
    const showAllButton = emptyState.querySelector('button') as HTMLButtonElement;
    expect(emptyState).toBeTruthy();
    expect(showAllButton.textContent).toContain('Show all cities');

    showAllButton.click();
    fixture.detectChanges();
    expect(app.facade.showFavoritesOnly()).toBe(false);
  });

  it('should announce the selected city in the map status region', async () => {
    const app = fixture.componentInstance;
    app.showMapView.set(true);
    app.selectCityOnMap('Jakarta');
    fixture.detectChanges();
    await fixture.whenStable();

    const status = fixture.nativeElement.querySelector('.map-selection-status') as HTMLElement;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toContain('Selected city: Jakarta');

    const cityItems = Array.from(
      fixture.nativeElement.querySelectorAll('.map-city-list-item')
    ) as HTMLButtonElement[];
    expect(cityItems.length).toBe(Math.min(12, app.mapLocations.length));
    const selectedCityItem = cityItems.find((item) => item.textContent?.includes('Jakarta'));
    expect(selectedCityItem).toBeUndefined();
    expect(
      fixture.nativeElement.querySelector('.map-pin.selected')?.getAttribute('aria-label')
    ).toBe('Jakarta');

    const firstCity = cityItems[0].querySelector('span')?.textContent?.trim();
    cityItems[0].click();
    fixture.detectChanges();
    expect(app.activeMapCity()).toBe(firstCity);
    expect(cityItems[0].getAttribute('aria-pressed')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('.map-pin.selected')?.getAttribute('aria-label')
    ).toBe(firstCity);

    const loadMoreButton = fixture.nativeElement.querySelector(
      '.map-city-load-more'
    ) as HTMLButtonElement;
    expect(loadMoreButton).toBeTruthy();
    loadMoreButton.click();
    await new Promise((resolve) => setTimeout(resolve, 1050));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.map-city-list-item')).toHaveLength(24);

    app.zoomMapIn();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.world-map') as HTMLElement).style.transform).toBe(
      'scale(1.25)'
    );
    for (let step = 0; step < 10; step++) app.zoomMapIn();
    expect(app.mapZoom()).toBe(2.5);
    for (let step = 0; step < 20; step++) app.zoomMapOut();
    expect(app.mapZoom()).toBe(1);
  });

  it('should expose autocomplete no-results and result-count status outside the listbox', async () => {
    const app = fixture.componentInstance;
    app.showTimezoneConverter.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const converter = fixture.debugElement.query(By.directive(TimezoneConverterComponent))
      .componentInstance as TimezoneConverterComponent;
    const root = fixture.nativeElement as HTMLElement;
    const fromInput = root.querySelector('#from-city-input') as HTMLInputElement;

    converter.searchFromQuery.set('not-a-real-city');
    converter.showFromDropdown.set(true);
    fixture.detectChanges();

    let resultStatus = root.querySelector('#from-city-result-status') as HTMLElement;
    expect(resultStatus.getAttribute('role')).toBe('status');
    expect(resultStatus.textContent).toContain('No cities found');
    expect(fromInput.getAttribute('aria-describedby')).toBe('from-city-result-status');
    expect(root.querySelectorAll('#from-city-listbox [role="option"]')).toHaveLength(0);

    converter.searchFromQuery.set('New');
    fixture.detectChanges();
    resultStatus = root.querySelector('#from-city-result-status') as HTMLElement;
    expect(resultStatus.getAttribute('aria-live')).toBe('polite');
    expect(resultStatus.textContent).toContain('Matching cities: 1');
    expect(root.querySelectorAll('#from-city-listbox [role="option"]')).toHaveLength(1);
  });

  it('should label the mobile tools trigger for assistive technology', async () => {
    const app = fixture.componentInstance as any;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 500,
    });
    app.onResize();
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const trigger = compiled.querySelector('.tools-trigger') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    expect(trigger.getAttribute('aria-label')).toBe('Open tools menu');
  });

  it('keeps focus inside the mobile tools dialog when focus moves to the background', async () => {
    const app = fixture.componentInstance as any;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 500,
    });
    app.onResize();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector('.tools-trigger') as HTMLButtonElement;
    trigger.focus();
    app.toggleToolsSheet();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const dialog = root.querySelector('#mobile-tools-sheet') as HTMLElement;
    const backgroundButton = root.querySelector('.favorite-btn') as HTMLButtonElement;
    expect(root.querySelector('.container')?.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(dialog.querySelector('.mobile-tool-btn'));

    backgroundButton.focus();
    expect(document.activeElement).toBe(dialog.querySelector('.mobile-tool-btn'));

    root
      .querySelector('.mobile-tools-backdrop')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(app.showToolsSheet()).toBe(false);
    expect(root.querySelector('.container')?.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('should show an explicit status label for enabled alarms', async () => {
    const alarmService = TestBed.inject(AlarmTimerService);
    alarmService.addAlarm('07:00', 'Wake up', true, [], 'chime', 5);

    fixture.componentInstance.showAlarmTimer.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const statusText = Array.from(compiled.querySelectorAll('strong')).some((node) =>
      node.textContent?.includes('Enabled')
    );

    expect(statusText).toBe(true);
  });

  it('should show a paused status label when an alarm is disabled', async () => {
    const alarmService = TestBed.inject(AlarmTimerService);
    alarmService.addAlarm('07:00', 'Paused alarm', true, [], 'chime', 5);
    const alarm = alarmService.alarms()[0];
    alarmService.toggleAlarm(alarm.id);

    fixture.componentInstance.showAlarmTimer.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const statusText = Array.from(root.querySelectorAll('.status-value')).some((node) =>
      node.textContent?.includes('Paused')
    );

    expect(statusText).toBe(true);
  });

  it('should announce errors assertively and routine toast feedback politely', async () => {
    const toastService = TestBed.inject(ToastService);
    toastService.success('Alarm saved');
    toastService.error('Alarm could not be saved');
    fixture.componentInstance.showAlarmTimer.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const successToast = root.querySelector('.toast-success') as HTMLElement;
    const errorToast = root.querySelector('.toast-error') as HTMLElement;

    expect(successToast.getAttribute('role')).toBe('status');
    expect(successToast.getAttribute('aria-atomic')).toBe('true');
    expect(errorToast.getAttribute('role')).toBe('alert');
    expect(errorToast.getAttribute('aria-atomic')).toBe('true');
  });

  it('should defer notification guidance until scheduling and distinguish permission states', async () => {
    const alarmService = TestBed.inject(AlarmTimerService);
    const app = fixture.componentInstance;
    app.showAlarmTimer.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const alarmComponent = fixture.debugElement.query(By.directive(AlarmTimerComponent))
      .componentInstance as AlarmTimerComponent;

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.notification-banner')).toBeNull();

    vi.spyOn(alarmService, 'isNotificationSupported').mockReturnValue(true);
    alarmService.notificationPermission.set('default');
    alarmComponent.addOrUpdateAlarm();
    fixture.detectChanges();

    let banner = root.querySelector('.notification-banner') as HTMLElement;
    expect(banner.textContent).toContain('Allow notifications');
    expect(banner.querySelector('button')?.textContent).toContain('Allow Notifications');
    expect(banner.querySelector('a')).toBeNull();

    alarmService.notificationPermission.set('denied');
    expect(alarmComponent.notificationGuidanceState()).toBe('denied');

    const alarm = alarmService.alarms()[0];
    vi.spyOn(alarmService, 'isNotificationSupported').mockReturnValue(false);
    expect(alarmComponent.notificationGuidanceState()).toBe('unsupported');
    alarmService.removeAlarm(alarm.id);
  });

  it('should show notification guidance after starting a timer in a new session', async () => {
    const app = fixture.componentInstance;
    const alarmService = TestBed.inject(AlarmTimerService);
    app.showAlarmTimer.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const alarmComponent = fixture.debugElement.query(By.directive(AlarmTimerComponent))
      .componentInstance as AlarmTimerComponent;

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.notification-banner')).toBeNull();

    vi.spyOn(alarmService, 'isNotificationSupported').mockReturnValue(true);
    alarmService.notificationPermission.set('default');
    alarmComponent.startTimer();
    fixture.detectChanges();

    const banner = root.querySelector('.notification-banner') as HTMLElement;
    expect(banner.textContent).toContain('Allow notifications');

    const timer = alarmService.activeTimers()[0];
    if (timer) alarmService.stopTimer(timer.id);
  });
});
