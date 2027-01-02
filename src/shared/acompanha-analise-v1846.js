/* v1846 — O que aconteceu depois de uma análise salva (DiarioAcompanhaAnalise). Puro: a mesma conta no app e no aviso do celular.
 * a: {dia: último candle fechado da leitura, px, lado: 'alta'|'baixa'|null, g: gatilho, s: stop, al: [3 alvos], ok: alvos já batidos ao salvar, acionado}
 * rows: candles diários [t(s ou ms), o, h, l, c]. Só vale candle DEPOIS de a.dia.
 * Regras: armado precisa passar do gatilho; se perder o stop antes, a análise não acionou. Acionado: alvo e stop na ordem em que o preço chegou.
 * No mesmo dia com alvo novo e stop não dá para saber a ordem: conta como stop e diz isso. Desdobramento depois da análise corrige os níveis. */
;(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; root.DiarioAcompanhaAnalise = api; })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const NOMES = ['61,8%', '100%', '161,8%'], r2 = (v) => Math.round(v * 100) / 100, dd = (s) => !s ? '' : s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
  const p1 = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  function velas(rows) {
    const m = new Map(); for (const x of Array.isArray(rows) ? rows : []) { let t = +x?.[0]; const v = [+x?.[1], +x?.[2], +x?.[3], +x?.[4]]; if (!(t > 0) || !v.every((n) => n > 0)) continue; if (t < 1e12) t *= 1000; m.set(new Date(t - 3 * 36e5).toISOString().slice(0, 10), { h: v[1], l: v[2], c: v[3] }); }
    return [...m].map(([d, x]) => ({ d, ...x })).sort((a, b) => a.d.localeCompare(b.d));
  }
  function acompanhar(a, rows) {
    if (!a?.dia || !(a.px > 0)) return null; const V = velas(rows), base = V.find((x) => x.d === a.dia); if (!base) return null;
    const raz = base.c / a.px, k = Math.abs(raz - 1) > 0.05 ? raz : 1, D = V.filter((x) => x.d > a.dia), u = D.at(-1) || base, out = { pregoes: D.length, ate: u.d, px: r2(u.c), ret: r2((u.c / (a.px * k) - 1) * 100), ajuste: k === 1 ? null : r2(k), alvos: [], evento: null };
    if (!a.lado || !(a.g > 0) || !(a.s > 0)) return fim(out, D.length ? 'sem_pivo' : 'novo', a);
    const d = a.lado === 'alta' ? 1 : -1, g = a.g * k, s = a.s * k, al = (a.al || []).map((v) => v * k), ja = Math.max(0, +a.ok || 0); let on = !!a.acionado, n = ja, est = on ? 'andamento' : 'aguardando';
    for (const x of D) {
      const fav = d > 0 ? x.h : x.l, contra = d > 0 ? x.l : x.h, st = d * (contra - s) < 0; if (!on) { if (!(d * (fav - g) > 0)) { if (st) { est = 'invalidado'; out.evento = x.d; break; } continue; } on = true; est = 'andamento'; out.acionou = x.d; out.evento = x.d; }
      const novo = al.filter((v, i) => i >= n && d * (fav - v) >= 0).length; if (st) { est = 'stop'; out.stop = x.d; out.evento = x.d; out.duvida = novo > 0; break; }
      for (let i = 0; i < novo; i++) out.alvos.push({ nome: NOMES[n + i], d: x.d }); if (novo) { n += novo; out.evento = x.d; } if (al.length && n >= al.length) { est = 'concluido'; break; }
    }
    out.n = n; return fim(out, est, a);
  }
  const FINAIS = ['invalidado', 'stop', 'concluido'];
  function fim(o, est, a) {
    const ult = o.alvos.at(-1), jaN = Math.max(0, +a.ok || 0), var1 = `Preço ${p1(o.ret)} desde a análise, em ${o.pregoes} ${o.pregoes === 1 ? 'pregão' : 'pregões'}.`;
    const [titulo, frase] = { novo: ['Sem pregão novo ainda', 'Confiro a partir do próximo pregão.'], sem_pivo: ['Sem pivô para conferir', var1], aguardando: ['Ainda não acionou', o.pregoes ? 'O preço não passou do gatilho. ' + var1 : 'Confiro a partir do próximo pregão.'], invalidado: ['Não acionou', `Perdeu o stop em ${o.evento ? dd(o.evento) : ''}, antes do gatilho.`],
      andamento: ult ? ['Chegou ao alvo ' + ult.nome, `Em ${dd(ult.d)}. ${var1}`] : [o.pregoes ? 'Em andamento' : 'Sem pregão novo ainda', o.pregoes ? (o.acionou ? `Acionou em ${dd(o.acionou)}. ` : '') + (jaN ? 'Nenhum alvo novo e nem stop. ' : 'Nem alvo nem stop até agora. ') + var1 : 'Confiro a partir do próximo pregão.'],
      concluido: ['Concluiu os alvos', `O último foi em ${ult ? dd(ult.d) : ''}.`], stop: ult ? [`Chegou ao alvo ${ult.nome} e depois bateu no stop`, `Alvo em ${dd(ult.d)}; stop em ${dd(o.stop)}.`] : ['Bateu no stop', `Em ${o.stop ? dd(o.stop) : ''}.` + (o.duvida ? ' No mesmo dia o preço também tocou um alvo; não dá para saber qual veio antes.' : jaN ? ' Não fez alvo novo depois da análise.' : ' Não chegou ao primeiro alvo.')] }[est];
    return { ...o, estado: est, final: FINAIS.includes(est), titulo, frase: frase + (o.ajuste ? ' Níveis corrigidos por desdobramento ou grupamento.' : '') };
  }
  /** Primeiro pregão com 30 dias ou mais desde a análise? dia = pregão de hoje; ant = pregão anterior. */
  const fezUmMes = (em, ant, dia) => { const m = new Date(Date.parse(String(em).slice(0, 10) + 'T12:00:00Z') + 30 * 864e5).toISOString().slice(0, 10); return dia >= m && ant < m; };
  return Object.freeze({ acompanhar, velas, fezUmMes, NOMES });
});
