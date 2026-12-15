// Ponto AgencyOS — lógica pura (sem tela, sem rede).
// Regras: batida é imutável; correção é solicitação aprovada pelo gestor e
// entra como registro novo ligado ao original. Nada aqui bloqueia batida:
// atraso/falta são cálculo do espelho, nunca trava no registro.
import type { EmployeeWorkSchedule, PontoCorrectionRequest, TimeClockRecord, TimeClockType } from '../types';

export const PUNCH_LABELS: Record<TimeClockType, string> = {
  entry: 'Entrada',
  lunch_start: 'Início do intervalo',
  lunch_end: 'Retorno do intervalo',
  exit: 'Saída',
  extra_start: 'Entrada extra',
  extra_end: 'Saída extra',
};

const SEQUENCE: TimeClockType[] = ['entry', 'lunch_start', 'lunch_end', 'exit'];

/** Próxima batida esperada do dia, a partir das já registradas. */
export function nextPunchType(todayRecords: TimeClockRecord[]): TimeClockType | null {
  const done = new Set(todayRecords.map((r) => r.type));
  for (const type of SEQUENCE) if (!done.has(type)) return type;
  return null; // jornada completa; extra é escolha manual
}

export function minutesOfDay(hhmm: string): number {
  const [h, m] = (hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatMinutes(min: number): string {
  const sign = min < 0 ? '-' : '';
  const abs = Math.abs(Math.round(min));
  return `${sign}${Math.floor(abs / 60)}h${String(abs % 60).padStart(2, '0')}`;
}

export interface DaySummary {
  date: string;
  punches: TimeClockRecord[];
  workedMinutes: number;
  intervalMinutes: number;
  expectedMinutes: number;
  balanceMinutes: number; // trabalhado - esperado (banco de horas do dia)
  lateMinutes: number;
  status: 'completo' | 'em-andamento' | 'incompleto' | 'falta' | 'folga';
}

/** Jornada esperada do dia a partir da escala (saída-entrada-intervalo). */
export function expectedMinutes(schedule?: EmployeeWorkSchedule | null): number {
  if (!schedule) return 480;
  const total = minutesOfDay(schedule.exitTime) - minutesOfDay(schedule.entryTime);
  const interval = minutesOfDay(schedule.lunchEndTime) - minutesOfDay(schedule.lunchStartTime);
  return Math.max(0, total - Math.max(0, interval));
}

const WEEKDAY_KEYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as const;

export function isWorkDay(dateStr: string, schedule?: EmployeeWorkSchedule | null): boolean {
  const days = schedule?.workDays?.length ? schedule.workDays : ['seg', 'ter', 'qua', 'qui', 'sex'];
  const [y, m, d] = dateStr.split('-').map(Number);
  return days.includes(WEEKDAY_KEYS[new Date(y, m - 1, d).getDay()] as never);
}

function punchMinutes(record: TimeClockRecord): number {
  return minutesOfDay((record.time || '').slice(0, 5));
}

/** Resumo de um dia: horas trabalhadas, intervalo, atraso e saldo. */
export function summarizeDay(
  dateStr: string,
  records: TimeClockRecord[],
  schedule?: EmployeeWorkSchedule | null,
  todayStr?: string,
): DaySummary {
  const punches = records
    .filter((r) => r.date === dateStr)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const byType = (t: TimeClockType) => punches.find((r) => r.type === t);
  const entry = byType('entry');
  const lunchStart = byType('lunch_start');
  const lunchEnd = byType('lunch_end');
  const exit = byType('exit');

  let worked = 0;
  if (entry && exit) worked = punchMinutes(exit) - punchMinutes(entry);
  else if (entry && lunchStart) worked = punchMinutes(lunchStart) - punchMinutes(entry);
  const interval = lunchStart && lunchEnd ? punchMinutes(lunchEnd) - punchMinutes(lunchStart) : 0;
  if (entry && exit && interval > 0) worked -= interval;
  const extraStart = byType('extra_start');
  const extraEnd = byType('extra_end');
  if (extraStart && extraEnd) worked += Math.max(0, punchMinutes(extraEnd) - punchMinutes(extraStart));

  const expected = isWorkDay(dateStr, schedule) ? expectedMinutes(schedule) : 0;
  const tolerance = schedule?.toleranceMinutes ?? 10;
  const late = entry && schedule
    ? Math.max(0, punchMinutes(entry) - minutesOfDay(schedule.entryTime) - tolerance)
    : 0;

  let status: DaySummary['status'];
  if (!isWorkDay(dateStr, schedule) && punches.length === 0) status = 'folga';
  else if (punches.length === 0) status = dateStr < (todayStr || dateStr) ? 'falta' : 'em-andamento';
  else if (entry && exit) status = 'completo';
  else status = dateStr === todayStr ? 'em-andamento' : 'incompleto';

  return {
    date: dateStr,
    punches,
    workedMinutes: Math.max(0, worked),
    intervalMinutes: interval,
    expectedMinutes: expected,
    balanceMinutes: status === 'completo' || status === 'falta' ? Math.max(0, worked) - expected : 0,
    lateMinutes: late,
    status,
  };
}

export interface MonthMirror {
  yearMonth: string;
  days: DaySummary[];
  workedMinutes: number;
  expectedMinutes: number;
  balanceMinutes: number;
  lateMinutes: number;
  absences: number;
}

/** Espelho mensal: todos os dias do mês até hoje, com totais e banco. */
export function monthMirror(
  yearMonth: string,
  records: TimeClockRecord[],
  schedule?: EmployeeWorkSchedule | null,
  todayStr?: string,
): MonthMirror {
  const [y, m] = yearMonth.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const days: DaySummary[] = [];
  for (let d = 1; d <= lastDay; d++) {
    const dateStr = `${yearMonth}-${String(d).padStart(2, '0')}`;
    if (todayStr && dateStr > todayStr) break;
    days.push(summarizeDay(dateStr, records, schedule, todayStr));
  }
  return {
    yearMonth,
    days,
    workedMinutes: days.reduce((s, d) => s + d.workedMinutes, 0),
    expectedMinutes: days.reduce((s, d) => s + (d.status === 'folga' ? 0 : d.expectedMinutes), 0),
    balanceMinutes: days.reduce((s, d) => s + d.balanceMinutes, 0),
    lateMinutes: days.reduce((s, d) => s + d.lateMinutes, 0),
    absences: days.filter((d) => d.status === 'falta').length,
  };
}

/** CSV do espelho (separador ; para Excel pt-BR). */
export function mirrorToCsv(employeeName: string, mirror: MonthMirror): string {
  const rows = [
    `Espelho de ponto;${employeeName};${mirror.yearMonth}`,
    'Data;Entrada;Intervalo;Retorno;Saída;Trabalhado;Esperado;Saldo;Atraso;Situação',
  ];
  for (const day of mirror.days) {
    const time = (t: TimeClockType) => day.punches.find((p) => p.type === t)?.time?.slice(0, 5) || '';
    rows.push([
      day.date.split('-').reverse().join('/'),
      time('entry'), time('lunch_start'), time('lunch_end'), time('exit'),
      formatMinutes(day.workedMinutes), formatMinutes(day.expectedMinutes),
      formatMinutes(day.balanceMinutes), formatMinutes(day.lateMinutes), day.status,
    ].join(';'));
  }
  rows.push(`Totais;;;;;${formatMinutes(mirror.workedMinutes)};${formatMinutes(mirror.expectedMinutes)};${formatMinutes(mirror.balanceMinutes)};${formatMinutes(mirror.lateMinutes)};Faltas: ${mirror.absences}`);
  return rows.join('\n');
}

/**
 * Correção aprovada vira registro NOVO (o original nunca muda).
 * Retorna o registro de correção para gravar; quem chama persiste.
 */
export function buildCorrectionRecord(
  request: PontoCorrectionRequest,
  original: TimeClockRecord | null,
  approvedBy: string,
  nowIso: string,
): TimeClockRecord {
  const [date, time] = request.requestedTimestamp.split('T');
  return {
    id: `correcao-${request.id}`,
    userId: request.userId,
    userEmail: request.userEmail,
    userName: request.userName,
    agencyId: request.agencyId,
    companyId: request.companyId,
    type: request.type,
    typeLabel: PUNCH_LABELS[request.type],
    timestamp: request.requestedTimestamp,
    date,
    time: (time || '00:00:00').slice(0, 8),
    status: 'regular',
    securityHash: '',
    metodo: 'correcao-aprovada',
    fonteHora: 'gestor',
    correcaoDe: original?.id,
    notes: `Correção aprovada por ${approvedBy} em ${nowIso}. Motivo: ${request.reason}`,
    createdAt: nowIso,
  };
}

/** Isolamento: registros visíveis para uma conta/empresa. */
export function recordsForScope(
  records: TimeClockRecord[],
  scope: { agencyId?: string; companyId?: string; userEmail?: string; isManager: boolean },
): TimeClockRecord[] {
  return records.filter((r) => {
    if (scope.agencyId && r.agencyId && r.agencyId !== scope.agencyId) return false;
    if (scope.companyId && r.companyId && r.companyId !== scope.companyId) return false;
    if (!scope.isManager && scope.userEmail) {
      return (r.userEmail || '').toLowerCase() === scope.userEmail.toLowerCase();
    }
    return true;
  });
}
