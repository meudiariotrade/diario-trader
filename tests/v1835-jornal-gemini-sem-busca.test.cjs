// v1835: quando o Google recusa a pesquisa, o Jornal escreve com o Gemini só com os dados coletados,
// antes do Groq e do Cloudflare, e guarda o código com que a pesquisa foi recusada.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const s = fs.readFileSync('supabase/functions/analise/index.ts', 'utf8');
const corpo = (nome) => { const i = s.indexOf(nome); assert.ok(i >= 0, nome); return s.slice(i, s.indexOf('\n}\n', i)); };

test('só a recusa da pesquisa leva ao Gemini sem pesquisa; 429 continua indo para Groq e Cloudflare', () => {
  const g = corpo('async function gemini(');
  assert.match(g, /geminiSemBusca \? \{ preferir:\['gemini','groq','cloudflare'\], porTentativaMs: 12000 \} : \{ preferir:\['groq','cloudflare'\], excluir:\['gemini'\]/);
  assert.match(g, /viaRoteador\(!!opt\.search, \/\^Pesquisa Gemini indisponível\/\.test\(msg\)\)/);
  // a reserva continua marcada como sem pesquisa e com as regras de quem não pesquisou
  assert.match(g, /sem_pesquisa_web:true/);
  assert.match(g, /system \+ \(semBusca \? SEM_BUSCA : ''\)/);
});

test('o código da recusa da pesquisa fica guardado na parte', () => {
  assert.match(s, /export const BUSCA_RECUSADA = \{ status: 0 \}/);
  assert.match(s, /if \(!r\.ok && opt\.search\) \{ BUSCA_RECUSADA\.status = r\.status;/);
  const p = corpo('async function jrParteGera(');
  assert.ok(p.indexOf('BUSCA_RECUSADA.status = 0') < p.indexOf('gemini('));
  assert.ok(p.indexOf('r.__busca_recusada = BUSCA_RECUSADA.status') < p.indexOf('await cachePut(jrParteK('));
});
