# Chaos Experiments — JamDuniaBaru

Failure experiments for this client-side Angular app, run as declarative
Vitest specs (the managed tool available in this repo) stored in Git next to
the services they target and reviewed like code.

## Steady state

This app has no production SLOs or dashboards, so steady state is defined by
the existing quality gates, verified green before any injection:

- Full unit suite passes (`npx ng test --watch=false`)
- `npm run lint` reports 0 errors
- `npm run format:check` passes
- Production build succeeds (`npx ng build`)

Baseline at first run (2026-12-14): 59 tests green, lint 0 errors, build OK.

User-facing steady-state hypothesis template: "The app boots, renders world
clocks, and schedules alarms/timers correctly; user-visible success rate
unchanged (all specs green) with no added latency (build/test durations
within noise of baseline)."

## Operating rules

- Hypothesis first, in user-facing metrics, written in the spec before the fault.
- Boring failures first: storage throws, corrupt persisted state, missing
  browser APIs. Latency/race faults (fake timers) before hard kills.
- Blast radius: one experiment file at a time
  (`npx ng test --include src/app/chaos-experiments.spec.ts`).
  Never experiment against a red suite — confirm steady state first.
- Abort condition: any pre-existing spec regresses, or the experiment itself
  cannot be isolated. Stop, revert the experiment change, investigate.
- Kill switch (one command, available to anyone): delete
  `src/app/chaos-experiments.spec.ts` or `git restore` the touched files.
  Experiments are additive specs; fixes land separately.
- A revealed weakness is a successful experiment. File the fix, then re-run
  the same experiment to prove the weakness is gone.
- Stable experiments stay in the suite, so CI (`.github/workflows/ci.yml`
  runs format check, lint, build, unit, and e2e on push/PR to `main`)
  re-runs them on every change.

Not applicable until real infrastructure exists: production traffic
graduation, incident-channel announcements, SLO burn-rate abort thresholds,
game-day paging drills. Adopt when a deployed environment with SLOs exists.

## Catalog

| ID | Fault injected | Hypothesis (steady state) | First run | Finding / fix | Re-run |
|----|----------------|---------------------------|-----------|---------------|--------|
| EXP-01 | `localStorage` get/set throw (blocked storage / quota) | Theme falls back to system/default and toggling works in-memory; favorites and alarms keep working in-memory | FAIL (ThemeService threw) | `ThemeService` read/wrote storage unguarded in a field initializer. Fixed: guarded reads/writes, system-preference fallback. Favorites/Alarm services already degraded correctly | PASS |
| EXP-02 | Corrupt persisted state (non-array JSON, malformed entries, unparsable JSON, invalid theme value) | Invalid entries discarded, valid entries kept, defaults render, nothing throws | FAIL (FavoritesService trusted parsed shape; any stored theme string accepted) | Fixed: `FavoritesService` validates array + city shape (finite coords, non-empty name, string-only `timeZone`); `ThemeService` only accepts `light`/`dark`. Unparsable JSON already fell back to `[]` | PASS |
| EXP-03 | `Notification` API absent (no constructor on `window`) | Timers still expire and clean up; scheduling unaffected; no unhandled errors | PASS with 1 unhandled rejection | `AlarmTimerService` mixed `'Notification' in window` guard with bare global `Notification` access. Fixed: all access via `window.Notification` | PASS |

## Run log

- 2026-12-14 — EXP-01/02/03 first run in isolation: 4 passed, 4 failed,
  1 unhandled rejection. Weaknesses filed and fixed same day
  (`theme.service.ts`, `favorites.service.ts`, `alarm-timer.service.ts`).
- 2026-12-14 — Re-run after fixes: 8/8 experiments pass. Full suite
  67/67 green (59 pre-existing + 8 experiments), lint 0 errors,
  format check clean, build OK. Steady state restored.
- 2026-12-15 — Persisted-state hardening + DST edges: converter storage
  validation now enforces −90 ≤ lat ≤ 90, −180 ≤ lon ≤ 180, known-city
  names only, and canonicalizes zones through `CITY_TIME_ZONES` (persisted
  `timeZone` never trusted). Added DST spring-forward gap rejection,
  fall-back first-occurrence resolution, invalid date/time rejection, and
  manual/current mode-switch tests to `timezone-converter.service.spec.ts`.

## Next candidates (not yet run)

- Clock skew: system time jumps forward/backward mid-timer; verify alarm
  next-occurrence and timer cleanup stay sane.
- Storage quota mid-session: writes start throwing after successful reads.
- Rapid retrigger storms on `startTimer`/alarm edits (duplicate intervals).
