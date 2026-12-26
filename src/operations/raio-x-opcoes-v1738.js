/* v1738 — Raio-X das opções: quanto do resultado veio da direção do ativo, da passagem do tempo e da volatilidade.
 * Conta: preço pelo modelo Black-Scholes (o mesmo da Mesa de opções) na entrada e na saída. Os três efeitos agem juntos, então cada um
 * recebe a média do que muda em todas as ordens possíveis (valor de Shapley): a soma fecha exata com o resultado, sem sobra escondida.
 * Estrutura com mais de uma perna: a volatilidade das pernas muda na mesma proporção, que é o que o prêmio líquido permite medir. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioRaioXOpcoes = api; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const M = () => w.DiarioOpcoesMesa || (typeof require === 'function' ? require('./opcoes-mesa-v1518.js') : null);
  const ANO = 365 * 864e5, ORDENS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]], fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const ms = (d) => Date.parse(String(d).length === 10 ? d + 'T12:00' : d), prazo = (venc, em) => Math.max(0, (Date.parse(String(venc).slice(0, 10) + 'T17:00') - em) / ANO);
  /** o: {pernas:[{tp,lado,k,venc,pr,q}], lado, entrada, saida, qtd, mult, S0, S1, dt, dtx, r, custos}. */
  function decompor(o) {
    const B = M(), t0 = ms(o.dt), t1 = ms(o.dtx), Q = +o.qtd, L = (o.pernas || []).filter((l) => +l.q > 0), opc = L.filter((l) => l.tp !== 'A');
    if (!opc.length || opc.some((l) => !(+l.k > 0) || !l.venc)) return { erro: 'falta strike ou vencimento' }; if (!(o.S0 > 0)) return { erro: 'falta o preço do ativo na entrada' }; if (!(o.S1 > 0)) return { erro: 'falta o preço do ativo na saída' };
    if (!fin(t0) || !fin(t1) || t1 < t0) return { erro: 'confira as datas de entrada e saída' }; if (!(Q > 0) || !(+o.entrada >= 0) || !(+o.saida >= 0)) return { erro: 'falta prêmio ou quantidade' };
    const s = o.lado === 'V' ? -1 : 1, iv = []; for (const l of L) { if (l.tp === 'A') { iv.push(0); continue; } const v = B.iv(+l.pr, o.S0, +l.k, prazo(l.venc, t0), o.r, l.tp); if (v == null) return { erro: 'o prêmio de entrada não combina com o preço do ativo informado' }; iv.push(v); }
    const f = (S, em, d) => L.reduce((a, l, i) => a + (l.lado === 'V' ? -1 : 1) * (+l.q / Q) * (l.tp === 'A' ? S : B.bs(S, +l.k, prazo(l.venc, em), o.r, Math.max(1e-4, iv[i] * (1 + d)), l.tp)), 0);
    const N0 = f(o.S0, t0, 0), N1 = s * +o.saida, vivas = opc.some((l) => prazo(l.venc, t1) > 0); if (Math.abs(N0 - s * +o.entrada) > Math.max(0.02, Math.abs(+o.entrada) * 0.02)) return { erro: 'o prêmio líquido não bate com a soma das pernas' };
    // volatilidade da saída: a menor mudança, para mais ou para menos, que explica o prêmio
    let d1 = 0, achou = !vivas; if (vivas) { const g = (d) => f(o.S1, t1, d) - N1; if (Math.abs(g(0)) < 1e-9) achou = true; else for (let p = 0.02; p < 9 && !achou; p += 0.02) for (const [a, b] of [[p - 0.02, p], [-(p - 0.02), -p]]) { if (b <= -0.98) continue; if (g(a) * g(b) <= 0) { let x = a, y = b; for (let i = 0; i < 60; i++) { const m = (x + y) / 2; g(x) * g(m) <= 0 ? (y = m) : (x = m); } d1 = (x + y) / 2; achou = true; break; } } }
    const de = [o.S0, t0, 0], ate = [o.S1, t1, d1], ef = [0, 0, 0]; for (const ord of ORDENS) { const x = [...de]; let v = N0; for (const i of ord) { x[i] = ate[i]; const n = f(x[0], x[1], x[2]); ef[i] += (n - v) / 6; v = n; } }
    const K = Q * (+o.mult || 1), fim = f(o.S1, t1, d1), media = (v) => { const y = v.filter((_, i) => L[i].tp !== 'A'); return y.reduce((a, b) => a + b, 0) / y.length; };
    return { direcao: ef[0] * K, tempo: ef[1] * K, vol: ef[2] * K, outros: (N1 - fim) * K, custos: -(+o.custos || 0), total: (N1 - s * +o.entrada) * K - (+o.custos || 0), iv0: media(iv), iv1: vivas && achou ? media(iv) * (1 + d1) : null, dias: (t1 - t0) / 864e5, S0: o.S0, S1: o.S1, fora: !achou };
  }
  function somar(l) { const o = { n: 0, direcao: 0, tempo: 0, vol: 0, outros: 0, custos: 0, total: 0 }; for (const x of l) if (x && !x.erro) { o.n++; for (const k of ['direcao', 'tempo', 'vol', 'outros', 'custos', 'total']) o[k] += x[k]; } return o; }
  const NOME = { direcao: 'a direção do ativo', tempo: 'a passagem do tempo', vol: 'a volatilidade' };
  /** Uma frase: quem mais ajudou e quem mais atrapalhou. */
  function frase(x, din) {
    const p = Object.keys(NOME).map((k) => [k, x[k]]).sort((a, b) => b[1] - a[1]), a = p[0], z = p[2], lim = Math.max(1, Math.abs(x.total) * 0.02), B = NOME;
    const maiu = (s) => s[0].toUpperCase() + s.slice(1); if (a[1] <= lim) return 'Direção, tempo e volatilidade: nenhum dos três ajudou.'; if (z[1] >= -lim) return `Quem mais ajudou foi ${B[a[0]]}: ${din(a[1])}. Nada atrapalhou de verdade.`;
    return x.total >= 0 ? `${maiu(B[a[0]])} deu ${din(a[1])} e pagou o que ${B[z[0]]} tirou (${din(-z[1])}).` : `${maiu(B[a[0]])} ajudou com ${din(a[1])}, mas ${B[z[0]]} tirou ${din(-z[1])}.`;
  }
  const P = (v) => (v == null ? '—' : Math.round(v * 100) + '%'), N2 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function grade(x, din, det) {
    const si = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : ''), sd = (v) => (v > 0 ? '+' : '') + din(v), l = [['Direção do ativo', x.direcao, det ? `foi de ${N2(x.S0)} para ${N2(x.S1)}` : 'o ativo subir ou cair'], ['Tempo', x.tempo, det ? (x.dias < 1 ? 'menos de 1 dia na operação' : Math.round(x.dias) + (Math.round(x.dias) === 1 ? ' dia' : ' dias') + ' na operação') : 'o prêmio derrete todo dia'], ['Volatilidade', x.vol, det ? (x.iv1 == null ? 'era ' + P(x.iv0) + ' na entrada' : `foi de ${P(x.iv0)} para ${P(x.iv1)}`) : 'o prêmio ficar mais caro ou barato'], ['Resultado', x.total, x.custos ? 'com ' + din(-x.custos) + ' de custos' : 'sem custos lançados']];
    if (Math.abs(x.outros) > 0.5) l.splice(3, 0, ['Fora do modelo', x.outros, 'preço da saída longe do teórico']); return `<div class="rx37-g">${l.map(([a, v, c]) => `<div><span>${a}</span><b class="${si(v)}">${sd(v)}</b><small>${c}</small></div>`).join('')}</div>`;
  }
  return Object.freeze({ decompor, somar, frase, grade });
});
