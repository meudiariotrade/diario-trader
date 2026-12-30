'use strict';
// v1815 — Redação única: a pauta de fatos conferidos alimenta o Telegram e as telas de jornalismo do app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const R = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const pautaMod = () => import('../cloudflare/diario-noticias/pauta-v1815.mjs');
const curtoMod = () => import('../cloudflare/diario-noticias/bom-dia-curto-v1791.mjs');
const tgMod = () => import('../cloudflare/diario-noticias/telegram-worker-v1314.mjs');
const edMod = () => import('../cloudflare/diario-noticias/bom-dia-editorial-v1413.mjs');

const DIA = '2026-12-29';                      // terça
const AGORA = Date.parse('2026-12-29T10:40:00Z'); // 07:40 em Brasília, 05:40 em Nova York (pré-mercado)
const hojeZ = (h) => `2026-12-29T${h}Z`, ontemZ = (h) => `2026-12-28T${h}Z`;

function dados(extra = {}) {
  return {
    mercado: { mercados: { grupos: [{ g: 'x', itens: [
      { s: 'CME_MINI:ES1!', px: 7479, d1: -0.02, horarioPreco: hojeZ('10:38:00') },
      { s: 'CME_MINI:NQ1!', px: 28145, d1: -0.14, horarioPreco: hojeZ('10:38:00') },
      { s: 'SP:SPX', px: 6900, d1: 0.3, horarioPreco: ontemZ('21:00:00') },
      { s: 'TVC:US10Y', px: 5.064, d1: 0.76, horarioPreco: hojeZ('10:35:00') },
      { s: 'TVC:DXY', px: 106.35, d1: -0.06, horarioPreco: hojeZ('10:35:00') },
      { s: 'SGX:FEF2!', px: 84.15, d1: -0.36, horarioPreco: ontemZ('19:00:00') },
      { s: 'BMFBOVESPA:WIN1!', px: 170520, d1: 0.54, horarioPreco: ontemZ('20:55:00') },
      { s: 'FX_IDC:USDBRL', px: 5.6862, d1: 0.1, horarioPreco: hojeZ('10:35:00') },
    ] }] } },
    adrs: { phase: 'pre', fonte: 'TradingView', itens: [
      { s: 'EWZ', state: 'pre', phase: 'pre', px: 30.26, chp: 0.46, base: 30.12, regular: { px: 30.12, chp: -0.5, at: ontemZ('21:00:00'), fonte: 'TradingView', delay: 'delayed' }, pre: { px: 30.26, chp: 0.46, at: hojeZ('10:30:00'), fonte: 'TradingView' } },
      { s: 'PBR', state: 'pre', phase: 'pre', px: 14.2, chp: 0.79, regular: { px: 14.09, chp: 0.2, at: ontemZ('21:00:00') }, pre: { px: 14.2, chp: 0.79, at: hojeZ('10:31:00') } },
      { s: 'BBSEY', state: 'pre', phase: 'pre', px: 7.1, chp: 1.2, regular: { px: 7.02, chp: 0.1, at: ontemZ('21:00:00') }, pre: { px: 7.1, chp: 1.2, at: hojeZ('10:20:00') } },
      { s: 'BDORY', state: 'closed', phase: 'closed', px: 9.8, chp: -0.3, regular: { px: 9.8, chp: -0.3, at: ontemZ('21:00:00') } },
      { s: 'WEGZY', state: 'pre', phase: 'pre', px: 8.0, chp: -3.02, regular: { px: 8.25, chp: 0.4, at: ontemZ('21:00:00') }, pre: { px: 8.0, chp: -3.02, at: ontemZ('13:00:00') } },
      { s: 'ITUB', state: 'pre', phase: 'pre', px: 6.5, chp: 0, regular: { px: 6.5, chp: 0.3, at: ontemZ('21:00:00') }, pre: { px: 6.5, chp: 0, at: hojeZ('10:00:00') } },
    ] },
    juros: { selic: { v: 13.75 }, ipca12: { v: 4.82 }, copom_prob: { reunioes: [{ nome: 'R1/2027', decisao: '2027-01-27', cenarios: [{ mov_pb: 0, prob: 88 }, { mov_pb: -25, prob: 12 }] }] } },
    fluxo: { ultimo: { d: '2026-12-23', est: -52.3 }, mes: -1200 },
    agenda: [{ em: hojeZ('13:00:00'), p: 'US', imp: 1, t: 'Confiança do consumidor', proj: '98,0', ant: '97,7' }],
    mesa: { itens: [
      { titulo: 'Taxa de desemprego nos EUA cai a 5,0% e é a menor do ano', fontes: [{ nome: 'InfoMoney' }], ultima: hojeZ('10:00:00'), nota: 80 },
      { titulo: 'Desemprego nos EUA cai para 5,0% e é o menor do ano, diz governo', fontes: [{ nome: 'Valor' }, { nome: 'Estadão' }], ultima: hojeZ('10:10:00'), nota: 70 },
      { titulo: 'Petrobras anuncia dividendos extraordinários', fontes: [{ nome: 'Money Times' }], ultima: hojeZ('09:00:00'), nota: 60 },
    ] },
    contexto: {
      sentimento: { b3: { valor: 39, rotulo: 'Medo' }, eua: { valor: 62, rotulo: 'Ganância' } },
      ibov: { dia: '2026-12-28', fonte: 'TradingView', calc: { pts: 812, var: 0.51, pos: [{ tk: 'VALE3', pts: 210 }], neg: [{ tk: 'PETR4', pts: -90 }] } },
    },
    ...extra,
  };
}
const porId = (p) => new Map(p.fatos.map((f) => [f.id, f]));

test('v1815: fechamento nunca vira "agora" nem pré-mercado; dado velho leva a hora', async () => {
  const { montarPauta } = await pautaMod();
  const p = montarPauta(dados(), DIA, AGORA);
  const F = porId(p);
  assert.equal(p.versao, 1815);
  assert.equal(F.get('es').estado, 'agora');
  assert.equal(F.get('spx').estado, 'fechado');
  assert.equal(F.get('spx').ref, 'seg 18:00', 'fechamento de ontem com dia e hora');
  assert.equal(F.get('minerio').estado, 'fechado');
  assert.equal(F.get('win').estado, 'fechado', 'WIN de ontem não é preço de agora');
  assert.equal(F.get('ewz').estado, 'pre');
  assert.equal(F.get('adr:PBR').estado, 'pre');
  assert.equal(F.get('adr:WEGZY').estado, 'fechado', 'pré-mercado de ontem não vale hoje');
  assert.equal(F.get('adr:ITUB').estado, 'fechado', 'pré-mercado sem negócio (preço igual ao fechamento) não conta');
  assert.equal(F.get('adr:BDORY').estado, 'fechado');
  assert.ok(p.fatos.every((f) => ['exterior', 'brasil', 'adr', 'juros', 'fluxo', 'agenda'].includes(f.area)));
  assert.ok(p.fatos.every((f) => ['agora', 'pre', 'fechado'].includes(f.estado)));
  assert.ok(p.fatos.filter((f) => f.area !== 'juros' && f.area !== 'fluxo').every((f) => f.fonte), 'todo fato tem fonte');
  assert.match(p.avisos.join(' '), /Fechamento anterior, não é preço de agora: S&P 500 \(seg 18:00\)/);
});

test('v1815: nomes de uma tabela só (BBSEY é BB Seguridade, BDORY é Banco do Brasil)', async () => {
  const { montarPauta, NOMES_PAUTA_V1815, nomeAdr } = await pautaMod();
  const F = porId(montarPauta(dados(), DIA, AGORA));
  assert.equal(F.get('adr:BBSEY').nome, 'BB Seguridade (BBSEY)');
  assert.equal(F.get('adr:BDORY').nome, 'Banco do Brasil (BDORY)');
  assert.equal(nomeAdr('bbsey'), 'BB Seguridade (BBSEY)');
  assert.equal(F.get('usdbrl').nome, NOMES_PAUTA_V1815.usdbrl);
  assert.equal(F.get('us10y').nome, 'Treasury 10 anos');
  // Telegram usa a mesma tabela (sem tabela própria de nomes).
  const tg = ler('cloudflare/diario-noticias/telegram-worker-v1314.mjs');
  assert.match(tg, /montarPauta, fatosDeCotacao/);
});

test('v1815: Treasury anda em pontos-base e não "lidera em alta"', async () => {
  const { montarPauta, pontosBase } = await pautaMod();
  const F = porId(montarPauta(dados(), DIA, AGORA));
  const t = F.get('us10y');
  assert.equal(t.unidade, 'pb');
  assert.equal(t.area, 'juros');
  assert.equal(t.variacao, pontosBase(5.064, 0.76));
  assert.ok(Math.abs(t.variacao - 3.8) < 0.11, 'cerca de +4 pb, não +0,76%');
  const { gerarBriefingEditorialBomDia } = await edMod();
  const d = dados();
  d.mercado.mercados.grupos[0].itens.find((x) => x.s === 'TVC:US10Y').d1 = 2.5; // a maior "alta" do dia
  const b = gerarBriefingEditorialBomDia(d, DIA, AGORA);
  assert.doesNotMatch(b.mercados.dadosObservados, /Treasury/, 'taxa fora de Lideram em alta');
  const { montarTelegramV1314 } = await tgMod();
  const fech = montarTelegramV1314('fechamento', dados(), DIA, AGORA);
  assert.match(fech, /Treasury 10 anos: <code>5,064%<\/code> \(\+4 pb\)/);
  assert.doesNotMatch(fech, /Treasury[^\n]*\(\+0,76%\)/);
});

test('v1815: manchete repetida em vários jornais vira um item com a contagem', async () => {
  const { montarPauta, manchetesPauta } = await pautaMod();
  const p = montarPauta(dados(), DIA, AGORA);
  const desemprego = p.manchetes.filter((m) => /esemprego/.test(m.titulo));
  assert.equal(desemprego.length, 1);
  assert.equal(desemprego[0].jornais, 3);
  assert.deepEqual([...desemprego[0].fontes].sort(), ['Estadão', 'InfoMoney', 'Valor']);
  assert.ok(desemprego[0].hora, 'manchete com hora');
  assert.equal(manchetesPauta({ itens: [] }, AGORA).length, 0);
});

test('v1815: Bom Dia do Telegram sai da pauta e cabe em 3.900 letras', async () => {
  const { montarPauta } = await pautaMod();
  const { formatarBomDiaPautaHtml, LIMITE_BOM_DIA_CURTO } = await curtoMod();
  const { montarTelegramV1314 } = await tgMod();
  const p = montarPauta(dados(), DIA, AGORA);
  const h = formatarBomDiaPautaHtml(p, DIA, AGORA);
  assert.equal(montarTelegramV1314('bomdia', dados(), DIA, AGORA), h, 'o cron escreve o mesmo texto da pauta');
  assert.ok(h.length <= LIMITE_BOM_DIA_CURTO && LIMITE_BOM_DIA_CURTO === 3900);
  assert.match(h, /☀️ <b>Bom Dia Mercado<\/b> · ter 29\/12/);
  assert.match(h, /<b>(Taxa de desemprego|Desemprego) nos EUA cai[^<]*<\/b> <i>\(3 jornais\)<\/i>/);
  assert.equal((h.match(/esemprego nos EUA/g) || []).length, 1, 'manchete não se repete');
  assert.match(h, /S&amp;P futuro <code>7\.479<\/code> \(−0,02%\)/);
  assert.match(h, /Treasury 10 anos <code>5,064%<\/code> \(\+4 pb\)/);
  assert.match(h, /Minério \(SGX\) <code>US\$ 84,15<\/code> \(−0,36%\) <i>\(fech\. seg 16:00\)<\/i>/);
  assert.match(h, /WIN <code>170\.520<\/code> \(\+0,54%\) <i>\(fech\. seg 17:55\)<\/i>/);
  assert.match(h, /EWZ no pré-mercado <code>US\$ 30,26<\/code> \(\+0,46%\)/);
  assert.match(h, /Petrobras \+0,79%/);
  assert.match(h, /BB Seguridade \+1,20%/);
  assert.doesNotMatch(h, /WEG|Itaú|Banco do Brasil/, 'fechamento de ontem e ADR parada não entram como pré-mercado');
  assert.match(h, /Selic <code>13,75%<\/code> · IPCA 12m <code>4,82%<\/code>/);
  assert.match(h, /Estrangeiro na B3 \(ref\. 23\/12\): saída de R\$ 0,05 bi · acumulado no mês: −R\$ 1,20 bi/);
  assert.match(h, /Ibovespa em 28\/12: <code>\+812 pts<\/code> \(\+0,51%\) · mais somou VALE3 \+210 · mais tirou PETR4 −90/);
  assert.match(h, /<code>10:00<\/code> 🇺🇸 Confiança do consumidor \(esp\. 98,0 · ant\. 97,7\)/);
  assert.match(h, /B3 <b>39<\/b> \(medo\)/);
  assert.doesNotMatch(h, /Leitura:|Confirmação:|Conclusão editorial/);
  // Dia cheio: 40 manchetes longas e 12 eventos ainda cabem numa mensagem.
  const d = dados();
  d.mesa.itens = Array.from({ length: 40 }, (_, i) => ({ titulo: `Notícia número ${i} sobre ${['juros', 'dólar', 'petróleo', 'bolsa', 'Copom'][i % 5]} com título bem comprido para encher a mensagem do Telegram até o limite ${'x'.repeat(i)}`, fontes: [{ nome: 'F' + i }], ultima: hojeZ('09:00:00'), nota: 50 }));
  d.agenda = Array.from({ length: 12 }, (_, i) => ({ em: hojeZ(String(11 + (i % 9)).padStart(2, '0') + ':' + String(i).padStart(2, '0') + ':00'), p: i % 2 ? 'US' : 'BR', imp: 1, t: 'Indicador de teste com nome comprido número ' + i, proj: '1,0', ant: '0,9' }));
  const cheio = formatarBomDiaPautaHtml(montarPauta(d, DIA, AGORA), DIA, AGORA);
  assert.ok(cheio.length <= 3900, `tamanho ${cheio.length}`);
  assert.equal(formatarBomDiaPautaHtml(montarPauta({ ...dados(), mercado: null, adrs: null }, DIA, AGORA), DIA, AGORA), '', 'sem cotações não envia');
});

test('v1815: rota /v1/pauta usa a coleta que já existe, não grava e cacheia pouco tempo', async () => {
  const { rotaPauta, cachePauta } = await pautaMod();
  const E = (o, req, env, status = 200, cc = '') => ({ o, status, cc });
  const memo = new Map(), cache = { match: async (k) => memo.get(k.url) || null, put: async (k, r) => { memo.set(k.url, new Response(await r.text())); } };
  let coletas = 0;
  const coletar = async () => { coletas++; const { contexto, ...d } = dados(); return d; };
  const buscarLocal = async (u) => (u === '/v1/sentimento' ? new Response(JSON.stringify(dados().contexto.sentimento)) : new Response('{}', { status: 404 }));
  const req = new Request('https://diario-trader.lucianosilva43567.workers.dev/v1/pauta');
  const r1 = await rotaPauta(req, {}, E, buscarLocal, { coletar, cache, agora: AGORA });
  assert.equal(r1.status, 200);
  assert.equal(r1.cc, 'public, max-age=60', 'pregão: 60 s');
  assert.equal(r1.o.versao, 1815);
  assert.equal(r1.o.sentimento.b3.valor, 39);
  const r2 = await rotaPauta(req, {}, E, buscarLocal, { coletar, cache, agora: AGORA });
  assert.equal(r2.o.gerado, r1.o.gerado);
  assert.equal(coletas, 1, 'segunda leitura vem do cache de borda');
  assert.equal(cachePauta(Date.parse('2027-01-02T15:00:00Z')), 300, 'fim de semana: 5 min');
  const vazio = await rotaPauta(req, {}, E, async () => null, { coletar: async () => ({}), cache: null, agora: AGORA });
  assert.equal(vazio.status, 503);
  assert.equal(vazio.cc, 'no-store');
  const src = ler('cloudflare/diario-noticias/pauta-v1815.mjs');
  assert.doesNotMatch(src, /NEWS_CACHE|gravarQuente|\.prepare\(|supabase\.co|createClient/, 'sem KV, D1 ou Supabase');
  assert.doesNotMatch(src, /\bAI\.run|gemini|openai/i, 'sem IA nos números');
  const w = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(w, /import \{rotaPauta\} from '\.\/pauta-v1815\.mjs';/);
  assert.match(w, /pathname==='\/v1\/pauta'\)\{const o=new URL\(r\.url\)\.origin;return rotaPauta\(r,e,E,\(u\)=>Qs\.fetch\(new Request\(o\+u\),e,c\),\{coletar:coletarPautaV1815\}\)\}/);
});

test('v1815: /v1/pauta entra no piso da DiarioNuvem e o script entra no app', async () => {
  await edMod(); // carrega DiarioSessoes no globalThis
  const N = require('../src/shared/nuvem-economia-v1681.js');
  const B = 'https://diario-trader.lucianosilva43567.workers.dev';
  assert.ok(N.piso(B + '/v1/pauta', Date.parse('2027-01-02T15:00:00Z')) >= 900000, 'fim de semana: pelo menos 15 min');
  assert.ok(N.piso(B + '/v1/pauta', Date.parse('2026-12-29T23:30:00Z')) >= 300000, 'dia útil com as bolsas fechadas: pelo menos 5 min');
  assert.equal(N.piso(B + '/v1/pauta', Date.parse('2026-12-29T15:00:00Z')), 0, 'pregão aberto não muda');
  assert.match(ler('src/index.html'), /<script defer src="src\/shared\/pauta-v1815\.js\?v=__APP_VERSION__"><\/script>/);
  assert.match(ler('src/service-worker.js'), /"src\/shared\/pauta-v1815\.js"/);
  const P = ler('src/shared/pauta-v1815.js');
  assert.doesNotMatch(P, /setInterval|supabase\.co|localStorage/, 'sem timer, sem Supabase, nada salvo no aparelho');
});

/* ---- app: o mesmo número da pauta ---- */
function appNoVm(pauta) {
  const noop = () => {};
  const cl = () => ({ toggle: noop, add: noop, remove: noop, contains: () => false });
  const doc = { addEventListener: noop, removeEventListener: noop, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, dataset: {}, classList: cl(), appendChild: noop, setAttribute: noop }), head: { appendChild: noop }, body: { classList: cl() }, hidden: false, documentElement: { classList: cl() } };
  const ls = new Map(), pedidos = [];
  const mesa = { atualizadoEm: new Date().toISOString(), itens: [{ id: 'a', titulo: 'Taxa de desemprego nos EUA cai a 5,0% e é a menor do ano', nota: 80, ultima: new Date().toISOString(), fontes: [{ nome: 'InfoMoney' }] }] };
  const resp = (o) => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } });
  const win = {
    document: doc, addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop }), navigator: {}, location: { href: 'https://x/' },
    localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) },
    fetch: async (u) => { pedidos.push(String(u)); return /\/v1\/pauta/.test(u) ? resp(pauta) : /\/v1\/mesa/.test(u) ? resp(mesa) : resp({ eventos: [] }); },
  };
  win.window = win;
  const ctx = vm.createContext(Object.assign(win, { CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o?.detail; } }, AbortController, AbortSignal, Response, Request, Headers, URL, setTimeout, clearTimeout, console }));
  vm.runInContext(ler('src/shared/pauta-v1815.js'), ctx, { filename: 'pauta-v1815.js' });
  vm.runInContext(ler('src/navigation/mesa-tv-v1244.js'), ctx, { filename: 'mesa-tv-v1244.js' });
  return { ctx, pedidos };
}

test('v1815: o app (Jornal, Áurea, bloco Fatos do dia) mostra o mesmo número da pauta', async () => {
  const { montarPauta } = await pautaMod();
  const { formatarBomDiaPautaHtml } = await curtoMod();
  const p = montarPauta(dados(), DIA, AGORA);
  const tg = formatarBomDiaPautaHtml(p, DIA, AGORA);
  p.dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); // a edição de reserva é a de hoje
  const { ctx, pedidos } = appNoVm(p);
  const P = ctx.DiarioPauta;
  assert.equal(P.bloco(), '', 'sem pauta, nada aparece (a tela segue como antes)');
  assert.equal(ctx.DiarioMesaTV.gerarEdicaoJornal(), null);
  const txt = await ctx.DiarioMesaTV.contextoAoVivo();
  assert.equal(pedidos.filter((u) => /\/v1\/pauta/.test(u)).length, 1, 'um pedido da pauta');
  assert.match(txt, /PAUTA ÚNICA DO APP v1815/);
  assert.match(txt, /S&P futuro 7\.479 \(−0,02%\) \[agora; TradingView\]/);
  assert.match(txt, /Treasury 10 anos 5,064% \(\+4 pb\)/);
  assert.match(txt, /S&P 500 6\.900 \(\+0,30%\) \[fech\. seg 18:00/);
  assert.match(tg, /<code>7\.479<\/code>/, 'o Telegram mostra o mesmo número');
  const ed = ctx.DiarioMesaTV.gerarEdicaoJornal();
  const es = ed.cotacoes.find((c) => c.k === 'es');
  assert.equal(es.px, 7479);
  assert.equal(es.d1, -0.02);
  assert.equal(es.n, 'S&P futuro');
  assert.ok(!ed.cotacoes.some((c) => c.k === 'us10y'), 'taxa fora da faixa em % do Jornal');
  assert.equal(ed.pauta.versao, 1815);
  const html = P.bloco();
  assert.match(html, /aria-label="Fatos do dia"/);
  assert.match(html, /data-pauta="es"><span class="pt1815-n">S&amp;P futuro<\/span><span class="pt1815-v">7\.479<\/span>/);
  assert.match(html, /fech\. seg 18:00 · TradingView/);
  assert.match(html, /▲ \+4 pb/);
  assert.match(html, /esemprego nos EUA cai[^<]*<\/b> · 3 jornais/);
  // Abrir a mesma tela de novo não pede outra pauta; outra tela pede (fora dos 30 s do mesmo pedido).
  P._definir(p);
  const antes = pedidos.length;
  P.abrir('mercado:nt'); P.abrir('mercado:nt');
  assert.equal(pedidos.length, antes, 'pauta de agora: nenhum pedido novo');
});

test('v1815: as telas usam o bloco dentro das abas que já existem e o CLAUDE.md descreve a pauta', () => {
  const m = ler('src/navigation/mesa-tv-v1244.js');
  assert.match(m, /PA\.abrir\('mercado:nt'\)/);
  assert.match(m, /PA\.abrir\('mercado:pulso'\)/);
  assert.match(m, /\$\{pautaPulso\(\)\}/);
  assert.match(m, /\['mesa', 'carteira', 'jornal', 'bomdia', 'fechamento'\]\.includes\(st\.ntModo\) \? pautaNt\(\) : ''/);
  assert.doesNotMatch(m, /setInterval/);
  const e = ler('src/intelligence/etapa1.js');
  assert.match(e, /w\.DiarioPauta\?\.abrir\?\.\('home'\)/);
  assert.match(e, /w\.addEventListener\?\.\('diario:pauta'/);
  assert.match(ler('CLAUDE.md'), /\*\*Redação única \(v1815\):\*\*/);
  assert.equal(JSON.parse(ler('release.config.json')).version >= 1815, true);
});

test('v1815: nuvem fora: o lugar guardado some e as telas seguem como antes', async () => {
  const eventos = [];
  const win = { document: { head: { appendChild() {} }, createElement: () => ({}) }, dispatchEvent: (e) => eventos.push(e.type), fetch: async () => new Response('{"erro":"fora"}', { status: 502 }) };
  win.window = win;
  const ctx = vm.createContext(Object.assign(win, { CustomEvent: class { constructor(t) { this.type = t; } }, AbortController, Response, setTimeout, clearTimeout }));
  vm.runInContext(ler('src/shared/pauta-v1815.js'), ctx);
  const P = ctx.DiarioPauta;
  P.abrir('mercado:nt');
  assert.match(P.bloco(), /aria-busy="true"/, 'enquanto lê, guarda o lugar');
  assert.equal(await P.garantir(), null);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(P.bloco(), '', 'sem pauta, nada aparece');
  assert.deepEqual(eventos, ['diario:pauta'], 'avisa uma vez para as telas redesenharem');
  assert.equal(P.valida({ versao: 1815, dia: '2026-12-29', fatos: [] }), true);
  assert.equal(P.valida({ versao: 1700, dia: '2026-12-29', fatos: [] }), false);
});
