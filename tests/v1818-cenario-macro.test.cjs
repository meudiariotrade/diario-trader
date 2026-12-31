/* v1818 — Cenário macro em Mercado › Tempo › Juros & Cenários: ligações medidas no histórico, amostra e período,
 * estado com data e "Entender" só para capítulo que existe. As contas de referência são refeitas aqui, à mão. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const C = require('../src/market/cenario-macro-v1818.js');
const Cursos = require('../src/studies/curso-leitor-v1686.js');
const J = (f) => JSON.parse(fs.readFileSync(path.join(raiz, f), 'utf8'));
const rf = J('dados-publicos/rf-series.json'), mh = J('dados-publicos/macro-historica.json'), us = J('dados-publicos/us10y-historia.json');
/* Ibovespa mês a mês: a mesma série da Sazonalidade do app, congelada em 27/12/2026 para a aula da tela Pulso. */
const ibov = J('cursos/videoaulas/dados/tela-pulso-base.json').ibovMes.anos.flatMap((r) => r.slice(1).map((v, i) => [r[0] + '-' + String(i + 1).padStart(2, '0'), v])).filter((p) => p[1] != null);
const HOJE = '2026-12';

/* ---- conta à mão, sem usar as funções do módulo ---- */
const prox = (ym, k) => { let [a, m] = ym.split('-').map(Number); m += k; while (m > 12) { m -= 12; a++; } while (m < 1) { m += 12; a--; } return a + '-' + String(m).padStart(2, '0'); };
function cdiFimDeMes(pts, ate) {
  const mud = {}; for (const [t, v] of pts) mud[new Date(t * 1000).toISOString().slice(0, 7)] = v;
  const out = {}; let ym = Object.keys(mud).sort()[0], v = null;
  while (ym <= ate) { if (mud[ym] != null) v = mud[ym]; out[ym] = v; ym = prox(ym, 1); }
  return out;
}
const dif = (o) => { const r = {}; for (const k of Object.keys(o)) { const a = o[prox(k, -1)]; if (a != null && o[k] != null) r[k] = Math.round((o[k] - a) * 100) / 100; } return r; };
function manual(x, y, lim, lag = 0) {
  const p = Object.keys(y).sort().map((t) => [t, x[lag ? prox(t, -lag) : t], y[t]]).filter((q) => Number.isFinite(q[1]) && Number.isFinite(q[2]));
  const sobe = p.filter((q) => q[1] > lim), cai = p.filter((q) => q[1] < -lim);
  const mx = p.reduce((s, q) => s + q[1], 0) / p.length, my = p.reduce((s, q) => s + q[2], 0) / p.length;
  let a = 0, b = 0, c = 0; for (const q of p) { a += (q[1] - mx) * (q[2] - my); b += (q[1] - mx) ** 2; c += (q[2] - my) ** 2; }
  return { n: p.length, de: p[0][0], ate: p[p.length - 1][0], corr: Math.round((a / Math.sqrt(b * c)) * 100) / 100,
    sobeN: sobe.length, sobePct: Math.round((sobe.filter((q) => q[2] > 0).length / sobe.length) * 100), sobeMedia: Math.round((sobe.reduce((s, q) => s + q[2], 0) / sobe.length) * 100) / 100,
    caiN: cai.length, caiPct: Math.round((cai.filter((q) => q[2] < 0).length / cai.length) * 100) };
}
const objDe = (pts) => { const o = {}; for (const [k, v] of pts) o[String(k).slice(0, 7)] = v; return o; };

const med = C.medir({ rf, mh, us10y: us, ibov, usd: null, hojeYm: HOJE });
const lig = (id) => med.ligacoes.find((l) => l.id === id);

test('Selic → DI de 1 ano bate com a conta feita à mão (CDI do BC × Tesouro Prefixado ~1 ano)', () => {
  const selic = cdiFimDeMes(rf.cdi, prox(HOJE, -1));
  const di = objDe(mh.series.preCurto.filter((p) => p[0] < HOJE));
  const m = manual(dif(selic), dif(di), 0.05), L = lig('selic-di1a');
  assert.equal(L.n, m.n); assert.equal(L.de, m.de); assert.equal(L.ate, m.ate); assert.equal(L.corr, m.corr);
  assert.equal(L.sobe.n, m.sobeN); assert.equal(L.sobe.pct, m.sobePct); assert.equal(L.sobe.media, m.sobeMedia);
  assert.equal(L.cai.n, m.caiN); assert.equal(L.cai.pct, m.caiPct);
  assert.ok(L.n >= 100, 'pelo menos 100 meses');
  assert.match(L.frase, new RegExp('Nos ' + m.sobeN + ' meses em que a Selic subiu'));
  assert.match(L.periodo, /^\d{2}\/\d{4} a \d{2}\/\d{4}$/);
});

test('DI longo → Ibovespa (WIN) e IPCA (no mês da divulgação) → DI batem com a conta à mão', () => {
  const dl = dif(objDe(mh.series.preLongo.filter((p) => p[0] < HOJE)));
  const m = manual(dl, objDe(ibov.filter((p) => p[0] < HOJE)), 0.3), L = lig('dilongo-win');
  assert.deepEqual([L.n, L.sobe.n, L.sobe.pct, L.cai.n, L.cai.pct, L.corr], [m.n, m.sobeN, m.sobePct, m.caiN, m.caiPct, m.corr]);
  assert.equal(L.costuma, m.sobePct <= 35 ? 'cai' : m.sobePct >= 65 ? 'sobe' : 'sem_direcao');
  const ip = manual(dif(objDe(mh.series.ipca12)), dif(objDe(mh.series.preCurto.filter((p) => p[0] < HOJE))), 0.1, 1), Li = lig('ipca-di1a');
  assert.deepEqual([Li.n, Li.sobe.n, Li.sobe.pct, Li.cai.n, Li.cai.pct], [ip.n, ip.sobeN, ip.sobePct, ip.caiN, ip.caiPct]);
});

test('dólar com série própria: a ligação usa o retorno mensal e o ano completo para o fiscal', () => {
  // série inventada só para a conta: alta de 1% quando o DI longo sobe, queda de 1% nos outros meses
  const dl = dif(objDe(mh.series.preLongo.filter((p) => p[0] < HOJE)));
  const usd = Object.keys(dl).map((k) => [k, dl[k] > 0 ? 1 : -1]);
  const m2 = C.medir({ rf, mh, us10y: us, ibov, usd, hojeYm: HOJE });
  const L = m2.ligacoes.find((l) => l.id === 'dilongo-dolar');
  const m = manual(dl, objDe(usd), 0.3);
  assert.deepEqual([L.n, L.sobe.n, L.sobe.pct, L.cai.n], [m.n, m.sobeN, 100, m.caiN]);
  assert.equal(L.costuma, 'sobe');
  const Lf = m2.ligacoes.find((l) => l.id === 'divida-dolar');
  assert.ok(Lf.n >= 1 && Lf.anual, 'fiscal × dólar por ano');
  assert.equal(Lf.pequena, true, 'menos de 10 anos de cada lado é amostra pequena');
  assert.match(Lf.frase, /Amostra pequena/);
});

test('amostra pequena ganha a ressalva; ligação sem série diz "Conferir" e não inventa número', () => {
  const f = lig('divida-dilongo');
  assert.ok(f.n > 0 && f.n < 25, 'uma conta por ano');
  assert.equal(f.pequena, true);
  assert.match(f.frase, /Amostra pequena \(\d+ de alta e \d+ de queda\)/);
  const sem = lig('selic-dolar');
  assert.equal(sem.n, 0);
  assert.match(sem.frase, /^Conferir/);
  for (const L of med.ligacoes) { assert.match(L.frase, /Frequência do passado, não promessa\.|^Conferir/, L.id); assert.doesNotMatch(L.frase, /NaN|undefined/, L.id); }
});

test('"Entender" aponta só para capítulo que existe na Financial Academy', () => {
  const usados = new Set([...C.PECAS.flatMap((p) => p.cap), ...med.ligacoes.map((l) => l.cap)]);
  for (const id of usados) assert.ok(C.CAPITULOS[id], 'sem título: ' + id);
  for (const [id, titulo] of Object.entries(C.CAPITULOS)) {
    const curso = Cursos.tem(id);
    assert.ok(curso, 'capítulo fora do leitor: ' + id);
    const md = fs.readdirSync(path.join(raiz, 'cursos', curso)).filter((f) => /^\d+\.md$/.test(f)).map((f) => fs.readFileSync(path.join(raiz, 'cursos', curso, f), 'utf8').split('\n')[0]);
    assert.ok(md.includes('# ' + id + ' | ' + titulo), 'título diferente do capítulo: ' + id);
  }
});

test('tela: cada peça mostra estado (valor ou Conferir), duas leituras e o Entender; sem número inventado', () => {
  C._st.med = med;
  const h = C.html();
  for (const p of C.PECAS) assert.match(h, new RegExp('data-cm1818-peca="' + p.id + '"'));
  assert.match(h, /Duas leituras/);
  assert.match(h, /data-cm1818-cap="economia-juros"/);
  assert.match(h, /Conferir/); // sem DiarioDados no node, as taxas de hoje ficam "Conferir"
  /* v1822: o fechamento do mês vem de dados-publicos/rf-series.json, que a rotina atualiza; o teste lê o mesmo número. */
  const diLongo = Number(med.ultimos.diLongo.v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  assert.ok(h.includes('DI longo (Tesouro Prefixado ~5 anos)</span><b>' + diLongo + '%'), 'DI longo ' + diLongo + '%');
  assert.match(h, /referente a dez\/2026/);
  const db = med.ultimos.divBruta, mes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(db.ym.slice(5, 7)) - 1] + '/' + db.ym.slice(0, 4);
  const dbTxt = Number(db.v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  assert.match(h, new RegExp('Dívida bruta do governo / PIB</span><b>' + dbTxt + '%</b><small><span class="md1818" data-md1818="ok"[^>]*>referente a ' + mes.replace('/', '\\/')));
  assert.doesNotMatch(h, /NaN|undefined|null%/);
  C._st.med = null;
});

test('cenário mora dentro de Juros & Cenários, sem aba nova, e o script entra no app e no offline', () => {
  const ui = fs.readFileSync(path.join(raiz, 'src/market/extremos-ui-v1329.js'), 'utf8');
  assert.match(ui, /DiarioCenarioMacro\.html\(/);
  const abas = ui.split('aria-label="Visões da Máquina do Tempo">')[1].split('</div>')[0].match(/data-mt-modo="([a-z_]+)"/g).map((x) => x.slice(14, -1));
  assert.deepEqual(abas, ['termometros', 'relogio', 'topo', 'timeline', 'cenarios', 'marcos', 'setorial', 'valuation_crises', 'cadeia_macro']);
  assert.match(fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8'), /src\/market\/cenario-macro-v1818\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /"src\/market\/cenario-macro-v1818\.js"/);
  const src = fs.readFileSync(path.join(raiz, 'src/market/cenario-macro-v1818.js'), 'utf8');
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ""), /supabase|setInterval|NEWS_CACHE|\.put\(/i);
});
