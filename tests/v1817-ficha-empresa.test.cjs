'use strict';
// v1817 — Aba Empresa da ficha: Sobre completo (fonte por campo ou "Conferir") e linha do tempo (CVM + notícias sem homônimo).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const dado = (f) => JSON.parse(ler('dados-publicos/' + f));
const FE = require('../src/analysis/ficha-empresa-v1817.js');
const FATOS = require('../scripts/fatos-cvm-br.cjs');
const CAD = require('../scripts/cadastro-br.cjs');

test('campo sem fonte vira "Conferir" e nada é estimado', () => {
  const L = FE.campos('ZZZZ3', {});
  const ob = L.filter((x) => x.obrig);
  assert.ok(ob.length >= 12, 'lista de campos obrigatórios');
  for (const x of ob) { assert.equal(x.v, null, x.id); assert.equal(x.fonte, null, x.id + ' sem fonte'); }
  const q = FE.completude(L); assert.equal(q.com, 0); assert.equal(q.completo, false);
  const h = FE.htmlSobre('ZZZZ3', {});
  assert.equal((h.match(/>Conferir</g) || []).length, ob.length, 'cada campo obrigatório mostra Conferir');
  assert.doesNotMatch(h.replace(/<[^>]+>/g, ' ').replace(/0 de \d+ com fonte/, ''), /\d/, 'nenhum número aparece sem fonte');
  // Campo com valor sempre leva a fonte junto
  const cad = dado('cadastro-br.json'), c = cad.empresas[cad.tickers.VALE3];
  const V = FE.campos('VALE3', { cad: c, seg: 'Materiais Básicos / Mineração / Minerais Metálicos' });
  for (const x of V) if (x.v != null) assert.ok(x.fonte && /CVM|B3|Wikip|Wikidata|Notas|Regulamento/.test(x.fonte), x.id + ' com fonte');
  assert.equal(V.find((x) => x.id === 'fund').v, c.fund.slice(0, 4));
  assert.equal(V.find((x) => x.id === 'tag').v, '100%', 'Novo Mercado: 100% pelo regulamento');
  assert.match(V.find((x) => x.id === 'controle').fonte, /CVM/);
  // Sem texto da Wikipédia, a descrição da CVM entra no lugar e diz por quê
  const o = FE.campos('VALE3', { cad: { ativ: 'Extração de minério de ferro, pelotas e níquel.' }, motivoWiki: 'O Wikidata não liga a empresa a um artigo da Wikipédia em português' })[0];
  assert.match(o.fonte, /FCA/); assert.match(o.nota, /Wikipédia/);
  // Unit fora do Novo Mercado: a lei não garante; tag along fica para conferir no estatuto
  assert.equal(FE.campos('XPTO11', { cad: { nivel: 'Nível 1' } }).find((x) => x.id === 'tag').v, null);
});

test('notícia casa pelo código e pelo nome, sem confundir VALE3 com a palavra "vale"', () => {
  const a = FE.alvo('VALE3', 'Vale S.A.', ['VALE3']);
  const sim = ['VALE3 cai 2% depois do relatório de produção', 'Vale anuncia recompra de ações', 'Petrobras e Vale puxam o Ibovespa', 'Ibovespa: Vale lidera alta', 'Mineradora Vale tem lucro de US$ 2 bi', 'Lucro da Vale (VALE3) sobe no trimestre'];
  const nao = ['Vale a pena investir em CDB?', 'Vale-refeição sobe 10% em 2026', 'vale lembrar que o dólar subiu', 'Vale do Silício vê nova onda de demissões', 'Dica: Vale a pena comprar dólar agora?', 'VALE A PENA? Veja o que dizem os analistas', 'Itaú vale mais que o Bradesco na bolsa'];
  for (const t of sim) assert.ok(FE.cita(t, a), 'deveria casar: ' + t);
  for (const t of nao) assert.equal(FE.cita(t, a), null, 'não deveria casar: ' + t);
  const v = FE.alvo('VIVT3', 'Telefonica Brasil SA', ['VIVT3']);
  assert.ok(FE.cita('Ações da Vivo sobem após balanço', v)); assert.equal(FE.cita('Ao vivo: Copom decide os juros', v), null);
  assert.equal(FE.cita('Gol de placa: prioridade do governo', FE.alvo('PRIO3', 'PRIO S.A.')), null, '"prioridade" não é PRIO');
  assert.ok(FE.cita('PRIO compra fatia de campo', FE.alvo('PRIO3', 'PRIO S.A.')));
  // Linha do tempo: a manchete do homônimo não entra; a do setor entra como setor
  const pares = [FE.alvo('CMIN3', '', [])], setor = FE.setorDe('Materiais Básicos / Mineração / Minerais Metálicos');
  const N = [{ t: 'Vale a pena investir em CDB?', l: 'https://exemplo.com/1', d: '2026-12-30T10:00:00Z', fonte: 'J1' }, { t: 'VALE3 sobe com minério', l: 'https://exemplo.com/2', d: '2026-12-30T11:00:00Z', fonte: 'J2' }, { t: 'Minério de ferro sobe na China', l: 'https://exemplo.com/3', d: '2026-12-30T09:00:00Z', fonte: 'J3' }, { t: 'CSN Mineração embarca recorde', l: 'https://exemplo.com/4', d: '2026-12-30T08:00:00Z', fonte: 'J4' }, { t: 'Copom mantém a Selic', l: 'https://exemplo.com/5', d: '2026-12-30T12:00:00Z', fonte: 'J5' }, { t: 'VALE3 em link sem https', l: 'http://exemplo.com/6', d: '2026-12-30T12:00:00Z' }];
  const L = FE.juntar({ noticias: N, alvo: a, setor, pares });
  assert.deepEqual(L.map((x) => x.grupo + ':' + x.link.slice(-1)), ['noticia:2', 'setor:3', 'setor:4']);
  assert.equal(L[2].por, 'CSN Mineração');
});

test('fato relevante ordenado por data, com link oficial da CVM e sem repetir o documento', () => {
  const csv = ['CNPJ_Companhia;Nome_Companhia;Codigo_CVM;Data_Referencia;Categoria;Tipo;Especie;Assunto;Data_Entrega;Tipo_Apresentacao;Protocolo_Entrega;Versao;Link_Download',
    '33.592.510/0001-54;VALE;4170;2026-03-02;Fato Relevante;;;Venda de participação;2026-03-02;AP;1400001;1;https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=1400001&numSequencia=900001&numVersao=1',
    '33.592.510/0001-54;VALE;4170;2026-07-30;Fato Relevante;;;Aquisição de Ações de Emissão da Própria Companhia;2026-07-30;AP;1549982;1;https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=1549982&numSequencia=1074688&numVersao=1',
    '33.592.510/0001-54;VALE;4170;2026-10-01;Comunicado ao Mercado;;;Datas de divulgação;2026-10-01;AP;1573453;2;https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=1573453&numSequencia=1098160&numVersao=2',
    '33.592.510/0001-54;VALE;4170;2026-10-01;Comunicado ao Mercado;;;Datas de divulgação (antiga);2026-09-30;AP;1573453;1;https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=1573453&numSequencia=1098159&numVersao=1',
    '33.592.510/0001-54;VALE;4170;2026-10-01;Assembleia;;;AGE;2026-10-02;AP;1;1;https://www.rad.cvm.gov.br/x',
    '33.592.510/0001-54;VALE;4170;2024-01-01;Fato Relevante;;;Antigo;2024-01-01;AP;2;1;https://www.rad.cvm.gov.br/y',
    '33.592.510/0001-54;VALE;4170;2026-05-01;Fato Relevante;;;Link estranho;2026-05-01;AP;3;1;https://outro.site/doc'].join('\n');
  const emp = FATOS.ordenar(FATOS.fatos(csv, '2025-12-30'))['33592510000154'];
  assert.deepEqual(emp.map((x) => x[0] + x[1]), ['2026-10-01C', '2026-07-30F', '2026-05-01F', '2026-03-02F'], 'mais novo primeiro; assembleia e antigo fora; versão nova do mesmo protocolo');
  assert.equal(emp[0][2], 'Datas de divulgação');
  assert.equal(emp[2][3], '', 'link fora do RAD não entra');
  for (const x of emp) if (x[3]) { const l = FATOS.linkLongo(x[3]); assert.match(l, /^https:\/\/www\.rad\.cvm\.gov\.br\/ENET\/frmDownloadDocumento\.aspx\?/); assert.equal(FE.linkLongo(x[3]), l, 'app e coletor montam o mesmo link'); }
  // Na ficha: ao vivo (7 dias), arquivo diário e eventos das fichas, ordenados e sem repetir o protocolo
  const vivos = [{ categoria: 'Fato Relevante', assunto: 'Novo acordo', entrega: '2026-12-29T18:30:00-03:00', protocolo: '1600000', link: 'https://www.rad.cvm.gov.br/ENET/frmExibirArquivoIPEExterno.aspx?NumeroProtocoloEntrega=1600000' }];
  const ev = [{ d: '2026-07-30', tipo: 'Recompra', txt: 'Aquisição de Ações de Emissão da Própria Companhia', cat: 'Fato Relevante', link: 'https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=1549982&numSequencia=1074688&numVersao=1' }, { d: '2026-04-10', tipo: 'Rating', txt: 'Moody’s afirma rating', cat: 'Dados Econômico-Financeiros', link: 'https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=1503604&numSequencia=1028310&numVersao=1' }];
  const L = FE.juntar({ fatos: [...emp].reverse(), vivos, ev });
  assert.deepEqual(L.map((x) => x.d.slice(0, 10)), ['2026-12-29', '2026-10-01', '2026-07-30', '2026-05-01', '2026-04-10', '2026-03-02']);
  assert.equal(L.filter((x) => x.link.includes('1549982')).length, 1, 'o mesmo documento aparece uma vez');
  assert.match(L.find((x) => x.link.includes('1549982')).tag, /Fato relevante · Recompra/);
  for (const x of L) assert.ok(x.link === '' || /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(x.link), 'só link oficial: ' + x.link);
});

test('rede: um pedido de cada quando a aba abre, raízes juntas num pedido só, sem timer', async () => {
  const pedidos = []; const antes = globalThis.fetch;
  globalThis.fetch = async (u) => { pedidos.push(String(u)); return { ok: true, status: 200, json: async () => (String(u).includes('cvm-docs') ? { itens: [{ raiz: 'VALE', categoria: 'Fato Relevante', assunto: 'Novo acordo', entrega: '2026-12-29T18:30:00-03:00', link: 'https://www.rad.cvm.gov.br/ENET/frmExibirArquivoIPEExterno.aspx?NumeroProtocoloEntrega=1600000' }] } : { itens: [{ t: 'VALE3 sobe', l: 'https://exemplo.com/a', d: '2026-12-30T10:00:00Z', fonte: 'J' }] }) }; };
  try {
    let avisos = 0; FE.quando(() => { avisos++; });
    FE.htmlLinhaTempo('VALE3', { nome: 'Vale S.A.' }); FE.htmlLinhaTempo('PETR4', { nome: 'Petrobras' }); FE.htmlLinhaTempo('VALE3', { nome: 'Vale S.A.' });
    await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
    assert.equal(pedidos.filter((u) => u.endsWith('/v1/noticias')).length, 1, 'notícias: um pedido');
    const cvm = pedidos.filter((u) => u.includes('/v1/cvm-docs')); assert.equal(cvm.length, 1, 'CVM: um pedido'); assert.match(cvm[0], /r=PETR%2CVALE$/);
    const h = FE.htmlLinhaTempo('VALE3', { nome: 'Vale S.A.' });
    assert.equal(pedidos.length, 2, 'redesenhar não pede de novo');
    assert.match(h, /Novo acordo/); assert.match(h, /VALE3 sobe/); assert.match(h, /documento oficial/); assert.ok(avisos >= 2);
  } finally { globalThis.fetch = antes; FE.quando(null); }
  const src = ler('src/analysis/ficha-empresa-v1817.js');
  assert.doesNotMatch(src, /setInterval|setTimeout|supabase|localStorage/i, 'sem timer, sem Supabase, nada no aparelho');
  assert.deepEqual([...new Set(src.match(/\/v1\/[a-z-]+/g))].sort(), ['/v1/cvm-docs', '/v1/noticias'], 'só rotas que já existem');
});

test('coletores: Sobre cobre todas as ações das fichas e diz por que ficou sem texto; cadastro ganha sede, free float, ações e executivos', async () => {
  const S = await import('../scripts/empresas-sobre.mjs');
  const fichas = dado('fichas-completas-br.json'), u = S.universo(dado('cadastro-br.json').tickers, fichas.tickers, dado('cvm-historico.json').tickers);
  for (const tk of Object.keys(fichas.tickers)) assert.ok(u[tk], tk + ' no universo do Sobre');
  assert.equal(S.motivo(null, null), 'sem_wikidata'); assert.equal(S.motivo({}, null), 'sem_artigo_pt'); assert.equal(S.motivo({ artigo: 'x' }, null), 'artigo_sem_texto'); assert.equal(S.motivo({ artigo: 'x' }, { texto: 'ok' }), null);
  for (const k of ['sem_wikidata', 'sem_artigo_pt', 'artigo_sem_texto']) assert.ok(S.MOTIVOS[k]);
  assert.equal(S.proxima({ continue: { excontinue: 5, continue: '||' } }, 'B'), 'B&excontinue=5&continue=%7C%7C', 'segue a continuação da Wikipédia');
  assert.equal(S.proxima({ batchcomplete: true }, 'B'), null);
  const csv = (h, r) => [h.join(';'), ...r.map((x) => x.join(';'))].join('\n'), out = {}, em = (c) => (out[c] ||= {}), C = '33.592.510/0001-54', c = '33592510000154';
  CAD.sedeCvm(csv(['CNPJ_Companhia', 'Data_Referencia', 'Versao', 'Tipo_Endereco', 'Logradouro', 'Cidade', 'Sigla_UF', 'Pais'], [[C, '2026-01-01', '1', 'Sede', 'Rua X, 1', 'RIO DE JANEIRO', 'RJ', 'Brasil']]), em);
  CAD.circulacao(csv(['CNPJ_Companhia', 'Data_Referencia', 'Versao', 'Quantidade_Total_Acoes_Circulacao', 'Percentual_Total_Acoes_Circulacao'], [[C, '2026-05-01', '2', '4000000000', '93,5']]), em);
  CAD.capitalSocial(csv(['CNPJ_Companhia', 'Data_Referencia', 'Versao', 'Tipo_Capital', 'Quantidade_Acoes_Ordinarias', 'Quantidade_Acoes_Preferenciais', 'Quantidade_Total_Acoes'], [[C, '2026-05-01', '2', 'Capital Autorizado', '9', '0', '9'], [C, '2026-05-01', '2', 'Capital Integralizado', '4539007580', '0', '4539007580']]), em);
  assert.deepEqual(out[c], { sede: 'Rio de Janeiro/RJ', ff: 93.5, circ: 4000000000, acoes: { on: 4539007580, t: 4539007580 } }, 'só a cidade da sede, nunca a rua');
  const ex = CAD.executivos(csv(['CNPJ_Companhia', 'Data_Referencia', 'Versao', 'Nome_Companhia', 'Nome', 'Orgao_Administracao', 'Cargo_Eletivo_Ocupado', 'Complemento_Cargo_Eletivo_Ocupado'], [[C, '2026-05-01', '2', 'VALE', 'Pessoa A', 'Diretoria', 'Diretor Presidente / Superintendente', ''], [C, '2026-05-01', '2', 'VALE', 'Pessoa B', 'Conselho de Administração', 'Presidente do Conselho de Administração', ''], [C, '2026-05-01', '2', 'VALE', 'Pessoa C', 'Conselho de Administração', 'Vice Presidente Cons. de Administração', ''], [C, '2026-05-01', '2', 'VALE', 'Pessoa D', 'Conselho Fiscal', 'Presidente do Conselho Fiscal', '']])).get(c);
  assert.deepEqual(ex, [{ n: 'Pessoa A', c: 'Diretor-presidente' }, { n: 'Pessoa B', c: 'Presidente do conselho' }]);
});

test('ligações: script na página e no offline, a ficha lê o arquivo novo, a rota da CVM entra no piso, coleta no fluxo diário', () => {
  const idx = ler('src/index.html'), sw = ler('src/service-worker.js');
  assert.ok(idx.includes('src/analysis/ficha-empresa-v1817.js')); assert.ok(sw.includes('"src/analysis/ficha-empresa-v1817.js"'));
  assert.ok(idx.indexOf('ficha-empresa-v1817') < idx.indexOf('src="analises-plus.js'), 'antes do analises-plus');
  const fk = ler('src/analysis/ficha-completa-v1754.js');
  assert.match(fk, /fatos: 'fatos-cvm-br\.json'/); assert.match(fk, /FE\.htmlLinhaTempo\(tk,/); assert.match(fk, /FE\.htmlSobre\(tk,/);
  assert.match(ler('src/analysis/analises-plus.js'), /FK\?\.htmlEmpresa\(r\.ticker,r\)/);
  assert.match(ler('src/analysis/mesa-fichas-v1790.js'), /FK\?\.htmlEmpresa\?\.\(x\.tk, r\)/);
  assert.match(ler('src/shared/nuvem-economia-v1681.js'), /'cvm-docs': \[900, 1800\]/);
  const wf = ler('.github/workflows/fichas-calendarios-v1790.yml');
  assert.match(wf, /node --max-old-space-size=4096 scripts\/fatos-cvm-br\.cjs/); assert.match(wf, /dados-publicos\/fatos-cvm-br\.json/);
  assert.equal(JSON.parse(ler('release.config.json')).version >= 1817, true);
});
