import { Component, inject, Input, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AnalogClockService, ClockHandAngles } from './analog-clock.service';
import { LanguageService } from './languange.service';

@Component({
  selector: 'app-analog-clock',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './analog-clock.component.html',
  styleUrl: './analog-clock.component.css',
})

// clsss of anaalog componwnt
export class AnalogClockComponent implements OnInit, OnDestroy {
  @Input() time: Date = new Date();
  @Input() timezone: string = 'UTC';
  @Input() cityName: string = '';

  private analogClockService = inject(AnalogClockService);
  private languageService = inject(LanguageService);
  private updateIntervalId: ReturnType<typeof setInterval> | null = null;
  private unsubscribeFrames: (() => void) | null = null;
  private motionPreference: MediaQueryList | null = null;
  private readonly onMotionPreferenceChange = () => this.configureUpdates();

  clockHandAngles: ClockHandAngles = { hour: 0, minute: 0, second: 0 };
  clockConfig = this.analogClockService.clockConfig;
  hourMarkers = this.analogClockService.getHourMarkers();
  romanNumerals = this.analogClockService.getRomanNumerals();

  // Initialize the ng on making animation and update of the clockked hands. using another hand angles.
  ngOnInit(): void {
    this.motionPreference = this.resolveMotionPreference();
    if (this.motionPreference) {
      if (typeof this.motionPreference.addEventListener === 'function') {
        this.motionPreference.addEventListener('change', this.onMotionPreferenceChange);
      } else if (typeof this.motionPreference.addListener === 'function') {
        // Legacy browsers (Safari < 14, older Edge) only expose addListener.
        this.motionPreference.addListener(this.onMotionPreferenceChange);
      }
    }
    this.configureUpdates();
  }

  private resolveMotionPreference(): MediaQueryList | null {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return null;
    }
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return null;
    }
  }

  // Destroy the ng on cancek animation on the following option that givenn.
  ngOnDestroy(): void {
    this.stopUpdates();
    if (this.motionPreference) {
      if (typeof this.motionPreference.removeEventListener === 'function') {
        this.motionPreference.removeEventListener('change', this.onMotionPreferenceChange);
      } else if (typeof this.motionPreference.removeListener === 'function') {
        this.motionPreference.removeListener(this.onMotionPreferenceChange);
      }
    }
  }

  /**
   * Update clock hand positions (mutates in place to avoid per-frame allocation)
   */
  private updateClockHands(): void {
    const angles = this.analogClockService.getClockHandAngles(this.time, this.timezone);
    this.clockHandAngles.hour = angles.hour;
    this.clockHandAngles.minute = angles.minute;
    this.clockHandAngles.second = angles.second;
  }

  /**
   * Start updates. Normal motion shares a single rAF loop (owned by the service)
   * across all clocks instead of running an independent 60 FPS loop per clock.
   */
  private configureUpdates(): void {
    this.stopUpdates();
    this.updateClockHands();

    if (typeof window === 'undefined') {
      return;
    }

    if (this.motionPreference?.matches) {
      this.updateIntervalId = setInterval(() => this.updateClockHands(), 1000);
      return;
    }

    // Fall back to a one-second interval when requestAnimationFrame is unavailable
    // (SSR or very old browsers).
    if (typeof requestAnimationFrame !== 'function') {
      this.updateIntervalId = setInterval(() => this.updateClockHands(), 1000);
      return;
    }

    this.unsubscribeFrames = this.analogClockService.subscribeToFrames(() =>
      this.updateClockHands()
    );
  }

  private stopUpdates(): void {
    if (this.unsubscribeFrames) {
      this.unsubscribeFrames();
      this.unsubscribeFrames = null;
    }
    if (this.updateIntervalId !== null) {
      clearInterval(this.updateIntervalId);
      this.updateIntervalId = null;
    }
  }

  /**
   * Get hour hand style
   */
  getHourHandStyle(): { transform: string } {
    return {
      transform: `rotate(${this.clockHandAngles.hour}deg)`,
    };
  }

  /**
   * Get minute hand style
   */
  getMinuteHandStyle(): { transform: string } {
    return {
      transform: `rotate(${this.clockHandAngles.minute}deg)`,
    };
  }

  /**
   * Get second hand style
   */
  getSecondHandStyle(): { transform: string } {
    return {
      transform: `rotate(${this.clockHandAngles.second}deg)`,
    };
  }

  /**
   * Get style for hour marker
   */
  getMarkerStyle(index: number): { transform: string } {
    const angle = index * 30;
    return {
      transform: `rotate(${angle}deg)`,
    };
  }

  /**
   * Get rotated text style for hour labels
   */
  getLabelStyle(index: number): { transform: string } {
    const angle = index * 30;
    return {
      transform: `rotate(${angle}deg) translateY(-70px) rotate(-${angle}deg)`,
    };
  }

  /**
   * Get time format string
   */
  getTimeString(): string {
    return this.analogClockService.formatTimeForClock(
      this.time,
      this.clockConfig().use24Hour,
      this.timezone,
      this.languageService.currentLang() === 'id' ? 'id-ID' : 'en-US'
    );
  }

  getDisplayTimeZone(): string {
    return this.analogClockService.getDisplayTimeZone(this.timezone);
  }

  /**
   * Get size class
   */
  getSizeClass(): string {
    return this.analogClockService.getSizeClass();
  }

  /**
   * Get design class
   */
  getDesignClass(): string {
    return this.analogClockService.getDesignClass();
  }

  /**
   * Toggle size
   */
  toggleSize(): void {
    this.analogClockService.toggleSize();
  }

  /**
   * Toggle design
   */
  toggleDesign(): void {
    this.analogClockService.toggleDesign();
  }

  /**
   * Toggle seconds
   */
  toggleSeconds(): void {
    this.analogClockService.toggleSeconds();
  }

  /**
   * Toggle labels
   */
  toggleLabels(): void {
    this.analogClockService.toggleLabels();
  }
}
