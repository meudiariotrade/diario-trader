// v1628: Trend Template de Minervini no S&P 500 inteiro (varredura pública + Central do Motor e Oportunidades).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const ler = f => fs.readFileSync(path.join(root, f), 'utf8');
const Engine = require('../src/analysis/tecnico-engine.js');

const serie = (drift, n = 400) => {
  let p = 50; const out = [];
  for (let i = 0; i < n; i++) { p *= 1 + drift + Math.sin(i / 7) * 0.004; out.push({ t: Date.UTC(2025, 0, 1) + i * 864e5, o: p, h: p * 1.01, l: p * .99, c: p, v: 1e6 }); }
  return out;
};

test('varredura usa o motor canônico e força relativa contra o próprio S&P 500', async () => {
  const S = await import(path.join(root, 'scripts/atualizar-minervini-sp500.mjs'));
  assert.equal(S.percentil(5, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 45);
  assert.equal(S.percentil(5, [1, 2, 3]), null, 'menos de 10 ações não gera percentil');
  const closes = Array.from({ length: 300 }, (_, i) => 100 + i);
  const f = S.forcaBruta(closes), p = closes.at(-1);
  assert.ok(Math.abs(f - (.4 * (p / closes.at(-64) - 1) + .2 * (p / closes.at(-127) - 1) + .2 * (p / closes.at(-190) - 1) + .2 * (p / closes.at(-253) - 1))) < 1e-12);
  const lista = Array.from({ length: 20 }, (_, i) => ({ t: 'T' + i, nome: 'N' + i, setor: i % 2 ? 'Saúde' : 'Tecnologia', candles: serie((i - 8) * 0.0006) }));
  lista.push({ t: 'NOVA', nome: 'Nova', setor: 'Energia', candles: serie(.001, 120) });
  const out = S.avaliar(lista, new Date('2026-12-18T23:00:00Z'));
  assert.equal(out.universo, 21);
  assert.equal(out.comDados, 20);
  assert.equal(out.ativos.find(a => a.t === 'NOVA').score, null);
  for (const a of out.ativos.filter(x => x.score !== null)) {
    const l = lista.find(x => x.t === a.t);
    const tt = Engine.trendTemplate(l.candles, 1, a.rs, false, { rsScope: 'sp500_40_20_20_20' });
    assert.equal(a.score, tt.score, a.t + ': nota igual à do motor canônico');
    assert.deepEqual(a.c, tt.checks.map(Boolean));
  }
  assert.equal(out.passam8, out.ativos.filter(a => a.score === 8).length);
  assert.equal(out.setores.reduce((s, x) => s + x.n, 0), out.passam8);
  assert.equal(out.condicoes.length, 8);
});

test('lista do S&P 500 em CSV com aspas e setores em português', async () => {
  const S = await import(path.join(root, 'scripts/atualizar-minervini-sp500.mjs'));
  const r = S.parseCsv('Symbol,Security,GICS Sector\nBRK.B,"Berkshire Hathaway, Inc.",Financials\r\nA,"x ""y""",Health Care\n');
  assert.deepEqual(r[0], { Symbol: 'BRK.B', Security: 'Berkshire Hathaway, Inc.', 'GICS Sector': 'Financials' });
  assert.equal(r[1].Security, 'x "y"');
  assert.equal(S.SETORES['Health Care'], 'Saúde');
  assert.equal(Object.keys(S.SETORES).length, 11);
});

test('barra do dia ainda aberta em Nova York fica de fora', async () => {
  const S = await import(path.join(root, 'scripts/atualizar-minervini-sp500.mjs'));
  const c = [{ t: Date.parse('2026-12-17T14:30:00Z') }, { t: Date.parse('2026-12-18T14:30:00Z') }];
  assert.equal(S.semBarraAberta(c, new Date('2026-12-18T18:00:00Z')).length, 1, 'meio do pregão');
  assert.equal(S.semBarraAberta(c, new Date('2026-12-18T22:20:00Z')).length, 2, 'depois do fechamento');
});

function dados() {
  const a = (t, setor, score, rs) => ({ t, nome: t + ' Inc', setor, score, rs, c: Array.from({ length: 8 }, (_, i) => i < score), preco: 100, mm50: 90, mm150: 80, mm200: 70, max52: 110, min52: 60, abaixoMax: 9.1, acimaMin: 66.7, var: 1.25, data: '2026-12-18',
    ...(score === 8 ? { plano: { entrada: 100, stop: 92, alvo: 120, rr: 2.5, gatilho: 98, rompeu: true, vcp: t === 'PLTR', estado: 'aguardando_gatilho' } } : {}) });
  return { versao: 1, fechamento: '2026-12-18', universo: 503, comDados: 501, passam8: 2,
    setores: [{ setor: 'Saúde', n: 1, tickers: ['LLY'] }, { setor: 'Tecnologia', n: 1, tickers: ['PLTR'] }],
    ativos: [a('PLTR', 'Tecnologia', 8, 98), a('LLY', 'Saúde', 8, 90), a('AAPL', 'Tecnologia', 7, 75), a('NVDA', 'Tecnologia', 1, 20)] };
}

test('Oportunidades e Central do Motor mostram o S&P 500 só na aba EUA', () => {
  globalThis.window = globalThis;
  delete require.cache[require.resolve('../src/analysis/minervini-sp500-v1628.js')];
  const MM = require('../src/analysis/minervini-sp500-v1628.js');
  globalThis.DiarioMinerviniSP500 = MM;
  MM.setDados(dados());
  const op = MM.renderOportunidades();
  assert.match(op, /Trend Template 8\/8 · S&amp;P 500 inteiro/);
  assert.match(op, /Passam 8\/8<\/span><b>2</);
  assert.match(op, /Ações lidas<\/span><b>501\/503</);
  assert.match(op, /Saúde · <b>1<\/b>/);
  assert.match(op, /data-mm-foco="PLTR"/);
  assert.doesNotMatch(op, /data-mm-foco="AAPL"/, '7/8 não aparece no filtro 8/8');
  assert.match(op, /Fechamento 18\/12\/2026/);

  const ctx = { render() { ctx.n = (ctx.n || 0) + 1; } };
  const alvo = sel => ({ target: { closest: q => q === sel.q ? { dataset: sel.ds } : null, matches: () => false } });
  assert.equal(MM.handleAction(alvo({ q: '[data-mm-nivel]', ds: { mmNivel: '7' } }), ctx), true);
  assert.match(MM.renderOportunidades(), /data-mm-foco="AAPL"/);

  const ce = MM.renderCentral('AAPL');
  assert.match(ce, /AAPL · AAPL Inc/);
  assert.match(ce, /7\/8/);
  assert.match(ce, /Força relativa no percentil 70\+ do S&amp;P 500/);
  assert.equal((ce.match(/class="ok"/g) || []).length, 7);
  assert.equal((ce.match(/class="no"/g) || []).length, 1);

  const MV = require('../src/analysis/motor-vivo-v1600.js');
  MV.setModo('oportunidades');
  const us = MV.renderPanel([], { market: 'US', hideSwitcher: true });
  // As 8/8 entram como os mesmos cards de Oportunidades, com o nome do setup.
  assert.match(us, /<article class="mv16-card buy" data-mv-abrir="PLTR\|buy">/);
  assert.match(us, /data-mv-abrir="LLY\|buy"/);
  assert.doesNotMatch(us, /data-mv-abrir="AAPL\|buy"/, '7/8 não vira card');
  assert.match(us, /<span class="mv16-tag">SEPA 8\/8<\/span>/);
  assert.match(us, /<span class="mv16-tag">VCP<\/span>/);
  assert.match(us, /Alvo \(2,5x\)<\/span><b>120,00/);
  assert.match(us, /<span>Stop<\/span><b>92,00/);
  assert.match(us, /Fechamento · 2,5x risco/);
  assert.match(us, /data-mv-tv="PLTR">Gráfico TV/);
  assert.match(us, /<span>Ativos<\/span><b>2<\/b>/);
  assert.doesNotMatch(us, /S&amp;P 500 inteiro/, 'sem o bloco antigo por setor');
  const br = MV.renderPanel([], { market: 'BR', hideSwitcher: true });
  assert.doesNotMatch(br, /SEPA 8\/8|data-mv-abrir="PLTR/);
  // Na aba EUA a roleta gira pelas 8/8; na BR não.
  assert.deepEqual(MV.listarComExtras([], '1d', 'US').map(o => o.ticker).sort(), ['LLY', 'PLTR']);
  assert.equal(MV.listarComExtras([], '1d', 'BR').length, 0);
  MV.renderPanel([], { market: 'US', hideSwitcher: true });
  MV.state.focoKey = 'PLTR|buy'; MV.state.roleta = true; MV.state.pausado = false; MV.setModo('central');
  const timers = []; const si = globalThis.setInterval; globalThis.setInterval = fn => { timers.push(fn); return 1; };
  let ticks = 0;
  try { MV.startRoleta(() => [], () => '1d', () => { ticks++; }); timers[0](); } finally { globalThis.setInterval = si; MV.stopRoleta(); }
  assert.equal(ticks, 1);
  assert.notEqual(MV.state.focoKey, 'PLTR|buy', 'a roleta trocou de ação');
  assert.match(MV.renderPanel([], { market: 'US', hideSwitcher: true }), new RegExp('Central Neural Ao Vivo · ' + MV.state.focoKey.split('|')[0]));
  // Escolher no seletor da caixa leva a Central para a ação.
  MM.handleChange({ target: { matches: q => q === '[data-mm-sel]', value: 'LLY' } }, ctx);
  assert.equal(MV.state.focoKey, 'LLY|buy');
  MV.setModo('oportunidades');
  MV.setModo('central');
  assert.match(MV.renderPanel([], { market: 'US', hideSwitcher: true }), /Trend Template · S&amp;P 500 \(2 de 501 passam\)/);
  assert.doesNotMatch(MV.renderPanel([], { market: 'BR', hideSwitcher: true }), /Trend Template · S&amp;P 500/);
  MV.setModo('oportunidades');
});

test('plano das 8/8 vem do motor canônico SEPA', async () => {
  const S = await import(path.join(root, 'scripts/atualizar-minervini-sp500.mjs'));
  const C = require('../src/analysis/estrategias-canonicas-v1585.js');
  let p = 100; const c = [];
  for (let i = 0; i < 300; i++) { p *= 1 + 0.002 + Math.sin(i / 7) * 0.01; c.push({ t: i * 864e5, o: p, h: p * 1.01, l: p * 0.99, c: p, v: 1e6 }); }
  const s = C.avaliarSinalCanonico('minervini_sepa', c, { rs: 90 });
  const pl = S.planoSepa(c, 90);
  assert.ok(pl, 'gera plano');
  const ent = c.at(-1).c >= s.gatilho ? c.at(-1).c : s.gatilho;
  assert.equal(pl.stop, Math.round(Math.max(s.stop, ent * 0.92) * 100) / 100, 'fundo da contração, no máximo 8% abaixo');
  assert.ok(pl.stop >= pl.entrada * 0.92 - 0.01);
  assert.equal(pl.rr, 2.5);
  assert.equal(pl.gatilho, Math.round(s.gatilho * 100) / 100);
  assert.ok(pl.entrada > pl.stop && pl.alvo > pl.entrada);
  assert.equal(pl.rompeu, c.at(-1).c >= s.gatilho);
  assert.equal(S.planoSepa(c.slice(0, 100), 90), null, 'sem 1 ano não tem plano');
});

test('carregado no app, no cache offline e sem Supabase', () => {
  const idx = ler('src/index.html');
  assert.ok(idx.indexOf('minervini-sp500-v1628.js') > 0 && idx.indexOf('minervini-sp500-v1628.js') < idx.indexOf('motor-vivo-v1600.js'));
  assert.match(ler('src/service-worker.js'), /"minervini-sp500-v1628\.js"/);
  assert.equal(JSON.parse(ler('release.config.json')).bundles['minervini-sp500-v1628.js'], 'src/analysis/minervini-sp500-v1628.js');
  assert.match(ler('src/analysis/tecnico-ui.js'), /diario:minervini-sp500/);
  for (const f of ['src/analysis/minervini-sp500-v1628.js', 'scripts/atualizar-minervini-sp500.mjs', '.github/workflows/minervini-sp500.yml'])
    assert.doesNotMatch(ler(f), /supabase\.co|createClient|DiarioSupabase|\.rpc\(|SUPABASE_/, f + ' não toca no Supabase');
  const wf = ler('.github/workflows/minervini-sp500.yml');
  assert.match(wf, /git add dados-publicos\/minervini-sp500\.json/);
  assert.match(wf, /MINERVINI_PREVIA: '1'/);
});

test('jornal em imagem do Minervini para o Telegram usa a varredura e só envia sob pedido', async () => {
  const S = await import(path.join(root, 'scripts/atualizar-minervini-sp500.mjs'));
  const J = await import(path.join(root, 'scripts/minervini-jornal-telegram.mjs'));
  const ts = [...S.MAG7, ...Array.from({ length: 20 }, (_, i) => 'T' + i)];
  const lista = ts.map((t, i) => ({ t, nome: t, setor: ['Saúde', 'Tecnologia', 'Financeiro', 'Indústria', 'Energia'][i % 5], candles: serie((i - 12) * 0.0004) }));
  const d = S.avaliar(lista);
  const aapl = d.ativos.find(a => a.t === 'AAPL');
  assert.equal(aapl.graf.c.length, 170, 'Sete Magníficas guardam velas para o gráfico');
  assert.equal(aapl.graf.m200.at(-1), aapl.mm200);
  assert.equal(d.ativos.find(a => a.t === 'T0').graf, undefined, 'só as Sete Magníficas levam velas');
  const h = J.htmlJornal(d);
  assert.match(h, /Modelo de Tendência/);
  for (const nm of Object.values(J.NOMES)) assert.ok(h.includes('>' + nm + '<'), nm);
  assert.match(h, new RegExp('No S&amp;P 500, ' + d.passam8 + ' ações passam nas 8'));
  assert.equal((h.match(/<svg /g) || []).length, 2, 'dois gráficos');
  assert.match(J.legenda(d), /Não é recomendação de compra/);
  const wf = ler('.github/workflows/minervini-sp500.yml');
  assert.match(wf, /if: \(github\.event_name == 'workflow_dispatch' && inputs\.enviar_jornal\) \|\| \(github\.event_name == 'schedule' && steps\.pregao\.outputs\.novo == '1'\)/);
  assert.match(wf, /minervini-jornal-enviado\.json/, 'um jornal por pregão');
  assert.match(wf, /cron: '20 22 \* \* 1-5'/);
  assert.match(wf, /cron: '20 1 \* \* 2-6'/, 'segunda tentativa se o GitHub atrasar');
  assert.match(wf, /\[\[ "\$F" > "\$U" \]\]/);
  assert.ok((wf.match(/git pull --rebase origin main && git push origin HEAD:main/g) || []).length >= 2, 'tenta de novo se o main andou');
  assert.doesNotMatch(wf, /event_name == 'push'[^\n]*enviar/, 'push no main não manda o jornal');
  assert.match(wf, /--enviar/);
  assert.doesNotMatch(ler('scripts/minervini-jornal-telegram.mjs'), /supabase\.co|createClient/);
});
