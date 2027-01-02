// v1805 · agenda: nomes em português num lugar só (Worker), período em português, "Atual" só depois do horário,
// filtro de país no "Próximo evento", reação do Ibovespa por dia e notícia macro sem tom errado.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const raiz = path.join(__dirname, '..');
const imp = (p) => import(pathToFileURL(path.join(raiz, p)).href);
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

const TITULOS = {
  'Net Payrolls': 'CAGED: saldo de empregos formais',
  'Net Debt to GDP': 'Dívida líquida/PIB',
  'Gross Debt to GDP': 'Dívida bruta/PIB',
  'TJLP Long-Term Interest Rate': 'TJLP (taxa de juros de longo prazo)',
  'MBA 5/1 ARM Contract Rate': 'MBA: taxa da hipoteca ajustável 5/1',
  'Overall Comprehensive Risk': 'Índice de risco geral',
  'Average Hourly Earnings MoM': 'Ganho médio por hora mensal',
  'Participation Rate': 'Taxa de participação na força de trabalho',
  'Factory Orders MoM': 'Encomendas à indústria mensal',
  'Exports': 'Exportações',
  'Goods Trade Balance Adv': 'Balança comercial de bens (prévia)',
  'ISM Manufacturing Employment': 'ISM industrial: emprego',
  'IPC-Fipe Inflation MoM': 'IPC-Fipe mensal',
  'United States-NY Fed Consumer Expectation-NY Fed Inflation Expectation 1yr *': 'NY Fed: expectativa de inflação em 1 ano',
  'GDP Price Index QoQ': 'Deflator do PIB tri/tri',
  'Tokyo CPI ex All Food and Energy YoY': 'Tóquio: inflação sem alimentos e energia (CPI) anual',
  'Nationwide Housing Prices MoM': 'Preço de imóveis (Nationwide) mensal',
  'M3 Money Supply YoY': 'Oferta de moeda M3 anual',
  'Balance of Trade': 'Balança comercial',
  'NBS Non Manufacturing PMI': 'NBS PMI não industrial',
  'EIA Ethanol Production': 'Produção de etanol (EIA)',
  // a tabela antiga continua valendo
  'Non Farm Payrolls': 'Payroll (empregos fora do agro)',
  'Interest Rate Decision': 'Decisão de juros',
  'ISM Manufacturing PMI': 'ISM PMI industrial',
};

function tvMock(agora) {
  const nomes = Object.keys(TITULOS);
  return nomes.map((t, i) => ({
    id: i, title: t, country: i % 2 ? 'US' : 'BR',
    // o último evento ainda não saiu, mas o TradingView já manda o "actual" igual ao anterior
    date: new Date(agora + (i === nomes.length - 1 ? 2 : -2) * 36e5).toISOString(),
    importance: 0, period: i === nomes.length - 1 ? 'w/o Dec. 21, 2026' : 'Dec', previous: 1190, actual: 1190, unit: '', scale: 'K',
  }));
}

async function comFetch(resp, fn) {
  const antes = globalThis.fetch;
  globalThis.fetch = async (u) => String(u).includes('economic-calendar')
    ? new Response(JSON.stringify({ result: resp }), { status: 200 })
    : new Response('{}', { status: 404 });
  try { return await fn(); } finally { globalThis.fetch = antes; }
}

test('Terminal (/v1/macro?modo=agenda): nomes inteiros em português, período e Atual só depois do horário', async () => {
  const w = (await imp('cloudflare/diario-noticias/producao-snapshot-v894.mjs')).default;
  const agora = Date.now();
  const lista = tvMock(agora);
  const r = await comFetch(lista, () => w.fetch(new Request('https://x.workers.dev/v1/macro?modo=agenda'), { ALLOWED_ORIGIN: '*' }, { waitUntil() {} }));
  const j = await r.json();
  const por = Object.fromEntries(j.eventos.filter((e) => !e.extra).map((e) => [e.orig, e]));
  for (const [orig, pt] of Object.entries(TITULOS)) assert.equal(por[orig.replace(/\s+/g, ' ')]?.t, pt, orig);
  const futuro = por['ISM Manufacturing PMI'];
  assert.equal(futuro.atual, undefined, 'Atual antes do horário');
  assert.equal(futuro.per, 'semana de 21/12');
  assert.equal(por['Balance of Trade'].atual, '1.190K', 'Atual depois do horário continua');
  assert.equal(por['Balance of Trade'].per, 'dez');
  assert.ok(!Object.values(por).some((e) => e.orig !== 'Interest Rate Decision' && /Decis[aã]o de juros|Copom/.test(e.t)), 'nada novo vira decisão de juros');
});

test('App e cards (/v1/agenda, gravado pelo cron): mesma tradução do Terminal', async () => {
  const w = (await imp('cloudflare/diario-noticias/producao-snapshot-v894.mjs')).default;
  const kv = new Map();
  const env = { NEWS_CACHE: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, list: async () => ({ keys: [] }) } };
  const agora = Date.now();
  const pend = [];
  // quarta 30/12/2026 10:00 de Brasília: a agenda é regravada (pregão, minuto múltiplo de 10)
  await comFetch(tvMock(agora), async () => {
    try { await w.scheduled({ scheduledTime: Date.parse('2026-12-30T10:00:00-03:00'), cron: '*/2 * * * *' }, env, { waitUntil: (x) => pend.push(Promise.resolve(x).catch(() => {})) }); } catch {}
    await Promise.all(pend);
  });
  const sem = JSON.parse(kv.get('diario:agenda:v1:0') || 'null');
  assert.ok(sem && Array.isArray(sem.eventos), 'agenda gravada');
  const t = (o) => sem.eventos.find((e) => e.orig === o)?.t;
  assert.equal(t('Goods Trade Balance Adv'), 'Balança comercial de bens (prévia)');
  assert.equal(t('Net Payrolls'), 'CAGED: saldo de empregos formais');
  assert.equal(t('TJLP Long-Term Interest Rate'), 'TJLP (taxa de juros de longo prazo)');
});

test('reação do Ibovespa: evento renomeado herda o histórico do nome antigo', async (t) => {
  // v1841: a rotina só roda em dia útil; com a data de hoje, o teste falhava todo sábado e domingo e segurava a publicação.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-16T18:30:00-03:00') });
  const w = (await imp('cloudflare/diario-noticias/producao-snapshot-v894.mjs')).default;
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const kv = new Map([
    ['diario:extras:v1', JSON.stringify({ pares: [], ibovHoje: { data: hoje, ret: -0.5 } })],
    ['diario:agenda:v1:0', JSON.stringify({ eventos: [{ p: 'US', t: 'JOLTS: vagas abertas', orig: 'JOLTs Job Openings', imp: 1, em: hoje + 'T15:00:00.000Z' }] })],
    ['diario:reacoes:v1', JSON.stringify({ 'jolts job openings': [{ data: '2026-12-09', ibov: 1.2 }] })],
  ]);
  const env = { NEWS_CACHE: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, list: async () => ({ keys: [] }) } };
  const pend = [];
  await comFetch([], async () => {
    try { await w.scheduled({ scheduledTime: Date.parse(hoje + 'T18:30:00-03:00'), cron: '*/2 * * * *' }, env, { waitUntil: (x) => pend.push(Promise.resolve(x).catch(() => {})) }); } catch {}
    await Promise.all(pend);
  });
  const rx = JSON.parse(kv.get('diario:reacoes:v1'));
  assert.deepEqual(rx['jolts vagas abertas'].map((x) => x.data), [hoje, '2026-12-09']);
});

test('período: semana, mês e trimestre em português', async () => {
  const { agendaPeriodoV1805: per } = await imp('cloudflare/diario-noticias/agenda-titulos-v1805.mjs');
  assert.equal(per('w/o Dec. 21, 2026'), 'semana de 21/12');
  assert.equal(per('Q4'), '4º tri');
  assert.equal(per('Nov'), 'nov');
  assert.equal(per(''), undefined);
});

test('app e Terminal não mostram Atual antes do horário do evento', () => {
  const core = ler('src/domains/core/07-conta-e-integracoes.js');
  const fn = core.match(/function agAtualV1805\(e, agora = Date\.now\(\)\) \{[\s\S]*?\n\}/)[0];
  const agAtual = new Function(fn + '; return agAtualV1805;')();
  const agora = Date.parse('2026-12-30T13:30:00Z');
  assert.equal(agAtual({ em: '2026-12-30T15:30:00Z', atual: '1.190K' }, agora), '');
  assert.equal(agAtual({ em: '2026-12-30T12:30:00Z', atual: '1.190K' }, agora), '1.190K');
  assert.match(core, /const atualV = agAtualV1805\(p, o\);/);
  assert.doesNotMatch(core, /p\.atual\s*\?\s*`<span><span class="mut">Atual/);
  assert.match(ler('src/domains/core/13-diagnostico-e-relatorios.js'), /agNum\(agAtualV1805\(c\)\)/);
  const term = ler('src/terminal-pro-v1563.js');
  assert.doesNotMatch(term, /E\(ev\.atual \?\? '—'\)/);
  assert.equal((term.match(/E\(atualAgV1805\(ev\)\)/g) || []).length, 2);
});

test('"Próximo evento alto impacto" segue o filtro de país da Agenda', () => {
  const src = ler('src/domains/layers/02-carteira-e-terminal.js');
  const bloco = src.slice(src.indexOf('const mountAgenda'), src.indexOf('const mountAnalises'));
  assert.match(bloco, /agFiltra\(agLista\)/);
  assert.match(bloco, /for \(const ev of agVis\)/);
});

test('Agenda inteligente: dólar sobe é Neutra, texto segue a direção, ouro não vira SUZB3', () => {
  const src = ler('src/intelligence/etapa1.js');
  const pos = src.match(/const SENT_POS=.*;/)[0], neg = src.match(/const SENT_NEG=.*;/)[0];
  const sent = src.slice(src.indexOf('  const SENT_MACRO'), src.indexOf("  const SENT_TXT"));
  const sentimento = new Function(pos + neg + sent + '; return sentimento;')();
  assert.equal(sentimento({ titulo: 'Dólar sobe no exterior com dados dos EUA' }), 'neu');
  assert.equal(sentimento({ titulo: 'Petrobras tem lucro recorde' }), 'pos');
  assert.match(src, /dólar em alta tende a pressionar a curva DI/);
  assert.match(src, /!\(metal&&tk==='SUZB3'\)/);
  assert.match(src, /if\(route==='agenda'\)traduzirTitulos\(/);
  assert.match(src, /Eventos do mesmo dia dividem o mesmo número/);
});

test('agenda ligada aos ativos: rotina traduzida continua fora (etanol não vira petroleiras)', () => {
  const w = { localStorage: { getItem: () => null } };
  new Function('window', 'localStorage', ler('src/shared/agenda-ativos.js').replace(/^;?\(function \(w\)/m, '(function (w)'))(w, w.localStorage);
  const A = w.DiarioAgendaAtivos || globalThis.DiarioAgendaAtivos;
  assert.equal(A.regra({ p: 'US', t: 'Produção de etanol (EIA)', orig: 'EIA Ethanol Production', imp: 0 }), null);
  assert.ok(A.regra({ p: 'US', t: 'Estoques de petróleo (EIA)', orig: 'EIA Crude Oil Stocks Change', imp: 0 }));
});
