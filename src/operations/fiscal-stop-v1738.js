/* v1738 — Fiscal do stop: o que aconteceu com o primeiro stop de cada operação e quanto custou não respeitar.
 * Só lê os trades já gravados. Exness: a ponte acompanha o stop enquanto a posição está aberta (campo fiscal → sv).
 * Profit: as ordens de stop do arquivo importado. Sem um dos dois, só dá para dizer se a perda passou do stop anotado.
 * Quando não se sabe se o preço passou pelo stop original, a conta fica em aberto: nada é estimado. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioFiscalStop = api; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const FOLGA = 0.1; // perda até 10% maior que o risco é escorregão de execução, não stop desrespeitado
  const fin = (x) => x != null && x !== '' && Number.isFinite(+x), soma = (a) => a.reduce((s, x) => s + x, 0);
  /** Stops na ordem em que foram criados no Profit. Só conta como mexido o que ficou mais longe que o primeiro. Devolve sv ou null (sem ordem de stop). */
  function doProfit(entrada, lado, ordens) {
    const s = lado === 'V' ? -1 : 1, L = (ordens || []).filter((o) => o && fin(o.stop) && o.stop > 0 && o.em).sort((a, b) => (a.em < b.em ? -1 : a.em > b.em ? 1 : 0)), i = L.findIndex((o) => (entrada - o.stop) * s > 0); if (i < 0) return null;
    const ini = L[i].stop, risco = Math.abs(entrada - ini), mov = []; let ult = ini;
    for (const o of L.slice(i + 1)) { const pior = (ini - o.stop) * s > risco * 0.01; if (o.stop !== ult && (pior || (mov.length && (ini - ult) * s > risco * 0.01))) mov.push([o.em, o.stop]); ult = o.stop; }
    return { origem: 'profit', inteira: true, mov, tocou: null };
  }
  /** x: {d, at, pl, risco, custos, temStop, sv}. pl já com custos; risco sem custos (entrada até o primeiro stop). */
  function ler(x) {
    if (!x || !fin(x.pl)) return null; const pl = +x.pl, sv = x.sv || null, mov = sv?.mov || [], base = { d: x.d, at: x.at, pl, se: null, dif: null };
    if (!(+x.risco > 0)) return { ...base, tipo: x.temStop ? 'ok' : 'sem', certo: !!sv?.inteira };
    const perda = -(+x.risco + (+x.custos || 0)), furou = pl < perda * (1 + FOLGA);
    if (!mov.length) return furou ? { ...base, tipo: 'passou', se: perda, dif: pl - perda } : { ...base, tipo: 'ok' };
    const tocou = sv.tocou != null ? sv.tocou : pl < perda ? true : null, se = tocou == null ? null : tocou ? perda : pl;
    return { ...base, tipo: mov.some((m) => !(+m[1] > 0)) ? 'retirou' : 'afastou', tocou, se, dif: se == null ? null : pl - se };
  }
  const RUIM = ['afastou', 'retirou', 'passou'];
  function resumo(lista) {
    const L = lista.filter(Boolean), R = L.filter((x) => RUIM.includes(x.tipo)), C = R.filter((x) => x.dif != null), S = L.filter((x) => x.tipo === 'sem');
    return { n: L.length, ruins: R.length, sabidos: C.length, abertos: R.length - C.length, real: soma(C.map((x) => x.pl)), se: soma(C.map((x) => x.se)), dif: soma(C.map((x) => x.dif)), pior: C.reduce((a, b) => (!a || b.dif < a.dif ? b : a), null), sem: S.length, semPl: soma(S.map((x) => x.pl)), semMedia: S.length ? soma(S.map((x) => x.pl)) / S.length : null, comMedia: L.length > S.length ? soma(L.filter((x) => x.tipo !== 'sem').map((x) => x.pl)) / (L.length - S.length) : null };
  }
  function meses(lista) { const m = new Map(); for (const x of lista.filter(Boolean)) { const k = String(x.d).slice(0, 7); m.set(k, [...(m.get(k) || []), x]); } return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([k, l]) => ({ mes: k, ...resumo(l) })); }

  /* ---------- tela ---------- */
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), dt = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], nomeMes = (k) => MES[+k.slice(5) - 1] + '/' + k.slice(2, 4), NOME = { afastou: 'afastou o stop', retirou: 'tirou o stop', passou: 'perdeu mais que o stop' };
  const CSS = `#app .fs38-t{width:100%;margin-top:12px;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}#app .fs38-t th{padding:8px 6px!important;letter-spacing:.02em!important;white-space:nowrap;font-weight:500;color:var(--gf-tx2);text-align:right;border-bottom:1px solid var(--gf-bd)}#app .fs38-t td{padding:8px 6px!important;text-align:right;border-bottom:1px solid var(--gf-bd)}#app .fs38-t th:first-child,#app .fs38-t td:first-child{text-align:left}#app .fs38-t .g{color:var(--gf-ganho,#3fb97c)}#app .fs38-t .r{color:var(--gf-perda,#f87171)}`;
  const estilo = () => { const d = w.document; if (!d || d.getElementById('fs38-css')) return; const s = d.createElement('style'); s.id = 'fs38-css'; s.textContent = CSS; d.head.appendChild(s); };
  function frase(r, din) {
    if (!r.ruins && !r.sem) return 'Todas as operações têm stop, e nenhuma perda passou dele.';
    const a = []; if (r.sabidos) a.push(r.dif < 0 ? `Não respeitar o stop custou ${din(-r.dif)} a mais do que o combinado.` : r.dif > 0 ? `Desta vez, não respeitar o stop deu ${din(r.dif)} a mais. É sorte que cobra depois: basta um dia ruim para devolver.` : 'O preço não passou pelo stop original, então mexer nele não mudou o resultado.');
    if (r.abertos) a.push(`Em ${r.abertos} ${r.abertos === 1 ? 'operação' : 'operações'}, não dá para saber se o stop original teria sido acionado; ${r.abertos === 1 ? 'ela fica' : 'elas ficam'} fora da conta.`);
    if (r.sem) a.push(`${r.sem} de ${r.n} operações não têm stop registrado na entrada. Nelas, não há como medir quanto passou do combinado.`); return a.join(' ');
  }
  /** lista: registros de ler(). din: formata dinheiro. */
  function html(lista, din, { titulo = 'Fiscal do stop', nota = '' } = {}) {
    const L = lista.map(ler).filter(Boolean); if (!L.length) return ''; w.DiarioRaioX?.estilo?.(); estilo(); const r = resumo(L), M = meses(L).slice(0, 6), si = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : ''), sd = (v) => (v > 0 ? '+' : '') + din(v), ds = L.map((x) => x.d).sort();
    const K = [['Stop não respeitado', r.ruins + ' de ' + r.n, 'afastado, retirado ou perda maior que ele', r.ruins ? -1 : 0], ['Resultado delas', r.sabidos ? sd(r.real) : '—', r.sabidos ? 'como você fechou' : 'nada a medir', r.real], ['Se tivesse respeitado', r.sabidos ? sd(r.se) : '—', 'saindo no stop original', r.se], ['Diferença', r.sabidos ? sd(r.dif) : '—', r.dif < 0 ? 'o que custou' : r.dif > 0 ? 'o que a sorte deu' : '', r.dif], ['Sem stop na entrada', r.sem + ' de ' + r.n, r.sem ? 'média de ' + sd(r.semMedia) + ' cada' : 'nenhuma', r.sem ? -1 : 0], ['Com stop na entrada', r.n - r.sem + ' de ' + r.n, r.comMedia != null ? 'média de ' + sd(r.comMedia) + ' cada' : '', 0]];
    const ult = L.filter((x) => RUIM.includes(x.tipo)).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 6);
    return `<section class="v4-card rx37 fs38" aria-label="${E(titulo)}"><h2>${E(titulo)}</h2><small>${L.length} ${L.length === 1 ? 'operação' : 'operações'}, de ${dt(ds[0])} a ${dt(ds.at(-1))}${nota ? ', ' + E(nota) : ''}</small><div class="rx37-g">${K.map(([a, b, c, s]) => `<div><span>${a}</span><b class="${si(s)}">${b}</b><small>${c}</small></div>`).join('')}</div><p class="f">${frase(r, din)}</p>${
      M.length > 1 || r.ruins ? `<table class="fs38-t"><thead><tr><th scope="col">Mês</th><th scope="col">Total</th><th scope="col">Furado</th><th scope="col">Sem stop</th><th scope="col">Diferença</th></tr></thead><tbody>${M.map((m) => `<tr><td>${nomeMes(m.mes)}</td><td>${m.n}</td><td>${m.ruins}</td><td>${m.sem}</td><td class="${si(m.dif)}">${m.sabidos ? sd(m.dif) : '—'}</td></tr>`).join('')}</tbody></table>` : ''}${
      ult.length ? `<table class="fs38-t"><thead><tr><th scope="col">Últimas</th><th scope="col">Fechou em</th><th scope="col">No stop</th></tr></thead><tbody>${ult.map((x) => `<tr><td>${dt(x.d).slice(0, 5)} · ${E(x.at)}<br><span class="sm mut">${NOME[x.tipo]}</span></td><td class="${si(x.pl)}">${sd(x.pl)}</td><td>${x.se == null ? 'não dá para saber' : x.tocou === false ? 'não chegou lá' : sd(x.se)}</td></tr>`).join('')}</tbody></table>` : ''}</section>`;
  }
  return Object.freeze({ FOLGA, doProfit, ler, resumo, meses, frase, html });
});
