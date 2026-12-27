const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1195: subnav usa div[role="navigation"], consolida abas (sem EUA duplicado, Carteiras) e permite fechar guia (?)', () => {
  const src = read('src/analysis/analises.js');
  assert.match(src, /<div class="an-subs an830-bar" role="navigation"/);
  assert.doesNotMatch(src, /<nav class="an-subs/);
  assert.match(src, /bt\('teses','Teses & Quant'/);
  assert.doesNotMatch(src, /bt\('us','EUA'/);
  assert.match(src, /prevScreenTab/);
  assert.match(src, /voltar_guia/);
  assert.match(src, /tela==='guia'\?'✕':'\?'/);
});

test('v1195: viewGuia possui botao Fechar guia e viewRank integra Acoes EUA, remove Screener/PDF e Profit FECHADO', () => {
  const src = read('src/analysis/analises-plus.js');
  assert.match(src, /data-an-sub="voltar_guia"/);
  assert.match(src, /Fechar guia/);
  assert.match(src, /data-ap-ranktipo="us">Ações EUA<\/button>/);
  assert.match(src, /const PRESETS_US=/);
  assert.match(src, /function viewUsRank\(\)/);
  assert.match(src, /if\(st\.rankTipo==='us'\)return viewUsRank\(\);/);
  assert.match(src, /<div class="ap-presets-desk">/);
  assert.doesNotMatch(src, /Screener \/ PDF/);
  assert.doesNotMatch(src, /<span class="ap-tag">Profit · FECHADO<\/span>/);
});

test('v1195: Radar incorpora Dispersao Quantitativa B3 e remove botao debug e emojis', () => {
  const src = read('src/analysis/analises-plus.js');
  assert.match(src, /Dispersão Quantitativa B3/);
  assert.match(src, /DiarioScreenersGrafico\?\.plot/);
  assert.match(src, /'scrZoom' in ds/);
  assert.match(src, /'scrChart' in t\.dataset/);
  assert.doesNotMatch(src, /Copiar tickers sem cotação/);
  assert.doesNotMatch(src, /🏢 Radar de FIIs/);
});

test('v1195: analises.css corrige altura dos cards do Radar no mobile e oculta presets duplicados em Filtros', () => {
  const css = read('analises.css');
  assert.match(css, /\.ap-lista\s*>\s*\.ap-chips\s*>\s*button/);
  assert.match(css, /height:\s*auto\s*!important/);
  assert.match(css, /\.ap-presets-desk\s*\{\s*display:\s*none\s*!important/);
});

test('v1196: ETFs incluem ativos EUA (IVV, IAU, QQQ, VOO, VT, SCHD, TLT, SGOV, IBIT, EWZ) com cotacao ao vivo via Cloudflare e score_quant_us em Acoes EUA', () => {
  const src = read('src/analysis/analises-plus.js');
  for (const tk of ['IVV', 'VOO', 'QQQ', 'VT', 'SCHD', 'IAU', 'TLT', 'SGOV', 'IBIT', 'EWZ']) {
    assert.match(src, new RegExp(`tk:'${tk}',mkt:'US'`));
  }
  assert.match(src, /async function carregarEtfs/);
  assert.match(src, /diario-trader\.lucianosilva43567\.workers\.dev\/v1\/adrs/);
  assert.match(src, /data-ap-etfmkt=/);
  assert.match(src, /score_quant_us/);
});

test('v1197: logos institucionais presentes nos cards de Carteiras, Radar e estilizados em analises.css', () => {
  const rtq = read('src/analysis/research-teses-quant.js');
  const plus = read('src/analysis/analises-plus.js');
  const css = read('analises.css');
  assert.match(rtq, /class="rtq-id-row">'\+logoTk\(/);
  assert.match(plus, /<b>'\+logo\(r\.ticker\)\+r\.ticker\+'<\/b>/);
  assert.match(css, /\.rtq-id-row/);
  assert.match(css, /#an-root \.dl-logo:not\(\.dl-par\)/);
});

test('v1198: fix sincronizacao D1 quando tabela legado diario retorna permission denied + painel AmplyA + grafico comparativo + logos redondos limpos', () => {
  const d1 = read('src/shared/diario-d1-principal-v903.js');
  const plus = read('src/analysis/analises-plus.js');
  const rtq = read('src/analysis/research-teses-quant.js');
  const css = read('analises.css');
  assert.match(d1, /legacyBlocked/);
  assert.match(d1, /ativos\.add\(uid\);return true/);
  assert.match(plus, /function gaugeSvg\(/);
  assert.match(plus, /function painelAmplya\(/);
  assert.match(plus, /else if\(st\.sub==='visao'\)body=fe1593Slot\(r\.ticker,'br'\)\+leituraHumana\(r\)\+painelAmplya\(r\)\+/);
  assert.match(rtq, /rtq-bbar-list/);
  assert.match(rtq, /Curva diária aparece a partir do 3º pregão/);
  assert.match(css, /object-fit:cover!important/);
  assert.match(css, /\.ap-amplya/);
});

test('v1199: Acoes EUA paginadas (todas as 624), ordenacao prioriza nota valida e botao ? circular sem seletor nav legado', () => {
  const plus = read('src/analysis/analises-plus.js');
  const css = read('analises.css');
  assert.match(plus, /data-ap-uspage="-1"/);
  assert.match(plus, /data-ap-uspage="1"/);
  assert.match(plus, /if\('apUspage' in ds\)/);
  assert.doesNotMatch(css, /nav\.an-subs\.an830-bar/);
  assert.match(css, /\.an-subs\.an830-bar > button\.an881-guia-btn/);
});

test('v1200: Ficha dedicada Acoes EUA (viewUsAtivo) + graficos historicos 10 anos (DY%, ROE%, DRE) inline na ficha BR e EUA', () => {
  const plus = read('src/analysis/analises-plus.js');
  const hf = read('src/analysis/historico-fundamentos.js');
  const css = read('analises.css');
  assert.match(hf, /async function carregar\(tk,market\)/);
  assert.match(hf, /return \{(?:precos,)?calcular,velocimetro,html,(?:qualidadeHtml,)?abrir,fechar,carregar\}/);
  assert.match(plus, /function histFundHtml\(/);
  assert.match(plus, /function viewUsAtivo\(/);
  assert.match(plus, /data-ap-usabrir="/);
  assert.match(plus, /if\('apUsabrir' in ds\)/);
  assert.match(plus, /histFundHtml\(r\.ticker,'BR'\)/);
  assert.match(plus, /histFundHtml\(tk,'US'\)/);
  assert.match(css, /\.ap-hist-grid/);
});

test('v1201: hotfix valueTrap usa motivos com fallback seguro e nunca chama valueTrap.sinais.slice diretamente', () => {
  const plus = read('src/analysis/analises-plus.js');
  assert.doesNotMatch(plus, /valueTrap\.sinais\.slice/);
  assert.match(plus, /rg\?\.valueTrap\?\.motivos\|\|rg\?\.valueTrap\?\.sinais\|\|\[\]/);
});

test('v1202: modo Duelo e Mesa Redonda ocultam formulario de Especialistas (Dow/MODO PROVA)', () => {
  const an = read('src/analysis/analises.js');
  assert.match(an, /ehEsp=conselhoModo==='especialistas'/);
  assert.match(an, /const espHero=ehEsp\?/);
  assert.match(an, /const espBody=ehEsp\?/);
});






