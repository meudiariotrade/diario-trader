/* v1796 — Áurea ligada aos dados do app.
 * A pergunta do chat passa por aqui antes de ir para a IA. Cada tema do app que a pergunta toca entra no texto da IA com os
 * mesmos números da tela, lidos das mesmas rotas (DiarioPublico, que já guarda e divide os pedidos):
 *   Sazonalidade do Brasil e dos EUA (Pulso e Mercado › Sazonalidade), sentimento e veredito do Pulso, fluxo estrangeiro (Fluxo),
 *   "É topo?" (Tempo), cotações da barra e do Terminal (DiarioMarketData, Profit primeiro), Agenda e Notícias (DiarioMesaTV).
 * Código calcula, IA interpreta: a pergunta de sazonalidade sai com a conta pronta em `direta` (média, mediana, vezes que subiu,
 * melhor, pior, dia a dia), que o chat mostra como "Resposta direta", sem a IA mexer no número.
 * Nada vai para o Supabase; nenhum pedido novo além das rotas públicas que as telas já usam, e só quando a pergunta pede.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioAureaDadosApp = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const VERSAO = 1796;
  const nrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const fin = (x) => x != null && x !== '' && Number.isFinite(Number(x));
  const pct = (x, casas = 2) => { if (!fin(x)) return '—'; const r = +(+x).toFixed(casas); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%'; };
  const num = (x, casas = 2) => (fin(x) ? (+x).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) : '—');
  const dm = (d) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) : '');
  const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MES_TXT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };

  /* ---------- o que a pergunta pede ---------- */
  const RE_US = /\b(s ?& ?p|sp ?500|spx|s&p 500|nasdaq|ndx|dow jones|russell|eua|estados unidos|americ\w*|wall street|bolsa de nova york)\b/;
  const RE_BR = /\b(ibov\w*|bolsa brasileira|b3|brasil\w*|win|indice futuro|dolar|wdo|cambio)\b/;
  const RE_SAZ = /\b(sazonal\w*|historicamente|historico|em media|na media|medias?|costuma\w*|geralmente|normalmente|tipicamente|vezes (que )?(subiu|caiu)|quantas vezes|ano a ano|todo ano|nos ultimos \d+ anos)\b/;
  const NUM = '(\\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)';
  const PREG = '(?:pregoes|pregao|sessoes|sessao|dias uteis|dias|dias de pregao)';
  function nDe(t) { const n = /^\d+$/.test(t) ? +t : EXTENSO[t]; return n >= 1 && n <= 10 ? n : null; }
  /* "últimos 5 pregões do ano", "5 últimos pregões", "5 pregões finais de dezembro", "primeiros 3 pregões de janeiro" */
  function nJanela(n, palavra) {
    const m = new RegExp('\\b' + palavra + '\\w*\\s+' + NUM + '\\s+' + PREG + '\\b').exec(n) || new RegExp('\\b' + NUM + '\\s+' + palavra + '\\w*\\s+' + PREG + '\\b').exec(n)
      || (palavra === 'ultim' ? new RegExp('\\b' + NUM + '\\s+' + PREG + '\\s+finais\\b').exec(n) : null);
    return m ? nDe(m[1]) : null;
  }
  function janelaFimAno(n) {
    let k = nJanela(n, 'ultim');
    if (k && /\b(ano|dezembro|finais|natal|fim)\b/.test(n)) return { tipo: 'ult', n: k };
    k = nJanela(n, 'primeir');
    if (k && /\b(ano|janeiro)\b/.test(n)) return { tipo: 'pri', n: k };
    if (/\b(papai noel|santa claus|rally de natal|rali de natal)\b/.test(n)) return { tipo: 'natal' };
    if (/\befeito janeiro\b/.test(n)) return { tipo: 'jan' };
    if (/\b(segunda|ultima) quinzena\b/.test(n)) return { tipo: 'quinzena' };
    if (/\b(fim|final|virada) d[eo] ano\b|\brally de fim\b/.test(n)) return { tipo: 'fim' };
    return null;
  }
  function interpretar(q) {
    const n = nrm(q);
    const fa = janelaFimAno(n);
    const us = RE_US.test(n), br = RE_BR.test(n) || !us;
    const mesIdx = MESES.findIndex((m) => new RegExp('\\b' + m + '\\b').test(n));
    const temas = new Set();
    const saz = !!fa || (RE_SAZ.test(n) && (mesIdx >= 0 || /\b(ano|mes|copom|eleic\w*|turno|midterm|ciclo presidencial)\b/.test(n))) || /\bsazonal/.test(n);
    if (saz) { if (br) temas.add('saz_br'); if (us) temas.add('saz_us'); }
    if (/\b(sentimento|medo|ganancia|fear|greed|pulso|humor do mercado|euforia|panico)\b/.test(n)) temas.add('pulso');
    if (/\b(juros?|selic|copom|fed|fomc|inflacao|ipca|focus|treasur\w*|politica monetaria|macro\w*|cenarios? economic\w*|recessao)\b/.test(n) && !saz) temas.add('economia'); // v1833
    if (/\b(fluxo|estrangeir\w*|gringo\w*|investidor(es)? estrangeir\w*|capital externo)\b/.test(n)) temas.add('fluxo');
    if (/\b(topo|bolha|benner|cape|bolsa cara|crash|maquina do tempo|crise de \d{4}|1929|2000|2008)\b/.test(n)) temas.add('tempo');
    if (/\b(agenda|calendario|noticia\w*|manchete\w*|hoje|agora|divulgad\w*|payroll|fomc|cpi|ipca)\b/.test(n) || (/\b(copom|fed)\b/.test(n) && !saz)) temas.add('agenda');
    if (/\b(cotac\w*|preco|quanto (esta|ta|fechou|abriu)|agora|hoje|neste momento|ao vivo)\b/.test(n)) temas.add('terminal');
    const ativo = /\bdolar|wdo|cambio\b/.test(n) && !/\bibov/.test(n) ? 'dolar' : /\bbanc/.test(n) ? 'bancos' : /\bcommodit/.test(n) ? 'commod' : /\bconsumo\b/.test(n) ? 'consumo' : /\beletric/.test(n) ? 'eletricas' : /\bimobili|construtor/.test(n) ? 'imob' : 'ibov';
    const usAtivo = /\bnasdaq|ndx\b/.test(n) ? 'ndx' : /\bdow\b/.test(n) ? 'dji' : /\brussell\b/.test(n) ? 'rut' : 'spx';
    const sazTipo = fa ? fa : /\bcopom\b/.test(n) && saz ? { tipo: 'copom' } : /\b(eleic\w*|turno)\b/.test(n) && saz ? { tipo: 'eleicao' } : mesIdx >= 0 ? { tipo: 'mes', m: mesIdx + 1 } : saz ? { tipo: 'geral' } : null;
    return { temas: [...temas], ativo, usAtivo, saz: sazTipo, br, us };
  }

  /* ---------- contas (o número que a tela mostra) ---------- */
  function stats(lista) {
    const v = lista.filter((x) => fin(x.v));
    if (!v.length) return null;
    const o = v.map((x) => +x.v).sort((a, b) => a - b), k = o.length >> 1;
    const media = o.reduce((t, x) => t + x, 0) / o.length;
    const melhor = v.reduce((a, b) => (+b.v > +a.v ? b : a)), pior = v.reduce((a, b) => (+b.v < +a.v ? b : a));
    return { qtd: v.length, media, mediana: o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2, sobe: v.filter((x) => +x.v > 0).length, pos: Math.round((v.filter((x) => +x.v > 0).length / v.length) * 100), melhor, pior, de: Math.min(...v.map((x) => x.ano)), ate: Math.max(...v.map((x) => x.ano)) };
  }
  const ret = (a, b) => (fin(a) && fin(b) && +a > 0 ? (b / a - 1) * 100 : null);
  /** Últimos N pregões do ano ou primeiros N de janeiro, ano a ano e dia a dia, a partir dos fechamentos da virada. */
  function calcVirada(fim, ativo, tipo, n) {
    const linhas = [], porDia = Array.from({ length: n }, () => []);
    for (const l of fim?.anos || []) {
      const v = l.virada, s = v?.[ativo];
      if (!v || !Array.isArray(s)) continue;
      const iU = v.d.indexOf(v.ultimo);
      if (iU < 0) continue;
      const i0 = tipo === 'ult' ? iU - n : iU, i1 = tipo === 'ult' ? iU : iU + n;
      if (i0 < 0 || i1 >= v.d.length || !String(v.d[i1]).startsWith(tipo === 'ult' ? String(l.ano) : String(l.ano + 1))) continue;
      const r = ret(s[i0], s[i1]);
      if (r == null) continue;
      linhas.push({ ano: l.ano, v: r, de: v.d[i0], ate: v.d[i1] });
      for (let k = 1; k <= n; k++) { const x = ret(s[i0 + k - 1], s[i0 + k]); if (x != null) porDia[k - 1].push({ ano: l.ano, v: x }); }
    }
    if (!linhas.length) {
      // payload antigo (sem os fechamentos): só as janelas prontas
      const k = tipo === 'ult' && n === 5 ? 'ult5' : null;
      for (const l of fim?.anos || []) if (k && fin(l[k]?.[ativo])) linhas.push({ ano: l.ano, v: +l[k][ativo] });
    }
    return { linhas, st: stats(linhas), porDia: porDia.map((x, i) => ({ dia: i + 1, st: stats(x) })) };
  }
  function calcJanela(fim, ativo, k) {
    const linhas = (fim?.anos || []).filter((l) => fin(l[k]?.[ativo])).map((l) => ({ ano: l.ano, v: +l[k][ativo] }));
    return { linhas, st: stats(linhas) };
  }
  function ultimos10(linhas) { const a = [...linhas].sort((x, y) => y.ano - x.ano).slice(0, 10); return stats(a); }

  const NOME_ATIVO = { ibov: 'Ibovespa', dolar: 'dólar (PTAX)', bancos: 'bancos (média de ITUB4, BBDC4, BBAS3)', commod: 'commodities (média de VALE3, PETR4, GGBR4, CSNA3)', consumo: 'consumo', eletricas: 'elétricas', imob: 'imobiliário', spx: 'S&P 500', ndx: 'Nasdaq 100', dji: 'Dow Jones', rut: 'Russell 2000' };
  function fraseStats(st, rotulo) {
    if (!st) return '';
    return `${rotulo} (${st.de}–${st.ate}, ${st.qtd} anos): média ${pct(st.media)}, mediana ${pct(st.mediana)}, subiu em ${st.sobe} de ${st.qtd} anos (${st.pos}%). Melhor ${st.melhor.ano} (${pct(st.melhor.v)}), pior ${st.pior.ano} (${pct(st.pior.v)}).`;
  }
  /** Retorno do ano corrente na mesma janela, até o último fechamento (o ano ainda não terminou). */
  function parcialAtual(fim, ativo, n) {
    const a = fim?.atual, s = a?.[ativo];
    if (!a || !Array.isArray(s) || !n) return '';
    const S = root.DiarioSessoes;
    let ult = null;
    try { for (let d = `${a.ano}-12-31`; d >= `${a.ano}-12-20`; d = S.shift(d, -1)) if (S.tradingDay('B3', d)) { ult = d; break; } } catch {}
    if (!ult) return '';
    const futuros = [];
    try { for (let d = S.shift(a.ate, 1); d <= ult; d = S.shift(d, 1)) if (S.tradingDay('B3', d)) futuros.push(d); } catch { return ''; }
    const iA = a.d.indexOf(a.ate), i0 = iA - (n - futuros.length);
    if (i0 < 0 || iA < 0) return '';
    if (futuros.length >= n) return `Em ${a.ano}, os ${n} últimos pregões ainda não começaram (o último pregão do ano é ${dm(ult)}).`;
    const r = ret(a[ativo][i0], a[ativo][iA]);
    return r == null ? '' : `Em ${a.ano} a janela vai até ${dm(ult)}; do fechamento de ${dm(a.d[i0])} até ${dm(a.ate)} o ${NOME_ATIVO[ativo] || ativo} fez ${pct(r)}${futuros.length ? (futuros.length > 1 ? ` e faltam ${futuros.length} pregões` : ' e falta 1 pregão') : ''}.`;
  }

  /** v1800: o código diz qual pregão se destaca, com empates (a IA errava o empate). */
  function lista(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1]; }
  function destaqueDias(dias, lab) {
    if (dias.length < 2) return '';
    const maxPos = Math.max(...dias.map((x) => x.st.pos)), maxMed = Math.max(...dias.map((x) => x.st.media));
    const fr = dias.filter((x) => x.st.pos === maxPos).map(lab), md = dias.filter((x) => Math.abs(x.st.media - maxMed) < 0.005).map(lab);
    const tFr = fr.length === dias.length ? `Todos os pregões subiram na mesma frequência (${maxPos}% dos anos).` : `Subiu com mais frequência: ${lista(fr)} (${maxPos}% dos anos${fr.length > 1 ? ', empatados' : ''}).`;
    return `${tFr} Maior média: ${lista(md)} (${pct(maxMed)}).`;
  }

  /* ---------- textos por tema ---------- */
  function sazBr(d, it) {
    if (!d?.fim_ano && !d?.mes) return { texto: '', direta: '' };
    const ativo = it.ativo, nome = NOME_ATIVO[ativo] || ativo, fim = d.fim_ano, linhas = [], s = it.saz || { tipo: 'geral' };
    let direta = '';
    if (s.tipo === 'ult' || s.tipo === 'pri') {
      const c = calcVirada(fim, ativo === 'dolar' ? 'dolar' : 'ibov', s.tipo, s.n);
      const alvo = ativo === 'dolar' ? 'dólar (PTAX)' : 'Ibovespa';
      if (ativo !== 'ibov' && ativo !== 'dolar') linhas.push(`Os fechamentos de cada pregão da virada só existem para Ibovespa e dólar; a conta abaixo é do Ibovespa.`);
      const rot = s.tipo === 'ult' ? `${alvo} nos ${s.n} últimos pregões do ano` : `${alvo} nos ${s.n} primeiros pregões de janeiro`;
      if (c.st) {
        const l10 = ultimos10(c.linhas);
        const lab = (x) => (s.tipo === 'ult' ? (x.dia === s.n ? 'último pregão' : `${s.n - x.dia + 1}º antes do fim`) : `${x.dia}º de jan`);
        const dias = c.porDia.filter((x) => x.st);
        /* v1800: uma linha por pregão, com a frequência dita como frequência (não probabilidade). */
        const diaTxt = dias.map((x) => `• ${lab(x)}: ${pct(x.st.media)} (subiu em ${x.st.pos}% dos anos)`);
        direta = [fraseStats(c.st, rot), l10 && l10.qtd < c.st.qtd ? `Últimos ${l10.qtd} anos: média ${pct(l10.media)}, subiu em ${l10.sobe} de ${l10.qtd}.` : '', diaTxt.length > 1 ? `Média de cada pregão:\n${diaTxt.join('\n')}` : '', diaTxt.length > 1 ? destaqueDias(dias, lab) : '', s.tipo === 'ult' ? parcialAtual(fim, ativo === 'dolar' ? 'dolar' : 'ibov', s.n) : ''].filter(Boolean).join('\n');
        linhas.push(direta, 'Ano a ano: ' + [...c.linhas].sort((a, b) => b.ano - a.ano).map((x) => `${x.ano} ${pct(x.v)}`).join('; ') + '.');
      } else linhas.push(`${rot}: a sazonalidade do app ainda não trouxe os fechamentos da virada (atualiza a cada 12 h).`);
    } else if (['natal', 'jan', 'quinzena', 'fim'].includes(s.tipo) && fim) {
      const ks = s.tipo === 'fim' ? ['dez', 'quinzena', 'ult5', 'natal', 'jan'] : [s.tipo];
      for (const k of ks) {
        const j = (fim.janelas || []).find((x) => x.k === k);
        if (!j) continue;
        const c = calcJanela(fim, ativo, k);
        if (c.st) linhas.push(fraseStats(c.st, `${nome} · ${j.n} (${j.ex})`));
      }
      direta = linhas[0] && s.tipo !== 'fim' ? linhas[0] : '';
    } else if (s.tipo === 'mes' && d.mes) {
      const a = (d.mes.ativos || []).find((x) => x.k === ativo) || (d.mes.ativos || [])[0], m = (a?.mes || []).find((x) => x.m === s.m);
      if (m && m.qtd) {
        const anos = (d.mes.matriz || []).map((r) => ({ ano: r.ano, v: r.m?.[s.m - 1] })).filter((x) => fin(x.v));
        const st = ativo === 'ibov' ? stats(anos) : null;
        direta = st ? fraseStats(st, `${nome} em ${MES_TXT[s.m - 1]}`) : `${a.n} em ${MES_TXT[s.m - 1]} (${m.qtd} anos): média ${pct(m.media)}, mediana ${pct(m.mediana)}, positivo em ${m.pos}% dos anos.`;
        linhas.push(direta);
        const p = d.mes.mes_atual;
        if (p?.m === s.m) { const v = (p.parcial || []).find((x) => x.k === ativo); if (v && fin(v.v)) linhas.push(`${MES_TXT[s.m - 1]} deste ano até agora: ${pct(v.v)}.`); }
      }
    } else if (s.tipo === 'copom' && d.copom) {
      for (const grp of ['corte', 'alta']) {
        for (const j of d.copom[grp] || []) { const a = (j.ativos || []).find((x) => x.k === ativo); if (a?.qtd) linhas.push(`${nome} · Copom ${grp === 'corte' ? 'cortou' : 'subiu'} a Selic · ${j.n} (${j.ex}): média ${pct(a.media)}, mediana ${pct(a.mediana)}, positivo ${a.pos}% (${a.qtd} decisões).`); }
      }
    } else if (s.tipo === 'eleicao' && d.eleicoes) {
      for (const t of ['t1', 't2']) for (const j of d.eleicoes[t]?.resumo || []) { const a = (j.ativos || []).find((x) => x.k === ativo); if (a?.qtd) linhas.push(`${nome} · ${t === 't1' ? '1º' : '2º'} turno · ${j.n} (${j.ex}): média ${pct(a.media)}, positivo ${a.pos}% (${a.qtd} eleições).`); }
    } else {
      const mesAtual = d.mes?.mes_atual?.m, a = (d.mes?.ativos || []).find((x) => x.k === ativo), m = a?.mes?.find((x) => x.m === mesAtual);
      if (m?.qtd) linhas.push(`${nome} em ${MES_TXT[mesAtual - 1]} (mês atual, ${m.qtd} anos): média ${pct(m.media)}, mediana ${pct(m.mediana)}, positivo ${m.pos}%.`);
      for (const j of fim?.janelas || []) { const x = (j.ativos || []).find((y) => y.k === ativo); if (x?.qtd) linhas.push(`${nome} · ${j.n}: média ${pct(x.media)}, positivo ${x.pos}% (${x.qtd} anos).`); }
    }
    if (!linhas.length) return { texto: '', direta: '' };
    return { texto: `[SAZONALIDADE DO BRASIL · tela Mercado › Sazonalidade e Pulso · ${d.fontes || 'Yahoo Finance e Banco Central'} · calculado em ${String(d.gerado || '').slice(0, 10) || 'N/D'}]\n` + linhas.join('\n'), direta };
  }
  function sazUs(d, it) {
    const a = (d?.ativos || []).find((x) => x.k === it.usAtivo && x.status === 'ok') || (d?.ativos || []).find((x) => x.status === 'ok');
    if (!a) return { texto: '', direta: '' };
    const s = it.saz || { tipo: 'geral' }, linhas = [];
    let direta = '';
    const frMes = (m) => { const x = a.mensal?.[m - 1]; return x?.n ? `${a.n} em ${MES_TXT[m - 1]} (${String(a.de || '').slice(0, 4)}–${String(a.ate || '').slice(0, 4)}, ${x.n} anos): média ${pct(x.media)}, mediana ${pct(x.mediana)}, positivo ${Math.round(x.positivas)}%, melhor ${pct(x.melhor)}, pior ${pct(x.pior)}.` : ''; };
    if (s.tipo === 'mes') direta = frMes(s.m);
    else if (['ult', 'pri', 'natal', 'fim', 'quinzena', 'jan'].includes(s.tipo)) {
      linhas.push(`Para os EUA, a sazonalidade do app tem mês a mês, ciclo presidencial e eleições; não tem a conta por pregão da virada do ano. Dezembro e janeiro inteiros:`);
      linhas.push(frMes(12), frMes(1));
    } else if (s.tipo === 'eleicao') {
      for (const w of a.eleicoes?.presidencial || []) if (w.n) linhas.push(`${a.n} · eleição presidencial · ${w.nome}: média ${pct(w.media)}, positivo ${Math.round(w.positivas)}% (${w.n}).`);
    } else {
      const m = new Date().getMonth() + 1;
      linhas.push(frMes(m));
      for (const c of a.ciclo || []) if (c.n) linhas.push(`${a.n} · ciclo presidencial · ${c.nome}: média ${pct(c.media)}, positivo ${Math.round(c.positivas)}% (${c.n} anos).`);
    }
    if (direta) linhas.unshift(direta);
    const t = linhas.filter(Boolean);
    return t.length ? { texto: `[SAZONALIDADE DOS EUA · Pulso › Sazonalidade EUA · Yahoo Finance, índices em dólar · calculado em ${String(d.gerado || '').slice(0, 10)}]\n` + t.join('\n'), direta } : { texto: '', direta: '' };
  }
  function pulso(sent) {
    const l = [];
    const um = (nome, x) => (x && fin(x.valor) ? `${nome} ${Math.round(x.valor)} (${x.rotulo || ''}; ontem ${x.ontem ?? '—'}, há 1 semana ${x.semana ?? '—'}, há 1 mês ${x.mes ?? '—'}; ${x.fonte || ''}${x.data ? ', ' + dm(x.data) : ''})` : '');
    if (sent) l.push('Medo e ganância: ' + [um('B3', sent.b3), um('EUA', sent.eua), um('Cripto', sent.cripto)].filter(Boolean).join(' · ') + '.');
    try {
      const M = root.DiarioMesaTV, an = M?.analisarPulso?.(M?.lerPulso?.());
      if (an) l.push(`Veredito do Pulso: ${an.badge}. ${an.postura}${an.cripto ? ' Cripto à parte: ' + an.cripto.rot + '.' : ''}`);
    } catch {}
    return l.length ? '[PULSO DO APP · Mercado › Pulso]\n' + l.join('\n') : '';
  }
  function fluxo(f) {
    if (!f || !Array.isArray(f.linhas) || !f.linhas.length) return '';
    const u = f.ultimo || f.linhas[0], ult5 = f.linhas.slice(0, 5);
    return `[FLUXO DA B3 · Mercado › Fluxo · ${f.fonte || 'B3'} · R$ milhões, com 2 dias úteis de atraso; no vencimento de opções o saldo sai distorcido]\n` +
      `Último dia (${dm(u.d)}): estrangeiro ${num(u.est, 1)}, institucional ${num(u.inst, 1)}, pessoa física ${num(u.pf, 1)}. No mês: estrangeiro ${num(f.mes, 1)} em ${f.dias_no_mes} dias; ${f.dias_seguidos} dia(s) seguido(s) de ${f.sentido}. Últimos dias do estrangeiro: ${ult5.map((x) => dm(x.d) + ' ' + num(x.est, 1)).join('; ')}.`;
  }
  function tempo(b) {
    const s = b?.sinais;
    if (!s?.itens?.length) return '';
    const acesos = s.itens.filter((x) => x.aceso).map((x) => `${x.nome} ${num(x.v, 1)} ${x.un || ''} (${x.pos}º percentil desde ${x.desde})`);
    const ben = b.benner ? ` Calendário de Benner: ${b.benner.ano} é ano tipo ${(b.benner.tipo || []).join('/') || '—'}.` : '';
    return `[É TOPO? · Mercado › Tempo · ${b.fonte || ''} · mês ${s.mes}]\n${s.hoje} de ${s.total} sinais de topo acesos (regra: 10% mais altos da própria história até a data). Acesos: ${acesos.join('; ') || 'nenhum'}.${ben} Não é previsão de data.`;
  }
  const BARRA = [['^BVSP', 'Ibovespa'], ['WIN', 'WIN'], ['WDO', 'WDO'], ['BRL=X', 'Dólar'], ['^GSPC', 'S&P 500'], ['^NDX', 'Nasdaq 100'], ['ES=F', 'S&P futuro'], ['^VIX', 'VIX'], ['DX-Y.NYB', 'DXY'], ['EWZ', 'EWZ'], ['BZ=F', 'Brent'], ['GC=F', 'Ouro'], ['BTC-USD', 'Bitcoin']];
  function terminal() {
    const MD = root.DiarioMarketData;
    if (!MD?.get) return '';
    const it = [];
    for (const [k, n] of BARRA) {
      try {
        const q = MD.get(k);
        if (q && fin(q.px) && +q.px > 0) it.push(`${n} ${num(q.px, +q.px > 1000 ? 0 : 2)}${fin(q.d1) ? ' (' + pct(q.d1) + ')' : ''}${q.fonte ? ' ' + q.fonte : ''}${q.horarioPreco ? ' ' + new Date(q.horarioPreco).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }) : ''}`);
      } catch {}
    }
    return it.length ? '[COTAÇÕES DA BARRA E DO TERMINAL · Profit primeiro, depois TradingView e Yahoo; hora de Brasília]\n' + it.join(' · ') + '.' : '';
  }

  /* ---------- leitura ---------- */
  const lerPub = async (path, ttl, signal) => { try { return await root.DiarioPublico?.get?.(path, { ttl, signal }); } catch { return null; } };
  async function lerBolha(signal) {
    const T = root.DiarioTopo;
    if (T?._s?.j) return T._s.j;
    try {
      const r = await root.fetch('dados-publicos/bolha.json', { signal }); // o mesmo arquivo da tela (DiarioNuvem troca pelo repositório)
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }
  /**
   * Monta o bloco do app para a pergunta. `opts.semAgenda`: quem chama já pôs a Agenda e as Notícias no texto.
   * Devolve { texto, direta, temas, fontes }.
   */
  async function contexto(q, opts = {}) {
    const it = interpretar(q), sig = opts.signal, partes = [], fontes = [];
    if (root.DIARIO_DEMO || !it.temas.length) return { texto: '', direta: '', temas: [], fontes };
    let direta = '';
    const tarefas = [];
    if (it.temas.includes('saz_br')) tarefas.push(lerPub('/v1/macro?modo=sazonal', 12 * 36e5, sig).then((d) => { const r = sazBr(d, it); if (r.texto) { partes.push(r.texto); fontes.push('Sazonalidade do Brasil'); if (r.direta) direta = direta || r.direta; } }));
    if (it.temas.includes('saz_us')) tarefas.push(lerPub('/v1/macro?modo=sazonal_us', 12 * 36e5, sig).then((d) => { const r = sazUs(d, it); if (r.texto) { partes.push(r.texto); fontes.push('Sazonalidade dos EUA'); if (r.direta && !it.br) direta = direta || r.direta; } }));
    if (it.temas.includes('pulso')) tarefas.push(lerPub('/v1/sentimento', 15 * 6e4, sig).then((s) => { const t = pulso(s); if (t) { partes.push(t); fontes.push('Pulso'); } }));
    if (it.temas.includes('fluxo')) tarefas.push(lerPub('/v1/fluxo', 30 * 6e4, sig).then((f) => { const t = fluxo(f); if (t) { partes.push(t); fontes.push('Fluxo'); } }));
    if (it.temas.includes('tempo')) tarefas.push(lerBolha(sig).then((b) => { const t = tempo(b); if (t) { partes.push(t); fontes.push('Tempo · É topo?'); } }));
    if (it.temas.includes('agenda') && !opts.semAgenda) tarefas.push(Promise.resolve(root.DiarioMesaTV?.contextoAoVivo?.(sig)).then((t) => { if (t) { partes.push(t); fontes.push('Agenda e Notícias'); } }).catch(() => {}));
    if (it.temas.includes('economia') && root.DiarioAnalistaContas?.coletarMedidas) tarefas.push(root.DiarioAnalistaContas.coletarMedidas().then((l) => { if (l?.length) { partes.push('[ECONOMIA MEDIDA PELO APP · chance só existe onde está escrita aqui; correlação não prova causa]\n' + l.join('\n')); fontes.push('Juros, Focus e ligações medidas'); } }));
    await Promise.all(tarefas.map((p) => p.catch(() => {})));
    if (it.temas.includes('terminal')) { const t = terminal(); if (t) { partes.push(t); fontes.push('Cotações do Terminal'); } }
    if (!partes.length) return { texto: '', direta: '', temas: it.temas, fontes };
    const texto = ('[DADOS DO PRÓPRIO APP · use estes números como fatos; não troque por outros. Comece a resposta pelos números. Frequência do passado é "subiu em X% dos anos", nunca "probabilidade". Quando houver empate, cite todos os empatados.]\n' + partes.join('\n')).slice(0, 5200);
    return { texto, direta, temas: it.temas, fontes };
  }
  /* v1800: limpeza do texto da IA quando a conta é do app. */
  const INDICES = { 'S&P': 'S&P 500', 'Nasdaq': 'Nasdaq 100', 'Russell': 'Russell 2000', 'IBrX': 'IBrX 100' };
  function limparTexto(t) {
    if (typeof t !== 'string' || !t) return t;
    return t
      .replace(/\b(S&P|Nasdaq|Russell|IBrX)\s*\(nº não conferido\)/g, (m, k) => INDICES[k] || k)
      .replace(/(\d+(?:,\d+)?\s?%)\s+de\s+probabilidade(?:\s+(?:de\s+)?(?:alta|subir|subida|fechar em alta))?/gi, 'alta em $1 dos anos')
      .replace(/probabilidade\s+(?:histórica\s+)?(?:de\s+)?(?:alta|subir|subida)\s+(?:de\s+)?(\d+(?:,\d+)?\s?%)/gi, 'alta em $1 dos anos')
      .replace(/\b(maior|mais alta|alta)\s+probabilidade\b/gi, '$1 frequência')
      .replace(/([^.])\.\.(?!\.)/g, '$1.')
      .replace(/\s+\./g, '.');
  }
  function limparResposta(r) {
    for (const k of ['titulo', 'resumo', 'contraponto']) if (typeof r[k] === 'string') r[k] = limparTexto(r[k]);
    if (typeof r.explicacao === 'string') r.explicacao = limparTexto(r.explicacao);
    for (const k of ['explicacao', 'fatos', 'o_que_observar', 'lacunas']) if (Array.isArray(r[k])) r[k] = r[k].map((x) => (typeof x === 'string' ? limparTexto(x) : x));
    for (const k of ['impactos', 'cenarios', 'visoes']) if (Array.isArray(r[k])) r[k] = r[k].map((x) => { if (!x || typeof x !== 'object') return typeof x === 'string' ? limparTexto(x) : x; const y = { ...x }; for (const f of ['porque', 'descricao', 'gatilhos', 'argumento', 'direcao']) if (typeof y[f] === 'string') y[f] = limparTexto(y[f]); return y; });
    return r;
  }
  /** Coloca a conta do app na resposta (a IA interpreta, o número é do código). */
  function aplicar(resposta, app) {
    if (!resposta || typeof resposta !== 'object' || !app) return resposta;
    if (app.direta) resposta.resposta_direta = app.direta;
    if (app.fontes?.length) resposta.dados_app_v1796 = { fontes: app.fontes, temas: app.temas };
    limparResposta(resposta);
    return resposta;
  }
  /** Sem a IA (fora do ar ou passou do tempo), a conta do app ainda responde. */
  function respostaSemIA(app, erro) {
    if (!app?.direta) return null;
    return aplicar({ titulo: 'Sazonalidade do app', confianca: 'média', resumo: 'A Áurea não respondeu agora; esta é a conta do próprio app, sem interpretação da IA.', explicacao: erro ? ['IA indisponível: ' + String(erro).slice(0, 140)] : [] }, app);
  }

  return Object.freeze({ VERSAO, interpretar, limparTexto, destaqueDias, calcVirada, calcJanela, stats, sazBr, sazUs, pulso, fluxo, tempo, terminal, contexto, aplicar, respostaSemIA, _parcialAtual: parcialAtual });
});
