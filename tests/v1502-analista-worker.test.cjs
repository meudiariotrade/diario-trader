// v1502 · Rota /v1/analista-grafico do Worker: Áurea e Livermore, cada um com o seu método, escolhem e explicam as próprias marcações do motor, sem criar preço.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const M = require('../src/analysis/analista-ia-motor-v1502.js');
const W = () => import('../cloudflare/diario-screeners/analista-grafico-v1502.mjs');

function serie(seed, n = 420, base = 20) {
  let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const out = []; let p = base, t = Date.UTC(2025, 0, 2);
  for (let i = 0; i < n; i++) {
    const ret = 0.0008 + Math.sin(i / 18) * 0.006 + (rnd() - 0.5) * 0.03; const o = p; const c = Math.max(1, p * (1 + ret));
    out.push([t / 1000, o, Math.max(o, c) * (1 + rnd() * 0.012), Math.min(o, c) * (1 - rnd() * 0.012), c, Math.round(1e6 * (0.5 + rnd()))]); p = c; t += 864e5;
  }
  return out;
}
const ctx = M.preparar({ candles: serie(7), ticker: 'CSMG3', mercado: 'BR', tf: '1d', fonte: 'teste', agora: Date.UTC(2026, 1, 26) });
const corpo = (agente = 'livermore', contexto) => M.resumoParaIA(ctx, 'completa', agente, contexto);
const ORIG = 'https://meudiariotrade.github.io';
const req = (b, origem = ORIG, metodo = 'POST') => new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/analista-grafico', {
  method: metodo, headers: { Origin: origem, 'Content-Type': 'application/json', Authorization: 'Bearer token-de-teste' }, body: metodo === 'POST' ? JSON.stringify(b) : undefined });
const auth = async () => 'usuario-1';
const cand = M.candidatasDaAcao(ctx, 'completa', 'livermore');
const candA = M.candidatasDaAcao(ctx, 'completa', 'aurea');
const preco = ctx.indicadores.preco;
const respostaIA = (extra = {}) => ({
  resumo: 'Estrutura de topos e fundos ascendentes com o preço em ' + preco.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ', acima da média de 200.',
  tendencia: 'alta', estrutura: 'Topos e fundos ascendentes na escala intermediária.',
  leitura: ['Suporte mais próximo segura o recuo.', 'Volume do último candle perto da média.'],
  plano: { gatilho: 'Fechamento acima do último topo.', stop: 'Abaixo do último fundo.', alvos: 'Resistência seguinte.', relacao: 'perto de 2 vezes o risco' },
  cenarios: { rompimento: 'Fechamento acima da resistência mais próxima.', invalidacao: 'Fechamento abaixo do stop técnico.' },
  oportunidade: 'confirmada', conclusao: 'Estrutura a favor, entrada só acima do topo.',
  ids: [cand[0].id, 'inventado-99', cand[1].id],
  justificativas: { [cand[0].id]: 'Primeira referência de defesa do movimento.', 'inventado-99': 'nada' },
  enquadrar: 'foco', foco: cand[0].id, zoom: 80, sugerirPeriodo: '1h', faltam: [],
  ...extra,
});
const respostaAurea = (extra = {}) => ({
  resumo: 'Cenário de médio prazo com o preço em ' + preco.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' e regime de longo prazo pela média de 200.',
  cenario: 'Tendência principal preservada.', teses: { otimista: 'Acima da resistência estratégica.', neutra: 'Entre as regiões estratégicas.', pessimista: 'Abaixo do suporte estratégico.' },
  perspectiva: { medio: 'Médio prazo construtivo.', longo: 'Longo prazo acima da média longa.' }, macro: ['Juros altos pesam no setor.'], fundamentos: ['P/L baixo para o setor.'], mercado: ['Resultado do 4T na agenda.'],
  riscos: ['Perda do suporte estratégico.'], conclusao: 'Cenário construtivo enquanto o suporte estratégico se mantiver.',
  ids: [candA[0].id, cand[0].id, candA[1].id], justificativas: { [candA[0].id]: 'Região mais defendida do histórico.', [cand[0].id]: 'id do outro agente' },
  enquadrar: 'estrutura', foco: candA[0].id, faltam: [], ...extra,
});

test('v1502 worker: origem, método, JSON e login são conferidos antes da IA', async () => {
  const { analisarGraficoV1502 } = await W();
  let chamadas = 0; const generate = async () => { chamadas++; return null; };
  assert.equal((await analisarGraficoV1502(req(corpo(), 'https://outro.site'), {}, { auth, generate })).status, 403);
  assert.equal((await analisarGraficoV1502(req(null, ORIG, 'OPTIONS'), {}, { auth, generate })).status, 204);
  assert.equal((await analisarGraficoV1502(req(null, ORIG, 'GET'), {}, { auth, generate })).status, 405);
  assert.equal((await analisarGraficoV1502(req(corpo()), {}, { auth: async () => null, generate })).status, 401);
  assert.equal((await analisarGraficoV1502(req({ agente: 'livermore' }), {}, { auth, generate })).status, 400);
  assert.equal(chamadas, 0, 'nada chega à IA sem login e pedido completo');
});

test('v1502 worker: a IA só escolhe ids das candidatas; ids inventados caem fora', async () => {
  const { analisarGraficoV1502 } = await W();
  let prompt = '', sistema = '', edicao = '';
  const generate = async (env, p, ed, validar, op) => { prompt = p; edicao = ed; sistema = op?.sistemaMotor || ''; const ok = validar(respostaIA()); return ok ? { model: 'mock', text: '{}' } : null; };
  const r = await analisarGraficoV1502(req(corpo('livermore')), {}, { auth, generate });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.deepEqual(j.resultado.ids, [cand[0].id, cand[1].id]);
  assert.deepEqual(Object.keys(j.resultado.justificativas), [cand[0].id]);
  assert.equal(j.resultado.sugerirPeriodo, '1h');
  assert.equal(j.resultado.rotulo, 'INTERPRETAÇÃO DA IA');
  assert.equal(j.resultado.enquadrar, 'foco'); assert.equal(j.resultado.zoom, 80); assert.equal(j.resultado.foco, cand[0].id);
  assert.equal(j.resultado.macro, undefined, 'Livermore não traz macro');
  assert.equal(j.resultado.oportunidade, ctx.porAgente.livermore.confirmacao.ok ? 'confirmada' : 'aguardando', 'sem confirmação técnica não há oportunidade confirmada');
  assert.equal(edicao, 'analista-livermore');
  assert.match(sistema, /Livermore/);
  assert.match(sistema, /nunca|NUNCA/);
  assert.doesNotMatch(prompt, /supabase|service_role|apikey/i);
  assert.match(prompt, new RegExp(cand[0].id));
});

test('v1502 worker: Áurea recebe o contexto e explica como o cenário pesa na leitura técnica', async () => {
  const { analisarGraficoV1502 } = await W();
  let prompt = '', sistema = '';
  let edicao = '';
  const generate = async (env, p, ed, validar, op) => { prompt = p; edicao = ed; sistema = op.sistemaMotor; validar(respostaAurea()); return { model: 'mock', text: '{}' }; };
  const contexto = { macro: [{ nome: 'Selic meta', valor: 15, data: '2026-12-10' }], eventos: [{ quando: '2026-12-20', titulo: 'Resultado do 4T', tema: 'balanço' }], fundamentos: { pl: 8.4 }, research: ['Meu estudo: suporte em 30'], sessao: 'pregão aberto' };
  const j = await (await analisarGraficoV1502(req(corpo('aurea', contexto)), {}, { auth, generate })).json();
  assert.equal(j.ok, true);
  assert.match(sistema, /Áurea/);
  assert.match(prompt, /Selic meta/);
  assert.match(prompt, /Resultado do 4T/);
  assert.deepEqual(j.resultado.macro, ['Juros altos pesam no setor.']);
  assert.equal(edicao, 'analista-aurea');
  assert.deepEqual(j.resultado.ids, [candA[0].id, candA[1].id], 'id do Livermore cai fora da análise da Áurea');
  assert.equal(j.resultado.teses.pessimista, 'Abaixo do suporte estratégico.');
  assert.equal(j.resultado.plano, undefined, 'Áurea não monta plano de entrada');
});

test('v1502 worker: independência — mesmo bloco de mercado, prompts e contratos próprios, candidatas do outro descartadas', async () => {
  const W2 = await W();
  const a = corpo('aurea', {}), l = corpo('livermore');
  assert.deepEqual(a.mercado, l.mercado, 'os dois recebem exatamente os mesmos dados de mercado');
  assert.notDeepEqual(a.quadro, l.quadro, 'cada um recebe o quadro do próprio método');
  assert.ok(a.candidatas.every((c) => c.id.startsWith('au-')) && l.candidatas.every((c) => c.id.startsWith('lv-')));
  assert.notEqual(W2.SISTEMA_AUREA_V1502, W2.SISTEMA_LIVERMORE_V1502);
  for (const s of [W2.SISTEMA_AUREA_V1502, W2.SISTEMA_LIVERMORE_V1502]) assert.doesNotMatch(s, /mesmas candidatas|que Livermore usaria|que Áurea usaria/i);
  assert.match(W2.SISTEMA_LIVERMORE_V1502, /Não invente oportunidade/);
  assert.match(W2.SISTEMA_AUREA_V1502, /tese otimista, neutra e pessimista/);
  assert.notEqual(W2.CONTRATOS_V1502.aurea, W2.CONTRATOS_V1502.livermore);
  // pedido da Áurea com candidatas do Livermore misturadas: só as dela passam
  const misto = { ...a, candidatas: [...l.candidatas.slice(0, 3), ...a.candidatas.slice(0, 2)] };
  const p = W2.normalizarPedidoAnalistaV1502(misto);
  assert.ok(p.candidatas.length === 2 && p.candidatas.every((c) => c.id.startsWith('au-')));
  assert.equal(W2.normalizarPedidoAnalistaV1502({ ...a, candidatas: l.candidatas }), null, 'só candidatas do outro agente: pedido recusado');
  assert.equal(W2.normalizarPedidoAnalistaV1502(l).contexto, null, 'Livermore não recebe contexto');
});

test('v1502 worker: sem recomendação de compra ou venda e sem número inventado no texto', async () => {
  const { analisarGraficoV1502 } = await W();
  const generate = async (env, p, ed, validar) => { validar(respostaIA({ resumo: 'Compre agora CSMG3, alvo em 999,99 com folga de topos e fundos ascendentes no diário.' })); return { model: 'mock', text: '{}' }; };
  const j = await (await analisarGraficoV1502(req(corpo()), {}, { auth, generate })).json();
  if (j.ok) {
    assert.doesNotMatch(j.resultado.resumo, /999,99/, 'número sem lastro nos dados é retirado');
    assert.doesNotMatch(j.resultado.resumo, /\bcompre agora\b/i, 'ordem direta é retirada');
  } else assert.equal(j.motivo, 'ia_indisponivel');
});

test('v1502 worker: falha da IA devolve 503 sem marcação inventada e não gasta o limite do dia', async () => {
  const { analisarGraficoV1502, LIMITE_DIA_V1502 } = await W();
  const kv = new Map(); const env = { SCREENER_CACHE: { get: async (k) => kv.get(k), put: async (k, v) => kv.set(k, v) } };
  const r = await analisarGraficoV1502(req(corpo()), env, { auth, generate: async () => ({ error: 'quota' }) });
  assert.equal(r.status, 503);
  const j = await r.json();
  assert.equal(j.ok, false); assert.equal(j.motivo, 'ia_indisponivel'); assert.equal(j.resultado, undefined);
  assert.match(j.erro, /motor técnico continuam/);
  assert.equal([...kv.values()][0], '0', 'falha não conta no limite');
  // Limite diário: depois de N análises, 429 com aviso.
  const ok = async (e, p, ed, validar) => { validar(respostaIA()); return { model: 'mock', text: '{}' }; };
  for (let i = 0; i < LIMITE_DIA_V1502; i++) assert.equal((await analisarGraficoV1502(req(corpo()), env, { auth, generate: ok })).status, 200);
  const lim = await analisarGraficoV1502(req(corpo()), env, { auth, generate: ok });
  assert.equal(lim.status, 429);
  assert.equal((await lim.json()).motivo, 'limite_diario');
});

test('v1502 worker: rota publicada no index do Worker e sem Supabase', () => {
  const idx = ler('cloudflare/diario-screeners/index.mjs');
  assert.match(idx, /import \{analisarGraficoV1502\} from '\.\/analista-grafico-v1502\.mjs'/);
  assert.match(idx, /url\.pathname==='\/v1\/analista-grafico'\)return analisarGraficoV1502\(request,env\)/);
  const src = ler('cloudflare/diario-screeners/analista-grafico-v1502.mjs').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(src, /supabase/i);
});
