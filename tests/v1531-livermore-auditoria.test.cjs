'use strict';
// v1531 fase 3: Livermore como especialista técnico independente (POST /v1/analista-grafico, sem economista, sem notícias, sem histórico),
// auditoria exclusiva dos números (chat e Conselho do Research) e conferência dos dados antes de publicar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const ROOT = path.join(__dirname, '..');
const IC = require('../src/shared/indicadores-centrais-v1531.js');
const ENG = require('../src/analysis/tecnico-engine.js');
globalThis.DiarioTecnicoEngine = ENG;
const AM = require('../src/analysis/analista-ia-motor-v1502.js');
const L = require('../src/shared/livermore-tecnico-v1531.js');
const MV = require('../src/shared/conselho-multi-v1530.js');
const MODELO = require('../src/analysis/analises-modelo.js');

/* Série diária determinística que termina há 6 dias (candles todos fechados), sem fins de semana. */
function serie(n = 320, seed = 7, fimMs = Date.now() - 6 * 864e5) {
  let s = seed; const r = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const ts = []; let t = Math.floor(fimMs / 864e5) * 864e5;
  while (ts.length < n) { const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) ts.unshift(t); t -= 864e5; }
  const out = []; let p = 30;
  for (let i = 0; i < n; i++) {
    const o = p, c = Math.max(5, o * (1 + Math.sin(i / 22) * 0.012 + 0.0006 + (r() - 0.5) * 0.03));
    out.push([ts[i] / 1000, +o.toFixed(2), +(Math.max(o, c) * (1 + r() * 0.012)).toFixed(2), +(Math.min(o, c) * (1 - r() * 0.012)).toFixed(2), +c.toFixed(2), Math.round(2e6 * (0.6 + r()))]);
    p = c;
  }
  return out;
}
const STATUS5 = ['CONFIRMADO', 'DIVERGENTE', 'NÃO VERIFICÁVEL', 'DADO PARCIAL', 'DADO DESATUALIZADO'];

/* ---------- peças puras ---------- */
test('detectarAuditoria: pedidos de conferência de números sim; teses e fundamentos não', () => {
  for (const t of ['PRIO3 apenas auditoria do IFR 33,1 e 41,68', 'AUDITORIA PRIO3', 'TÉCNICO PRIO3 apenas auditoria', 'só auditoria de PRIO3', 'conferir os valores do IFR de PETR4', 'verificar cálculo do IFR14 de VALE3', 'comparar valores de IFR entre módulos PRIO3', 'investigar divergência do RSI de PRIO3', 'validar o IFR e as médias de PRIO3', 'auditar PRIO3'])
    assert.equal(L.detectarAuditoria(t), true, t);
  for (const t of ['@livermore PRIO3 análise técnica', 'valide minha tese de PRIO3', 'conferir balanço e lucro da PRIO3', 'o que é IFR?', 'Graham, Munger e Livermore: analisem PRIO3'])
    assert.equal(L.detectarAuditoria(t), false, t);
});
test('extrairValores: "IFR 33,1 e 41,68", preço, médias; ignora "IFR 14 períodos"', () => {
  assert.deepEqual(L.extrairValores('PRIO3 apenas auditoria do IFR 33,1 e 41,68').map((x) => [x.indicador, x.valor, x.casas]), [['IFR14', 33.1, 1], ['IFR14', 41.68, 2]]);
  assert.deepEqual(L.extrairValores('preço R$ 12,34 e MM200 de 10.5').map((x) => [x.indicador, x.valor]), [['preço', 12.34], ['MM200', 10.5]]);
  assert.deepEqual(L.extrairValores('IFR 14 períodos de PRIO3'), []);
});
test('modelo do Conselho: AUDITORIA PRIO3 e "TÉCNICO PRIO3 apenas auditoria"; modos antigos intactos', () => {
  assert.deepEqual([MODELO.command('AUDITORIA PRIO3').modo, MODELO.command('AUDITORIA PRIO3').tickers, MODELO.command('AUDITORIA PRIO3').auditoria], ['AUDITORIA', ['PRIO3'], true]);
  assert.equal(MODELO.command('TÉCNICO PRIO3 apenas auditoria').auditoria, true);
  assert.deepEqual(MODELO.command('TÉCNICO PETR4').tickers, ['PETR4']);
  assert.equal(MODELO.command('TÉCNICO PETR4').auditoria, undefined);
  assert.deepEqual(MODELO.command('COMPARE PETR4 VALE3').tickers, ['PETR4', 'VALE3']);
  assert.equal(MODELO.command('MODO PROVA CB').modulo, 'CB');
  assert.throws(() => MODELO.command('AUDITORIA'), /ticker/);
  assert.throws(() => MODELO.command('XYZ PETR4'), /Use ANALISE/);
});

function baseConf(extra = {}, rows = serie()) {
  const agora = Date.now(), v = IC.velas(rows, { ativo: 'PRIO3', timeframe: '1d', fonte: 'teste', agora, ...(extra.vel || {}) }), pk = IC.pacote(v, {});
  const fech = L.candlesFechados(rows, { ativo: 'PRIO3', fonte: 'teste', agora, IC, ...(extra.vel || {}) });
  const ctx = AM.preparar({ candles: fech, ticker: 'PRIO3', mercado: 'BR', bolsa: 'B3', tf: '1d', fonte: 'teste', agora });
  const conf = L.conferir({ ticker: 'PRIO3', pacote: pk, rows: fech, IC, ENG, AM, indicadoresMotor: ctx.indicadores, dataMotor: new Date(ctx.dados.ate).toISOString().slice(0, 10), tendenciaMotor: ctx.tendencia.estrutura, snapshot: extra.snapshot, usuario: extra.usuario || [] });
  return { pk, ctx, conf, fech };
}

test('conferir/auditar: os cinco estados do validador, valores do usuário e divergências listadas', () => {
  const hoje = new Date().toISOString().slice(0, 10);
  // série cujo último candle é o dia corrente com o mercado aberto -> DADO PARCIAL
  const rowsHoje = serie(320, 7, Date.now()); rowsHoje[rowsHoje.length - 1][0] = Math.floor(Date.parse(hoje + 'T00:00:00Z') / 1000);
  const parc = baseConf({ vel: { mercadoAberto: true } }, rowsHoje);
  assert.equal(parc.pk.parcial, true);
  assert.ok(parc.conf.validacao.resumo['DADO PARCIAL'] >= 1, 'preço com candle parcial');
  const { pk, conf } = baseConf({ snapshot: { preco_referencia: '30,5', rsi_14: 41.68, tecnicos_em: '2020-01-02T10:00:00Z' }, usuario: L.extrairValores('IFR 33,1 e 41,68') });
  const a = L.auditar({ conferencia: conf, pacote: pk });
  const por = Object.fromEntries(a.itens.map((i) => [i.indicador, i]));
  assert.equal(por['MM20'].status, 'CONFIRMADO');
  assert.equal(por['preço'].status, 'DADO DESATUALIZADO', 'snapshot de 2020 não é tratado como divergência nem como igual');
  assert.equal(por['Volume financeiro estimado'].status, 'CONFIRMADO', 'v1533: a conta volume × fechamento é conferida nos candles brutos e no tecnico-engine (continua estimativa, não o financeiro oficial)');
  // v1533: a causa raiz era comparar Wilder (central) com a média simples da regra do Técnico sob o mesmo nome "ATR14"; agora cada metodologia tem nome próprio.
  assert.equal(por['ATR14'].status, 'CONFIRMADO', 'Wilder × Wilder (tecnico-engine metrics.atr14Wilder, motor do Livermore)');
  assert.equal(por['ATR14 (média simples · regra do Técnico)'].status, 'CONFIRMADO');
  for (const k of ['dado', 'valor', 'fonte', 'metodologia', 'status', 'explicacao', 'divergencias']) assert.ok(k in por['IFR14'], k);
  assert.ok(a.itens.every((i) => STATUS5.includes(i.status)));
  const fibA = a.itens.filter((i) => /^Fib fa-\S+ âncora A$/.test(i.indicador)); // v1533: um item por conjunto (ancoras_id)
  assert.ok(fibA.length >= 1 && fibA.every((i) => i.valor.includes('em 20') && /candle \d+@\d+/.test(i.valor)), 'âncoras com data e id do candle');
  // valores citados: 33,1 bate com o central? (série sintética: IFR alto) -> pelo menos um valor DIVERGENTE do central e 41,68 bate com o screener
  assert.equal(a.usuario.length, 2);
  const u2 = a.usuario[1];
  assert.ok(u2.diverge_de.includes(L.MOD.central));
  assert.ok(u2.comparacoes.some((c) => c.modulo === L.MOD.screener && c.status === 'CONFIRMADO'), '41,68 = valor do snapshot do screener');
  assert.ok(a.limitacoes.length >= 3 && a.naoVerificaveis.length >= 1);
  const html = L.auditoriaHtml(a);
  for (const t of ['Dado analisado', 'Valor encontrado', 'Fonte', 'Metodologia', 'Resultado da conferência', 'Divergências', 'Dados não verificáveis', 'Limitações', 'valor citado pelo usuário', ...STATUS5]) assert.match(html, new RegExp(t), t);
  assert.match(html, /lv1531-num/);
  const resp = L.respostaAuditoria(a);
  assert.equal(resp.auditoria_v1531.nenhumRelatorio, true);
  assert.deepEqual(resp.fatos, []); assert.deepEqual(resp.o_que_observar, []);
});

test('avisoCritico: preço/IFR/data DIVERGENTE ou DESATUALIZADO viram aviso; nunca escolhe valor', () => {
  const { pk, conf } = baseConf({ snapshot: { preco_referencia: 31, rsi_14: 50, tecnicos_em: '2020-01-02' } });
  const val = L.validacaoCompacta(conf);
  assert.match(L.avisoCritico(val), /^ATENÇÃO — conferência dos dados: .*DADO DESATUALIZADO/);
  assert.match(L.avisoCritico(val), /Nenhum valor foi escolhido/);
  const ok = baseConf({}).conf;
  assert.equal(L.avisoCritico(L.validacaoCompacta(ok)), '');
  const r = L.respostaLivermore({ pacote: pk, ia: null, leitura: { oportunidade: 'sem_setup', conclusao: 'Sem setup técnico neste período.', secoes: [{ titulo: 'Plano operacional', linhas: ['Sem topo e fundo.'] }] }, validacao: val, conferencia: conf, aviso: 'sem conexão', totalCandidatas: 3, idsUsados: ['lv-a'] });
  assert.match(r.resumo, /^ATENÇÃO/); assert.match(r.resumo, /Sem IA, só o método de Livermore no motor técnico/);
  assert.equal(r.livermore_v1531.soMotor, true); assert.equal(r.confianca, 'baixa');
});

test('ligações no código: caminho técnico do Livermore, auditoria exclusiva e referência comum', () => {
  const core = fs.readFileSync(path.join(ROOT, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  assert.match(core, /\/v1\/analista-grafico/);
  assert.match(core, /else if\(livTec1531\)\{[\s\S]*?aureaLivermoreV1531\(tk1048,dossie,q,controller\.signal,titular\)/);
  assert.match(core, /detectarAuditoria\?\.\(opt\.pergunta\|\|e\)&&aureaTickerBrV1531\(opt\.rota\|\|null,opt\.pergunta\|\|e\)\)return aureaAuditoriaV1531/);
  assert.match(core, /if\(id==="livermore"&&tk1048&&!rotaBase\.tema&&!a\)return aureaLivermoreV1531/);
  assert.match(core, /REFERÊNCIA DE DADOS COMUM A TODOS OS ESPECIALISTAS/);
  const idx = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  assert.match(idx, /src\/shared\/livermore-tecnico-v1531\.js/);
  const rodada = MV.rodada([{ id: 'graham', status: 'ok', resposta: { resumo: 'parecer de graham com texto suficiente' } }], { assinatura: 'ic1531-abc', data_referencia: '2026-12-10' });
  assert.match(rodada.resumo, /série ic1531-abc/); assert.match(rodada.pareceres[0].base, /^série ic1531-abc/);
});

/* ---------- navegador ---------- */
const ROWS = serie();
async function abrir(browser, base, viewport) {
  const p = await browser.newPage({ viewport: viewport || { width: 390, height: 844 } });
  const estado = { posts: [], modo: 'ok', erros: [], pesquisa: 0 };
  p.on('pageerror', (e) => estado.erros.push(e.message));
  p.on('request', (r) => { if (/\/functions\/v1\/pesquisa/.test(r.url())) estado.pesquisa++; });
  await p.route('https://**', (r) => r.abort());
  await p.route('**/v1/analista-grafico', async (route) => {
    const req = route.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = req.postDataJSON(); estado.posts.push({ body, auth: req.headers()['authorization'] });
    if (estado.modo === '503') return route.fulfill({ status: 503, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: false, motivo: 'ia_indisponivel', erro: 'A IA não respondeu agora (cota gratuita).', restantes: 3 }) });
    if (estado.modo === '429') return route.fulfill({ status: 429, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: false, motivo: 'limite_diario', erro: 'Limite diário do Analista IA atingido (30 análises por dia).' }) });
    const ids = body.candidatas.slice(0, 4).map((c) => c.id);
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, modelo: 'teste', restantes: 25, resultado: {
      resumo: 'Estrutura técnica lida pelo método de Livermore sobre as candidatas do motor, sem macro nem notícias.', ids, justificativas: Object.fromEntries(ids.map((i) => [i, 'Marcação relevante do método.'])),
      enquadrar: 'recente', foco: ids[0], zoom: null, sugerirPeriodo: null, faltam: ['volume financeiro oficial'], conclusao: 'Aguardar confirmação no gatilho antes de qualquer cenário comprador.', tendencia: 'alta', estrutura: 'Topos e fundos ascendentes na escala diária.',
      leitura: ['IFR14 elevado indica força compradora com risco de exaustão.'], plano: { gatilho: 'Fechamento acima do último topo', stop: 'Perda do último fundo', alvos: 'Projeção da perna anterior', relacao: '2 vezes o risco' }, cenarios: { rompimento: 'Fechamento acima do topo com volume relativo > 1', invalidacao: 'Fechamento abaixo do último fundo' }, oportunidade: 'aguardando' } }) });
  });
  await p.goto(base + '/');
  await p.waitForTimeout(2500);
  return { p, estado };
}
async function preparar(p, opt = {}) {
  await p.evaluate(({ rows, snap }) => {
    window.__t = { anx: [], debate: [], web: 0, doss: 0 };
    const T = window.__t;
    window.anxCall = async (e) => { const id = (String(e.texto).match(/ao especialista (\w+)/) || [])[1] || 'nenhuma'; T.anx.push({ id: id.toLowerCase(), hist: (e.hist || []).length, texto: String(e.texto) }); await new Promise((r) => setTimeout(r, 30)); return { resposta: { titulo: 'Parecer ' + id, resumo: 'Leitura própria de ' + id + ' sobre PRIO3 com base nos dados.', veredito: 'neutro', fatos: ['fato de ' + id], explicacao: ['método de ' + id] } }; };
    window.aureaDebateCallV1013 = async (dados) => {
      T.debate.push({ fase: dados.fase, ctx: String(dados.contexto_publico || ''), rodada: dados.rodada || null, em: performance.now() });
      if (dados.fase === 'graham') return { resultado: { titulo: 'Graham', resumo: 'Leitura própria de graham sobre PRIO3.', veredito: 'neutro', explicacao: ['margem de segurança'] }, modelo: 'teste' };
      const ids = dados.rodada.pareceres.filter((p) => p.status === 'parecer').map((p) => p.id);
      return { resultado: { sintese: 'Síntese da Áurea sobre ' + ids.join(','), convergencias: [], divergencias: [], alternativo: 'x', confirmacao: 'y', invalidacao: 'z', lacunas: [] }, modelo: 'teste' };
    };
    window.aureaDossieV1048 = async (tk) => { T.doss++; const d = aureaDossieCalcV1048(tk, rows, ''); d._candles = rows; return d; };
    window.aureaWebV1435 = async () => { T.web++; return { texto: '\n[NOTICIA_WEB_TESTE]', total: 1, fontes: [] }; };
    window.tok = async () => {};
    SESS = { at: 'tok'.repeat(20), exp: Date.now() + 9e6, uid: 'u1', projectUrl: (cfg() || {}).url || '' };
    window.DiarioMacroFiscal = () => ({ brasil: { selic_meta: { valor: 14.75, data: '2026-12-10' } }, mundo: {} });
    if (snap) window.DiarioAnalisesPlus = Object.assign({}, window.DiarioAnalisesPlus, { rowsMap: () => new Map([['PRIO3', { raw: snap }]]) });
  }, { rows: ROWS, snap: opt.snap || null });
}
async function perguntar(p, q) {
  return p.evaluate(async (q) => {
    const antes = ECO.l.length;
    await window.ecoPergunta(q, {});
    const it = ECO.l[ECO.l.length - 1];
    const copia = JSON.parse(JSON.stringify(it)); if (copia.r) delete copia.r.dossie_v1048;
    return { novos: ECO.l.length - antes, it: copia, err: ECO.err, T: window.__t };
  }, q);
}
async function html(p, sel) {
  await p.evaluate(() => { let c = document.getElementById('t1531'); if (!c) { c = document.createElement('div'); c.id = 't1531'; document.body.prepend(c); } c.innerHTML = vEco(''); });
  return p.evaluate((s) => document.querySelector(s)?.textContent || '', sel);
}

test('F: @livermore PRIO3 análise técnica -> um POST ao analista-grafico, zero economista, sem histórico/notícias; fallbacks sem IA', { timeout: 180000 }, async () => withApp(async (browser, base) => {
  const { p, estado } = await abrir(browser, base);
  await preparar(p);
  // histórico de outra resposta no chat: NÃO pode chegar ao Livermore
  await p.evaluate(() => { ECO.l.push({ id: 'h1', q: 'pergunta anterior', em: new Date().toISOString(), r: { resumo: 'RESPOSTA_ANTERIOR_AUREA texto longo o bastante', explicacao: [] }, por: 'graham', privado: false, livros: false }); });
  const r = await perguntar(p, '@livermore PRIO3 análise técnica');
  assert.equal(r.err, '');
  assert.equal(estado.posts.length, 1, 'exatamente um POST');
  const post = estado.posts[0], b = post.body;
  assert.match(post.auth, /^Bearer tok/);
  assert.equal(b.agente, 'livermore'); assert.equal(b.acao, 'completa');
  assert.equal(r.T.anx.length, 0, 'zero chamada do economista');
  assert.equal(r.T.debate.length, 0); assert.equal(r.T.web, 0, 'sem pesquisa de notícias');
  const corpo = JSON.stringify(b);
  assert.ok(!/RESPOSTA_ANTERIOR_AUREA|NOTICIA_WEB_TESTE|"hist"/.test(corpo), 'sem histórico, sem notícias, sem resposta da Áurea');
  assert.ok(!('contexto' in b) || b.contexto === undefined);
  const r1 = r.it.r;
  assert.equal(r1.titulo, 'Livermore · leitura técnica');
  // indicadores centrais no que foi enviado
  const ifr = Math.round(IC.pacote(IC.velas(ROWS, { ativo: 'PRIO3', timeframe: '1d', fonte: 'histórico diário do app' }), {}).ifr.valor * 10) / 10;
  assert.equal(b.mercado.indicadores.rsi14, ifr, 'IFR enviado = IFR da definição central');
  assert.equal(b.mercado.ativo.ticker, 'PRIO3'); assert.equal(b.mercado.ativo.periodo, '1d');
  assert.ok(b.candidatas.length >= 1 && b.candidatas.every((c) => c.id.startsWith('lv-')));
  // resposta mapeada
  assert.equal(r1.livermore_v1531.fonte, 'analista-grafico'); assert.equal(r1.livermore_v1531.soMotor, false); assert.equal(r1.livermore_v1531.ia_usada, true);
  assert.match(r1.livermore_v1531.assinatura, /^ic1531-/); assert.equal(r1.livermore_v1531.restantes, 25);
  assert.ok(r1.livermore_v1531.candidatas.usadas.length >= 1 && r1.livermore_v1531.candidatas.total >= r1.livermore_v1531.candidatas.usadas.length);
  assert.match(r1.resumo, /Estrutura técnica lida pelo método de Livermore/);
  assert.ok(r1.fatos.some((x) => /^IFR14 .*Wilder.*período 14; timeframe 1d \(diário\); candle fechado de 20\d\d-\d\d-\d\d/.test(x)), 'IFR com método, período, timeframe e candle');
  assert.ok(r1.fatos.some((x) => /^Preço/.test(x)) && r1.fatos.some((x) => /^MM200/.test(x)) && r1.fatos.some((x) => /^RVOL/.test(x)) && r1.fatos.some((x) => /^OBV/.test(x)) && r1.fatos.some((x) => /^ATR14/.test(x)));
  assert.ok(r1.fatos.some((x) => /^Tendência/.test(x)) && r1.fatos.some((x) => /^Fibonacci/.test(x)));
  assert.ok(r1.o_que_observar.some((x) => /^Gatilho \(condição\)/.test(x)) && r1.o_que_observar.some((x) => /Invalidação/.test(x)) && r1.o_que_observar.some((x) => /vezes o risco/.test(x)), 'plano como condições');
  assert.match(r1.veredito, /Oportunidade técnica: aguardando/);
  assert.ok(r1.lacunas.includes('volume financeiro oficial'));
  assert.equal(r1.fibonacci_v1531.disponivel, true);
  for (const k of ['A', 'B']) assert.ok(r1.fibonacci_v1531.ancoras[k].data && Number.isFinite(r1.fibonacci_v1531.ancoras[k].preco) && r1.fibonacci_v1531.ancoras[k].base, 'âncora ' + k);
  assert.match(r1.fibonacci_v1531.formula, /ΔAB/);
  assert.ok(r1.validacao_v1531.itens.length >= 8 && r1.validacao_v1531.referencia.assinatura === r1.livermore_v1531.assinatura);
  const texto = await html(p, '.eco-it');
  assert.match(texto, /Conferência dos dados/); assert.match(texto, /Livermore · leitura técnica/);

  // conferência antes de publicar: snapshot do screener defasado -> aviso visível no resumo
  await preparar(p, { snap: { preco_referencia: '30,5', rsi_14: 40, tecnicos_em: '2020-01-02T10:00:00Z' } });
  const rC = await perguntar(p, '@livermore PRIO3 análise técnica');
  assert.match(rC.it.r.resumo, /^ATENÇÃO — conferência dos dados: .*DADO DESATUALIZADO/);
  assert.equal(rC.it.r.validacao_v1531.itens.find((i) => i.indicador === 'preço').status, 'DADO DESATUALIZADO');
  assert.equal(rC.it.r.confianca, 'baixa');
  assert.equal(rC.T.anx.length, 0);

  // IA indisponível (503): leitura determinística rotulada, ainda sem economista
  estado.modo = '503'; estado.posts.length = 0;
  await preparar(p);
  const r2 = await perguntar(p, '@livermore PRIO3 análise técnica');
  assert.equal(estado.posts.length, 1);
  assert.equal(r2.T.anx.length, 0, 'fallback não usa o economista');
  assert.equal(r2.it.r.livermore_v1531.soMotor, true); assert.equal(r2.it.r.livermore_v1531.ia_usada, false); assert.equal(r2.it.r.livermore_v1531.restantes, 3);
  assert.match(r2.it.r.resumo, /Sem IA, só o método de Livermore no motor técnico/);
  assert.ok(r2.it.r.explicacao.length >= 1 && r2.it.r.fatos.length >= 8);
  assert.match(r2.it.r.fibonacci_v1531.ancoras.A.data, /^20\d\d-/);
  // limite diário (429)
  estado.modo = '429'; await preparar(p);
  const r3 = await perguntar(p, '@livermore PRIO3 análise técnica');
  assert.equal(r3.T.anx.length, 0); assert.match(r3.it.r.resumo, /Limite diário/);
  // sem sessão: nenhuma chamada de rede, ainda determinístico
  estado.modo = 'ok'; estado.posts.length = 0; await preparar(p);
  await p.evaluate(() => { SESS = null; });
  const r4 = await perguntar(p, '@livermore PRIO3 análise técnica');
  assert.equal(estado.posts.length, 0); assert.equal(r4.T.anx.length, 0); assert.match(r4.it.r.resumo, /entre na sua conta/);
  // sem candles: não cai no economista
  await preparar(p); await p.evaluate(() => { window.aureaDossieV1048 = async () => null; });
  const r5 = await perguntar(p, '@livermore PRIO3 análise técnica');
  assert.equal(r5.T.anx.length, 0); assert.equal(estado.posts.length, 0); assert.match(r5.it.r.resumo, /não encontrou dados para PRIO3/);
  // Livermore sem ticker (pergunta conceitual): caminho de sempre, pelo economista
  await preparar(p);
  const r6 = await perguntar(p, '@livermore o que é pullback em análise técnica?');
  assert.deepEqual(r6.T.anx.map((x) => x.id), ['livermore']); assert.equal(estado.posts.length, 0);
  assert.deepEqual(estado.erros, []);
}));

test('G: auditoria exclusiva no chat e no formulário do Conselho (sem economista, sem IA, sem relatório)', { timeout: 180000 }, async () => withApp(async (browser, base) => {
  const { p, estado } = await abrir(browser, base);
  await preparar(p, { snap: { preco_referencia: '30,5', rsi_14: 41.68, tecnicos_em: '2020-01-02T10:00:00Z' } });
  const r = await perguntar(p, 'PRIO3 apenas auditoria do IFR 33,1 e 41,68');
  assert.equal(r.err, '');
  assert.equal(r.T.anx.length, 0); assert.equal(r.T.debate.length, 0); assert.equal(r.T.web, 0); assert.equal(estado.posts.length, 0, 'nem analista-grafico');
  assert.equal(r.it.por, 'auditoria');
  const a = r.it.r.auditoria_v1531;
  assert.ok(a && a.nenhumRelatorio && a.nenhumaIA);
  assert.deepEqual(r.it.r.fatos, []); assert.deepEqual(r.it.r.o_que_observar, []); assert.equal(r.it.r.livermore_v1531, undefined);
  assert.equal(a.usuario.length, 2);
  assert.ok(a.usuario.every((u) => u.diverge_de.includes('motor central (indicadores-centrais v1531)')), 'IFR citado × central: divergência listada');
  assert.ok(a.usuario[1].bate_com.includes('snapshot do screener'));
  assert.ok(a.itens.every((i) => i.status !== 'DIVERGENTE'), 'v1533: sem divergência espúria (ATR, tendência e Fibonacci comparados like-with-like)');
  assert.ok(a.itens.some((i) => i.status === 'CONFIRMADO') && a.itens.some((i) => i.status === 'NÃO VERIFICÁVEL') && a.itens.some((i) => i.status === 'DADO DESATUALIZADO'));
  const t = await html(p, '.eco-it');
  for (const s of STATUS5) assert.match(t, new RegExp(s));
  for (const s of ['Dado analisado', 'Valor encontrado', 'Fonte', 'Metodologia', 'Resultado da conferência', 'Divergências', 'Dados não verificáveis', 'Limitações', 'valor citado pelo usuário']) assert.match(t, new RegExp(s));
  assert.ok(!/Fatos confirmados|O que observar|Cenários/.test(t), 'sem relatório técnico padrão');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  // auditoria com vários especialistas citados continua exclusiva
  await preparar(p);
  const rm = await perguntar(p, 'Graham, Munger e Livermore: auditoria do IFR de PRIO3');
  assert.equal(rm.it.por, 'auditoria'); assert.equal(rm.T.anx.length + rm.T.debate.length, 0); assert.equal(rm.it.r.multi_v1530, undefined);
  // Conselho (Research): "AUDITORIA PRIO3" e "TÉCNICO PRIO3 apenas auditoria"
  await p.evaluate(() => { DiarioRotas.navigate('analises'); });
  await p.waitForTimeout(500);
  for (const cmd of ['AUDITORIA PRIO3', 'TÉCNICO PRIO3 apenas auditoria']) {
    await preparar(p);
    await p.evaluate((c) => { DiarioAnalises.command(c); }, cmd);
    await p.waitForTimeout(300);
    await p.evaluate(() => document.getElementById('an-form').requestSubmit());
    await p.waitForSelector('#an-aurea-aba-1507 .lv1531-aud', { timeout: 20000 });
    const painel = await p.evaluate(() => ({ t: document.querySelector('#an-aurea-aba-1507').textContent, n: document.querySelectorAll('#an-aurea-aba-1507 .lv1531-item').length, tit: document.querySelector('#an-aurea-aba-1507 h3').textContent, anx: window.__t.anx.length, deb: window.__t.debate.length }));
    assert.ok(painel.n >= 20, cmd + ': itens ' + painel.n); assert.equal(painel.anx + painel.deb, 0); assert.match(painel.tit, /Auditoria técnica/);
    for (const s of ['CONFIRMADO', 'DIVERGENTE', 'NÃO VERIFICÁVEL']) assert.match(painel.t, new RegExp(s));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  }
  assert.equal(estado.pesquisa, 0, 'nenhum trabalho criado no servidor (Pesquisa)');
  assert.equal(estado.posts.length, 0);
  // axe (WCAG 2.1 AA) quando a rede local permitir
  await p.unroute('https://**');
  const temAxe = await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' }).then(() => true, () => false);
  if (temAxe) assert.deepEqual(await p.evaluate(async () => (await axe.run('#an-aurea-aba-1507', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => x.id + ':' + x.nodes.length)), []);
  assert.deepEqual(estado.erros, []);
}));

test('I: Graham + Munger + Livermore + Schwartz — Livermore via analista-grafico, mesma referência para todos, consolidação uma vez no fim', { timeout: 180000 }, async () => withApp(async (browser, base) => {
  const { p, estado } = await abrir(browser, base);
  await preparar(p);
  const r = await perguntar(p, 'Graham, Munger, Livermore e Schwartz: analisem PRIO3');
  assert.equal(r.err, '');
  const m = r.it.r.multi_v1530, T = r.T;
  assert.deepEqual(m.pareceres.map((x) => [x.id, x.status]), [['graham', 'ok'], ['munger', 'ok'], ['livermore', 'ok'], ['schwartz', 'ok']]);
  assert.equal(estado.posts.length, 1); assert.equal(estado.posts[0].body.agente, 'livermore');
  assert.deepEqual(T.anx.map((x) => x.id).sort(), ['munger', 'schwartz'], 'o economista só para os outros');
  assert.equal(T.doss, 1, 'dossiê (candles + pacote central) buscado UMA vez');
  const assinatura = m.referencia.assinatura;
  assert.match(assinatura, /^ic1531-/);
  assert.ok(T.anx.every((x) => x.texto.includes(assinatura) && x.texto.includes('REFERÊNCIA DE DADOS COMUM')), 'Munger e Schwartz recebem a mesma assinatura');
  assert.ok(T.debate.find((d) => d.fase === 'graham').ctx.includes(assinatura), 'Graham também');
  assert.equal(m.pareceres[2].resposta.livermore_v1531.assinatura, assinatura, 'Livermore usou o mesmo pacote');
  const schwartz = T.anx.find((x) => x.id === 'schwartz');
  assert.match(schwartz.texto, /Dados oficiais atualizados BCB\/Global/, 'Schwartz recebe o bloco macro');
  assert.ok(T.anx.every((x) => x.hist === 0), 'sem histórico do chat nas chamadas individuais');
  assert.ok(!JSON.stringify(estado.posts[0].body).includes('NOTICIA_WEB_TESTE'), 'Livermore sem notícias');
  const cons = T.debate.filter((d) => d.fase === 'debate');
  assert.equal(cons.length, 1);
  assert.match(cons[0].rodada.resumo, new RegExp(assinatura)); assert.ok(cons[0].rodada.pareceres.every((x) => x.base.includes(assinatura)));
  assert.equal(cons[0].rodada.pareceres.filter((x) => x.status === 'parecer').length, 4);
  assert.ok(r.it.r.validacao_v1531 && r.it.r.validacao_v1531.itens.length >= 8);
  const t = await html(p, '.eco-it');
  assert.equal((t.match(/Referência de dados comum a todos os pareceres/g) || []).length, 1, 'referência mostrada uma vez');
  assert.match(t, /Conferência dos dados/);
  assert.deepEqual(estado.erros, []);
}));
