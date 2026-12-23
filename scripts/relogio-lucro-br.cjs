'use strict';
/* v1707 — Lucro de 12 meses das empresas da B3, trimestre a trimestre, para o relógio do Brasil. Fonte: CVM (DFP e ITR).
 * 12 meses = exercício fechado + acumulado do ano − mesmo acumulado do ano anterior. Vale o número da época: a coluna "último" do próprio
 * documento, na versão mais nova; o comparativo só entra quando o documento não existe.
 * Crescimento = soma de quem tem os dois períodos (mesmas empresas nos dois lados). Holdings que só repetem o lucro de outra listada ficam fora.
 * O robô refaz os últimos trimestres; os antigos ficam congelados em dados-publicos/relogio-lucro-br.json. */
const fs = require('node:fs'), path = require('node:path');
const { linhas, numero, membro } = require('./cvm-historico.cjs');
const OUT = path.resolve(__dirname, '..', 'dados-publicos', 'relogio-lucro-br.json');
const HOLDINGS = new Set(['61532644000115', '03847461000192', '92690783000109', '60651809000105']); // Itaúsa, Bradespar, Metalúrgica Gerdau, Suzano Holding
const PV = new Set(['33000167000101', '33592510000154']); // Petrobras e Vale
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(), cnpj = (s) => String(s || '').replace(/\D/g, '');
const ehLucro = (cd, ds) => /^3\.\d\d$/.test(cd) && /^(lucro|prejuizo).*(do periodo|do exercicio)/.test(ds) && !/antes|continuad/.test(ds);
/** Soma as linhas de um arquivo em D: cnpj → 'início|fim' → { con, ind }. */
function aplica(D, texto, g) {
  for (const r of linhas(texto)) {
    const cd = String(r.CD_CONTA || ''); if (!/^3\.\d\d$/.test(cd) || !ehLucro(cd, norm(r.DS_CONTA))) continue;
    const v = numero(r.VL_CONTA); if (v == null) continue; const c = cnpj(r.CNPJ_CIA), k = r.DT_INI_EXERC + '|' + r.DT_FIM_EXERC, ult = norm(r.ORDEM_EXERC) === 'ultimo', q = r.DT_REFER + String(r.VERSAO).padStart(3, '0') + cd;
    if (!D.has(c)) D.set(c, {}); const o = (D.get(c)[k] = D.get(c)[k] || {}), a = o[g];
    if (!a || (ult && !a.ult) || (ult === a.ult && q > a.q)) o[g] = { v: v * (/^MIL/i.test(r.ESCALA_MOEDA || '') ? 1000 : 1), q, ult };
  }
}
const FIM = ['03-31', '06-30', '09-30', '12-31'];
const val = (P, a, b) => { const o = P[a + '|' + b]; return o ? (o.con || o.ind).v : null; };
function doze(P, ano, t) {
  const a1 = ano - 1; if (t === 3) return val(P, ano + '-01-01', ano + '-12-31');
  const x = val(P, ano + '-01-01', ano + '-' + FIM[t]), y = val(P, a1 + '-01-01', a1 + '-' + FIM[t]), z = val(P, a1 + '-01-01', a1 + '-12-31'); return x == null || y == null || z == null ? null : z + x - y;
}
function trimestre(D, lista, ano, t) {
  let n = 0, a = 0, b = 0, sa = 0, sb = 0, up = 0;
  for (const c of lista) { const P = D.get(c); if (!P || HOLDINGS.has(c)) continue; const x = doze(P, ano, t), y = doze(P, ano - 1, t); if (x == null || y == null) continue; n++; a += x; b += y; if (x > y) up++; if (!PV.has(c)) { sa += x; sb += y; } }
  return { t: ano + '-' + FIM[t], n, agora: Math.round(a / 1e6), antes: Math.round(b / 1e6), semAgora: Math.round(sa / 1e6), semAntes: Math.round(sb / 1e6), sobem: n ? Math.round((up / n) * 100) : null };
}
async function main() {
  const ant = JSON.parse(fs.readFileSync(OUT, 'utf8')), hoje = new Date(), ano = hoje.getUTCFullYear(), D = new Map(), B = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/', lista = new Set(ant.empresas);
  for (const a of [ano, ano - 1]) try { const u = B + `FCA/DADOS/fca_cia_aberta_${a}.zip`; for (const r of linhas(await membro(u, `fca_cia_aberta_valor_mobiliario_${a}.csv`))) if (/\b[A-Z]{4}(3|4|5|6|7|8|11)\b/.test(String(r.Codigo_Negociacao || '').toUpperCase())) lista.add(cnpj(r.CNPJ_Companhia)); } catch (e) { console.warn('FCA', a, e.message); }
  let lidos = 0;
  for (const [tp, anos] of [['dfp', [ano - 4, ano - 3, ano - 2, ano - 1]], ['itr', [ano - 3, ano - 2, ano - 1, ano]]]) for (const a of anos) for (const g of ['con', 'ind']) {
    try { aplica(D, await membro(B + `${tp.toUpperCase()}/DADOS/${tp}_cia_aberta_${a}.zip`, `${tp}_cia_aberta_DRE_${g}_${a}.csv`), g); lidos++; } catch (e) { if (a < ano - 1 || (tp === 'itr' && a < ano)) throw new Error(`${tp} ${a} ${g}: ${e.message}`); }
  }
  const T = new Map(ant.trimestres.map((x) => [x.t, x])), mud = [];
  for (const a of [ano - 1, ano]) for (let t = 0; t < 4; t++) { const x = trimestre(D, lista, a, t), v = T.get(x.t); if (x.n < 200) continue; if (v && x.n < v.n * 0.9) { mud.push(x.t + ' recusado: ' + x.n + ' empresas'); continue; } if (JSON.stringify(v) !== JSON.stringify(x)) mud.push(x.t); T.set(x.t, x); }
  const out = { ...ant, gerado_em: hoje.toISOString(), empresas: [...lista].sort(), trimestres: [...T.values()].sort((a, b) => a.t.localeCompare(b.t)) };
  console.log('[lucro-br]', lidos, 'arquivos; mudou:', mud.join(', ') || 'nada', out.trimestres.slice(-5)); if (mud.length) fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
}
if (require.main === module) main().catch((e) => { console.error('[lucro-br]', e); process.exit(1); });
module.exports = { aplica, trimestre, doze, ehLucro, HOLDINGS, PV };
