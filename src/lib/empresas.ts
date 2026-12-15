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
  autor: string; // pessoa ou "Muse (pedido de X)"
  fonte?: string;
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

export interface EmpresasStore {
  empresas: Empresa[];
  documentos: DocumentoEmpresa[];
  cupons: Cupom[];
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
      if (parsed && Array.isArray(parsed.empresas)) return parsed as EmpresasStore;
    }
  } catch { /* armazenamento indisponível: começa vazio, sem inventar */ }
  return { empresas: [], documentos: [], cupons: [] };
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

export function criarEmpresa(store: EmpresasStore, agencyId: string, dados: Omit<Empresa, 'id' | 'agencyId' | 'etapa' | 'criadaEm'>): Empresa {
  const empresa: Empresa = {
    ...dados, id: uid(), agencyId, etapa: 'Cadastro', criadaEm: new Date().toISOString(),
  };
  store.empresas.push(empresa);
  return empresa;
}

/** Avança uma etapa. Cadastro→Dados exige checklist completo. */
export function avancarEtapa(empresa: Empresa): { ok: boolean; motivo?: string } {
  const idx = ETAPAS.indexOf(empresa.etapa);
  if (idx >= ETAPAS.length - 1) return { ok: false, motivo: 'Já está na última etapa.' };
  if (empresa.etapa === 'Cadastro' && !cadastroCompleto(empresa)) {
    const faltam = checklistCadastro(empresa).filter((i) => !i.ok).map((i) => i.rotulo);
    return { ok: false, motivo: `Falta preencher: ${faltam.join(', ')}.` };
  }
  empresa.etapa = ETAPAS[idx + 1];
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
export function aprovarDocumento(doc: DocumentoEmpresa, aprovadoPor: string): void {
  doc.status = 'aprovado';
  doc.aprovadoPor = aprovadoPor;
  doc.atualizadoEm = new Date().toISOString();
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
  return cupom;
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
