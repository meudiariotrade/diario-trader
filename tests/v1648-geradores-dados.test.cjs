// v1648: correções de dados nos geradores (fichas CVM, Selic/CDI, receita TTM) e nos workers (candles, GEX).
const test = require('node:test');
const assert = require('node:assert/strict');
const BR = require('../scripts/fichas-completas-br.cjs');
const COMP = require('../scripts/fundamentos-complemento-v1423.cjs');

const csv = (cab, linhas) => [cab.join(';'), ...linhas.map((l) => l.join(';'))].join('\n');

test('IPE: Art. 12 (participação relevante) e editais de imóveis não são M&A; fusão de verdade e OPA são', () => {
  assert.equal(BR.tipoEvento('Declaração de Aquisição de Participação Acionária Relevante - Art.12 da Instrução CVM nº358/02'), null);
  assert.equal(BR.tipoEvento('Declaração de Alienação de Participação Acionária Relevante - Art.12, §4º, da Instrução CVM nº358/02'), null);
  assert.equal(BR.tipoEvento('Comunicado · Aquisição de participação relevante nos termos da Resolução CVM 44/21'), null);
  assert.equal(BR.tipoEvento('Publicação de Editais de Alienação de Imóveis'), null);
  assert.equal(BR.tipoEvento('Alienação de debêntures simples'), null);
  assert.equal(BR.tipoEvento('Reorganização Societária - Incorporação, Cisão ou Fusão da Companhia'), 'Fusões e aquisições');
  assert.equal(BR.tipoEvento('Aprovação da incorporação de subsidiária integral'), 'Fusões e aquisições');
  assert.equal(BR.tipoEvento('Alienação de participação minoritária na ISA Energia Brasil'), 'Fusões e aquisições');
  assert.equal(BR.tipoEvento('Resultado do Leilão da Oferta Pública de Aquisição de Ações'), 'Fusões e aquisições');
  assert.equal(BR.tipoEvento('Manifestação sobre a Oferta Pública Voluntária Parcial de Aquisição de ações'), 'Fusões e aquisições');
});

test('IPE: recompra exige ação própria; ações de outra empresa e cancelamento puro não são recompra', () => {
  assert.equal(BR.tipoEvento('Aquisição de Ações de Emissão da Própria Companhia'), 'Recompra');
  assert.equal(BR.tipoEvento('Programa de recompra de ações'), 'Recompra');
  assert.equal(BR.tipoEvento('Negociação com Ações de Própria Emissão'), 'Recompra');
  assert.equal(BR.tipoEvento('Aquisição de ações de emissão da XYZ Participações S.A.'), 'Fusões e aquisições');
  assert.notEqual(BR.tipoEvento('Aquisição de ações de emissão da XYZ Participações S.A.'), 'Recompra');
  assert.equal(BR.tipoEvento('Cancelamento de Ações em Tesouraria'), 'Cancelamento de ações');
  assert.equal(BR.tipoEvento('Cancelamento de ações em tesouraria e novo programa de recompra'), 'Recompra');
});

test('IPE: limite de 20 eventos por tipo (não 20 no total) e nível do rating', () => {
  const ls = [];
  for (let i = 0; i < 30; i++) ls.push({ d: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`, tipo: 'Proventos', txt: 'Aviso ' + i });
  ls.push({ d: '2026-01-10', tipo: 'Rating', txt: 'Fitch afirma rating' }, { d: '2026-02-10', tipo: 'Fusões e aquisições', txt: 'Fusão X' });
  const out = BR.eventosSaida(ls);
  assert.equal(out.filter((e) => e.tipo === 'Proventos').length, 20);
  assert.ok(out.some((e) => e.tipo === 'Rating') && out.some((e) => e.tipo === 'Fusões e aquisições'));
  assert.equal(BR.nivelRating("Rating 'brAAA' atribuído à 11ª emissão de debêntures"), 'emissão');
  assert.equal(BR.nivelRating('Rating Final - CRA'), 'emissão');
  assert.equal(BR.nivelRating("Fitch Afirma Ratings 'AA-(bra)' da Armac"), 'emissor');
  const cab = ['CNPJ_Companhia', 'Categoria', 'Tipo', 'Especie', 'Assunto', 'Data_Entrega', 'Link_Download'];
  const m = new Map();
  BR.eventosIpe(csv(cab, [['60.872.504/0001-23', 'Comunicado ao Mercado', 'Outros', '', 'Rating Fitch - 14ª emissão de Debêntures', '2026-11-01', '']]), '2026-01-01', m);
  assert.equal(m.get('60872504000123')[0].nivel, 'emissão');
});

test('Ofertas: fora crowdfunding (ICVM 588), dispensadas de registro e fundos', () => {
  const zip = { nomes: ['o.csv'], ler: () => csv(['CNPJ_Emissor', 'Nome_Emissor', 'Valor_Mobiliario', 'Data_Registro', 'Valor_Total', 'Tipo_Oferta', 'Rito', 'Situacao'], [
    ['91.983.056/0001-69', 'KEPLER WEBER SA', 'Ações', '27/11/2026', '490213264', 'PRIMARIA', 'Automático', 'Registro Concedido'],
    ['47.246.066/0001-20', 'HEVO FOODS SA', 'Ações Preferenciais', '12/05/2026', '2875000', 'Dispensada de Registro', 'ICVM 588', 'Iniciada'],
    ['36.896.028/0001-04', 'ÁLGIDO FUNDO DE INVESTIMENTO EM AÇOES', 'Ações', '22/02/2026', '5000000', 'PRIMARIA', 'Automático', 'Registro Caducado'],
  ]) };
  const out = []; BR.ofertasAcoes(zip, out, '2026-12-20');
  assert.deepEqual(out.map((o) => o.emissor), ['KEPLER WEBER SA']);
});

test('VLMO: compra da tesouraria vai para r (recompra), fora das compras de insiders', () => {
  const cab = ['CNPJ_Companhia', 'Data_Referencia', 'Versao', 'Tipo_Empresa', 'Tipo_Cargo', 'Tipo_Movimentacao', 'Descricao_Movimentacao', 'Tipo_Operacao', 'Tipo_Ativo', 'Quantidade', 'Preco_Unitario', 'Volume'];
  const c = '60.872.504/0001-23';
  const m = new Map();
  BR.vlmo(csv(cab, [
    [c, '2026-10-01', '1', 'Companhia', 'Diretor', 'Compra à vista', '', 'Bolsa', 'Ações', '1000', '30', '30000'],
    [c, '2026-10-01', '1', 'Companhia', 'Tesouraria', 'Compra à vista', '', 'Bolsa', 'Ações', '100', '30', ''],
    [c, '2026-10-01', '1', 'Companhia', 'Controlador', 'Recompra', 'Recompra de ações', 'Bolsa', 'Ações', '10', '30', '300'],
  ]), m);
  const out = BR.vlmoSaida(m.get('60872504000123'));
  assert.equal(out[0].c, 30000, 'só o diretor');
  assert.equal(out[0].r, 3300, 'tesouraria + linha marcada como recompra');
  assert.equal(out[0].g.cia.c, 3000, 'grupo cia mantido');
});

test('Selic meta: só linhas até hoje e "anterior" = valor antes da última mudança', async () => {
  const { selicMetaDeSerie, cdiMesParcial } = await import('../scripts/atualizar-macro-fiscal.mjs');
  const serie = [
    { data: '01/10/2026', valor: '14.25' }, { data: '05/11/2026', valor: '14.25' }, { data: '06/11/2026', valor: '14.00' },
    { data: '10/12/2026', valor: '13.75' }, { data: '11/12/2026', valor: '13.75' }, { data: '19/12/2026', valor: '13.75' },
  ];
  const r = selicMetaDeSerie(serie, { hojeIso: '2026-12-19', futuro: [{ data: '27/01/2027', valor: '13.75' }] });
  assert.deepEqual(r, { valor: 13.75, anterior: 14, data: '19/12/2026', mudou_em: '10/12/2026', vigente_ate: '27/01/2027' });
  const fut = selicMetaDeSerie([...serie, { data: '20/12/2026', valor: '13.50' }], { hojeIso: '2026-12-19' });
  assert.equal(fut.valor, 13.75, 'linha futura fica fora');
  assert.equal(selicMetaDeSerie([{ data: '20/12/2026', valor: '13.75' }], { hojeIso: '2026-12-19' }), null);
  assert.equal(cdiMesParcial([['2026-11', 0.97], ['2026-12', 0.66]], '2026-12'), '2026-12');
  assert.equal(cdiMesParcial([['2026-11', 0.97]], '2026-12'), null);
});

test('Complemento TV: receita TTM quando existe; senão ano fiscal marcado', () => {
  assert.deepEqual(COMP.COLUNAS_OPERACIONAL_TTM.slice(0, 2), COMP.COLUNAS_OPERACIONAL);
  const a = COMP.aplicarOperacional({}, { d: [10, 900, 1000, 12] });
  assert.deepEqual(a, { margem_operacional: 12, receita_ttm: 1000, receita_base: 'ttm' });
  const b = COMP.aplicarOperacional({}, { d: [10, 900, null, null] });
  assert.deepEqual(b, { margem_operacional: 10, receita_ttm: 900, receita_base: 'ano fiscal' });
  const c = COMP.aplicarOperacional({}, { d: [10, 900] });
  assert.equal(c.receita_base, 'ano fiscal');
});

test('Complemento TV: scanner recusa colunas TTM → cai para as do ano fiscal sem perder a coleta', async () => {
  const COLS = COMP.COLUNAS_BR;
  const pedidos = [];
  const consultar = async (parte, _t, colunas = COLS) => {
    pedidos.push(colunas);
    if (colunas === COMP.COLUNAS_OPERACIONAL_TTM) throw Object.assign(new Error('400'), { colunas: true });
    if (colunas === COMP.COLUNAS_OPERACIONAL) return parte.map((tk) => ({ s: 'BMFBOVESPA:' + tk, d: [10, 900] }));
    if (colunas === COMP.COLUNAS_EXTRA) return parte.map((tk) => ({ s: 'BMFBOVESPA:' + tk, d: [null, null] }));
    return parte.map((tk) => ({ s: 'BMFBOVESPA:' + tk, d: COLS.map((c) => (c === 'close' ? 10 : null)) }));
  };
  const res = await COMP.coletar(['ABCD3'], consultar, new Date());
  assert.equal(res.rows[0].receita_ttm, 900);
  assert.equal(res.rows[0].receita_base, 'ano fiscal');
});

test('Candles: cripto, agro e índices pelo nome certo do Yahoo', async () => {
  const { mapa } = await import('../cloudflare/diario-noticias/candles.mjs');
  assert.equal(mapa('LTC').y, 'LTC-USD');
  assert.equal(mapa('LTCUSDT').y, 'LTC-USD');
  assert.equal(mapa('BINANCE:LINKUSDT').y, 'LINK-USD');
  assert.equal(mapa('NYSE:SUI').y, 'SUI', 'prefixo de bolsa de ações mantém a ação');
  assert.equal(mapa('SUI').y, 'SUI20947-USD');
  assert.equal(mapa('OPEN').y, 'OPEN', 'só ticker exato vira cripto');
  assert.equal(mapa('BTCUSDT').y, 'BTC-USD');
  assert.equal(mapa('SOJA').y, 'ZS=F');
  assert.equal(mapa('CAFÉ').y, 'KC=F');
  assert.equal(mapa('BOI').y, 'LE=F');
  assert.match(mapa('BOI').nota, /Live Cattle/);
  assert.equal(mapa('N225').y, '^N225');
  assert.equal(mapa('UKX').y, '^FTSE');
  assert.equal(mapa('FEF'), null);
  assert.equal(mapa('DCE'), null);
  assert.equal(mapa('PETR4').y, 'PETR4.SA');
  assert.equal(mapa('AAPL').y, 'AAPL');
});

test('Worker de produção usa o mesmo mapa de candles.mjs e cache novo', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  assert.match(src, /import \{mapa as mapaV1648\} from '\.\/candles\.mjs'/);
  assert.match(src, /function ao\(e,t=""\)\{return mapaV1648\(e,t\)\}/);
  assert.match(src, /\/v1\/candles\?v=1648&/);
});

test('GEX: gamma flip = cruzamento mais perto do spot; QQQ em NQ', async () => {
  const G = await import('../cloudflare/diario-noticias/gex-vanna-charm-v1618.mjs');
  // acumulado: +5, -5 (cruza em 90), +5 (cruza em 100), -5 (cruza em 130)
  const strikes = [{ k: 80, gex: 5 }, { k: 90, gex: -10 }, { k: 100, gex: 10 }, { k: 130, gex: -10 }];
  assert.equal(G.gammaFlipMaisPerto(strikes, 102), 100);
  assert.equal(G.gammaFlipMaisPerto(strikes, 125), 130);
  assert.equal(G.gammaFlipMaisPerto([{ k: 100, gex: 5 }, { k: 110, gex: 5 }], 105), null);
  assert.equal(G.ATIVOS_GEX.QQQ.futuro, 'NQ');
  assert.equal(G.ATIVOS_GEX.QQQ.esDiv, 820);
  assert.equal(G.ATIVOS_GEX.SPX.futuro, 'ES');
  const agora = Date.parse('2026-12-16T15:00:00Z');
  const contratos = [
    { k: 500, t: 'C', venc: '2026-12-18', iv: 0.2, oi: 1000 }, { k: 505, t: 'C', venc: '2026-12-18', iv: 0.2, oi: 800 },
    { k: 495, t: 'P', venc: '2026-12-18', iv: 0.2, oi: 3000 }, { k: 490, t: 'P', venc: '2026-12-18', iv: 0.2, oi: 900 },
  ];
  const q = G.calcularGexVannaCharm(contratos, 500, { agora, ativo: 'QQQ', mult: 100, esDiv: 820, futuro: 'NQ' });
  assert.equal(q.clock.futuro, 'NQ');
  assert.equal(q.clock.es_hora, null, 'QQQ não sai como ES/h');
  if (q.clock.fut_hora) assert.match(q.leitura_automatica, /contratos NQ\/h/);
  assert.doesNotMatch(q.leitura_automatica, /ES\/h/);
});

test('Macro global: juro do Fed marcado como ponto médio, valor intacto', async () => {
  const { montarMacroGlobal } = await import('../scripts/atualizar-macro-global.mjs');
  const out = montarMacroGlobal({ juros: { US: [['2026-10', 3.875], ['2026-11', 3.875]] } }, new Date('2026-12-15T00:00:00Z'));
  const us = Object.values(out.paises || out).find((p) => p && p.iso2 === 'US');
  assert.equal(us.juros.v, 3.88);
  assert.equal(us.juros.tipo, 'ponto médio');
  assert.equal(us.juros.per, '2026-11');
});
