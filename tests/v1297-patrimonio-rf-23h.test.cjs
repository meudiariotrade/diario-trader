const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};
global.location = { hostname: 'localhost', search: '' };
require('../src/shared/sessoes-mercado.js');
const T = require('../src/analysis/research-teses-quant.js');
const root = path.join(__dirname, '..');

test('v1297: patrimônio dividido entre as carteiras e capital de Swing/Opções vindo dele', () => {
  localStorage.clear();
  assert.equal(T.getCapitalOp().dePatrimonio, false);
  T.setPatrimonio('total', 100000);
  const pt = T.getPatrimonio();
  assert.equal(pt.somaAlocacao, 100);
  assert.ok(pt.inicio, 'Data de início gravada no primeiro valor');
  const d = T.divisaoPatrimonio(pt);
  assert.equal(d.ok, true);
  assert.equal(d.valores.rf, 20000);
  assert.equal(d.valores.tec, 10000);
  const cap = T.getCapitalOp();
  assert.equal(cap.dePatrimonio, true);
  assert.equal(cap.swing.capital, 10000);
  assert.equal(cap.opcoes.capital, 5000);
  T.setPatrimonio('alocacao.rf', 30);
  assert.equal(T.divisaoPatrimonio().ok, false, 'Soma 110% não vale');
  assert.equal(T.getCapitalOp().swing.capital, 20000, 'Sem divisão válida volta ao capital próprio da mesa');
});

test('v1297: IR regressivo e CDI acumulado pelos dias úteis', () => {
  assert.equal(T.aliquotaIrRf(100), 22.5);
  assert.equal(T.aliquotaIrRf(300), 20);
  assert.equal(T.aliquotaIrRf(700), 17.5);
  assert.equal(T.aliquotaIrRf(800), 15);
  const cdi = [[Date.UTC(2020, 0, 1) / 1000, 10]];
  const ac = T.acumularCdi(cdi, '2021-01-04', '2022-01-03', 100);
  assert.ok(ac.diasUteis >= 250 && ac.diasUteis <= 262, 'dias úteis ' + ac.diasUteis);
  assert.ok(Math.abs((ac.fator - 1) * 100 - 10 * ac.diasUteis / 252) < 0.6);
  assert.equal(T.acumularCdi(cdi, '2019-01-01', '2020-01-01'), null, 'Série que começa depois do início não inventa dado');
});

test('v1297: backtest da reserva desconta IR e custódia e mede ganho real pelo IPCA', () => {
  const cdi = [[Date.UTC(2015, 0, 1) / 1000, 12]];
  const ipca = Array.from({ length: 48 }, (_, i) => [Date.UTC(2023, i, 15) / 1000, 0.4]);
  const bt = T.backtestRendaFixa({ valor: 20000, janelaMeses: 36, produto: 'selic', pctCdi: 100, cdi, ipca, hojeIso: '2026-12-05' });
  assert.equal(bt.aliquotaIr, 15);
  assert.ok(bt.custodia > 0, 'Tesouro Selic paga custódia sobre o que passa de R$ 10 mil');
  assert.ok(bt.liquido < bt.bruto);
  assert.ok(Math.abs(bt.ir - (bt.bruto - 20000 - bt.custodia) * 0.15) < 0.05);
  assert.ok(bt.ipcaPct > 0 && bt.retornoRealPct < bt.retornoLiquidoPct);
  const lci = T.backtestRendaFixa({ valor: 20000, janelaMeses: 36, produto: 'lci', pctCdi: 90, cdi, ipca, hojeIso: '2026-12-05' });
  assert.equal(lci.ir, 0);
  assert.equal(lci.custodia, 0);
});

test('v1297: projeção com aporte em três cenários e premissas explícitas', () => {
  const p = T.projetarPatrimonio({ total: 100000, aporteMensal: 1000, anos: 10, alocacao: { rf: 20 }, cdiAnual: 12, taxaRfLiquida: 10.2, ipcaAnual: 4 });
  assert.equal(p.meses, 120);
  const [c, b, o] = p.cenarios;
  assert.ok(c.final < b.final && b.final < o.final);
  assert.equal(b.aportado, 220000);
  assert.ok(b.finalReal < b.final);
  assert.equal(b.pontos[0].equity, 100000);
});

test('v1297: telas do patrimônio e da Renda Fixa renderizam sem texto vazio', () => {
  localStorage.clear();
  T.setPatrimonio('total', 50000);
  T.setPatrimonio('rf.gastoMensal', 2000);
  const g = T.renderPatrimonioGeral();
  assert.match(g, /Patrimônio da mesa/);
  assert.match(g, /data-rtq-patr="alocacao\.rf"/);
  const rf = T.renderRendaFixa();
  assert.match(rf, /Renda Fixa · reserva de emergência/);
  assert.match(rf, /5,0 meses/);
  assert.match(rf, /role="progressbar"/);
});

test('v1297: bolsa americana 23/5 a partir de domingo 06/12/2026 21h ET', () => {
  const S = globalThis.DiarioSessoes;
  const at = (iso) => S.session('NASDAQ', Date.parse(iso));
  assert.equal(at('2026-12-07T01:30:00Z').state, 'fechado', 'Domingo 20h30 ET ainda fechado');
  const ov = at('2026-12-07T02:30:00Z');
  assert.equal(ov.state, 'overnight');
  assert.equal(ov.date, '2026-12-07', 'Overnight de domingo pertence ao pregão de segunda');
  assert.equal(ov.tradable, false);
  assert.equal(ov.negociando, true);
  assert.equal(ov.previousDate, '2026-12-04', 'Fechamento de referência continua sendo sexta');
  assert.equal(at('2026-12-07T08:00:00Z').state, 'overnight');
  assert.equal(at('2026-12-07T15:00:00Z').tradable, true);
  const pausa = at('2026-12-08T01:30:00Z');
  assert.equal(pausa.sessao, 'intervalo');
  assert.equal(pausa.state, 'post');
  assert.equal(at('2026-12-12T02:30:00Z').state, 'fechado', 'Sexta à noite não tem overnight');
  assert.equal(at('2026-12-25T02:30:00Z').state, 'fechado', 'Véspera de feriado não tem overnight');
  assert.equal(at('2026-12-01T02:30:00Z').state, 'fechado', 'Antes do início do 23/5');
});

test('v1297: selo mostra OVERNIGHT para preço recente fora do pregão regular', () => {
  const Selo = require('../src/shared/selo-dado-v1276.js');
  const agora = Date.parse('2026-12-07T02:30:00Z');
  const c = Selo.classificar({ px: 100, ts: agora - 60000, fonte: 'Teste', rt: true }, { ativo: 'AAPL', agora, sessao: globalThis.DiarioSessoes.session });
  assert.equal(c.rotulo, 'OVERNIGHT');
  const velho = Selo.classificar({ px: 100, ts: agora - 5 * 3600000, fonte: 'Teste' }, { ativo: 'AAPL', agora, sessao: globalThis.DiarioSessoes.session });
  assert.equal(velho.rotulo, 'FECHADO');
});

test('v1297: motor técnico recebe o OBV e nunca diz "JSON" ao leitor', async () => {
  const M = await import(path.join(root, 'cloudflare/diario-screeners/research-motores-v1292.mjs'));
  const cs = Array.from({ length: 40 }, (_, i) => ({ c: 10 + (i % 7 === 0 ? -0.2 : 0.1) * i / 10, v: 1000 + i }));
  const obv = T.obvConfirmacao(cs);
  assert.match(obv.texto, /OBV (acima|abaixo) da própria MM20/);
  const p = M.prepararMotor({ motor: 'tecnico', bruto: { ticker: 'ABEV3', market: 'BR', dir: 'buy', entrada: 15, stop: 14, alvo1: 17, tecnico: { obv: { ...obv, compra: false } } }, ctx: {} });
  const pl = p.payload || p;
  assert.equal(pl.obv.confirma_direcao, false);
  assert.match(pl.alerta_obv, /OBV não confirma a compra/);
  assert.ok(!pl.lacunas.includes('OBV'));
  assert.ok(M.avisosObrigatorios('tecnico', pl).some((a) => a.chave === 'obv'));
  assert.match(M.montarSystemPrompt('tecnico', pl), /Nunca escreva as palavras "JSON"/);
  const sem = M.prepararMotor({ motor: 'tecnico', bruto: { ticker: 'ABEV3', dir: 'buy', entrada: 15, stop: 14, alvo1: 17 }, ctx: { regime: { codigo: 'defensivo', rotulo: 'Defensivo' } } });
  const ps = sem.payload || sem;
  assert.ok(ps.lacunas.includes('OBV'));
  assert.match(ps.excecao_regime.justificativa, /não calculada para este ativo/);
});

test('v1690: LCI/LCA nova paga 5% de IR a partir de 2027; a emitida antes segue isenta (Lei 15.588/2026)', () => {
  const dias = []; for (let t = Date.UTC(2026, 11, 1); t <= Date.UTC(2028, 0, 20); t += 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) dias.push([d.toISOString().slice(0, 10), 0.05]); }
  const faz = (hojeIso) => T.backtestRendaFixa({ valor: 10000, janelaMeses: 12, produto: 'lci', pctCdi: 90, cdi: dias, ipca: [], hojeIso });
  assert.equal(faz('2027-12-15').aliquotaIr, 0, 'aplicada em 15/12/2026');
  assert.equal(faz('2028-01-15').aliquotaIr, 5, 'aplicada em 15/01/2027');
});
