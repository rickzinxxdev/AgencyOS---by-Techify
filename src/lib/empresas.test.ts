import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aprovarDocumento, criarEmpresa, documentosDaEmpresa, empresasDaConta,
  exportarDocumentoMarkdown, payloadEmpresaDocumento, registrarDocumentoGerado,
  type EmpresasStore,
} from './empresas';

function storeComEmpresaExemplo(): { store: EmpresasStore; empresaId: string } {
  const store: EmpresasStore = { empresas: [], documentos: [], cupons: [] };
  const empresa = criarEmpresa(store, 'agencia-rick', {
    responsavel: 'Responsável Exemplo', nome: 'Loja Exemplo de Prova',
    nicho: 'loja', modo: 'com-agencia', cidadeBairro: 'Recife, Curado IV',
    instagram: '@loja.exemplo', semInstagram: false, whatsapp: '(81) 90000-0000',
    temSite: false, site: '', oQueVende: 'Maquiagem e skincare', exemplo: true,
  });
  return { store, empresaId: empresa.id };
}

test('payload da IA leva só cadastro confirmado, sem WhatsApp, com confirm', () => {
  const { store } = storeComEmpresaExemplo();
  const payload = payloadEmpresaDocumento(store.empresas[0], 'proposta', '  sem preço  ');
  assert.equal(payload.confirm, true);
  assert.equal(payload.tipo, 'proposta');
  assert.equal(payload.objetivo, 'sem preço');
  assert.equal(payload.empresa.nome, 'Loja Exemplo de Prova');
  assert.equal(payload.empresa.exemplo, true);
  assert.ok(!('whatsapp' in payload.empresa));
  assert.ok(!JSON.stringify(payload).includes('90000-0000'));
});

test('documento gerado entra como rascunho com autor/fonte/provider/auditoria; aprovar e exportar seguem funcionando', () => {
  const { store, empresaId } = storeComEmpresaExemplo();
  const doc = registrarDocumentoGerado(store, 'agencia-rick', empresaId, {
    id: 'doc-servidor-1', tipo: 'diagnostico',
    titulo: 'Diagnóstico de Loja Exemplo de Prova',
    corpo: '[Exemplo de prova]\nCorpo gerado (stub no teste).',
    autor: 'IA AgencyOS (StubLocal, pedido de Rick)',
    fonte: 'Cadastro confirmado na AgencyOS',
    provider: 'StubLocal', status: 'rascunho', criadoEm: new Date().toISOString(),
  }, 'audit-stub-1');
  assert.equal(doc.status, 'rascunho');
  assert.equal(doc.provider, 'StubLocal');
  assert.equal(doc.auditId, 'audit-stub-1');
  assert.equal(documentosDaEmpresa(store, 'agencia-rick', empresaId).length, 1);
  // Isolamento por conta continua valendo.
  assert.equal(documentosDaEmpresa(store, 'outra-agencia', empresaId).length, 0);
  assert.equal(empresasDaConta(store, 'outra-agencia').length, 0);

  aprovarDocumento(doc, 'Rick');
  assert.equal(doc.status, 'aprovado');
  assert.equal(doc.aprovadoPor, 'Rick');
  const md = exportarDocumentoMarkdown(doc, 'Loja Exemplo de Prova');
  assert.match(md, /# Diagnóstico de Loja Exemplo de Prova/);
  assert.match(md, /Gerado por: StubLocal/);
  assert.match(md, /Auditoria: audit-stub-1/);
  assert.match(md, /Status: aprovado/);
});

test('resposta inválida da IA não grava nada', () => {
  const { store, empresaId } = storeComEmpresaExemplo();
  assert.throws(
    () => registrarDocumentoGerado(store, 'agencia-rick', empresaId, {
      id: 'x', tipo: 'diagnostico', titulo: 'T', corpo: '   ',
      autor: 'IA', fonte: 'F', provider: 'StubLocal',
      status: 'rascunho', criadoEm: new Date().toISOString(),
    }),
    /nada foi gravado/,
  );
  assert.equal(store.documentos.length, 0);
});
