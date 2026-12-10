'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const mod = () => import(path.join(raiz, 'cloudflare/diario-noticias/dado-saiu-v1316.mjs'));
const cons = () => import(path.join(raiz, 'cloudflare/diario-screeners/conselho-macro-v1316.mjs'));

const T0 = Date.parse('2026-12-04T13:30:00Z'); // Payroll 10:30 de Brasília

function kv() {
  const m = new Map();
  return { m, async get(k, t) { const v = m.get(k); if (v == null) return null; return t === 'json' ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, v); } };
}
const merc = (px, t) => ({ mercados: { grupos: [{ itens: [
  { s: 'FX_IDC:USDBRL', px: px.dolar, d1: px.d1 ?? 0, horarioPreco: new Date(t).toISOString() },
  { s: 'TVC:DXY', px: px.dxy, horarioPreco: new Date(t).toISOString() },
  { s: 'TVC:US10Y', px: px.us10y, horarioPreco: new Date(t).toISOString() },
  { s: 'SP:SPX', px: 7000, horarioPreco: new Date(t - 20 * 60e3).toISOString() }, // atrasada: antes da divulgação
] }] } });

test('v1316: candidatos — só alta importância, países do alerta, janela antes e depois', async () => {
  const { candidatos } = await mod();
  const ag = { eventos: [
    { id: 'a', p: 'US', imp: 1, em: new Date(T0).toISOString() },
    { id: 'b', p: 'US', imp: 0, em: new Date(T0).toISOString() },
    { id: 'c', p: 'MX', imp: 1, em: new Date(T0).toISOString() },
    { id: 'd', p: 'BR', imp: 1, em: new Date(T0 + 5 * 60e3).toISOString() },
    { id: 'e', p: 'US', imp: 1, rotina: true, em: new Date(T0).toISOString() },
  ] };
  const r = candidatos(ag, T0 + 4 * 60e3);
  assert.deepEqual(r.pos.map((x) => x.id), ['a']);
  assert.deepEqual(r.pre.map((x) => x.id), ['d']);
  assert.deepEqual(candidatos(ag, T0 + 60 * 60e3).pos, [], 'depois de 45 min não confere mais');
});

test('v1316: surpresa em desvios das surpresas anteriores, com amostra e "maior desde"', async () => {
  const { estatSurpresa } = await mod();
  const hist = [];
  for (let i = 0; i < 24; i++) hist.push({ em: new Date(Date.UTC(2024, i, 5)).toISOString(), atual: 150 + (i % 2 ? 30 : -30), proj: 150 });
  const e = estatSurpresa(hist, 245, 180);
  assert.equal(e.n, 24);
  assert.equal(e.surpresa, 65);
  assert.equal(e.z, 2.2); // 65 / 30
  assert.equal(e.maiorDesde, 'nunca');
  assert.equal(e.pequena, false);
  const pouco = estatSurpresa(hist.slice(0, 4), 245, 180);
  assert.equal(pouco.z, null, 'menos de 6 divulgações: sem medida de tamanho');
  assert.equal(estatSurpresa(hist, 245, null).surpresa, null, 'sem consenso');
});

test('v1316: reação agora só usa cotação com horário depois da divulgação; juros em pb', async () => {
  const { snapshot, reacaoAgora } = await mod();
  const pre = snapshot(merc({ dolar: 5.70, dxy: 104, us10y: 4.20 }, T0 - 3 * 60e3).mercados.grupos[0].itens);
  const r = reacaoAgora(pre, merc({ dolar: 5.7285, dxy: 104.416, us10y: 4.29 }, T0 + 5 * 60e3).mercados.grupos[0].itens, T0);
  const by = Object.fromEntries(r.map((x) => [x.k, x]));
  assert.equal(by.dolar.v, 0.5);
  assert.equal(by.dxy.v, 0.4);
  assert.equal(by.us10y.v, 9);
  assert.equal(by.us10y.pb, true);
  assert.equal(by.spx, undefined, 'S&P atrasado (antes da divulgação) não entra');
});

test('v1316: histórico condicional conta subidas e mediana no dia das divulgações parecidas', async () => {
  const { historicoCondicional, variacaoDia } = await mod();
  const dias = [Date.UTC(2025, 0, 10), Date.UTC(2025, 1, 7), Date.UTC(2025, 2, 7), Date.UTC(2025, 3, 4)];
  const hist = dias.map((t) => ({ em: new Date(t + 13.5 * 3600e3).toISOString(), atual: 250, proj: 180 }));
  const serie = [];
  for (const t of dias) { serie.push([t / 1000 - 86400, 5.0], [t / 1000, 5.05]); }
  assert.equal(Math.round(variacaoDia(serie, dias[0] + 13.5 * 3600e3) * 100) / 100, 1);
  const h = historicoCondicional(hist, { surpresa: 65, z: 2.2 }, { dolar: serie });
  assert.equal(h.n, 4);
  const d = h.ativos.find((a) => a.k === 'dolar');
  assert.equal(d.amostra, 4);
  assert.equal(d.sobe, 4);
  assert.equal(d.mediana, 1);
  assert.equal(historicoCondicional(hist, { surpresa: 1, z: 0.1 }, { dolar: serie }), null, 'surpresa pequena: sem histórico condicional');
});

test('v1316: mensagem do Telegram com esperado × veio × anterior, reação, histórico e IA identificada', async () => {
  const { montarAlerta } = await mod();
  const html = montarAlerta({ p: 'US', t: 'Payroll', orig: 'Nonfarm Payrolls', em: new Date(T0).toISOString(), per: 'Nov', atual: 245, proj: 180, ant: 150, un: '', escala: 'K',
    est: { surpresa: 65, z: 2.2, n: 24, desde: '2024-01-05T00:00:00Z', maiorDesde: 'nunca' },
    reacao: [{ k: 'us10y', n: 'Treasury 10 anos', v: 9, pb: true, hora: '10:35' }, { k: 'dolar', n: 'Dólar (USDBRL)', v: 0.5, hora: '10:35' }],
    hist: { n: 7, ativos: [{ k: 'dolar', n: 'Dólar (USDBRL)', amostra: 7, sobe: 6, mediana: 0.6 }] },
    leitura: { texto: 'Emprego mais forte reduz o espaço para cortes do Fed.', confirma: 'Treasury acima do nível de antes.', invalida: 'Revisão para baixo.', risco: '' } }, T0 + 6 * 60e3);
  assert.match(html, /🇺🇸 <b>Payroll<\/b>/);
  assert.match(html, /Atual: <code>245K<\/code>\nPrevisão: <code>180K<\/code>\nAnterior: <code>150K<\/code>/);
  assert.match(html, /↑ ACIMA DO ESPERADO/);
  assert.match(html, /2,2 desvios acima do esperado/);
  assert.match(html, /Treasury 10 anos <code>\+9,0 pb<\/code>/);
  assert.match(html, /subiu em 6 de 7/);
  assert.match(html, /Amostra pequena/);
  assert.match(html, /gerada por IA/);
  assert.doesNotMatch(html, /compre|venda já/i);
});

test('v1316: placar confere a direção no fechamento e a memória volta para o conselheiro', async () => {
  const { conferirDirecao, somarPlacar, memoria } = await mod();
  assert.deepEqual(conferirDirecao({ ativo: 'dolar', sentido: 'sobe' }, 0.42), { d1: 0.42, acerto: true });
  assert.equal(conferirDirecao({ ativo: 'dolar', sentido: 'sobe' }, -0.3).acerto, false);
  assert.equal(conferirDirecao({ ativo: 'dolar', sentido: 'sobe' }, 0.01).acerto, null, 'variação desprezível não conta');
  let P = somarPlacar({}, 'schwartz', 'CPI', true);
  P = somarPlacar(P, 'schwartz', 'CPI', false);
  assert.equal(P.schwartz.n, 2);
  assert.equal(P.schwartz.porEvento.CPI.acertos, 1);
  const mem = memoria([{ orig: 'CPI', em: '2026-11-12T13:30:00Z', est: { z: 1.1 }, leitura: { direcao: { ativo: 'us10y', sentido: 'sobe' } }, resultado: { acerto: false } }], 'CPI');
  assert.deepEqual(mem, [{ em: '2026-11-12', surpresa_z: 1.1, direcao: { ativo: 'us10y', sentido: 'sobe' }, resultado: 'errou' }]);
});

test('v1316: cron — snapshot antes, alerta depois, trava contra repetição, sem Supabase', async () => {
  const { cronDadoSaiu } = await mod();
  const env = { NEWS_CACHE: kv(), TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1' };
  env.NEWS_CACHE.m.set('diario:agenda:v1:0', JSON.stringify({ eventos: [{ id: '77', p: 'US', imp: 1, t: 'Payroll', orig: 'Nonfarm Payrolls', em: new Date(T0).toISOString() }] }));
  const enviados = [];
  let fase = 'pre';
  const local = async () => new Response(JSON.stringify(fase === 'pre' ? merc({ dolar: 5.70, dxy: 104, us10y: 4.2 }, T0 - 4 * 60e3) : merc({ dolar: 5.7285, dxy: 104.4, us10y: 4.29 }, T0 + 5 * 60e3)));
  const f = async (u, o) => {
    u = String(u);
    if (u.includes('api.telegram.org')) { enviados.push(JSON.parse(o.body).text); return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } })); }
    if (u.includes('economic-calendar')) {
      const de = Date.parse(new URL(u).searchParams.get('from'));
      if (de > T0 - 2 * 3600e3) return new Response(JSON.stringify({ result: [{ id: '77', country: 'US', title: 'Nonfarm Payrolls', date: new Date(T0).toISOString(), actual: 245, forecast: 180, previous: 150, scale: 'K' }] }));
      return new Response(JSON.stringify({ result: [] }));
    }
    if (u.includes('supabase')) throw new Error('Supabase proibido');
    return new Response('{}', { status: 404 });
  };
  const r1 = await cronDadoSaiu(T0 - 4 * 60e3, env, f, local);
  assert.deepEqual(r1, [{ id: '77', status: 'snapshot' }]);
  fase = 'pos';
  const r2 = await cronDadoSaiu(T0 + 6 * 60e3, env, f, local);
  assert.deepEqual(r2, [{ id: '77', status: 'enviado' }]);
  assert.equal(enviados.length, 1);
  assert.match(enviados[0], /Atual: <code>245K<\/code>/);
  assert.match(enviados[0], /Dólar \(USDBRL\) <code>\+0,50%<\/code>/);
  const r3 = await cronDadoSaiu(T0 + 8 * 60e3, env, f, local);
  assert.deepEqual(r3, [], 'não repete');
  const lista = JSON.parse(env.NEWS_CACHE.m.get('diario:dados-saiu:v1'));
  assert.equal(lista[0].atual, 245);
  assert.equal(lista[0].leitura, null, 'sem Conselho ligado: só os números');
});

test('v1316: Schwartz — JSON fechado, frase com número inventado é cortada, direção validada', async () => {
  const { normalizarLeitura, leituraMacroV1316, SISTEMA_SCHWARTZ } = await cons();
  const ok = [245, 180, 65, 2.2, 0.5, 9];
  const r = normalizarLeitura({ texto: 'O payroll veio 65 mil acima do esperado, 2,2 desvios. Isso empurra a Treasury para cima. O dólar deve ir a 6,40 amanhã.', confirma: 'Treasury segue acima do nível pré-dado.', invalida: 'Revisão forte para baixo.', direcao: { ativo: 'dolar', sentido: 'sobe' }, risco: 'x' }, ok, false);
  assert.ok(r);
  assert.doesNotMatch(r.texto, /6,40/);
  assert.match(r.texto, /65 mil acima/);
  assert.deepEqual(r.direcao, { ativo: 'dolar', sentido: 'sobe' });
  assert.equal(r.risco, '', 'Munger só em evento grande');
  assert.equal(r.ia, true);
  assert.equal(normalizarLeitura({ texto: 'curto', direcao: { ativo: 'petr4', sentido: 'sobe' } }, ok, false), null);
  assert.equal(normalizarLeitura({ texto: 'Leitura longa o bastante para passar no tamanho mínimo exigido.', direcao: { ativo: 'petr4', sentido: 'sobe' } }, ok, false).direcao, null);
  assert.match(SISTEMA_SCHWARTZ, /Não recomende compra ou venda/);
  assert.match(SISTEMA_SCHWARTZ, /frequência histórica como garantia/);
  let pedido = null;
  const fake = async (env, p, ed, validar, op) => { pedido = { p, ed, op }; const res = { texto: 'O dado veio acima do esperado em 65 mil e pressiona juros longos americanos.', confirma: 'a', invalida: 'b', direcao: { ativo: 'us10y', sentido: 'sobe' } }; validar(res); return { text: JSON.stringify({ resultado: res }), model: 'teste' }; };
  const out = await leituraMacroV1316({}, { evento_grande: true, numeros: { veio: 245 } }, ok, { generate: fake });
  assert.equal(out.direcao.ativo, 'us10y');
  assert.equal(pedido.op.json, true);
  assert.match(pedido.p, /"veio":245/);
});

test('v1316: Worker ligado (cron, rotas, ligação de serviço) e deploy testado', () => {
  const main = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  assert.match(main, /import \{cronDadoSaiu,cronPlacar,placarDevido,rotaDadosSaiu\} from '\.\/dado-saiu-v1316\.mjs'/);
  assert.match(main, /o\.waitUntil\(cronDadoSaiu\(/);
  assert.match(main, /\/v1\/dados-saiu\/voto/);
  const wr = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/wrangler.jsonc'), 'utf8');
  assert.match(wr, /"binding": "CONSELHO",\s*"service": "diario-screeners-quant",\s*"entrypoint": "InternoV1245"/);
  assert.match(fs.readFileSync(path.join(raiz, 'cloudflare/diario-screeners/worker-v1245.mjs'), 'utf8'), /async leituraMacro\(payload,numeros\)/);
  const src = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/dado-saiu-v1316.mjs'), 'utf8');
  assert.doesNotMatch(src, /supabase\.co|createClient|setInterval/);
});

test('v1316: sub-aba Saiu o dado no app — números, IA identificada, placar com amostra, votos com rótulo', () => {
  const DS = require('../src/shared/dados-saiu-v1316.js');
  const h = DS.html({ placar: { schwartz: { n: 14, acertos: 9, desde: '2026-12-07', porEvento: {} } }, itens: [
    { id: '77', p: 'US', t: 'Payroll', em: '2026-12-04T13:30:00Z', atual: 245, proj: 180, ant: 150, un: '', escala: 'K', est: { surpresa: 65, z: 2.2, n: 24 }, reacao: [], leitura: { texto: 'Leitura de teste com tamanho suficiente.', direcao: { ativo: 'dolar', sentido: 'sobe' } }, resultado: { d1: 0.42, acerto: true }, votos: { up: 3, down: 1 } }] });
  assert.match(h, /acertou <span class="ds-num">9 de 14<\/span> direções/);
  assert.match(h, /amostra pequena/);
  assert.match(h, /\+65K/);
  assert.match(h, /gerado por IA/);
  assert.match(h, /👍 Sim/);
  assert.match(h, /aria-pressed="false"/);
  const mtv = fs.readFileSync(path.join(raiz, 'src/navigation/mesa-tv-v1244.js'), 'utf8');
  assert.match(mtv, /\['dados', '🧠 Saiu o dado'\]/);
  assert.match(mtv, /diario:dados-saiu/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8'), /src\/shared\/dados-saiu-v1316\.js/);
  assert.doesNotMatch(fs.readFileSync(path.join(raiz, 'src/shared/dados-saiu-v1316.js'), 'utf8'), /supabase\.co|createClient|setInterval/);
});

test('v1400: regras globais — z-score sem contradição, formatação condicional por unidade, invalidação de cache e prompt PT-BR pós-dado', async () => {
  const { fmtValor, rotuloDesvio, montarAlerta, cronDadoSaiu } = await mod();
  const { normalizarLeitura, SISTEMA_SCHWARTZ } = await cons();
  const DS = require('../src/shared/dados-saiu-v1316.js');

  // 1) Formatação condicional por unidade
  assert.equal(fmtValor(40, '%', ''), '40,00%');
  assert.equal(fmtValor(30.2, '%', ''), '30,20%');
  assert.equal(fmtValor(51.2, '', ''), '51,2');
  assert.equal(fmtValor(122, '$', 'B'), '122,0B $');
  assert.equal(fmtValor(117.5, '$', 'B'), '117,5B $');
  assert.equal(fmtValor(180, '', 'K'), '180K');

  // 2) z-score sem contradição de sinal
  assert.equal(rotuloDesvio(-0.3, 0.0, true), '0,0 desvio · em linha');
  assert.equal(rotuloDesvio(-0.3, -0.4, true), '0,4 desvio abaixo do esperado');
  assert.equal(rotuloDesvio(1.8, 1.2, true), '1,2 desvio acima do esperado');

  // 3) Frontend card: percentual 2 casas + p.p. + 0,0 desvio · em linha
  const card = DS.itemHtml({ id: '99', p: 'CN', t: 'Exports YoY', em: '2026-12-08T03:00:00Z', atual: 30.2, proj: 30.5, ant: 40, un: '%', escala: '', est: { surpresa: -0.3, z: 0.0, n: 18 }, reacao: [], votos: { up: 0, down: 0 } });
  assert.match(card, /30,50%/);
  assert.match(card, /30,20%/);
  assert.match(card, /40,00%/);
  assert.match(card, /−0,30 p\.p\./);
  assert.match(card, /0,0<\/span> desvio · em linha/);
  assert.doesNotMatch(card, /0,0<\/span> desvio acima/);

  // 4) Telegram montarAlerta: sem contradição
  const tg = montarAlerta({ p: 'CN', t: 'Balance of Trade', orig: 'Balance of Trade', em: '2026-12-08T03:00:00Z', per: 'Nov', atual: 117.5, proj: 122, ant: 110, un: '$', escala: 'B', est: { surpresa: -4.5, z: -0.8, n: 20, desde: '2024-01-01T00:00:00Z' } });
  assert.match(tg, /122,0B \$/);
  assert.match(tg, /117,5B \$/);
  assert.match(tg, /0,8 desvio abaixo do esperado/);

  // 5) Prompt Schwartz: PT-BR, pós-divulgação, p.p., Balança Comercial, ativos dinâmicos + filtro pré-evento
  assert.match(SISTEMA_SCHWARTZ, /português do Brasil \(PT-BR\)/);
  assert.match(SISTEMA_SCHWARTZ, /MODO PÓS-DIVULGAÇÃO/);
  assert.match(SISTEMA_SCHWARTZ, /pontos percentuais \(p\.p\.\)/);
  assert.match(SISTEMA_SCHWARTZ, /menor entrada \(oferta\) de dólares/);
  assert.match(SISTEMA_SCHWARTZ, /WDO/);
  assert.match(SISTEMA_SCHWARTZ, /USD\/CNH/);
  const norm = normalizarLeitura({ texto: 'O superávit veio abaixo do esperado em 4,5 bi. O resultado será confirmado às 10h30 no relatório oficial.', confirma: 'DXY acima da máxima.', invalida: 'USD/CNH perde mínima.', direcao: { ativo: 'dxy', sentido: 'sobe' } }, [4.5], false);
  assert.ok(norm);
  assert.doesNotMatch(norm.texto, /será confirmado às/i);

  // 6) Invalidação de cache na virada/atualização do dado Veio
  const env = { NEWS_CACHE: kv() };
  env.NEWS_CACHE.m.set('diario:agenda:v1:0', JSON.stringify({ eventos: [{ id: '88', p: 'US', imp: 1, t: 'CPI', orig: 'CPI YoY', em: new Date(T0).toISOString() }] }));
  let atualFeed = 3.1;
  const f = async (u) => {
    if (String(u).includes('economic-calendar')) {
      const de = Date.parse(new URL(u).searchParams.get('from'));
      if (de > T0 - 2 * 3600e3) return new Response(JSON.stringify({ result: [{ id: '88', country: 'US', title: 'CPI YoY', date: new Date(T0).toISOString(), actual: atualFeed, forecast: 3.0, previous: 2.9, unit: '%' }] }));
      return new Response(JSON.stringify({ result: [] }));
    }
    return new Response('{}', { status: 404 });
  };
  const local = async () => new Response(JSON.stringify(merc({ dolar: 5.7, dxy: 104, us10y: 4.2 }, T0 + 5 * 60e3)));
  const a1 = await cronDadoSaiu(T0 + 6 * 60e3, env, f, local);
  assert.equal(a1.length, 1);
  const a2 = await cronDadoSaiu(T0 + 8 * 60e3, env, f, local);
  assert.equal(a2.length, 0, 'mesmo valor não regenera');
  atualFeed = 3.4; // feed atualizou o dado Veio!
  const a3 = await cronDadoSaiu(T0 + 10 * 60e3, env, f, local);
  assert.equal(a3.length, 1, 'novo valor Veio invalida cache e regenera');
  const regAtual = JSON.parse(env.NEWS_CACHE.m.get('diario:dados-saiu:v1'))[0];
  assert.equal(regAtual.atual, 3.4);
});
