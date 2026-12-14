import { Component, OnInit, OnDestroy, signal, inject, computed } from '@angular/core';
import { LanguageService } from './languange.service';
import { LanguageDetectionService } from './languange-detection.service';
import { ThemeService } from './theme.service';
import { SearchService, City, getCityTimeZone as resolveCityTimeZone } from './search.service';
import { FavoritesService } from './favorites.service';
import { CommonModule } from '@angular/common';
import { ClockFacade } from './clock.facade';
import { AlarmTimerComponent } from './alarm-timer.component';
import { TimezoneConverterComponent } from './timezone-converter.component';
import { AnalogClockComponent } from './analog-clock.component';

// com[nent intialixe and simple app]
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, AlarmTimerComponent, TimezoneConverterComponent, AnalogClockComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})

// impmlemtn the detdo nad inti on ghe export pasth and dont implmen the class the other side.
export class App implements OnInit, OnDestroy {
  currentTime = signal(new Date());
  langService = inject(LanguageService);
  detectionService = inject(LanguageDetectionService);
  themeService = inject(ThemeService);
  searchService = inject(SearchService);
  favoritesService = inject(FavoritesService);
  facade = inject(ClockFacade);
  timeFormat = signal<'12h' | '24h'>(this.getStoredTimeFormat());
  showAlarmTimer = signal(false);
  showTimezoneConverter = signal(false);
  showAnalogClock = signal(false);
  showMapView = signal(false);
  activeMapCity = signal<string | null>(null);
  mapZoom = signal(1);
  showToolsSheet = signal(false);
  isMobileView = signal(false);
  scrollVisible = signal(false);
  scrollLabelVisible = signal(false);
  actionFeedback = signal('');
  clockAnnouncement = signal('');
  private focusReturnTarget: HTMLElement | null = null;
  private scrollLabelTimer: any;
  private actionFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private lastAnnouncedMinute = 0;
  private readonly cityTimeFormatters = new Map<string, Intl.DateTimeFormat>();
  private onScroll = () => {
    this.scrollVisible.set(window.scrollY > 240);
  };
  private onResize = () => {
    this.isMobileView.set(window.innerWidth <= 767);
    if (!this.isMobileView() && this.showToolsSheet()) {
      this.closeToolsSheet();
    }
  };
  private onToolsSheetFocusIn = (event: FocusEvent) => {
    const dialog = document.getElementById('mobile-tools-sheet');
    const target = event.target;
    if (this.showToolsSheet() && dialog && target instanceof Node && !dialog.contains(target)) {
      this.focusFirstToolButton();
    }
  };
  private timer: any;

  dict = this.langService.text;

  get mapLocations(): City[] {
    return this.facade.getAllLocations();
  }

  mapZoomPercent(): number {
    return Math.round(this.mapZoom() * 100);
  }

  zoomMapIn(): void {
    this.mapZoom.update((zoom) => Math.min(2.5, Math.round((zoom + 0.25) * 100) / 100));
  }

  zoomMapOut(): void {
    this.mapZoom.update((zoom) => Math.max(1, Math.round((zoom - 0.25) * 100) / 100));
  }

  resetMapZoom(): void {
    this.mapZoom.set(1);
  }

  private getStoredTimeFormat(): '12h' | '24h' {
    try {
      const stored = localStorage.getItem('jam-dunia-time-format');
      return stored === '12h' || stored === '24h' ? stored : '24h';
    } catch {
      return '24h';
    }
  }

  ngOnInit() {
    this.lastAnnouncedMinute = Math.floor(Date.now() / 60000);
    this.timer = setInterval(() => {
      const now = new Date();
      this.currentTime.set(now);
      const minute = Math.floor(now.getTime() / 60000);
      if (minute !== this.lastAnnouncedMinute) {
        this.lastAnnouncedMinute = minute;
        this.clockAnnouncement.set(this.formatClockAnnouncement(now));
      }
    }, 1000);

    this.onResize();
    this.detectAndSetLanguage();
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize, { passive: true });
  }

  async detectAndSetLanguage() {
    try {
      const browserLang = this.detectionService.detectBrowserLanguage();
      if (browserLang === 'en') {
        const locationLang = await this.detectionService.detectLanguageByLocation();
        this.langService.setLanguage(locationLang as 'id' | 'en');
      } else {
        this.langService.setLanguage(browserLang as 'id' | 'en');
      }
    } catch (error) {
      console.error('Error detecting language:', error);
    }
  }

  getCityTimeZone(city: City): string {
    return resolveCityTimeZone(city);
  }

  getFormattedTime(city: City): string {
    const locale = this.langService.currentLang() === 'id' ? 'id-ID' : 'en-US';
    const hour12 = this.timeFormat() === '12h';
    const timeZone = resolveCityTimeZone(city);
    const formatterKey = JSON.stringify([locale, hour12, timeZone]);
    let formatter = this.cityTimeFormatters.get(formatterKey);

    if (!formatter) {
      formatter = new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12,
        timeZone,
      });
      this.cityTimeFormatters.set(formatterKey, formatter);
    }

    return formatter.format(this.currentTime());
  }

  getLocalTime(): string {
    return new Intl.DateTimeFormat(this.langService.currentLang() === 'id' ? 'id-ID' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(this.currentTime());
  }

  private formatClockAnnouncement(date: Date): string {
    return new Intl.DateTimeFormat(this.langService.currentLang() === 'id' ? 'id-ID' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: this.timeFormat() === '12h',
    }).format(date);
  }

  toggleTimeFormat(): void {
    const newFormat = this.timeFormat() === '24h' ? '12h' : '24h';
    this.timeFormat.set(newFormat);
    try {
      localStorage.setItem('jam-dunia-time-format', newFormat);
    } catch (error) {
      console.error('Error saving time format preference:', error);
    }
  }

  scrollToTop(): void {
    try {
      this.scrollLabelVisible.set(true);
      if (this.scrollLabelTimer) {
        clearTimeout(this.scrollLabelTimer);
      }
      this.scrollLabelTimer = setTimeout(() => this.scrollLabelVisible.set(false), 1400);
    } catch {
      // Ignore announcement errors; scrolling still proceeds below.
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  toggleFavorite(city: City): void {
    const wasFavorite = this.favoritesService.isFavorite(city);
    this.favoritesService.toggleFavorite(city);
    this.actionFeedback.set(
      `${city.name} ${wasFavorite ? this.dict().favoriteRemoved : this.dict().favoriteAdded}`
    );
    if (this.actionFeedbackTimer) {
      clearTimeout(this.actionFeedbackTimer);
    }
    this.actionFeedbackTimer = setTimeout(() => {
      this.actionFeedback.set('');
      this.actionFeedbackTimer = null;
    }, 2500);
  }

  toggleToolsSheet(): void {
    const willOpen = !this.showToolsSheet();
    if (willOpen) {
      this.focusReturnTarget =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      document.addEventListener('focusin', this.onToolsSheetFocusIn, true);
    } else {
      document.removeEventListener('focusin', this.onToolsSheetFocusIn, true);
    }
    this.showToolsSheet.set(willOpen);

    if (willOpen) {
      setTimeout(() => this.focusFirstToolButton());
    } else {
      setTimeout(() => this.restoreToolsFocus());
    }
  }

  closeToolsSheet(): void {
    this.showToolsSheet.set(false);
    document.removeEventListener('focusin', this.onToolsSheetFocusIn, true);
    setTimeout(() => this.restoreToolsFocus());
  }

  handleToolsSheetKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeToolsSheet();
      return;
    }

    if (event.key !== 'Tab') return;

    const modal = event.currentTarget as HTMLElement;
    const focusable = Array.from(
      modal.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    ).filter(
      (element) =>
        !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true'
    );

    if (!focusable.length) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusFirstToolButton(): void {
    const button = document.querySelector<HTMLButtonElement>(
      '#mobile-tools-sheet .mobile-tool-btn'
    );
    button?.focus();
  }

  private restoreToolsFocus(): void {
    const target = this.focusReturnTarget;
    this.focusReturnTarget = null;
    target?.focus();
  }

  handleToolAction(
    action: 'format' | 'favorites' | 'theme' | 'alarm' | 'converter' | 'map' | 'view'
  ): void {
    switch (action) {
      case 'format':
        this.toggleTimeFormat();
        break;
      case 'favorites':
        this.facade.toggleFavoritesOnly();
        break;
      case 'theme':
        this.toggleTheme();
        break;
      case 'alarm':
        this.showAlarmTimer.update((v) => !v);
        break;
      case 'converter':
        this.toggleTimezoneConverter();
        break;
      case 'map':
        this.toggleMapView();
        break;
      case 'view':
        this.toggleAnalogClock();
        break;
      default:
        break;
    }

    this.closeToolsSheet();
  }

  toggleTimezoneConverter(): void {
    this.showTimezoneConverter.update((v) => !v);
  }

  toggleAnalogClock(): void {
    this.showAnalogClock.update((v) => !v);
  }

  toggleMapView(): void {
    this.showMapView.update((v) => !v);
  }

  showAllCities(): void {
    this.facade.showFavoritesOnly.set(false);
    this.facade.resetPagination();
  }

  cycleViewMode(): void {
    const modes: Array<'list' | 'grid' | 'compact'> = ['list', 'grid', 'compact'];
    const currentMode = this.facade.getViewMode()();
    const currentIndex = modes.indexOf(currentMode);
    const nextIndex = (currentIndex + 1) % modes.length;
    this.facade.setViewMode(modes[nextIndex]);
  }

  getViewModeIcon(): string {
    const mode = this.facade.getViewMode()();
    switch (mode) {
      case 'list':
        return '📋';
      case 'grid':
        return '🔲';
      case 'compact':
        return '≡';
      default:
        return '📋';
    }
  }

  // get vie mode title and mode get pushed toward the imporvement road.
  getViewModeTitle(): string {
    const mode = this.facade.getViewMode()();
    switch (mode) {
      case 'list':
        return 'Mode Daftar (List)';
      case 'grid':
        return 'Mode Grid';
      case 'compact':
        return 'Mode Kompak';
      default:
        return 'Mode Daftar';
    }
  }

  getViewModeClass(): string {
    const mode = this.facade.getViewMode()();
    switch (mode) {
      case 'list':
        return 'view-mode-list';
      case 'grid':
        return 'view-mode-grid';
      case 'compact':
        return 'view-mode-compact';
      default:
        return 'view-mode-list';
    }
  }

  trackByLocationName(_index: number, loc: { name: string }): string {
    return loc.name;
  }

  selectCityOnMap(cityName: string): void {
    if (this.activeMapCity() === cityName) {
      this.clearMapSelection();
      return;
    }

    this.searchService.updateSearchQuery(cityName);
    this.activeMapCity.set(cityName);
    if (!this.showMapView()) {
      this.showMapView.set(true);
    }
  }

  clearMapSelection(): void {
    this.searchService.clearSearch();
    this.activeMapCity.set(null);
  }

  updateSearchQuery(query: string): void {
    if (this.activeMapCity()) {
      this.activeMapCity.set(null);
    }
    this.searchService.updateSearchQuery(query);
  }

  clearSearch(): void {
    this.searchService.clearSearch();
    this.activeMapCity.set(null);
  }

  getLongitudePercent(lon: number): number {
    return Math.min(97.5, Math.max(2.5, ((lon + 180) / 360) * 100));
  }

  getLatitudePercent(lat: number): number {
    return Math.min(95, Math.max(5, ((90 - lat) / 180) * 100));
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
    this.facade.dispose();
    if (this.actionFeedbackTimer) {
      clearTimeout(this.actionFeedbackTimer);
    }
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('focusin', this.onToolsSheetFocusIn, true);
    if (this.scrollLabelTimer) {
      clearTimeout(this.scrollLabelTimer);
    }
  }
}
