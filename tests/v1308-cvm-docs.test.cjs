const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAD = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/v1308-rad-fatos.json'), 'utf8'));
const carregar = () => import('../cloudflare/diario-noticias/cvm-docs-v1308.mjs');

test('v1308: lê o texto do RAD (registros &*, campos $&) com protocolo e horário', async () => {
  const { lerRAD, codigoCVM } = await carregar();
  const docs = lerRAD(RAD.d.dados);
  assert.equal(docs.length, 4);
  assert.deepEqual(docs[0], { cod: '14443', empresa: 'CIA SANEAMENTO BASICO EST SAO PAULO', categoria: 'Fato Relevante', tipo: '', assunto: 'Reajuste Tarifário 2027', entrega: '2026-12-01T06:49:00-03:00', protocolo: '1595213' });
  assert.equal(codigoCVM('01444-3'), codigoCVM('14443'));
  assert.deepEqual(lerRAD(''), []);
  assert.deepEqual(lerRAD('lixo$&sem campos'), []);
});

test('v1308: raízes aceitas (PETR4, VALE3.SA, BPAC11, SBSP) e lixo descartado', async () => {
  const { raizesDe } = await carregar();
  assert.deepEqual(raizesDe('petr4, VALE3.SA,BPAC11,SBSP,PETR3,../x,AAPL,1234'), ['AAPL', 'BPAC', 'PETR', 'SBSP', 'VALE']);
  assert.deepEqual(raizesDe(''), []);
});

test('v1308: rota filtra pela carteira, monta link do RAD e guarda o código no KV', async () => {
  const { cvmDocsRota } = await carregar();
  const kv = new Map();
  const env = { NEWS_CACHE: { get: async (k) => (kv.has(k) ? JSON.parse(kv.get(k)) : null), put: async (k, v) => { kv.set(k, v); } } };
  const chamadas = [];
  const buscar = async (url, o) => {
    chamadas.push(url);
    if (url.includes('raw.githubusercontent.com')) return new Response('nao', { status: 404 });
    if (url.includes('ListarDocumentos')) {
      const cat = JSON.parse(o.body).categoria;
      return new Response(JSON.stringify(cat.startsWith('IPE_4_') ? RAD : { d: { temErro: false, dados: '' } }));
    }
    const q = JSON.parse(atob(url.split('/').pop()));
    const tab = { SBSP: { codeCVM: '14443', issuingCompany: 'SBSP', tradingName: 'SABESP' }, PETR: { codeCVM: '9512', issuingCompany: 'PETR', tradingName: 'PETROBRAS' } };
    return new Response(JSON.stringify({ results: tab[q.company] ? [tab[q.company]] : [] }));
  };
  const agora = Date.parse('2026-12-05T15:00:00Z');
  const r = await cvmDocsRota(new Request('https://w.dev/v1/cvm-docs?r=SBSP3,PETR4,XPTO3'), env, buscar, agora);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.totalMercado, 4);
  assert.equal(j.itens.length, 1);
  assert.equal(j.itens[0].raiz, 'SBSP');
  assert.equal(j.itens[0].link, 'https://www.rad.cvm.gov.br/ENET/frmExibirArquivoIPEExterno.aspx?NumeroProtocoloEntrega=1595213');
  assert.deepEqual(j.semCodigo, ['XPTO']);
  const radPedidos = chamadas.filter((u) => u.includes('ListarDocumentos')).length;
  assert.equal(radPedidos, 2, 'uma consulta por categoria');
  // segunda chamada: códigos vêm do KV, sem ir à B3 de novo
  chamadas.length = 0;
  await cvmDocsRota(new Request('https://w.dev/v1/cvm-docs?r=SBSP3,PETR4'), env, buscar, agora + 1000);
  assert.equal(chamadas.filter((u) => u.includes('GetInitialCompanies')).length, 0);
});

test('v1308: sem raiz → 400; RAD fora do ar → 502 sem quebrar', async () => {
  const { cvmDocsRota } = await carregar();
  assert.equal((await cvmDocsRota(new Request('https://w.dev/v1/cvm-docs'), {}, async () => new Response('{}'))).status, 400);
  const r = await cvmDocsRota(new Request('https://w.dev/v1/cvm-docs?r=PETR4'), {}, async () => new Response('erro', { status: 503 }));
  assert.equal(r.status, 502);
});

test('v1308: rota ligada no Worker de produção e no workflow', () => {
  const p = fs.readFileSync(path.join(__dirname, '../cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  assert.match(p, /import \{cvmDocsRota\} from '\.\/cvm-docs-v1308\.mjs'/);
  assert.match(p, /'\/v1\/cvm-docs'\)return cvmDocsRota\(r,e\)/);
  const w = fs.readFileSync(path.join(__dirname, '../.github/workflows/cloudflare-noticias.yml'), 'utf8');
  assert.match(w, /tests\/v1308-cvm-docs\.test\.cjs/);
});

test('v1308: assunto vazio usa o tipo do documento (nunca texto vazio)', async () => {
  const { lerRAD } = await carregar();
  const reg = ['02595-0', 'TRÊS TENTOS AGROINDUSTRIAL S/A', 'Comunicado ao Mercado', 'Mudança de Auditor', '<spanOrder></spanOrder> - ', '<spanOrder>20261231</spanOrder> 31/12/2026', '<spanOrder>20261204</spanOrder> 04/12/2026 18:26', 'Ativo', '1', 'AP', "x('frmExibirArquivoIPEExterno.aspx?NumeroProtocoloEntrega=1597001')", '', ''].join('$&');
  const [d] = lerRAD(reg);
  assert.equal(d.assunto, 'Mudança de Auditor');
  assert.equal(d.tipo, 'Mudança de Auditor');
});

test('v1308: lê primeiro o arquivo do GitHub Actions (a CVM recusa a Cloudflare), sem RAD nem B3', async () => {
  const { cvmDocsRota, lerRAD, SNAPSHOT_V1308 } = await carregar();
  const agora = Date.parse('2026-12-05T15:00:00Z');
  const docs = lerRAD(RAD.d.dados).map((d) => ({ ...d, raizes: d.cod === '14443' ? ['SBSP'] : ['XYZW'] }));
  const snap = { consultadoEm: '2026-12-05T14:40:00Z', totalMercado: 1772, raizesB3: ['PETR', 'SBSP', 'XYZW'], docs };
  const chamadas = [];
  const buscar = async (url) => { chamadas.push(url); return url === SNAPSHOT_V1308 ? new Response(JSON.stringify(snap)) : new Response('x', { status: 521 }); };
  const r = await cvmDocsRota(new Request('https://w.dev/v1/cvm-docs?r=SBSP3,PETR4,XPML11'), {}, buscar, agora);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.origem, 'snapshot');
  assert.equal(j.totalMercado, 1772, 'total do mercado, não só das empresas com ticker');
  assert.equal(j.consultadoEm, '2026-12-05T14:40:00Z');
  assert.deepEqual(j.itens.map((x) => x.raiz), ['SBSP']);
  assert.equal(j.itens[0].raizes, undefined);
  assert.match(j.itens[0].link, /NumeroProtocoloEntrega=1595213$/);
  assert.deepEqual(j.semCodigo, ['XPML']);
  assert.deepEqual(chamadas, [SNAPSHOT_V1308]);
});

test('v1308: arquivo com mais de 24 h é ignorado e a rota tenta a CVM direto', async () => {
  const { cvmDocsRota, SNAPSHOT_V1308 } = await carregar();
  const agora = Date.parse('2026-12-07T15:00:00Z');
  const buscar = async (url) => url === SNAPSHOT_V1308 ? new Response(JSON.stringify({ consultadoEm: '2026-12-05T14:40:00Z', docs: [] })) : new Response('x', { status: 521 });
  const r = await cvmDocsRota(new Request('https://w.dev/v1/cvm-docs?r=PETR4'), {}, buscar, agora);
  assert.equal(r.status, 502);
  assert.match((await r.json()).detalhe, /521/);
});

test('v1308: coletor agendado fora da Cloudflare grava no ramo dados-cvm', () => {
  const w = fs.readFileSync(path.join(__dirname, '../.github/workflows/cvm-docs-dados.yml'), 'utf8');
  assert.match(w, /cron:/);
  assert.match(w, /node scripts\/coletar-cvm-docs\.mjs dados-cvm/);
  assert.match(w, /git push origin dados-cvm/);
  assert.doesNotMatch(w, /push origin main|--force/);
  const sc = fs.readFileSync(path.join(__dirname, '../scripts/coletar-cvm-docs.mjs'), 'utf8');
  assert.match(sc, /radDocumentos/);
  assert.doesNotMatch(sc, /supabase\.|createClient/);
});
