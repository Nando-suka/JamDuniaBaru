import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Alarm, AlarmDay, AlarmTimerService } from './alarm-timer.service';
import { ToastService } from './toast.service';
import { AlarmNextOccurrenceService } from './alarm-next-occurrence.service';
import { LanguageService } from './languange.service';

// Type of alarm || This variable is used to marked the following reported mode.
type AlarmRepeatMode = 'never' | 'daily' | 'custom';

@Component({
  selector: 'app-alarm-timer',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './alarm-timer.component.html',
  styleUrl: './alarm-timer.component.css',
})
export class AlarmTimerComponent {
  private alarmTimerService = inject(AlarmTimerService);
  private toastService = inject(ToastService);
  private nextOccurrenceService = inject(AlarmNextOccurrenceService);
  private langService = inject(LanguageService);

  showAlarmModal = signal(false);
  showTimerModal = signal(false);
  activeTab = signal<'alarm' | 'timer'>('alarm');
  hasScheduledDuringSession = signal(false);

  editingAlarmId = signal<string | null>(null);
  isEditing = computed(() => this.editingAlarmId() !== null);

  alarmTime = signal('07:00');
  alarmDate = signal(this.getTodayDate());
  alarmLabel = signal('Alarm Pagi');
  repeatMode = signal<AlarmRepeatMode>('daily');
  repeatDays = signal<AlarmDay[]>([]);
  alarmSound = signal('chime');
  alarmContrib = signal('broku');
  snoozeMinutes = signal(5);

  hasSelectedDays = computed(() => this.repeatDays().length > 0);
  alarmTimeError = computed(() => {
    const time = this.alarmTime();
    if (!time) return this.dict().alarmTimeRequired;
    if (!this.alarmTimerService.isValidTime(time)) return this.dict().alarmTimeRequired;
    return '';
  });
  alarmLabelError = computed(() => {
    const label = this.alarmLabel().trim();
    if (!label) return this.dict().alarmNameRequired;
    if (label.length > 60) return this.dict().alarmNameTooLong;
    return '';
  });
  alarmDateError = computed(() => {
    if (this.repeatMode() !== 'never') return '';
    const date = this.alarmDate();
    if (!date) return this.dict().alarmDateRequired;
    if (!this.alarmTimerService.isValidDate(date)) return this.dict().alarmDateRequired;
    return date < this.getTodayDate() ? this.dict().alarmDatePast : '';
  });
  snoozeError = computed(() =>
    Number.isInteger(this.snoozeMinutes()) &&
    this.snoozeMinutes() >= 1 &&
    this.snoozeMinutes() <= 60
      ? ''
      : this.dict().snoozeRange
  );
  alarmFormInvalid = computed(
    () =>
      !!this.alarmTimeError() ||
      !!this.alarmLabelError() ||
      !!this.alarmDateError() ||
      !!this.snoozeError() ||
      (this.repeatMode() === 'custom' && !this.hasSelectedDays())
  );
  scheduleSummary = computed(() => {
    const label = this.alarmLabel().trim() || 'Alarm';
    const time = this.alarmTime() || '--:--';

    if (this.repeatMode() === 'never') {
      return `"${label}" ${this.dict().at} ${time}, ${this.formatDateSummary(this.alarmDate())}`;
    }

    if (this.repeatMode() === 'daily') {
      return `"${label}" ${this.dict().at} ${time}, ${this.dict().everyDay}`;
    }

    if (!this.repeatDays().length) {
      return `"${label}" ${this.dict().at} ${time}, ${this.dict().chooseRepeatDays}`;
    }

    return `"${label}" ${this.dict().at} ${time}, ${this.dict().every} ${this.formatDayList(this.repeatDays())}`;
  });

  timerHours = signal(0);
  timerMinutes = signal(5);
  timerSeconds = signal(0);
  timerLabel = signal('Timer');
  timerDuration = computed(
    () => this.timerHours() * 3600 + this.timerMinutes() * 60 + this.timerSeconds()
  );
  timerLabelError = computed(() => {
    const label = this.timerLabel().trim();
    if (!label) return this.dict().timerNameRequired;
    if (label.length > 60) return this.dict().timerNameTooLong;
    return '';
  });
  timerDurationError = computed(() =>
    this.timerDuration() > 0 ? '' : this.dict().timerDurationRequired
  );
  timerInputError = computed(() =>
    [this.timerHours(), this.timerMinutes(), this.timerSeconds()].some(
      (value) => !Number.isInteger(value) || value < 0
    ) ||
    this.timerHours() > 23 ||
    this.timerMinutes() > 59 ||
    this.timerSeconds() > 59
      ? this.dict().timerInputInvalid
      : ''
  );
  timerFormInvalid = computed(
    () => !!this.timerLabelError() || !!this.timerDurationError() || !!this.timerInputError()
  );

  timerPresets = [
    { label: '5 min', minutes: 5 },
    { label: '15 min', minutes: 15 },
    { label: '25 min', minutes: 25 },
    { label: '30 min', minutes: 30 },
    { label: '1 jam', minutes: 60 },
  ];

  weekDays: AlarmDay[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  dayLabels = computed(() => this.langService.text().alarmDayLabels);
  dayShortLabels = computed(() => this.langService.text().alarmDayShortLabels);

  alarms = this.alarmTimerService.alarms;
  activeTimers = this.alarmTimerService.activeTimers;
  notificationPermission = this.alarmTimerService.notificationPermission;
  toasts = this.toastService.toasts;
  dict = this.langService.text;
  private focusReturnTarget: HTMLElement | null = null;

  notificationGuidanceState(): 'hidden' | 'default' | 'denied' | 'unsupported' {
    if (!this.hasScheduledDuringSession()) {
      return 'hidden';
    }
    if (!this.isNotificationSupported()) {
      return 'unsupported';
    }

    const permission = this.notificationPermission();
    if (permission === 'granted') return 'hidden';
    return permission === 'denied' ? 'denied' : 'default';
  }

  isNotificationSupported(): boolean {
    return this.alarmTimerService.isNotificationSupported();
  }

  getAlarmNextOccurrence = (alarm: Alarm) => {
    return this.nextOccurrenceService.calculateNextOccurrence(
      alarm.time,
      alarm.enabled,
      alarm.repeat ? 'daily' : alarm.repeatDays?.length ? 'custom' : 'never',
      alarm.repeatDays || [],
      alarm.date
    );
  };

  activeTimer = computed(() => this.activeTimers()[0] ?? null);

  openAlarmModal(): void {
    this.focusReturnTarget =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.editingAlarmId.set(null);
    this.resetAlarmForm();
    this.showAlarmModal.set(true);
    setTimeout(() => this.focusFirstModalField('alarm-time'));
  }

  editAlarm(id: string): void {
    const alarm = this.alarms().find((a) => a.id === id);
    if (!alarm) return;

    this.focusReturnTarget =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.editingAlarmId.set(id);
    this.alarmTime.set(alarm.time);
    this.alarmDate.set(alarm.date ?? this.getTodayDate());
    this.alarmLabel.set(alarm.label);
    this.repeatDays.set(alarm.repeatDays ?? []);
    this.repeatMode.set(alarm.repeatDays?.length ? 'custom' : alarm.repeat ? 'daily' : 'never');
    this.alarmSound.set(alarm.sound ?? 'chime');
    this.snoozeMinutes.set(alarm.snoozeMinutes ?? 5);
    this.showAlarmModal.set(true);
    setTimeout(() => this.focusFirstModalField('alarm-time'));
  }

  closeAlarmModal(): void {
    this.showAlarmModal.set(false);
    this.editingAlarmId.set(null);
    this.resetAlarmForm();
    this.restoreFocus();
  }

  addOrUpdateAlarm(): void {
    if (this.alarmFormInvalid()) return;

    const editingId = this.editingAlarmId();
    const repeat = this.repeatMode() === 'daily';
    const repeatDays = this.repeatMode() === 'custom' ? this.repeatDays() : [];
    const label = this.alarmLabel().trim();
    const time = this.alarmTime();

    if (editingId) {
      this.alarmTimerService.updateAlarm(
        editingId,
        time,
        label,
        repeat,
        repeatDays,
        this.alarmSound(),
        this.snoozeMinutes(),
        this.repeatMode() === 'never' ? this.alarmDate() : undefined
      );
      this.toastService.success(this.dict().alarmUpdatedFor.replace('{time}', time));
    } else {
      this.alarmTimerService.addAlarm(
        time,
        label,
        repeat,
        repeatDays,
        this.alarmSound(),
        this.snoozeMinutes(),
        this.repeatMode() === 'never' ? this.alarmDate() : undefined
      );
      this.hasScheduledDuringSession.set(true);
      this.toastService.success(this.dict().alarmAddedFor.replace('{time}', time));
    }
    this.closeAlarmModal();
  }

  onRepeatModeChange(mode: AlarmRepeatMode): void {
    this.repeatMode.set(mode);
    if (mode !== 'custom') {
      this.repeatDays.set([]);
    }
  }

  applyAlarmSuggestion(suggestion: 'in-5-minutes' | 'tomorrow-morning' | 'next-weekday'): void {
    const now = new Date();
    const target = new Date(now);

    if (suggestion === 'in-5-minutes') {
      target.setMinutes(target.getMinutes() + 5);
      target.setSeconds(0, 0);
      this.alarmLabel.set('Pengingat singkat');
    } else if (suggestion === 'tomorrow-morning') {
      target.setDate(target.getDate() + 1);
      target.setHours(7, 0, 0, 0);
      this.alarmLabel.set('Pagi hari');
    } else {
      target.setDate(target.getDate() + 1);
      while (target.getDay() === 0 || target.getDay() === 6) {
        target.setDate(target.getDate() + 1);
      }
      target.setHours(9, 0, 0, 0);
      this.alarmLabel.set('Hari kerja');
    }

    this.alarmTime.set(
      `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`
    );
    this.alarmDate.set(this.formatDateInput(target));
    this.onRepeatModeChange('never');
  }

  onDayToggle(day: AlarmDay): void {
    this.repeatDays.update((days) =>
      days.includes(day) ? days.filter((item) => item !== day) : [...days, day]
    );
  }

  removeAlarm(id: string): void {
    this.alarmTimerService.removeAlarm(id);
    this.toastService.success(this.dict().alarmDeleted);
  }

  toggleAlarm(id: string): void {
    const alarm = this.alarms().find((a) => a.id === id);
    if (!alarm) return;

    this.alarmTimerService.toggleAlarm(id);
    if (alarm.enabled) {
      this.toastService.info(this.dict().alarmPaused);
    } else {
      this.toastService.info(this.dict().alarmEnabledToast);
    }
  }

  snoozeAlarm(id: string, minutes: number): void {
    this.alarmTimerService.snoozeAlarm(id, minutes);
    this.toastService.info(this.dict().timerSnoozed.replace('{minutes}', String(minutes)));
  }

  isDaySelected(day: AlarmDay): boolean {
    return this.repeatDays().includes(day);
  }

  formatRepeatDays(days: AlarmDay[] | undefined): string {
    if (!days?.length) {
      return this.dict().everyDay;
    }

    return days.map((day) => this.dayLabels()[day] || day).join(', ');
  }

  private resetAlarmForm(): void {
    this.alarmTime.set('07:00');
    this.alarmDate.set(this.getTodayDate());
    this.alarmLabel.set('Alarm Pagi');
    this.repeatMode.set('daily');
    this.repeatDays.set([]);
    this.alarmSound.set('chime');
    this.snoozeMinutes.set(5);
  }

  openTimerModal(): void {
    this.focusReturnTarget =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.showTimerModal.set(true);
    setTimeout(() => this.focusFirstModalField('timer-label'));
  }

  closeTimerModal(): void {
    this.showTimerModal.set(false);
    this.resetTimerForm();
    this.restoreFocus();
  }

  handleModalKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (this.showAlarmModal()) {
        this.closeAlarmModal();
      } else if (this.showTimerModal()) {
        this.closeTimerModal();
      }
      return;
    }

    if (event.key !== 'Tab') return;

    const modal = event.currentTarget as HTMLElement;
    const focusableElements = Array.from(
      modal.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'
      )
    ).filter(
      (element) =>
        !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true'
    );

    if (!focusableElements.length) {
      event.preventDefault();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  private focusFirstModalField(fieldId: string): void {
    const field = document.getElementById(fieldId);
    field?.focus();
  }

  private restoreFocus(): void {
    const target = this.focusReturnTarget;
    this.focusReturnTarget = null;
    target?.focus();
  }

  startTimer(): void {
    if (this.timerFormInvalid()) return;

    this.alarmTimerService.startTimer(this.timerDuration(), this.timerLabel().trim());
    this.hasScheduledDuringSession.set(true);
    this.toastService.success(
      this.dict().timerStarted.replace('{label}', this.timerLabel().trim())
    );
    this.closeTimerModal();
  }

  applyTimerPreset(minutes: number): void {
    this.timerHours.set(Math.floor(minutes / 60));
    this.timerMinutes.set(minutes % 60);
    this.timerSeconds.set(0);
  }

  stopTimer(): void {
    const timer = this.activeTimer();
    if (timer) {
      this.alarmTimerService.stopTimer(timer.id);
      this.toastService.info(this.dict().timerStopped);
    }
  }

  pauseTimer(): void {
    const timer = this.activeTimer();
    if (timer) {
      this.alarmTimerService.pauseTimer(timer.id);
      this.toastService.info(this.dict().timerPaused);
    }
  }

  resumeTimer(): void {
    const timer = this.activeTimer();
    if (timer) {
      this.alarmTimerService.resumeTimer(timer.id);
      this.toastService.info(this.dict().timerResumed);
    }
  }

  private resetTimerForm(): void {
    this.timerHours.set(0);
    this.timerMinutes.set(5);
    this.timerSeconds.set(0);
    this.timerLabel.set('Timer');
  }

  private formatDayList(days: AlarmDay[]): string {
    const labels = days.map((day) => this.dayLabels()[day] || day);
    if (labels.length === 1) return labels[0];
    if (labels.length === 2) {
      return `${labels[0]} ${this.dict().dayConjunction} ${labels[1]}`;
    }
    return `${labels.slice(0, -1).join(', ')}, ${this.dict().dayConjunction} ${labels[labels.length - 1]}`;
  }

  public getTodayDate(): string {
    return this.formatDateInput(new Date());
  }

  private formatDateInput(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private formatDateSummary(date: string): string {
    if (!date) return 'pilih tanggal';
    const locale = this.langService.currentLang() === 'id' ? 'id-ID' : 'en-US';
    const formattedDate = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${date}T00:00:00`));
    return this.langService.currentLang() === 'id'
      ? `pada ${formattedDate}`
      : `on ${formattedDate}`;
  }

  async requestNotificationPermission(): Promise<void> {
    const granted = await this.alarmTimerService.requestNotificationPermission();
    if (granted) {
      this.toastService.success(this.dict().notificationsEnabled);
    } else if (this.notificationPermission() === 'denied') {
      this.toastService.warning(this.dict().notificationBlockedToast);
    }
  }

  formatTimerDisplay(seconds: number): string {
    return this.alarmTimerService.formatTime(seconds);
  }

  getCurrentTime(): string {
    return new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getDeviceTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Zona waktu perangkat';
  }
}
