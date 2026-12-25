'use strict';
// v1724 — Quem de dentro comprou e vendeu ações nos EUA, no mercado todo (Formulário 4 da SEC).
// Lê o índice diário da SEC, abre cada Formulário 4 e guarda só compra (P) e venda (S) a mercado dos últimos 30 dias.
// Dia já lido não é lido de novo. O preço declarado é conferido com a cotação: erro de digitação do formulário fica de fora.
const fs = require('node:fs');
const path = require('node:path');
const L = require('./fichas-lib.cjs');
const { tagXml } = require('./eua-extras.cjs');
const SAIDA = path.resolve(process.env.INSIDERS_SAIDA || 'dados-publicos/insiders-eua.json');
const UA = 'DiarioTraderQuant/1.0 (contato@diariotrader.app)', VERSAO = 17241, DIAS = 30, MIN_C = 25e3, MIN_V = 1e6;
const sec = (u) => L.buscar(u, { ua: UA, timeout: 30_000 }, 3);
const iso = (d) => d.toISOString().slice(0, 10);
/** Dias úteis dos últimos n dias corridos, do mais novo para o mais velho, até ontem em Nova York. */
function diasUteis(agora, n) { const o = []; for (let k = 0; k <= n; k++) { const d = new Date(agora.getTime() - 5 * 36e5 - k * 864e5); if (![0, 6].includes(d.getUTCDay())) o.push(iso(d)); } return o; }
const urlIndice = (d) => `https://www.sec.gov/Archives/edgar/daily-index/${d.slice(0, 4)}/QTR${Math.ceil(+d.slice(5, 7) / 3)}/form.${d.replace(/-/g, '')}.idx`;
/** Um endereço por formulário: o índice repete a mesma entrega para a empresa e para cada pessoa. */
function formularios(idx) { const m = new Map(); for (const l of String(idx).split('\n')) { if (!/^4 /.test(l)) continue; const a = l.match(/(edgar\/data\/\d+\/(\d{10}-\d\d-\d{6})\.txt)/); if (a && !m.has(a[2])) m.set(a[2], a[1]); } return [...m.values()]; }
const sim = (s) => /^(1|true)$/i.test(s);
const FUNDO = /\b(L\.?L\.?C|L\.?L\.?P|L\.?P|LTD|INC|CORP|GMBH|S\.?A\.?R\.?L|FUNDS?|CAPITAL|PARTNERS|HOLDINGS?|ADVISORS|ADVISERS|MANAGEMENT|INVESTMENTS?|VENTURES?|GROUP|ASSOCIATES)\b/i;
/** ceo · cfo · dir (outro executivo) · con (conselho) · fun (fundo ou empresa, mesmo com cadeira no conselho) · dez (dono de mais de 10%) · out */
function papel(xml) {
  if (FUNDO.test(tagXml(xml, ['rptOwnerName']))) return 'fun';
  const t = tagXml(xml, ['officerTitle']);
  if (/chief executive|\bceo\b/i.test(t) || /^president$/i.test(t.trim())) return 'ceo';
  if (/chief financial|\bcfo\b/i.test(t)) return 'cfo';
  if (sim(tagXml(xml, ['isOfficer']))) return 'dir';
  if (sim(tagXml(xml, ['isDirector']))) return 'con';
  return sim(tagXml(xml, ['isTenPercentOwner'])) ? 'dez' : 'out';
}
/** Um Formulário 4 → no máximo uma linha de compra e uma de venda, com o preço médio. */
function lerFormulario(txt) {
  const xml = String(txt).match(/<ownershipDocument>[\s\S]*?<\/ownershipDocument>/)?.[0]; if (!xml) return [];
  const tk = tagXml(xml, ['issuerTradingSymbol']).toUpperCase().trim().replace(/^.*:/, '').replace(/[\s,;/].*$/, '').replace(/-/g, '.'); if (!/^[A-Z][A-Z.]{0,6}$/.test(tk) || /^(NONE|NA|N\.A\.?)$/.test(tk)) return [];
  const soma = {}, saldo = {};
  for (const b of xml.match(/<nonDerivativeTransaction>[\s\S]*?<\/nonDerivativeTransaction>/g) || []) {
    const c = tagXml(b, ['transactionCode']).toUpperCase(), q = L.numero(tagXml(b, ['transactionShares'])), p = L.numero(tagXml(b, ['transactionPricePerShare'])); if (!/^[PS]$/.test(c) || !(q > 0) || !(p > 0)) continue;
    const s = (soma[c] = soma[c] || { q: 0, usd: 0, d: '', }); s.q += q; s.usd += q * p; const d = L.dataIso(tagXml(b, ['transactionDate'])); if (d > s.d) s.d = d; saldo[tagXml(b, ['directOrIndirectOwnership']) + tagXml(b, ['natureOfOwnership'])] = L.numero(tagXml(b, ['sharesOwnedFollowingTransaction'])) || 0;
  }
  // Tudo o que a pessoa tem depois da operação: a conta que comprou mais as outras que ela declara no mesmo formulário.
  let tem = Object.values(saldo).reduce((a, x) => a + x, 0); for (const b of xml.match(/<nonDerivativeHolding>[\s\S]*?<\/nonDerivativeHolding>/g) || []) tem += L.numero(tagXml(b, ['sharesOwnedFollowingTransaction'])) || 0;
  const nome = tagXml(xml, ['rptOwnerName']).slice(0, 48), n = (xml.match(/<reportingOwner>/g) || []).length, r = papel(xml), plano = sim(tagXml(xml, ['aff10b5One']));
  return Object.entries(soma).map(([c, s]) => L.limpa({ c, tk, d: s.d, nome, n: n > 1 ? n : undefined, r, q: L.r0(s.q), p: L.r2(s.usd / s.q), usd: L.r0(s.usd), mais: c === 'P' && tem > s.q ? L.r0((s.q / (tem - s.q)) * 100) : undefined, plano: plano ? 1 : undefined }));
}
/** A mesma compra entregue por duas pessoas (fundo e gestor) conta uma vez. */
function semRepetir(l) { const m = new Map(); for (const x of l) { const k = [x.c, x.tk, x.d, x.q, x.p].join('|'); if (!m.has(k)) m.set(k, x); } return [...m.values()]; }
/** Mesma ação, mesmo dia e mesmo preço comprada e vendida: é transferência entre contas ou acordo entre eles, não compra na bolsa. */
function semTransferencia(l) { const k = (x) => [x.tk, x.d, x.p].join('|'), v = new Set(l.filter((x) => x.c === 'S').map(k)), c = new Set(l.filter((x) => x.c === 'P').map(k)); return l.filter((x) => !(x.c === 'P' ? v : c).has(k(x))); }
/** Confere com a cotação de hoje: preço 3 vezes maior ou menor é erro de preenchimento ou papel sem relação com a ação. */
function conferir(l, cot) { const ok = [], fora = []; for (const x of l) { const c = cot[x.tk]; if (!c) continue; (x.p / c.px > 3 || x.p / c.px < 1 / 3 || x.usd > c.mc * 0.6 ? fora : ok).push(x); } return { ok, fora }; }
async function cotacoes() {
  const j = await L.json('https://scanner.tradingview.com/america/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filter: [{ left: 'type', operation: 'in_range', right: ['stock', 'dr'] }, { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ', 'AMEX'] }], columns: ['name', 'close', 'description', 'market_cap_basic', 'sector'], range: [0, 12000] }), timeout: 60_000 });
  const o = {}; for (const { d } of j.data || []) if (d[1] > 0 && d[3] > 0) o[d[0]] = { px: d[1], n: String(d[2] || '').slice(0, 44), mc: d[3], s: d[4] || '' };
  if (Object.keys(o).length < 3000) throw Error('cotações incompletas: ' + Object.keys(o).length); return o;
}
async function main() {
  const agora = new Date(); let ant = {}; try { ant = JSON.parse(fs.readFileSync(SAIDA, 'utf8')); } catch { /* primeira coleta */ }
  if (ant.versao !== VERSAO) ant = {}; // mudou a leitura do formulário: lê os 30 dias de novo
  const janela = diasUteis(agora, DIAS), limite = janela.at(-1), dias = Object.fromEntries(Object.entries(ant.dias || {}).filter(([d]) => d >= limite)); let linhas = (ant.linhas || []).filter((x) => x.e >= limite), novos = 0;
  const cot = await cotacoes();
  for (const d of janela.filter((x) => !dias[x]).slice(0, Number(process.env.INSIDERS_DIAS || 40))) {
    let idx; try { idx = await (await sec(urlIndice(d))).text(); } catch (e) { console.log(d, 'sem índice:', e.message.slice(0, 60)); if (d < iso(new Date(agora.getTime() - 5 * 864e5))) dias[d] = { f: 0 }; continue; } // feriado
    const fs4 = formularios(idx); let falhas = 0;
    const lidos = (await L.emLotes(fs4, 9, 900, async (u) => { try { return lerFormulario(await (await sec('https://www.sec.gov/Archives/' + u)).text()); } catch { falhas++; return []; } })).flat().filter((x) => x && x.c);
    if (falhas > fs4.length * 0.05) { console.log(d, 'falhou demais:', falhas, 'de', fs4.length); continue; }
    const { ok, fora } = conferir(semTransferencia(semRepetir(lidos)), cot), t = (c) => ok.filter((x) => x.c === c && !['dez', 'out', 'fun'].includes(x.r)), usd = (l) => l.reduce((s, x) => s + x.usd, 0);
    dias[d] = { f: fs4.length, cn: t('P').length, cu: usd(t('P')), vn: t('S').length, vu: usd(t('S')), fora: fora.length };
    linhas.push(...ok.filter((x) => x.usd >= (x.c === 'P' ? MIN_C : MIN_V)).map((x) => ({ ...x, e: d }))); novos++;
    console.log(d, JSON.stringify(dias[d]), fora.slice(0, 3).map((x) => `${x.tk} ${x.p}≠${cot[x.tk].px}`).join(' '));
  }
  if (!novos && ant.versao) { console.log('Nenhum dia novo; arquivo mantido.'); return; }
  if (!Object.values(dias).some((x) => x.f > 0)) throw Error('nenhum dia lido');
  // Operação com data depois da entrega é erro de digitação no próprio formulário.
  linhas = semTransferencia(semRepetir(linhas)).filter((x) => x.d <= x.e).sort((a, b) => b.e.localeCompare(a.e) || b.usd - a.usd);
  const nomes = {}; for (const x of linhas) if (cot[x.tk]) nomes[x.tk] = [cot[x.tk].n, Math.round(cot[x.tk].mc / 1e6), L.r2(cot[x.tk].px)];
  linhas = linhas.filter((x) => nomes[x.tk]);
  const out = { versao: VERSAO, gerado_em: agora.toISOString(), fonte: 'SEC, Formulário 4 (índice diário); nome, valor de mercado e conferência de preço pelo TradingView', regra: { dias: DIAS, compra_min: MIN_C, venda_min: MIN_V }, dias, nomes, linhas };
  fs.writeFileSync(SAIDA, JSON.stringify(out) + '\n'); console.log('Gravado', linhas.length, 'linhas,', Object.keys(nomes).length, 'ações,', fs.statSync(SAIDA).size, 'bytes');
}
module.exports = { diasUteis, urlIndice, formularios, papel, lerFormulario, semRepetir, semTransferencia, conferir };
if (require.main === module) main().catch((e) => { console.error('Falha nos insiders:', e); process.exitCode = 1; });
