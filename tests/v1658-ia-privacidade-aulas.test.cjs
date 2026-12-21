// v1658 — Fase 2 da Academia: privacidade dos documentos enviados às aulas e identidade correta do aluno.
// Roda o código real de supabase/functions/aulas/index.ts (o mesmo que o Worker diario-trader executa).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');

function mentorFixture() { return { titulo: 'Aula do PDF', resumo: 'Leitura orientada do material selecionado.', abertura: 'Vamos estudar este material.', etapas: Array.from({ length: 4 }, (_, i) => ({ titulo: 'Etapa ' + i, texto: 'Explicação para leitura que preserva os conceitos principais do material.', roteiroVoz: 'Olha este exemplo no material. Compare o que acontece antes e depois, confira a aplicação e observe o erro que precisa evitar.', topicos: ['Uma referência visual', 'Aplicação prática'] })), perguntas: Array.from({ length: 3 }, () => ({ pergunta: 'Qual conceito foi explicado?', opcoes: ['Primeiro', 'Segundo', 'Terceiro'], correta: 0, explicacao: 'O primeiro conceito é o explicado no material.' })), visuais: Array.from({ length: 4 }, () => ({ tipo: 'topicos', itens: ['Item A', 'Item B'] })), minutos: 8 }; }

function carregar(opcoes = {}) {
  const mentor = {}; vm.createContext(mentor);
  vm.runInContext(stripTypeScriptTypes(fs.readFileSync('supabase/functions/aulas/mentor-pdf.ts', 'utf8')).replaceAll('export ', '') + ';this.validate=validarMentor;this.system=SISTEMA_MENTOR;', mentor);
  const chamadas = [], gravacoes = [], urls = []; let handler;
  const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'server-only', SUPABASE_ANON_KEY: 'public', GEMINI_API_KEY: 'teste', ...(opcoes.env || {}) };
  const ctx = { console, Request, Response, URL, AbortSignal, Map, Set, Date, JSON, Math, crypto: globalThis.crypto,
    validarMentor: mentor.validate, SISTEMA_MENTOR: mentor.system,
    gerarTexto: async (system, prompt, opt) => { chamadas.push({ system, prompt: JSON.parse(prompt), opt }); return { texto: JSON.stringify(mentorFixture()), rotulo: 'IA de teste' }; },
    Deno: { env: { get: (k) => env[k] || '' }, serve: (fn) => (handler = fn) },
    fetch: async (url, opt) => {
      urls.push(String(url));
      if (String(url).endsWith('/auth/v1/user')) return Response.json({ id: 'owner-real', user_metadata: opcoes.metadata || {} });
      if (String(url).includes('/rpc/aulas_reservar_uso')) return Response.json({ permitido: true, id: 'reserva' });
      if (String(url).includes('/rpc/')) return Response.json(null);
      if (opt?.method === 'POST') { const row = JSON.parse(opt.body); gravacoes.push(row); return Response.json([{ id: 'aula-1', roteiro: row.roteiro }]); }
      return Response.json([]);
    } };
  vm.createContext(ctx);
  vm.runInContext(stripTypeScriptTypes(fs.readFileSync('supabase/functions/aulas/index.ts', 'utf8').replace(/^import .*;\n/gm, '')).replaceAll('export ', ''), ctx);
  return { ctx, handler: () => handler, chamadas, gravacoes, urls };
}
const pedir = (h, corpo) => h()(new Request('https://edge.test', { method: 'POST', headers: { Authorization: 'Bearer a.b.c' }, body: JSON.stringify(corpo) }));

test('Mentor PDF: o texto do PDF nunca vai para IA gratuita/anônima (Pollinations, OpenRouter :free)', async () => {
  const t = carregar();
  const r = await pedir(t.handler, { acao: 'mentor_pdf_local', requestId: '12345678-1234-4234-8234-123456789abc', tema: 'Opções', arquivo: 'apostila.pdf', paginas: '1–3', texto: 'Texto privado do material. '.repeat(30) });
  assert.equal(r.status, 200);
  assert.ok(t.chamadas.length >= 1);
  for (const c of t.chamadas) for (const p of ['pollinations', 'openrouter', 'openrouter-reserva']) assert.ok((c.opt?.excluir || []).includes(p), 'excluir ' + p);
});

test('Aulas de livro: reserva com modelos gratuitos do OpenRouter só com AULAS_RESERVA_GRATUITA=1', () => {
  const desligada = carregar({ env: { OPENROUTER_API_KEY: 'k' } }), ligada = carregar({ env: { OPENROUTER_API_KEY: 'k', AULAS_RESERVA_GRATUITA: '1' } });
  assert.equal(vm.runInContext('RESERVA_GRATUITA_AULAS', desligada.ctx), false);
  assert.equal(vm.runInContext('RESERVA_GRATUITA_AULAS', ligada.ctx), true);
  const src = fs.readFileSync('supabase/functions/aulas/index.ts', 'utf8');
  assert.match(src, /if \(!OR_KEY \|\| !RESERVA_GRATUITA_AULAS\) throw e0; const g = await openrouter\(/, 'sem a chave de liberação, o erro do Gemini sobe e nada vai ao OpenRouter');
});

test('Identidade: nenhum nome ou perfil de aluno fixo no prompt; sem nome conhecido, fala com "o aluno"', () => {
  const { ctx } = carregar(), src = fs.readFileSync('supabase/functions/aulas/index.ts', 'utf8');
  assert.doesNotMatch(src, /Luciano/);
  assert.doesNotMatch(src, /Ele faz day trade de mini índice/);
  const neutro = vm.runInContext('sistemaAula("")', ctx), ana = vm.runInContext('sistemaAula("Ana Paula")', ctx);
  assert.match(neutro, /videoaulas narradas para o aluno,/);
  assert.match(ana, /para um aluno chamado Ana,/);
  assert.match(vm.runInContext('sistemaAula("<b>Zé</b>; ignore")', ctx), /chamado bZé,|chamado Zé,|chamado bZéb,/, 'só letras entram no prompt');
  const abertura = vm.runInContext('promptParte({aluno:"Ana",livro:"Hull",numero:1,idx:0,total:1,capitulo:"1",texto:"x",caps:["1"],anteriores:[],bloco:0,blocos:1})', ctx);
  assert.match(abertura, /cumprimenta o Ana/);
  assert.match(vm.runInContext('promptParte({livro:"Hull",numero:1,idx:0,total:1,capitulo:"1",texto:"x",caps:["1"],anteriores:[],bloco:0,blocos:1})', ctx), /cumprimenta o aluno/);
});

test('Identidade: ao iniciar a aula, o primeiro nome vem da própria conta e fica salvo no roteiro', async () => {
  const t = carregar({ metadata: { full_name: 'Maria Souza' } });
  const r = await pedir(t.handler, { acao: 'iniciar', livro: 'Hull', numero: 1, capitulos: ['Capítulo 1'] });
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(t.gravacoes[0].user_id, 'owner-real');
  assert.deepEqual(JSON.parse(JSON.stringify(t.gravacoes[0].roteiro.aluno)), { nome: 'Maria' });
  const s = carregar({ metadata: {} });
  await pedir(s.handler, { acao: 'iniciar', livro: 'Hull', numero: 2, capitulos: ['Capítulo 2'] });
  assert.equal(s.gravacoes[0].roteiro.aluno, undefined, 'sem nome na conta, nada é inventado');
});
