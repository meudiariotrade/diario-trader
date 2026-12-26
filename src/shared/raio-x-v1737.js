/* v1737 — Raio-X da carteira e dos trades, e a conta única de Sharpe da conta. Só leitura e só no aparelho.
 * As definições de retorno, volatilidade, beta e maior queda são as do gs-quant (Goldman Sachs, Apache 2.0); tests/v1737-raio-x.test.cjs compara
 * as contas do app com números gerados por ele. Aqui não há código copiado. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioRaioX = api; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const fin = (x) => typeof x === 'number' && Number.isFinite(x), soma = (a) => a.reduce((s, x) => s + x, 0), media = (a) => soma(a) / a.length, DIA = /^\d{4}-\d{2}-\d{2}$/;
  const desvio = (a) => { if (a.length < 2) return NaN; const m = media(a); return Math.sqrt(soma(a.map((x) => (x - m) ** 2)) / (a.length - 1)); }, entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  /** Dias de segunda a sexta entre duas datas. Feriado conta como dia parado: a diferença é pequena e puxa o número para baixo, nunca para cima. */
  function uteis(de, ate) { const o = []; for (let t = Date.parse(de + 'T12:00:00Z'), f = Date.parse(ate + 'T12:00:00Z'); t <= f && o.length < 8000; t += 864e5) { const x = new Date(t), s = x.getUTCDay(); if (s && s < 6) o.push(x.toISOString().slice(0, 10)); } return o; }
  /** Sharpe e Sortino da conta. dias: [[data, retorno]]. Dia sem operar entra como zero: contar só os dias operados e multiplicar por √252 infla o número
   *  de quem opera poucos dias. Com menos de 20 dias úteis não há conta. */
  function sharpeConta(dias, { rfDia = 0 } = {}) {
    const m = new Map(); for (const [d, r] of dias || []) if (DIA.test(d) && fin(r)) m.set(d, (m.get(d) || 0) + r); const ks = [...m.keys()].sort(); if (ks.length < 5) return { sharpe: null, sortino: null, n: ks.length };
    const todos = [...new Set([...uteis(ks[0], ks.at(-1)), ...ks])], ex = todos.map((d) => (m.has(d) ? m.get(d) - rfDia : 0)); if (ex.length < 20) return { sharpe: null, sortino: null, n: ex.length };
    const me = media(ex), s = desvio(ex), q = Math.sqrt(soma(ex.map((x) => Math.min(0, x) ** 2)) / ex.length), R = Math.sqrt(252); return { sharpe: s > 1e-12 ? (me / s) * R : null, sortino: q > 1e-12 ? (me / q) * R : null, n: ex.length };
  }
  /** Fases ruins: do topo até voltar ao topo. pontos: [[data, valor]]; rel = queda em % do topo; senão, em dinheiro. */
  function fases(pontos, rel) {
    const o = []; let pico = null, a = null; for (const [d, v] of pontos) { if (pico == null || v >= pico.v) { if (a) { a.fim = d; o.push(a); a = null; } pico = { d, v }; continue; } const q = rel ? v / pico.v - 1 : v - pico.v; if (!a) a = { de: pico.d, vale: d, fundo: q, fim: null }; else if (q < a.fundo) { a.fundo = q; a.vale = d; } a.ate = d; }
    if (a) o.push(a); return o.map((x) => ({ ...x, dias: entre(x.de, x.fim || x.ate) }));
  }
  /** port e ibov: retornos diários alinhados; dias: a data de partida e a de cada retorno. */
  function carteira(port, ibov, dias) {
    const n = port?.length || 0; if (n < 60 || ibov?.length !== n || dias?.length !== n + 1) return null; const mp = media(port), mi = media(ibov); let c = 0, vi = 0, vp = 0; for (let i = 0; i < n; i++) { c += (port[i] - mp) * (ibov[i] - mi); vi += (ibov[i] - mi) ** 2; vp += (port[i] - mp) ** 2; } if (!(vi > 0) || !(vp > 0)) return null;
    const beta = c / vi, acum = (r) => { let x = 1; return [[dias[0], 1], ...r.map((y, i) => [dias[i + 1], (x *= 1 + y)])]; }, tot = (r) => (acum(r).at(-1)[1] - 1) * 100, sobra = port.map((r, i) => r - beta * ibov[i]), s = desvio(sobra), sobe = ibov.map((r, i) => (r > 0 ? i : -1)).filter((i) => i >= 0), cai = ibov.map((r, i) => (r < 0 ? i : -1)).filter((i) => i >= 0);
    const cap = (l) => (l.length >= 20 ? (soma(l.map((i) => port[i])) / soma(l.map((i) => ibov[i]))) * 100 : null), pior = (r) => { const f = fases(acum(r), true); return f.length ? { ...f.reduce((a, b) => (b.fundo < a.fundo ? b : a)), agora: f.at(-1).fim ? null : f.at(-1) } : null; }, ret = tot(port), bolsa = tot(ibov.map((x) => beta * x));
    return { n, de: dias[0], ate: dias.at(-1), ret, ibov: tot(ibov), beta, r2: (c * c) / (vi * vp), daBolsa: bolsa, escolhas: ret - bolsa, t: s > 1e-12 ? media(sobra) / (s / Math.sqrt(n)) : null, alta: cap(sobe), baixa: cap(cai), nAlta: sobe.length, nBaixa: cai.length, queda: pior(port), quedaIbov: pior(ibov) };
  }
  /** Histórico de verdade (perfCalc da Carteira): D datas, I cota, ib Ibovespa. Período escolhido se tiver 60 pregões; senão, tudo. */
  function daCota(h, i0 = 0) {
    const faz = (k) => { const D = [], I = [], B = []; for (let i = k; i < (h?.D?.length || 0); i++) if (h.I?.[i] > 0 && h.ib?.[i] > 0) { D.push(h.D[i]); I.push(h.I[i]); B.push(h.ib[i]); } const r = (v) => v.slice(1).map((x, i) => x / v[i] - 1); return carteira(r(I), r(B), D); }, x = faz(i0) || (i0 ? faz(0) : null); return x ? { ...x, real: true } : null;
  }
  /** regs: {d: data, v: resultado em R$}. */
  function trades(regs) {
    const L = (regs || []).filter((x) => x && DIA.test(x.d || '') && fin(+x.v)).map((x) => ({ d: x.d, v: +x.v })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)); if (L.length < 10) return null;
    const m = new Map(); for (const x of L) m.set(x.d, (m.get(x.d) || 0) + x.v); const D = [...m.entries()], vs = D.map((x) => x[1]), total = soma(vs), ord = [...vs].sort((a, b) => b - a), k = Math.max(1, Math.round(D.length / 10)), topo = soma(ord.slice(0, k).filter((x) => x > 0)); if (D.length < 5) return null;
    let depende = null; if (total > 0) { let s = total; depende = 0; for (const x of ord) { if (s <= 0) break; s -= x; depende++; } } let seq = 0, atual = 0; for (const x of L) { if (x.v < 0) seq = Math.max(seq, ++atual); else if (x.v > 0) atual = 0; }
    let s = 0; const f = fases([[D[0][0], 0], ...D.map(([d, v]) => [d, (s += v)])], false), fech = f.filter((x) => x.fim).map((x) => x.dias).sort((a, b) => a - b), dp = desvio(vs), t = dp > 1e-9 ? media(vs) / (dp / Math.sqrt(vs.length)) : null;
    return { n: L.length, dias: D.length, de: D[0][0], ate: D.at(-1)[0], total, k, topo, semTopo: total - topo, depende, bons: vs.filter((x) => x > 0).length, seq, atual, funda: f.length ? f.reduce((a, b) => (b.fundo < a.fundo ? b : a)) : null, longa: f.length ? f.reduce((a, b) => (b.dias > a.dias ? b : a)) : null, tipica: fech.length >= 3 ? fech[fech.length >> 1] : null, aberta: f.length && !f.at(-1).fim ? f.at(-1) : null, t, faltam: t > 0 && t < 2 ? Math.ceil(D.length * (2 / t) ** 2) - D.length : null };
  }

  /* ---------- texto e tela ---------- */
  const N = (v, c = 0) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—'), P = (v, c = 1) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c) + '%' : '—'), RS = (v) => (v < 0 ? '−' : '') + 'R$ ' + N(Math.abs(v)), dt = (d) => String(d || '').split('-').reverse().join('/'), du = (n) => n + (n === 1 ? ' dia' : ' dias');
  /** Linhas prontas: [rótulo, valor, explicação, sinal]. As mesmas no Início e no Terminal. */
  function linhasCarteira(x) {
    if (!x) return []; const q = x.queda; return [
      ['Quando o Ibovespa sobe', x.alta == null ? '—' : x.alta < 0 ? 'cai, em média' : 'pega ' + N(x.alta) + '% da alta', x.nAlta + ' dias de alta', 0], ['Quando o Ibovespa cai', x.baixa == null ? '—' : x.baixa < 0 ? 'sobe, em média' : 'pega ' + N(x.baixa) + '% da queda', x.nBaixa + ' dias de queda', 0],
      ['Resultado no período', P(x.ret), 'Ibovespa: ' + P(x.ibov), x.ret], ['Veio da bolsa', P(x.daBolsa), 'o que o Ibovespa explica', x.daBolsa], ['Veio das suas escolhas', P(x.escolhas), Math.abs(x.t ?? 0) >= 2 ? 'difícil de explicar só por sorte' : 'ainda pode ser sorte ou azar', x.escolhas],
      ['Para se recuperar', !q ? 'sem queda' : q.fim ? du(entre(q.vale, q.fim)) + ' do fundo ao topo' : 'ainda não voltou', q ? 'queda de ' + N(Math.abs(q.fundo) * 100, 1) + '%, fundo em ' + dt(q.vale) : '', 0]];
  }
  const notaCarteira = (x) => (x ? (x.real ? `É a sua carteira de verdade, com aportes, trocas e proventos, de ${dt(x.de)} a ${dt(x.ate)} (${x.n} pregões).` : `Usa a carteira de hoje, com os pesos de hoje, de ${dt(x.de)} a ${dt(x.ate)} (${x.n} pregões), sem dividendos. Não é o que você ganhou de verdade: quem compra o que já subiu aparece bem aqui.`) + `${x.r2 < 0.2 ? ' Sua carteira anda pouco com o Ibovespa, então a divisão entre bolsa e escolhas é fraca.' : ''}` : '');
  const CSS = `:is(#app,#fx) .rx37{margin-top:12px}:is(#app,#fx) .rx37 h2{margin:0 0 2px!important;font-size:16px}:is(#app,#fx) .rx37>small{display:block;margin-bottom:10px;color:var(--gf-tx2)}:is(#app,#fx) .rx37-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(min-width:901px){:is(#app,#fx) .rx37-g{grid-template-columns:repeat(3,minmax(0,1fr))}#app .pc868 .rx37-g{grid-template-columns:repeat(2,minmax(0,1fr))}}:is(#app,#fx) .rx37-g div{min-width:0;padding:10px 12px;border-radius:12px;background:var(--gf-l2);border:1px solid var(--gf-bd)}:is(#app,#fx) .rx37-g span{display:block;font-size:12px;color:var(--gf-tx2)}:is(#app,#fx) .rx37-g b{display:block;margin:2px 0;font:600 17px/1.35 var(--gf-mono);font-variant-numeric:tabular-nums;color:var(--gf-tx)}:is(#app,#fx) .rx37-g b.g{color:var(--gf-ganho,#3fb97c)}:is(#app,#fx) .rx37-g b.r{color:var(--gf-perda,#f87171)}:is(#app,#fx) .rx37-g small{display:block;font-size:12px;line-height:1.4;color:var(--gf-tx2)}:is(#app,#fx) .rx37 p{margin:10px 0 0;font-size:13px;line-height:1.5;color:var(--gf-tx2)}:is(#app,#fx) .rx37 p.f{font-size:14px;color:var(--gf-tx)}`;
  const estilo = () => { const d = w.document; if (!d || d.getElementById('rx37-css')) return; const s = d.createElement('style'); s.id = 'rx37-css'; s.textContent = CSS; d.head.appendChild(s); };
  const grade = (l) => `<div class="rx37-g">${l.map(([a, b, c, s]) => `<div><span>${a}</span><b class="${s > 0 ? 'g' : s < 0 ? 'r' : ''}">${b}</b><small>${c}</small></div>`).join('')}</div>`;
  function htmlCarteira(x) { if (!x) return ''; estilo(); return `<div class="rx37">${grade(linhasCarteira(x))}<p>${notaCarteira(x)}</p></div>`; }
  function frase(x) {
    if (x.total <= 0) return `Seus ${x.n} trades somam ${RS(x.total)}. Mesmo com os ${x.k === 1 ? 'ganhos do melhor dia' : 'ganhos dos ' + x.k + ' melhores dias'}, o saldo ficou negativo.`;
    return x.depende <= Math.max(2, x.dias * 0.05) ? `Sem ${x.depende === 1 ? 'o melhor dia' : 'os ' + x.depende + ' melhores dias'}, o resultado some. Ele depende de poucos dias bons.` : `O resultado não depende de um dia só: seria preciso tirar os ${x.depende} melhores dias, de ${x.dias}, para ele sumir.`;
  }
  function htmlTrades(regs) {
    const x = trades(regs); if (!x) return ''; estilo(); const fa = x.funda, lo = x.longa;
    const l = [[x.k === 1 ? 'Melhor dia' : 'Os ' + x.k + ' melhores dias', RS(x.topo), 'de ' + x.dias + ' dias operados', x.topo], ['Sem ' + (x.k === 1 ? 'ele' : 'eles'), RS(x.semTopo), 'o que sobra do total de ' + RS(x.total), x.semTopo], ['Pior sequência', x.seq + (x.seq === 1 ? ' perda' : ' perdas seguidas'), x.atual ? 'agora: ' + x.atual + (x.atual === 1 ? ' perda' : ' seguidas') : 'agora: nenhuma', 0],
      ['Fase ruim mais funda', fa ? RS(fa.fundo) : 'nenhuma', fa ? `de ${dt(fa.de)} a ${dt(fa.vale)}` + (fa.fim ? '' : ', ainda não voltou') : '', fa ? -1 : 0], ['Fase ruim mais longa', lo ? du(lo.dias) : 'nenhuma', lo ? (lo.fim ? 'até voltar ao topo' : 'e ainda aberta') + (x.tipica != null ? '; a do meio durou ' + du(x.tipica) : '') : '', 0], ['Onde você está', x.aberta ? 'abaixo do topo há ' + du(x.aberta.dias) : 'no topo', x.aberta ? 'topo em ' + dt(x.aberta.de) : 'resultado acumulado na máxima', 0]];
    const so = x.dias < 20 || x.t == null ? `Com ${x.dias} dias operados, ainda é cedo para separar método de sorte.` : x.t >= 2 ? `Em ${x.dias} dias operados, o ganho médio é grande demais para ser explicado só pela sorte. Isso não garante os próximos.` : x.t <= -2 ? `Em ${x.dias} dias operados, a perda se repete demais para ser só azar. Vale rever o que você faz antes de aumentar a mão.` : x.t > 0 && x.faltam <= 1000 ? `Em ${x.dias} dias operados, ainda não dá para separar método de sorte. No mesmo ritmo, faltariam uns ${N(x.faltam)} dias.` : `Em ${x.dias} dias operados, o resultado médio ainda se confunde com sorte ou azar.`;
    return `<section class="v4-card rx37" aria-label="Raio-X dos seus trades"><h2>Raio-X dos seus trades</h2><small>${x.n} trades, de ${dt(x.de)} a ${dt(x.ate)}, em reais</small>${grade(l)}<p class="f">${frase(x)}</p><p>${so}</p></section>`;
  }
  return Object.freeze({ sharpeConta, fases, carteira, daCota, trades, linhasCarteira, notaCarteira, htmlCarteira, htmlTrades, frase, uteis, estilo });
});
