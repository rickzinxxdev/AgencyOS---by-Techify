import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarDocumentoEmpresa, validarPedidoDocumento, type EmpresaDocumentoDeps } from './empresaDocumento';
import { CopilotError, type AgencyIdentity } from './copilotAuth';

const user: AgencyIdentity = {
  uid: 'uid-rick', ownerUid: 'uid-rick', agencyName: 'Agência Exemplo',
  role: 'owner', modules: [], email: 'rick@example.invalid', displayName: 'Rick',
};

// Empresa de teste, marcada como exemplo. WhatsApp presente no pedido
// de propósito: ele nunca pode chegar ao prompt do modelo.
const pedido = {
  confirm: true,
  tipo: 'diagnostico',
  objetivo: 'Focar no Instagram, sem inventar resultado.',
  empresa: {
    nome: 'Loja Exemplo de Prova', nicho: 'loja', modo: 'com-agencia',
    cidadeBairro: 'Recife, Curado IV', oQueVende: 'Maquiagem e skincare',
    responsavel: 'Responsável Exemplo', instagram: '@loja.exemplo',
    semInstagram: false, temSite: false, site: '', etapa: 'Diagnóstico',
    exemplo: true, whatsapp: '(81) 90000-0000',
  },
};

function deps(over: Partial<EmpresaDocumentoDeps> = {}): EmpresaDocumentoDeps & {
  prompts: { system: string; conversation: { role: string; content: string }[] }[];
  audits: unknown[];
} {
  const prompts: { system: string; conversation: { role: string; content: string }[] }[] = [];
  const audits: unknown[] = [];
  return {
    prompts, audits,
    authenticate: async (authorization) => {
      if (!authorization?.startsWith('Bearer ')) throw new CopilotError(401, 'Entre na sua conta para usar a IA.');
      return user;
    },
    // Stub local: prova o caminho, não a qualidade do modelo real.
    modelAnswer: async (system, conversation) => {
      prompts.push({ system, conversation });
      return { text: '[Exemplo de prova — dado fictício, não usar com cliente]\nDiagnóstico stub da Loja Exemplo de Prova.', provider: 'StubLocal' };
    },
    consumeDailyBudget: async () => {},
    audit: async (entry) => { audits.push(entry); return 'audit-stub-1'; },
    ...over,
  };
}

test('gera rascunho real pelo caminho autenticado, com auditoria e sem WhatsApp no prompt', async () => {
  const d = deps();
  const { documento, auditId } = await gerarDocumentoEmpresa(d, 'Bearer token-de-teste', pedido);
  assert.equal(documento.status, 'rascunho');
  assert.equal(documento.tipo, 'diagnostico');
  assert.equal(documento.titulo, 'Diagnóstico de Loja Exemplo de Prova');
  assert.match(documento.autor, /Will \(pedido de Rick\)/);
  assert.match(documento.corpo, /Exemplo de prova/);
  assert.equal(auditId, 'audit-stub-1');
  assert.equal(d.audits.length, 1);
  assert.equal((d.audits[0] as any).action, 'empresa-documento.gerado');
  assert.equal((d.audits[0] as any).targetId, documento.id);
  const promptInteiro = d.prompts[0].system + d.prompts[0].conversation[0].content;
  assert.match(promptInteiro, /Loja Exemplo de Prova/);
  assert.match(promptInteiro, /Nunca invente número/);
  assert.doesNotMatch(promptInteiro, /90000-0000/);
});

test('sem login não gera nada', async () => {
  const d = deps();
  await assert.rejects(
    gerarDocumentoEmpresa(d, undefined, pedido),
    (e: any) => e instanceof CopilotError && e.status === 401,
  );
  assert.equal(d.prompts.length, 0);
});

test('sem confirm:true não gera (padrão tasks)', async () => {
  const d = deps();
  await assert.rejects(
    gerarDocumentoEmpresa(d, 'Bearer x', { ...pedido, confirm: false }),
    (e: any) => e instanceof CopilotError && e.status === 400,
  );
  assert.equal(d.prompts.length, 0);
});

test('cadastro incompleto ou tipo inválido = 400, sem inventar', () => {
  assert.throws(
    () => validarPedidoDocumento({ ...pedido, empresa: { ...pedido.empresa, oQueVende: '' } }),
    (e: any) => e instanceof CopilotError && e.status === 400 && /o que vende/.test(e.message),
  );
  assert.throws(
    () => validarPedidoDocumento({ ...pedido, tipo: 'nota' }),
    (e: any) => e instanceof CopilotError && e.status === 400,
  );
});

test('IA fora do ar = erro honesto 503, nenhum documento, nenhuma auditoria', async () => {
  const d = deps({
    modelAnswer: async () => {
      throw new CopilotError(503, 'A IA não está respondendo. Configure uma chave GEMINI_API_KEY ou GROQ_API_KEY válida.');
    },
  });
  await assert.rejects(
    gerarDocumentoEmpresa(d, 'Bearer x', pedido),
    (e: any) => e instanceof CopilotError && e.status === 503,
  );
  assert.equal(d.audits.length, 0);
});

test('limite diário estourado bloqueia antes do modelo', async () => {
  const d = deps({
    consumeDailyBudget: async () => { throw new CopilotError(429, 'limite diário'); },
  });
  await assert.rejects(
    gerarDocumentoEmpresa(d, 'Bearer x', pedido),
    (e: any) => e instanceof CopilotError && e.status === 429,
  );
  assert.equal(d.prompts.length, 0);
});

test('proposta não inventa preço: prompt manda deixar a definir', async () => {
  const d = deps();
  await gerarDocumentoEmpresa(d, 'Bearer x', { ...pedido, tipo: 'proposta', objetivo: '' });
  assert.match(d.prompts[0].system, /a definir com o responsável/);
});
