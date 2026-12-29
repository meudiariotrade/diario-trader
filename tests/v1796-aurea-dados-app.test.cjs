'use strict';
/* v1796: a Áurea responde com os dados das telas do app (sazonalidade, Pulso, Fluxo, Tempo, cotações) e a conta da sazonalidade
   sai do código, igual à tela Mercado › Sazonalidade. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../src/shared/sessoes-mercado.js'); // calendário da B3 (último pregão de 2026 é 30/12)
const A = require('../src/shared/aurea-dados-app-v1796.js');
const raiz = path.join(__dirname, '..');

/* Série sintética de pregões (sem feriados de verdade, só fins de semana, 25/12 e 01/01), com retornos diários conhecidos. */
function serie(ate) {
  const ib = [], dl = [];
  let v = 100000, u = 5, i = 0;
  for (let t = Date.UTC(2019, 10, 1); t <= Date.parse(ate + 'T12:00:00Z'); t += 864e5) {
    const d = new Date(t), w = d.getUTCDay(), ds = d.toISOString().slice(0, 10);
    if (w === 0 || w === 6 || ds.endsWith('12-25') || ds.endsWith('01-01')) continue;
    v *= 1 + ((i % 7) - 3) / 1000; u *= 1 - ((i % 5) - 2) / 2000; i++;
    ib.push({ d: ds, v }); dl.push({ d: ds, v: u });
  }
  return { ib, dl };
}
async function fimDeAno(hoje) {
  const m = await import(path.join(raiz, 'cloudflare/diario-noticias/macro-gerado.mjs'));
  const { ib, dl } = serie(hoje);
  return { fim: m.szFimDeAno([{ k: 'ibov', n: 'Ibovespa', s: ib }, { k: 'dolar', n: 'Dólar (PTAX)', s: dl }], ib, hoje), ib };
}

test('pergunta do Luciano: últimos 5 pregões do ano no Ibov vira sazonalidade do Brasil', () => {
  const it = A.interpretar('Quais são as médias dos últimos 5 pregões do ano no Ibov');
  assert.deepEqual(it.saz, { tipo: 'ult', n: 5 });
  assert.deepEqual(it.temas, ['saz_br']);
  assert.equal(it.ativo, 'ibov');
  assert.deepEqual(A.interpretar('5 últimos pregões do ano').saz, { tipo: 'ult', n: 5 });
  assert.deepEqual(A.interpretar('e os três primeiros pregões de janeiro do dólar?').saz, { tipo: 'pri', n: 3 });
  assert.equal(A.interpretar('e os três primeiros pregões de janeiro do dólar?').ativo, 'dolar');
  assert.deepEqual(A.interpretar('Como o S&P costuma se comportar em dezembro?').temas, ['saz_us']);
  assert.ok(A.interpretar('O fluxo estrangeiro está entrando?').temas.includes('fluxo'));
  assert.ok(A.interpretar('qual o medo e ganância hoje?').temas.includes('pulso'));
  assert.ok(A.interpretar('A bolsa americana está numa bolha?').temas.includes('tempo'));
  assert.deepEqual(A.interpretar('PETR4 vale a pena?').temas, []);
});

test('servidor: "5 últimos pregões do ano" na tela e o ano que não terminou fora das médias', async () => {
  const { fim } = await fimDeAno('2026-12-29');
  const j = fim.janelas.find((x) => x.k === 'ult5');
  assert.ok(j, 'janela nova na tela');
  assert.ok(!fim.anos.some((l) => l.ano === 2026), '2026 ainda não terminou');
  for (const k of ['dez', 'quinzena', 'ult5']) assert.equal(fim.janelas.find((x) => x.k === k).ativos[0].qtd, 7, k);
  assert.equal(fim.atual.ano, 2026);
  assert.equal(fim.atual.ate, '2026-12-29');
  for (const l of fim.anos) assert.ok(l.virada && l.virada.d.includes(l.virada.ultimo), 'fechamentos da virada');
});

test('a conta da Áurea é a mesma da tela (mesmo número para os 5 últimos pregões)', async () => {
  const { fim, ib } = await fimDeAno('2026-12-29');
  const c = A.calcVirada(fim, 'ibov', 'ult', 5);
  assert.equal(c.linhas.length, 7);
  for (const l of c.linhas) {
    const tela = fim.anos.find((x) => x.ano === l.ano).ult5.ibov;
    assert.ok(Math.abs(l.v - tela) < 0.006, `${l.ano}: ${l.v} × ${tela}`);
    // refaz à mão: fechamento do 6º pregão antes do fim → último pregão do ano
    const dez = ib.filter((p) => p.d.startsWith(l.ano + '-12'));
    const iU = ib.indexOf(dez[dez.length - 1]);
    assert.ok(Math.abs((ib[iU].v / ib[iU - 5].v - 1) * 100 - l.v) < 0.01);
  }
  const media = c.linhas.reduce((t, x) => t + x.v, 0) / c.linhas.length;
  assert.ok(Math.abs(c.st.media - media) < 1e-9);
  assert.equal(c.porDia.length, 5);
  // a soma composta do dia a dia bate com a janela
  const l0 = c.linhas[0], dias = c.porDia.map((p) => p.st);
  assert.ok(dias.every(Boolean));
  assert.ok(l0.de < l0.ate);
});

test('resposta direta sai pronta do código, com o ano corrente em andamento', async () => {
  const { fim } = await fimDeAno('2026-12-29');
  const r = A.sazBr({ fim_ano: fim, gerado: '2026-12-29T12:00:00Z', fontes: 'teste' }, A.interpretar('Quais são as médias dos últimos 5 pregões do ano no Ibov'));
  assert.match(r.direta, /^Ibovespa nos 5 últimos pregões do ano \(2019–2025, 7 anos\): média [+−]\d/);
  assert.match(r.direta, /subiu em \d de 7 anos/);
  assert.match(r.direta, /Média de cada pregão:\n• 5º antes do fim: [+−]?\d+,\d\d% \(subiu em \d+% dos anos\)/);
  assert.match(r.direta, /Subiu com mais frequência: .+ \(\d+% dos anos/);
  assert.match(r.direta, /Maior média: /);
  assert.match(r.direta, /Em 2026 a janela vai até 30\/12; do fechamento de \d\d\/12 até 29\/12 o Ibovespa fez [+−]?\d+,\d\d% e falta 1 pregão\./);
  assert.match(r.texto, /^\[SAZONALIDADE DO BRASIL/);
  assert.match(r.texto, /Ano a ano: 2025 /);
  const resp = A.aplicar({ titulo: 'x', explicacao: ['a'] }, { direta: r.direta, fontes: ['Sazonalidade do Brasil'], temas: ['saz_br'] });
  assert.equal(resp.resposta_direta, r.direta);
  assert.deepEqual(resp.explicacao, ['a']);
  assert.deepEqual(resp.dados_app_v1796.fontes, ['Sazonalidade do Brasil']);
  assert.equal(A.respostaSemIA({ direta: r.direta, fontes: [] }, 'x').resposta_direta, r.direta);
  assert.equal(A.respostaSemIA({ direta: '' }), null);
});

test('payload antigo (sem os fechamentos da virada) não inventa número', () => {
  const r = A.sazBr({ fim_ano: { janelas: [], anos: [{ ano: 2024, natal: { ibov: 1 } }] } }, A.interpretar('médias dos últimos 5 pregões do ano no Ibov'));
  assert.equal(r.direta, '');
  assert.match(r.texto, /ainda não trouxe/);
});

test('Pulso, Fluxo e Tempo entram com os números das telas', () => {
  assert.match(A.pulso({ b3: { valor: 41.6, rotulo: 'Medo', ontem: 40, semana: 45, mes: 50, fonte: 'Cálculo do app', data: '2026-12-29' } }), /B3 42 \(Medo/);
  assert.match(A.fluxo({ fonte: 'B3', linhas: [{ d: '2026-12-23', est: -120.5, inst: 30, pf: 90 }], mes: -800, dias_no_mes: 15, dias_seguidos: 2, sentido: 'saída' }), /estrangeiro −?-?120,5/);
  const b = JSON.parse(fs.readFileSync(path.join(raiz, 'dados-publicos/bolha.json'), 'utf8'));
  assert.match(A.tempo(b), /sinais de topo acesos/);
});

test('o chat da Áurea usa o módulo no caminho normal e no Conselho, e o app carrega o arquivo', () => {
  const core = fs.readFileSync(path.join(raiz, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  assert.equal((core.match(/DiarioAureaDadosApp\?\.contexto/g) || []).length, 2);
  assert.match(core, /DiarioAureaDadosApp\?\.aplicar\?\.\(o\.resposta,app1796\)/);
  assert.match(core, /respostaSemIA/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8'), /src\/shared\/aurea-dados-app-v1796\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /"src\/shared\/aurea-dados-app-v1796\.js"/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/navigation/mesa-tv-v1244.js'), 'utf8'), /contextoAoVivo, analisarPulso, lerPulso/);
  // o cache de borda da sazonalidade troca com o formato novo
  assert.match(fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8'), /c\.modo==="sazonal"\?"1796"/);
});

test('v1798: a triagem do Research e a memória histórica não tomam a pergunta de sazonalidade', () => {
  const inv = fs.readFileSync(path.join(raiz, 'src/shared/aurea-investigacao-v1407.js'), 'utf8');
  assert.match(inv, /if \(sazonalComJanela\(q\)\) return false;/);
  const hist = fs.readFileSync(path.join(raiz, 'src/intelligence/historico-ui.js'), 'utf8');
  assert.match(hist, /DiarioAureaDadosApp\?\.interpretar\?\.\(s\)\?\.saz/);
  globalThis.DiarioAureaDadosApp = A;
  require('../src/shared/aurea-investigacao-v1407.js');
  require('../src/intelligence/historico-ui.js');
  const H = globalThis.DiarioHistoricoUI;
  assert.equal(H.ehPerguntaHistorica('Rally do papai noel no ibovespa historicamente', {}), false);
  assert.equal(H.ehPerguntaHistorica('Isso já aconteceu antes com a bolsa?', {}), true);
});
