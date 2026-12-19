import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adjustedAgeOn,
  ageOn,
  currentWeek,
  daysBetween,
  formatAge,
  isAdjustedAgeEligible,
  pillAge,
  todayISO,
} from './age.ts';

const fmt = (b: string, o: string) => formatAge(ageOn(b, o));

test('birth day is 0 days', () => {
  assert.equal(fmt('2025-03-10', '2025-03-10'), '0 days');
});

test('weeks and days, singular/plural, dropped zeros', () => {
  assert.equal(fmt('2025-03-01', '2025-04-12'), '6 weeks');
  assert.equal(fmt('2025-03-01', '2025-04-14'), '6 weeks, 2 days');
  assert.equal(fmt('2025-03-01', '2025-03-09'), '1 week, 1 day');
  assert.equal(fmt('2025-03-01', '2025-03-03'), '2 days');
});

test('52 weeks is still weeks; 12 months switches format', () => {
  assert.deepEqual(ageOn('2025-01-01', '2025-12-31'), { kind: 'weeks', totalDays: 364, weeks: 52, days: 0 });
  assert.equal(fmt('2025-01-01', '2025-12-31'), '52 weeks');
  assert.equal(fmt('2025-01-01', '2026-01-01'), '12 months');
  assert.equal(fmt('2025-01-01', '2026-02-15'), '13 months, 2 weeks');
});

test('Jan 31 birth rolls over at month end', () => {
  assert.equal(ageOn('2025-01-31', '2026-01-30').kind, 'weeks');
  assert.equal(fmt('2024-12-31', '2026-02-27'), '13 months, 3 weeks');
  assert.equal(fmt('2024-12-31', '2026-02-28'), '14 months');
  assert.equal(fmt('2023-01-31', '2024-02-29'), '13 months');
});

test('leap-year Feb 29 birth', () => {
  assert.equal(fmt('2024-02-29', '2025-02-28'), '12 months');
  assert.equal(fmt('2024-02-29', '2025-03-01'), '12 months');
  assert.equal(fmt('2024-02-29', '2025-03-08'), '12 months, 1 week');
  assert.equal(daysBetween('2024-02-28', '2024-03-01'), 2);
});

test('cross-year', () => {
  assert.equal(fmt('2024-12-25', '2025-01-08'), '2 weeks');
  assert.equal(currentWeek('2024-12-25', '2025-01-08'), 2);
});

test('adjusted age clamps at 0 before due date', () => {
  assert.equal(formatAge(adjustedAgeOn('2025-03-10', '2025-03-01')), '0 days');
  assert.equal(formatAge(adjustedAgeOn('2025-03-10', '2025-03-24')), '2 weeks');
});

test('adjusted age eligibility at 20 vs 21 days', () => {
  assert.equal(isAdjustedAgeEligible('2025-03-01', '2025-03-21'), false);
  assert.equal(isAdjustedAgeEligible('2025-03-01', '2025-03-22'), true);
  assert.equal(isAdjustedAgeEligible('2025-03-22', '2025-03-01'), true);
});

test('invalid input throws', () => {
  assert.throws(() => daysBetween('2025-02-30', '2025-03-01'), /Invalid date/);
  assert.throws(() => daysBetween('2025-2-3', '2025-03-01'), /Invalid date/);
  assert.throws(() => ageOn('2025-03-10', '2025-03-09'), /before birth/);
});

test('todayISO uses local calendar date', () => {
  assert.equal(todayISO(new Date(2025, 0, 5, 23, 59)), '2025-01-05');
  assert.equal(todayISO(new Date(2025, 11, 31, 0, 0)), '2025-12-31');
});

test('currentWeek boundaries and clamp before birth/due date', () => {
  assert.equal(currentWeek('2025-01-01', '2025-01-01'), 0);
  assert.equal(currentWeek('2025-01-01', '2025-01-07'), 0);
  assert.equal(currentWeek('2025-01-01', '2025-01-08'), 1);
  assert.equal(currentWeek('2025-01-10', '2025-01-01'), 0);
});

test('pillAge: adjusted only when eligible and flag set', () => {
  const on = '2025-06-01';
  const f = (due: string | null, flag: boolean) => {
    const r = pillAge('2025-03-01', due, flag, on);
    return [r.eligible, r.adjusted, formatAge(r.age)];
  };
  assert.deepEqual(f('2025-04-12', true), [true, true, '7 weeks, 1 day']);
  assert.deepEqual(f('2025-04-12', false), [true, false, '13 weeks, 1 day']);
  assert.deepEqual(f(null, true), [false, false, '13 weeks, 1 day']);
  assert.deepEqual(f('2025-03-15', true), [false, false, '13 weeks, 1 day']);
  assert.equal(formatAge(pillAge('2025-03-01', '2025-04-12', true, '2025-03-20').age), '0 days'); // clamped before due date
});
