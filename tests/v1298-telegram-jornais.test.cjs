'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const mod = () => import('../cloudflare/diario-noticias/telegram-jornal-v1298.mjs');
const agenda = () => import('../cloudflare/diario-radar/agenda-v932.mjs');
const ms = (iso) => Date.parse(iso);

const EDICAO = {
  gerado: '2026-12-07T10:31:00Z',
  manchete: { titulo: 'Copom decide juros na quarta com aposta de manutenção em 15%', linha_fina: 'Curva de juros embute 85% de chance de manutenção', por_que_importa: 'Juro alto pesa no varejo & construção' },
  materias: [{ titulo: 'China anuncia estímulo de US$ 140 bi', linha_fina: 'Minério sobe 2% em Dalian' }, { titulo: 'Petróleo cai <1%>', linha_fina: '' }],
  em_poucas_linhas: ['Bitcoin sobe 3,1% no domingo, a US$ 104 mil', '–'],
  cinco_coisas: [{ titulo: 'Payroll na sexta', texto: 'Consenso de 180 mil vagas' }],
  agenda: [
    { data: '2026-12-09', horario: '18:30', pais: 'Brasil', evento: 'Decisão do Copom', por_que: 'Selic' },
    { data: '2026-12-07', horario: '10:00', pais: 'EUA', evento: 'Crédito ao consumidor', por_que: '' },
    { data: '2026-12-11', horario: '10:30', pais: 'EUA', evento: 'Payroll', por_que: 'Emprego' },
  ],
  analise: { titulo: 'O que esperar da semana', texto: 'Se o Copom mantiver, então a curva curta fecha.' },
  cotacoes: [{ k: 'ibov', n: 'Ibovespa', px: 128450.4, d1: -0.52 }, { k: 'dolar', n: 'Dólar', px: 5.3412, d1: 0.31 }, { k: 'x', n: 'Sem preço', px: null }],
  radar_mesa: { win: 'Abertura com viés de baixa', wdo: '', di: 'Curva estável' },
};

test('v1298: janelas de envio — manhã, pregão, fechamento e fim de semana, só em minuto múltiplo de 10', async () => {
  const { enviosDevidos } = await mod();
  // segunda 07/12/2026 07:40 BRT = 10:40 UTC
  assert.deepEqual(enviosDevidos(ms('2026-12-07T10:40:00Z')).map((x) => x.tipo), ['bomdia']);
  assert.deepEqual(enviosDevidos(ms('2026-12-07T11:00:00Z')).map((x) => x.chave), ['jornal:2026-12-07:manha'], 'v1314: Jornal do Pregão (Supabase) saiu do Telegram');
  assert.deepEqual(enviosDevidos(ms('2026-12-07T10:42:00Z')), [], 'Fora do minuto múltiplo de 10 não lê nada');
  assert.deepEqual(enviosDevidos(ms('2026-12-07T21:40:00Z')).map((x) => x.tipo), ['fechamento']);
  assert.deepEqual(enviosDevidos(ms('2026-12-07T15:00:00Z')), [], 'Meio do pregão: nada');
  // sábado 05/12 09:50 BRT e domingo 06/12 18:50 BRT
  assert.deepEqual(enviosDevidos(ms('2026-12-05T12:50:00Z')).map((x) => x.chave), ['jornal:2026-12-05:fds']);
  assert.deepEqual(enviosDevidos(ms('2026-12-06T21:50:00Z')).map((x) => x.chave), ['jornal:2026-12-06:fds']);
  assert.deepEqual(enviosDevidos(ms('2026-12-06T12:50:00Z')), [], 'Domingo de manhã não envia');
  assert.deepEqual(enviosDevidos(ms('2026-12-05T10:40:00Z')), [], 'Sábado não tem Bom Dia de dia útil');
});

test('v1298: Bom Dia traz manchete, mercados, destaques, notas, radar e aviso de IA; escapa HTML', async () => {
  const { formatarJornalTelegram } = await mod();
  const h = formatarJornalTelegram('bomdia', EDICAO, '2026-12-07');
  assert.match(h, /☀️ <b>Bom Dia Mercado<\/b> · seg 07\/12/);
  assert.match(h, /Copom decide juros/);
  assert.match(h, /Ibovespa: <code>128\.450<\/code> \(−0,52%\)/);
  assert.match(h, /Dólar: <code>5,3412<\/code> \(\+0,31%\)/);
  assert.doesNotMatch(h, /Sem preço/);
  assert.match(h, /🔎 Destaques/);
  assert.match(h, /Petróleo cai &lt;1%&gt;/);
  assert.match(h, /varejo &amp; construção/);
  assert.match(h, /<b>WIN<\/b>: Abertura/);
  assert.doesNotMatch(h, /<b>WDO<\/b>/, 'Campo vazio não aparece');
  assert.doesNotMatch(h, /• –/, 'Traço vazio não vira nota');
  assert.match(h, /gerado por IA/);
  assert.match(h, /sem recomendação de compra ou venda/);
  assert.equal(formatarJornalTelegram('bomdia', { manchete: {} }, '2026-12-07'), '', 'Sem manchete não envia');
});

test('v1298: Revista do Fim de Semana agrupa a agenda por dia e fala da semana que vem', async () => {
  const { formatarJornalTelegram } = await mod();
  const h = formatarJornalTelegram('fds', EDICAO, '2026-12-06');
  assert.match(h, /Revista do Fim de Semana<\/b> · dom 06\/12/);
  assert.match(h, /o que espera a semana/);
  const iSeg = h.indexOf('seg 07/12'), iQua = h.indexOf('qua 09/12'), iSex = h.indexOf('sex 11/12');
  assert.ok(iSeg > 0 && iSeg < iQua && iQua < iSex, 'Dias em ordem');
  assert.match(h, /<code>18:30<\/code> Brasil · Decisão do Copom/);
  assert.match(h, /🔭 O que esperar da semana/);
  assert.match(h, /Último fechamento/);
});

test('v1298: Fechamento e Jornal do Pregão (plano com pivôs)', async () => {
  const { formatarJornalTelegram } = await mod();
  const f = formatarJornalTelegram('fechamento', { ...EDICAO, fechamento_texto: 'Ibovespa fechou em queda.' }, '2026-12-07');
  assert.match(f, /🔔 <b>Fechamento do Pregão<\/b>/);
  assert.match(f, /Para amanhã/);
  const mesa = {
    capa: { manchete: 'Copom no centro', subtitulo: 'Mercado espera manutenção', cinco: ['A', 'B'] },
    plano: { win: { vies: 'Baixa', leitura: 'Abaixo da média', gatilho_alta: 'Acima de R1', gatilho_baixa: 'Abaixo de S1' }, wdo: { vies: '–' } },
    niveis: { win: { R2: 130500, R1: 129800, P: 129100, S1: 128400, S2: 127700 }, wdo: null },
    agenda: { eventos: [{ hora: '10:00', pais: 'EUA', evento: 'ISM', relevancia: 'Alta' }] },
    aviso: 'Conteúdo informativo.', gerado: '2026-12-07T10:52:00Z',
  };
  const p = formatarJornalTelegram('pregao', mesa, '2026-12-07');
  assert.match(p, /📋 <b>Jornal do Pregão<\/b>/);
  assert.match(p, /R2 130\.500 · R1 129\.800 · P 129\.100 · S1 128\.400 · S2 127\.700/);
  assert.match(p, /▲ Acima de R1/);
  assert.doesNotMatch(p, /Plano WDO/, 'WDO sem dado não aparece');
  assert.match(p, /ISM <b>\(alta\)<\/b>/);
});

test('v1298: mensagem longa é dividida em partes de até 3.900 caracteres sem quebrar linha', async () => {
  const { dividirMensagem } = await mod();
  const linhas = Array.from({ length: 200 }, (_, i) => `• <b>Item ${i}</b> ` + 'x'.repeat(40));
  const partes = dividirMensagem(linhas.join('\n'));
  assert.ok(partes.length >= 3);
  assert.ok(partes.every((p) => p.length <= 3900));
  assert.equal(partes.join('\n'), linhas.join('\n'));
});

test('v1314: cron monta pelo Worker (sem Supabase), envia, trava no KV e não repete', async () => {
  const { cronTelegramJornal } = await mod();
  const kv = new Map();
  const env = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c', NEWS_CACHE: { get: async (k) => kv.get(k) || null, put: async (k, v) => { kv.set(k, v); } } };
  const mercado = { mercados: { grupos: [{ g: 'x', itens: [
    { s: 'CME_MINI:ES1!', px: 7305, d1: -1.49, horarioPreco: '2026-12-07T10:30:00Z' },
    { s: 'FX_IDC:USDBRL', px: 5.7034, d1: 0.77, horarioPreco: '2026-12-04T21:30:04Z' },
    { s: 'AMEX:EWZ', px: 31.15, d1: -0.67, horarioPreco: '2026-12-05T00:59:32Z' }] }] } };
  const rotas = [];
  const local = async (r) => { rotas.push(r); return new Response(JSON.stringify(r === '/v1/mercado' ? mercado : {}), { status: 200 }); };
  const chamadas = [];
  const f = async (url) => { chamadas.push(String(url)); return new Response(JSON.stringify({ ok: true, result: { message_id: 7 } }), { status: 200 }); };
  const r1 = await cronTelegramJornal(ms('2026-12-07T10:40:00Z'), env, f, local);
  assert.deepEqual(r1.map((x) => x.status), ['enviado']);
  assert.ok(chamadas.every((u) => u.includes('api.telegram.org')), 'Só o Telegram sai para a rede');
  assert.ok(!chamadas.some((u) => /supabase/.test(u)));
  assert.ok(rotas.includes('/v1/mercado') && rotas.includes('/v1/mesa'));
  const r2 = await cronTelegramJornal(ms('2026-12-07T10:50:00Z'), env, f, local);
  assert.deepEqual(r2, [], 'Já enviado: nem monta de novo');
  assert.deepEqual(await cronTelegramJornal(ms('2026-12-07T21:40:00Z'), { ...env, TELEGRAM_BOT_TOKEN: '' }, f, local), []);
  assert.deepEqual(await cronTelegramJornal(ms('2026-12-07T21:40:00Z'), env, f), [], 'Sem acesso às rotas do Worker: não faz nada');
  const kv2 = new Map();
  const env2 = { ...env, NEWS_CACHE: { get: async (k) => kv2.get(k) || null, put: async (k, v) => { kv2.set(k, v); }, delete: async (k) => { kv2.delete(k); } } }; // v1791: a reserva sem D1 é liberada quando nada saiu
  const falha = async () => new Response(JSON.stringify({ ok: false, description: 'Bad Request' }), { status: 400 });
  const r3 = await cronTelegramJornal(ms('2026-12-07T21:40:00Z'), env2, falha, local);
  assert.equal(r3[0].status, 'erro');
  assert.equal(kv2.size, 0);
  assert.doesNotMatch(fs.readFileSync('cloudflare/diario-noticias/telegram-jornal-v1298.mjs', 'utf8'), /analise_cache|SUPABASE/);
});

test('v1298: agenda nova (fim de semana e Jornal do Pregão) sem mexer nas 16 rotinas do corte', async () => {
  const { JOBS_V932, JOBS_EXTRA_V1298, jobsAtV932 } = await agenda();
  assert.equal(JOBS_V932.length, 16);
  const nomes = (iso) => jobsAtV932(ms(iso)).map((j) => j.name);
  assert.ok(nomes('2026-12-05T12:30:00Z').includes('jornal-fds'), 'Sábado 09h30 BRT');
  assert.ok(nomes('2026-12-06T21:30:00Z').includes('jornal-fds'), 'Domingo 18h30 BRT');
  assert.ok(!nomes('2026-12-07T21:30:00Z').includes('jornal-fds'), 'Segunda não');
  assert.ok(!nomes('2026-12-07T10:50:00Z').includes('jornal-pregao'), 'v1627: Jornal do Pregão antigo saiu da agenda');
  assert.ok(!nomes('2026-12-07T11:10:00Z').includes('jornal-pregao-retentativa'));
  assert.equal(JOBS_EXTRA_V1298.length, 2);
  const fds = JOBS_EXTRA_V1298.find((j) => j.name === 'jornal-fds');
  assert.deepEqual(fds.body, { acao: 'jornal_agendado', fds: true });
  const rc = fs.readFileSync('supabase/functions/rotina-cron/index.ts', 'utf8');
  assert.match(rc, /b\.acao === 'jornal_agendado'\) \{ if\(!util&&b\.fds!==true\)/);
  assert.match(rc, /b\.acao === 'jornal_mesa'/);
  const an = fs.readFileSync('supabase/functions/analise/index.ts', 'utf8');
  assert.match(an, /"fds" = edição de fim de semana, focada EXCLUSIVAMENTE na semana que vem/);
  assert.match(an, /if \(E\.ed === 'fds'\) pedido \+= FDS_PEDIDO;/);
  const w = fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs', 'utf8');
  assert.match(w, /if\(enviosDevidos\(e\.scheduledTime\)\.length\)o\.waitUntil\(cronTelegramJornal\(e\.scheduledTime,t,fetch,\(u\)=>Qs\.fetch\(new Request\('https:\/\/diario-trader\.interno'\+u\),t,o\)\)/);
});
