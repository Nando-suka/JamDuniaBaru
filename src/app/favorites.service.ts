import { Injectable, signal } from '@angular/core';
import { City, CITY_TIME_ZONES, getCityTimeZone } from './search.service';

// Known application city names: the CITY_TIME_ZONES keys cover the
// canonical facade location list.
const KNOWN_CITY_NAMES: ReadonlySet<string> = new Set(Object.keys(CITY_TIME_ZONES));

@Injectable({
  providedIn: 'root',
})
export class FavoritesService {
  private readonly STORAGE_KEY = 'jam-dunia-favorites';

  // Signal untuk menyimpan daftar favorite cities
  favoritesList = signal<City[]>(this.loadFavoritesFromStorage());

  constructor() {}

  /**
   * Load favorites dari localStorage
   */
  private loadFavoritesFromStorage(): City[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) return [];
      const parsed: unknown = JSON.parse(stored);
      // Persisted data is untrusted: discard anything that is not a
      // well-formed city list instead of letting it corrupt rendering.
      if (!Array.isArray(parsed)) return [];
      const seenNames = new Set<string>();
      return parsed.flatMap((entry) => {
        if (!this.isValidCity(entry)) return [];
        if (seenNames.has(entry.name)) return [];
        seenNames.add(entry.name);
        return [this.toCanonicalCity(entry)];
      });
    } catch (error) {
      console.error('Error loading favorites from storage:', error);
      return [];
    }
  }

  private isValidCity(entry: unknown): entry is City {
    if (typeof entry !== 'object' || entry === null) return false;
    const candidate = entry as Partial<City>;
    return (
      typeof candidate.name === 'string' &&
      candidate.name.trim().length > 0 &&
      KNOWN_CITY_NAMES.has(candidate.name) &&
      typeof candidate.lat === 'number' &&
      Number.isFinite(candidate.lat) &&
      candidate.lat >= -90 &&
      candidate.lat <= 90 &&
      typeof candidate.lon === 'number' &&
      Number.isFinite(candidate.lon) &&
      candidate.lon >= -180 &&
      candidate.lon <= 180
    );
  }

  /**
   * Canonicalize a favorite by city name. The persisted timeZone is
   * untrusted; the canonical zone comes from CITY_TIME_ZONES.
   */
  private toCanonicalCity(entry: City): City {
    return {
      name: entry.name,
      lat: entry.lat,
      lon: entry.lon,
      timeZone:
        CITY_TIME_ZONES[entry.name] ??
        getCityTimeZone({ name: entry.name, lat: entry.lat, lon: entry.lon }),
    };
  }

  /**
   * Save favorites ke localStorage
   */
  private saveFavoritesToStorage(favorites: City[]): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(favorites));
    } catch (error) {
      console.error('Error saving favorites to storage:', error);
    }
  }

  /**
   * Check apakah city adalah favorite
   */
  isFavorite(city: City): boolean {
    return this.favoritesList().some((fav) => fav.name === city.name);
  }

  /**
   * Add city ke favorites
   */
  addFavorite(city: City): void {
    if (!this.isFavorite(city) && this.isValidCity(city)) {
      const updated = [...this.favoritesList(), this.toCanonicalCity(city)];
      this.favoritesList.set(updated);
      this.saveFavoritesToStorage(updated);
    }
  }

  /**
   * Remove city dari favorites
   */
  removeFavorite(city: City): void {
    const updated = this.favoritesList().filter((fav) => fav.name !== city.name);
    this.favoritesList.set(updated);
    this.saveFavoritesToStorage(updated);
  }

  /**
   * Toggle favorite status
   */
  toggleFavorite(city: City): void {
    if (this.isFavorite(city)) {
      this.removeFavorite(city);
    } else {
      this.addFavorite(city);
    }
  }

  /**
   * Get all favorites
   */
  getFavorites(): City[] {
    return this.favoritesList().map((city) => ({ ...city }));
  }

  /**
   * Clear all favorites
   */
  clearAllFavorites(): void {
    this.favoritesList.set([]);
    this.saveFavoritesToStorage([]);
  }

  /**
   * Get count of favorites
   */
  getFavoritesCount(): number {
    return this.favoritesList().length;
  }
}
