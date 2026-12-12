// v1501 (frente C) — limpeza de código e imagens sem uso.
// Confere que o que saiu não volta e que o que fica continua inteiro (só node puro).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const existe = (f) => fs.existsSync(path.join(raiz, f));

/** Segue os imports relativos a partir da entrada do Worker e devolve os arquivos alcançados. */
function alcancados(entrada) {
  const re = /(?:import\s*(?:[^'"()]*?\sfrom\s*)?|import\s*\(\s*|export\s*[^'"]*?\sfrom\s*)['"](\.{1,2}\/[^'"]+)['"]/g;
  const vistos = new Set(), faltando = [], fila = [path.join(raiz, entrada)];
  while (fila.length) {
    const f = fila.pop();
    if (vistos.has(f)) continue;
    vistos.add(f);
    if (!fs.existsSync(f)) { faltando.push(path.relative(raiz, f)); continue; }
    const s = fs.readFileSync(f, 'utf8');
    let m;
    while ((m = re.exec(s))) fila.push(path.resolve(path.dirname(f), m[1]));
  }
  return { arquivos: [...vistos].map((f) => path.relative(raiz, f)), faltando };
}

const NOTICIAS_REMOVIDOS = ['adrs', 'analogia', 'eventos', 'ewz-gerado', 'ewz', 'extras', 'fluxo', 'index', 'logos', 'precos', 'producao-snapshot-v890', 'series'];
const FUNCOES_REMOVIDAS = ['noticias', 'screeners-cvm-docs', 'screeners-finnhub', 'screeners-quant', 'screeners-sec', 'screeners-sec-docs', 'screeners-sync'];

test('v1501: Worker de notícias publicado continua com todos os imports e sem módulos soltos', () => {
  const cfg = JSON.parse(ler('cloudflare/diario-noticias/wrangler.jsonc'));
  assert.equal(cfg.main, 'producao-snapshot-v894.mjs');
  assert.equal(JSON.parse(ler('wrangler.jsonc')).main, 'cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  const { arquivos, faltando } = alcancados('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.deepEqual(faltando, [], 'import apontando para arquivo removido');
  for (const n of NOTICIAS_REMOVIDOS) assert.equal(existe('cloudflare/diario-noticias/' + n + '.mjs'), false, n + '.mjs voltou');
  const soltos = fs.readdirSync(path.join(raiz, 'cloudflare/diario-noticias'))
    .filter((f) => f.endsWith('.mjs'))
    .filter((f) => !arquivos.includes('cloudflare/diario-noticias/' + f));
  assert.deepEqual(soltos, [], 'módulo .mjs na pasta que o Worker publicado não carrega');
});

test('v1501: gerador do macro não recria o ewz-gerado.mjs e a CI não vigia o index.mjs antigo', () => {
  const g = ler('scripts/gerar-worker-macro.cjs');
  assert.doesNotMatch(g, /writeFileSync\([^)]*ewz-gerado/);
  assert.match(g, /macro-gerado\.mjs/);
  assert.doesNotMatch(ler('.github/workflows/cloudflare-noticias.yml'), /diario-noticias\/index\.mjs/);
});

test('v1501: funções do Supabase sem chamador saíram do repositório e da configuração', () => {
  const toml = ler('supabase/config.toml');
  for (const n of FUNCOES_REMOVIDAS) {
    assert.equal(existe('supabase/functions/' + n), false, n + ' voltou');
    assert.doesNotMatch(toml, new RegExp('^\\[functions\\.' + n.replace(/-/g, '\\-') + '\\]', 'm'), 'config.toml ainda cita ' + n);
  }
  // Toda função citada no config.toml tem a pasta no repositório.
  for (const [, n] of toml.matchAll(/^\[functions\.([^\]]+)\]/gm)) assert.ok(existe('supabase/functions/' + n), 'sem pasta: ' + n);
  assert.equal(existe('supabase/functions/_shared/score-engine.js'), false, 'score-engine só era usado pelo screeners-sync');
  // A conferência do backend pula só a função removida que estava no inventário antigo.
  assert.match(ler('scripts/check-backend.cjs'), /REMOVIDAS_V1501=new Set\(\['noticias'\]\)/);
  // Nenhuma migration foi apagada (os agendamentos antigos continuam registrados como histórico).
  assert.ok(existe('supabase/migrations/20261117193615_screeners_quant_agendamento_baixo_egress_v742.sql'));
});

test('v1501: imagens do Jornal ficam só em assets/editorial e a lista de publicação aponta para lá', () => {
  const rel = JSON.parse(ler('release.config.json'));
  for (const n of ['capa', 'diario', 'empresas', 'mundo']) {
    assert.equal(existe('jornal-' + n + '.jpg'), false, 'cópia jornal-' + n + '.jpg voltou à raiz');
    assert.ok(existe('assets/editorial/' + n + '.jpg'));
    assert.ok(rel.coreExtra.includes('assets/editorial/' + n + '.jpg'));
    assert.ok(!rel.coreExtra.includes('jornal-' + n + '.jpg'));
  }
  for (const f of rel.coreExtra) assert.ok(existe(f), 'coreExtra aponta para arquivo ausente: ' + f);
  for (const f of ['src/domains/core/16-rotina-e-disciplina.js', 'src/app-core.js']) {
    assert.match(ler(f), /capa: "assets\/editorial\/capa\.jpg"/);
  }
});
