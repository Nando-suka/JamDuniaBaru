import { Injectable, signal, computed, inject } from '@angular/core';
import { SearchService, City, getCityTimeZone } from './search.service';
import { FavoritesService } from './favorites.service';

/** Number of items shown per incremental page. */
export const PAGE_SIZE = 12;

/** Number of items shown on a fresh load (used to initialize and reset pagination). */
export const INITIAL_PAGE_SIZE = PAGE_SIZE;

@Injectable({ providedIn: 'root' })
export class ClockPaginationService {
  private readonly _itemsToShow = signal(INITIAL_PAGE_SIZE);
  readonly itemsToShow = this._itemsToShow.asReadonly();
  private readonly _isLoading = signal(false);
  readonly isLoading = this._isLoading.asReadonly();
  private loadMoreTimeout: ReturnType<typeof setTimeout> | null = null;

  loadMore(): void {
    // Guard against overlapping loads while a request is already pending.
    if (this.loadMoreTimeout !== null) {
      return;
    }
    this._isLoading.set(true);
    this.loadMoreTimeout = setTimeout(() => {
      this.loadMoreTimeout = null;
      this._itemsToShow.update((v) => v + PAGE_SIZE);
      this._isLoading.set(false);
    }, 1000);
  }

  reset(): void {
    this.cancelPending();
    this._itemsToShow.set(INITIAL_PAGE_SIZE);
  }

  /** Cancel any in-flight load and clear the loading flag (e.g. on component destroy). */
  cancelPending(): void {
    if (this.loadMoreTimeout !== null) {
      clearTimeout(this.loadMoreTimeout);
      this.loadMoreTimeout = null;
    }
    this._isLoading.set(false);
  }
}

@Injectable({ providedIn: 'root' })
export class ClockViewPreferencesService {
  private readonly STORAGE_KEY = 'jam-dunia-view-mode';

  private readonly _viewMode = signal<'list' | 'grid' | 'compact'>('list');
  readonly viewMode = this._viewMode.asReadonly();
  private readonly _animationEnabled = signal(true);
  readonly animationEnabled = this._animationEnabled.asReadonly();
  private readonly _recentlyAdded = signal<string | null>(null);
  readonly recentlyAdded = this._recentlyAdded.asReadonly();
  private readonly _recentlyRemoved = signal<string | null>(null);
  readonly recentlyRemoved = this._recentlyRemoved.asReadonly();
  private readonly _recentlyToggledTheme = signal(false);
  readonly recentlyToggledTheme = this._recentlyToggledTheme.asReadonly();
  private recentlyAddedTimeout: ReturnType<typeof setTimeout> | null = null;
  private recentlyRemovedTimeout: ReturnType<typeof setTimeout> | null = null;
  private recentlyToggledThemeTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this._viewMode.set(this.getStoredViewMode());
  }

  setViewMode(mode: 'list' | 'grid' | 'compact'): void {
    this._viewMode.set(mode);
    this.saveViewModeToStorage(mode);
  }

  toggleAnimation(): void {
    this._animationEnabled.update((v) => !v);
  }

  triggerAddAnimation(cityName: string): void {
    this._recentlyAdded.set(cityName);
    if (this.recentlyAddedTimeout !== null) {
      clearTimeout(this.recentlyAddedTimeout);
    }
    this.recentlyAddedTimeout = setTimeout(() => {
      this.recentlyAddedTimeout = null;
      this._recentlyAdded.set(null);
    }, 1000);
  }

  triggerRemoveAnimation(cityName: string): void {
    this._recentlyRemoved.set(cityName);
    if (this.recentlyRemovedTimeout !== null) {
      clearTimeout(this.recentlyRemovedTimeout);
    }
    this.recentlyRemovedTimeout = setTimeout(() => {
      this.recentlyRemovedTimeout = null;
      this._recentlyRemoved.set(null);
    }, 1000);
  }

  triggerThemeAnimation(): void {
    this._recentlyToggledTheme.set(true);
    if (this.recentlyToggledThemeTimeout !== null) {
      clearTimeout(this.recentlyToggledThemeTimeout);
    }
    this.recentlyToggledThemeTimeout = setTimeout(() => {
      this.recentlyToggledThemeTimeout = null;
      this._recentlyToggledTheme.set(false);
    }, 500);
  }

  /** Cancel all pending animation timers (e.g. on component destroy). */
  cancelTimers(): void {
    if (this.recentlyAddedTimeout !== null) {
      clearTimeout(this.recentlyAddedTimeout);
      this.recentlyAddedTimeout = null;
    }
    this._recentlyAdded.set(null);
    if (this.recentlyRemovedTimeout !== null) {
      clearTimeout(this.recentlyRemovedTimeout);
      this.recentlyRemovedTimeout = null;
    }
    this._recentlyRemoved.set(null);
    if (this.recentlyToggledThemeTimeout !== null) {
      clearTimeout(this.recentlyToggledThemeTimeout);
      this.recentlyToggledThemeTimeout = null;
    }
    this._recentlyToggledTheme.set(false);
  }

  private saveViewModeToStorage(mode: 'list' | 'grid' | 'compact'): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, mode);
    } catch (e) {
      console.error('Error saving view mode:', e);
    }
  }

  private getStoredViewMode(): 'list' | 'grid' | 'compact' {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored === 'list' || stored === 'grid' || stored === 'compact') {
        return stored;
      }
    } catch (e) {
      console.error('Error loading view mode:', e);
    }
    return 'list';
  }
}

@Injectable({ providedIn: 'root' })
export class ClockFacade {
  private searchService = inject(SearchService);
  private favoritesService = inject(FavoritesService);
  private pagination = inject(ClockPaginationService);
  private viewPrefs = inject(ClockViewPreferencesService);

  // ===== STATE (delegated for compatibility) =====
  readonly itemsToShow = this.pagination.itemsToShow;
  readonly isLoading = this.pagination.isLoading;
  private readonly _showFavoritesOnly = signal(false);
  readonly showFavoritesOnly = this._showFavoritesOnly.asReadonly();

  // ===== VIEW MODE STATE =====
  readonly viewMode = this.viewPrefs.viewMode;
  readonly animationEnabled = this.viewPrefs.animationEnabled;
  readonly recentlyAdded = this.viewPrefs.recentlyAdded;
  readonly recentlyRemoved = this.viewPrefs.recentlyRemoved;
  readonly recentlyToggledTheme = this.viewPrefs.recentlyToggledTheme;

  // ===== DATA SOURCE =====
  private readonly locations: City[] = [
    { name: 'Honolulu', lat: 21.3069, lon: -157.8583 }, // Hawaii, AS
    { name: 'Anchorage', lat: 61.2181, lon: -149.9003 }, // Alaska, AS
    { name: 'Los Angeles', lat: 34.0522, lon: -118.2437 }, // Pantai Barat AS (PST)
    { name: 'Denver', lat: 39.7392, lon: -104.9903 }, // Pegunungan AS (MST)
    { name: 'Chicago', lat: 41.8781, lon: -87.6298 }, // Tengah AS (CST)
    { name: 'Mexico City', lat: 19.4326, lon: -99.1332 }, // Meksiko
    { name: 'New York', lat: 40.7128, lon: -74.006 }, // Pantai Timur AS (EST)
    { name: 'Toronto', lat: 43.6532, lon: -79.3832 }, // Kanada
    { name: 'Santiago', lat: -33.4489, lon: -70.6693 }, // Chile
    { name: 'Sao Paulo', lat: -23.5505, lon: -46.6333 }, // Brasil
    { name: 'Buenos Aires', lat: -34.6037, lon: -58.3816 }, // Argentina

    // --- EROPA & AFRIKA (Garis Tengah) ---
    { name: 'Reykjavik', lat: 64.1466, lon: -21.9426 }, // Islandia
    { name: 'London', lat: 51.5074, lon: -0.1278 }, // Inggris (GMT)
    { name: 'Casablanca', lat: 33.5731, lon: -7.5898 }, // Maroko
    { name: 'Paris', lat: 48.8566, lon: 2.3522 }, // Prancis (CET)
    { name: 'Berlin', lat: 52.52, lon: 13.405 }, // Jerman (CET)
    { name: 'Rome', lat: 41.9028, lon: 12.4964 }, // Italia (CET)
    { name: 'Lagos', lat: 6.5244, lon: 3.3792 }, // Nigeria
    { name: 'Cape Town', lat: -33.9249, lon: 18.4241 }, // Afrika Selatan
    { name: 'Cairo', lat: 30.0444, lon: 31.2357 }, // Mesir
    { name: 'Athens', lat: 37.9838, lon: 23.7275 }, // Yunani
    { name: 'Istanbul', lat: 41.0082, lon: 28.9784 }, // Turki
    { name: 'Moscow', lat: 55.7558, lon: 37.6173 }, // Rusia
    { name: 'Riyadh', lat: 24.7136, lon: 46.6753 }, // Arab Saudi
    { name: 'Nairobi', lat: -1.2921, lon: 36.8219 }, // Kenya
    { name: 'Betlehem', lat: 31.7054, lon: 35.2024 }, // Israel

    // --- ASIA & TIMUR TENGAH ---
    { name: 'Dubai', lat: 25.2048, lon: 55.2708 }, // Uni Emirat Arab
    { name: 'Tehran', lat: 35.6892, lon: 51.389 }, // Iran
    { name: 'Jerusalem', lat: 31.7683, lon: 35.2137 }, // Israel
    { name: 'Karachi', lat: 24.8607, lon: 67.0011 }, // Pakistan
    { name: 'Mumbai', lat: 19.076, lon: 72.8777 }, // India
    { name: 'Kathmandu', lat: 27.7172, lon: 85.324 }, // Nepal (Offset unik!)
    { name: 'Manama', lat: 26.2235, lon: 50.5876 }, // Bahrain
    { name: 'Dhaka', lat: 23.8103, lon: 90.4125 }, // Bangladesh
    { name: 'Bangkok', lat: 13.7563, lon: 100.5018 }, // Thailand
    { name: 'Medan', lat: 3.5952, lon: 98.6722 }, // Indonesia (WIB)
    { name: 'Jakarta', lat: -6.2088, lon: 106.8456 }, // Indonesia (WIB)
    { name: 'Singapore', lat: 1.3521, lon: 103.8198 }, // Singapura
    { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 }, // Malaysia
    { name: 'Hong Kong', lat: 22.3193, lon: 114.1694 }, // Hong Kong
    { name: 'Beijing', lat: 39.9042, lon: 116.4074 }, // China
    { name: 'Chongqing', lat: 29.4316, lon: 106.9123 }, // China
    { name: 'Bali', lat: -8.3405, lon: 115.092 }, // Indonesia (WITA)
    { name: 'Tanjung Selor', lat: 2.8032, lon: 117.3839 }, // Indonesia (WITA)
    { name: 'Perth', lat: -31.9505, lon: 115.8605 }, // Australia Barat
    { name: 'Tokyo', lat: 35.6895, lon: 139.6917 },
    { name: 'Osaka', lat: 34.6937, lon: 135.5023 },
    { name: 'Kyoto', lat: 35.0116, lon: 135.7681 }, // Jepang
    { name: 'Seoul', lat: 37.5665, lon: 126.978 }, // Korea Selatan
    { name: 'Jayapura', lat: -2.5339, lon: 140.7181 }, // Indonesia (WIT)
    { name: 'Adelaide', lat: -34.9285, lon: 138.6007 }, // Australia Tengah

    // --- PASIFIK & AUSTRALIA ---
    { name: 'Sydney', lat: -33.8688, lon: 151.2093 }, // Australia Timur
    { name: 'Guam', lat: 13.4443, lon: 144.7937 }, // Teritori AS
    { name: 'Auckland', lat: -36.8485, lon: 174.7633 }, // Selandia Baru
    { name: 'Fiji', lat: -17.7134, lon: 178.065 }, // Fiji
    { name: 'Darwin', lat: -12.4634, lon: 130.8456 }, // Australia Tengah (tanpa DST)
    { name: 'Hobart', lat: -42.8821, lon: 147.3272 },
    { name: 'Suva', lat: -18.1416, lon: 178.4419 }, // Fiji (ibukota)
    { name: 'Honiara', lat: -9.4319, lon: 159.9554 }, // Kep. Solomon
    { name: 'Papeete', lat: -17.5516, lon: -149.5585 }, // Polinesia Prancis (UTC-10)
    { name: 'San Francisco', lat: 37.7749, lon: -122.4194 }, // Amerika Tengah
    { name: 'Miami', lat: 25.7617, lon: -80.1918 }, // Amerika Tengah
    { name: 'Las Vegas', lat: 36.1699, lon: -115.1398 }, // Amerika Barat Daya
    { name: 'Montreal', lat: 45.5017, lon: -73.5673 }, // Kanada
    { name: 'Phoenix', lat: 33.4484, lon: -112.074 }, // Arizona
    { name: 'Seattle', lat: 47.6062, lon: -122.3321 }, // Amerika Barat
    { name: 'Boston', lat: 42.3601, lon: -71.0589 }, // Amerika Timur
    { name: 'Portland', lat: 45.5152, lon: -122.6784 }, // Amerika Barat
    { name: 'Madrid', lat: 40.4168, lon: -3.7038 }, // Eropa
    { name: 'Vienna', lat: 48.2082, lon: 16.3738 }, // Eropa
    { name: 'Stockholm', lat: 59.3293, lon: 18.0686 }, // Eropa
    { name: 'Manila', lat: 14.5995, lon: 120.9842 }, // Asia
    { name: 'Taipei', lat: 25.033, lon: 121.5654 }, // Asia
    { name: 'Melbourne', lat: -37.8136, lon: 144.9631 }, // Australia
    { name: 'Wellington', lat: -41.2865, lon: 174.7762 }, // Selandia Baru
  ].map((city) => ({ ...city, timeZone: getCityTimeZone(city) }));

  // ===== COMPUTED =====
  filteredLocations = computed(() => {
    let data = this.locations;

    if (this.showFavoritesOnly()) {
      data = data.filter((loc) => this.favoritesService.isFavorite(loc));
    }

    return this.searchService.filterCities(data, this.searchService.searchQuery());
  });

  /** Locations for analog clock view (excludes Honolulu) */
  analogLocations = computed(() => {
    return this.filteredLocations().filter((loc) => loc.name !== 'Honolulu');
  });

  isAllLoaded = computed(() => {
    return (
      !this.searchService.searchQuery() &&
      this.itemsToShow() >= this.filteredLocations().length &&
      this.filteredLocations().length > 0
    );
  });

  // ===== ACTIONS =====
  loadMore() {
    this.pagination.loadMore();
  }

  toggleFavoritesOnly() {
    this._showFavoritesOnly.update((v) => !v);
    this.pagination.reset();
    this.searchService.clearSearch();
  }

  showAllCities(): void {
    this._showFavoritesOnly.set(false);
    this.pagination.reset();
  }

  resetPagination() {
    this.pagination.reset();
  }

  getFavoritesCount() {
    return this.favoritesService.getFavoritesCount();
  }

  // Get all locations for the timezone converter. Return copies so callers
  // cannot mutate the facade's internal list or timezone data.
  getAllLocations(): City[] {
    return this.locations.map((city) => ({ ...city }));
  }

  isFavorite(city: City) {
    return this.favoritesService.isFavorite(city);
  }

  toggleFavorite(city: City) {
    this.favoritesService.toggleFavorite(city);
  }

  // ===== VIEW MODE ACTIONS =====
  getViewMode() {
    return this.viewMode;
  }

  setViewMode(mode: 'list' | 'grid' | 'compact'): void {
    this.viewPrefs.setViewMode(mode);
  }

  toggleAnimation(): void {
    this.viewPrefs.toggleAnimation();
  }

  isAnimationEnabled(): boolean {
    return this.animationEnabled();
  }

  // Animation triggers
  triggerAddAnimation(cityName: string): void {
    this.viewPrefs.triggerAddAnimation(cityName);
  }

  triggerRemoveAnimation(cityName: string): void {
    this.viewPrefs.triggerRemoveAnimation(cityName);
  }

  triggerThemeAnimation(): void {
    this.viewPrefs.triggerThemeAnimation();
  }

  getRecentlyAdded() {
    return this.recentlyAdded;
  }

  getRecentlyRemoved() {
    return this.recentlyRemoved;
  }

  getRecentlyToggledTheme() {
    return this.recentlyToggledTheme;
  }

  /** Cancel pending pagination/animation timers (call on component destroy). */
  dispose(): void {
    this.pagination.cancelPending();
    this.viewPrefs.cancelTimers();
  }
}
