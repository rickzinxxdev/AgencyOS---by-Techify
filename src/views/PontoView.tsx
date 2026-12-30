import React, { useMemo, useState } from 'react';
import {
  Clock, CalendarDays, Users, SlidersHorizontal, FileCheck2, Download, Printer,
  Check, X, Plus, Trash2, QrCode, ShieldCheck,
} from 'lucide-react';
import type { EmployeeWorkSchedule, PontoCorrectionRequest, TimeClockRecord, TimeClockType } from '../types';
import type { FirestoreUserProfile } from '../lib/firebase';
import { isUserMasterAdmin } from '../lib/permissions';
import {
  PUNCH_LABELS, formatMinutes, mirrorToCsv, monthMirror, nextPunchType,
  recordsForScope, summarizeDay,
} from '../lib/ponto';

// Ponto profissional e enxuto: funcionário bate e vê só o dele (hoje +
// espelho + correção); gestor vê a equipe da própria conta, escalas e
// aprova correções. Batida nunca é editada/apagada aqui.

interface Props {
  userProfile?: FirestoreUserProfile | null;
  agencyId?: string;
  timeClockRecords?: TimeClockRecord[];
  pontoCorrections?: PontoCorrectionRequest[];
  employeeWorkSchedules?: EmployeeWorkSchedule[];
  onPunchTimeClock: (record: Partial<TimeClockRecord>) => Promise<void>;
  onOpenPunchModal: () => void;
  onSaveSchedule?: (schedule: EmployeeWorkSchedule) => Promise<void>;
  onDeleteSchedule?: (id: string) => Promise<void>;
  onRequestCorrection?: (request: PontoCorrectionRequest) => Promise<void>;
  onDecideCorrection?: (request: PontoCorrectionRequest, approved: boolean) => Promise<void>;
}

const card = 'rounded-3xl border border-[#1b2030] bg-[#0e111a] p-4 sm:p-5';
const input = 'w-full rounded-xl border border-[#243560] bg-[#0D1834] px-3 py-2 text-sm text-white outline-none focus:border-blue-500';
const btnPrimary = 'min-h-11 w-full sm:w-auto rounded-2xl bg-gradient-to-r from-blue-500 to-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';
const btnGhost = 'min-h-11 rounded-2xl border border-[#243560] px-4 py-2.5 text-sm font-bold text-blue-200 hover:bg-[#13244B]';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const PontoView: React.FC<Props> = ({
  userProfile, agencyId, timeClockRecords = [], pontoCorrections = [],
  employeeWorkSchedules = [], onOpenPunchModal, onSaveSchedule, onDeleteSchedule,
  onRequestCorrection, onDecideCorrection,
}) => {
  const email = (userProfile?.email || '').toLowerCase();
  const isManager = isUserMasterAdmin(userProfile, email) || userProfile?.userType !== 'employee';
  const [tab, setTab] = useState<'hoje' | 'espelho' | 'equipe' | 'escalas' | 'correcoes'>('hoje');
  const today = todayLocal();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [teamEmployee, setTeamEmployee] = useState('');
  const [msg, setMsg] = useState('');

  const visible = useMemo(
    () => recordsForScope(timeClockRecords, { agencyId, userEmail: email, isManager }),
    [timeClockRecords, agencyId, email, isManager],
  );
  const myRecords = visible.filter((r) => (r.userEmail || '').toLowerCase() === email);
  const mySchedule = employeeWorkSchedules.find((s) => s.userEmail.toLowerCase() === email);
  const myToday = myRecords.filter((r) => r.date === today);
  const next = nextPunchType(myToday);
  const todaySummary = summarizeDay(today, myRecords, mySchedule, today);
  const mirror = useMemo(() => monthMirror(month, myRecords, mySchedule, today), [month, myRecords, mySchedule, today]);

  const employees = useMemo(() => {
    const map = new Map<string, { email: string; name: string; role: string }>();
    employeeWorkSchedules.forEach((s) => map.set(s.userEmail.toLowerCase(), { email: s.userEmail, name: s.userName, role: s.userRole }));
    visible.forEach((r) => {
      if (r.userEmail && !map.has(r.userEmail.toLowerCase())) {
        map.set(r.userEmail.toLowerCase(), { email: r.userEmail, name: r.userName, role: r.userRole || 'Equipe' });
      }
    });
    return Array.from(map.values());
  }, [employeeWorkSchedules, visible]);

  const pendingCorrections = pontoCorrections.filter((c) => c.status === 'pendente');
  const myCorrections = pontoCorrections.filter((c) => c.userEmail.toLowerCase() === email);

  function download(name: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }

  function printMirror() {
    const w = window.open('', '_blank');
    if (!w) return;
    const rows = mirror.days.map((d) => {
      const t = (type: TimeClockType) => d.punches.find((p) => p.type === type)?.time.slice(0, 5) || '—';
      return `<tr><td>${d.date.split('-').reverse().join('/')}</td><td>${t('entry')}</td><td>${t('lunch_start')}</td><td>${t('lunch_end')}</td><td>${t('exit')}</td><td>${formatMinutes(d.workedMinutes)}</td><td>${formatMinutes(d.balanceMinutes)}</td><td>${d.status}</td></tr>`;
    }).join('');
    w.document.write(`<html><head><title>Espelho de ponto</title><style>body{font-family:sans-serif;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px;font-size:12px}</style></head><body>
      <h2>Espelho de ponto — ${userProfile?.name || ''} — ${month}</h2>
      <table><tr><th>Data</th><th>Entrada</th><th>Intervalo</th><th>Retorno</th><th>Saída</th><th>Trabalhado</th><th>Saldo</th><th>Situação</th></tr>${rows}</table>
      <p>Trabalhado ${formatMinutes(mirror.workedMinutes)} · Esperado ${formatMinutes(mirror.expectedMinutes)} · Banco de horas ${formatMinutes(mirror.balanceMinutes)} · Atrasos ${formatMinutes(mirror.lateMinutes)} · Faltas ${mirror.absences}</p>
      <p>Assinatura do funcionário: ______________________ &nbsp; Gestor: ______________________</p>
      <script>window.print()</script></body></html>`);
    w.document.close();
  }

  const tabs = [
    ['hoje', Clock, 'Hoje'],
    ['espelho', CalendarDays, 'Meu espelho'],
    ...(isManager ? [['equipe', Users, 'Equipe'], ['escalas', SlidersHorizontal, 'Escalas']] as const : []),
    ['correcoes', FileCheck2, isManager ? `Correções${pendingCorrections.length ? ` (${pendingCorrections.length})` : ''}` : 'Correções'],
  ] as const;

  return (
    <div className="space-y-4 sm:space-y-5 text-white">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-blue-300">AgencyOS</p>
          <h1 className="text-2xl font-black">Registro de ponto</h1>
          <p className="text-sm text-slate-400">
            {isManager ? 'Sua equipe bate pelo celular; você acompanha, ajusta escala e aprova correção.' : 'Bata pelo celular e acompanhe seu espelho.'}
          </p>
        </div>
        <button onClick={onOpenPunchModal} className={btnPrimary}>
          {next ? `Bater ${PUNCH_LABELS[next].toLowerCase()}` : 'Jornada completa'}
        </button>
      </header>

      <nav className="scroll-x-fade flex gap-2 overflow-x-auto pb-1 pr-8" aria-label="Áreas do ponto">
        {tabs.map(([id, Icon, label]) => (
          <button key={id} onClick={() => setTab(id as typeof tab)}
            className={`flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold ${tab === id ? 'border-blue-500 bg-[#142C60] text-white' : 'border-[#1b2030] bg-[#0e111a] text-slate-400'}`}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </nav>

      {msg && <p className="rounded-2xl border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-200">{msg}</p>}

      {tab === 'hoje' && (
        <section className={card}>
          <h2 className="font-black">Hoje, {today.split('-').reverse().join('/')}</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(['entry', 'lunch_start', 'lunch_end', 'exit'] as TimeClockType[]).map((t) => {
              const punch = myToday.find((r) => r.type === t);
              return (
                <div key={t} className={`rounded-2xl border p-4 ${punch ? 'border-blue-800 bg-[#142C60]' : 'border-[#1b2030] bg-[#0c0e16]'}`}>
                  <p className="text-xs font-bold text-slate-300">{PUNCH_LABELS[t]}</p>
                  <p className="mt-1 font-mono text-2xl font-black">{punch ? punch.time.slice(0, 5) : '--:--'}</p>
                  {punch?.protocolo && <p className="mt-1 text-[10px] text-blue-200">{punch.protocolo}</p>}
                  {punch && punch.fonteHora === 'aparelho-pendente' && <p className="mt-1 text-[10px] text-amber-300">pendente de sincronização</p>}
                </div>
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><p className="text-slate-400">Trabalhado</p><p className="font-black">{formatMinutes(todaySummary.workedMinutes)}</p></div>
            <div><p className="text-slate-400">Intervalo</p><p className="font-black">{formatMinutes(todaySummary.intervalMinutes)}</p></div>
            <div><p className="text-slate-400">Atraso</p><p className="font-black">{formatMinutes(todaySummary.lateMinutes)}</p></div>
            <div><p className="text-slate-400">Situação</p><p className="font-black capitalize">{myToday.length === 0 ? 'Sem batida hoje' : todaySummary.status.replace('-', ' ')}</p></div>
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" />
            Confirmação por PIN pessoal ou biometria do seu aparelho (só o “sim”, sem guardar rosto/digital).
            Hora do servidor, batida imutável, localização só se você autorizar na batida.
          </p>
        </section>
      )}

      {tab === 'espelho' && (
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-black">Espelho mensal</h2>
            <div className="flex items-center gap-2">
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={`${input} w-auto`} />
              <button className={btnGhost} onClick={() => download(`espelho-${month}.csv`, mirrorToCsv(userProfile?.name || 'funcionario', mirror), 'text/csv;charset=utf-8')}>
                <Download className="mr-1 inline h-4 w-4" />CSV
              </button>
              <button className={btnGhost} onClick={printMirror}><Printer className="mr-1 inline h-4 w-4" />PDF</button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
            <div><p className="text-slate-400">Trabalhado</p><p className="font-black">{formatMinutes(mirror.workedMinutes)}</p></div>
            <div><p className="text-slate-400">Esperado</p><p className="font-black">{formatMinutes(mirror.expectedMinutes)}</p></div>
            <div><p className="text-slate-400">Banco de horas</p><p className={`font-black ${mirror.balanceMinutes < 0 ? 'text-red-300' : 'text-emerald-300'}`}>{formatMinutes(mirror.balanceMinutes)}</p></div>
            <div><p className="text-slate-400">Atrasos</p><p className="font-black">{formatMinutes(mirror.lateMinutes)}</p></div>
            <div><p className="text-slate-400">Faltas</p><p className="font-black">{mirror.absences}</p></div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead><tr className="border-b border-[#1b2030] text-xs text-slate-400">
                <th className="py-2">Data</th><th>Entrada</th><th>Intervalo</th><th>Retorno</th><th>Saída</th><th>Trabalhado</th><th>Saldo</th><th>Situação</th>
              </tr></thead>
              <tbody>
                {mirror.days.filter((d) => d.status !== 'folga').map((d) => {
                  const t = (type: TimeClockType) => d.punches.find((p) => p.type === type)?.time.slice(0, 5) || '—';
                  return (
                    <tr key={d.date} className="border-b border-[#141926]">
                      <td className="py-2 font-mono">{d.date.split('-').reverse().join('/')}</td>
                      <td className="font-mono">{t('entry')}</td><td className="font-mono">{t('lunch_start')}</td>
                      <td className="font-mono">{t('lunch_end')}</td><td className="font-mono">{t('exit')}</td>
                      <td>{formatMinutes(d.workedMinutes)}</td>
                      <td className={d.balanceMinutes < 0 ? 'text-red-300' : 'text-emerald-300'}>{formatMinutes(d.balanceMinutes)}</td>
                      <td className="capitalize text-slate-300">{d.status.replace('-', ' ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'equipe' && isManager && (
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-black">Equipe hoje</h2>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={`${input} w-auto`} />
          </div>
          {employees.length === 0 && <p className="mt-3 text-sm text-slate-400">Nenhum funcionário com escala ou batida ainda. Cadastre a escala na aba Escalas.</p>}
          <div className="mt-4 space-y-3">
            {employees.map((emp) => {
              const records = visible.filter((r) => (r.userEmail || '').toLowerCase() === emp.email.toLowerCase());
              const schedule = employeeWorkSchedules.find((s) => s.userEmail.toLowerCase() === emp.email.toLowerCase());
              const day = summarizeDay(today, records, schedule, today);
              const empMirror = monthMirror(month, records, schedule, today);
              const open = teamEmployee === emp.email;
              return (
                <div key={emp.email} className="rounded-2xl border border-[#1b2030] bg-[#0c0e16] p-4">
                  <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setTeamEmployee(open ? '' : emp.email)}>
                    <span><strong>{emp.name}</strong> <span className="text-xs text-slate-400">{emp.role} · {emp.email}</span></span>
                    <span className="text-sm text-slate-300">
                      Hoje: <strong className="capitalize">{day.status.replace('-', ' ')}</strong> · {formatMinutes(day.workedMinutes)} ·
                      Banco no mês: <strong className={empMirror.balanceMinutes < 0 ? 'text-red-300' : 'text-emerald-300'}>{formatMinutes(empMirror.balanceMinutes)}</strong> ·
                      Faltas: {empMirror.absences}
                    </span>
                  </button>
                  {open && (
                    <div className="mt-3 space-y-1 text-sm text-slate-300">
                      {day.punches.length === 0 && <p>Sem batida hoje.</p>}
                      {day.punches.map((p) => (
                        <p key={p.id} className="flex flex-wrap gap-x-3">
                          <span className="font-bold text-white">{PUNCH_LABELS[p.type]}</span>
                          <span className="font-mono">{p.time}</span>
                          <span className="text-xs text-slate-400">{p.protocolo || 'sem protocolo'} · {p.metodo || 'login'} · hora {p.fonteHora === 'servidor' ? 'do servidor' : p.fonteHora || '—'}{p.location ? ' · com localização autorizada' : ''}</span>
                        </p>
                      ))}
                      <button className={`${btnGhost} mt-2`} onClick={() => download(`espelho-${emp.name}-${month}.csv`, mirrorToCsv(emp.name, empMirror), 'text/csv;charset=utf-8')}>
                        <Download className="mr-1 inline h-4 w-4" />Espelho CSV
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'escalas' && isManager && (
        <ScheduleManager
          schedules={employeeWorkSchedules}
          agencyId={agencyId}
          onSave={async (s) => { await onSaveSchedule?.(s); setMsg('Escala salva.'); }}
          onDelete={async (id) => { await onDeleteSchedule?.(id); setMsg('Escala removida.'); }}
        />
      )}

      {tab === 'correcoes' && (
        <CorrectionPanel
          isManager={isManager}
          email={email}
          name={userProfile?.name || 'Funcionário'}
          uid={userProfile?.uid || email}
          agencyId={agencyId}
          requests={isManager ? pontoCorrections : myCorrections}
          onRequest={async (r) => { await onRequestCorrection?.(r); setMsg('Solicitação enviada ao gestor.'); }}
          onDecide={async (r, approved) => { await onDecideCorrection?.(r, approved); setMsg(approved ? 'Correção aprovada e registrada como novo lançamento.' : 'Correção recusada.'); }}
        />
      )}
    </div>
  );
};

const ScheduleManager: React.FC<{
  schedules: EmployeeWorkSchedule[];
  agencyId?: string;
  onSave: (s: EmployeeWorkSchedule) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}> = ({ schedules, agencyId, onSave, onDelete }) => {
  const [form, setForm] = useState({
    userName: '', userEmail: '', userRole: 'Equipe',
    entryTime: '08:00', lunchStartTime: '12:00', lunchEndTime: '13:00', exitTime: '17:00',
    toleranceMinutes: 10, workDays: 'seg,ter,qua,qui,sex',
  });
  const [qrLocal, setQrLocal] = useState(() => localStorage.getItem('agencyos-ponto-qr-local') || '');
  const set = (k: string, v: string | number) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <section className="space-y-5">
      <div className={card}>
        <h2 className="font-black">Escala do funcionário</h2>
        <p className="mt-1 text-sm text-slate-400">Comece pela sua equipe. A mesma escala serve depois para Clara, restaurante e outras empresas — cada conta vê só a dela.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <input className={input} placeholder="Nome" value={form.userName} onChange={(e) => set('userName', e.target.value)} />
          <input className={input} placeholder="E-mail de login" value={form.userEmail} onChange={(e) => set('userEmail', e.target.value)} />
          <input className={input} placeholder="Cargo" value={form.userRole} onChange={(e) => set('userRole', e.target.value)} />
          {([['entryTime', 'Entrada'], ['lunchStartTime', 'Intervalo'], ['lunchEndTime', 'Retorno'], ['exitTime', 'Saída']] as const).map(([k, label]) => (
            <label key={k} className="text-xs text-slate-400">{label}
              <input type="time" className={`${input} mt-1`} value={form[k]} onChange={(e) => set(k, e.target.value)} />
            </label>
          ))}
          <label className="text-xs text-slate-400">Tolerância (min)
            <input type="number" className={`${input} mt-1`} value={form.toleranceMinutes} onChange={(e) => set('toleranceMinutes', Number(e.target.value))} />
          </label>
          <label className="text-xs text-slate-400">Dias (seg,ter,qua,qui,sex,sab,dom)
            <input className={`${input} mt-1`} value={form.workDays} onChange={(e) => set('workDays', e.target.value)} />
          </label>
        </div>
        <button className={`${btnPrimary} mt-4`} disabled={!form.userName || !form.userEmail.includes('@')}
          onClick={() => onSave({
            id: `sched-${form.userEmail.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
            agencyId, userEmail: form.userEmail.toLowerCase(), userName: form.userName, userRole: form.userRole,
            entryTime: form.entryTime, lunchStartTime: form.lunchStartTime, lunchEndTime: form.lunchEndTime,
            exitTime: form.exitTime, toleranceMinutes: form.toleranceMinutes,
            strictEnforcement: false, minIntervalMinutes: 1,
            workDays: form.workDays.split(',').map((d) => d.trim()).filter(Boolean) as EmployeeWorkSchedule['workDays'],
            allowOvertime: true, updatedAt: new Date().toISOString(),
          })}>
          <Plus className="mr-1 inline h-4 w-4" />Salvar escala
        </button>
        <div className="mt-5 space-y-2">
          {schedules.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1b2030] bg-[#0c0e16] p-3 text-sm">
              <span><strong>{s.userName}</strong> <span className="text-slate-400">{s.userEmail} · {s.entryTime}–{s.lunchStartTime} / {s.lunchEndTime}–{s.exitTime} · {(s.workDays || []).join(', ')}</span></span>
              <button className="text-red-300 hover:text-red-200" onClick={() => onDelete(s.id)} aria-label={`Remover escala de ${s.userName}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {schedules.length === 0 && <p className="text-sm text-slate-400">Nenhuma escala cadastrada ainda.</p>}
        </div>
      </div>

      <div className={card}>
        <h2 className="flex items-center gap-2 font-black"><QrCode className="h-5 w-5 text-blue-300" /> Código/QR do local</h2>
        <p className="mt-1 text-sm text-slate-400">Alternativa para quem bate no local: defina um código, imprima como QR e afixe na empresa. Troque quando quiser.</p>
        <div className="mt-3 flex gap-2">
          <input className={`${input} uppercase`} placeholder="Ex.: AGENCIA-2026" value={qrLocal} onChange={(e) => setQrLocal(e.target.value.toUpperCase())} />
          <button className={btnPrimary} onClick={() => localStorage.setItem('agencyos-ponto-qr-local', qrLocal.trim())}>Salvar</button>
        </div>
      </div>
    </section>
  );
};

const CorrectionPanel: React.FC<{
  isManager: boolean;
  email: string;
  name: string;
  uid: string;
  agencyId?: string;
  requests: PontoCorrectionRequest[];
  onRequest: (r: PontoCorrectionRequest) => Promise<void>;
  onDecide: (r: PontoCorrectionRequest, approved: boolean) => Promise<void>;
}> = ({ isManager, email, name, uid, agencyId, requests, onRequest, onDecide }) => {
  const [type, setType] = useState<TimeClockType>('entry');
  const [when, setWhen] = useState('');
  const [reason, setReason] = useState('');

  return (
    <section className="space-y-5">
      <div className={card}>
        <h2 className="font-black">Pedir correção</h2>
        <p className="mt-1 text-sm text-slate-400">Esqueceu de bater ou bateu errado? Peça aqui. A batida original nunca muda — a correção aprovada entra como lançamento novo, com histórico.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <select className={input} value={type} onChange={(e) => setType(e.target.value as TimeClockType)}>
            {(Object.keys(PUNCH_LABELS) as TimeClockType[]).map((t) => <option key={t} value={t}>{PUNCH_LABELS[t]}</option>)}
          </select>
          <input type="datetime-local" className={input} value={when} onChange={(e) => setWhen(e.target.value)} />
          <input className={input} placeholder="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <button className={`${btnPrimary} mt-4`} disabled={!when || !reason.trim()}
          onClick={() => onRequest({
            id: `corr-${Date.now()}`, userId: uid, userEmail: email, userName: name, agencyId,
            type, requestedTimestamp: new Date(when).toISOString(), reason: reason.trim(),
            status: 'pendente', createdAt: new Date().toISOString(),
          })}>
          Enviar solicitação
        </button>
      </div>

      <div className={card}>
        <h2 className="font-black">{isManager ? 'Solicitações da equipe' : 'Minhas solicitações'}</h2>
        <div className="mt-3 space-y-2">
          {requests.length === 0 && <p className="text-sm text-slate-400">Nenhuma solicitação.</p>}
          {[...requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1b2030] bg-[#0c0e16] p-3 text-sm">
              <span>
                <strong>{r.userName}</strong> · {PUNCH_LABELS[r.type]} · {new Date(r.requestedTimestamp).toLocaleString('pt-BR')}
                <span className="block text-xs text-slate-400">{r.reason} · {r.status}{r.decidedBy ? ` por ${r.decidedBy}` : ''}</span>
              </span>
              {isManager && r.status === 'pendente' && (
                <span className="flex gap-2">
                  <button className="rounded-xl bg-emerald-600 px-3 py-2 font-bold" onClick={() => onDecide(r, true)}><Check className="mr-1 inline h-4 w-4" />Aprovar</button>
                  <button className="rounded-xl bg-red-700 px-3 py-2 font-bold" onClick={() => onDecide(r, false)}><X className="mr-1 inline h-4 w-4" />Recusar</button>
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
