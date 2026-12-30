import React, { useMemo, useState } from 'react';
import {
  BellRing, Building2, Check, ChevronRight, Download, FileText, Gift,
  History, Plus, ShieldCheck, Sparkles, TicketPercent, X,
} from 'lucide-react';
import {
  ETAPAS, Empresa, EmpresasStore, LembreteEmpresa, Nicho, ModoGestao,
  TipoDocumento, TipoDocumentoIA, TipoEventoEmpresa,
  adicionarNota, adiarLembrete, aprovarDocumento, avancarEtapa,
  cadastroCompleto, carregarStore, checklistCadastro, concluirLembrete,
  criarCupom, criarDocumento, criarEmpresa, criarLembrete, cuponsDaEmpresa,
  dataLocalHoje, documentosDaEmpresa, empresasDaConta,
  exportarDocumentoMarkdown, funilDaConta, historicoDaEmpresa,
  indiqueDaConta, lembretesDaConta, lembretesDaEmpresa, mudarStatusCupom,
  payloadEmpresaDocumento, registrarDocumentoGerado, salvarStore, somarDias,
} from '../lib/empresas';
import { auth } from '../lib/firebase';

interface Props {
  agencyId: string; // conta/agência logada — lista isolada por conta
  userName: string;
}

const card = 'bg-[#0e111a] border border-[#1b2030] rounded-3xl p-5';
const input = 'w-full bg-[#0D1834] border border-[#243560] rounded-xl px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500';
const label = 'block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5';
const btnPrimary = 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-blue-500 to-blue-700 hover:from-blue-400 hover:to-blue-600 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const btnGhost = 'inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-300 bg-[#0D1834] border border-[#243560] hover:border-blue-500 transition-colors cursor-pointer';

const NICHO_LABEL: Record<Nicho, string> = {
  loja: 'Loja', restaurante: 'Restaurante', agencia: 'Agência', outro: 'Outro',
};
const DOC_LABEL: Record<TipoDocumento, string> = {
  relatorio: 'Relatório', diagnostico: 'Diagnóstico', conteudo: 'Conteúdo',
  proposta: 'Proposta', pesquisa: 'Pesquisa', nota: 'Nota',
};
const EVENTO_LABEL: Record<TipoEventoEmpresa, string> = {
  'empresa-criada': 'Cadastro', 'etapa-avancou': 'Etapa',
  'documento-criado': 'Documento', 'documento-gerado': 'Documento com IA',
  'documento-aprovado': 'Aprovação', 'cupom-criado': 'Cupom',
  'cupom-ativado': 'Cupom ativo', 'cupom-pausado': 'Cupom pausado',
  nota: 'Nota', 'lembrete-criado': 'Lembrete',
  'lembrete-concluido': 'Lembrete concluído', 'lembrete-adiado': 'Lembrete adiado',
};

const fmtData = (data: string) => data.split('-').reverse().join('/');
const fmtDataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export const EmpresasProcessoView: React.FC<Props> = ({ agencyId, userName }) => {
  const [store, setStore] = useState<EmpresasStore>(() => carregarStore());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erroIA, setErroIA] = useState<string | null>(null);
  const [gerandoIA, setGerandoIA] = useState(false);
  const [tipoDocIA, setTipoDocIA] = useState<TipoDocumentoIA>('diagnostico');
  const [objetivoDocIA, setObjetivoDocIA] = useState('');
  const [confirmandoCupom, setConfirmandoCupom] = useState<string | null>(null);
  const [notaTexto, setNotaTexto] = useState('');
  const [lembreteForm, setLembreteForm] = useState({ data: dataLocalHoje(), nota: '' });

  const empresas = useMemo(() => empresasDaConta(store, agencyId), [store, agencyId]);
  const empresa = empresas.find((e) => e.id === selectedId) || null;
  const documentos = empresa ? documentosDaEmpresa(store, agencyId, empresa.id) : [];
  const cupons = empresa ? cuponsDaEmpresa(store, agencyId, empresa.id) : [];
  const indique = indiqueDaConta(agencyId);
  const funil = useMemo(() => funilDaConta(store, agencyId), [store, agencyId]);
  const hoje = dataLocalHoje();
  const gruposLembretes = useMemo(
    () => lembretesDaConta(store, agencyId, hoje), [store, agencyId, hoje],
  );
  const totalLembretes = gruposLembretes.vencidos.length
    + gruposLembretes.hoje.length + gruposLembretes.proximos.length;
  const historico = empresa ? historicoDaEmpresa(store, agencyId, empresa.id) : [];
  const lembretesEmpresa = empresa ? lembretesDaEmpresa(store, agencyId, empresa.id) : [];

  const persist = (next: EmpresasStore) => { salvarStore(next); setStore({ ...next }); };
  // Cópia das coleções antes de mexer: o histórico/lembretes entram junto.
  const copia = (): EmpresasStore => ({
    empresas: store.empresas.map((e) => ({ ...e })),
    documentos: store.documentos.map((d) => ({ ...d })),
    cupons: store.cupons.map((c) => ({ ...c })),
    eventos: [...(store.eventos ?? [])],
    lembretes: (store.lembretes ?? []).map((l) => ({ ...l })),
  });

  const abrirEmpresa = (id: string) => {
    setSelectedId(id);
    setTimeout(() => {
      document.getElementById('ficha-empresa')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const [form, setForm] = useState({
    responsavel: '', nome: '', nicho: 'loja' as Nicho, modo: 'com-agencia' as ModoGestao,
    cidadeBairro: '', instagram: '', semInstagram: false, whatsapp: '',
    temSite: null as boolean | null, site: '', oQueVende: '',
  });
  const checklist = checklistCadastro(form);
  const formCompleto = cadastroCompleto(form);

  const salvarEmpresa = () => {
    const next = copia();
    const criada = criarEmpresa(next, agencyId, form, userName);
    persist(next);
    setSelectedId(criada.id);
    setShowForm(false);
    setAviso(`Empresa ${criada.nome} cadastrada na etapa Cadastro.`);
  };

  const avancar = () => {
    if (!empresa) return;
    const next = copia();
    const alvo = next.empresas.find((e) => e.id === empresa.id)!;
    const r = avancarEtapa(alvo, next, userName);
    if (!r.ok) { setAviso(r.motivo || 'Não deu para avançar.'); return; }
    persist(next);
    setAviso(`${alvo.nome} avançou para ${alvo.etapa}.`);
  };

  // Geração REAL: POST autenticado /api/copilot/empresa-documento
  // (Gemini -> Groq no servidor). Nasce rascunho; aprovação é humana.
  // Sem IA/chave: erro honesto na tela, nenhum template fingindo ser IA.
  const gerarDocumentoIA = async () => {
    if (!empresa || gerandoIA) return;
    setGerandoIA(true);
    setErroIA(null);
    try {
      await auth.authStateReady();
      const identity = auth.currentUser;
      if (!identity) throw new Error('Faça login para gerar documento com IA.');
      const token = await identity.getIdToken();
      const response = await fetch('/api/copilot/empresa-documento', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadEmpresaDocumento(empresa, tipoDocIA, objetivoDocIA)),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || 'A IA não respondeu. Nenhum documento foi gravado.');
      }
      const next = copia();
      const doc = registrarDocumentoGerado(next, agencyId, empresa.id, result.documento, result.auditId);
      persist(next);
      setObjetivoDocIA('');
      setAviso(`${doc.titulo} gerado pelo Will e gravado como rascunho. Aprove antes de usar com o cliente.`);
    } catch (e: any) {
      setErroIA(e?.message || 'A IA não respondeu. Nenhum documento foi gravado.');
    } finally {
      setGerandoIA(false);
    }
  };

  // Alternativa honesta sem IA: esqueleto manual, autor é a pessoa.
  const criarRascunhoManual = () => {
    if (!empresa) return;
    const next = copia();
    criarDocumento(next, {
      agencyId, companyId: empresa.id, tipo: tipoDocIA,
      titulo: `${DOC_LABEL[tipoDocIA]} de ${empresa.nome} (manual)`,
      corpo: `Rascunho manual sem IA — preencher.

Empresa: ${empresa.nome} (${NICHO_LABEL[empresa.nicho]}, ${empresa.cidadeBairro})
O que vende: ${empresa.oQueVende}
Instagram: ${empresa.semInstagram ? 'não tem' : empresa.instagram}
Site: ${empresa.temSite ? empresa.site : 'não tem'}

[Escreva aqui. Nada foi gerado por IA.]`,
      autor: userName,
      fonte: 'Manual, sem IA',
    });
    persist(next);
    setAviso('Rascunho manual criado (sem IA). Preencha e aprove antes de usar.');
  };

  const aprovar = (docId: string) => {
    const next = copia();
    const doc = next.documentos.find((d) => d.id === docId);
    if (doc) aprovarDocumento(doc, userName, next);
    persist(next);
  };

  const baixar = (docId: string) => {
    const doc = documentos.find((d) => d.id === docId);
    if (!doc || !empresa) return;
    const blob = new Blob([exportarDocumentoMarkdown(doc, empresa.nome)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${doc.titulo.replace(/\s+/g, '-').toLowerCase()}.md`; a.click();
    URL.revokeObjectURL(url);
  };

  const [cupomForm, setCupomForm] = useState({ codigo: '', desconto: '', validade: '', limiteUsos: '' });
  const salvarCupom = () => {
    if (!empresa || !cupomForm.codigo.trim() || !cupomForm.desconto.trim()) return;
    const next = copia();
    criarCupom(next, {
      agencyId, companyId: empresa.id,
      codigo: cupomForm.codigo.trim().toUpperCase(),
      desconto: cupomForm.desconto.trim(),
      validade: cupomForm.validade,
      limiteUsos: cupomForm.limiteUsos ? Number(cupomForm.limiteUsos) : null,
      criadoPor: userName,
    });
    persist(next);
    setCupomForm({ codigo: '', desconto: '', validade: '', limiteUsos: '' });
    setAviso('Cupom criado como rascunho. Ativar desconto pede confirmação.');
  };

  const trocarStatusCupom = (id: string, status: 'ativo' | 'pausado') => {
    const next = copia();
    const c = next.cupons.find((x) => x.id === id);
    if (c) mudarStatusCupom(next, c, status, userName);
    persist(next);
    setConfirmandoCupom(null);
  };

  const salvarNota = () => {
    if (!empresa || !notaTexto.trim()) return;
    const next = copia();
    adicionarNota(next, agencyId, empresa.id, notaTexto, userName);
    persist(next);
    setNotaTexto('');
    setAviso('Nota salva no histórico da empresa.');
  };

  const salvarLembrete = () => {
    if (!empresa) return;
    try {
      const next = copia();
      criarLembrete(next, {
        agencyId, companyId: empresa.id,
        nota: lembreteForm.nota, data: lembreteForm.data, criadoPor: userName,
      });
      persist(next);
      setLembreteForm({ data: dataLocalHoje(), nota: '' });
      setAviso('Lembrete criado. Ele aparece aqui na tela Empresas na data escolhida.');
    } catch (e: any) {
      setAviso(e?.message || 'Não deu para criar o lembrete.');
    }
  };

  const concluir = (lembrete: LembreteEmpresa) => {
    const next = copia();
    const alvo = next.lembretes!.find((l) => l.id === lembrete.id);
    if (alvo) concluirLembrete(next, alvo, userName);
    persist(next);
    setAviso(`Lembrete concluído: ${lembrete.nota}`);
  };

  const adiar = (lembrete: LembreteEmpresa, dias: number) => {
    const next = copia();
    const alvo = next.lembretes!.find((l) => l.id === lembrete.id);
    if (!alvo) return;
    // Vencido adia a partir de hoje; futuro adia a partir da própria data.
    const base = alvo.data < hoje ? hoje : alvo.data;
    adiarLembrete(next, alvo, somarDias(base, dias), userName);
    persist(next);
    setAviso(`Lembrete adiado para ${fmtData(alvo.data)}: ${alvo.nota}`);
  };

  const linhaLembrete = (
    lembrete: LembreteEmpresa, empresaNome: string, vencido: boolean,
  ) => (
    <div key={lembrete.id} className="flex flex-wrap items-center justify-between gap-2 bg-[#0D1834] border border-[#243560] rounded-2xl px-4 py-3">
      <button className="text-left cursor-pointer min-w-0" onClick={() => abrirEmpresa(lembrete.companyId)}>
        <span className="block font-extrabold text-white text-sm break-words">{lembrete.nota}</span>
        <span className={`block text-xs mt-0.5 ${vencido ? 'text-red-300 font-bold' : 'text-slate-400'}`}>
          {empresaNome} · {vencido ? 'venceu em ' : ''}{fmtData(lembrete.data)}
        </span>
      </button>
      <span className="flex flex-wrap gap-2">
        <button className={btnGhost} onClick={() => concluir(lembrete)}>
          <Check className="w-3.5 h-3.5" /> Concluir
        </button>
        <button className={btnGhost} onClick={() => adiar(lembrete, 1)}>Adiar 1 dia</button>
        <button className={btnGhost} onClick={() => adiar(lembrete, 7)}>Adiar 7 dias</button>
      </span>
    </div>
  );

  return (
    <div className="space-y-5" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Building2 className="w-6 h-6 text-blue-400" /> Empresas
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Processo guiado: {ETAPAS.join(' → ')}. Lista só da sua conta.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className={btnPrimary} onClick={() => setShowForm(!showForm)}>
            <Plus className="w-4 h-4" /> Cadastrar empresa
          </button>
        </div>
      </div>

      {erroIA && (
        <div className="bg-[#2a1215] border border-red-500/40 rounded-2xl px-4 py-3 text-sm text-red-100 flex items-center justify-between">
          <span>{erroIA} Seus documentos e dados continuam aqui, legíveis e exportáveis.</span>
          <button onClick={() => setErroIA(null)} className="text-red-200 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}
      {aviso && (
        <div className="bg-[#0e111a] border border-[#1b2030] rounded-2xl px-4 py-3 text-sm text-slate-200 flex items-center justify-between">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-slate-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {showForm && (
        <div className={card}>
          <h2 className="text-lg font-extrabold text-white mb-4">Cadastro completo da empresa</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className={label}>Responsável</label>
              <input className={input} value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} placeholder="Nome de quem responde" /></div>
            <div><label className={label}>Nome da empresa/loja</label>
              <input className={input} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Clara Makeup" /></div>
            <div><label className={label}>Nicho</label>
              <select className={input} value={form.nicho} onChange={(e) => setForm({ ...form, nicho: e.target.value as Nicho })}>
                {Object.entries(NICHO_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div><label className={label}>Como vai usar</label>
              <select className={input} value={form.modo} onChange={(e) => setForm({ ...form, modo: e.target.value as ModoGestao })}>
                <option value="com-agencia">Com a agência cuidando</option>
                <option value="sozinho">Sozinho, plataforma pronta</option>
              </select></div>
            <div><label className={label}>Cidade/bairro</label>
              <input className={input} value={form.cidadeBairro} onChange={(e) => setForm({ ...form, cidadeBairro: e.target.value })} placeholder="Ex.: Recife, Curado IV" /></div>
            <div><label className={label}>WhatsApp de atendimento</label>
              <input className={input} value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="(81) 90000-0000" /></div>
            <div><label className={label}>Instagram</label>
              <input className={input} value={form.instagram} disabled={form.semInstagram}
                onChange={(e) => setForm({ ...form, instagram: e.target.value })} placeholder="@empresa" />
              <label className="flex items-center gap-2 mt-2 text-xs text-slate-400 cursor-pointer">
                <input type="checkbox" checked={form.semInstagram}
                  onChange={(e) => setForm({ ...form, semInstagram: e.target.checked, instagram: '' })} />
                Não tem Instagram
              </label></div>
            <div><label className={label}>Tem site?</label>
              <div className="flex gap-2">
                <button className={btnGhost} onClick={() => setForm({ ...form, temSite: true })}>Tem site</button>
                <button className={btnGhost} onClick={() => setForm({ ...form, temSite: false, site: '' })}>Não tem</button>
              </div>
              {form.temSite === true && (
                <input className={`${input} mt-2`} value={form.site}
                  onChange={(e) => setForm({ ...form, site: e.target.value })} placeholder="endereco-do-site.com.br" />
              )}</div>
            <div className="md:col-span-2"><label className={label}>O que vende</label>
              <input className={input} value={form.oQueVende} onChange={(e) => setForm({ ...form, oQueVende: e.target.value })} placeholder="Produtos ou serviços principais" /></div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {checklist.map((i) => (
              <span key={i.campo} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${i.ok ? 'bg-blue-600/20 border-blue-500/50 text-blue-200' : 'bg-[#0D1834] border-[#243560] text-slate-400'}`}>
                {i.ok && <Check className="w-3 h-3" />}{i.rotulo}
              </span>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-3">
            <button className={btnPrimary} disabled={!formCompleto} onClick={salvarEmpresa}>
              Salvar empresa
            </button>
            {!formCompleto && <span className="text-xs text-slate-400">Complete os dados essenciais para salvar. Nada é inventado.</span>}
          </div>
        </div>
      )}

      <div className={card}>
        <h2 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
          <BellRing className="w-4 h-4 text-blue-400" /> Lembretes de retorno
          {totalLembretes > 0 && (
            <span className="text-[11px] font-extrabold text-blue-100 bg-blue-600/30 border border-blue-500/50 rounded-full px-2 py-0.5">
              {totalLembretes} pendente{totalLembretes === 1 ? '' : 's'}
            </span>
          )}
        </h2>
        <p className="text-xs text-slate-400 mt-1.5">
          Lembrete dentro da plataforma: ele aparece aqui quando você abre a AgencyOS.
          Ainda não envia push nem WhatsApp, e nada é mandado para o cliente.
          Para criar, abra a empresa e use “Novo lembrete de retorno” na ficha dela.
        </p>
        {totalLembretes === 0 && (
          <p className="text-sm text-slate-400 mt-3">Nenhum lembrete pendente. Quando criar um numa empresa, ele aparece aqui.</p>
        )}
        {gruposLembretes.vencidos.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-red-300 mb-2">
              Vencidos ({gruposLembretes.vencidos.length})
            </h3>
            <div className="space-y-2">
              {gruposLembretes.vencidos.map((i) => linhaLembrete(i.lembrete, i.empresaNome, true))}
            </div>
          </div>
        )}
        {gruposLembretes.hoje.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-200 mb-2">
              Hoje ({gruposLembretes.hoje.length})
            </h3>
            <div className="space-y-2">
              {gruposLembretes.hoje.map((i) => linhaLembrete(i.lembrete, i.empresaNome, false))}
            </div>
          </div>
        )}
        {gruposLembretes.proximos.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">
              Próximos ({gruposLembretes.proximos.length})
            </h3>
            <div className="space-y-2">
              {gruposLembretes.proximos.map((i) => linhaLembrete(i.lembrete, i.empresaNome, false))}
            </div>
          </div>
        )}
      </div>

      <div className={card}>
        <h2 className="text-sm font-extrabold text-white uppercase tracking-wider">
          Funil por etapa
        </h2>
        <p className="text-xs text-slate-400 mt-1.5">
          Onde cada empresa da sua conta está no processo. Toque numa empresa para abrir a ficha;
          avançar etapa continua travando quando falta dado essencial.
        </p>
        <div className="mt-4 space-y-3">
          {funil.map((faixa) => (
            <div key={faixa.etapa} className="bg-[#0D1834] border border-[#243560] rounded-2xl px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-white">{faixa.etapa}</span>
                <span className="text-[11px] font-extrabold text-blue-100 bg-blue-600/30 border border-blue-500/50 rounded-full px-2 py-0.5">
                  {faixa.total} empresa{faixa.total === 1 ? '' : 's'}
                </span>
              </div>
              {faixa.empresas.length === 0 ? (
                <p className="text-xs text-slate-500 mt-1.5">Nenhuma empresa nesta etapa.</p>
              ) : (
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {faixa.empresas.map((e) => (
                    <button key={e.id} onClick={() => abrirEmpresa(e.id)}
                      className={`text-left px-3 py-2 rounded-xl border text-sm cursor-pointer transition-colors ${empresa?.id === e.id ? 'bg-[#142C60] border-blue-500/60 text-white' : 'bg-[#0e111a] border-[#243560] text-slate-200 hover:border-blue-500/50'}`}>
                      <span className="font-extrabold">{e.nome}</span>
                      <span className="block text-[11px] text-slate-400">
                        {NICHO_LABEL[e.nicho]} · {e.cidadeBairro}{e.exemplo ? ' · exemplo de prova' : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={card}>
          <h2 className="text-sm font-extrabold text-white uppercase tracking-wider mb-3">Empresas da sua conta</h2>
          {empresas.length === 0 && (
            <p className="text-sm text-slate-400">Nenhuma empresa ainda. Cadastre a primeira para começar o processo.</p>
          )}
          <div className="space-y-2">
            {empresas.map((e) => (
              <button key={e.id} onClick={() => abrirEmpresa(e.id)}
                className={`w-full text-left px-4 py-3 rounded-2xl border transition-colors cursor-pointer ${empresa?.id === e.id ? 'bg-[#142C60] border-blue-500/60' : 'bg-[#0D1834] border-[#243560] hover:border-blue-500/50'}`}>
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-white text-sm">{e.nome}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {NICHO_LABEL[e.nicho]} · {e.cidadeBairro} · etapa {e.etapa}
                  {e.exemplo ? ' · exemplo de prova' : ''}
                </div>
              </button>
            ))}
          </div>
          <div className="mt-5 pt-4 border-t border-[#1b2030]">
            <h3 className="text-xs font-extrabold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-blue-400" /> Indique e ganhe 1%
            </h3>
            <p className="text-xs text-slate-400 mt-2 break-all">{indique.link}</p>
            <p className="text-xs text-slate-400 mt-1">
              Indicados: {indique.indicados} · Pendente: R$ {indique.pendente.toFixed(2)} ·
              Liberado: R$ {indique.liberado.toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Fonte única na LeadsPay, espelho aqui. Conecta no passo do dinheiro.</p>
          </div>
        </div>

        <div id="ficha-empresa" className="lg:col-span-2 space-y-5 scroll-mt-4">
          {!empresa && (
            <div className={card}>
              <p className="text-sm text-slate-400">Selecione uma empresa para ver etapa, documentos e promoções.</p>
            </div>
          )}
          {empresa && (
            <>
              <div className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-black text-white">{empresa.nome}</h2>
                    <p className="text-sm text-slate-400">
                      {NICHO_LABEL[empresa.nicho]} · {empresa.cidadeBairro} · responsável {empresa.responsavel} ·{' '}
                      {empresa.modo === 'com-agencia' ? 'com a agência cuidando' : 'usando sozinho'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Instagram: {empresa.semInstagram ? 'não tem' : empresa.instagram} · Site:{' '}
                      {empresa.temSite ? empresa.site : 'não tem'} · WhatsApp: {empresa.whatsapp}
                    </p>
                  </div>
                  <button className={btnPrimary} onClick={avancar}>
                    Avançar etapa <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-5">
                  {ETAPAS.map((etapa, i) => {
                    const atual = ETAPAS.indexOf(empresa.etapa);
                    return (
                      <span key={etapa} className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border ${
                        i < atual ? 'bg-blue-600/25 border-blue-500/60 text-blue-100'
                        : i === atual ? 'bg-gradient-to-r from-blue-500 to-blue-700 border-blue-400 text-white'
                        : 'bg-[#0D1834] border-[#243560] text-slate-500'}`}>
                        {etapa}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className={card}>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-400" /> Documentos da empresa
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-2 mb-4">
                  <select className={input} value={tipoDocIA} disabled={gerandoIA}
                    onChange={(e) => setTipoDocIA(e.target.value as TipoDocumentoIA)}>
                    <option value="diagnostico">Diagnóstico</option>
                    <option value="relatorio">Relatório</option>
                    <option value="proposta">Proposta</option>
                    <option value="conteudo">Conteúdo</option>
                    <option value="pesquisa">Pesquisa</option>
                  </select>
                  <input className={input} value={objetivoDocIA} disabled={gerandoIA}
                    onChange={(e) => setObjetivoDocIA(e.target.value)}
                    placeholder="Objetivo (opcional): ex.: proposta sem preço, focar no Instagram" />
                  <button className={btnPrimary} disabled={gerandoIA} onClick={gerarDocumentoIA}>
                    <Sparkles className="w-4 h-4" /> {gerandoIA ? 'Gerando com IA…' : 'Gerar com IA e gravar rascunho'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <button className={btnGhost} disabled={gerandoIA} onClick={criarRascunhoManual}>
                    Criar rascunho manual (sem IA)
                  </button>
                  <span className="text-[11px] text-slate-500">
                    A IA usa só o cadastro confirmado. Documento nasce rascunho; aprove antes de usar com o cliente.
                  </span>
                </div>
                {documentos.length === 0 && (
                  <p className="text-sm text-slate-400">
                    Nenhum documento ainda. Relatório, diagnóstico, conteúdo e proposta gerados
                    com IA ficam salvos aqui como rascunho, não só no chat.
                  </p>
                )}
                <div className="space-y-3">
                  {documentos.map((d) => (
                    <div key={d.id} className="bg-[#0D1834] border border-[#243560] rounded-2xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-white text-sm">{d.titulo}</span>
                        <span className="text-[11px] font-bold text-blue-200 bg-blue-600/20 border border-blue-500/40 rounded-full px-2.5 py-1">
                          {DOC_LABEL[d.tipo]} · v{d.versao} · {d.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Autor: {d.autor} · {new Date(d.criadoEm).toLocaleString('pt-BR')}
                        {d.fonte ? ` · Fonte: ${d.fonte}` : ''}
                        {d.provider ? ' · Gerado pelo Will' : ''}
                        {d.auditId ? ` · Auditoria ${d.auditId}` : ''}
                        {d.aprovadoPor ? ` · Aprovado por ${d.aprovadoPor}` : ''}
                      </p>
                      <p className="text-sm text-slate-300 mt-2 whitespace-pre-line line-clamp-4">{d.corpo}</p>
                      <div className="flex gap-2 mt-3">
                        {d.status !== 'aprovado' && (
                          <button className={btnGhost} onClick={() => aprovar(d.id)}>
                            <ShieldCheck className="w-3.5 h-3.5" /> Aprovar
                          </button>
                        )}
                        <button className={btnGhost} onClick={() => baixar(d.id)}>
                          <Download className="w-3.5 h-3.5" /> Baixar cópia
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className={card}>
                <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2 mb-1">
                  <TicketPercent className="w-4 h-4 text-blue-400" /> Promoções e cupons
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Cupom nasce aqui na AgencyOS e vale no checkout da LeadsPay (motor conecta
                  no passo do dinheiro). Ativar desconto pede confirmação de quem responde pelo preço.
                </p>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  <input className={input} placeholder="Código" value={cupomForm.codigo}
                    onChange={(e) => setCupomForm({ ...cupomForm, codigo: e.target.value })} />
                  <input className={input} placeholder="Desconto (10%)" value={cupomForm.desconto}
                    onChange={(e) => setCupomForm({ ...cupomForm, desconto: e.target.value })} />
                  <input className={input} type="date" value={cupomForm.validade}
                    onChange={(e) => setCupomForm({ ...cupomForm, validade: e.target.value })} />
                  <input className={input} placeholder="Limite de usos" inputMode="numeric" value={cupomForm.limiteUsos}
                    onChange={(e) => setCupomForm({ ...cupomForm, limiteUsos: e.target.value })} />
                  <button className={btnPrimary} onClick={salvarCupom}>Criar rascunho</button>
                </div>
                <div className="space-y-2 mt-4">
                  {cupons.length === 0 && <p className="text-sm text-slate-400">Nenhum cupom ainda.</p>}
                  {cupons.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 bg-[#0D1834] border border-[#243560] rounded-2xl px-4 py-3">
                      <div className="text-sm">
                        <span className="font-extrabold text-white">{c.codigo}</span>
                        <span className="text-slate-400"> · {c.desconto}
                          {c.validade ? ` · até ${c.validade}` : ''}
                          {c.limiteUsos ? ` · máx. ${c.limiteUsos} usos` : ''} · {c.status}</span>
                      </div>
                      {c.status !== 'ativo' && confirmandoCupom !== c.id && (
                        <button className={btnGhost} onClick={() => setConfirmandoCupom(c.id)}>Ativar</button>
                      )}
                      {confirmandoCupom === c.id && (
                        <span className="flex items-center gap-2 text-xs text-slate-300">
                          Ativar {c.desconto} com o código {c.codigo}?
                          <button className={btnPrimary} onClick={() => trocarStatusCupom(c.id, 'ativo')}>Confirmar</button>
                          <button className={btnGhost} onClick={() => setConfirmandoCupom(null)}>Cancelar</button>
                        </span>
                      )}
                      {c.status === 'ativo' && (
                        <button className={btnGhost} onClick={() => trocarStatusCupom(c.id, 'pausado')}>Pausar</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className={card}>
                <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2 mb-1">
                  <BellRing className="w-4 h-4 text-blue-400" /> Lembretes de retorno desta empresa
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Lembrete dentro da plataforma, sem push e sem WhatsApp por enquanto.
                  Nada é enviado para o cliente.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-[170px_1fr_auto] gap-2">
                  <div>
                    <label className={label}>Data</label>
                    <input className={input} type="date" value={lembreteForm.data}
                      onChange={(e) => setLembreteForm({ ...lembreteForm, data: e.target.value })} />
                  </div>
                  <div>
                    <label className={label}>O que lembrar</label>
                    <input className={input} value={lembreteForm.nota}
                      onChange={(e) => setLembreteForm({ ...lembreteForm, nota: e.target.value })}
                      placeholder="Ex.: ligar pra Clara" />
                  </div>
                  <div className="flex items-end">
                    <button className={btnPrimary} disabled={!lembreteForm.nota.trim() || !lembreteForm.data}
                      onClick={salvarLembrete}>
                      <Plus className="w-4 h-4" /> Novo lembrete de retorno
                    </button>
                  </div>
                </div>
                <div className="space-y-2 mt-4">
                  {lembretesEmpresa.length === 0 && (
                    <p className="text-sm text-slate-400">Nenhum lembrete pendente para esta empresa.</p>
                  )}
                  {lembretesEmpresa.map((l) => linhaLembrete(l, empresa.nome, l.data < hoje))}
                </div>
              </div>

              <div className={card}>
                <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2 mb-1">
                  <History className="w-4 h-4 text-blue-400" /> Histórico da empresa
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Tudo num lugar só, mais recente primeiro: cadastro, etapas, documentos,
                  cupons, notas e lembretes, com data, hora e quem fez.
                </p>
                <div className="flex flex-col sm:flex-row gap-2 mb-4">
                  <input className={input} value={notaTexto}
                    onChange={(e) => setNotaTexto(e.target.value)}
                    placeholder="Nota manual: ex.: cliente pediu retorno na sexta" />
                  <button className={btnPrimary} disabled={!notaTexto.trim()} onClick={salvarNota}>
                    <Plus className="w-4 h-4" /> Adicionar nota
                  </button>
                </div>
                {historico.length === 0 && (
                  <p className="text-sm text-slate-400">
                    Nenhum registro ainda. O histórico começa a partir de agora, com o que
                    acontecer de verdade nesta empresa — nada do passado é inventado.
                  </p>
                )}
                <ol className="space-y-0">
                  {historico.map((evento, i) => (
                    <li key={evento.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                        {i < historico.length - 1 && <span className="w-px flex-1 bg-[#243560]" />}
                      </div>
                      <div className="pb-4 min-w-0">
                        <p className="text-sm text-slate-200 break-words">
                          <span className="font-extrabold text-white">{EVENTO_LABEL[evento.tipo]}</span>
                          {' — '}{evento.descricao}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {fmtDataHora(evento.criadoEm)}
                          {evento.autor ? ` · ${evento.autor}` : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
