#!/usr/bin/env node
/* v1703 — As regras do Brasil testadas mês a mês em vários anos, com o mesmo motor do teste da Carteira Mensal (v1695).
 * EUA não entra: a lista de hoje só tem quem sobreviveu e cresceu, e o teste sairia bonito por engano. Grava dados-publicos/backtest-modelo.json. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { baixarVarios } from './yahoo-mensal.mjs';
import { simular, cdiPorMes } from './backtest-nota-carteira.mjs';
const req = createRequire(import.meta.url), C = req('../src/shared/carteiras-modelo-v1703.js');
/** Veste a regra com a mesma roupa do motor da Carteira Mensal. */
export const comoMotor = (R, avaliar) => { let atual = []; return { avaliarQuantAcao: avaliar, rebalancearCarteiraMensal: (rows) => { const L = C.escolher(R, rows, atual); atual = L.map((x) => x.tk); return { posicoes: L.map((x) => ({ ticker: x.tk })) }; } }; };
async function main() {
  const ler = (f) => JSON.parse(fs.readFileSync(path.resolve('dados-publicos', f), 'utf8')), hist = ler('cvm-historico.json'), rf = ler('rf-series.json');
  const st = new Map(); globalThis.localStorage = { getItem: (k) => st.get(k) ?? null, setItem: (k, v) => st.set(k, String(v)), removeItem: (k) => st.delete(k) };
  const SI = (globalThis.DiarioScreenersInteligencia = req('../src/analysis/screeners-inteligencia.js')), motor = req('../src/analysis/research-teses-quant.js');
  const tks = [...new Set(Object.keys(hist.tickers).filter((t) => !/11$/.test(t)).concat('BOVA11'))], { dados } = await baixarVarios(tks); if (Object.keys(dados).length < 150 || !dados.BOVA11) { console.warn('AVISO: poucos preços; arquivo anterior mantido.'); return; }
  const cdiMes = cdiPorMes(rf.cdi), out = {}; let base = null;
  for (const R of C.REGRAS.filter((r) => r.mk === 'BR')) {
    const r = simular({ hist, px: dados, cdiMes, motor: comoMotor(R, motor.avaliarQuantAcao), nota: (x) => SI.diagnostics('BR', x, Date.now(), null)?.modelScore ?? null, guarda: (s) => { globalThis.DiarioMacroFiscal = { brasil: { selic_meta: { valor: s } } }; } });
    base = base || { periodo: r.periodo, custo_por_troca_pct: r.custo_por_troca_pct, ibovespa: r.ibovespa, media_das_acoes: r.media_das_acoes, cdi: r.cdi };
    out[R.id] = { ...r.carteira, t_media: r.carteira_contra_media.t, meses_acima_media: r.carteira_contra_media.meses_acima, giro: r.giro_mensal_pct, por_ano: r.por_ano.map((a) => [a.ano, a.cart, a.bova, a.uni]) }; console.log(R.id, JSON.stringify(out[R.id]));
  }
  console.log('base', JSON.stringify(base)); fs.writeFileSync(path.resolve('dados-publicos/backtest-modelo.json'), JSON.stringify({ versao: 1703, regras: C.REGRAS_VERSAO, gerado_em: new Date().toISOString(), ...base, carteiras: out, limites: ['Empresa que saiu da bolsa não tem preço na fonte: isso melhora um pouco todos os números, menos o do Ibovespa.', 'Usa o balanço anual a partir de abril do ano seguinte, não o trimestral.', 'Sem imposto.'] }) + '\n');
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error('Falha no teste das carteiras-modelo:', e); process.exitCode = 1; });
