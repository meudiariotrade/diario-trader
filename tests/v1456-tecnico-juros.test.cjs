const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const raiz = path.resolve(__dirname, '..');
const modUrl = (rel) => pathToFileURL(path.resolve(raiz, rel)).href;
const ler = (rel) => fs.readFileSync(path.resolve(raiz, rel), 'utf8');

// Formatos reais dos feeds oficiais (trechos), conferidos em 11/12/2026.
const FEED_COPOM = `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title type="text">RSS - Feeds do BC</title>
<entry><id>sitefeeds_21352</id><title type="text">BC - Copom Comunicado - 283ª Reunião - Copom mantém a taxa Selic em 13,75% a.a.</title><updated>2026-12-09T18:44:17-03:00</updated><link rel="alternate" href="https://www.bcb.gov.br//controleinflacao/comunicadoscopom/21352" /><content type="html">&lt;p&gt;O Copom decidiu manter a taxa Selic em 13,75% a.a.&lt;/p&gt;</content></entry>
<entry><id>sitefeeds_21309</id><title type="text">BC - Copom Comunicado - 282ª Reunião - Copom mantém a taxa Selic em 13,75% a.a.</title><updated>2026-11-04T18:31:35-03:00</updated><link rel="alternate" href="https://www.bcb.gov.br//controleinflacao/comunicadoscopom/21309" /></entry>
<entry><id>sitefeeds_21261</id><title type="text">BC - Copom Comunicado - 281ª Reunião - Copom reduz a taxa Selic para 13,75% a.a.</title><updated>2026-09-16T18:32:02-03:00</updated><link rel="alternate" href="https://www.bcb.gov.br//controleinflacao/comunicadoscopom/21261" /></entry>
</feed>`;
const FEED_FED = `<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Federal Reserve Board announces approval of application</title><link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/orders20261210a.htm]]></link><category>Orders on Banking Applications</category></item>
<item><title>Federal Reserve issues FOMC statement</title><link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm]]></link><category>Monetary Policy</category><pubDate>Wed, 09 Dec 2026 19:00:00 GMT</pubDate></item>
<item><title>Federal Reserve issues FOMC statement</title><link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261028a.htm]]></link><category>Monetary Policy</category></item>
</channel></rss>`;
const PAG_FOMC = '<html><body><div id="article"><p>Recent indicators suggest ...</p><p>In support of its goals, the Committee decided to raise the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent. In considering ...</p></div></body></html>';

test('v1456: lê a decisão do Copom no feed oficial do Banco Central', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/juros-decisoes-v1456.mjs'));
  const d = m.lerFeedCopom(FEED_COPOM);
  assert.deepEqual({ data: d.data, acao: d.acao, taxa: d.taxa, reuniao: d.reuniao }, { data: '2026-12-09', acao: 'manutencao', taxa: 13.75, reuniao: 283 });
  assert.equal(d.url, 'https://www.bcb.gov.br/controleinflacao/comunicadoscopom/21352');
  assert.equal(m.lerTituloCopom('Copom reduz a taxa Selic para 14,00% a.a.').acao, 'corte');
  assert.equal(m.lerTituloCopom('Copom eleva a taxa Selic para 15,00% a.a.').acao, 'alta');
  assert.equal(m.lerFeedCopom('<html>erro</html>'), null);
});

test('v1456: lê a decisão do FOMC no comunicado oficial do Fed (frações como 4-1/4)', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/juros-decisoes-v1456.mjs'));
  assert.deepEqual(m.linkUltimoFomc(FEED_FED), { data: '2026-12-09', url: 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm' });
  assert.deepEqual(m.lerComunicadoFomc(PAG_FOMC), { acao: 'alta', min: 4, max: 4.25, taxa: 4.25 });
  assert.deepEqual(m.lerComunicadoFomc('the Committee decided to maintain the target range for the federal funds rate at 3-1/2 to 3-3/4 percent.'), { acao: 'manutencao', min: 3.5, max: 3.75, taxa: 3.75 });
  assert.deepEqual(m.lerComunicadoFomc('the Committee decided to lower the target range for the federal funds rate by 1/2 percentage point to 4-3/4 to 5 percent.'), { acao: 'corte', min: 4.75, max: 5, taxa: 5 });
  assert.equal(m.fracaoNum('4-1/4'), 4.25);
  assert.equal(m.lerComunicadoFomc('<p>sem decisão</p>'), null);

  const buscar = async (url) => ({
    ok: true,
    text: async () => (url.includes('comunicadoscopom') ? FEED_COPOM : url.endsWith('press_all.xml') ? FEED_FED : url.includes('monetary20261209a') ? PAG_FOMC : ''),
  });
  const dec = await m.buscarDecisoesOficiais(buscar);
  assert.equal(dec.selic.taxa, 13.75);
  assert.equal(dec.fed.max, 4.25);
  assert.equal(dec.fed.fonte, 'Federal Reserve (comunicado do FOMC)');
  // Fonte fora do ar: não quebra nada.
  const nada = await m.buscarDecisoesOficiais(async () => { throw new Error('rede'); });
  assert.deepEqual(nada, { selic: null, fed: null });
});

test('v1456: ciclos mostram a decisão de 09/12 (Copom manteve 13,75%; Fed subiu para 4,00–4,25%) e a próxima reunião', async () => {
  const m = await import(modUrl('cloudflare/diario-noticias/maquina-tempo-v1341.mjs'));
  const d = await import(modUrl('cloudflare/diario-noticias/juros-decisoes-v1456.mjs'));
  const decisoes = {
    selic: { ...d.lerFeedCopom(FEED_COPOM), fonte: 'Banco Central (comunicado do Copom)' },
    fed: { ...d.lerComunicadoFomc(PAG_FOMC), data: '2026-12-09', url: 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm', fonte: 'Federal Reserve (comunicado do FOMC)' },
  };
  // Série do FRED ainda sem a reunião de 09/12 (atraso normal) e Selic do SGS sem mudança (manutenção).
  const fredAtrasado = m.JUROS_RESERVA.fed.filter(([x]) => x < '2026-12-01').map(([x, v]) => ({ d: x, v }));
  const sgs = m.JUROS_RESERVA.selic.map(([x, v]) => ({ d: x, v }));
  const c = m.montarCiclos({ selic: sgs, fed: fredAtrasado, parcial: {}, decisoes }, '2026-12-11');

  assert.equal(c.fed.taxaAtual, '4,25%');
  assert.match(c.fed.statusAtual, /^Faixa 4,00%–4,25% · /);
  assert.match(c.fed.statusAtual, /Última decisão 09\/12: FOMC subiu para 4,00%–4,25%/);
  assert.match(c.fed.statusAtual, /próxima decisão 27\/01/);
  assert.match(c.fed.fonte, /comunicado do FOMC de 09\/12/);
  assert.equal(c.fed.ultimaDecisao.data, '2026-12-09');

  assert.equal(c.selic.taxaAtual, '13,75%');
  assert.match(c.selic.statusAtual, /Última decisão 09\/12: Copom manteve em 13,75%/);
  assert.doesNotMatch(c.selic.statusAtual, /próxima decisão 09\/12/);
  assert.match(c.selic.fonte, /comunicado do Copom de 09\/12/);

  // Sem a decisão nova, a reserva interna já traz o Fed de 09/12 (conferido no comunicado oficial).
  const r = m.montarCiclos(null, '2026-12-11');
  assert.equal(r.fed.taxaAtual, '4,25%');
  // Decisão com data futura nunca entra.
  const fut = m.montarCiclos({ selic: sgs, fed: fredAtrasado, parcial: {}, decisoes }, '2026-12-08');
  assert.equal(fut.fed.taxaAtual, '4,00%');
  assert.equal(fut.fed.ultimaDecisao, null);
});

test('v1456: Worker refaz sozinho depois de reunião e o Atualizar (?fresh=1) traz dado novo', async () => {
  const d = await import(modUrl('cloudflare/diario-noticias/juros-decisoes-v1456.mjs'));
  const e = await import(modUrl('cloudflare/diario-noticias/extremos-v1329.mjs'));
  const agora = Date.parse('2026-12-10T12:00:00Z');
  const base = (geradoEm, ult) => ({ indices: [1, 2, 3, 4, 5], geradoEm, maquina: { ciclos: { selic: { ultimaDecisao: ult ? { data: ult } : null }, fed: { ultimaDecisao: ult ? { data: ult } : null } } } });

  assert.equal(d.ultimaReuniaoPassada('fed', agora), '2026-12-09');
  assert.equal(d.ultimaReuniaoPassada('selic', Date.parse('2026-12-09T20:00:00Z')), '2026-11-04');
  assert.equal(d.decisaoPendente(base('2026-12-10T11:00:00Z', null), agora), true);
  assert.equal(d.decisaoPendente(base('2026-12-10T11:00:00Z', '2026-12-09'), agora), false);
  // Depois de 3 dias para de insistir (fonte oficial fora do ar não vira recálculo sem fim).
  assert.equal(d.decisaoPendente(base('2026-12-20T11:00:00Z', null), Date.parse('2026-12-20T12:00:00Z')), false);

  assert.equal(e.extremosPrecisaRefazer(null, agora), true);
  assert.equal(e.extremosPrecisaRefazer(base('2026-12-10T11:50:00Z', '2026-12-09'), agora), false);
  assert.equal(e.extremosPrecisaRefazer(base('2026-12-10T05:00:00Z', '2026-12-09'), agora), true); // > 6 h
  assert.equal(e.extremosPrecisaRefazer(base('2026-12-10T11:00:00Z', null), agora), true); // reunião não refletida
  assert.equal(e.extremosPrecisaRefazer(base('2026-12-10T11:45:00Z', '2026-12-09'), agora, { fresh: true }), true); // botão, > 10 min
  assert.equal(e.extremosPrecisaRefazer(base('2026-12-10T11:55:00Z', '2026-12-09'), agora, { fresh: true }), false); // botão, dado de 5 min

  // Cron só age nos minutos múltiplos de 10 e com o dado velho.
  let leu = 0;
  const env = { NEWS_CACHE: { get: async () => { leu++; return base(new Date().toISOString(), '2099-01-01'); }, put: async () => {} } };
  assert.equal(await e.extremosCronV1456({ scheduledTime: Date.parse('2026-12-10T12:02:00Z') }, env), false);
  assert.equal(leu, 0);
  assert.equal(await e.extremosCronV1456({ scheduledTime: Date.parse('2026-12-10T12:10:00Z') }, env), false);
  assert.equal(leu, 1);

  // Rota: lê o KV, sem cache de borda; resposta do botão vem sem cache.
  const respostas = [];
  const E = (body, req, env2, st, cc) => { respostas.push(cc); return body; };
  await e.extremosRotaV1329(new Request('https://x.dev/v1/extremos?fresh=1'), env, E);
  await e.extremosRotaV1329(new Request('https://x.dev/v1/extremos'), env, E);
  assert.deepEqual(respostas, ['no-store', 'public, max-age=300']);

  const snap = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(snap, /o\.waitUntil\(extremosCronV1456\(e,t\)/);
});

test('v1456: app pede dado novo no Atualizar e mostra a data dos dados', () => {
  const ui = ler('src/market/extremos-ui-v1329.js');
  assert.match(ui, /'\/v1\/extremos' \+ \(forcar \? '\?fresh=1' : ''\)/);
  assert.match(ui, /cache: forcar \? 'no-store' : 'default'/);
  assert.match(ui, /data-mt-gerado/);
  assert.doesNotMatch(ui, /diario-extremos-cache-v1349/);
});

test('v1456: painel do Técnico e abas da Máquina do Tempo saem do carrossel que cortava os números', () => {
  const tema = ler('src/app-theme.css');
  const regrasCarrossel = tema.split('\n').filter((l) => l.includes('div:has(> button + button + button)'));
  assert.ok(regrasCarrossel.length >= 9);
  for (const l of regrasCarrossel) assert.match(l, /:not\(\.tech-opp-board\)/, l.slice(0, 80));
  const an = ler('analises.css');
  assert.match(an, /#an-root \.tech-opp-board>button\.tech-opp-card\{[^}]*height:auto!important/);
  assert.match(tema, /\.ext1329-fbar>button\.btn\[data-mt-ciclo\]\{background:#FFFFFF!important/);
  assert.match(tema, /\.mt1341-subtabs>button\{white-space:normal!important/);
});
