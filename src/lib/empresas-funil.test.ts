import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ETAPAS, adicionarNota, adiarLembrete, aprovarDocumento, avancarEtapa,
  classificarLembrete, concluirLembrete, criarCupom, criarEmpresa,
  criarLembrete, dataLocalHoje, funilDaConta, historicoDaEmpresa,
  lembretesDaConta, lembretesDaEmpresa, mudarStatusCupom,
  registrarDocumentoGerado, somarDias, type EmpresasStore,
} from './empresas';

const dadosExemplo = (nome: string) => ({
  responsavel: 'Responsável Exemplo', nome,
  nicho: 'loja' as const, modo: 'com-agencia' as const,
  cidadeBairro: 'Recife, Curado IV', instagram: '@loja.exemplo',
  semInstagram: false, whatsapp: '(81) 90000-0000',
  temSite: false, site: '', oQueVende: 'Maquiagem e skincare', exemplo: true,
});

function storeVazio(): EmpresasStore {
  return { empresas: [], documentos: [], cupons: [], eventos: [], lembretes: [] };
}

test('funil agrupa por etapa na ordem do processo, com contagem, isolado por conta', () => {
  const store = storeVazio();
  const a = criarEmpresa(store, 'agencia-rick', dadosExemplo('Loja Exemplo A'), 'Rick');
  const b = criarEmpresa(store, 'agencia-rick', dadosExemplo('Loja Exemplo B'), 'Rick');
  criarEmpresa(store, 'outra-agencia', dadosExemplo('Loja de Outra Conta'), 'Outra');
  assert.equal(avancarEtapa(a, store, 'Rick').ok, true); // Cadastro -> Dados
  assert.equal(avancarEtapa(a, store, 'Rick').ok, true); // Dados -> Diagnóstico
  b.etapa = 'Cadastro';

  const funil = funilDaConta(store, 'agencia-rick');
  assert.deepEqual(funil.map((f) => f.etapa), [...ETAPAS]);
  const porEtapa = Object.fromEntries(funil.map((f) => [f.etapa, f]));
  assert.equal(porEtapa['Cadastro'].total, 1);
  assert.equal(porEtapa['Cadastro'].empresas[0].nome, 'Loja Exemplo B');
  assert.equal(porEtapa['Diagnóstico'].total, 1);
  assert.equal(porEtapa['Diagnóstico'].empresas[0].id, a.id);
  assert.equal(porEtapa['Resultado'].total, 0);
  assert.equal(funil.reduce((s, f) => s + f.total, 0), 2); // outra conta não entra
});

test('avançar etapa continua travando sem checklist e não registra evento falso', () => {
  const store = storeVazio();
  const incompleta = criarEmpresa(store, 'agencia-rick', {
    ...dadosExemplo('Loja Incompleta Exemplo'), whatsapp: '', oQueVende: '',
  }, 'Rick');
  const antes = historicoDaEmpresa(store, 'agencia-rick', incompleta.id).length;
  const r = avancarEtapa(incompleta, store, 'Rick');
  assert.equal(r.ok, false);
  assert.match(r.motivo || '', /WhatsApp/);
  assert.equal(incompleta.etapa, 'Cadastro');
  assert.equal(historicoDaEmpresa(store, 'agencia-rick', incompleta.id).length, antes);
});

test('histórico registra os eventos reais na ordem, mais recente primeiro, com autor', () => {
  const store = storeVazio();
  const empresa = criarEmpresa(store, 'agencia-rick', dadosExemplo('Loja Exemplo'), 'Rick');
  avancarEtapa(empresa, store, 'Rick');
  const doc = registrarDocumentoGerado(store, 'agencia-rick', empresa.id, {
    id: 'doc-1', tipo: 'diagnostico', titulo: 'Diagnóstico de Loja Exemplo',
    corpo: 'Corpo de exemplo.', autor: 'IA AgencyOS (StubLocal, pedido de Rick)',
    fonte: 'Cadastro confirmado na AgencyOS', provider: 'StubLocal',
    status: 'rascunho', criadoEm: new Date().toISOString(),
  });
  aprovarDocumento(doc, 'Rick', store);
  const cupom = criarCupom(store, {
    agencyId: 'agencia-rick', companyId: empresa.id, codigo: 'EXEMPLO10',
    desconto: '10%', validade: '', limiteUsos: null, criadoPor: 'Rick',
  });
  mudarStatusCupom(store, cupom, 'ativo', 'Rick');
  mudarStatusCupom(store, cupom, 'pausado', 'Rick');
  adicionarNota(store, 'agencia-rick', empresa.id, 'Cliente pediu retorno na sexta (exemplo).', 'Rick');
  const lembrete = criarLembrete(store, {
    agencyId: 'agencia-rick', companyId: empresa.id,
    nota: 'ligar pra Clara (exemplo)', data: '2026-12-30', criadoPor: 'Rick',
  });
  concluirLembrete(store, lembrete, 'Rick');

  const historico = historicoDaEmpresa(store, 'agencia-rick', empresa.id);
  assert.deepEqual(historico.map((e) => e.tipo), [
    'lembrete-concluido', 'lembrete-criado', 'nota', 'cupom-pausado',
    'cupom-ativado', 'cupom-criado', 'documento-aprovado', 'documento-gerado',
    'etapa-avancou', 'empresa-criada',
  ]);
  assert.ok(historico.every((e) => e.criadoEm && e.descricao));
  assert.equal(historico.find((e) => e.tipo === 'nota')?.autor, 'Rick');
  // Isolamento: outra conta não vê o histórico.
  assert.equal(historicoDaEmpresa(store, 'outra-agencia', empresa.id).length, 0);
});

test('empresa antiga sem eventos mostra histórico vazio, sem passado inventado', () => {
  const store: EmpresasStore = {
    empresas: [{
      id: 'antiga', agencyId: 'agencia-rick', etapa: 'Entrega',
      criadaEm: '2026-12-01T12:00:00.000Z', ...dadosExemplo('Loja Antiga Exemplo'),
    }],
    documentos: [], cupons: [], // store de antes do histórico: sem eventos/lembretes
  };
  assert.deepEqual(historicoDaEmpresa(store, 'agencia-rick', 'antiga'), []);
  assert.deepEqual(lembretesDaConta(store, 'agencia-rick', '2026-12-29'),
    { vencidos: [], hoje: [], proximos: [] });
  // E o funil continua funcionando com o store antigo.
  assert.equal(funilDaConta(store, 'agencia-rick').find((f) => f.etapa === 'Entrega')?.total, 1);
});

test('lembrete vencido/hoje/próximo classifica pelo dia local; concluir sai da lista', () => {
  const store = storeVazio();
  const empresa = criarEmpresa(store, 'agencia-rick', dadosExemplo('Loja Exemplo'), 'Rick');
  const hoje = '2026-12-29';
  const vencido = criarLembrete(store, {
    agencyId: 'agencia-rick', companyId: empresa.id,
    nota: 'retorno vencido (exemplo)', data: '2026-12-28', criadoPor: 'Rick',
  });
  const deHoje = criarLembrete(store, {
    agencyId: 'agencia-rick', companyId: empresa.id,
    nota: 'ligar pra Clara (exemplo)', data: hoje, criadoPor: 'Rick',
  });
  criarLembrete(store, {
    agencyId: 'agencia-rick', companyId: empresa.id,
    nota: 'retorno próximo (exemplo)', data: '2027-01-05', criadoPor: 'Rick',
  });
  criarLembrete(store, {
    agencyId: 'outra-agencia', companyId: empresa.id,
    nota: 'de outra conta', data: hoje, criadoPor: 'Outra',
  });

  assert.equal(classificarLembrete(vencido, hoje), 'vencido');
  assert.equal(classificarLembrete(deHoje, hoje), 'hoje');

  let grupos = lembretesDaConta(store, 'agencia-rick', hoje);
  assert.deepEqual(grupos.vencidos.map((i) => i.lembrete.nota), ['retorno vencido (exemplo)']);
  assert.deepEqual(grupos.hoje.map((i) => i.lembrete.nota), ['ligar pra Clara (exemplo)']);
  assert.equal(grupos.hoje[0].empresaNome, 'Loja Exemplo');
  assert.equal(grupos.proximos.length, 1);

  concluirLembrete(store, deHoje, 'Rick');
  grupos = lembretesDaConta(store, 'agencia-rick', hoje);
  assert.equal(grupos.hoje.length, 0);
  assert.equal(classificarLembrete(deHoje, hoje), null);
  assert.equal(lembretesDaEmpresa(store, 'agencia-rick', empresa.id).length, 2);

  // Adiar o vencido para amanhã move para próximos e registra no histórico.
  adiarLembrete(store, vencido, somarDias(hoje, 1), 'Rick');
  grupos = lembretesDaConta(store, 'agencia-rick', hoje);
  assert.equal(grupos.vencidos.length, 0);
  assert.equal(grupos.proximos[0].lembrete.data, '2026-12-30');
  const tipos = historicoDaEmpresa(store, 'agencia-rick', empresa.id).map((e) => e.tipo);
  assert.ok(tipos.includes('lembrete-adiado') && tipos.includes('lembrete-concluido'));
});

test('lembrete sem nota ou sem data não grava; dataLocalHoje usa o dia local', () => {
  const store = storeVazio();
  const empresa = criarEmpresa(store, 'agencia-rick', dadosExemplo('Loja Exemplo'), 'Rick');
  assert.throws(() => criarLembrete(store, {
    agencyId: 'agencia-rick', companyId: empresa.id, nota: '  ',
    data: '2026-12-30', criadoPor: 'Rick',
  }), /o que lembrar/);
  assert.throws(() => criarLembrete(store, {
    agencyId: 'agencia-rick', companyId: empresa.id, nota: 'ligar',
    data: '', criadoPor: 'Rick',
  }), /data/);
  assert.equal(store.lembretes?.length, 0);
  // 23h30 local continua sendo o mesmo dia local, não o dia UTC seguinte.
  assert.equal(dataLocalHoje(new Date(2026, 11, 29, 23, 30)), '2026-12-29');
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
});
