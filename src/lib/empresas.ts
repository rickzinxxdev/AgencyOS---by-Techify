/**
 * Empresa como entidade da AgencyOS (MVP enxuto, 15/12/2026).
 *
 * Regras aprovadas pelo Rick:
 * - Lista de empresas é por conta/agência: ninguém vê a lista do outro.
 * - Processo guiado: Cadastro → Dados → Diagnóstico → Demandas → Entrega
 *   → Cobrança → Resultado. Etapa não avança com dado essencial faltando;
 *   nunca inventar dado para destravar.
 * - Muse escreve dentro da AgencyOS: documentos moram na empresa, com
 *   autor/data/versão/status/aprovação. Sem tokens, tudo continua legível.
 * - Cupons e Indique e ganhe 1% são capacidades conectáveis à LeadsPay:
 *   aqui ficam o registro e a confirmação; o motor de desconto/comissão
 *   é a LeadsPay (próximo passo: dinheiro).
 *
 * Persistência local (localStorage) nesta etapa de prova local. A troca
 * para Firestore exige regras + claims provados entre contas antes de
 * vender para a segunda agência (auditoria, seção 8).
 */

export const ETAPAS = [
  'Cadastro', 'Dados', 'Diagnóstico', 'Demandas', 'Entrega', 'Cobrança', 'Resultado',
] as const;
export type Etapa = (typeof ETAPAS)[number];

export type Nicho = 'loja' | 'restaurante' | 'agencia' | 'outro';
export type ModoGestao = 'sozinho' | 'com-agencia';

export interface Empresa {
  id: string;
  agencyId: string; // conta/agência dona da lista — isolamento
  responsavel: string;
  nome: string;
  nicho: Nicho;
  modo: ModoGestao;
  cidadeBairro: string;
  instagram: string; // '' + semInstagram=true quando não tem
  semInstagram: boolean;
  whatsapp: string;
  temSite: boolean | null; // null = ainda não respondeu
  site: string;
  oQueVende: string;
  etapa: Etapa;
  exemplo?: boolean; // dado de prova, marcado na tela
  criadaEm: string;
}

export type TipoDocumento = 'relatorio' | 'diagnostico' | 'conteudo' | 'proposta' | 'pesquisa' | 'nota';
export type StatusDocumento = 'rascunho' | 'aguardando-aprovacao' | 'aprovado' | 'arquivado';

export interface DocumentoEmpresa {
  id: string;
  agencyId: string;
  companyId: string;
  tipo: TipoDocumento;
  titulo: string;
  corpo: string;
  autor: string; // pessoa, "IA AgencyOS (Gemini, pedido de X)" ou manual sem IA
  fonte?: string;
  provider?: string; // provedor que gerou (Gemini/Groq); ausente = manual
  auditId?: string; // registro em copilotActionAudit no servidor
  versao: number;
  status: StatusDocumento;
  aprovadoPor?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Cupom {
  id: string;
  agencyId: string;
  companyId: string;
  codigo: string;
  desconto: string; // ex.: "10%" ou "R$ 15"
  validade: string;
  limiteUsos: number | null;
  status: 'rascunho' | 'ativo' | 'pausado';
  criadoPor: string;
  criadoEm: string;
}

export interface IndiqueResumo {
  agencyId: string;
  link: string;
  indicados: number;
  pendente: number;
  liberado: number;
}

/**
 * Histórico da empresa num lugar só (29/12/2026): cada evento real que
 * acontece a partir de agora vira uma linha com data/hora e autor.
 * Não inventa passado: empresa antiga sem eventos mostra vazio honesto.
 */
export type TipoEventoEmpresa =
  | 'empresa-criada' | 'etapa-avancou'
  | 'documento-criado' | 'documento-gerado' | 'documento-aprovado'
  | 'cupom-criado' | 'cupom-ativado' | 'cupom-pausado'
  | 'nota' | 'lembrete-criado' | 'lembrete-concluido' | 'lembrete-adiado';

export interface EventoEmpresa {
  id: string;
  agencyId: string;
  companyId: string;
  tipo: TipoEventoEmpresa;
  descricao: string;
  autor?: string;
  criadoEm: string; // ISO
}

/**
 * Lembrete de retorno por empresa (29/12/2026). Nesta etapa é lembrete
 * DENTRO da plataforma: aparece na tela Empresas ao abrir. Sem push e
 * sem WhatsApp — não prometer o que não existe.
 */
export interface LembreteEmpresa {
  id: string;
  agencyId: string;
  companyId: string;
  nota: string; // curta, ex.: "ligar pra Clara"
  data: string; // YYYY-MM-DD (dia local de quem usa)
  status: 'pendente' | 'concluido';
  criadoPor: string;
  criadoEm: string;
  concluidoEm?: string;
}

export interface EmpresasStore {
  empresas: Empresa[];
  documentos: DocumentoEmpresa[];
  cupons: Cupom[];
  eventos?: EventoEmpresa[]; // opcional: store antigo (pré-histórico) continua válido
  lembretes?: LembreteEmpresa[];
}

/** Garante as coleções novas sem quebrar store salvo antes delas. */
export function garantirColecoes(store: EmpresasStore): EmpresasStore {
  if (!Array.isArray(store.eventos)) store.eventos = [];
  if (!Array.isArray(store.lembretes)) store.lembretes = [];
  if (!Array.isArray(store.documentos)) store.documentos = [];
  if (!Array.isArray(store.cupons)) store.cupons = [];
  return store;
}

const KEY = 'agencyos-empresas-v1';

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function carregarStore(): EmpresasStore {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.empresas)) return garantirColecoes(parsed as EmpresasStore);
    }
  } catch { /* armazenamento indisponível: começa vazio, sem inventar */ }
  return { empresas: [], documentos: [], cupons: [], eventos: [], lembretes: [] };
}

export function salvarStore(store: EmpresasStore): void {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* idem */ }
}

/** Isolamento: só empresas da conta/agência informada. */
export function empresasDaConta(store: EmpresasStore, agencyId: string): Empresa[] {
  return store.empresas.filter((e) => e.agencyId === agencyId);
}

export function documentosDaEmpresa(store: EmpresasStore, agencyId: string, companyId: string): DocumentoEmpresa[] {
  return store.documentos.filter((d) => d.agencyId === agencyId && d.companyId === companyId);
}

export function cuponsDaEmpresa(store: EmpresasStore, agencyId: string, companyId: string): Cupom[] {
  return store.cupons.filter((c) => c.agencyId === agencyId && c.companyId === companyId);
}

/** Funil por etapa (29/12/2026): as empresas da conta agrupadas na ordem do processo. */
export interface FaixaFunil { etapa: Etapa; total: number; empresas: Empresa[] }

export function funilDaConta(store: EmpresasStore, agencyId: string): FaixaFunil[] {
  const daConta = empresasDaConta(store, agencyId);
  return ETAPAS.map((etapa) => {
    const empresas = daConta
      .filter((e) => e.etapa === etapa)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return { etapa, total: empresas.length, empresas };
  });
}

/** Registra um evento real no histórico da empresa. */
export function registrarEvento(
  store: EmpresasStore,
  dados: Omit<EventoEmpresa, 'id' | 'criadoEm'> & { criadoEm?: string },
): EventoEmpresa {
  garantirColecoes(store);
  const evento: EventoEmpresa = {
    ...dados, id: uid(), criadoEm: dados.criadoEm || new Date().toISOString(),
  };
  store.eventos!.push(evento);
  return evento;
}

/** Linha do tempo da empresa: mais recente primeiro, isolada por conta. */
export function historicoDaEmpresa(store: EmpresasStore, agencyId: string, companyId: string): EventoEmpresa[] {
  return (store.eventos ?? [])
    .map((evento, indice) => ({ evento, indice }))
    .filter(({ evento }) => evento.agencyId === agencyId && evento.companyId === companyId)
    .sort((a, b) => b.evento.criadoEm.localeCompare(a.evento.criadoEm) || b.indice - a.indice)
    .map(({ evento }) => evento);
}

/** Nota manual da pessoa, direto no histórico da empresa. */
export function adicionarNota(
  store: EmpresasStore, agencyId: string, companyId: string, texto: string, autor: string,
): EventoEmpresa {
  const nota = texto.trim().slice(0, 500);
  if (!nota) throw new Error('Escreva a nota antes de salvar.');
  return registrarEvento(store, {
    agencyId, companyId, tipo: 'nota', descricao: nota, autor,
  });
}

/** Dia local (não UTC) em YYYY-MM-DD — "hoje" é o dia de quem usa, em Brasília. */
export function dataLocalHoje(agora: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}`;
}

export type SituacaoLembrete = 'vencido' | 'hoje' | 'proximo';

/** Classifica pelo dia local. Concluído não entra em lista nenhuma (null). */
export function classificarLembrete(lembrete: LembreteEmpresa, hoje: string): SituacaoLembrete | null {
  if (lembrete.status !== 'pendente') return null;
  if (lembrete.data < hoje) return 'vencido';
  if (lembrete.data === hoje) return 'hoje';
  return 'proximo';
}

export interface LembreteComEmpresa { lembrete: LembreteEmpresa; empresaNome: string }
export interface LembretesDaConta {
  vencidos: LembreteComEmpresa[]; hoje: LembreteComEmpresa[]; proximos: LembreteComEmpresa[];
}

/** Lembretes pendentes da conta, agrupados e em ordem de data. */
export function lembretesDaConta(store: EmpresasStore, agencyId: string, hoje: string): LembretesDaConta {
  const nomes = new Map(empresasDaConta(store, agencyId).map((e) => [e.id, e.nome]));
  const grupos: LembretesDaConta = { vencidos: [], hoje: [], proximos: [] };
  const pendentes = (store.lembretes ?? [])
    .filter((l) => l.agencyId === agencyId && l.status === 'pendente')
    .sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm));
  for (const lembrete of pendentes) {
    const item = { lembrete, empresaNome: nomes.get(lembrete.companyId) || 'Empresa removida' };
    const situacao = classificarLembrete(lembrete, hoje);
    if (situacao === 'vencido') grupos.vencidos.push(item);
    else if (situacao === 'hoje') grupos.hoje.push(item);
    else if (situacao === 'proximo') grupos.proximos.push(item);
  }
  return grupos;
}

export function lembretesDaEmpresa(store: EmpresasStore, agencyId: string, companyId: string): LembreteEmpresa[] {
  return (store.lembretes ?? [])
    .filter((l) => l.agencyId === agencyId && l.companyId === companyId && l.status === 'pendente')
    .sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm));
}

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

export function criarLembrete(
  store: EmpresasStore,
  dados: Omit<LembreteEmpresa, 'id' | 'status' | 'criadoEm' | 'concluidoEm'>,
): LembreteEmpresa {
  const nota = dados.nota.trim().slice(0, 120);
  if (!nota) throw new Error('Escreva o que lembrar (ex.: ligar pra Clara).');
  if (!DATA_RE.test(dados.data)) throw new Error('Escolha a data do lembrete.');
  garantirColecoes(store);
  const lembrete: LembreteEmpresa = {
    ...dados, nota, id: uid(), status: 'pendente', criadoEm: new Date().toISOString(),
  };
  store.lembretes!.push(lembrete);
  registrarEvento(store, {
    agencyId: lembrete.agencyId, companyId: lembrete.companyId, tipo: 'lembrete-criado',
    descricao: `Lembrete criado para ${lembrete.data.split('-').reverse().join('/')}: ${nota}`,
    autor: lembrete.criadoPor,
  });
  return lembrete;
}

/** Concluir tira da lista de pendentes e fica no histórico. */
export function concluirLembrete(store: EmpresasStore, lembrete: LembreteEmpresa, autor: string): void {
  if (lembrete.status === 'concluido') return;
  lembrete.status = 'concluido';
  lembrete.concluidoEm = new Date().toISOString();
  registrarEvento(store, {
    agencyId: lembrete.agencyId, companyId: lembrete.companyId, tipo: 'lembrete-concluido',
    descricao: `Lembrete concluído: ${lembrete.nota}`, autor,
  });
}

/** Adiar muda a data (continua pendente) e fica no histórico. */
export function adiarLembrete(
  store: EmpresasStore, lembrete: LembreteEmpresa, novaData: string, autor: string,
): void {
  if (!DATA_RE.test(novaData)) throw new Error('Escolha a nova data do lembrete.');
  lembrete.data = novaData;
  lembrete.status = 'pendente';
  lembrete.concluidoEm = undefined;
  registrarEvento(store, {
    agencyId: lembrete.agencyId, companyId: lembrete.companyId, tipo: 'lembrete-adiado',
    descricao: `Lembrete adiado para ${novaData.split('-').reverse().join('/')}: ${lembrete.nota}`,
    autor,
  });
}

/** Soma dias a um YYYY-MM-DD sem depender de fuso. */
export function somarDias(data: string, dias: number): string {
  const [ano, mes, dia] = data.split('-').map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return d.toISOString().slice(0, 10);
}

export interface ItemChecklist { campo: string; ok: boolean; rotulo: string }

/** Checklist de completude do cadastro. Essencial faltando trava a etapa. */
export function checklistCadastro(e: Partial<Empresa>): ItemChecklist[] {
  return [
    { campo: 'responsavel', rotulo: 'Responsável', ok: !!e.responsavel?.trim() },
    { campo: 'nome', rotulo: 'Nome da empresa/loja', ok: !!e.nome?.trim() },
    { campo: 'nicho', rotulo: 'Nicho', ok: !!e.nicho },
    { campo: 'cidadeBairro', rotulo: 'Cidade/bairro', ok: !!e.cidadeBairro?.trim() },
    { campo: 'instagram', rotulo: 'Instagram (ou declarar que não tem)', ok: !!e.instagram?.trim() || e.semInstagram === true },
    { campo: 'whatsapp', rotulo: 'WhatsApp de atendimento', ok: !!e.whatsapp?.trim() },
    { campo: 'temSite', rotulo: 'Tem site ou não tem', ok: e.temSite === true ? !!e.site?.trim() : e.temSite === false },
    { campo: 'oQueVende', rotulo: 'O que vende', ok: !!e.oQueVende?.trim() },
  ];
}

export function cadastroCompleto(e: Partial<Empresa>): boolean {
  return checklistCadastro(e).every((i) => i.ok);
}

export function criarEmpresa(
  store: EmpresasStore, agencyId: string,
  dados: Omit<Empresa, 'id' | 'agencyId' | 'etapa' | 'criadaEm'>,
  autor?: string,
): Empresa {
  const empresa: Empresa = {
    ...dados, id: uid(), agencyId, etapa: 'Cadastro', criadaEm: new Date().toISOString(),
  };
  store.empresas.push(empresa);
  registrarEvento(store, {
    agencyId, companyId: empresa.id, tipo: 'empresa-criada',
    descricao: `Empresa ${empresa.nome} cadastrada na etapa Cadastro.`,
    autor: autor || dados.responsavel, criadoEm: empresa.criadaEm,
  });
  return empresa;
}

/**
 * Avança uma etapa. Cadastro→Dados exige checklist completo.
 * Com store+autor, o avanço entra no histórico da empresa.
 */
export function avancarEtapa(
  empresa: Empresa, store?: EmpresasStore, autor?: string,
): { ok: boolean; motivo?: string } {
  const idx = ETAPAS.indexOf(empresa.etapa);
  if (idx >= ETAPAS.length - 1) return { ok: false, motivo: 'Já está na última etapa.' };
  if (empresa.etapa === 'Cadastro' && !cadastroCompleto(empresa)) {
    const faltam = checklistCadastro(empresa).filter((i) => !i.ok).map((i) => i.rotulo);
    return { ok: false, motivo: `Falta preencher: ${faltam.join(', ')}.` };
  }
  const de = empresa.etapa;
  empresa.etapa = ETAPAS[idx + 1];
  if (store) {
    registrarEvento(store, {
      agencyId: empresa.agencyId, companyId: empresa.id, tipo: 'etapa-avancou',
      descricao: `Etapa avançou: ${de} → ${empresa.etapa}.`, autor,
    });
  }
  return { ok: true };
}

/** Muse (ou pessoa) grava documento na empresa. Nasce rascunho, versão 1. */
export function criarDocumento(
  store: EmpresasStore,
  dados: Omit<DocumentoEmpresa, 'id' | 'versao' | 'status' | 'criadoEm' | 'atualizadoEm'>,
): DocumentoEmpresa {
  const agora = new Date().toISOString();
  const doc: DocumentoEmpresa = {
    ...dados, id: uid(), versao: 1, status: 'rascunho', criadoEm: agora, atualizadoEm: agora,
  };
  store.documentos.push(doc);
  registrarEvento(store, {
    agencyId: doc.agencyId, companyId: doc.companyId,
    tipo: doc.provider ? 'documento-gerado' : 'documento-criado',
    descricao: doc.provider
      ? `Documento gerado com IA (${doc.provider}) e gravado como rascunho: ${doc.titulo}`
      : `Documento criado como rascunho: ${doc.titulo}`,
    autor: doc.autor, criadoEm: agora,
  });
  return doc;
}

export type TipoDocumentoIA = Exclude<TipoDocumento, 'nota'>;

/**
 * Payload da geração real (POST /api/copilot/empresa-documento).
 * Só dado confirmado do cadastro; WhatsApp nunca vai para o modelo.
 * confirm:true = clique humano explícito em "gerar e gravar rascunho".
 */
export function payloadEmpresaDocumento(empresa: Empresa, tipo: TipoDocumentoIA, objetivo: string) {
  return {
    confirm: true as const,
    tipo,
    objetivo: objetivo.trim().slice(0, 1000),
    empresa: {
      nome: empresa.nome,
      nicho: empresa.nicho,
      modo: empresa.modo,
      cidadeBairro: empresa.cidadeBairro,
      oQueVende: empresa.oQueVende,
      responsavel: empresa.responsavel,
      instagram: empresa.instagram,
      semInstagram: empresa.semInstagram,
      temSite: empresa.temSite,
      site: empresa.site,
      etapa: empresa.etapa,
      exemplo: empresa.exemplo === true,
    },
  };
}

export interface DocumentoGeradoIA {
  id: string;
  tipo: TipoDocumentoIA;
  titulo: string;
  corpo: string;
  autor: string;
  fonte: string;
  provider: string;
  status: 'rascunho';
  criadoEm: string;
}

/**
 * Grava na empresa o documento que a IA gerou no servidor.
 * Valida a forma antes de gravar e força status rascunho: aprovação
 * continua humana (aprovarDocumento), nunca automática.
 */
export function registrarDocumentoGerado(
  store: EmpresasStore,
  agencyId: string,
  companyId: string,
  gerado: DocumentoGeradoIA,
  auditId?: string,
): DocumentoEmpresa {
  if (!gerado || typeof gerado.corpo !== 'string' || !gerado.corpo.trim()
    || typeof gerado.titulo !== 'string' || !gerado.titulo.trim()
    || !['diagnostico', 'relatorio', 'proposta', 'conteudo', 'pesquisa'].includes(gerado.tipo)) {
    throw new Error('A IA devolveu um documento inválido; nada foi gravado.');
  }
  const doc = criarDocumento(store, {
    agencyId,
    companyId,
    tipo: gerado.tipo,
    titulo: gerado.titulo.slice(0, 160),
    corpo: gerado.corpo,
    autor: gerado.autor || 'IA AgencyOS',
    fonte: gerado.fonte || 'Cadastro confirmado na AgencyOS',
    provider: gerado.provider || undefined,
    auditId: auditId || undefined,
  });
  doc.status = 'rascunho';
  return doc;
}

export function novaVersaoDocumento(doc: DocumentoEmpresa, corpo: string): void {
  doc.corpo = corpo;
  doc.versao += 1;
  doc.status = 'rascunho';
  doc.aprovadoPor = undefined;
  doc.atualizadoEm = new Date().toISOString();
}

/** Aprovação é humana e registrada. Muse nunca aprova o próprio documento. */
export function aprovarDocumento(doc: DocumentoEmpresa, aprovadoPor: string, store?: EmpresasStore): void {
  doc.status = 'aprovado';
  doc.aprovadoPor = aprovadoPor;
  doc.atualizadoEm = new Date().toISOString();
  if (store) {
    registrarEvento(store, {
      agencyId: doc.agencyId, companyId: doc.companyId, tipo: 'documento-aprovado',
      descricao: `Documento aprovado: ${doc.titulo}`, autor: aprovadoPor,
      criadoEm: doc.atualizadoEm,
    });
  }
}

export function exportarDocumentoMarkdown(doc: DocumentoEmpresa, empresaNome: string): string {
  return [
    `# ${doc.titulo}`,
    '',
    `- Empresa: ${empresaNome}`,
    `- Tipo: ${doc.tipo}`,
    `- Autor: ${doc.autor}`,
    `- Versão: ${doc.versao} · Status: ${doc.status}`,
    doc.fonte ? `- Fonte: ${doc.fonte}` : '',
    doc.provider ? `- Gerado por: ${doc.provider}` : '',
    doc.auditId ? `- Auditoria: ${doc.auditId}` : '',
    `- Criado em: ${doc.criadoEm}`,
    '',
    doc.corpo,
    '',
  ].filter(Boolean).join('\n');
}

/** Cupom nasce rascunho; ativar é consequente e exige confirmação de quem responde pelo preço. */
export function criarCupom(
  store: EmpresasStore,
  dados: Omit<Cupom, 'id' | 'status' | 'criadoEm'>,
): Cupom {
  const cupom: Cupom = { ...dados, id: uid(), status: 'rascunho', criadoEm: new Date().toISOString() };
  store.cupons.push(cupom);
  registrarEvento(store, {
    agencyId: cupom.agencyId, companyId: cupom.companyId, tipo: 'cupom-criado',
    descricao: `Cupom ${cupom.codigo} (${cupom.desconto}) criado como rascunho.`,
    autor: cupom.criadoPor, criadoEm: cupom.criadoEm,
  });
  return cupom;
}

/** Ativar/pausar cupom, com registro no histórico da empresa. */
export function mudarStatusCupom(
  store: EmpresasStore, cupom: Cupom, status: 'ativo' | 'pausado', autor: string,
): void {
  if (cupom.status === status) return;
  cupom.status = status;
  registrarEvento(store, {
    agencyId: cupom.agencyId, companyId: cupom.companyId,
    tipo: status === 'ativo' ? 'cupom-ativado' : 'cupom-pausado',
    descricao: status === 'ativo'
      ? `Cupom ${cupom.codigo} (${cupom.desconto}) ativado.`
      : `Cupom ${cupom.codigo} pausado.`,
    autor,
  });
}

/** Indique e ganhe 1%: fonte única será a LeadsPay; aqui, link da conta e números honestos (zero até conectar). */
export function indiqueDaConta(agencyId: string): IndiqueResumo {
  return {
    agencyId,
    link: `https://leadspay.com.br/indique/${agencyId.slice(0, 12)}`,
    indicados: 0,
    pendente: 0,
    liberado: 0,
  };
}
