'use strict';
// v1531 — notícias só entram se tiverem relação comprovada com o ativo (sem rede: provedores e fetch simulados).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'cloudflare/diario-screeners');
let ent, sw, gil;

test.before(async () => {
  ent = await import(pathToFileURL(path.join(DIR, 'entidades-ativos-v1531.mjs')).href);
  sw = await import(pathToFileURL(path.join(DIR, 'schwartz-web-research-v1421.mjs')).href);
  gil = await import(pathToFileURL(path.join(DIR, 'global-intelligence-layer-v1421.mjs')).href);
});

const hoje = '2026-12-10T12:00:00Z';
const item = (titulo, extra = {}) => ({
  titulo, resumo: extra.resumo || '', url: extra.url || `https://www.infomoney.com.br/${encodeURIComponent(titulo).slice(0, 40)}`,
  fonte: extra.fonte || 'InfoMoney', data_publicacao: hoje, ...extra,
});
const adaptador = (itens, onPlano) => ({
  id: 'mock', nome: 'Mock', custoEstimadoUsd: 0, ativo: true,
  async buscar(plano) { if (onPlano) onPlano(plano); return itens; },
});

const NOTICIAS_MISTAS = [
  item('Copom mantém a Selic e sinaliza cautela com a inflação'),
  item('Análise técnica: volume forte no Ibovespa e tendência de alta no índice'),
  item('Dólar fecha em alta com exterior'),
  item('Magazine Luiza lança promoção de Natal'),
  item('Itaú Unibanco anuncia dividendos extraordinários'),
  item('PRIO3 sobe após produção recorde no campo de Wahoo'),
  item('Brent sobe 3% com tensão no Oriente Médio e corte da Opep'),
  item('Petrobras anuncia novo poço no pré-sal da Bacia de Santos'),
];

test('PRIO3, pergunta técnica com palavras genéricas: notícias sem relação são descartadas', async () => {
  const motor = sw.criarMotorWebResearch({ adaptadores: [adaptador(NOTICIAS_MISTAS)] });
  const r = await motor.investigar('Faça a análise técnica de PRIO3: volume, tendência, suporte e resistência', {});
  assert.equal(r.ativo, 'PRIO3');
  const titulos = r.evidencias.map((e) => e.titulo);
  assert.ok(titulos.some((t) => /PRIO3 sobe/.test(t)), 'notícia que cita o ticker fica');
  assert.ok(titulos.some((t) => /^Brent sobe/.test(t)), 'Brent fica (macro com mecanismo)');
  for (const lixo of ['Copom mantém', 'Análise técnica: volume forte', 'Dólar fecha', 'Magazine Luiza', 'Itaú Unibanco']) {
    assert.ok(!titulos.some((t) => t.startsWith(lixo)), `descartada: ${lixo}`);
  }
  assert.ok(r.noticias_descartadas_sem_relacao >= 4);
  for (const e of r.evidencias) {
    assert.ok(e.fonte, 'fonte');
    assert.ok(e.data_publicacao, 'data');
    assert.ok(e.relacao_ativo && e.relacao_ativo.tipo, 'relação com o ativo');
    assert.ok(typeof e.impacto_possivel === 'string' && e.impacto_possivel.length > 10, 'possível impacto');
  }
  const prio = r.evidencias.find((e) => /PRIO3 sobe/.test(e.titulo));
  assert.equal(prio.relacao_ativo.tipo, 'ticker');
  const brent = r.evidencias.find((e) => /^Brent/.test(e.titulo));
  assert.equal(brent.relacao_ativo.tipo, 'macro');
  assert.match(brent.impacto_possivel, /preço do barril|petróleo/i);
  assert.equal(r.aviso_sem_noticia, null);
});

test('apelidos e nome da empresa (PRIO, PetroRio, Prio S.A.) ligam a notícia ao PRIO3', () => {
  const prio = ent.resolverEntidade('PRIO3');
  for (const t of ['PetroRio fecha acordo de venda de petróleo', 'Prio S.A. conclui perfuração', 'A Prio informou produção de 100 mil barris por dia']) {
    const a = ent.avaliarRelevanciaNoticia({ titulo: t }, prio);
    assert.ok(a.relevante, t);
    assert.equal(a.relacao.tipo, 'nome', t);
  }
  assert.ok(!ent.avaliarRelevanciaNoticia({ titulo: 'Vale a pena investir em renda fixa?' }, ent.resolverEntidade('VALE3')).relevante, '"Vale a pena" não é a Vale');
});

test('pergunta de petróleo para PRIO3: consulta cita PRIO e petróleo, não o Federal Reserve', () => {
  const plano = sw.planejarConsultaPesquisa('Como o petróleo e a China afetam PRIO3 hoje?', {});
  assert.equal(plano.ativo, 'PRIO3');
  assert.equal(plano.modo, 'ativo');
  const todas = plano.consultas.map((c) => c.query).join(' | ');
  assert.match(todas, /PRIO/);
  assert.match(plano.consultas.find((c) => c.idioma === 'en').query, /PRIO.*oil|oil.*PRIO/i);
  assert.match(plano.consultas.find((c) => c.idioma === 'en').query, /Brent|oil/i);
  assert.ok(!/Federal Reserve/i.test(todas), 'sem Federal Reserve para pergunta sobre ativo');
  assert.ok(!/Como o petr|afetam/i.test(todas), 'a pergunta inteira não vira consulta');
});

test('pergunta macro sem ativo continua com bloco macro rotulado (Federal Reserve)', () => {
  const plano = sw.planejarConsultaPesquisa('Decisão de juros do Federal Reserve e impacto no Brasil', {});
  assert.equal(plano.ativo, null);
  assert.equal(plano.modo, 'macro');
  const en = plano.consultas.find((c) => c.idioma === 'en');
  assert.match(en.query, /Federal Reserve/);
  assert.equal(en.bloco, 'macro');
});

test('associação por setor: ITUB4, WEGE3, VALE3, AAPL e NVDA', () => {
  const casos = [
    { tk: 'ITUB4', perfil: 'bancos', ok: ['Itaú vê inadimplência estável no crédito', 'Bradesco e Santander ampliam carteira de crédito', 'Copom mantém Selic: impacto no spread bancário'], no: ['Petrobras anuncia poço no pré-sal', 'Weg lança motor elétrico', 'Aluguel de temporada sobe em dezembro'] },
    { tk: 'WEGE3', perfil: 'maquinas_industrial', ok: ['WEG amplia fábrica no México', 'Siemens e ABB disputam mercado de transformadores', 'Demanda por motores elétricos cresce na indústria'], no: ['Itaú anuncia dividendos', 'Selic fica em 15%', 'Brent sobe'] },
    { tk: 'VALE3', perfil: 'mineracao', ok: ['Vale reduz projeção de produção de minério de ferro', 'Preço do minério de ferro sobe em Dalian com estímulo da China', 'Rio Tinto e BHP elevam produção de minério'], no: ['Prio3 sobe', 'Selic fica em 15%', 'Itaú anuncia dividendos'] },
    { tk: 'AAPL', perfil: 'tecnologia_us', ok: ['Apple lança novo iPhone com chip mais rápido', 'Samsung ataca mercado de smartphones premium', 'Foxconn amplia produção na Índia'], no: ['Exxon Mobil reports lower refining margins', 'Fed holds rates steady', 'Brazil coffee harvest lifts exports'] },
    { tk: 'NVDA', perfil: 'semicondutores', ok: ['Nvidia surpreende com receita de data center', 'TSMC amplia capacidade de chips de IA', 'AMD lança acelerador para concorrer com a Nvidia'], no: ['Apple lança novo iPhone', 'Bank of America beats earnings', 'Fed holds rates steady'] },
  ];
  for (const c of casos) {
    const e = ent.resolverEntidade(c.tk);
    assert.equal(e.perfilId, c.perfil, `${c.tk} perfil`);
    for (const t of c.ok) assert.ok(ent.avaliarRelevanciaNoticia({ titulo: t }, e).relevante, `${c.tk} deve manter: ${t}`);
    for (const t of c.no) assert.ok(!ent.avaliarRelevanciaNoticia({ titulo: t }, e).relevante, `${c.tk} deve descartar: ${t}`);
  }
  // nome → ticker a partir da pergunta (mapa de dados, não lista fixa)
  assert.equal(ent.extrairEntidadeDoTexto('Como está a Prio hoje?').ticker, 'PRIO3');
  assert.equal(ent.extrairEntidadeDoTexto('Itaú vale a pena?').ticker, 'ITUB4');
  assert.equal(ent.extrairEntidadeDoTexto('Vale sobe com minério').ticker, 'VALE3');
  assert.equal(ent.extrairEntidadeDoTexto('vale a pena comprar agora?'), null);
  assert.equal(ent.extrairEntidadeDoTexto('NVDA e o mercado de IA').ticker, 'NVDA');
  assert.equal(ent.extrairEntidadeDoTexto('a meta do mês é lucro'), null);
});

test('relação por tipo: concorrente, cadeia, geografia e setor ficam rotulados', () => {
  const prio = ent.resolverEntidade('PRIO3');
  const a = ent.avaliarRelevanciaNoticia({ titulo: 'Brava Energia compra participação em campo de petróleo' }, prio);
  assert.ok(a.relevante);
  assert.ok(a.relacao.regras.some((r) => r.tipo === 'concorrente'));
  const b = ent.avaliarRelevanciaNoticia({ titulo: 'ANP aprova nova rodada de leilão de blocos' }, prio);
  assert.ok(b.relevante);
  assert.equal(b.relacao.tipo, 'cadeia');
  assert.match(b.impacto, /cadeia/);
});

test('sem notícia relevante: aviso explícito com ativo, período e fonte', async () => {
  const motor = sw.criarMotorWebResearch({ adaptadores: [adaptador([
    item('Copom mantém a Selic'), item('Dólar fecha em alta'), item('Magazine Luiza lança promoção'),
  ])] });
  const r = await motor.investigar('Análise técnica de PRIO3 com volume e tendência', {});
  assert.equal(r.evidencias.length, 0);
  assert.match(r.aviso_sem_noticia, /^Nenhuma notícia relevante encontrada para PRIO3 \(período: .*fonte\(s\): .*InfoMoney/);
  assert.equal(r.noticias_descartadas_sem_relacao, 3);
  assert.equal(r.grau_confianca, 'baixa');
});

test('barramento: pesquisa de VALE3 não é reaproveitada para PRIO3 nem para pergunta sem ativo', async () => {
  let chamadas = 0;
  const ad = {
    id: 'mock', nome: 'Mock', custoEstimadoUsd: 0, ativo: true,
    async buscar(plano) {
      chamadas++;
      if (plano.ativo === 'VALE3') return [item('Vale amplia produção de minério de ferro em Carajás')];
      if (plano.ativo === 'PRIO3') return [item('PRIO3 inicia nova perfuração')];
      return [item('Brent sobe com corte da Opep')];
    },
  };
  const g = gil.criarGlobalIntelligenceLayer({ adaptadores: [ad] });
  const v = await g.pesquisarComoAgente('graham', 'Análise técnica de VALE3 hoje', {});
  assert.equal(v.evidencias.length, 1);
  assert.equal(v.reutilizado_do_barramento, false);
  const p = await g.pesquisarComoAgente('livermore', 'Análise técnica de PRIO3 hoje', {});
  assert.equal(p.reutilizado_do_barramento, false);
  assert.ok(p.evidencias.every((e) => !/Vale/.test(e.titulo)));
  assert.ok(p.evidencias.some((e) => /PRIO3/.test(e.titulo)));
  // mesma pergunta/ativo: reaproveita (cache continua funcionando dentro do mesmo ativo)
  const p2 = await g.pesquisarComoAgente('munger', 'Análise técnica de PRIO3 hoje', {});
  assert.equal(p2.reutilizado_do_barramento, true);
  // registro forjado de outro ativo sob a mesma chave nunca é entregue
  const outro = await g.pesquisarComoAgente('dalio', 'Petróleo e Brent hoje', {});
  assert.equal(outro.reutilizado_do_barramento, false);
  assert.ok(outro.evidencias.every((e) => !e.ativo_associado));
  assert.ok(chamadas >= 3);
});

test('conclusão do especialista diz "Nenhuma notícia relevante" quando o filtro zera as evidências', async () => {
  const g = gil.criarGlobalIntelligenceLayer({ adaptadores: [adaptador([item('Dólar fecha em alta')])] });
  const r = await g.pesquisarComoAgente('livermore', 'Análise técnica de PRIO3', {});
  assert.equal(r.evidencias.length, 0);
  assert.match(r.conclusao_especialista, /Nenhuma notícia relevante encontrada para PRIO3/);
  assert.match(r.conclusao_especialista, /inconclusiva/);
});

test('feed Cloudflare Notícias: palavras genéricas da pergunta não liberam manchetes', async () => {
  const feed = { itens: NOTICIAS_MISTAS.map((n) => ({ t: n.titulo, r: '', u: n.url, f: n.fonte, d: n.data_publicacao })) };
  const fetchFn = async () => ({ ok: true, json: async () => feed, text: async () => '' });
  const ads = sw.criarAdaptadoresPadrao({ fetchFn, env: {} }).filter((a) => a.id === 'cloudflare_noticias');
  const motor = sw.criarMotorWebResearch({ adaptadores: ads });
  const r = await motor.investigar('Análise técnica de PRIO3 com volume e tendência', {});
  const titulos = r.evidencias.map((e) => e.titulo);
  assert.deepEqual(titulos.filter((t) => /Copom|volume forte|Dólar|Magazine|Itaú/.test(t)), []);
  assert.ok(titulos.some((t) => /PRIO3 sobe/.test(t)));
  // sem ativo e sem tópico macro, o feed não responde "qualquer coisa"
  const g = await motor.investigar('estude com atenção', {});
  assert.equal(g.evidencias.length, 0);
});

/* ---------- Frontend (navegador): cache por ativo ---------- */
function carregarFrontend(fetchImpl) {
  const code = fs.readFileSync(path.join(ROOT, 'src/shared/schwartz-inteligencia-v1421.js'), 'utf8');
  const ctx = {
    console, Date, Math, Number, String, Array, Object, Set, Map, RegExp, JSON, Promise, URL, AbortSignal, Error,
    setTimeout, clearTimeout, setInterval, clearInterval,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    fetch: fetchImpl,
  };
  ctx.window = ctx;
  vm.runInNewContext(code, ctx);
  return ctx;
}
const resposta = (obj) => ({ ok: true, json: async () => obj });

test('frontend: resumo guardado de VALE3 não aparece para PRIO3; ativo nulo só devolve pesquisa macro', async () => {
  const dia = new Date().toISOString();
  const fetchImpl = async (url, init) => {
    const u = String(url);
    if (u.includes('/v1/schwartz-pesquisa')) {
      const corpo = JSON.parse(init.body);
      if (corpo.ativo === 'VALE3') return resposta({ ok: true, evidencias: [{ titulo: 'Vale amplia minério de ferro', fonte: 'Reuters', url: 'https://www.reuters.com/x', nivel_confiabilidade: 2, data_publicacao: dia, ativo_associado: 'VALE3', relacao_rotulo: 'nome', impacto_possivel: 'Cita a empresa' }] });
      if (corpo.ativo === 'PRIO3') return resposta({ ok: true, evidencias: [], aviso_sem_noticia: 'Nenhuma notícia relevante encontrada para PRIO3 (período: x; fonte(s): InfoMoney).' });
      return resposta({ ok: true, evidencias: [{ titulo: 'Copom mantém a Selic', fonte: 'Banco Central', url: 'https://www.bcb.gov.br/x', nivel_confiabilidade: 1, data_publicacao: dia }] });
    }
    if (u.includes('/v1/noticias')) return resposta({ itens: [{ t: 'Magazine Luiza lança promoção', r: 'volume de vendas', f: 'InfoMoney', d: dia }, { t: 'PRIO3 testa novo poço', r: '', f: 'InfoMoney', u: 'https://www.infomoney.com.br/prio', d: dia }] });
    return { ok: false, json: async () => ({}) };
  };
  const ctx = carregarFrontend(fetchImpl);
  const G = ctx.DiarioInteligenciaGlobal;
  const S = ctx.DiarioSchwartz2;

  await S.pesquisar('Análise técnica de VALE3 com volume', { ativo: 'VALE3' });
  assert.match(G.obterResumoFrescoParaAgente('aurea', 'VALE3', 4), /Vale amplia/);
  assert.doesNotMatch(G.obterResumoFrescoParaAgente('aurea', 'PRIO3', 4), /Vale amplia/);
  assert.equal(G.obterResumoFrescoParaAgente('aurea', null, 4), '', 'ativo nulo não devolve pesquisa de ativo');

  // PRIO3: worker sem notícia + failover só aceita o item que cita PRIO3 (palavra genérica "volume" não libera nada)
  const reg = await S.pesquisar('Análise técnica de PRIO3 com volume', { ativo: 'PRIO3' });
  assert.deepEqual([...reg.evidencias.map((e) => e.titulo)], ['PRIO3 testa novo poço']);
  assert.equal(reg.evidencias[0].relacao_rotulo, 'ticker');
  assert.match(G.obterResumoFrescoParaAgente('aurea', 'PRIO3', 4), /PRIO3 testa novo poço/);
  assert.doesNotMatch(G.obterResumoFrescoParaAgente('aurea', 'PRIO3', 4), /Vale amplia/);

  // pesquisa macro (sem ativo) é a única que aparece com ativo nulo, rotulada
  await S.pesquisar('Decisão do Copom sobre a Selic', {});
  const macro = G.obterResumoFrescoParaAgente('aurea', null, 4);
  assert.match(macro, /MACRO, sem ativo/);
  assert.doesNotMatch(macro, /Vale amplia|PRIO3/);
});

test('frontend: pesquisa concluída sem notícia relevante diz isso explicitamente', async () => {
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes('/v1/inteligencia-global')) return resposta({ ok: true, evidencias: [], ativo: 'PRIO3', aviso_sem_noticia: 'Nenhuma notícia relevante encontrada para PRIO3 (período: x; fonte(s): y).' });
    return { ok: false, json: async () => ({}) };
  };
  const ctx = carregarFrontend(fetchImpl);
  const r = await ctx.DiarioInteligenciaGlobal.contextoWebParaAgente('aurea', 'Análise técnica de PRIO3', { ativo: 'PRIO3', timeoutMs: 3000 });
  assert.equal(r.origem, 'sem_noticia_relevante');
  assert.match(r.texto, /Nenhuma notícia relevante encontrada para PRIO3/);
});
