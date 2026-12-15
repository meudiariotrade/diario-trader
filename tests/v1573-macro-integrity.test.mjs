import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

import {
  normalizarSerieBcb,
  calcularJuroRealFisher,
} from '../scripts/atualizar-macro-fiscal.mjs';

import {
  cicloJuros,
  montarMacroGlobal,
  juroRealFisher,
} from '../scripts/atualizar-macro-global.mjs';

const require = createRequire(import.meta.url);
const Snap = require('../src/shared/terminal-snapshot-v1571.js');

test('1. SGS com retorno decrescente (ex: 13762) e crescente produz exatamente o mesmo resultado ordenado', () => {
  const crescente = [
    { data: '01/08/2026', valor: '82.39' },
    { data: '01/09/2026', valor: '82.46' },
    { data: '01/10/2026', valor: '83.28' },
  ];
  const decrescente = [...crescente].reverse();
  const r1 = normalizarSerieBcb(crescente, { hojeIso: '2026-12-15' });
  const r2 = normalizarSerieBcb(decrescente, { hojeIso: '2026-12-15' });
  assert.deepEqual(r1, r2);
  assert.equal(r1.valor, 83.28);
  assert.equal(r1.anterior, 82.46);
  assert.equal(r1.data, '01/10/2026');
});

test('2. SGS 432 com datas futuras separa data corrente de vigente_ate', () => {
  const sgs432 = [
    { data: '14/12/2026', valor: '13.75' },
    { data: '15/12/2026', valor: '13.75' },
    { data: '26/01/2027', valor: '13.75' },
    { data: '27/01/2027', valor: '13.75' },
  ];
  const r = normalizarSerieBcb(sgs432, { filtrarFuturo: true, hojeIso: '2026-12-15' });
  assert.equal(r.valor, 13.75);
  assert.equal(r.data, '15/12/2026');
  assert.equal(r.vigente_ate, '27/01/2027');
});

test('3. Series sem observacoes retornam null e nunca 0', () => {
  assert.equal(normalizarSerieBcb([]), null);
  assert.equal(normalizarSerieBcb(null), null);
  assert.equal(normalizarSerieBcb([{ data: 'invalida', valor: 'abc' }]), null);
});

test('4. Datas e valores divergentes entre BCB e BIS preservam precedencia sem ocultar divergencia', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  const snap = Snap.normalizarSnapshot({
    macroFiscal: {
      gerado_em: '2026-12-15T14:17:00Z',
      brasil: {
        selic_meta: { valor: 13.75, data: '15/12/2026', vigente_ate: '27/01/2027' },
        ipca_12m: { valor: 4.82, data: '01/11/2026' },
        juro_real_expost: 8.52,
      },
    },
    macroGlobal: {
      paises: {
        '076': {
          n: 'Brasil', iso2: 'BR',
          infl: { v: 4.63, per: '2026-10', fonte: 'BIS' },
          juroReal: { v: 9.12, per: '2026-10', fonte: 'BIS' },
        },
      },
    },
  }, now);

  assert.equal(snap.brasil.ipca12.valor, 4.82);
  assert.equal(snap.brasil.ipca12.divergente, true);
  assert.equal(snap.brasil.ipca12.divergencia.valorB, 4.63);
  assert.equal(snap.brasil.juroRealExPost.valor, 8.52);
  assert.equal(snap.brasil.juroRealExPost.divergente, true);
  assert.equal(snap.brasil.juroRealExPost.divergencia.valorB, 9.12);
});

test('5. Juro real Fisher vs subtracao simples com metodologia registrada', () => {
  // Brasil: (1.1375 / 1.0482 - 1) * 100 = 8.52% (vs subtração 8.93%)
  assert.equal(calcularJuroRealFisher(13.75, 4.82), 8.52);
  // Turquia: (1.36 / 1.2977 - 1) * 100 = 4.80% (vs subtração 6.23%)
  assert.equal(juroRealFisher(36, 29.77), 4.80);

  const out = montarMacroGlobal({
    juros: { BR: [['2026-10', 14.0], ['2026-11', 13.75]] },
    infl: { BR: [['2026-10', 4.63]] },
  }, new Date('2026-12-15T15:00:00Z'));
  const br = out.paises['076'];
  assert.equal(br.juroReal.v, 8.72); // Fisher(13.75, 4.63) = 8.716 -> 8.72
  assert.equal(br.juroReal.metodologia, 'fisher_expost_v2');
  assert.equal(br.juroReal.versao_calculo, 2);
});

test('6. Focus com horizonte 12m suavizado gera Ex-Ante distinto de ano-calendario e sem misturar Ex-Post', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  const exAnte = calcularJuroRealFisher(13.75, 4.10); // Focus 12m = 4.10% -> 9.27%
  const snap = Snap.normalizarSnapshot({
    macroFiscal: {
      gerado_em: '2026-12-15T15:00:00Z',
      brasil: {
        selic_meta: { valor: 13.75, data: '15/12/2026' },
        ipca_12m: { valor: 4.82, data: '01/11/2026' },
        juro_real_expost: 8.52,
        juro_real_exante: { disponivel: true, valor: exAnte, expectativa_ipca_12m: 4.10, data_expectativa: '2026-12-15', fonte: 'Focus 12m' },
      },
    },
    focusIpca: {
      gerado: '2026-12-15T14:17:00Z',
      series: { '2026': [{ d: '2026-12-11', v: 4.80 }], '2027': [{ d: '2026-12-11', v: 4.50 }] },
    },
  }, now);

  assert.equal(snap.brasil.juroRealExPost.valor, 8.52);
  assert.equal(snap.brasil.juroRealExAnte.disponivel, true);
  assert.equal(snap.brasil.juroRealExAnte.valor, 9.27);
  assert.equal(snap.brasil.focusIpca.y2027.valor, 4.50);
});

test('7. Pais sem expectativa de inflacao retorna Ex-Ante indisponivel (nunca inflacao observada)', () => {
  const out = montarMacroGlobal({
    juros: { US: [['2026-10', 3.88], ['2026-11', 3.88]] },
    infl: { US: [['2026-09', 3.74]] },
  }, new Date('2026-12-15T15:00:00Z'));
  const us = out.paises['840'];
  assert.equal(us.juroReal.v, 0.13); // Fisher(3.88, 3.74) = 0.1349 -> 0.13
  assert.equal(us.juroRealExAnte.disponivel, false);
  assert.equal(us.juroRealExAnte.v, null);
  assert.equal(us.juroRealExAnte.motivo, 'expectativa_12m_indisponivel');
});

test('8. Banco central sem decisao recente e ciclo com pausa monetaria (movimento_atual vs tendencia_6m)', () => {
  // Último corte em 2026-09, parado em 2026-10 e 2026-11
  const pts = [
    ['2026-05', 14.5], ['2026-06', 14.25], ['2026-07', 14.0],
    ['2026-08', 14.0], ['2026-09', 13.75], ['2026-10', 13.75], ['2026-11', 13.75],
  ];
  const c = cicloJuros(pts);
  assert.equal(c.movimento_atual, 'parado');
  assert.equal(c.tendencia_6m, 'expansionista');
  assert.equal(c.meses_sem_alteracao, 2);
  assert.equal(c.ultima_decisao.direcao, 'corte');
  assert.equal(c.ultima_decisao.pb, -25);
});

test('9. Argentina (serie parada 2025-06) e Taiwan (ausente) tratados sem virar dado atual', () => {
  const out = montarMacroGlobal({
    juros: { AR: [['2025-05', 29], ['2025-06', 29]] },
    infl: { AR: [['2026-09', 33.54]] },
  }, new Date('2026-12-15T15:00:00Z'));
  const ar = out.paises['032'];
  const tw = out.paises['158'];
  assert.equal(ar.juros.antigo, true);
  assert.equal(ar.juros.status, 'vencido');
  assert.equal(ar.ciclo, undefined);
  assert.equal(ar.juroReal, undefined);
  assert.equal(ar.juroRealExAnte.disponivel, false);
  assert.equal(tw.juros, undefined);
  assert.equal(tw.juroRealExAnte.disponivel, false);
});

test('10. Pilar 4 preserva a formula original (juro_real_expost - 3.0) * 12.5 e nota metodologica', () => {
  const arc = JSON.parse(fs.readFileSync('dados-publicos/arcabouco-fiscal.json', 'utf8'));
  const p4 = arc.termometro_fiscal.componentes.find((c) => c.id === 'juros');
  assert.equal(p4.formula, 'clamp(0, 100, (juro_real_expost − 3,0) × 12,5)');
  assert.equal(p4.score, 69);
  const srcAf = fs.readFileSync('scripts/atualizar-arcabouco-fiscal.mjs', 'utf8');
  assert.ok(srcAf.includes('nota_metodologica'));
});

test('11. DiarioTerminalSnapshot nao converte dados ausentes em zero', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  const snap = Snap.normalizarSnapshot({}, now);
  assert.equal(snap.brasil.selic.disponivel, false);
  assert.equal(snap.brasil.selic.valor, null);
  assert.equal(snap.brasil.juroRealExPost.disponivel, false);
  assert.equal(snap.brasil.juroRealExPost.valor, null);
  assert.equal(snap.brasil.juroRealExAnte.disponivel, false);
  assert.equal(snap.brasil.juroRealExAnte.valor, null);
});

test('12. Regressao: Aurea, Conselho e Research consomem o mesmo DiarioTerminalSnapshot', () => {
  const au = fs.readFileSync('src/analysis/analista-ia-ui-v1502.js', 'utf8');
  const cd = fs.readFileSync('src/shared/conselho-debate-v1363.js', 'utf8');
  const rh = fs.readFileSync('src/shared/risk-evidence-hub-v1520.js', 'utf8');
  assert.ok(au.includes('DiarioTerminalSnapshot.carregar({force:true})'));
  assert.ok(cd.includes('DiarioTerminalSnapshot'));
  assert.ok(rh.includes('DiarioTerminalSnapshot'));
});
<<<<<<< ours
=======

test('13. Terminal WEI/REL/GIP fallback FRED (DGS10/DGS2) e WMAP exibem Fisher, Ex-Ante e ciclo duplo', async () => {
  const fredScript = fs.readFileSync('scripts/atualizar-fred-eua.mjs', 'utf8');
  assert.match(fredScript, /'DGS2'/);
  const termJs = fs.readFileSync('src/terminal-pro-v1563.js', 'utf8');
  assert.match(termJs, /Array\.isArray\(rawSeries\)/);
  assert.match(termJs, /function fredFallbackQuote\(tk\)/);
  const MG = require('../src/shared/macro-global-v1315.js');
  const mock = {
    paises: {
      '076': {
        n: 'Brasil',
        juros: { v: 13.75, ant: 13.75, per: '2026-11', fonte: 'BIS' },
        infl: { v: 4.63, ant: 4.58, per: '2026-10', fonte: 'BIS' },
        juroReal: { v: 8.52, per: '2026-10', fonte: 'cálculo Fisher: juros básicos vs inflação 12 meses' },
        juroRealExAnte: { disponivel: true, v: 9.01, per: '2026-12-11', fonte: 'Focus BCB (12m)' },
        ciclo: { fase: 'parado', movimento_atual: 'parado', tendencia_6m: 'expansionista', m6: { pb: -75 }, m12: { pb: -125 }, ate: '2026-11' }
      }
    }
  };
  const linhas = MG.linhasPais(mock, '076');
  const jr = linhas.find((x) => x[0] === 'Juro real');
  const jrEa = linhas.find((x) => x[0] === 'Juro real Ex-Ante (12m)');
  const cic = linhas.find((x) => x[0].startsWith('Ciclo:'));
  assert.equal(jr[1], '+8,52%');
  assert.match(jr[4], /Fisher/);
  assert.equal(jrEa[1], '+9,01%');
  assert.equal(cic[0], 'Ciclo: parado');
  assert.match(cic[4], /expansionista/);
});
>>>>>>> theirs
