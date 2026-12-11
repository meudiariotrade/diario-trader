// v1451 — Jornal do Pregão 2.0: validação editorial, leitura econômica, Cérebro e Telegram.
// Caso de regressão: edição de 11/12/2026 (estrutura do plano B da Mesa TV, com os seis problemas relatados).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const J = require('../src/intelligence/jornal-editorial.js');

function edicao1112() {
  return {
    dia: '2026-12-11', edicao: 'manha', nome: 'Edição da manhã · ao vivo', gerado: '2026-12-11T10:30:00.000Z', fonte_cloudflare: true,
    cotacoes: [{ k: 'BZ=F', n: 'Brent', px: 72.4, d1: null }, { k: 'USDBRL', n: 'Dólar', px: 5.41, d1: -0.62 }],
    manchete: { editoria: 'Contas públicas', titulo: 'Haddad se reúne com Fachin para discutir precatórios', texto: 'O ministro da Fazenda se reuniu nesta quinta com o presidente do Senado, Davi Alcolumbre, para tratar da pauta de votações do fim do ano.', por_que_importa: '', fonte: 'Valor', publicado_em: '2026-12-11T09:00:00Z' },
    em_poucas_linhas: ['JP JGB 10 anos: (proj. 1,9%)', 'US Pedidos de seguro-desemprego: 224 mil (proj. 220 mil)', 'JP JGB 30 anos:'],
    materias: [
      { editoria: 'Câmbio', titulo: 'Dólar sobe com expectativa de que o Fed adie cortes', texto: 'O dólar sobe frente ao real. Investidores avaliam que o Fed vai adiar cortes de juros diante da inflação persistente.', fonte: 'InfoMoney', publicado_em: '2026-12-11T08:40:00Z' },
      { editoria: 'Juros e política monetária', titulo: 'Mercado aposta em corte do Fed em janeiro', texto: 'Operadores ampliam apostas em corte de juros pelo Fed em janeiro. O dólar recua no exterior e o real ganha força.', fonte: 'Reuters', publicado_em: '2026-12-11T08:10:00Z' },
      { editoria: 'Commodities', titulo: 'Oil prices slip as traders weigh Fed rate cut bets', texto: 'O petróleo Brent é negociado a US$ 72,40 por barril nesta manhã.', fonte: 'Reuters', publicado_em: '2026-12-11T07:00:00Z', fontes: [{ nome: 'Reuters', titulo: 'Oil prices slip as traders weigh Fed rate cut bets' }, { nome: 'Valor', titulo: 'Petróleo recua com apostas em corte de juros nos EUA' }] },
      { editoria: 'Empresas', titulo: 'Fusão no setor elétrico deve impactar o Ibovespa', texto: 'A operação anunciada ontem deve impactar o Ibovespa e o dólar nos próximos dias.', fonte: 'Estadão', publicado_em: '2026-12-11T06:00:00Z' },
      { editoria: 'Empresas', titulo: 'Fusão no setor elétrico deve impactar o Ibovespa hoje', texto: 'Mesma notícia de outra fonte, repetida.', fonte: 'Folha', publicado_em: '2026-12-11T06:10:00Z' },
      { editoria: 'Empresas', titulo: 'Notícia sem texto próprio', texto: 'Notícia sem texto próprio' },
    ],
    agenda: [{ quando: '10:30', evento: 'US · Pedidos de seguro-desemprego — 224 mil', por_que: 'Projeção 220 mil' }],
  };
}
const semDados = { cotacao: () => null, agora: Date.parse('2026-12-11T11:00:00Z') };

test('11/12: contradição sobre a direção do dólar e sobre o Fed, com as fontes das duas', () => {
  const v = J.validar(edicao1112(), semDados);
  const dol = v.contradicoes.find((c) => c.tema === 'Direção do dólar');
  assert.ok(dol, 'deveria apontar a divergência do dólar');
  assert.match(dol.a.fonte + dol.b.fonte, /InfoMoney/);
  assert.match(dol.a.fonte + dol.b.fonte, /Reuters/);
  const fed = v.contradicoes.find((c) => c.tema === 'Expectativa para o Fed');
  assert.ok(fed, 'deveria apontar a divergência sobre o Fed');
  assert.equal(v.status, 'com_pendencias');
  assert.equal(v.bloqueiaAuto, true);
});

test('11/12: manchete da reunião com Fachin não bate com o texto', () => {
  const v = J.validar(edicao1112(), semDados);
  const p = v.pendencias.find((x) => x.tipo === 'manchete_texto' && x.onde === 'manchete');
  assert.ok(p);
  assert.match(p.texto, /Fachin/);
});

test('11/12: campo do JGB incompleto vira "dado indisponível" sem inventar valor', () => {
  assert.equal(J.campoIncompleto('JP JGB 10 anos: (proj. 1,9%)'), true);
  assert.equal(J.campoIncompleto('JP JGB 30 anos:'), true);
  assert.equal(J.campoIncompleto('US Pedidos de seguro-desemprego: 224 mil (proj. 220 mil)'), false);
  const a = J.aplicar(edicao1112(), semDados);
  assert.deepEqual(a.em_poucas_linhas, ['JP JGB 10 anos: dado indisponível', 'US Pedidos de seguro-desemprego: 224 mil (proj. 220 mil)', 'JP JGB 30 anos: dado indisponível']);
  assert.ok(!/1,9/.test(a.em_poucas_linhas[0]));
});

test('11/12: petróleo com preço e sem variação é apontado; cotação sem variação fica marcada', () => {
  const v = J.validar(edicao1112(), semDados);
  assert.ok(v.pendencias.some((p) => p.tipo === 'preco_sem_variacao'));
  assert.ok(v.pendencias.some((p) => p.tipo === 'cotacao_sem_variacao' && /Brent/.test(p.texto)));
  const a = J.aplicar(edicao1112(), semDados);
  assert.equal(a.cotacoes[0].variacao_indisponivel, true);
  assert.equal(a.cotacoes[0].d1, null);
});

test('11/12: ligação com Ibovespa e dólar sem mecanismo é apontada e fica "indeterminada"', () => {
  const v = J.validar(edicao1112(), semDados);
  assert.ok(v.pendencias.some((p) => p.tipo === 'vinculo_sem_mecanismo'));
  const f = J.fichaEconomica({ titulo: 'Fusão no setor elétrico', texto: 'A operação deve impactar o Ibovespa.' });
  assert.equal(f.ativos[0].impacto, 'indeterminado');
  assert.match(f.mecanismo, /não identificou/);
});

test('11/12: manchete em inglês passa ao português de outra fonte e guarda o original', () => {
  assert.equal(J.ehIngles('Oil prices slip as traders weigh Fed rate cut bets'), true);
  assert.equal(J.ehIngles('Petróleo recua com apostas em corte de juros nos EUA'), false);
  const a = J.aplicar(edicao1112(), semDados);
  const m = [a.manchete, ...a.materias].find((x) => x.titulo_original === 'Oil prices slip as traders weigh Fed rate cut bets');
  assert.ok(m);
  assert.equal(m.titulo, 'Petróleo recua com apostas em corte de juros nos EUA');
});

test('aplicar: tira repetidas e matérias sem texto, ordena por prioridade e não muda a original', () => {
  const ed = edicao1112();
  const antes = JSON.stringify(ed);
  const a = J.aplicar(ed, semDados);
  assert.equal(JSON.stringify(ed), antes, 'a edição original não pode mudar');
  assert.equal(a.materias.filter((m) => /Fusão no setor elétrico/.test(m.titulo)).length, 1);
  assert.ok(!a.materias.some((m) => m.titulo === 'Notícia sem texto próprio'));
  assert.ok(a._editorial.duplicadas >= 2);
  const ordem = { 'Crítica': 0, Alta: 1, Moderada: 2, Baixa: 3 };
  for (let i = 1; i < a.materias.length; i++) assert.ok(ordem[a.materias[i - 1].relevancia.nivel] <= ordem[a.materias[i].relevancia.nivel]);
  assert.equal(J.aplicar(a), a, 'aplicar de novo não refaz o trabalho');
  assert.ok(a.manchete.ficha && a.manchete.fonte_exibida === 'Valor');
});

test('confronto com os dados: notícia diz que o dólar sobe e os dados do app mostram queda', () => {
  const ed = { dia: '2026-12-11', edicao: 'manha', manchete: { titulo: 'Dólar sobe forte com tensão fiscal', texto: 'O dólar sobe frente ao real com a tensão fiscal.', fonte: 'Folha' }, materias: [] };
  const v = J.validar(ed, { cotacao: (k) => (k === 'BRL=X' ? { k, px: 5.4, d1: -0.8, fonte: 'TradingView', em: '2026-12-11T12:00:00Z' } : null) });
  const c = v.contradicoes.find((x) => x.tema === 'Notícia x dados: dólar');
  assert.ok(c);
  assert.match(c.b.diz, /-0,80%/);
  assert.match(c.conclusao, /não dá para concluir/);
});

test('edição limpa fica aprovada; pendência leve não bloqueia o envio automático', () => {
  const ed = { dia: '2026-12-11', edicao: 'manha', gerado: '2026-12-11T10:00:00Z', manchete: { titulo: 'Copom mantém a Selic em 15%', texto: 'O Copom manteve a Selic em 15% ao ano, como esperado pelo mercado. A decisão foi unânime.', por_que_importa: 'A Selic define o custo do crédito.', fonte: 'Banco Central', publicado_em: '2026-12-10T21:30:00Z' }, materias: [], em_poucas_linhas: [], cotacoes: [{ k: 'X', n: 'Minério', px: 100, d1: null }] };
  const v = J.validar(ed, semDados);
  assert.equal(v.status, 'aprovada');
  assert.equal(v.bloqueiaAuto, false);
  assert.ok(v.pendencias.some((p) => p.gravidade === 'baixa'));
});

test('prioridade e leitura econômica: Copom é crítica e liga DI e dólar com mecanismo', () => {
  const m = { titulo: 'Copom mantém a Selic em 15%', texto: 'O Copom manteve a Selic.', fonte: 'Banco Central', publicado_em: new Date().toISOString(), n_fontes: 3 };
  const r = J.relevancia(m);
  assert.equal(r.nivel, 'Crítica');
  const f = J.fichaEconomica(m);
  assert.ok(f.ativos.some((a) => a.ativo === 'DI futuro' && a.impacto === 'direto'));
  assert.ok(f.ativos.every((a) => a.canal));
  assert.equal(f.origem, 'interpretacao_app');
  assert.equal(f.cenarios.length, 3);
});

test('resumo do Telegram traz manchete, seções, agenda e riscos', () => {
  const r = J.resumoTelegram(edicao1112());
  assert.ok(r.manchete.titulo);
  assert.ok(Array.isArray(r.economia) && Array.isArray(r.empresas) && Array.isArray(r.internacional));
  assert.equal(r.agenda[0].quando, '10:30');
  assert.ok(r.riscos.some((x) => /dólar/i.test(x)));
});

test('envio automático recusa edição com pendências antes de chamar a rede', async () => {
  let chamou = false;
  const r = await J.enviar(edicao1112(), { modo: 'resumo', origem: 'auto', fetchFn: async () => { chamou = true; return { json: async () => ({ ok: true }) }; } });
  assert.equal(r.ok, false);
  assert.equal(r.motivo, 'bloqueado_validacao');
  assert.equal(chamou, false);
});

test('envio manual do resumo vai à rota do Jornal sem token no corpo', async () => {
  let pedido;
  const r = await J.enviar(edicao1112(), { modo: 'resumo', origem: 'manual', fetchFn: async (url, o) => { pedido = { url, corpo: JSON.parse(o.body) }; return { json: async () => ({ ok: true, enviados: ['resumo'] }) }; } });
  assert.equal(r.ok, true);
  assert.match(pedido.url, /\/v1\/telegram\/jornal\/enviar$/);
  assert.equal(pedido.corpo.edicao.id, 'jr-2026-12-11-manha');
  assert.equal(pedido.corpo.validacao.status, 'com_pendencias');
  assert.ok(!/token|chat_id/i.test(JSON.stringify(pedido.corpo)));
});

test('módulo registrado no app e no service worker; host do Jornal exposto', () => {
  const idx = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
  assert.match(idx, /src\/intelligence\/jornal-editorial\.js\?v=__APP_VERSION__/);
  const sw = fs.readFileSync(path.join(root, 'src/service-worker.js'), 'utf8');
  assert.match(sw, /"src\/intelligence\/jornal-editorial\.js"/);
  const core = fs.readFileSync(path.join(root, 'src/domains/core/15-jornal-e-agenda.js'), 'utf8');
  assert.match(core, /window\.DiarioJornalHost = Object\.freeze/);
  assert.match(core, /DiarioJornalEditorial\.aplicar/);
  assert.ok(!/TELEGRAM_BOT_TOKEN|api\.telegram\.org/.test(fs.readFileSync(path.join(root, 'src/intelligence/jornal-editorial.js'), 'utf8')), 'nenhum token ou chamada direta ao Telegram no aparelho');
});

/* ---------- Worker ---------- */
function kvFake() { const m = new Map(); return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } }; }
const E = (body, req, env, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const env0 = () => ({ TELEGRAM_BOT_TOKEN: '123456:SEGREDO-abc', TELEGRAM_CHAT_ID: '987654321', NEWS_CACHE: kvFake() });
const corpo = (extra = {}) => ({ edicao: { id: 'jr-2026-12-11-manha', dia: '2026-12-11', periodo: 'manha' }, modo: 'resumo', origem: 'manual', validacao: { status: 'aprovada', pendencias: 0 }, resumo: { manchete: { titulo: 'Copom mantém a Selic', porque: 'Custo do crédito.' }, agenda: [{ quando: '10:30', evento: 'IPCA' }], riscos: ['Risco <teste>'] }, ...extra });
const req = (b, p = '/v1/telegram/jornal/enviar', m = 'POST') => new Request('https://x.dev' + p, m === 'POST' ? { method: 'POST', body: JSON.stringify(b), headers: { 'Content-Type': 'application/json' } } : { method: m });
function tgFake(respostas) {
  const chamadas = [];
  const fn = async (url, o) => {
    chamadas.push({ url, o });
    const r = respostas.length ? respostas.shift() : { status: 200, body: { ok: true, result: { message_id: 1 } } };
    if (r === 'rede') throw new Error('fetch failed para https://api.telegram.org/bot123456:SEGREDO-abc/sendMessage');
    return new Response(JSON.stringify(r.body), { status: r.status });
  };
  return { fn, chamadas };
}
const dormir = async () => {};

test('worker: envia o resumo, registra histórico e não repete o mesmo envio', async () => {
  const { telegramJornalRotaV1451 } = await import('../cloudflare/diario-noticias/telegram-jornal-v1451.mjs');
  const env = env0(); const t = tgFake([]);
  const r1 = await (await telegramJornalRotaV1451(req(corpo()), env, E, { fetchFn: t.fn, dormir })).json();
  assert.equal(r1.ok, true); assert.deepEqual(r1.enviados, ['resumo']);
  const msg = JSON.parse(t.chamadas[0].o.body);
  assert.equal(msg.parse_mode, 'HTML'); assert.match(msg.text, /Principal notícia/); assert.match(msg.text, /Risco &lt;teste&gt;/);
  const r2 = await (await telegramJornalRotaV1451(req(corpo()), env, E, { fetchFn: t.fn, dormir })).json();
  assert.equal(r2.ok, true); assert.equal(r2.duplicado, true); assert.equal(t.chamadas.length, 1, 'não pode reenviar');
  const h = await (await telegramJornalRotaV1451(req(null, '/v1/telegram/jornal/historico', 'GET'), env, E, { fetchFn: t.fn, dormir })).json();
  assert.equal(h.envios.length, 2);
  assert.ok(!/SEGREDO|987654321/.test(JSON.stringify(h)), 'histórico sem token nem id do chat');
});

test('worker: Telegram fora do ar → falha registrada, edição preservada e reenvio só do que faltou', async () => {
  const { telegramJornalRotaV1451 } = await import('../cloudflare/diario-noticias/telegram-jornal-v1451.mjs');
  const env = env0();
  const pdf = Buffer.from('%PDF-1.4 ' + 'x'.repeat(200)).toString('base64');
  const t1 = tgFake([{ status: 200, body: { ok: true, result: {} } }, 'rede', 'rede', 'rede']);
  const r1 = await (await telegramJornalRotaV1451(req(corpo({ modo: 'completo', pdfBase64: pdf })), env, E, { fetchFn: t1.fn, dormir })).json();
  assert.equal(r1.ok, false); assert.deepEqual(r1.enviados, ['resumo']); assert.equal(t1.chamadas.length, 4, '1 resumo + 3 tentativas do PDF');
  assert.ok(!/SEGREDO/.test(JSON.stringify(r1)), 'erro não expõe o token');
  const t2 = tgFake([]);
  const r2 = await (await telegramJornalRotaV1451(req(corpo({ modo: 'completo', pdfBase64: pdf })), env, E, { fetchFn: t2.fn, dormir })).json();
  assert.equal(r2.ok, true); assert.deepEqual(r2.enviados, ['pdf']); assert.deepEqual(r2.ja_enviados, ['resumo']);
  assert.equal(t2.chamadas.length, 1); assert.match(t2.chamadas[0].url, /sendDocument$/);
});

test('worker: 429 e 500 são tentados de novo; 400 não', async () => {
  const { chamarTelegram } = await import('../cloudflare/diario-noticias/telegram-jornal-v1451.mjs');
  const t = tgFake([{ status: 429, body: { ok: false, parameters: { retry_after: 1 } } }, { status: 500, body: { ok: false } }, { status: 200, body: { ok: true, result: {} } }]);
  const r = await chamarTelegram('tok', 'sendMessage', { a: 1 }, { fetchFn: t.fn, dormir });
  assert.equal(r.ok, true); assert.equal(r.tentativas, 3);
  const t2 = tgFake([{ status: 400, body: { ok: false, description: 'Bad Request' } }]);
  const r2 = await chamarTelegram('tok', 'sendMessage', { a: 1 }, { fetchFn: t2.fn, dormir });
  assert.equal(r2.ok, false); assert.equal(t2.chamadas.length, 1);
});

test('worker: automático sem aprovação é recusado sem chamar o Telegram', async () => {
  const { telegramJornalRotaV1451 } = await import('../cloudflare/diario-noticias/telegram-jornal-v1451.mjs');
  const env = env0(); const t = tgFake([]);
  const r = await (await telegramJornalRotaV1451(req(corpo({ origem: 'auto', validacao: { status: 'com_pendencias', pendencias: 3 } })), env, E, { fetchFn: t.fn, dormir })).json();
  assert.equal(r.ok, false); assert.equal(r.motivo, 'bloqueado_validacao'); assert.equal(t.chamadas.length, 0);
  const r2 = await (await telegramJornalRotaV1451(req(corpo({ origem: 'auto' })), env, E, { fetchFn: t.fn, dormir })).json();
  assert.equal(r2.ok, true);
});

test('worker: sem segredos responde não configurado; status mostra só o tipo do chat', async () => {
  const { telegramJornalRotaV1451 } = await import('../cloudflare/diario-noticias/telegram-jornal-v1451.mjs');
  const r = await (await telegramJornalRotaV1451(req(corpo()), { NEWS_CACHE: kvFake() }, E, { fetchFn: tgFake([]).fn, dormir })).json();
  assert.equal(r.motivo, 'telegram_nao_configurado');
  const t = tgFake([{ status: 200, body: { ok: true, result: { id: 987654321, type: 'private', first_name: 'X' } } }]);
  const s = await (await telegramJornalRotaV1451(req(null, '/v1/telegram/jornal/status', 'GET'), env0(), E, { fetchFn: t.fn, dormir })).json();
  assert.deepEqual(s, { ok: true, configurado: true, tipo_chat: 'private' });
});

test('worker: a rota antiga do Telegram encaminha /v1/telegram/jornal para o módulo novo', () => {
  const s = fs.readFileSync(path.join(root, 'cloudflare/diario-noticias/telegram-v1263.mjs'), 'utf8');
  assert.match(s, /import \{ telegramJornalRotaV1451 \} from '\.\/telegram-jornal-v1451\.mjs'/);
  assert.match(s, /path\.startsWith\('\/v1\/telegram\/jornal'\)\) return telegramJornalRotaV1451/);
});
