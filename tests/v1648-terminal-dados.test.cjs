'use strict';
// v1648: auditoria de dados do Terminal (src/terminal-pro-v1563.js) — confere as correções de dados, rótulos e unidades.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'terminal-pro-v1563.js'), 'utf8');

/** Recorta do código-fonte o trecho que começa em `inicio` até a chave que fecha o primeiro bloco. */
function recorta(inicio) {
  const i = SRC.indexOf(inicio);
  assert.ok(i >= 0, 'trecho não encontrado: ' + inicio);
  const a = SRC.indexOf('{', i);
  let d = 0;
  for (let j = a; j < SRC.length; j++) {
    if (SRC[j] === '{') d++;
    else if (SRC[j] === '}') { d--; if (d === 0) return SRC.slice(i, j + 1); }
  }
  throw new Error('bloco sem fechamento: ' + inicio);
}
const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

test('v1648 NEWS/TOP: link em n.l, hora de n.d, CVM achatado por ticker e aviso de feed atrasado', () => {
  assert.match(SRC, /u: n\.l \|\| n\.u \|\| n\.url \|\| n\.link \|\| '#'/);
  assert.match(SRC, /Date\.parse\(n\.d \|\| ''\)/);
  assert.match(SRC, /Object\.entries\(cvmCand\)\.forEach/);
  assert.match(SRC, /noticiasDesatualizado = d\.desatualizado === true/);
  assert.match(SRC, />atrasado<\/div>/);
});

test('v1648 FLUXO: linhas do mais novo p/ o mais velho, dias_no_mes e opções EWZ sem contratos inventados', () => {
  assert.match(SRC, /fl\.linhas\.slice\(0, 24\) : \[\]/);
  assert.doesNotMatch(SRC, /fl\.linhas\.slice\(-24\)\.reverse\(\)/);
  assert.match(SRC, /fl\.linhas\.slice\(0, 15\)\.reverse\(\)/);
  assert.match(SRC, /s\.slice\(0, 20\)\.reverse\(\)/);
  assert.match(SRC, /fl\.dias_no_mes != null/);
  assert.doesNotMatch(SRC, /fl\.sequencia_dias/);
  assert.doesNotMatch(SRC, /opcoes_tv\?\.total/);
  assert.match(SRC, /ewz\.opcoes_tv\?\.termo/);
});

test('v1648 ECST: YoY por data, CDI sem o mês corrente, IBC-Br rotulado e Selic com data futura', () => {
  assert.match(SRC, /const base = mapa\.get\(`\$\{Number\(m\[1\]\) - 1\}-\$\{m\[2\]\}`\)/);
  assert.doesNotMatch(SRC, /s\.slice\(12\)\.map\(\(p, i\) => \[p\[0\], \(p\[1\] \/ s\[i\]\[1\] - 1\) \* 100\]\)/);
  assert.match(SRC, /String\(p\[0\]\)\.slice\(0, 7\) < mesHojeBr/);
  assert.match(SRC, /IBC-Br \(mês × mesmo mês do ano anterior\)/);
  assert.doesNotMatch(SRC, /'IBC-Br \(12 meses\)'/);
  assert.match(SRC, /data: 'vigente'/);
});

test('v1648 ECST: yoy() pula mês sem base no ano anterior (série com 2025-10 faltando)', () => {
  const corpo = recorta('const yoy = (s) => {');
  const yoy = vm.runInNewContext('(' + corpo.replace(/^const yoy = /, '') + ')');
  const s = [['2024-09-01', 100], ['2024-10-01', 101], ['2024-11-01', 102], ['2025-09-01', 110], ['2025-11-01', 112.2], ['2026-10-01', 120]];
  const r = yoy(s);
  assert.equal(JSON.stringify(r.map((p) => p[0])), JSON.stringify(['2025-09-01', '2025-11-01']));
  assert.ok(Math.abs(r[0][1] - 10) < 1e-9);
  assert.ok(Math.abs(r[1][1] - 10) < 1e-9);
});

test('v1648 COPOM: Focus semanal por data, anos das chaves e data da série', () => {
  assert.doesNotMatch(SRC, /\['2026', '2027', '2028'\]\.map/);
  assert.match(SRC, /Object\.keys\(fSer\)\.filter\(\(k\) => \/\^\\d\{4\}\$\/\.test\(k\) && k >= anoBr\)\.sort\(\)\.slice\(0, 3\)/);
  assert.match(SRC, /dU - di >= 7 \* 864e5/);
  assert.match(SRC, /const focusDt = focusDtSer \|\|/);
});

test('v1648 ECO: projeção do worker (proj) com unidade, agenda a partir de agora e SEC como período', () => {
  assert.match(SRC, /fmtDado\(it\.proj \?\? it\.prev \?\? it\.previsao, it\)/);
  assert.match(SRC, /String\(it\?\.escala \|\| ''\)/);
  assert.match(SRC, /!ev\?\.rotina/);
  assert.match(SRC, /Date\.now\(\) - 2 \* 3600e3/);
  assert.match(SRC, /período \$\{E\(dataBrCompleta\(x\.fim\)\)\}/); // v1805: fim do período fiscal, dd/mm/aaaa
});

test('v1648 REL: correlação com datas de preço em comum antes dos retornos', () => {
  const pearson = vm.runInNewContext('(' + recorta('function pearson(a, b) {') + ')');
  const corrPar = vm.runInNewContext('(function(pearson){ return ' + recorta('function corrPar(sa, sb, janela, taxaA, taxaB) {') + '; })')(pearson);
  const A = new Map(), B = new Map();
  for (let i = 0; i < 40; i++) {
    const dd = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const px = 100 * Math.exp(0.01 * Math.sin(i));
    A.set(dd, px);
    if (i % 7 !== 3) B.set(dd, px); // B tem feriados: o retorno de B atravessa o feriado, A precisa usar o mesmo intervalo
  }
  const r = corrPar(A, B, 60, false, false);
  assert.ok(r && r.n >= 20);
  assert.ok(Math.abs(r.c - 1) < 1e-9, 'mesmos preços nas datas comuns devem dar correlação 1, deu ' + r.c);
});

test('v1648 WCRS: matriz cruzada sem taxas inventadas', () => {
  assert.doesNotMatch(SRC, /\|\| 5\.8\b/);
  assert.doesNotMatch(SRC, /\|\| 1\.08\b/);
  assert.doesNotMatch(SRC, /\|\| 1\.27\b/);
  assert.doesNotMatch(SRC, /\|\| 152\.0\b/);
  assert.match(SRC, /if \(rates\[c\] == null \|\| rates\[r\] == null\) return '<td class="num mut">—<\/td>'/);
});

test('v1648 WEI: média sem VIX e com UKX', () => {
  assert.match(SRC, /const idxs = \['IBOV', 'SPX', 'NDX', 'DJI', 'DAX', 'UKX', 'N225'\];/);
});

test('v1648 WB: cotação viva antes do FRED, carry contra o Fed e juros defasados no fim', () => {
  assert.match(SRC, /comPx\(qIdx\.get\('US10Y'\)\) \|\| comPx\(qIdx\.get\('TVC:US10Y'\)\) \|\| fredFallbackQuote\('US10Y'\)/);
  assert.doesNotMatch(SRC, /fredFallbackQuote\('US10Y'\) \|\| qIdx\.get/);
  assert.match(SRC, /selicVal - fedPol/);
  assert.match(SRC, /Carry vs Fed/);
  assert.match(SRC, /p\.juros\?\.status === 'vencido' \|\| p\.juros\?\.status === 'defasado'/);
  assert.match(SRC, /\(ref\. \$\{p\.juros\?\.per/);
});

test('v1648 GIP: base do período rotulada e candle passado não recebe preço vivo', () => {
  assert.match(SRC, /'Início do período'/);
  assert.match(SRC, /'Var\. período '/);
  assert.match(SRC, /prevClose, prevDiario \}/);
  assert.match(SRC, /brtDateKey\(last\.t\) !== hojeBr && diaBarra\(last\.t\) !== hojeBr/);
  assert.match(SRC, /const diaBarra = \(ts\) =>/);
});

test('v1648 Profit: cotação expira em 180 s pelo carimbo em', () => {
  const corpo = recorta('const profitFresco = (q, agora = Date.now()) => {');
  const profitFresco = vm.runInNewContext('(function(num, PROFIT_MAX_IDADE_MS){ return ' + corpo.replace(/^const profitFresco = /, '') + '; })')(num, 180000);
  const agora = Date.parse('2026-12-18T15:00:00Z');
  assert.equal(profitFresco({ px: 10, em: '2026-12-18T14:59:00Z' }, agora), true);
  assert.equal(profitFresco({ px: 10, em: '2026-12-18T14:56:00Z' }, agora), false);
  assert.equal(profitFresco({ px: 10 }, agora), false);
  assert.equal(profitFresco({ px: 0, em: '2026-12-18T14:59:59Z' }, agora), false);
  assert.match(SRC, /if \(!profitFresco\(q\)\) continue;/);
  assert.match(SRC, /if \(pfPx > 0 && profitFresco\(pf\)\)/);
  assert.doesNotMatch(SRC, /pfSaved\[disp\], pfSaved\[cf\]/);
});

test('v1648 juros: variação em pontos-base e FRED marcado como fechamento', () => {
  assert.match(SRC, /function chgBp\(q\)/);
  assert.match(SRC, /' pb'/);
  assert.match(SRC, /' · fechamento FRED'/);
  assert.match(SRC, /dabs: pv !== null \? px - pv : null/);
});

test('v1648 CMDS: unidade ao lado do preço e boi em peso vivo', () => {
  assert.match(SRC, /fmtN\(it\.px, it\.dp\) \+ \(it\.un \? ' <span class="un-1681">' \+ E\(it\.un\) \+ '<\/span>' : ''\)/);
  assert.match(SRC, /CME LE equiv\. \(peso vivo\)/);
  assert.match(SRC, /rendimento de carcaça \(~54%\) não foi aplicado/);
});

test('v1648 FICHA/EQS/PESQ: limites N/D da Biblioteca e FCF yield', () => {
  // v1652: FUND_CAPS sai de DiarioDados.LIMITES; os números de reserva (sem o módulo) continuam os mesmos
  assert.match(SRC, /const FUND_CAPS = \(\(\) => \{ const L = root\.DiarioDados\?\.LIMITES;/);
  assert.match(SRC, /: \{ pl: 200, pvp: 50, ev_ebitda: 100, dividend_yield: 35 \}; \}\)\(\);/);
  const capRow = vm.runInNewContext('(function(num, FUND_CAPS){ return ' + recorta('const fundCapRow = (r) => {').replace(/^const fundCapRow = /, '') + '; })')(num, { pl: 200, pvp: 50, ev_ebitda: 100, dividend_yield: 35 });
  const r = capRow({ pl: 250, pvp: 1.2, ev_ebitda: 150, dividend_yield: 40 });
  assert.equal(r.pl, null); assert.equal(r._nd.pl, true);
  assert.equal(r.pvp, 1.2);
  assert.equal(r.ev_ebitda, null); assert.equal(r.dividend_yield, null);
  assert.match(SRC, /fmtValPct\(fcfYieldOk\(f\.fcf_yield, f\)\)/);
  assert.match(SRC, /Math\.abs\(n\) <= 50 && !ehBancoV1648\(r\)/);
  assert.doesNotMatch(SRC, /r\.dy != null \? fmtPct\(r\.dy\)/);
  assert.doesNotMatch(SRC, /r\.roe != null \? fmtPct\(r\.roe\)/);
});

test('v1648 FII: vacância/cap rate 0 em papel e DY 0 viram "—" e saem das médias', () => {
  assert.match(SRC, /const fiiSemImovel = \(r\) => \/\^\(papel\|fof\)\$\/i\.test/);
  const fiiSemImovel = (r) => /^(papel|fof)$/i.test(String(r?.tipo || '').trim());
  const fiiVal = vm.runInNewContext('(function(num, fiiSemImovel){ return ' + recorta('const fiiVal = (r, k) => {').replace(/^const fiiVal = /, '') + '; })')(num, fiiSemImovel);
  assert.equal(fiiVal({ tipo: 'Papel', vacancia: 0 }, 'vacancia'), null);
  assert.equal(fiiVal({ tipo: 'Tijolo', vacancia: 0 }, 'vacancia'), 0);
  assert.equal(fiiVal({ tipo: 'Tijolo', dy: 0 }, 'dy'), null);
  assert.equal(fiiVal({ tipo: 'Papel', dy: 12.5 }, 'dy'), 12.5);
  assert.match(SRC, /const dy = fiiVal\(r, 'dy'\); if \(dy == null\) continue;/);
});

test('v1648 CRIPTO: USDT, fonte "—" sem dado e variação da sessão no fallback do TV', () => {
  assert.match(SRC, /'USDT ' : 'US\$ '/);
  assert.match(SRC, /\(px != null \? \(pxDeBinance \? 'Binance' : 'TradingView'\) : '—'\)/);
  assert.match(SRC, /' \(sessão\)'/);
  assert.doesNotMatch(SRC, /const src = live\.fonte \|\| q\.fonte \|\| 'Binance';/);
});

test('v1648 status: "Atrasado 15 min" / "Fechado" em vez de "Ao Vivo" sem Profit', () => {
  assert.match(SRC, /function sessaoEstadoV1648\(/);
  assert.match(SRC, /'● Atrasado 15 min · '/);
  assert.match(SRC, /'● Fechado · '/);
  assert.match(SRC, /sessaoEstadoV1648\('ES'\) === 'fechado' \? 'Fechado' : 'Atrasado 15 min'/);
});

test('v1648: o arquivo continua válido como JavaScript', () => {
  assert.doesNotThrow(() => new vm.Script(SRC, { filename: 'terminal-pro-v1563.js' }));
});

test('v1648 FII: preço atual (Profit → TradingView) e DY/P/VP refeitos por ele', () => {
  const fs = require('node:fs');
  const S = fs.readFileSync(require('node:path').join(__dirname, '..', 'src', 'terminal-pro-v1563.js'), 'utf8');
  assert.match(S, /const fiiAoVivo = \(r\) =>/);
  assert.match(S, /dy: dy != null \? dy \* f : r\.dy, p_vp: pvp != null \? pvp \/ f : r\.p_vp/);
  assert.match(S, /ensureB3Quotes\(\(state\.cache\.fiisBr\?\.rows \|\| \[\]\)\.map\(\(r\) => r\.ticker\), force\)/);
  // conta: DY 10% a R$ 100 → a R$ 80 vira 12,5%; P/VP 1,00 → 0,80
  const c0 = 100, px = 80, f = c0 / px;
  assert.equal(+(10 * f).toFixed(4), 12.5);
  assert.equal(+(1 / f).toFixed(4), 0.8);
});
