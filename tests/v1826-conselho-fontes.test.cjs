/* v1826 — Conselho da Áurea com os livros do dono e a opinião real do mercado; placar de cada conselheiro.
 * Tudo sem rede: cursos do repositório, consenso-btc.json do repositório e velas simuladas. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const raiz = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const imp = (f) => import(path.join(raiz, f));
const F = require(path.join(raiz, 'src/shared/conselho-fontes-v1826.js'));
const P = require(path.join(raiz, 'src/shared/placar-conselho-v1826.js'));

const fetchLocal = async (u) => {
  const m = /cursos\/(\w+)\.json/.exec(u);
  if (m) return { ok: true, json: async () => JSON.parse(ler('src/studies/cursos/' + m[1] + '.json')) };
  const n = /dados-publicos\/([\w.-]+)$/.exec(u);
  if (n && fs.existsSync(path.join(raiz, 'dados-publicos', n[1]))) return { ok: true, json: async () => JSON.parse(ler('dados-publicos/' + n[1])) };
  return { ok: false, status: 404, json: async () => ({}) };
};

test('v1826: cada conselheiro recebe capítulos da sua escola, com as obras do capítulo', async () => {
  const { biblioteca } = await F.biblioteca(['graham', 'munger', 'dalio'], 'margem de segurança preço justo software crescimento', { fetch: fetchLocal, livros: false });
  assert.ok(biblioteca.graham?.length >= 1 && biblioteca.munger?.length >= 1 && biblioteca.dalio?.length >= 1);
  assert.match(biblioteca.graham[0].obra, /Curso (Fundamentalista|Investimentos|Indicadores)/);
  assert.ok(biblioteca.graham.some((t) => t.obras.some((o) => /Damodaran|Iudícibus|Graham|Kobori|Bodie/.test(o))), 'obras do capítulo vêm junto');
  assert.ok(biblioteca.dalio.every((t) => /Economia|crises/i.test(t.obra)));
  for (const l of Object.values(biblioteca)) for (const t of l) { assert.ok(t.texto.length <= 640); assert.ok(!t.obras.some((o) => /^(CVM|B3|Banco Central|Lei )/.test(o)), 'dado não vira livro'); }
});

test('v1826: os livros da Biblioteca do aparelho só vão com a chave ligada (padrão ligado)', async () => {
  const antes = globalThis.DiarioCerebroIA, armaz = new Map();
  globalThis.localStorage = { getItem: (k) => armaz.get(k) ?? null, setItem: (k, v) => armaz.set(k, String(v)) };
  globalThis.DiarioCerebroIA = { contextoConselho: async () => [{ obra: 'O Investidor Inteligente', trecho: 'Margem de segurança é a diferença entre o preço pago e o valor estimado do negócio, e protege contra erros de estimativa.' }] };
  try {
    assert.equal(F.usarLivros(), true);
    let r = await F.biblioteca(['graham'], 'margem de segurança', { fetch: fetchLocal });
    assert.ok(r.biblioteca.graham.some((t) => t.fonte === 'livro' && t.obra === 'O Investidor Inteligente'));
    F.setUsarLivros(false);
    r = await F.biblioteca(['graham'], 'margem de segurança', { fetch: fetchLocal });
    assert.ok(!r.biblioteca.graham.some((t) => t.fonte === 'livro'));
  } finally { globalThis.DiarioCerebroIA = antes; delete globalThis.localStorage; }
});

test('v1826: opiniões do mercado com fonte e data; a distância até o alvo é conta do código', async () => {
  const cons = JSON.parse(ler('dados-publicos/consenso-btc.json'));
  const tk = Object.keys(cons.consenso).find((k) => cons.consenso[k]?.alvoMedio > 0);
  const o = await F.opinioes([{ ticker: tk, preco: 10, empresa: 'X' }, { ticker: 'ZZZZ3', preco: 5 }], { fetch: fetchLocal, web: false });
  const a = o.empresas.find((e) => e.ticker === tk);
  assert.equal(a.consenso.fonte, 'TradingView (consenso das corretoras)');
  assert.equal(a.consenso.data, String(cons.atualizado_em).slice(0, 10));
  assert.equal(a.consenso.distancia_alvo_pct, Math.round((cons.consenso[tk].alvoMedio / 10 - 1) * 1000) / 10);
  assert.equal(o.empresas.find((e) => e.ticker === 'ZZZZ3').consenso, null);
  const L = F.linhasChat({ consenso: [{ ticker: tk, preco_app: 10, alvo_medio: 12, alvo_min: 9, alvo_max: 15, distancia_alvo_pct: 20, recomendacao: 'compra', fonte: 'TradingView', data: '2026-12-30' }, { ticker: 'ZZZZ3', lacuna: 'Nenhuma corretora com preço-alvo publicado no TradingView para ZZZZ3.' }], livros: { graham: ['Curso Fundamentalista · Cap. 3'] } });
  assert.match(L[0], /alvo médio R\$ 12,00.*\+20,0% do preço do app.*Opinião, não fato/);
  assert.ok(L.some((x) => /ZZZZ3/.test(x)) && L.some((x) => /Livros consultados: Graham/.test(x)));
  assert.doesNotMatch(F.html({ consenso: [{ ticker: '<b>', publicadas: [{ titulo: '<img src=x>', url: 'javascript:alert(1)' }] }] }), /<img|javascript:/);
});

test('v1826: o servidor põe livros, opiniões, protocolo e exemplos no pedido e devolve as fontes mesmo sem IA', async () => {
  const mod = await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  const corpo = {
    pergunta: 'Conselho, analise as 5 finalistas de tecnologia', estagio: 'equity_research',
    finalistas: ['BMOB3', 'TOTS3'].map((t) => ({ ticker: t, mercado: 'BR', preco: 40, pl: 13, roe: 16 })),
    biblioteca: { graham: [{ fonte: 'curso', obra: 'Curso Fundamentalista e Valuation', capitulo: 'Cap. 3', obras: ['Aswath Damodaran. Valuation. Capítulo 3'], texto: 'ROIC acima do custo de capital indica que o crescimento cria valor; abaixo, crescer destrói valor para o acionista.' }], livermore: [{ obra: 'x', texto: 'y'.repeat(80) }] },
    opinioes: { empresas: [{ ticker: 'TOTS3', preco: 40, consenso: { alvo_medio: 46, alvo_min: 37, alvo_max: 56, recomendacao: 'strong_buy', distancia_alvo_pct: 999, data: '2026-12-30' } }, { ticker: 'BMOB3', preco: 20 }], focus: { ipca_12m: { valor: 4.1, data: '2026-12-26' } } },
  };
  const req = (b) => new Request('https://x/v1/aurea-investigacao', { method: 'POST', headers: { Origin: 'https://meudiariotrade.github.io', 'Content-Type': 'application/json', Authorization: 'Bearer t' }, body: JSON.stringify(b) });
  /* v1831: o Conselho vai em partes; cada conselheiro recebe só os livros dele e as opiniões das empresas. */
  const prompts = [];
  const r = await mod.investigacaoAureaV1407(req(corpo), {}, { auth: async () => 'u', skipGraham: true, generate: async (env, p) => { prompts.push(p); return { error: 'Timeout' }; } });
  const j = await r.json();
  const pg = prompts.find((p) => p.includes('com id "graham"'));
  assert.ok(pg, 'Graham teve o próprio pedido');
  assert.match(pg, /PROTOCOLO DE FONTES DO CONSELHO/);
  const dados = JSON.parse(pg.slice(pg.indexOf('{"pergunta"')));
  assert.equal(dados.biblioteca_conselho[0].obra, 'Curso Fundamentalista e Valuation');
  assert.ok(!prompts.some((p) => p.includes('y'.repeat(80))), 'livro só de conselheiro chamado');
  assert.equal(dados.opinioes_mercado[0].consenso.distancia_alvo_pct, 15, 'distância refeita no servidor');
  assert.equal(dados.opinioes_mercado[1].consenso, null);
  const f = j.resultado.fontes_conselho_v1826;
  assert.equal(j.fallback_deterministico, true);
  assert.equal(f.consenso[0].recomendacao, 'compra forte');
  assert.match(f.consenso[1].lacuna, /BMOB3/);
  assert.deepEqual(f.livros.graham, ['Curso Fundamentalista e Valuation · Cap. 3']);
});

test('v1826: livro citado que não veio na biblioteca sai; postura e ativos ficam só com empresa da rodada', async () => {
  const mod = await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  const bib = { graham: [{ fonte: 'curso', obra: 'Curso Fundamentalista e Valuation', capitulo: '', obras: ['Aswath Damodaran. Valuation. Capítulo 3'], texto: 'x'.repeat(80) }] };
  const raw = { sintese_aurea: 'Síntese da rodada com os números do app.', pareceres: [{ id: 'graham', leitura: 'ROIC acima do custo do capital, pela régua de Damodaran.', postura: 'Favorável', ativos: ['TOTS3', 'PETR4'],
    livros_citados: [{ obra: 'Damodaran, Valuation', capitulo: 'Cap. 3', ideia: 'retorno vs custo' }, { obra: 'Livro Inventado do Fulano', ideia: 'x' }] }],
    fato_vs_opiniao: [{ ticker: 'TOTS3', leitura: 'Analistas esperam mais crescimento que o histórico mostra.' }, { ticker: 'XXXX3', leitura: 'não veio nas opiniões, sai.' }] };
  const op = { empresas: [{ ticker: 'TOTS3' }] };
  const out = mod.normalizarInvestigacaoV1407(raw, ['graham', 'munger'], { finalistas: [{ ticker: 'TOTS3' }], biblioteca: bib, opinioes: op });
  const g = out.pareceres[0];
  assert.deepEqual(g.livros_citados.map((x) => x.obra), ['Damodaran, Valuation']);
  assert.equal(g.postura, 'favoravel');
  assert.deepEqual(g.ativos, ['TOTS3']);
  assert.deepEqual(out.fato_vs_opiniao.map((x) => x.ticker), ['TOTS3']);
});

test('v1826: placar confere contra o Ibovespa depois de 20 pregões, uma vez só', () => {
  const dias = [];
  for (let d = Date.parse('2026-12-01T12:00:00Z'); dias.length < 90; d += 864e5) { const w = new Date(d).getUTCDay(); if (w && w < 6) dias.push(d); }
  const serie = (f) => dias.map((t, i) => [t / 1000, 0, 0, 0, f(i)]);
  const ativo = serie((i) => 10 * (1 + 0.004 * i)), ibov = serie((i) => 100 * (1 + 0.001 * i));
  const dia = new Date(dias[4]).toISOString().slice(0, 10);
  const regs = P.leituras({ pareceres: [{ id: 'graham', postura: 'favoravel', ativos: ['TOTS3'] }, { id: 'munger', postura: 'desfavoravel', ativos: ['TOTS3'] }, { id: 'helmer', postura: 'neutra', ativos: ['TOTS3'] }] }, { TOTS3: 10.2 }, dia);
  assert.equal(regs.length, 2, 'neutra não entra');
  const c = P.conferirNovos(regs, { TOTS3: ativo }, ibov);
  assert.equal(c[0].conf[20].acerto, true, 'favorável e a ação ganhou do Ibovespa');
  assert.equal(c[1].conf[20].acerto, false, 'contrária e a ação ganhou do Ibovespa');
  assert.ok(c[0].conf[60]);
  const outraSerie = serie(() => 1);
  const c2 = P.conferirNovos(c, { TOTS3: outraSerie }, ibov);
  assert.deepEqual(c2[0].conf, c[0].conf, 'conferência gravada não é refeita');
  const pl = P.placar(c2, 20);
  assert.equal(pl.find((x) => x.lente === 'graham').acertos, 1);
  assert.equal(pl.find((x) => x.lente === 'graham').rotulo.nivel, 'pequena');
  assert.equal(P.rotulo(16, 20).nivel, 'acima');
  assert.equal(P.conferir(regs[0], 20, ativo.slice(0, 15), ibov), null, 'sem pregões suficientes não confere');
});

test('v1826: os arquivos novos estão no app, a chave dos livros fica ligada e salva, e o consenso cobre mais empresas', () => {
  for (const f of ['src/shared/conselho-fontes-v1826.js', 'src/shared/placar-conselho-v1826.js']) {
    assert.ok(ler('src/index.html').includes(f), f + ' no index');
    assert.ok(ler('src/service-worker.js').includes('"' + f + '"'), f + ' no CORE');
  }
  const nav = ler('src/domains/layers/01-navegacao-e-fluxos.js');
  assert.ok(nav.includes('name="bookContext"${(window.DiarioConselhoFontes?.usarLivros?.()??'), 'a chave nasce com a escolha salva');
  assert.ok(nav.includes('diario-conselho-livros-v1826")!=="0"'), 'antes do módulo carregar, lê a mesma escolha');
  assert.ok(!nav.includes(`O.querySelector('[name="bookContext"]').checked=false`));
  assert.match(nav, /setUsarLivros/);
  const inv = ler('src/shared/aurea-investigacao-v1407.js');
  assert.match(inv, /const CF = w.DiarioConselhoFontes;[\s\S]{0,900}CF\.juntar\(/);
  assert.match(inv, /DiarioPlacarConselho\?\.registrar/);
  assert.match(ler('scripts/atualizar-consenso-btc.mjs'), /tickersComAlvoTradingView/);
});
