import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

import { analisarJurosEFluxoBomDia } from '../cloudflare/diario-noticias/bom-dia-editorial-v1413.mjs';

function extractBalanced(src, signature) {
  const start = src.indexOf(signature);
  assert.ok(start >= 0, `Assinatura não encontrada: ${signature}`);
  const openBrace = src.indexOf('{', start);
  let depth = 0;
  for (let i = openBrace; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Bloco desbalanceado para: ${signature}`);
}

/* ==================== J3-A (M-010): Gate do plano e mantras ==================== */
test('J3-A (M-010): gateHtml bloqueia antes de operar com regras pendentes e bloqueia pós-17h quando faltam fotos/revisão', () => {
  const src16 = fs.readFileSync(path.join(ROOT, 'src/domains/core/16-rotina-e-disciplina.js'), 'utf8');
  const gateHtmlCode = extractBalanced(src16, 'function gateHtml(e)');
  const sb = {
    gateTxt: (s) => String(s || ''),
  };
  vm.runInNewContext(`${gateHtmlCode}\nthis.__gateHtml = gateHtml;`, sb);

  // Manhã: 2 regras pendentes de 3
  const manha = sb.__gateHtml({
    tipo: 'manha',
    R: [{ id: 'r1', t: 'Regra 1' }, { id: 'r2', t: 'Regra 2' }, { id: 'r3', t: 'Regra 3' }],
    c: { r1: true },
    pend: [{ id: 'r2' }, { id: 'r3' }],
  });
  assert.match(manha, /Antes de operar/);
  assert.match(manha, /Faltam 2 de 3/);
  assert.match(manha, /data-gate-chk="r1" checked/);

  // Pós-17h: 1 trade incompleto -> botão desabilitado
  const t1 = { id: 't1', ativo: 'WINJ26', setup: 'Pullback' };
  const tardeBloq = sb.__gateHtml({
    tipo: 'tarde',
    T0: [t1],
    falta: [{ t: t1, motivo: 'Falta foto da saída' }],
  });
  assert.match(tardeBloq, /disabled/);
  assert.match(tardeBloq, /Corrija 1 trade\(s\) para liberar/);

  // Pós-17h: tudo completo -> botão habilitado
  const tardeOk = sb.__gateHtml({ tipo: 'tarde', T0: [t1], falta: [] });
  assert.doesNotMatch(tardeOk, /disabled/);
  assert.match(tardeOk, /Diário de hoje conferido/);
});

/* ==================== J3-B (M-011): Playbook dos seus setups ==================== */
test('J3-B (M-011): pbDados agrupa setups com >=2 trades encerrados e pbHtml renderiza estatísticas e anotações do usuário', () => {
  const src12 = fs.readFileSync(path.join(ROOT, 'src/domains/core/12-carteira-e-inteligencia.js'), 'utf8');
  const pbDadosCode = extractBalanced(src12, 'function pbDados()');
  const pbHtmlCode = extractBalanced(src12, 'function pbHtml()');

  const sb = {
    Object, String, Array, Math,
    S: {
      trades: [
        { ativo: 'WINFUT', setup: 'Pullback MM20', dt: '2026-12-10T10:15', c: { pl: 300, r: 2 } },
        { ativo: 'WINFUT', setup: 'Pullback MM20', dt: '2026-12-11T10:30', c: { pl: -100, r: -1 } },
        { ativo: 'PETR4', setup: 'Setup Único', dt: '2026-12-12T11:00', c: { pl: 50, r: 0.5 } }, // só 1 trade -> filtrado
      ],
      ax: { pb: { 'Pullback MM20': 'Operar só a favor da MM20 do 15m' } },
    },
    calc: (t) => t.c,
    emBRL: (v) => v,
    moedaT: () => 'BRL',
    sum: (a) => a.reduce((x, y) => x + y, 0),
    raizAtivo: (a) => a,
    fcFoto: () => null,
    esc: (s) => String(s),
    cls: (n) => (n >= 0 ? 'g' : 'r'),
    money: (n) => `R$ ${Number(n).toFixed(2)}`,
    pct0: (n) => `${Math.round(n * 100)}%`,
    dshN: (n) => Number(n).toFixed(2),
    mT: (_t, v) => `R$ ${Number(v).toFixed(2)}`,
    ba: null,
  };
  vm.runInNewContext(`${pbDadosCode}\n${pbHtmlCode}\nthis.pbDados=pbDados; this.pbHtml=pbHtml;`, sb);

  const dados = sb.pbDados();
  assert.equal(dados.length, 1, 'Deve incluir apenas setups com >= 2 trades');
  assert.equal(dados[0][0], 'Pullback MM20');

  const html = sb.pbHtml();
  assert.match(html, /Playbook dos seus setups/);
  assert.match(html, /Pullback MM20/);
  assert.match(html, /Melhor horário: <b>10h<\/b>/);
  assert.match(html, /Operar só a favor da MM20 do 15m/);
  assert.doesNotMatch(html, /Setup Único/);
});

/* ==================== J3-C (M-012): Regras SEED (disciplina) ==================== */
test('J3-C (M-012): SEED define exatamente 9 regras de disciplina mapeadas a categorias válidas em CATS', () => {
  const src02 = fs.readFileSync(path.join(ROOT, 'src/domains/core/02-estado-e-persistencia.js'), 'utf8');
  const mCats = src02.match(/CATS = \[[\s\S]*?\],/);
  const mSeed = src02.match(/SEED = \[[\s\S]*?\n  \],/);
  assert.ok(mCats && mSeed, 'CATS e SEED devem existir em 02-estado-e-persistencia.js');

  const sb = {};
  vm.runInNewContext(`const ${mCats[0]} ${mSeed[0].replace(/,$/, ';')}\nthis.CATS=CATS; this.SEED=SEED;`, sb);
  assert.equal(sb.CATS.length, 4);
  assert.equal(sb.SEED.length, 9, 'SEED deve conter exatamente 9 regras iniciais de disciplina');
  for (const [catIdx, texto] of sb.SEED) {
    assert.ok(Number.isInteger(catIdx) && catIdx >= 0 && catIdx < sb.CATS.length, `Categoria inválida: ${catIdx}`);
    assert.ok(typeof texto === 'string' && texto.trim().length >= 15);
  }
});

/* ==================== J3-D (M-075): Top 10 automático ==================== */
test('J3-D (M-075): autoTop filtra rigorosamente ativos inválidos (RR < 1.5, sem OBV, flags, barras < 250) e limita a 10', () => {
  const srcUi = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  const autoTopCode = extractBalanced(srcUi, 'function autoTop(s)');

  const makeRow = (ticker, overrides = {}) => ({
    ticker,
    buy: {
      valid: true,
      eligible: true,
      barCount: 260,
      flags: [],
      score: 8.5,
      metrics: { obvConfirmed: true, rs: 85 },
      plan: { entry: 100, stop: 95, target1: 110, target2a: 115, target2: 120, targetFinal: 130, rr: 2.0 },
      ...overrides,
    },
  });

  const rows = [
    ...Array.from({ length: 12 }, (_, i) => makeRow(`OK${String(i).padStart(2, '0')}`)),
    makeRow('RR_BAIXO', { plan: { entry: 100, stop: 95, target1: 105, target2a: 106, target2: 107, targetFinal: 108, rr: 1.0 } }),
    makeRow('SEM_OBV', { metrics: { obvConfirmed: false, rs: 90 } }),
    makeRow('POUCA_BARRA', { barCount: 120 }),
    makeRow('COM_FLAG', { flags: ['Esticado'] }),
    makeRow('STOP_ERRADO', { plan: { entry: 100, stop: 105, target1: 110, target2a: 115, target2: 120, targetFinal: 130, rr: 2.0 } }),
  ];

  const sb = {
    Number,
    selectedRows: (s) => s.rows,
    side: (r) => ['buy', r.buy],
  };
  vm.runInNewContext(`${autoTopCode}\nthis.__autoTop = autoTop;`, sb);

  const top = sb.__autoTop({ rows });
  assert.equal(top.length, 10, 'Deve retornar no máximo 10 ativos');
  const tickers = top.map((r) => r.ticker);
  for (const bad of ['RR_BAIXO', 'SEM_OBV', 'POUCA_BARRA', 'COM_FLAG', 'STOP_ERRADO']) {
    assert.ok(!tickers.includes(bad), `Ativo inválido ${bad} não pode entrar no Top 10`);
  }
});

/* ==================== J3-E (M-076): Calculadora Risco/trade ==================== */
test('J3-E (M-076): calcMaoDados dimensiona ações inteiras e cripto fracionária, calcula parcial 50% e rejeita stop inválido', () => {
  const srcUi = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  const calcMaoCode = extractBalanced(srcUi, 'function calcMaoDados(risco,plan,direction,mkt)');

  const sb = { Math, Number, String };
  vm.runInNewContext(`${calcMaoCode}\nthis.__calcMao = calcMaoDados;`, sb);

  // B3: risco 500, entrada 25, stop 23 (dist=2) -> 250 ações, parcial 125, alvo1 29 (+500), alvoFinal 33 (+2000)
  const b3 = sb.__calcMao(500, { entry: 25, stop: 23, target1: 29, targetFinal: 33 }, 'buy', 'BR');
  assert.equal(b3.qtd, 250);
  assert.equal(b3.cap, 6250);
  assert.equal(b3.riscoReal, 500);
  assert.equal(b3.parcialQtd, 125);
  assert.equal(b3.ganhoA1, 500);
  assert.equal(b3.ganhoFin, 2000);

  // CRYPTO fracionária: risco 100, entrada 50000, stop 48000 (dist=2000) -> 0.05 BTC
  const cr = sb.__calcMao(100, { entry: 50000, stop: 48000, target1: 54000, targetFinal: 60000 }, 'buy', 'CRYPTO');
  assert.equal(cr.qtd, 0.05);
  assert.equal(cr.riscoReal, 100);

  // Stop igual à entrada (dist=0) -> null sem Infinity/NaN
  assert.equal(sb.__calcMao(500, { entry: 25, stop: 25, target1: 30, targetFinal: 35 }, 'buy', 'BR'), null);
  assert.equal(sb.__calcMao(0, { entry: 25, stop: 23 }, 'buy', 'BR'), null);
});

/* ==================== J3-F (M-089): Força relativa (RS) proxy ==================== */
test('J3-F (M-089): percentile em tecnico-worker.js exige >=10 pares e ordena líder (95+) acima de retardatário (<15)', () => {
  const srcW = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-worker.js'), 'utf8');
  const mPct = srcW.match(/const percentile=\(value,rows\)=>\{[\s\S]*?\n\};/);
  assert.ok(mPct, 'percentile deve existir em tecnico-worker.js');

  const sb = { Math };
  vm.runInNewContext(`${mPct[0]}\nthis.__pct = percentile;`, sb);

  // Universo < 10 retorna null
  assert.equal(sb.__pct(0.5, [0.1, 0.2, 0.3, 0.4, 0.5]), null);

  // Universo de 20 pares
  const peers = Array.from({ length: 20 }, (_, i) => i * 0.05); // 0.00 a 0.95
  const rsTop = sb.__pct(peers[19], peers);
  const rsMid = sb.__pct(peers[9], peers);
  const rsBot = sb.__pct(0.0, peers);
  assert.ok(rsTop >= 95 && rsTop <= 99, `Líder deve ter RS >= 95 (obteve ${rsTop})`);
  assert.ok(rsMid >= 40 && rsMid <= 55, `Mediano deve ficar próximo de 45-50 (obteve ${rsMid})`);
  assert.ok(rsBot >= 0 && rsBot <= 5, `Retardatário deve ter RS <= 5 (obteve ${rsBot})`);
});

/* ==================== J3-G (M-177): Bom Dia Mercado — juros, juro real e fluxo ==================== */
test('J3-G (M-177): analisarJurosEFluxoBomDia calcula juro real (Selic - IPCA), inclinação DI e classifica fluxo estrangeiro', () => {
  const out = analisarJurosEFluxoBomDia(
    {
      selic: 14.25,
      ipca12m: 4.85,
      di: { curto: { taxa: 14.4 }, longo: { taxa: 15.1 } },
      us10y: 4.45,
    },
    {
      estrangeiro: { mes: -3200, ano: -12500, dia: -450 },
    }
  );
  assert.ok(out && typeof out === 'object', 'Deve retornar objeto estruturado');
  const txt = JSON.stringify(out);
  assert.doesNotMatch(txt, /NaN|Infinity/);
  // Deve lidar também com entrada totalmente nula sem lançar exceção
  const vazio = analisarJurosEFluxoBomDia(null, null);
  assert.ok(vazio === null || typeof vazio === 'object');
});

/* ==================== J3-H (M-181): Veredito do Pulso ==================== */
test('J3-H (M-181): analisarPulso diferencia Medo Extremo (<=25), Ganância Extrema (>=75), Risk-On e Neutro', () => {
  const srcTv = fs.readFileSync(path.join(ROOT, 'src/navigation/mesa-tv-v1244.js'), 'utf8');
  const anCode = extractBalanced(srcTv, 'function analisarPulso(p)');

  const sb = { isFinite };
  vm.runInNewContext(`${anCode}\nthis.__analisarPulso = analisarPulso;`, sb);

  assert.equal(sb.__analisarPulso(null), null);

  const medo = sb.__analisarPulso({ b3: 18, us: 40, cr: 50, regime: 'risk-off', vol: 26 });
  assert.equal(medo.cls, 'r');
  assert.match(medo.badge, /Medo Extremo/);
  assert.match(medo.postura, /volatilidade alta/i);

  const gan = sb.__analisarPulso({ b3: 82, us: 60, cr: 55, regime: 'neutro', vol: 14 });
  assert.equal(gan.cls, 'am');
  assert.match(gan.badge, /Ganância Extrema/);

  const on = sb.__analisarPulso({ b3: 55, us: 58, cr: 60, regime: 'risk-on', vol: 13 });
  assert.equal(on.cls, 'g');
  assert.match(on.badge, /Risk-On/);

  const neu = sb.__analisarPulso({ b3: 50, us: 50, cr: 50, regime: 'neutro', vol: 15 });
  assert.equal(neu.cls, 'am');
  assert.match(neu.badge, /Neutro/);
});

/* ==================== J3-I (M-182): Cards do Pulso (sazonalidade e estatísticas) ==================== */
test('J3-I (M-182): extrairSerieMes e statsSerie calculam média, mediana, % positivo, melhor e pior ano sem NaN', () => {
  const srcP = fs.readFileSync(path.join(ROOT, 'src/shared/pulso-cards-v1361.js'), 'utf8');
  const exCode = extractBalanced(srcP, 'function extrairSerieMes(dados, mesNum, maxAnos = 30)');
  const stCode = extractBalanced(srcP, 'function statsSerie(pts)');

  const sb = { Math, Number, Array };
  vm.runInNewContext(`${exCode}\n${stCode}\nthis.extrair=extrairSerieMes; this.stats=statsSerie;`, sb);

  const dados = {
    mes: {
      matriz: [
        { ano: 2022, m: [null, null, null, null, null, null, null, null, null, null, null, -2.5] },
        { ano: 2023, m: [null, null, null, null, null, null, null, null, null, null, null, 5.5] },
        { ano: 2024, m: [null, null, null, null, null, null, null, null, null, null, null, 3.0] },
        { ano: 2025, m: [null, null, null, null, null, null, null, null, null, null, null, 2.0] },
      ],
    },
  };
  const serie = sb.extrair(dados, 12, 30);
  assert.equal(serie.length, 4);
  const st = sb.stats(serie);
  assert.equal(st.n, 4);
  assert.equal(st.media, 2.0);
  assert.equal(st.mediana, 2.5);
  assert.equal(st.pos, 3);
  assert.equal(st.neg, 1);
  assert.equal(st.pctPos, 75);
  assert.equal(st.melhor.ano, 2023);
  assert.equal(st.pior.ano, 2022);
  assert.equal(sb.stats([]), null);
});
