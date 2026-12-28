/* v1767 — A Áurea e o Conselho usam a ficha do app (base única) e comparam com o último relatório guardado. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.join(__dirname, '..');
globalThis.window = globalThis;
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
require(path.join(R, 'src/shared/catalogo-fundamentos-v1754.js'));
const AF = require(path.join(R, 'src/shared/aurea-ficha-v1767.js'));

/* Linha da ficha como o app a monta (DiarioAnalisesPlus enriquecida + raw certificada). Números da PETR4 em 28/12/2026. */
const linha = (o = {}) => ({ ticker: 'PETR4', empresa: 'Petrobras', setor: 'Energy Minerals', segmento: 'Petróleo, Gás e Biocombustíveis', preco: 41.16, precoFonte: 'Profit · FECHADO', precoEm: '2026-12-26T20:00:00Z', pl: 3.78, pvp: 1.05, dy: 12.41, dyPago: 6.7, cap: 564.6e9, ev_ebitda: 2.99, nota: 3.02, isBanco: false, valDin: { yieldBazinPct: 8.81, keNominalPct: 17.25 },
  raw: { roe: 27.82, roic: 16.52, margem_bruta: 52.09, margem_ebitda: 49.13, margem_liquida: 23.8, div_liq_ebitda: 1.03, fcf_yield: 19.96, payout_implicito: 46.9, lpa: 10.89, vpa: 39.16, fundamentais_em: '2026-12-24', fiscal: { ate: '2026-09-30' }, ...(o.raw || {}) }, ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'raw')) });
const pares = [['PRIO3', 4.1, 18], ['RECV3', 5.2, 9], ['BRAV3', 7.4, 3], ['PETR3', 3.9, 16.5]].map(([ticker, pl, roic]) => ({ ticker, pl, raw: { roic } }));
function montar(row) {
  globalThis.DiarioAnalisesPlus = { garantirDados: async () => ({}), carregarCvmReleases: async () => null, avaliarAtivo: () => null, rowsMap: () => new Map([[row.ticker, row]]), paresAtivo: () => pares,
    precoJustoAtivo: () => ({ graham: 97.84, bazin: 58, gordon: 40.1, justo: 81.69, preco: row.preco, margemSeguranca: 49.61, upside: 98.47, metodo: 'Graham, Bazin e Gordon' }) };
  globalThis.DiarioDados = { carregarFiscal: async () => ({}) };
  globalThis.DiarioCvmReleases = { itens: { PETR4: { releases: [{ data: '2026-11-10', titulo: 'Desempenho 3T26' }] } } };
}

test('foto: mesmo preço em tudo, setor em português, Bazin com o rendimento que a conta usa', async () => {
  montar(linha());
  const f = await AF.foto('petr4');
  assert.equal(f.preco, 41.16);
  assert.equal(f.setor, 'Petróleo e gás');
  assert.equal(f.nota, 76);
  assert.equal(f.precoJusto.bazin, 58);
  assert.equal(f.precoJusto.yieldBazin, 8.81);
  assert.equal(f.itens.find((x) => x.k === 'roic').v, 16.52);
  assert.equal(f.itens.find((x) => x.k === 'margem_bruta').v, 52.09, 'margem bruta e margem EBITDA são números diferentes');
  assert.equal(f.amostra.pl.n, 4, 'mesmos pares da ficha');
  const t = AF.texto(f);
  assert.match(t, /\[FICHA DO APP · PETR4/);
  assert.match(t, /Preço único: R\$ 41,16/);
  assert.match(t, /Bazin R\$ 58,00 \(dividendo de 12 meses ÷ rendimento mínimo de 8,81%/);
  assert.doesNotMatch(t, /41,04/, 'o preço da coleta não aparece');
  assert.doesNotMatch(t, /yield de 6%/);
  assert.match(t, /Desempenho 3T26/);
  const curto = AF.texto(f, null, { curto: true });
  assert.doesNotMatch(curto, /ROIC 16,5/, 'Graham: sem repetir a tabela que já vai no perfil');
  assert.match(curto, /Bazin R\$ 58,00/);
  const sv = AF.servidor(f);
  assert.equal(sv.indicadores.preco_referencia, 41.16);
  assert.equal(sv.indicadores.payout_implicito, 46.9);
  assert.equal(sv.indicadores.valor_mercado_brl, 564.6e9);
  assert.equal(sv.preco_justo.yield_bazin_pct, 8.81);
});

test('pedido de comparação: a frase do Luciano é reconhecida; pergunta comum não', () => {
  assert.equal(AF.pedeComparacao('Eu perguntei o que a petr4 mudou em relação ao seu último relatório ?'), true);
  assert.equal(AF.pedeComparacao('O que mudou na PETR4 desde o último relatório?'), true);
  assert.equal(AF.pedeComparacao('Graham, analise a PETR4'), false);
});

test('último relatório: guarda só números e veredito, separado por conta, e a comparação sai da conta do app', async () => {
  mem.clear();
  montar(linha());
  const f1 = await AF.foto('PETR4');
  assert.equal(AF.ultimo('PETR4', 'u1'), null);
  AF.guardar(f1, { veredito: { decisao: 'favoravel', texto: 'TEXTO DA IA QUE NÃO PODE SER GUARDADO' } }, 'graham', 'u1');
  const bruto = mem.get(AF.CHAVE);
  assert.doesNotMatch(bruto, /TEXTO DA IA/);
  assert.equal(AF.ultimo('PETR4', 'outra-conta'), null, 'cada conta tem os seus');
  const ant = AF.ultimo('PETR4', 'u1');
  assert.equal(ant.veredito, 'favoravel');
  montar(linha({ preco: 38.5, pl: 3.54, nota: 2.9, raw: { roic: 17.29, payout_implicito: 44.87, fiscal: { ate: '2026-12-31' } } }));
  const f2 = await AF.foto('PETR4');
  const c = AF.comparar(ant, f2);
  assert.equal(c.balancoNovo, true);
  const por = Object.fromEntries(c.itens.map((x) => [x.k, x]));
  assert.equal(por.preco.antes, 41.16); assert.equal(por.preco.agora, 38.5);
  assert.equal(por.roic.antes, 16.52); assert.equal(por.roic.agora, 17.29);
  assert.equal(por.nota.antes, 76); assert.equal(por.nota.agora, 73);
  assert.equal(por.roe, undefined, 'o que não mudou não entra');
  const t = AF.texto(f2, c);
  assert.match(t, /\[O QUE MUDOU DESDE O ÚLTIMO RELATÓRIO/);
  assert.match(t, /Veredito daquele relatório: Favorável/);
  assert.match(t, /ROIC: 16,52% → 17,29% \(\+0,77 p\.p\.\)/);
  assert.match(t, /Saiu balanço novo/);
  const iguais = AF.comparar(ant, f1);
  assert.equal(iguais.iguais, true);
});

test('servidor: a ficha do app troca os números do arquivo público e refaz o valuation', async () => {
  const G = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const agora = Date.now(), hoje = new Date(agora).toISOString().slice(0, 10);
  const row = { ticker: 'PETR4', empresa: 'Petrobras', setor: 'Energy Minerals', emissor_cnpj: '33000167000101', fundamentais_em: hoje, preco_referencia: 41.04, roe: 27.82, roic: 16.52, pl: 3.77, pvp: 1.05, payout_implicito: 46.9, dividend_yield: 12.45, dpa_12m: 5.11, fcf_yield: 19.96, margem_ebitda: 49.13 };
  const snap = { market: 'BR', universe_complete: true, last_update: new Date(agora - 3600e3).toISOString(), universe_rows: [row] };
  const p = G.perfilGrahamV1014({ ticker: 'PETR4', market: 'BR' }, snap, { now: agora });
  const f = { ticker: 'PETR4', mercado: 'BR', setor: 'Petróleo e gás', balanco: '2026-09-30', nota: 76, colhido_em: new Date(agora).toISOString(), indicadores: { preco_referencia: 41.16, roic: 16.6, pl: 3.78, dividend_yield: 12.41, lixo: 5 }, preco_justo: { justo: 81.69, bazin: 58, yield_bazin_pct: 8.81 }, amostra: { pl: { mediana: 4.6, n: 4 } } };
  const [n] = G.aplicarFichaAppV1767([p], [f]);
  assert.equal(n.fonte_app_v1767, true);
  assert.equal(n.metricas.preco_referencia, 41.16);
  assert.equal(n.metricas.roic, 16.6);
  assert.equal(n.metricas.lixo, undefined, 'campo desconhecido é ignorado');
  assert.equal(n.setor, 'Petróleo e gás');
  assert.equal(n.preco_justo_app.yield_bazin_pct, 8.81);
  assert.equal(n.valuation_cenarios.preco_atual, 41.16, 'valuation refeito com o preço único');
  assert.equal(n.dados.find((d) => d.id === 'roic').valor, 16.6);
  assert.ok(!n.lacunas.some((l) => /Amostra comparável insuficiente/.test(l)));
  const txt = G.resumoFactualParaEspecialistaV1542([n]);
  assert.match(txt, /Bazin R\$ 58 \(rendimento mínimo 8,81%\)/);
  assert.match(txt, /Mediana do mesmo segmento/);
  // dados inválidos não entram
  assert.equal(G.normalizarFichaAppV1767([{ ticker: 'PETR4', mercado: 'BR', indicadores: { preco_referencia: -1 } }]).size, 0);
  assert.equal(G.normalizarFichaAppV1767([{ ticker: '<x>', mercado: 'BR', indicadores: { preco_referencia: 1 } }]).size, 0);
  assert.deepEqual(G.aplicarFichaAppV1767([p], null), [p], 'sem ficha, nada muda');
});

test('debate (Graham): a IA recebe a ficha do app e o protocolo; a resposta volta com os números dela', async () => {
  const { debateV1013 } = await import('../cloudflare/diario-screeners/aurea-debate-v1013.mjs');
  const agora = Date.now(), hoje = new Date(agora).toISOString().slice(0, 10);
  const snap = { ok: true, market: 'BR', universe_complete: true, last_update: new Date(agora - 3600e3).toISOString(), universe_rows: [{ ticker: 'PETR4', empresa: 'Petrobras', setor: 'Energy Minerals', emissor_cnpj: 'x', fundamentais_em: hoje, preco_referencia: 41.04, roic: 16.52, pl: 3.77 }] };
  let prompt = '';
  const deps = { auth: async () => 'u', snapshot: async () => Response.json(snap), generate: async (e, p) => { prompt = p; return { text: JSON.stringify({ resultado: { resumo: 'Tese condicional com preço de 41,16 e ROIC de 16,6%.', veredito: { decisao: 'favoravel', texto: 'Favorável enquanto o ROIC de 16,6% se mantiver.' } } }), model: 't' }; } };
  const body = { fase: 'graham', pergunta: 'o que a PETR4 mudou em relação ao último relatório', contexto_publico: '[FICHA DO APP · PETR4] Preço único: R$ 41,16', ficha_app: [{ ticker: 'PETR4', mercado: 'BR', setor: 'Petróleo e gás', balanco: '2026-09-30', indicadores: { preco_referencia: 41.16, roic: 16.6 } }] };
  const r = await debateV1013(new Request('https://w.workers.dev/v1/aurea-debate', { method: 'POST', headers: { Origin: 'https://meudiariotrade.github.io', 'Content-Type': 'application/json', Authorization: 'Bearer x' }, body: JSON.stringify(body) }), { SCREENER_CACHE: { get: async () => null, put: async () => {} } }, deps);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.match(prompt, /fonte_app_v1767=true/);
  assert.match(prompt, /41\.16/);
  assert.doesNotMatch(prompt, /"preco_referencia":41\.04/);
  assert.equal(j.fundamentos_v1014[0].metricas.preco_referencia, 41.16);
  assert.match(j.resultado.resumo, /16,6%/);
});

test('fiação: Áurea, Conselho em grupo, Investigação e economista mandam a ficha; o quadro não diz mais "yield de 6%"', () => {
  const core = fs.readFileSync(path.join(R, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  const ui = fs.readFileSync(path.join(R, 'src/domains/layers/01-navegacao-e-fluxos.js'), 'utf8');
  const inv = fs.readFileSync(path.join(R, 'src/shared/aurea-investigacao-v1407.js'), 'utf8');
  const eco = fs.readFileSync(path.join(R, 'cloudflare/diario-screeners/economista-v1532.mjs'), 'utf8');
  assert.equal((core.match(/await aureaFichasV1767\(/g) || []).length, 2, 'ecoPergunta e Conselho em grupo');
  assert.ok((core.match(/ficha_app:F1767\.servidor/g) || []).length >= 4, 'Graham e economista, sozinhos e em grupo');
  assert.ok((core.match(/aureaFinalizarV1767\(/g) || []).length >= 2);
  assert.match(inv, /ficha_app: fichaApp1767/);
  assert.equal((core.match(/ctxPub\.replace\(F1767\.texto,F1767\.curto\)/g) || []).length, 2, 'Graham sozinho e em grupo recebem o texto curto');
  assert.match(eco, /aplicarFichaAppV1767\(perfis,b\.ficha_app\)/);
  assert.doesNotMatch(ui, /Bazin \(yield de 6%\)/);
  assert.match(ui, /mudancasAureaV1767\(E\)/);
  const html = fs.readFileSync(path.join(R, 'src/index.html'), 'utf8'), sw = fs.readFileSync(path.join(R, 'src/service-worker.js'), 'utf8');
  assert.match(html, /src\/shared\/aurea-ficha-v1767\.js/);
  assert.match(sw, /"src\/shared\/aurea-ficha-v1767\.js"/);
});

test('v1771: "Rodada indisponível" no Graham e na consolidação leva a uma nova tentativa com a ficha curta', () => {
  const core = fs.readFileSync(path.join(R, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  assert.match(core, /\/indispon\|load failed\|failed to fetch\|network\|timeout\|timed out\|502\|503\|504\|incompat\/i\.test\(String\(eg\?\.message\|\|eg\)\)\)return chamarGraham\(true\)/);
  assert.match(core, /\/indispon\|load failed\|failed to fetch\|network\|timeout\|timed out\|abort\|502\|503\|504\/i\.test\(msg1\)/);
  assert.match(core, /j=await aureaDebateCallV1013\(corpoGraham1771\(F1767\.curto\|\|ctxGraham1769\)/);
  assert.match(core, /leve&&F1767\.curto\?F1767\.curto:/);
});

test('v1773: o prazo esgotado do navegador ("signal timed out") também leva à nova tentativa', () => {
  assert.ok(/timeout|timed out/i.test('signal timed out'));
  const core = fs.readFileSync(path.join(R, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  assert.equal((core.match(/timeout\|timed out\|/g) || []).length, 3);
});

test('v1773: sem relatório guardado, compara com o trimestre anterior, o do ano passado e o preço de antes', () => {
  const AF = require(path.join(R, 'src/shared/aurea-ficha-v1767.js'));
  const q = (t, rec, luc) => ({ t, rec: rec * 1e9, luc: luc * 1e9, ebit: luc * 1.5e9, div: 360e9, cx: 60e9, pl: 500e9 });
  const ts = (d) => Date.parse(d + 'T03:00:00Z') / 1000;
  const h = { ticker: 'PETR4', atual: q('2026-09-30', 169.35, 39.78), anterior: q('2026-06-30', 169.53, 52.5), anoAntes: q('2025-09-30', 127.91, 32.85),
    meses: [['2026-09-01', 49.12], ['2026-10-01', 52.71], ['2026-11-01', 41.83], ['2026-12-01', 41.04]].map(([d, p]) => ({ data: new Date(ts(d) * 1000).toISOString().slice(0, 10), preco: p })) };
  const f = { ticker: 'PETR4', moeda: 'BRL', preco: 41.4, colhido: '2026-12-28T17:47:32Z' };
  const c = AF.compararBase(h, f);
  assert.equal(c.base, true);
  assert.equal(c.contraAnterior.find((x) => x.nome === 'Lucro do trimestre').pct, -24.23);
  assert.equal(c.contraAno.find((x) => x.nome === 'Receita do trimestre').pct, 32.4);
  assert.deepEqual(c.precos.map((p) => [p.data, p.preco]), [['2026-09-30', 49.12], ['2026-11-30', 41.83]]);
  const t = AF.textoBase(c, f);
  assert.match(t, /Não responda "inconclusivo"/);
  assert.match(t, /passa a haver relatório guardado/);
  assert.match(t, /R\$ 52,5 bi → R\$ 39,8 bi \(-24,2%\)/);
  assert.match(AF.texto({ ...f, empresa: 'Petrobras', setor: 'Petróleo e gás', itens: [], precoFonte: 'Profit', colhido: f.colhido }, c, { curto: true }), /SEM RELATÓRIO ANTERIOR NESTE APARELHO/);
  const core = fs.readFileSync(path.join(R, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  const ui = fs.readFileSync(path.join(R, 'src/domains/layers/01-navegacao-e-fluxos.js'), 'utf8');
  assert.match(core, /AF\.compararBase\(h,f\)/);
  assert.doesNotMatch(core, /diga isso e analise com a ficha de hoje/);
  assert.match(ui, /data-aurea-base="1"/);
});

test('v1773: "qual a diferença do relatório anterior para o atual" pede comparação; diferença entre dois ativos não', () => {
  const AF = require(path.join(R, 'src/shared/aurea-ficha-v1767.js'));
  assert.equal(AF.pedeComparacao('Qual a diferença no relatório de petr do anterior para esse atual ?'), true);
  assert.equal(AF.pedeComparacao('compare a PETR4 com o trimestre passado'), true);
  assert.equal(AF.pedeComparacao('qual a diferença entre PETR4 e PRIO3'), false);
  assert.equal(AF.pedeComparacao('Graham, analise a PETR4'), false);
});
