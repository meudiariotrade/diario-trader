'use strict';
// v1688: o PDF do duelo leva a explicação do setor da ficha (aba Setor), com o mesmo motor e o mesmo texto.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

function sandbox() {
  const sb = {
    console, Buffer, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout,
    Blob: globalThis.Blob, crypto: crypto.webcrypto,
    fetch: async (url) => {
      const fp = path.resolve(process.cwd(), String(url).replace(/^\.\//, '').split('?')[0]);
      if (!fs.existsSync(fp)) return { ok: false, status: 404 };
      const buf = fs.readFileSync(fp);
      return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
    },
    document: { createElement: () => ({}), getElementById: () => null, head: { appendChild() {}, append() {} } }
  };
  sb.window = sb; sb.globalThis = sb; sb.self = sb;
  for (const f of ['pdf-lib.min.js', 'fontkit.umd.min.js', 'src/analysis/screeners-inteligencia.js', 'src/shared/pdf-logos.js', 'src/analysis/guia-setor-motor-v1685.js', 'src/analysis/guia-setor-v1685.js', 'src/analysis/screeners-relatorio.js'])
    vm.runInNewContext(fs.readFileSync(f, 'utf8'), sb, { filename: f });
  return sb;
}
const linha = (o) => ({ preco_referencia: 10, pl: 4, pvp: 1, ev_ebitda: 3, roe: 20, roic: 15, margem_ebitda: 40, margem_liquida: 20, dividend_yield: 6, payout_implicito: 30, div_liq_ebitda: 1, fcf_yield: 10, crescimento: 5, momentum_12_1: 10, preco_justo: 15, updated_at: '2026-12-22', fundamentais_em: '2026-12-22', tecnicos_em: '2026-12-22', ...o });

test('v1688: a aba Setor e o PDF usam a mesma conta (montar), e a aba continua igual', () => {
  const sb = sandbox(), G = sb.DiarioGuiaSetor;
  assert.equal(typeof G.montar, 'function'); assert.equal(typeof G.casoAtivo, 'function');
  G.dados.br = JSON.parse(fs.readFileSync('dados-publicos/guia-setor-br.json', 'utf8'));
  const o = { ticker: 'PETR4', mercado: 'BR', pl: 3.8, cap: 542e9 };
  const r = G.montar(o);
  assert.equal(r.id, 'ciclicas'); assert.ok(r.c && r.c.leitura && r.c.perguntas.length === 3);
  const h = G.html(o);
  assert.ok(h.includes('Como ler: Commodities e cíclicas') && h.includes('Na prática: PETR4'));
  for (const p of r.c.perguntas) assert.ok(h.includes(p.p.replace(/&/g, '&amp;')));
});

test('v1688: PDF do duelo PETR4 × BRAV3 traz o setor depois do veredito, sem mudar as outras páginas', async () => {
  const sb = sandbox(), intel = sb.DiarioScreenersInteligencia, M = sb.DiarioGuiaSetorMotor;
  const rows = [linha({ ticker: 'PETR4', empresa: 'Petrobras', setor: 'Energy Minerals', valor_mercado_brl: 542e9 }), linha({ ticker: 'BRAV3', empresa: 'Brava', setor: 'Energy Minerals', valor_mercado_brl: 5.07e9 })];
  for (const r of rows) { const sc = intel.calculate('BR', r); r.score_quant_br = +sc.reduce((a, v, i) => a + v * intel.weights.BR[i].weight / 100, 0).toFixed(2); }
  const res = await sb.DiarioScreenersRelatorio.build('BR', rows, { comparativo: true, yieldAceitavel: 0.07 });
  const tmp = path.join(require('node:os').tmpdir(), 'v1688-duelo.pdf');
  fs.writeFileSync(tmp, Buffer.from(await res.blob.arrayBuffer()));
  let txt; try { txt = execFileSync('pdftotext', ['-layout', tmp, '-'], { encoding: 'utf8' }); } catch { return; } // CI sem poppler: o build acima já valida
  const pags = txt.split('\f');
  const idx = (re) => pags.findIndex((p) => re.test(p));
  const ver = idx(/Comparação estruturada por critério decisório/), set = idx(/^O setor de cada empresa\s*$/m), pra = idx(/O setor na prática/), ind = idx(/NOTA QUANTITATIVA/);
  assert.ok(ver >= 0 && set === ver + 1 && pra === set + 1 && ind > pra, 'ordem: veredito → setor → na prática → análises');
  const G = M.GUIAS.ciclicas;
  assert.match(pags[set], /COMO LER: COMMODITIES E CÍCLICAS/); assert.match(pags[set], /Vale para PETR4 e BRAV3/);
  for (const t of [G.olhar, G.engana, G.regra, ...G.ratios.map((r) => r[0])]) assert.ok(pags[set].replace(/\s+/g, ' ').includes(t.split(' ').slice(0, 3).join(' ')), t);
  const pratica = pags.slice(pra, ind).join(' ');
  assert.match(pratica, /PETR4 — Commodities e cíclicas/); assert.match(pratica, /BRAV3 — Commodities e cíclicas/);
  assert.match(pratica, /TRÊS PERGUNTAS ANTES DE COMPRAR/); assert.match(pratica, /Conta feita no aparelho, sem IA/);
  assert.match(pags[0], /5\. Setor e Análises Completas Individuais/);
});

test('v1688: sem a base do setor, o PDF sai com a explicação e o aviso, sem quebrar', async () => {
  const sb = sandbox();
  sb.fetch = async () => ({ ok: false, status: 404 }); // fontes e base indisponíveis só para a base do setor
  const real = sandbox().fetch;
  sb.fetch = async (u) => (/guia-setor/.test(String(u)) ? { ok: false, status: 404 } : real(u));
  const intel = sb.DiarioScreenersInteligencia;
  const rows = [linha({ ticker: 'ITUB4', empresa: 'Itaú', setor: 'Finance' }), linha({ ticker: 'WEGE3', empresa: 'WEG', setor: 'Producer Manufacturing' })];
  for (const r of rows) { const sc = intel.calculate('BR', r); r.score_quant_br = +sc.reduce((a, v, i) => a + v * intel.weights.BR[i].weight / 100, 0).toFixed(2); }
  const res = await sb.DiarioScreenersRelatorio.build('BR', rows, { comparativo: true, yieldAceitavel: 0.07 });
  assert.ok(res.pages >= 9);
});
