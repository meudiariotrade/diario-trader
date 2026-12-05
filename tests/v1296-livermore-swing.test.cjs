const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};
global.location = { hostname: 'localhost', search: '' };

const T = require('../src/analysis/research-teses-quant.js');
const root = path.join(__dirname, '..');

test('v1296: validarSetupManual aponta o erro de cada campo (compra e venda)', () => {
  const ok = T.validarSetupManual({ ticker: 'abev3', dir: 'buy', gatilho: 14.2, stop: 13.6, alvo1: 15.1, alvo2: 16 });
  assert.equal(ok.ok, true);
  assert.equal(ok.ticker, 'ABEV3');
  assert.equal(ok.rr, Number(((16 - 14.2) / 0.6).toFixed(2)));
  const ruim = T.validarSetupManual({ ticker: 'ABEV3', dir: 'buy', gatilho: 14.2, stop: 14.5, alvo1: 14, alvo2: 13 });
  assert.equal(ruim.ok, false);
  assert.match(ruim.erros.stop, /abaixo do gatilho/);
  assert.match(ruim.erros.alvo1, /acima do gatilho/);
  const venda = T.validarSetupManual({ ticker: 'ABEV3', dir: 'sell', gatilho: 14, stop: 13.5, alvo1: 15 });
  assert.match(venda.erros.stop, /acima do gatilho/);
  assert.match(venda.erros.alvo1, /abaixo do gatilho/);
  assert.ok(T.validarSetupManual({}).erros.ticker);
});

test('v1296: adicionarSetupManual guarda, troca o setup repetido e remove', () => {
  localStorage.clear();
  const a = T.adicionarSetupManual({ ticker: 'ABEV3', dir: 'buy', gatilho: 14.2, stop: 13.6, alvo1: 15.1 });
  assert.equal(a.ok, true);
  assert.equal(a.item.market, 'BR');
  assert.equal(a.item.status, 'aguardando');
  T.adicionarSetupManual({ ticker: 'ABEV3', dir: 'buy', gatilho: 14.3, stop: 13.6, alvo1: 15.1 });
  const lista = T.setupsManuais();
  assert.equal(lista.length, 1, 'Mesmo ativo e direção substitui');
  assert.equal(lista[0].gatilho, 14.3);
  assert.equal(T.removerSetupManual(lista[0].id), true);
  assert.equal(T.setupsManuais().length, 0);
});

test('v1296: processarSetupsManuais aguarda, espera o OBV, invalida no stop e abre no rompimento', () => {
  localStorage.clear();
  T.adicionarSetupManual({ ticker: 'ABEV3', dir: 'buy', gatilho: 14.2, stop: 13.6, alvo1: 15.1, alvo2: 16 });
  assert.equal(T.processarSetupsManuais('BR', new Map([['ABEV3', 14.0]]), true), 0, 'Abaixo do gatilho não entra');
  assert.equal(T.processarSetupsManuais('BR', new Map([['ABEV3', 14.25]]), false), 0, 'Fora da janela de execução não entra');
  assert.equal(T.processarSetupsManuais('BR', new Map([['ABEV3', 14.25]]), true), 1, 'Rompeu o gatilho: entra');
  const tec = JSON.parse(localStorage.getItem('diario-teses-auto-tec-v1083'))[0];
  assert.equal(tec.ticker, 'ABEV3');
  assert.equal(tec.originais.entrada, 14.2);
  assert.equal(tec.originais.stop, 13.6);
  assert.equal(T.setupsManuais().length, 0, 'Setup executado sai da lista');

  localStorage.clear();
  T.adicionarSetupManual({ ticker: 'ITUB4', dir: 'buy', gatilho: 30, stop: 29, alvo1: 32, exigeObv: true, obv: { compra: false, venda: false } });
  assert.equal(T.processarSetupsManuais('BR', new Map([['ITUB4', 30.1]]), true), 0);
  assert.equal(T.setupsManuais()[0].status, 'aguardando_obv', 'Sem confirmação do OBV fica esperando');

  T.adicionarSetupManual({ ticker: 'VALE3', dir: 'buy', gatilho: 60, stop: 58, alvo1: 64 });
  T.processarSetupsManuais('BR', new Map([['VALE3', 57.9]]), true);
  assert.equal(T.setupsManuais().some((o) => o.ticker === 'VALE3'), false, 'Perdeu o stop antes do gatilho: invalidado');

  T.adicionarSetupManual({ ticker: 'PETR4', dir: 'buy', gatilho: 38, stop: 37, alvo1: 40 });
  T.processarSetupsManuais('BR', new Map([['PETR4', 40.5]]), true);
  assert.equal(T.setupsManuais().some((o) => o.ticker === 'PETR4'), false, 'Passou do alvo 1 sem entrada: descartado');
});

test('v1296: esticamentoMedias usa o percentil do próprio ativo e o afastamento de 5% da MM20', () => {
  const lat = Array.from({ length: 260 }, (_, i) => 20 + Math.sin(i / 4) * 0.3);
  const neutro = T.esticamentoMedias(lat);
  assert.equal(neutro.esticado, null);
  assert.match(neutro.texto, /Sem esticamento extremo/);
  const alta = lat.concat([21, 22, 23, 24.5]);
  const e = T.esticamentoMedias(alta);
  assert.equal(e.esticado, 'acima');
  assert.ok(e.mm20.percentil >= 90);
  assert.match(e.texto, /percentil \d+ em \d+ pregões/);
  const queda = lat.concat([19, 18, 17, 16]);
  assert.equal(T.esticamentoMedias(queda).esticado, 'abaixo');
  assert.equal(T.esticamentoMedias([1, 2, 3]), null, 'Amostra curta não gera leitura');
});

test('v1296: obvConfirmacao confirma compra com volume nas altas', () => {
  const cs = Array.from({ length: 40 }, (_, i) => ({ c: 10 + i * 0.1, v: 1000 }));
  const o = T.obvConfirmacao(cs);
  assert.equal(o.compra, true);
  assert.equal(o.venda, false);
  assert.equal(T.obvConfirmacao(cs.slice(0, 10)), null);
});

test('v1296: pesquisa (Conselho técnico) calcula o esticamento e o motor respeita a premissa', async () => {
  const est = await import(path.join(root, 'supabase/functions/pesquisa/estrutura.ts'));
  const lat = Array.from({ length: 260 }, (_, i) => 20 + Math.sin(i / 4) * 0.3).concat([21, 22, 23, 24.5]);
  const m = lat.map((c, i) => [i * 86400000, c, c * 1.01, c * 0.99, c, 1000]);
  const r = est.esticamentoMedias(m);
  assert.equal(r.esticado, 'acima');
  const motor = fs.readFileSync(path.join(root, 'supabase/functions/pesquisa/motor.ts'), 'utf8');
  assert.match(motor, /esticado acima/);
  const rel = fs.readFileSync(path.join(root, 'supabase/functions/pesquisa/relatorio.ts'), 'utf8');
  assert.match(rel, /Afastamento das médias/);
});

test('v1296: PDF tem a busca de candles e o Conselho tem o envio para o Swing', () => {
  const src = fs.readFileSync(path.join(root, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.match(src, /async function tgBuscarCandles\(tk,mkt\)/);
  const an = fs.readFileSync(path.join(root, 'src/analysis/analises.js'), 'utf8');
  assert.match(an, /function swingForm\(job\)/);
  assert.match(an, /Enviar para o Swing/);
  assert.match(an, /adicionarSetupManual/);
  const css = fs.readFileSync(path.join(root, 'analises.css'), 'utf8');
  assert.match(css, /\.an-swf-grid input\{font-size:16px\}/);
});

test('v1296: motor técnico recebe o afastamento das médias e obriga o aviso de esticado', async () => {
  const M = await import(path.join(root, 'cloudflare/diario-screeners/research-motores-v1292.mjs'));
  const lat = Array.from({ length: 260 }, (_, i) => 20 + Math.sin(i / 4) * 0.3).concat([21, 22, 23, 24.5]);
  const esticamento = T.esticamentoMedias(lat);
  const p = M.prepararMotor({ motor: 'tecnico', bruto: { categoria: 'swing', ticker: 'ABEV3', market: 'BR', dir: 'buy', entrada: 24.6, stop: 23.5, alvo1: 26.5, tecnico: { res20: 24.5, sup20: 20, volRel: 1.2, esticamento } }, ctx: {} });
  const pl = p.payload || p;
  assert.equal(pl.afastamento_medias.esticado, 'acima');
  assert.match(pl.alerta_esticado, /esticado acima/);
  const av = M.avisosObrigatorios('tecnico', pl);
  assert.ok(av.some((a) => a.chave === 'esticado'));
});
