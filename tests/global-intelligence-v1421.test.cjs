const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const GIL_URL = pathToFileURL(path.join(ROOT, 'cloudflare/diario-screeners/global-intelligence-layer-v1421.mjs')).href;

let gilMod;

test.before(async () => {
  gilMod = await import(GIL_URL);
});

test('GIL-1: Todas as IAs do Conselho acessam a internet diretamente preservando sua especialidade', async () => {
  const adaptador = {
    id: 'mock_all',
    nome: 'Mock Global',
    custoEstimadoUsd: 0,
    ativo: true,
    async buscar(plano) {
      return [
        {
          titulo: `Documento oficial CVM/SEC para ${plano.ativo || 'Mercado'}`,
          resumo: 'Dados trimestrais e comunicado oficial arquivados.',
          url: 'https://www.cvm.gov.br/comunicados/doc-2026',
          fonte: 'CVM',
          data_publicacao: '2026-12-10T10:00:00Z',
        },
      ];
    },
  };

  const gil = gilMod.criarGlobalIntelligenceLayer({ adaptadores: [adaptador] });
  const agentes = ['aurea', 'graham', 'helmer', 'livermore', 'munger', 'markowitz', 'schwartz', 'dalio', 'dow', 'mesa_redonda'];

  for (const ag of agentes) {
    const res = await gil.pesquisarComoAgente(ag, `Analise WEGE3 sob a lente ${ag}`, { forcarNovaPesquisa: true });
    assert.equal(res.agente.id, ag);
    assert.equal(res.evidencias.length, 1);
    assert.equal(res.evidencias[0].tipo_informacao, 'oficial');
    assert.ok(res.conclusao_especialista.includes(res.agente.nome));
  }
});

test('GIL-2: Áurea coordena especialistas em paralelo, seleciona só os necessários e confronta divergências', async () => {
  let chamadas = 0;
  const adaptador = {
    id: 'mock_conselho',
    nome: 'Mock Conselho',
    custoEstimadoUsd: 0,
    ativo: true,
    async buscar() {
      chamadas++;
      return [
        {
          titulo: 'Petrobras registra alta de produção e dividendos no 4T26',
          resumo: 'Fato relevante confirma crescimento operacional.',
          url: 'https://www.cvm.gov.br/fatos/petr4-alta-2026',
          fonte: 'CVM',
          data_publicacao: '2026-12-10T11:00:00Z',
        },
        {
          titulo: 'Analista alerta para queda de margens e risco regulatório em Petrobras',
          resumo: 'Opinião destaca risco de queda no curto prazo.',
          url: 'https://www.reuters.com/markets/petr4-risco-2026',
          fonte: 'Reuters',
          data_publicacao: '2026-12-10T12:00:00Z',
        },
      ];
    },
  };

  const gil = gilMod.criarGlobalIntelligenceLayer({ adaptadores: [adaptador] });
  const rel = await gil.coordenarInvestigacaoAurea('Investigue PETR4: balanço, fosso competitivo e riscos', {
    pesquisaIndependentePorAgente: true,
  });

  assert.equal(rel.coordenado_por.id, 'aurea');
  // Deve selecionar especialistas pertinentes (ex: graham, munger, helmer) sem obrigar todos os 8
  assert.ok(rel.especialistas_acionados.includes('graham'));
  assert.ok(rel.especialistas_acionados.includes('munger'));
  assert.ok(rel.especialistas_acionados.includes('helmer'));
  assert.ok(rel.especialistas_acionados.length < 8, 'Não deve obrigar todos os conselheiros em toda pergunta');
  assert.ok(chamadas >= rel.especialistas_acionados.length);
  assert.ok(rel.contradicoes.length >= 1, 'Deve detectar sinais opostos entre fontes');
  assert.ok(rel.questionamentos_aurea.length >= 1, 'Áurea deve sinalizar divergência');
  assert.equal(rel.grau_confianca, 'alta');
});

test('GIL-3: Barramento compartilhado reutiliza dado fresco com rastreabilidade e rejeita dado vencido (TTL)', async () => {
  let relogio = Date.parse('2026-12-10T15:00:00Z');
  let buscasReais = 0;

  const adaptador = {
    id: 'mock_fed',
    nome: 'Mock Fed',
    custoEstimadoUsd: 0,
    ativo: true,
    async buscar() {
      buscasReais++;
      return [
        {
          titulo: 'Federal Reserve mantém juros e divulga comunicado do FOMC',
          resumo: 'Taxa mantida conforme comunicado oficial.',
          url: 'https://www.federalreserve.gov/newsevents/pressreleases/fomc-2026.htm',
          fonte: 'Federal Reserve',
          data_publicacao: '2026-12-10T14:00:00Z',
        },
      ];
    },
  };

  const gil = gilMod.criarGlobalIntelligenceLayer({
    adaptadores: [adaptador],
    ttlPadraoMs: 10 * 60 * 1000, // 10 minutos
    nowFn: () => relogio,
  });

  // 1) Schwartz pesquisa o Fed
  const r1 = await gil.pesquisarComoAgente('schwartz', 'Decisão de juros do Federal Reserve', { semAprofundamento: true });
  assert.equal(r1.reutilizado_do_barramento, false);
  assert.equal(buscasReais, 1);

  // 2) 3 minutos depois, Áurea e Dalio reaproveitam a pesquisa fresca de Schwartz com origem explícita
  relogio += 3 * 60 * 1000;
  const r2 = await gil.pesquisarComoAgente('aurea', 'Decisão de juros do Federal Reserve');
  const r3 = await gil.pesquisarComoAgente('dalio', 'Decisão de juros do Federal Reserve');
  assert.equal(r2.reutilizado_do_barramento, true);
  assert.equal(r2.pesquisa_original_por, 'schwartz');
  assert.equal(r3.reutilizado_do_barramento, true);
  assert.equal(buscasReais, 1, 'Não deve duplicar busca enquanto dentro do TTL');

  // 3) 15 minutos depois (TTL expirado): Markowitz NÃO reutiliza dado vencido — dispara nova busca!
  relogio += 15 * 60 * 1000;
  const r4 = await gil.pesquisarComoAgente('markowitz', 'Decisão de juros do Federal Reserve', { semAprofundamento: true });
  assert.equal(r4.reutilizado_do_barramento, false);
  assert.equal(buscasReais, 2, 'Dado vencido deve ser descartado e reconsultado');

  // Auditoria registra quem pediu e com quem foi compartilhado
  const aud = gil.obterAuditoria();
  assert.ok(aud.length >= 4);
  assert.ok(aud.some((a) => a.solicitado_por === 'aurea' && a.origem_dado === 'schwartz' && a.reutilizado_barramento === true));
});

test('GIL-4: Falha de internet não derruba os módulos e nunca inventa dados', async () => {
  const adaptadorOffline = {
    id: 'sem_rede',
    nome: 'Offline',
    custoEstimadoUsd: 0,
    ativo: true,
    async buscar() {
      throw new Error('NetworkError: offline');
    },
  };

  const gil = gilMod.criarGlobalIntelligenceLayer({ adaptadores: [adaptadorOffline] });
  const res = await gil.pesquisarComoAgente('graham', 'Analise ITUB4');
  assert.equal(res.evidencias.length, 0);
  assert.equal(res.grau_confianca, 'baixa');
  assert.ok(res.conclusao_especialista.includes('inconclusiva'));
});

test('GIL-5: Monitoramento autônomo roteia alertas para as IAs pertinentes + Áurea sem duplicidades', async () => {
  const adaptador = {
    id: 'mock_ev',
    nome: 'Mock Eventos',
    custoEstimadoUsd: 0,
    ativo: true,
    async buscar() {
      return [
        {
          titulo: 'PETR4 enfrenta investigação regulatória e processo no CADE',
          resumo: 'Comunicado oficial protocolado na CVM.',
          url: 'https://www.cvm.gov.br/fatos/petr4-cade-2026',
          fonte: 'CVM',
          data_publicacao: new Date().toISOString(),
        },
      ];
    },
  };

  const gil = gilMod.criarGlobalIntelligenceLayer({ adaptadores: [adaptador] });
  const c1 = await gil.monitorarEDespachar(['PETR4'], []);
  assert.equal(c1.novos_alertas.length, 1);
  const dest = c1.novos_alertas[0].destinatarios_conselho;
  assert.ok(dest.includes('aurea'));
  assert.ok(dest.includes('munger'));
  assert.ok(dest.includes('graham'));

  // Segundo ciclo com mesmo evento: zero duplicatas
  const c2 = await gil.monitorarEDespachar(['PETR4'], c1.novos_alertas);
  assert.equal(c2.novos_alertas.length, 0);
  assert.ok(c2.duplicados_bloqueados >= 1);
});

test('GIL-6: Frontend DiarioInteligenciaGlobal exposto para todas as IAs e módulos', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/shared/schwartz-inteligencia-v1421.js'), 'utf8');
  const ctx = {
    window: {},
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    JSON,
    Promise,
    URL,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  ctx.window = ctx;
  vm.runInNewContext(code, ctx);

  assert.ok(ctx.DiarioInteligenciaGlobal, 'DiarioInteligenciaGlobal deve estar exposto');
  assert.equal(ctx.DiarioInteligenciaGlobal.AGENTES_CONSELHO.length, 10);
  assert.equal(typeof ctx.DiarioInteligenciaGlobal.pesquisarParaAgente, 'function');
  assert.equal(typeof ctx.DiarioInteligenciaGlobal.coordenarConselhoAurea, 'function');
  assert.equal(typeof ctx.DiarioInteligenciaGlobal.obterResumoFrescoParaAgente, 'function');
});
