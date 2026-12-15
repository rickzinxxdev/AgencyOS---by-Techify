import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nextPunchType, summarizeDay, monthMirror, mirrorToCsv,
  buildCorrectionRecord, recordsForScope, formatMinutes,
} from './ponto';
import type { EmployeeWorkSchedule, TimeClockRecord } from '../types';

const schedule: EmployeeWorkSchedule = {
  id: 's1', userEmail: 'vi@agencyos.com', userName: 'Vi', userRole: 'Designer',
  entryTime: '08:00', lunchStartTime: '12:00', lunchEndTime: '13:00', exitTime: '17:00',
  toleranceMinutes: 10, strictEnforcement: false, minIntervalMinutes: 1,
  workDays: ['seg', 'ter', 'qua', 'qui', 'sex'], allowOvertime: true,
};

function punch(type: TimeClockRecord['type'], date: string, time: string, extra: Partial<TimeClockRecord> = {}): TimeClockRecord {
  return {
    id: `${type}-${date}-${time}`, userId: 'u1', userEmail: 'vi@agencyos.com', userName: 'Vi',
    type, typeLabel: type, timestamp: `${date}T${time}:00`, date, time: `${time}:00`,
    status: 'regular', securityHash: '', agencyId: 'agencia-rick', ...extra,
  };
}

// 2026-12-15 é terça-feira
const day = [
  punch('entry', '2026-12-15', '08:20'),
  punch('lunch_start', '2026-12-15', '12:00'),
  punch('lunch_end', '2026-12-15', '13:00'),
  punch('exit', '2026-12-15', '17:30'),
];

test('next punch follows sequence and ends after exit', () => {
  assert.equal(nextPunchType([]), 'entry');
  assert.equal(nextPunchType(day.slice(0, 1)), 'lunch_start');
  assert.equal(nextPunchType(day), null);
});

test('day summary: worked, interval, late beyond tolerance, balance', () => {
  const s = summarizeDay('2026-12-15', day, schedule, '2026-12-15');
  assert.equal(s.workedMinutes, 8 * 60 + 10); // 08:20-17:30 menos 1h
  assert.equal(s.intervalMinutes, 60);
  assert.equal(s.expectedMinutes, 480);
  assert.equal(s.lateMinutes, 10); // 20 min - 10 tolerância
  assert.equal(s.balanceMinutes, 10);
  assert.equal(s.status, 'completo');
});

test('absence and weekend', () => {
  assert.equal(summarizeDay('2026-12-14', [], schedule, '2026-12-15').status, 'falta'); // segunda
  assert.equal(summarizeDay('2026-12-13', [], schedule, '2026-12-15').status, 'folga'); // domingo
});

test('month mirror totals and csv', () => {
  const mirror = monthMirror('2026-12', day, schedule, '2026-12-15');
  assert.equal(mirror.workedMinutes, 490);
  assert.ok(mirror.absences > 0);
  const csv = mirrorToCsv('Vi', mirror);
  assert.match(csv, /Espelho de ponto;Vi;2026-12/);
  assert.match(csv, /15\/12\/2026;08:20;12:00;13:00;17:30/);
});

test('correction creates new record, original untouched', () => {
  const original = day[0];
  const correction = buildCorrectionRecord(
    {
      id: 'req1', userId: 'u1', userEmail: 'vi@agencyos.com', userName: 'Vi',
      agencyId: 'agencia-rick', type: 'entry', requestedTimestamp: '2026-12-15T08:00:00',
      reason: 'Esqueci de bater', status: 'aprovada', createdAt: '2026-12-15T18:00:00',
    },
    original, 'Rick', '2026-12-15T19:00:00',
  );
  assert.equal(correction.correcaoDe, original.id);
  assert.equal(correction.time, '08:00:00');
  assert.equal(original.time, '08:20:00');
});

test('scope isolation: employee sees only own, other agency hidden', () => {
  const records = [
    ...day,
    punch('entry', '2026-12-15', '09:00', { userEmail: 'outro@x.com', agencyId: 'outra-agencia' }),
  ];
  const mine = recordsForScope(records, { agencyId: 'agencia-rick', userEmail: 'vi@agencyos.com', isManager: false });
  assert.equal(mine.length, 4);
  const manager = recordsForScope(records, { agencyId: 'agencia-rick', isManager: true });
  assert.equal(manager.length, 4);
});

test('formatMinutes', () => {
  assert.equal(formatMinutes(490), '8h10');
  assert.equal(formatMinutes(-30), '-0h30');
});
