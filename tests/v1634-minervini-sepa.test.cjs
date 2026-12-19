'use strict';
// v1634: SEPA completo do Minervini (lucro e receita por trimestre, ponto de compra e mercado) na varredura, no jornal e nos cards.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(root, f), 'utf8');

const fr = (frame, val, end) => ({ frame, val, end });
function fatos({ lucro = [1, 1.1, 1.2, 4.6, 1.3, 1.5, 1.9], receita = [100, 100, 120, 130] } = {}) {
  const [q1, q2, q3, ano, n1, n2, n3] = lucro;
  return { 'us-gaap': {
    EarningsPerShareDiluted: { units: { 'USD/shares': [fr('CY2025Q1', q1, '2025-03-31'), fr('CY2025Q2', q2, '2025-06-30'), fr('CY2025Q3', q3, '2025-09-30'), fr('CY2025', ano, '2025-12-31'), fr('CY2026Q1', n1, '2026-03-31'), fr('CY2026Q2', n2, '2026-06-30'), fr('CY2026Q3', n3, '2026-09-30')] } },
    Revenues: { units: { USD: [fr('CY2025Q2', receita[0], '2025-06-30'), fr('CY2025Q3', receita[1], '2025-09-30'), fr('CY2026Q2', receita[2], '2026-06-30'), fr('CY2026Q3', receita[3], '2026-09-30')] } },
    NetIncomeLoss: { units: { USD: [fr('CY2025Q3', 12, '2025-09-30'), fr('CY2026Q3', 20, '2026-09-30')] } }
  } };
}
const AGORA = new Date('2026-12-18T22:00:00Z');

test('lucro e receita por trimestre contra o mesmo trimestre do ano anterior (SEC)', async () => {
  const S = await import(path.join(root, 'scripts/minervini-sepa.mjs'));
  const f = S.fundamentosSepa(fatos(), AGORA);
  assert.equal(f.ok, true);
  assert.equal(f.trimestre, '2026Q3');
  assert.equal(f.lucro, 58.3);
  assert.equal(f.lucroAnterior, 36.4);
  assert.equal(f.acelera, true);
  assert.equal(f.receita, 30);
  assert.equal(f.margemSobe, true);
  // 4º trimestre sai do ano menos os três primeiros.
  const q = S.trimestres(fatos(), ['EarningsPerShareDiluted'], 'USD/shares').q.get('2025Q4');
  assert.equal(Math.round(q.val * 100) / 100, 1.3);
  assert.equal(q.derivado, true);
  const fraco = S.fundamentosSepa(fatos({ lucro: [1, 1.1, 1.2, 4.6, 1.05, 1.15, 1.25] }), AGORA);
  assert.equal(fraco.ok, false);
  assert.match(fraco.motivo, /Lucro por ação abaixo de \+25%/);
  const semRec = S.fundamentosSepa(fatos({ receita: [100, 100, 105, 110] }), AGORA);
  assert.equal(semRec.ok, false);
  assert.match(semRec.motivo, /Receita abaixo de \+20%/);
  assert.equal(S.fundamentosSepa(fatos(), new Date('2027-09-01')).ok, false, 'trimestre antigo não vale');
  assert.equal(S.fundamentosSepa({}, AGORA).disponivel, false);
  assert.equal(S.crescimentoTri({ q: new Map([['2026Q3', { val: 1 }], ['2025Q3', { val: -0.5 }]]) }, '2026Q3').status, 'virou_lucro');
});

function velas(n = 260, { volFim = 0.6, sobe = 0.002 } = {}) {
  const out = []; let p = 100;
  for (let i = 0; i < n; i++) { p *= 1 + sobe; out.push({ t: i * 864e5, o: p, h: p * 1.01, l: p * 0.99, c: p, v: i >= n - 10 ? 1e6 * volFim : 1e6 }); }
  return out;
}

// Base com 3 contrações cada vez menores (20%, ~12%, ~6%) e volume secando no fim.
function vcpVelas() {
  const pts = [];
  const vai = (de, ate, n) => { for (let i = 1; i <= n; i++) pts.push(de + (ate - de) * i / n); };
  pts.push(50); vai(50, 100, 160); vai(100, 80, 15); vai(80, 98, 15); vai(98, 86, 10); vai(86, 97, 10); vai(97, 91.5, 6); vai(91.5, 96, 6);
  return pts.map((c, i) => ({ t: i * 864e5, o: c, h: c * 1.003, l: c * 0.997, c, v: i >= pts.length - 10 ? 5e5 : 1e6 }));
}

test('contrações da base contadas como o Minervini descreve', async () => {
  const S = await import(path.join(root, 'scripts/minervini-sepa.mjs'));
  const v = S.contracoesVcp(vcpVelas());
  assert.equal(v.ok, true, v.motivo);
  assert.equal(v.contracoes.length, 3);
  assert.ok(v.contracoes[0] > v.contracoes[1] && v.contracoes[1] > v.contracoes[2]);
  assert.ok(Math.abs(v.contracoes[0] - 20) < 1.5);
  assert.ok(Math.abs(v.pivo - 97 * 1.003) < 0.5);
  assert.equal(S.contracoesVcp(velas()).ok, false, 'subida sem recuos não é base');
  // No dia do rompimento a máxima nova não apaga a base.
  const base = vcpVelas(), ult = base.at(-1);
  const rompe = [...base, { ...ult, t: ult.t + 864e5, c: 101, h: 101.5, l: 99, v: 3e6 }];
  const vr = S.contracoesVcp(rompe);
  assert.equal(vr.contracoes.length, 3);
  assert.ok(vr.ok, vr.motivo);
  const funda = vcpVelas().map((x, i, a) => i > 160 && i <= 175 ? { ...x, l: x.l * 0.7 } : x);
  assert.equal(S.contracoesVcp(funda).ok, false);
});

test('ponto de compra: base com VCP, volume secando e preço perto do pivô', async () => {
  const S = await import(path.join(root, 'scripts/minervini-sepa.mjs'));
  const c = velas(), p = c.at(-1).c;
  assert.equal(S.pontoCompra(c, { vcp: true, gatilho: p / 1.02 }).ok, true);
  assert.match(S.pontoCompra(c, { vcp: true, gatilho: p / 1.09 }).motivo, /Esticada/);
  assert.match(S.pontoCompra(c, { vcp: true, gatilho: p * 1.12 }).motivo, /Base ainda se formando/);
  assert.match(S.pontoCompra(c, { vcp: false, gatilho: p }).motivo, /sem VCP/);
  assert.match(S.pontoCompra(velas(260, { volFim: 1.3 }), { vcp: true, gatilho: p * 1.01 }).motivo, /Volume ainda não secou/);
  assert.equal(S.pontoCompra(c, null).ok, false);
});

test('mercado em alta e setores pela força relativa mediana', async () => {
  const S = await import(path.join(root, 'scripts/minervini-sepa.mjs'));
  assert.equal(S.mercadoSepa(velas(260)).ok, true);
  const cai = velas(260, { sobe: -0.002 });
  assert.equal(S.mercadoSepa(cai).ok, false);
  assert.match(S.mercadoSepa(cai).motivo, /abaixo da MM200/);
  assert.equal(S.mercadoSepa(null).ok, null);
  const r = S.setoresPorForca([{ setor: 'Saúde', rs: 90 }, { setor: 'Saúde', rs: 70 }, { setor: 'Energia', rs: 40 }, { setor: 'Tecnologia', rs: 85 }]);
  assert.deepEqual(r.map(x => x.setor), ['Tecnologia', 'Saúde', 'Energia']);
  assert.equal(r[1].forca, 80);
});

function varredura() {
  const c = vcpVelas(), p = c.at(-1).c;
  const a = (t, setor, score, rs, plano) => ({ t, nome: t, setor, score, rs, c: Array(8).fill(score === 8), preco: p, abaixoMax: 2, ...(plano ? { plano } : {}) });
  const plano = { entrada: p, stop: p * 0.92, alvo: p * 1.2, rr: 2.5, gatilho: p / 1.02, rompeu: true, vcp: true };
  return { out: { fechamento: '2026-12-18', passam8: 3, comDados: 4, universo: 4, setores: [],
    ativos: [a('AAA', 'Tecnologia', 8, 95, plano), a('BBB', 'Saúde', 8, 80, plano), a('CCC', 'Energia', 8, 75, { ...plano, vcp: false }), a('DDD', 'Energia', 5, 20)] }, c };
}

test('funil do SEPA completo na varredura', async () => {
  const S = await import(path.join(root, 'scripts/minervini-sepa.mjs'));
  const { out, c } = varredura();
  const res = S.completarSepa(out, {
    fatos: new Map([['AAA', fatos()], ['CCC', fatos()], ['BBB', fatos({ lucro: [1, 1.1, 1.2, 4.6, 1.05, 1.15, 1.25] })]]),
    candles: new Map([['AAA', c], ['BBB', c], ['CCC', velas()]]), spy: velas(260), agora: AGORA
  });
  assert.deepEqual(res.sepa.funil, { trendTemplate: 3, fundamentos: 2, pontoCompra: 1, completo: 1, semFundamentos: 0 });
  const aaa = res.ativos.find(x => x.t === 'AAA');
  assert.equal(aaa.sepa.completo, true);
  assert.deepEqual(aaa.sepa.etapas, [true, true, true, true]);
  assert.equal(aaa.sepa.setorLider, true);
  assert.equal(aaa.plano.origem, 'vcp_sepa', 'plano pelo pivô da última contração');
  assert.ok(aaa.plano.stop >= aaa.plano.entrada * 0.92 - 0.01);
  assert.equal(aaa.sepa.entrada.contracoes.length, 3);
  const bbb = res.ativos.find(x => x.t === 'BBB');
  assert.equal(bbb.sepa.parouEm, 1);
  assert.match(bbb.sepa.motivo, /Lucro/);
  assert.equal(res.ativos.find(x => x.t === 'CCC').sepa.parouEm, 2);
  assert.equal(res.ativos.find(x => x.t === 'DDD').sepa, undefined, 'só as 8/8 passam pelas outras etapas');
  assert.ok(res.sepa.naoVerificado.some(x => /Catalisador/.test(x)));
  const semSpy = S.completarSepa(varredura().out, { fatos: new Map([['AAA', fatos()]]), candles: new Map([['AAA', c]]), agora: AGORA });
  assert.equal(semSpy.sepa.funil.completo, 0, 'sem o índice, ninguém fecha o SEPA');
});

test('jornal mostra o funil do SEPA e a legenda conta quem passa em tudo', async () => {
  const S = await import(path.join(root, 'scripts/minervini-sepa.mjs'));
  const J = await import(path.join(root, 'scripts/minervini-jornal-telegram.mjs'));
  const { out, c } = varredura();
  S.completarSepa(out, { fatos: new Map([['AAA', fatos()], ['CCC', fatos()]]), candles: new Map([['AAA', c], ['CCC', velas()]]), spy: velas(260), agora: AGORA });
  const b = J.blocoSepa(out);
  assert.match(b, /O SEPA completo: de 3 para 1/);
  assert.match(b, /Passam no SEPA completo: 1/);
  assert.match(b, /<b>AAA ★<\/b>/);
  assert.match(b, /\+58,3%/);
  assert.match(b, /Catalisador, surpresa de lucro e compra de fundos não são verificados/);
  assert.match(J.legenda({ ...out, ativos: out.ativos }), /SEPA completo: <b>1<\/b> \(AAA\)/);
  // Sem ninguém completo, mostra quem tem lucro e receita esperando o ponto de compra.
  const v2 = varredura();
  S.completarSepa(v2.out, { fatos: new Map([['CCC', fatos()]]), candles: new Map([['CCC', velas()]]), spy: velas(260), agora: AGORA });
  assert.match(J.blocoSepa(v2.out), /Ninguém passa em tudo hoje/);
  assert.match(J.blocoSepa(v2.out), /CCC/);
});

test('card do S&P 500 só vira "Compra confirmada" no SEPA completo e não vai para Teses sem linha do scanner', async () => {
  const S = await import(path.join(root, 'scripts/minervini-sepa.mjs'));
  const { out, c } = varredura();
  S.completarSepa(out, { fatos: new Map([['AAA', fatos()]]), candles: new Map([['AAA', c], ['BBB', c]]), spy: velas(260), agora: AGORA });
  globalThis.window = globalThis;
  delete require.cache[require.resolve('../src/analysis/minervini-sp500-v1628.js')];
  const MM = require('../src/analysis/minervini-sp500-v1628.js');
  globalThis.DiarioMinerviniSP500 = MM;
  MM.setDados(out);
  const ops = MM.oportunidades();
  const aaa = ops.find(o => o.ticker === 'AAA'), bbb = ops.find(o => o.ticker === 'BBB');
  assert.equal(aaa.confirmado, true);
  assert.deepEqual(aaa.estNomes, ['SEPA completo', 'Tecnologia']);
  assert.ok(aaa.paAtivos.includes('Lucro +58%'));
  assert.equal(bbb.confirmado, false);
  assert.equal(bbb.estNomes[0], 'SEPA 8/8');
  const ce = MM.renderCentral('AAA');
  assert.match(ce, /Lucro e receita no trimestre/);
  assert.match(ce, /SEPA completo<\/span><b>✓ passa em tudo/);
  delete require.cache[require.resolve('../src/analysis/motor-vivo-v1600.js')];
  const MV = require('../src/analysis/motor-vivo-v1600.js');
  const r = MV.despacharConfirmados(MV.listarComExtras([], '1d', 'US'), { tf: '1d' });
  assert.equal(r.enviados, 0);
  assert.equal(r.totalConfirmados, 0, 'card sem linha do scanner não conta como envio');
  MV.setModo('oportunidades');
  assert.match(MV.renderPanel([], { market: 'US', hideSwitcher: true }), /▲ Compra confirmada/);
});

test('varredura chama as etapas do SEPA e só lê dados públicos', () => {
  const sc = ler('scripts/atualizar-minervini-sp500.mjs');
  assert.match(sc, /import \{completarSepa\} from '\.\/minervini-sepa\.mjs'/);
  assert.match(sc, /await etapasSepa\(out,lista\)/);
  assert.match(sc, /data\.sec\.gov\/api\/xbrl\/companyfacts/);
  for (const f of ['scripts/minervini-sepa.mjs', 'scripts/atualizar-minervini-sp500.mjs'])
    assert.doesNotMatch(ler(f), /supabase\.co|createClient|DiarioSupabase|\.rpc\(|SUPABASE_/, f + ' não toca no Supabase');
  assert.match(ler('.github/workflows/minervini-sp500.yml'), /scripts\/minervini-sepa\.mjs/);
});
