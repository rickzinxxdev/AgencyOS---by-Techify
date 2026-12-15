import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Fingerprint, KeyRound, MapPin, QrCode, ShieldCheck, X, CheckCircle2, LogIn, LogOut, Coffee, RotateCcw } from 'lucide-react';
import type { EmployeeWorkSchedule, TimeClockRecord, TimeClockType } from '../../types';
import type { FirestoreUserProfile } from '../../lib/firebase';
import { PUNCH_LABELS, nextPunchType } from '../../lib/ponto';

// Bater ponto enxuto: celular logado, botão grande, confirmação por PIN
// pessoal ou biometria DO APARELHO (WebAuthn — só sim/não, nenhum rosto ou
// digital é guardado aqui). QR/código do local é alternativa. Localização é
// opcional, com consentimento, só no momento da batida. A hora que vale é a
// do servidor; sem conexão, a batida fica marcada como pendente de sincronia.

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userProfile?: FirestoreUserProfile | null;
  agencyId?: string;
  timeClockRecords?: TimeClockRecord[];
  employeeWorkSchedules?: EmployeeWorkSchedule[];
  onPunchTimeClock: (record: Partial<TimeClockRecord>) => Promise<void>;
  onOpenScheduleSettings?: () => void;
}

const ICONS: Record<TimeClockType, React.ElementType> = {
  entry: LogIn, lunch_start: Coffee, lunch_end: RotateCcw, exit: LogOut,
  extra_start: LogIn, extra_end: LogOut,
};

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const SecureTimeClockModal: React.FC<Props> = ({
  isOpen, onClose, userProfile, agencyId, timeClockRecords = [], onPunchTimeClock,
}) => {
  const email = (userProfile?.email || '').toLowerCase();
  const [now, setNow] = useState(new Date());
  const [method, setMethod] = useState<'pin' | 'biometria' | 'qr'>('pin');
  const [pin, setPin] = useState('');
  const [qrCode, setQrCode] = useState('');
  const [shareLocation, setShareLocation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<TimeClockRecord | null>(null);
  const [extra, setExtra] = useState(false);
  const serverOffset = useRef(0);

  const pinKey = `agencyos-ponto-pin-${email}`;
  const credKey = `agencyos-ponto-cred-${email}`;
  const hasPin = typeof localStorage !== 'undefined' && !!localStorage.getItem(pinKey);
  const hasCred = typeof localStorage !== 'undefined' && !!localStorage.getItem(credKey);
  const localQr = typeof localStorage !== 'undefined' ? localStorage.getItem('agencyos-ponto-qr-local') : null;

  const todayStr = useMemo(() => {
    const d = new Date(Date.now() + serverOffset.current);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [now]);

  const myToday = timeClockRecords.filter(
    (r) => (r.userEmail || '').toLowerCase() === email && r.date === todayStr,
  );
  const next = extra
    ? (myToday.some((r) => r.type === 'extra_start') && !myToday.some((r) => r.type === 'extra_end') ? 'extra_end' : 'extra_start')
    : nextPunchType(myToday);

  useEffect(() => {
    if (!isOpen) return;
    setReceipt(null); setError(''); setPin(''); setQrCode(''); setExtra(false);
    fetch('/api/ponto/hora')
      .then((r) => r.json())
      .then((d) => { if (d.serverTime) serverOffset.current = new Date(d.serverTime).getTime() - Date.now(); })
      .catch(() => { serverOffset.current = 0; });
    const timer = setInterval(() => setNow(new Date(Date.now() + serverOffset.current)), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  async function confirmBiometria(): Promise<boolean> {
    if (!window.PublicKeyCredential) throw new Error('Este aparelho não oferece biometria no navegador. Use o PIN.');
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const existing = localStorage.getItem(credKey);
    if (!existing) {
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'AgencyOS Ponto' },
          user: { id: new TextEncoder().encode(email || 'funcionario'), name: email, displayName: userProfile?.name || email },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
          timeout: 60000,
        },
      }) as PublicKeyCredential | null;
      if (!cred) return false;
      localStorage.setItem(credKey, btoa(String.fromCharCode(...new Uint8Array(cred.rawId))));
      return true;
    }
    const rawId = Uint8Array.from(atob(existing), (c) => c.charCodeAt(0));
    const assertion = await navigator.credentials.get({
      publicKey: { challenge, allowCredentials: [{ type: 'public-key', id: rawId }], userVerification: 'required', timeout: 60000 },
    });
    return !!assertion;
  }

  async function punch() {
    if (!next || busy) return;
    setBusy(true); setError('');
    try {
      let metodo: TimeClockRecord['metodo'] = 'login';
      if (method === 'pin') {
        if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN de 4 a 6 números.');
        const hash = await sha256(`${email}:${pin}`);
        const saved = localStorage.getItem(pinKey);
        if (!saved) localStorage.setItem(pinKey, hash);
        else if (saved !== hash) throw new Error('PIN incorreto.');
        metodo = 'pin';
      } else if (method === 'biometria') {
        if (!(await confirmBiometria())) throw new Error('Biometria não confirmada.');
        metodo = 'biometria-aparelho';
      } else {
        if (!localQr) throw new Error('O gestor ainda não definiu o código/QR do local.');
        if (qrCode.trim().toUpperCase() !== localQr.trim().toUpperCase()) throw new Error('Código do local incorreto.');
        metodo = 'qr-local';
      }

      let location: TimeClockRecord['location'];
      if (shareLocation && navigator.geolocation) {
        location = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
            () => resolve(undefined),
            { timeout: 8000 },
          );
        });
      }

      let serverTime = new Date(Date.now() + serverOffset.current);
      let protocolo: string | undefined;
      let fonteHora: TimeClockRecord['fonteHora'] = 'aparelho-pendente';
      try {
        const res = await fetch('/api/ponto/batida', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: next, userEmail: email }),
        });
        if (res.ok) {
          const data = await res.json();
          serverTime = new Date(data.serverTime);
          protocolo = data.protocolo;
          fonteHora = 'servidor';
        }
      } catch { /* sem conexão: fica pendente, nunca inventa hora do servidor */ }

      const date = `${serverTime.getFullYear()}-${String(serverTime.getMonth() + 1).padStart(2, '0')}-${String(serverTime.getDate()).padStart(2, '0')}`;
      const time = serverTime.toTimeString().slice(0, 8);
      const record: TimeClockRecord = {
        id: `punch-${serverTime.getTime()}`,
        userId: userProfile?.uid || email,
        userEmail: email,
        userName: userProfile?.name || 'Funcionário',
        userRole: userProfile?.role,
        agencyId,
        type: next,
        typeLabel: PUNCH_LABELS[next],
        timestamp: serverTime.toISOString(),
        date, time,
        status: 'regular',
        location,
        deviceInfo: navigator.userAgent.slice(0, 120),
        securityHash: '',
        metodo, fonteHora, protocolo,
        createdAt: new Date().toISOString(),
      };
      await onPunchTimeClock(record);
      setReceipt(record);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível bater o ponto.');
    } finally {
      setBusy(false);
    }
  }

  const NextIcon = next ? ICONS[next] : CheckCircle2;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" role="dialog" aria-label="Bater ponto">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-[#1b2030] bg-[#0c0e16] p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-300">Registro de ponto</p>
            <h2 className="mt-1 text-xl font-black">{userProfile?.name || 'Funcionário'}</h2>
            <p className="text-xs text-slate-400">{email}</p>
          </div>
          <button onClick={onClose} className="rounded-full border border-[#243560] p-2 text-slate-300 hover:bg-[#13244B]" aria-label="Fechar">
            <X className="h-4 w-4" />
          </button>
        </div>

        {receipt ? (
          <div className="mt-6 space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
            <p className="text-lg font-black">{receipt.typeLabel} registrada</p>
            <p className="text-sm text-slate-300">{receipt.date.split('-').reverse().join('/')} às {receipt.time}</p>
            <div className="rounded-2xl border border-[#1b2030] bg-[#0e111a] p-4 text-left text-xs text-slate-300 space-y-1">
              <p><strong className="text-white">Comprovante:</strong> {receipt.protocolo || 'pendente de sincronização'}</p>
              <p><strong className="text-white">Hora:</strong> {receipt.fonteHora === 'servidor' ? 'do servidor' : 'do aparelho (sem conexão — sincroniza depois)'}</p>
              <p><strong className="text-white">Confirmação:</strong> {receipt.metodo === 'biometria-aparelho' ? 'biometria do aparelho' : receipt.metodo === 'qr-local' ? 'código do local' : 'PIN pessoal'}</p>
              <p className="text-slate-400">Guarde o protocolo. A batida não pode ser editada nem apagada; erro se corrige por solicitação ao gestor.</p>
            </div>
            <button onClick={onClose} className="w-full rounded-2xl bg-gradient-to-r from-blue-500 to-blue-700 py-3 font-bold">Fechar</button>
          </div>
        ) : (
          <>
            <div className="mt-5 flex items-center justify-between rounded-2xl border border-[#1b2030] bg-[#0e111a] px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-slate-300"><Clock className="h-4 w-4 text-blue-300" /> Agora</span>
              <span className="font-mono text-2xl font-black tabular-nums">{now.toTimeString().slice(0, 8)}</span>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 text-center text-[11px]">
              {(['entry', 'lunch_start', 'lunch_end', 'exit'] as TimeClockType[]).map((t) => {
                const done = myToday.find((r) => r.type === t);
                return (
                  <div key={t} className={`rounded-xl border px-1 py-2 ${done ? 'border-blue-800 bg-[#142C60] text-blue-100' : 'border-[#1b2030] bg-[#0e111a] text-slate-400'}`}>
                    <p className="font-bold">{PUNCH_LABELS[t].replace(' do intervalo', '')}</p>
                    <p className="font-mono">{done ? done.time.slice(0, 5) : '--:--'}</p>
                  </div>
                );
              })}
            </div>

            {!next ? (
              <div className="mt-5 space-y-3">
                <p className="rounded-2xl border border-emerald-900 bg-emerald-950/40 p-4 text-sm text-emerald-200">Jornada de hoje completa. Bom descanso!</p>
                <button onClick={() => setExtra(true)} className="w-full rounded-2xl border border-[#243560] py-3 text-sm font-bold text-blue-200">Registrar hora extra</button>
              </div>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-3 gap-2">
                  {([
                    ['pin', KeyRound, 'PIN'],
                    ['biometria', Fingerprint, 'Biometria'],
                    ['qr', QrCode, 'QR do local'],
                  ] as const).map(([id, Icon, label]) => (
                    <button key={id} onClick={() => setMethod(id)}
                      className={`flex flex-col items-center gap-1 rounded-2xl border py-3 text-xs font-bold ${method === id ? 'border-blue-500 bg-[#142C60] text-white' : 'border-[#1b2030] bg-[#0e111a] text-slate-400'}`}>
                      <Icon className="h-5 w-5" />{label}
                    </button>
                  ))}
                </div>

                {method === 'pin' && (
                  <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric" type="password" placeholder={hasPin ? 'Seu PIN pessoal' : 'Crie seu PIN (4 a 6 números)'}
                    className="mt-3 w-full rounded-2xl border border-[#243560] bg-[#0D1834] px-4 py-3 text-center font-mono text-xl tracking-[0.5em] outline-none focus:border-blue-500" />
                )}
                {method === 'biometria' && (
                  <p className="mt-3 rounded-2xl border border-[#1b2030] bg-[#0e111a] p-3 text-xs text-slate-300">
                    {hasCred ? 'Confirme com a digital ou o rosto do seu aparelho.' : 'Na primeira vez, o aparelho cadastra sua biometria nele mesmo.'} A AgencyOS recebe só o “sim” — nenhum rosto ou digital fica guardado aqui.
                  </p>
                )}
                {method === 'qr' && (
                  <input value={qrCode} onChange={(e) => setQrCode(e.target.value)}
                    placeholder="Código do QR afixado no local" autoCapitalize="characters"
                    className="mt-3 w-full rounded-2xl border border-[#243560] bg-[#0D1834] px-4 py-3 text-center font-mono text-lg uppercase outline-none focus:border-blue-500" />
                )}

                <label className="mt-3 flex items-center gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={shareLocation} onChange={(e) => setShareLocation(e.target.checked)} className="h-4 w-4 accent-blue-500" />
                  <MapPin className="h-4 w-4 text-blue-300" />
                  Compartilhar localização só nesta batida (opcional)
                </label>

                {error && <p className="mt-3 rounded-xl border border-red-900 bg-red-950/50 p-3 text-xs text-red-200">{error}</p>}

                <button onClick={punch} disabled={busy}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-500 to-blue-700 py-4 text-lg font-black disabled:opacity-50">
                  <NextIcon className="h-6 w-6" />
                  {busy ? 'Registrando…' : `Bater ${PUNCH_LABELS[next].toLowerCase()}`}
                </button>
                <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-300" />
                  A hora registrada é a do servidor. Batida não se edita nem se apaga — erro vira solicitação de correção ao gestor, com histórico.
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
