const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const noticiasMod = import('../supabase/functions/notificar/noticias-urgentes.ts');

function loadEtapa1Helpers({ b3State, usState, futAberto, mercado, marketData = new Map() }) {
  const src = fs.readFileSync('src/intelligence/etapa1.js', 'utf8');
  const a1 = src.indexOf('function mercadosAbertosAgora(');
  const b1 = src.indexOf('function timeline()', a1);
  const a2 = src.indexOf('function pulsoDoisMercados()');
  const b2 = src.indexOf('function atualizarPulsoV1027()', a2);
  assert.ok(a1 >= 0 && b1 > a1 && a2 >= 0 && b2 > a2, 'Funções de pulso/mercadoPlan devem existir em etapa1.js');

  const ctx = {
    w: {
      DiarioSessoes: { context: () => ({ b3: { state: b3State }, us: { state: usState } }) },
      DiarioMarketData: marketData.size ? {
        has: (k) => marketData.has(k),
        get: (k) => marketData.get(k),
        key: (k) => k,
      } : null,
    },
    state: { mercado },
    futurosEuaStatus: () => ({ aberto: futAberto, label: futAberto ? 'Aberto (CME Globex)' : 'Fechado (reabre dom 18h ET)' }),
    cotacaoApp: () => null,
    number: (v) => typeof v === 'number' && Number.isFinite(v),
    format: (v) => (v >= 0 ? '+' : '') + Number(v).toFixed(2).replace('.', ','),
    escape: (s) => String(s || ''),
    tag: (k) => '[' + k.toUpperCase() + '] ',
    when: () => '28/11, 12:57',
  };
  vm.runInNewContext(src.slice(a1, b1) + '\n' + src.slice(a2, b2), ctx);
  return ctx;
}

const SNAPSHOT_SABADO = {
  fonte: 'publico',
  mercados: {
    grupos: [
      {
        titulo: 'Exterior',
        itens: [
          { n: 'S&P 500', d1: 1.60, px: 6000 },
          { n: 'Nasdaq Composite', d1: 2.31, px: 19000 },
          { n: 'Dow', d1: 1.18, px: 44000 },
          { n: 'EWZ', d1: 9.81, px: 32 },
          { n: 'DXY', d1: 0.25, px: 106 },
          { n: 'Brent', d1: -0.91, px: 73 },
          { n: 'WTI', d1: -0.72, px: 69 },
          { n: 'S&P fut.', d1: 1.56, px: 6010 },
          { n: 'Nasdaq fut.', d1: 2.55, px: 21000 },
          { n: 'Dow fut.', d1: 1.18, px: 44100 },
        ],
      },
      {
        titulo: 'Cripto',
        itens: [
          { n: 'BTC', d1: -1.07, px: 96000 },
          { n: 'ETH', d1: -1.40, px: 3500 },
          { n: 'SOL', d1: -2.04, px: 230 },
        ],
      },
    ],
  },
  adrs: [{ s: 'PBR', chp: 2.1 }, { s: 'VALE', chp: 1.8 }],
};

test('v1078: no fim de semana (só Cripto 24/7 aberto), não usa fechamento de sexta para indicar alta ou Risk-On', () => {
  const ctx = loadEtapa1Helpers({
    b3State: 'fechado',
    usState: 'fechado',
    futAberto: false,
    mercado: SNAPSHOT_SABADO,
  });
  const ab = ctx.mercadosAbertosAgora();
  assert.equal(ab.apenasCripto, true);
  assert.deepEqual([...ab.abertos], ['Cripto 24/7']);

  const m = ctx.mercadoPlan();
  assert.equal(m.apenasCripto, true);
  assert.equal(m.nome, 'Pressão vendedora em Cripto 24/7');
  assert.doesNotMatch(m.nome, /Tendência de Alta|Viés Comprador/i);

  const p = ctx.pulsoDoisMercados();
  assert.equal(p.riskContext, 'Cripto 24/7');
  assert.ok(p.riskScore < 0, 'Com BTC/ETH/SOL em queda, humor deve ser negativo, não positivo da sexta-feira');
  assert.equal(p.divergencia, '');

  const ui = ctx.aureaPulsoV1027(p, m);
  assert.match(ui.risk, /Humor \(Cripto 24\/7\)/);
  assert.match(ui.chips, /Exterior · Fechado \(últ\. pregão\)/);
  assert.match(ui.chips, /Futuros EUA · Fechado/);
  assert.match(ui.chips, /Cripto 24\/7 · Aberto/);
  assert.match(ui.summary, /Base exclusiva no mercado aberto \(Cripto 24\/7\)/);
  assert.match(ui.summary, /sem projeção de abertura pelo pregão anterior/);
});

test('v1078: com Futuros EUA abertos (domingo noite/madrugada) e bolsas à vista fechadas, baseia leitura em Futuros + Cripto', () => {
  const ctx = loadEtapa1Helpers({
    b3State: 'fechado',
    usState: 'fechado',
    futAberto: true,
    mercado: SNAPSHOT_SABADO,
  });
  const ab = ctx.mercadosAbertosAgora();
  assert.equal(ab.apenasCripto, false);
  assert.equal(ab.futurosAberto, true);
  assert.equal(ab.ewzAdrsAbertos, false);

  const p = ctx.pulsoDoisMercados();
  assert.equal(p.riskContext, 'Futuros EUA & Cripto');
  assert.equal(p.divergencia, '');
  assert.doesNotMatch(p.textoAbertos, /EWZ|S&P 500/);
  assert.match(p.textoAbertos, /Futuros EUA:/);
  assert.match(p.textoAbertos, /Cripto 24\/7:/);

  const ui = ctx.aureaPulsoV1027(p, ctx.mercadoPlan());
  assert.match(ui.chips, /Futuros EUA · Aberto/);
  assert.match(ui.chips, /Exterior · Fechado \(últ\. pregão\)/);
});

test('v1078: prompt e instrução do Resumão da Áurea exigem base nos mercados abertos e proíbem prever abertura pelo dia anterior', () => {
  const etapa1 = fs.readFileSync('src/intelligence/etapa1.js', 'utf8');
  const worker = fs.readFileSync('cloudflare/diario-screeners/aurea-resumao-v904.mjs', 'utf8');
  assert.match(etapa1, /MERCADOS ABERTOS AGORA:/);
  assert.match(etapa1, /NUNCA use o fechamento do dia anterior ou ativos de bolsas fechadas para prever ou projetar possível abertura/);
  assert.match(worker, /BASE OBRIGATÓRIA NOS MERCADOS ABERTOS/);
  assert.match(worker, /NUNCA use o fechamento do dia anterior/);
});

test('v1078: push de notícia traduz X · @FirstSquawk da Cloudflare e mostra a notícia no corpo sem URL ou handle', async () => {
  const { dispararNoticias, formatarPushNoticia } = await noticiasMod;
  const agora = new Date('2026-11-28T16:10:00Z');
  const cfSnapshot = {
    atualizadoEm: '2026-11-28T16:09:00Z',
    desatualizado: false,
    fontesOk: ['X · @FirstSquawk'],
    itens: [
      {
        t: "Ukraine's Ministry of Energy confirms oil refinery damage after overnight strike",
        l: 'https://x.com/FirstSquawk/status/2126703820864647170',
        d: '2026-11-28T16:08:00Z',
        fonte: 'X · @FirstSquawk',
      },
    ],
  };
  const enviados = [];
  const fetcher = async (url) => {
    if (String(url).includes('/v1/noticias')) return { ok: true, json: async () => cfSnapshot };
    if (String(url).includes('translate.googleapis.com')) {
      return { ok: true, json: async () => [[['Ministério da Energia da Ucrânia confirma danos em refinaria de petróleo após ataque noturno']]] };
    }
    throw Error('Fonte não necessária no teste');
  };
  const cliente = {
    from: () => ({
      select: () => ({
        like: () => ({
          gte: () => ({
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      }),
    }),
  };
  const r = await dispararNoticias({
    cliente,
    subs: [{ id: 'sub-ios' }],
    enviar: async (_, payload) => { enviados.push(payload); return true; },
    token: '',
    agora,
    fetcher,
  });
  assert.equal(r.enviados, 1);
  assert.equal(enviados[0].title, 'Petróleo · Alerta de Mercado');
  assert.match(enviados[0].body, /Ministério da Energia da Ucrânia confirma danos em refinaria de petróleo/);
  assert.doesNotMatch(enviados[0].body, /https?:\/\//i);
  assert.doesNotMatch(enviados[0].body, /FirstSquawk|Urgente · X/i);
  assert.equal(enviados[0].data.url, 'https://x.com/FirstSquawk/status/2126703820864647170');

  const comResumo = formatarPushNoticia({
    titulo: 'Petrobras aprova revisão do plano de investimentos',
    resumo: 'Companhia prevê capex de US$ 110 bilhões nos próximos cinco anos com foco em exploração no pré-sal.',
    ativos: ['PETR4'],
    publicado: Date.parse('2026-11-28T16:00:00Z'),
  });
  assert.equal(comResumo.title, 'PETR4 · Alerta de Ativo');
  assert.match(comResumo.body, /Petrobras aprova revisão do plano de investimentos — Companhia prevê capex/);
  assert.match(comResumo.body, /13:00 BRT$/);
});
