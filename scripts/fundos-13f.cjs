'use strict';
// v1725 — Carteira dos grandes fundos dos EUA (Formulário 13F da SEC): o que têm, compraram e venderam no trimestre.
// O fundo entrega até 45 dias depois do fim do trimestre. Só ações compradas nos EUA entram: vendido, caixa e outros países não aparecem no 13F.
const fs = require('node:fs');
const path = require('node:path');
const L = require('./fichas-lib.cjs');
const SAIDA = path.resolve(process.env.FUNDOS_SAIDA || 'dados-publicos/fundos-13f.json'), UA = 'DiarioTraderQuant/1.0 (contato@diariotrader.app)';
// id: [CIK, nome que a SEC tem de devolver, nome na tela, quem comanda, robô (muitas posições pequenas: fica fora da soma entre fundos)]
const FUNDOS = {
  BERKSHIRE: ['0001067983', /BERKSHIRE/i, 'Berkshire Hathaway', 'empresa de Warren Buffett'], DUQUESNE: ['0001536411', /DUQUESNE/i, 'Duquesne', 'Stanley Druckenmiller'],
  APPALOOSA: ['0001656456', /APPALOOSA/i, 'Appaloosa', 'David Tepper'], TCI: ['0001647251', /TCI/i, 'TCI', 'Chris Hohn'], TIGER: ['0001167483', /TIGER GLOBAL/i, 'Tiger Global', 'Chase Coleman'],
  COATUE: ['0001135730', /COATUE/i, 'Coatue', 'Philippe Laffont'], VIKING: ['0001103804', /VIKING/i, 'Viking Global', 'Andreas Halvorsen'], LONEPINE: ['0001061165', /LONE PINE/i, 'Lone Pine', 'fundado por Stephen Mandel'],
  THIRDPOINT: ['0001040273', /THIRD POINT/i, 'Third Point', 'Dan Loeb'], GREENLIGHT: ['0001489933', /DME/i, 'Greenlight (DME)', 'David Einhorn'], BAUPOST: ['0001061768', /BAUPOST/i, 'Baupost', 'Seth Klarman'],
  HIMALAYA: ['0001709323', /HIMALAYA/i, 'Himalaya', 'Li Lu'], SOROS: ['0001029160', /SOROS/i, 'Soros', 'fundo da família Soros'], ICAHN: ['0000921669', /ICAHN/i, 'Icahn', 'Carl Icahn'],
  ARK: ['0001697748', /ARK/i, 'ARK', 'Cathie Wood'], BRIDGEWATER: ['0001350694', /BRIDGEWATER/i, 'Bridgewater', 'fundado por Ray Dalio', 1], RENAISSANCE: ['0001037389', /RENAISSANCE/i, 'Renaissance', 'fundado por Jim Simons', 1]
};
const sec = async (u) => (await L.buscar(u, { ua: UA, timeout: 60_000 }, 4)).text();
const tag = (b, n) => (b.match(new RegExp('<(?:\\w+:)?' + n + '>\\s*([^<]*?)\\s*</')) || [])[1] || '';
const limpo = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').trim();
/** Soma as linhas do mesmo papel. Opção de compra e de venda fica de fora, contada à parte. */
function ler13f(xml) {
  const m = new Map(); let opcoes = 0, divida = 0;
  for (const b of xml.match(/<(?:\w+:)?infoTable>[\s\S]*?<\/(?:\w+:)?infoTable>/g) || []) {
    const v = Number(tag(b, 'value')), q = Number(tag(b, 'sshPrnamt')), c = tag(b, 'cusip').toUpperCase().padStart(9, '0'); if (!(v >= 0) || !(q > 0)) continue;
    if (tag(b, 'putCall')) { opcoes += v; continue; } if (tag(b, 'sshPrnamtType') === 'PRN') { divida += v; continue; }
    const o = m.get(c) || { c, nome: limpo(tag(b, 'nameOfIssuer')), q: 0, v: 0 }; o.q += q; o.v += v; m.set(c, o);
  }
  return { papeis: [...m.values()], opcoes, divida };
}
const RUIDO = /\b(INC|PUBLIC|HLDNGS?|PL|DEL|CORP|CORPORATION|LTD|LIMITED|PLC|CO|COMPANY|NV|SA|SE|AG|GROUP|GRP|HOLDINGS?|HLDGS?|THE|NEW|CLASS|CL|[A-Z]|ADR|ADS|SPONSORED|SPON|COM|ORD|SHS|TECHNOLOGY|TECHNOLOGIES|TECH)\b/g;
const ABREV = [[/\bINDS\b/g, 'INDUSTRIES'], [/\bFINL\b/g, 'FINANCIAL'], [/\bINTL\b/g, 'INTERNATIONAL'], [/\bPHARMACEUTICALS\b/g, 'PHARMACEUTICAL'], [/\bLABS\b/g, 'LABORATORIES']];
const chave = (n) => ABREV.reduce((t, [a, b]) => t.replace(a, b), String(n || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ')).replace(RUIDO, ' ').replace(/\s+/g, '');
/** Desdobramento entre os dois trimestres: preço cai e quantidade sobe na mesma proporção. Devolve por quanto multiplicar a quantidade antiga. */
function desdobrou(a, b) { const p = a.v / a.q / (b.v / b.q), q = b.q / a.q; let m = 1, e = 0.3; for (const n of [2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 50]) for (const k of [n, 1 / n]) { const x = Math.abs(p / k - 1), y = Math.abs(q / k - 1); if (x < 0.3 && y < e) { e = y; m = k; } } return m; }
/** Compara dois trimestres. var = % de ações a mais ou a menos; ausente = igual; 'novo' = não tinha. */
function comparar(ag, an) {
  const A = new Map(an.map((x) => [x.c, x])), tot = ag.reduce((s, x) => s + x.v, 0), l = [];
  for (const x of ag) { const o = A.get(x.c); A.delete(x.c); const px = x.v / x.q; if (!o) { l.push({ ...x, p: (x.v / tot) * 100, novo: 1, mov: x.v }); continue; } const q0 = o.q * desdobrou(o, x), d = (x.q / q0 - 1) * 100; l.push({ ...x, p: (x.v / tot) * 100, d, mov: (x.q - q0) * px }); }
  const saiu = [...A.values()].map((o) => ({ ...o, saiu: 1, mov: -o.v })); return { tot, l: l.sort((a, b) => b.v - a.v), saiu };
}
async function codigos() {
  const j = await L.json('https://scanner.tradingview.com/america/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 60_000, body: JSON.stringify({ filter: [{ left: 'type', operation: 'in_range', right: ['stock', 'dr', 'fund'] }, { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ', 'AMEX'] }], columns: ['name', 'isin', 'description', 'close', 'market_cap_basic'], range: [0, 15000] }) });
  const cus = new Map(), nom = new Map(), inf = {};
  for (const { d: [t, isin, desc, px, mc] } of (j.data || []).sort((a, b) => (b.d[4] || 0) - (a.d[4] || 0))) { if (!t) continue; inf[t] = [String(desc || '').slice(0, 42), L.r2(px)]; if (/^(US|CA)/.test(isin || '')) cus.set(isin.slice(2, 11), t); const k = chave(desc); if (k.length > 2 && !nom.has(k)) nom.set(k, t); }
  if (cus.size < 4000) throw Error('lista de códigos incompleta: ' + cus.size); return { cus, nom, inf };
}
const iso = (d) => d.replace(/^(\d\d)-(\d\d)-(\d{4})$/, '$3-$1-$2');
async function entrega(pasta) {
  const j = JSON.parse(await sec(pasta + 'index.json')), arq = (j.directory?.item || []).map((i) => i.name).find((n) => /\.xml$/i.test(n) && !/primary_doc/i.test(n)); if (!arq) throw Error('sem tabela');
  const capa = await sec(pasta + 'primary_doc.xml'); await L.espera(200); const t = ler13f(await sec(pasta + arq)); return { ...t, tri: iso(tag(capa, 'periodOfReport')), total: Number(tag(capa, 'tableValueTotal')) };
}
async function main() {
  const cod = await codigos(), fundos = {}, falhas = [], nomes = {};
  const papel = (x) => { let t = cod.cus.get(x.c); if (!t) { const k = cod.nom.get(chave(x.nome)), px = x.v / x.q; if (k && cod.inf[k][1] > 0 && px / cod.inf[k][1] > 0.4 && px / cod.inf[k][1] < 2.5) t = k; } if (t) nomes[t] = cod.inf[t]; return t || '~' + x.nome.slice(0, 32); };
  // O código da SEC muda quando a empresa troca de sede ou de classe: a comparação é pela ação, não pelo código.
  const porAcao = (g) => { const m = new Map(); for (const x of g.papeis) { const t = papel(x), o = m.get(t); if (o) { o.q += x.q; o.v += x.v; } else m.set(t, { ...x, c: t }); } g.papeis = [...m.values()]; };
  for (const [id, [cik, re, nome, quem, robo]] of Object.entries(FUNDOS)) try {
    const x = await sec(`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=13F-HR&count=10&output=atom`); if (!re.test((x.match(/<conformed-name>([^<]+)/) || [])[1] || '')) throw Error('CIK trocado');
    const fs13 = [...x.matchAll(/<filing-date>([^<]+)<[\s\S]*?<filing-href>([^<]+)<[\s\S]*?<filing-type>([^<]+)/g)].filter((m) => m[3] === '13F-HR').slice(0, 2); if (fs13.length < 2) throw Error('menos de 2 trimestres');
    const [ag, an] = [await entrega(fs13[0][2].replace(/[^/]+$/, '')), await entrega(fs13[1][2].replace(/[^/]+$/, ''))];
    if (!ag.papeis.length || !an.papeis.length || !(ag.tri > an.tri) || Date.parse(ag.tri) - Date.parse(an.tri) > 100 * 864e5) throw Error('trimestres não seguidos: ' + an.tri + ' e ' + ag.tri);
    const soma = ag.papeis.reduce((s, y) => s + y.v, 0) + ag.opcoes + ag.divida; if (ag.total > 0 && Math.abs(soma / ag.total - 1) > 0.05) throw Error('soma não fecha: ' + (soma / ag.total).toFixed(3));
    const mil = (g) => { const r = g.papeis.map((y) => { const t = cod.cus.get(y.c); return t && cod.inf[t][1] > 0 ? y.v / y.q / cod.inf[t][1] : 0; }).filter(Boolean).sort((a, b) => a - b); if (r[r.length >> 1] < 0.02) for (const y of g.papeis) y.v *= 1000; }; mil(ag); mil(an); porAcao(ag); porAcao(an); // quem ainda declara em milhares
    const c = comparar(ag.papeis, an.papeis), li = (y) => L.limpa({ t: y.c, p: y.p == null ? undefined : L.r2(y.p), v: L.r0(y.v), px: L.r2(y.v / y.q), d: y.novo ? 'novo' : y.saiu ? 'saiu' : Math.abs(y.d) >= 1 ? L.r0(y.d) : undefined, m: Math.abs(y.mov) >= 1e6 ? L.r0(y.mov) : undefined });
    const mov = [...c.l.filter((y) => y.novo || Math.abs(y.d) >= 1), ...c.saiu];
    fundos[id] = L.limpa({ nome, quem, robo, tri: ag.tri, entregue: fs13[0][1], total: L.r0(c.tot), antes: L.r0(an.papeis.reduce((s, y) => s + y.v, 0)), n: c.l.length, opcoes: ag.opcoes > c.tot * 0.02 ? L.r0(ag.opcoes) : undefined, h: c.l.slice(0, 20).map(li), compras: mov.filter((y) => y.mov > 0).sort((a, b) => b.mov - a.mov).slice(0, 10).map(li), vendas: mov.filter((y) => y.mov < 0).sort((a, b) => a.mov - b.mov).slice(0, 10).map(li) });
    if (!robo) fundos[id]._todos = [...c.l.filter((y) => y.v >= 1e7), ...c.saiu.filter((y) => y.v >= 1e7)].map((y) => [y.c, y.novo || y.d >= 10 ? 1 : y.saiu || y.d <= -10 ? -1 : 0, y.mov, y.saiu ? 0 : y.v]);
    await L.espera(200);
  } catch (e) { falhas.push(id + ': ' + e.message); }
  const F = Object.values(fundos), tri = F.map((f) => f.tri).sort().at(-1); for (const [k, f] of Object.entries(fundos)) if (f.tri !== tri) { falhas.push(k + ': parou em ' + f.tri); delete fundos[k]; }
  const m = new Map(); for (const [k, f] of Object.entries(fundos)) { for (const [t, s, mv, v] of f._todos || []) { if (t[0] === '~') continue; const o = m.get(t) || { t, tem: [], comprou: [], vendeu: [], mov: 0, v: 0 }; m.set(t, o); if (v) { o.tem.push(k); o.v += v; } if (s > 0) o.comprou.push(k); if (s < 0) o.vendeu.push(k); o.mov += mv; } delete f._todos; }
  const juntos = [...m.values()].filter((o) => o.tem.length >= 3 || o.comprou.length >= 2 || o.vendeu.length >= 2).map((o) => ({ ...o, mov: L.r0(o.mov), v: L.r0(o.v) })).sort((a, b) => b.tem.length - a.tem.length || b.v - a.v).slice(0, 160);
  console.log('Fundos', Object.keys(fundos).length, 'de', Object.keys(FUNDOS).length, 'trimestre', tri, 'falhas:', falhas.join(' | ') || 'nenhuma');
  for (const [k, f] of Object.entries(fundos)) console.log(k, f.tri, f.n, (f.total / 1e9).toFixed(1) + ' bi', JSON.stringify(f.h.slice(0, 4)), '| C', JSON.stringify((f.compras || []).slice(0, 2)), '| V', JSON.stringify((f.vendas || []).slice(0, 2)));
  console.log('Mais comuns', JSON.stringify(juntos.slice(0, 8).map((o) => [o.t, o.tem.length, o.comprou.length, o.vendeu.length])), 'sem código:', [...new Set(Object.values(fundos).flatMap((f) => [...f.h, ...(f.compras || []), ...(f.vendas || [])].map((y) => y.t)).filter((t) => t[0] === '~'))].join(', '));
  if (Object.keys(fundos).length < 12) throw Error('menos de 12 fundos; arquivo anterior mantido');
  const uso = new Set([...juntos.map((o) => o.t), ...Object.values(fundos).flatMap((f) => [...f.h, ...(f.compras || []), ...(f.vendas || [])].map((y) => y.t))]);
  const out = { versao: 1725, gerado_em: new Date().toISOString(), fonte: 'SEC, Formulário 13F; nome e cotação pelo TradingView', tri, nomes: Object.fromEntries(Object.entries(nomes).filter(([k]) => uso.has(k))), fundos, juntos };
  fs.writeFileSync(SAIDA, JSON.stringify(out) + '\n'); console.log('Gravado', fs.statSync(SAIDA).size, 'bytes');
}
module.exports = { FUNDOS, ler13f, comparar, desdobrou, chave, codigos, entrega, sec };
if (require.main === module) main().catch((e) => { console.error('Falha nos fundos:', e); process.exitCode = 1; });
