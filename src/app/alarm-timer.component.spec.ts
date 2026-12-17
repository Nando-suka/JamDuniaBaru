import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlarmTimerComponent } from './alarm-timer.component';
import { LanguageService } from './languange.service';

describe('AlarmTimerComponent suggestions', () => {
  let fixture: ComponentFixture<AlarmTimerComponent>;
  let component: AlarmTimerComponent;

  beforeEach(async () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    });
    vi.stubGlobal('Notification', {
      permission: 'denied',
      requestPermission: vi.fn().mockResolvedValue('denied'),
    });

    await TestBed.configureTestingModule({
      imports: [AlarmTimerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AlarmTimerComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('schedules the in-five-minutes suggestion exactly five clock minutes ahead', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15, 10, 0, 45));

    component.applyAlarmSuggestion('in-5-minutes');

    expect(component.alarmTime()).toBe('10:05');
    expect(component.alarmDate()).toBe('2026-01-15');
  });

  it('uses English day names and conjunctions for custom repeat days', () => {
    TestBed.inject(LanguageService).setLanguage('en');
    component.repeatDays.set(['mon', 'wed']);
    component.repeatMode.set('custom');

    expect(component.formatRepeatDays(['mon', 'wed'])).toBe('Monday, Wednesday');
    expect(component.scheduleSummary()).toContain('every Monday and Wednesday');
    expect(component.dayShortLabels().mon).toBe('Mon');
  });
});
