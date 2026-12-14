import { Injectable, signal, inject, RendererFactory2 } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private renderer = inject(RendererFactory2).createRenderer(null, null);
  private readonly THEME_KEY = 'app-theme';

  // Signal untuk tema saat ini
  currentTheme = signal<'light' | 'dark'>(this.getInitialTheme());

  constructor() {
    this.applyTheme(this.currentTheme());
  }

  private getInitialTheme(): 'light' | 'dark' {
    // Cek localStorage terlebih dahulu; storage may be unavailable
    // (blocked cookies, private mode, SSR), so never let it break boot.
    try {
      const savedTheme = localStorage.getItem(this.THEME_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        return savedTheme;
      }
    } catch {
      // Fall through to the system preference below.
    }

    // Jika tidak ada, cek preferensi sistem
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }

    return 'light';
  }

  toggleTheme(): void {
    const newTheme = this.currentTheme() === 'light' ? 'dark' : 'light';
    this.setTheme(newTheme);
  }

  // setting the theme is always scuh lie taht.
  setTheme(theme: 'light' | 'dark'): void {
    this.currentTheme.set(theme);
    this.applyTheme(theme);
    try {
      localStorage.setItem(this.THEME_KEY, theme);
    } catch {
      // Persistence is best-effort; the in-memory theme already applied.
    }
  }

  // a;ways the private theme and apply the theme with adjusting the path.
  private applyTheme(theme: 'light' | 'dark'): void {
    const body = document.body;
    if (theme === 'dark') {
      this.renderer.addClass(body, 'dark-theme');
      this.renderer.removeClass(body, 'light-theme');
    } else {
      this.renderer.addClass(body, 'light-theme');
      this.renderer.removeClass(body, 'dark-theme');
    }
  }
}
