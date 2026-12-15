import React, { useMemo, useState } from 'react';
import {
  Building2, Check, ChevronRight, Download, FileText, Gift, Plus,
  ShieldCheck, Sparkles, TicketPercent, X,
} from 'lucide-react';
import {
  ETAPAS, Empresa, EmpresasStore, Nicho, ModoGestao, TipoDocumento,
  aprovarDocumento, avancarEtapa, cadastroCompleto, carregarStore,
  checklistCadastro, criarCupom, criarDocumento, criarEmpresa,
  cuponsDaEmpresa, documentosDaEmpresa, empresasDaConta,
  exportarDocumentoMarkdown, indiqueDaConta, salvarStore,
} from '../lib/empresas';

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

export const EmpresasProcessoView: React.FC<Props> = ({ agencyId, userName }) => {
  const [store, setStore] = useState<EmpresasStore>(() => carregarStore());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [semTokens, setSemTokens] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmandoCupom, setConfirmandoCupom] = useState<string | null>(null);

  const empresas = useMemo(() => empresasDaConta(store, agencyId), [store, agencyId]);
  const empresa = empresas.find((e) => e.id === selectedId) || null;
  const documentos = empresa ? documentosDaEmpresa(store, agencyId, empresa.id) : [];
  const cupons = empresa ? cuponsDaEmpresa(store, agencyId, empresa.id) : [];
  const indique = indiqueDaConta(agencyId);

  const persist = (next: EmpresasStore) => { salvarStore(next); setStore({ ...next }); };

  const [form, setForm] = useState({
    responsavel: '', nome: '', nicho: 'loja' as Nicho, modo: 'com-agencia' as ModoGestao,
    cidadeBairro: '', instagram: '', semInstagram: false, whatsapp: '',
    temSite: null as boolean | null, site: '', oQueVende: '',
  });
  const checklist = checklistCadastro(form);
  const formCompleto = cadastroCompleto(form);

  const salvarEmpresa = () => {
    const next = { ...store, empresas: [...store.empresas] };
    const criada = criarEmpresa(next, agencyId, form);
    persist(next);
    setSelectedId(criada.id);
    setShowForm(false);
    setAviso(`Empresa ${criada.nome} cadastrada na etapa Cadastro.`);
  };

  const avancar = () => {
    if (!empresa) return;
    const next = { ...store, empresas: store.empresas.map((e) => ({ ...e })) };
    const alvo = next.empresas.find((e) => e.id === empresa.id)!;
    const r = avancarEtapa(alvo);
    if (!r.ok) { setAviso(r.motivo || 'Não deu para avançar.'); return; }
    persist(next);
    setAviso(`${alvo.nome} avançou para ${alvo.etapa}.`);
  };

  const claudeGeraDocumento = () => {
    if (!empresa || semTokens) return;
    const next = { ...store, documentos: [...store.documentos] };
    criarDocumento(next, {
      agencyId, companyId: empresa.id, tipo: 'diagnostico',
      titulo: `Diagnóstico de ${empresa.nome}`,
      corpo: `Diagnóstico gerado a partir do cadastro confirmado de ${empresa.nome} (${NICHO_LABEL[empresa.nicho]}, ${empresa.cidadeBairro}).\n\nO que vende: ${empresa.oQueVende}\nInstagram: ${empresa.semInstagram ? 'não tem' : empresa.instagram}\nSite: ${empresa.temSite ? empresa.site : 'não tem'}\n\nPróximos passos ficam registrados aqui na AgencyOS, para aprovar antes de executar.`,
      autor: `Muse (pedido de ${userName})`,
      fonte: 'Cadastro confirmado na AgencyOS',
    });
    persist(next);
    setAviso('Muse gravou o documento aqui na AgencyOS. A cópia do chat vem da plataforma.');
  };

  const aprovar = (docId: string) => {
    const next = { ...store, documentos: store.documentos.map((d) => ({ ...d })) };
    const doc = next.documentos.find((d) => d.id === docId);
    if (doc) aprovarDocumento(doc, userName);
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
    const next = { ...store, cupons: [...store.cupons] };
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

  const mudarStatusCupom = (id: string, status: 'ativo' | 'pausado') => {
    const next = { ...store, cupons: store.cupons.map((c) => ({ ...c })) };
    const c = next.cupons.find((x) => x.id === id);
    if (c) c.status = status;
    persist(next);
    setConfirmandoCupom(null);
  };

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
          <button className={btnGhost} onClick={() => setSemTokens(!semTokens)}>
            {semTokens ? 'Voltar créditos de IA' : 'Simular sem tokens'}
          </button>
          <button className={btnPrimary} onClick={() => setShowForm(!showForm)}>
            <Plus className="w-4 h-4" /> Cadastrar empresa
          </button>
        </div>
      </div>

      {semTokens && (
        <div className="bg-[#0D1834] border border-[#243560] rounded-2xl px-4 py-3 text-sm text-blue-100">
          Créditos de IA acabaram. Seus documentos e dados continuam aqui, legíveis e
          exportáveis. Recarregue para gerar novos com o Muse.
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={card}>
          <h2 className="text-sm font-extrabold text-white uppercase tracking-wider mb-3">Empresas da sua conta</h2>
          {empresas.length === 0 && (
            <p className="text-sm text-slate-400">Nenhuma empresa ainda. Cadastre a primeira para começar o processo.</p>
          )}
          <div className="space-y-2">
            {empresas.map((e) => (
              <button key={e.id} onClick={() => setSelectedId(e.id)}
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

        <div className="lg:col-span-2 space-y-5">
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
                  <button className={btnPrimary} disabled={semTokens} onClick={claudeGeraDocumento}>
                    <Sparkles className="w-4 h-4" /> Muse gera e grava aqui
                  </button>
                </div>
                {documentos.length === 0 && (
                  <p className="text-sm text-slate-400">
                    Nenhum documento ainda. Relatório, diagnóstico, conteúdo e proposta que o
                    Muse fizer ficam salvos aqui, não só no chat.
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
                          <button className={btnPrimary} onClick={() => mudarStatusCupom(c.id, 'ativo')}>Confirmar</button>
                          <button className={btnGhost} onClick={() => setConfirmandoCupom(null)}>Cancelar</button>
                        </span>
                      )}
                      {c.status === 'ativo' && (
                        <button className={btnGhost} onClick={() => mudarStatusCupom(c.id, 'pausado')}>Pausar</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
