const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const carregar = () => import('../cloudflare/diario-noticias/copom-di-v1310.mjs');
const juros = () => import('../cloudflare/diario-noticias/juros.mjs');

const HOJE = new Date('2026-12-07T15:00:00Z'); // segunda-feira

/** Gera um mapa de scanner a partir de um caminho conhecido do CDI (troca no dia útil após cada decisão). */
async function mapaDoCaminho(cdi, movs) {
  const { diasUteis, COPOM } = await juros();
  const { verticesMensais, vigencia } = await carregar();
  const hj = '2026-12-07';
  const trocas = COPOM.filter((r) => r[1] >= hj).slice(0, movs.length).map((r, i) => ({ du: diasUteis(HOJE, vigencia(r[1])), mov: movs[i] }));
  const m = new Map();
  for (const v of verticesMensais(HOJE)) {
    const du = diasUteis(HOJE, new Date(v.venc + 'T12:00:00Z'));
    let logF = 0, taxa = cdi;
    for (let d = 0; d < du; d++) {
      for (const t of trocas) if (t.du === d) taxa += t.mov / 100;
      logF += Math.log(1 + taxa / 100) / 252;
    }
    const close = +((Math.exp(logF * 252 / du) - 1) * 100).toFixed(3);
    m.set(v.tk.toUpperCase(), { s: v.tk, close, chp: 0, cha: 0, desc: '', atraso: true });
  }
  return m;
}

test('v1310: divide o movimento entre os múltiplos de 25 pb vizinhos', async () => {
  const { cenarios } = await carregar();
  assert.deepEqual(cenarios(-10), [{ mov_pb: 0, prob: 60 }, { mov_pb: -25, prob: 40 }]);
  assert.deepEqual(cenarios(0), [{ mov_pb: 0, prob: 100 }]);
  assert.deepEqual(cenarios(37.5), [{ mov_pb: 25, prob: 50 }, { mov_pb: 50, prob: 50 }]);
  assert.deepEqual(cenarios(-50), [{ mov_pb: -50, prob: 100 }]);
  assert.deepEqual(cenarios(NaN), []);
});

test('v1310: calendário de 2027 e nome da reunião por ano (R1/2027, não R9)', async () => {
  const { COPOM, focusReuniao } = await juros();
  const { nomeReuniao, vigencia } = await carregar();
  assert.equal(COPOM.filter((r) => r[1].startsWith('2027')).length, 8);
  assert.equal(nomeReuniao('2026-12-09'), 'R8/2026');
  assert.equal(nomeReuniao('2027-01-27'), 'R1/2027');
  assert.equal(nomeReuniao('2027-12-08'), 'R8/2027');
  assert.equal(vigencia('2026-12-09').toISOString().slice(0, 10), '2026-12-10');
  assert.equal(focusReuniao([{ Reuniao: 'R1/2027', Mediana: 13.5, Data: '2026-12-15' }], '2026-12-10')?.reuniao, 'R1/2027');
});

test('v1310: recupera da curva um caminho conhecido (mantém, corta 25, corta 50, mantém)', async () => {
  const { copomImplicito, curvaMensal, verticesMensais } = await carregar();
  const m = await mapaDoCaminho(13.65, [0, -25, -50, 0]);
  const p = copomImplicito(curvaMensal(m, verticesMensais(HOJE), HOJE), 13.65, HOJE, { selic: 13.75 });
  assert.deepEqual(p.reunioes.map((r) => r.nome), ['R8/2026', 'R1/2027', 'R2/2027', 'R3/2027']);
  const movs = p.reunioes.map((r) => r.mov_pb);
  [0, -25, -50, 0].forEach((esp, i) => assert.ok(Math.abs(movs[i] - esp) < (p.reunioes[i].fraco ? 6 : 2), `reunião ${i}: ${movs[i]} ≈ ${esp}`));
  assert.equal(p.reunioes[0].cenarios[0].mov_pb, 0);
  assert.ok(p.reunioes[0].cenarios[0].prob >= 95);
  assert.equal(p.reunioes[1].cenarios[0].mov_pb, -25);
  assert.ok(Math.abs(p.reunioes[3].acum_pb + 75) < 6);
  assert.ok(Math.abs(p.reunioes[3].selic_impl - 13.0) < 0.06);
  assert.equal(p.reunioes[0].vertice, 'DI1F27', 'contrato que mais cobre o trecho de dezembro');
  assert.equal(p.reunioes[1].vertice, 'DI1H27');
  assert.ok(p.reunioes.every((r) => typeof r.fraco === 'boolean'));
  assert.equal(p.horizonte.vertice, 'DI1F28');
  assert.match(p.aviso, /não previsão/);
});

test('v1310: sem CDI ou sem curva não inventa probabilidade', async () => {
  const { copomImplicito } = await carregar();
  assert.equal(copomImplicito([], 13.65, HOJE), null);
  assert.equal(copomImplicito([{ cod: 'DI1F27', du: 18, taxa: 13.66 }], null, HOJE), null);
});

test('v1310: BC fora do ar → Selic e IPCA pelo TradingView, CDI estimado e marcado', async () => {
  const { enriquecerJurosV1310, TICKERS_TV_V1310 } = await carregar();
  const m = await mapaDoCaminho(13.65, [0, 0, 0, 0]);
  m.set(TICKERS_TV_V1310.selic, { close: 13.75 });
  m.set(TICKERS_TV_V1310.ipca12, { close: 4.63 });
  const o = enriquecerJurosV1310({ erro_bc: 'x' }, m, HOJE);
  assert.equal(o.selic.v, 13.75);
  assert.match(o.selic.fonte, /TradingView/);
  assert.equal(o.selic.desde, '');
  assert.deepEqual(o.cdi, { v: 13.65, d: '', estimado: true });
  assert.equal(o.ipca12.v, 4.63);
  assert.ok(o.real > 8.7 && o.real < 8.75);
  assert.equal(o.copom_prob.cdi_estimado, true);
  assert.equal(o.copom_prob.reunioes[0].cenarios[0].prob, 100);
  // com o BC no ar, nada é trocado
  const b = enriquecerJurosV1310({ selic: { v: 13.75, desde: '05/11/2026' }, cdi: { v: 13.65, d: '05/12/2026' } }, m, HOJE);
  assert.equal(b.selic.desde, '05/11/2026');
  assert.equal(b.cdi.estimado, undefined);
  assert.equal(b.copom_prob.cdi_estimado, false);
});

test('v1310: ligado no Worker de produção, no juros.mjs, no workflow e na tela', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const p = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(p, /import \{enriquecerJurosV1310,tickersV1310\} from '\.\/copom-di-v1310\.mjs'/);
  assert.match(p, /\.\.\.tickersV1310\(e\)\]/);
  assert.match(p, /return enriquecerJurosV1310\(l,c\.status==="fulfilled"\?c\.value:null,e\)/);
  assert.match(p, /\["2027-12-07","2027-12-08"\]\]/);
  assert.doesNotMatch(p, /`R\$\{o\+1\}/);
  const j = ler('cloudflare/diario-noticias/juros.mjs');
  assert.match(j, /enriquecerJurosV1310\(o,/);
  const w = ler('.github/workflows/cloudflare-noticias.yml');
  assert.match(w, /tests\/v1310-copom-di\.test\.cjs/);
  const ui = ler('src/domains/core/05-mercado-e-noticias.js');
  assert.match(ui, /function j10CopomHtml/);
  assert.match(ui, /role="progressbar" aria-label=/);
  assert.match(ui, /\$\{j10CopomHtml\(e\)\}<\/div>`/);
  const sb = ler('cloudflare/diario-noticias/copom-di-v1310.mjs');
  assert.doesNotMatch(sb, /supabase\.|createClient|setInterval/);
});
