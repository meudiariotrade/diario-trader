/* v1843 — Revisão da semana pela Áurea: o que deu certo, o que custou caro e onde a execução saiu do plano.
 * Tudo no aparelho, sem IA e sem rede. O plano é o que o dono gravou (trava e plano por contrato); regra não gravada não é cobrada.
 * Cada operação fora do plano entra uma vez só na conta: bloqueada pelo plano, conta inteira; só grande demais, conta a parte que passou.
 * Resultado de uma semana é amostra pequena: a revisão aponta o que houve, não diz que o método funciona. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioRevisaoSemana = api; })(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const M = () => root.DiarioMeusTrades || (typeof require === 'function' ? require('./meus-trades-v1838.js') : null);
  const PONTO = { WIN: 1, WDO: 1 }, NOME = { limite: 'abertas depois de bater a perda do dia', entradas: 'acima do número de entradas do dia', pausa: 'abertas durante a pausa depois de uma perda', aumento: 'abertas com outra do mesmo ativo em andamento', contratos: 'com mais contratos do que o plano' };
  const FOCO = { limite: 'Feche a plataforma assim que bater a perda do dia.', entradas: 'Conte as entradas. Chegou ao número do plano, encerre o dia.', pausa: 'Depois de uma perda, saia da tela e só volte quando a pausa acabar.', aumento: 'Faça um trade por vez. Só abra outro quando o primeiro fechar.', contratos: 'Confira o número de contratos antes de enviar a ordem.' };
  const dia = (x) => String(x.dt || x.dtx || x.d).slice(0, 10);

  /** L: operações do dia (D/T) na ordem de entrada. Devolve [{x, regras[], custo}] só das que saíram do plano. */
  function foraDoPlano(L, K) {
    const { minutos } = M().util, out = [], porDia = new Map(); for (const x of L) if (x.tipo !== 'S' && x.tipo !== 'O') { const d = dia(x); porDia.has(d) ? porDia.get(d).push(x) : porDia.set(d, [x]); }
    for (const D of porDia.values()) { D.sort((a, b) => String(a.dt).localeCompare(String(b.dt)));
      D.forEach((x, i) => {
        const hora = /T\d\d:\d\d/.test(x.dt || ''), mini = !!PONTO[x.at], antes = hora ? D.filter((o) => o !== x && /T\d\d:\d\d/.test(o.dtx || '') && o.dtx <= x.dt) : [], R = [];
        if (K.pctr > 0 && mini) { const p = antes.filter((o) => PONTO[o.at] && o.q > 0).reduce((s, o) => s + o.pl / o.q, 0); if (p <= -K.pctr) R.push('limite'); }
        if (K.maxTr > 0 && i >= K.maxTr) R.push('entradas');
        if (K.pausaMin > 0 && antes.some((o) => { const m = minutos(o.dtx, x.dt); return o.pl < 0 && m >= 0 && m < K.pausaMin; })) R.push('pausa');
        if (K.semAum && mini && hora && D.some((o) => o !== x && o.at === x.at && o.dt < x.dt && o.dtx > x.dt)) R.push('aumento');
        const sl = mini ? K['sl' + x.at] || 0 : 0, dist = x.st > 0 && x.ent > 0 ? Math.abs(x.ent - x.st) : 0, qm = mini ? (sl > 0 && dist > sl && K.qs > 0 ? K.qs : K.qn || 0) : 0, passou = qm > 0 && x.q > qm;
        if (passou) R.push('contratos'); if (!R.length) return;
        out.push({ x, regras: R, custo: R.some((r) => r !== 'contratos') ? x.pl : x.pl * (1 - qm / x.q) });
      }); }
    return out;
  }
  /** p: {L (todas as encerradas), K (plano), de, ate, fiscal}. Puro. */
  function analisar(p) {
    const { soma, agrupar, somaDias } = M().util, W = p.L.filter((x) => x.d >= p.de && x.d <= p.ate), A = p.L.filter((x) => x.d >= somaDias(p.de, -7) && x.d <= somaDias(p.de, -1)), v = (l) => soma(l.map((x) => x.pl)), t = (l) => ({ n: l.length, total: v(l), acerto: l.length ? l.filter((x) => x.pl > 0).length / l.length : null, dias: new Set(l.map((x) => x.d)).size });
    const K = p.K || {}, tem = !!(K.pctr || K.maxTr || K.qn || K.semAum), fora = tem ? foraDoPlano(W, K) : [], regras = Object.keys(NOME).map((r) => { const l = fora.filter((f) => f.regras.includes(r)); return { r, n: l.length, total: soma(l.map((f) => (r === 'contratos' && f.regras.length === 1 ? f.custo : f.x.pl))) }; }).filter((r) => r.n).sort((a, b) => a.total - b.total);
    const G = [['setup', (x) => x.setup || null], ['horário', (x) => (x.tipo !== 'S' && /T\d\d:/.test(x.dt || '') ? 'das ' + x.dt.slice(11, 13) + 'h às ' + String((+x.dt.slice(11, 13) + 1) % 24).padStart(2, '0') + 'h' : null)], ['ativo', (x) => x.at]].map(([k, f]) => [k, agrupar(W, f).sort((a, b) => b.total - a.total)]);
    const bons = G.map(([k, g]) => ({ k, g: g[0], outros: g.length > 1 })).filter((b) => b.g && b.g.total > 0 && b.outros), ruins = G.map(([k, g]) => ({ k, g: g.at(-1), outros: g.length > 1 })).filter((b) => b.g && b.g.total < 0 && b.outros);
    const erro = agrupar(W.filter((x) => x.err && x.err !== 'Nenhum'), (x) => x.err).sort((a, b) => a.total - b.total)[0], F = root.DiarioFiscalStop, st = F ? F.resumo(W.filter((x) => x.reg).map((x) => F.ler(x.reg))) : null;
    return { de: p.de, ate: p.ate, ...t(W), antes: t(A), temPlano: tem, fora, regras, custoFora: soma(fora.map((f) => f.custo)), bons, ruins, melhor: W.reduce((a, b) => (!a || b.pl > a.pl ? b : a), null), pior: W.reduce((a, b) => (!a || b.pl < a.pl ? b : a), null), erro: erro && erro.total < 0 ? erro : null, stop: st && st.ruins ? st : null, semStop: st ? st.sem : 0 };
  }
  function foco(a) {
    const r = a.regras.find((x) => x.total < 0) || a.regras[0], custoStop = a.stop && a.stop.sabidos ? -a.stop.dif : 0;
    if (custoStop > 0 && custoStop > -(r ? r.total : 0)) return 'Deixe o stop onde ele nasceu. Mexer nele foi o que mais custou.';
    if (r) return FOCO[r.r]; if (a.erro && a.erro.total < 0) return `Ataque um erro só: "${a.erro.k}".`;
    if (a.semStop) return 'Registre o stop já na entrada de todas as operações.'; return a.temPlano ? 'Repita a execução desta semana: nada saiu do plano.' : 'Grave o seu plano, para a próxima revisão dizer o que saiu dele.';
  }
  const lin = (g) => { const U = M().util; return `${g.k}, com ${U.cin(g.total)} em ${U.ops(g.n)} e acerto de ${U.pct(g.acerto)}`; };
  const quando = (a, U) => 'de ' + U.dBr(a.de).slice(0, 5) + ' a ' + U.dBr(a.ate).slice(0, 5);
  /** Frases prontas, as mesmas no chat e na tela. */
  function frases(a) {
    const U = M().util, { din, cin, ops, pct, dBr } = U, res = Math.abs(a.total) < 0.005 ? 'Você ficou no zero a zero' : `Você ${a.total > 0 ? 'ganhou' : 'perdeu'} ${din(Math.abs(a.total))}`, certo = [], caro = [], plano = [], nf = a.fora.length;
    for (const b of a.bons.slice(0, 2)) certo.push(`Melhor ${b.k}: ${lin(b.g)}.`); if (!a.bons.length && a.melhor && a.melhor.pl > 0) certo.push(`Melhor operação: ${a.melhor.at} em ${dBr(a.melhor.d)}, ${cin(a.melhor.pl)}.`);
    if (a.pior && a.pior.pl < 0) caro.push(`Pior operação: ${a.pior.at} em ${dBr(a.pior.d)}, ${cin(a.pior.pl)}.`); if (a.ruins[0]) caro.push(`Pior ${a.ruins[0].k}: ${lin(a.ruins[0].g)}.`);
    if (a.erro) caro.push(`Erro marcado que mais custou: ${a.erro.k}, ${cin(a.erro.total)} em ${ops(a.erro.n)}.`);
    if (a.stop) caro.push(a.stop.sabidos ? (a.stop.dif < 0 ? `Não respeitar o stop custou ${din(-a.stop.dif)}.` : 'O stop foi mexido, e desta vez isso não custou dinheiro.') : `O stop foi mexido em ${ops(a.stop.ruins)}, mas não dá para saber quanto custou.`);
    for (const r of a.regras) plano.push(`${ops(r.n)} ${r.n === 1 ? NOME[r.r].replace(/^abertas/, 'aberta') : NOME[r.r]}: ${cin(r.total)}.`);
    const fora = !a.temPlano ? 'Você ainda não gravou o seu plano, então não dá para dizer o que saiu dele.' : !nf ? 'Nenhuma operação saiu do seu plano.' : `Fora do plano: ${ops(nf)}, que ${nf === 1 ? 'somou' : 'somaram'} ${cin(a.custoFora)}. ${a.custoFora < 0 ? `Sem ${nf === 1 ? 'ela' : 'elas'}, a semana ficaria em ${cin(a.total - a.custoFora)}.` : 'Deu dinheiro desta vez, mas continua sendo regra quebrada.'}`;
    return { titulo: `${res} em ${ops(a.n)}, com acerto de ${pct(a.acerto)}.`, fora, certo, caro, plano, foco: foco(a), antes: a.antes.n ? `Na semana anterior: ${cin(a.antes.total)} em ${ops(a.antes.n)}, acerto de ${pct(a.antes.acerto)}.` : '', aviso: a.n < M().MIN ? 'Uma semana é amostra pequena: serve para corrigir a execução, não para julgar o método.' : '' };
  }
  function semanaDe(hoje, passada) { const { somaDias } = M().util, seg = somaDias(hoje, -((new Date(hoje + 'T12:00:00Z').getUTCDay() + 6) % 7)); return passada ? { de: somaDias(seg, -7), ate: somaDias(seg, -1) } : { de: seg, ate: somaDias(seg, 6) }; }
  /** fontes: {hoje, trades(), planoSemana()}. */
  function responder(it, fontes) {
    const U = M().util, L = fontes.trades(), K = fontes.planoSemana(); let s = semanaDe(fontes.hoje, it.passada), a = analisar({ L, K, ...s }), nota = '';
    if (!a.n && !it.passada) { const p = semanaDe(fontes.hoje, true), b = analisar({ L, K, ...p }); if (b.n) { a = b; nota = 'Nesta semana ainda não há operação encerrada; esta é a semana passada.'; } }
    if (!a.n) return U.RESP('Revisão da semana', 'alta', `Não há operação encerrada ${quando(a, U)}.`, L.length ? 'Importe o Histórico de Ordens do Profit, se você operou.' : 'O diário ainda não tem operação encerrada.');
    const f = frases(a);
    return U.RESP('Revisão da semana ' + quando(a, U), a.temPlano ? 'alta' : 'média', f.titulo + '\n' + f.fora, 'Foco da próxima semana: ' + f.foco[0].toLowerCase() + f.foco.slice(1), { fatos: [...f.certo.map((x) => 'Deu certo. ' + x), ...f.caro.map((x) => 'Custou caro. ' + x), ...f.plano.map((x) => 'Saiu do plano. ' + x), f.antes].filter(Boolean), o_que_observar: [nota, a.semStop ? `${U.ops(a.semStop)} sem stop registrado: registre já na entrada.` : ''].filter(Boolean), explicacao: [f.aviso, 'Conta feita no aparelho, já com os custos registrados. Nenhum trade foi enviado para a IA.', a.temPlano ? 'Uma operação que quebra mais de uma regra aparece em cada uma delas, mas entra uma vez só no total.' : ''].filter(Boolean) });
  }
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** Cartão da tela Revisão da semana. */
  function html(a) {
    if (!a.n) return ''; const f = frases(a), bl = (t, l) => (l.length ? `<h3 style="margin:14px 0 4px;font-size:14px;text-transform:none;letter-spacing:0;color:var(--gf-tx2)">${t}</h3><ul style="margin:0;padding-left:18px;line-height:1.55">${l.map((x) => `<li>${E(x)}</li>`).join('')}</ul>` : '');
    return `<section class="card" aria-label="Leitura da Áurea" data-semana-aurea style="margin-bottom:12px;padding:14px;font-variant-numeric:tabular-nums"><div role="heading" aria-level="2" style="margin:0 0 6px;font-size:18px;font-weight:600">Leitura da Áurea</div><p style="margin:0 0 6px"><b>${E(f.titulo)}</b></p><p style="margin:0">${E(f.fora)}</p>${bl('O que deu certo', f.certo)}${bl('O que custou caro', f.caro)}${bl('Onde saiu do plano', f.plano)}<div style="margin:14px 0 0;padding:10px 12px;border-radius:12px;background:var(--gf-l2)"><b>Foco da próxima semana.</b> ${E(f.foco)}</div>${f.antes || f.aviso ? `<p class="sm mut" style="margin:10px 0 0">${E([f.antes, f.aviso].filter(Boolean).join(' '))}</p>` : ''}</section>`;
  }
  return Object.freeze({ analisar, foraDoPlano, frases, foco, semanaDe, responder, html });
});
