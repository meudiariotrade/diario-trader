/* v1845 — Leitura técnica calculada pelo app (DiarioLeituraTecnica): a mesma para o chat, o Livermore do Conselho e a prova. A IA só explica.
 * Regras do dono:
 *  - Tendência por topos e fundos (pivôs de 2 candles de cada lado, do motor central), no diário, no semanal e no mensal.
 *  - Pivô de alta: fundo A, topo B, fundo C mais alto que A. Gatilho = o preço passar de B (vale durante o candle). Stop = C. Baixa: espelho.
 *  - Alvos pela expansão de dois pontos, como no Profit: B + (B − C) × 61,8%, 100% e 161,8%.
 *  - OBV: tem que formar o pivô junto (fundo C do OBV acima do fundo A) e romper o topo dele junto com o preço ou antes.
 *  - Médias de 20, 50 e 200.
 * Lado do gráfico = três votos: estrutura semanal, estrutura diária e preço contra a média de 200. Alta com 2 votos e nenhum contra; baixa, o espelho.
 * Só candle fechado. Puro: candles [t,o,h,l,c,v]. Nível é conta, não previsão: nenhum texto diz chance de dar certo.
 * Gráfico × fundamentos usa a regra única da Dupla Confluência (dupla-confluencia-v1526.js): não crie outra. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioLeituraTecnica = api; })(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const VERSAO = 1845, RAZOES = [0.618, 1, 1.618], ROT = ['61,8%', '100%', '161,8%'];
  const IC = () => root.DiarioIndicadoresCentrais || (typeof require === 'function' ? require('./indicadores-centrais-v1531.js') : null), DC = () => root.DiarioDuplaConfluencia || (typeof require === 'function' ? require('./dupla-confluencia-v1526.js') : null);
  const ok = Number.isFinite, r2 = (v) => (ok(v) ? Math.round(v * 100) / 100 : null), f2 = (v) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), f1 = (v) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), dd = (s) => String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4);
  const TEND = { alta: 'de alta', baixa: 'de baixa', lateral: 'lateral', indefinida: 'sem definição' };

  /** Pivô de um lado (1 alta, −1 baixa) nos candles fechados b. null quando não há pivô de pé. */
  function pivo(b, ps, d, obv) {
    const ehC = d > 0 ? 'fundo' : 'topo', ic = ps.map((p) => p.tipo).lastIndexOf(ehC); if (ic < 2) return null; const C = ps[ic], B = ps[ic - 1], A = ps[ic - 2]; if (B.tipo === ehC || A.tipo !== ehC || !(d * (B.preco - C.preco) > 0) || !(d * (C.preco - A.preco) > 0)) return null;
    const alem = (x) => (d > 0 ? x.h > B.preco : x.l < B.preco), perdeu = (x) => (d > 0 ? x.l < C.preco : x.h > C.preco); let rompe = -1, fechou = -1; for (let j = C.i + 1; j < b.length; j++) { if (perdeu(b[j])) return null; if (rompe < 0 && alem(b[j])) rompe = j; if (fechou < 0 && d * (b[j].c - B.preco) > 0) fechou = j; }
    const L = Math.abs(B.preco - C.preco), alvos = RAZOES.map((r, i) => ({ nome: ROT[i], preco: r2(Math.max(0.01, B.preco + d * L * r)) })), ext = rompe < 0 ? null : d * Math.max(...b.slice(rompe).map((x) => d * (d > 0 ? x.h : x.l))); for (const a of alvos) a.atingido = ext != null && d * (ext - a.preco) >= 0;
    /* OBV: extremo dele em volta de cada pivô (o volume vira um candle antes ou depois do preço) */
    const oe = (p) => { const z = obv.slice(Math.max(0, p.i - 1), p.i + 2); return p.tipo === 'topo' ? Math.max(...z) : Math.min(...z); }, oA = oe(A), oB = oe(B), oC = oe(C); let oR = -1; for (let j = C.i + 1; j < obv.length; j++) if (d * (obv[j] - oB) > 0) { oR = j; break; }
    const junto = d * (oC - oA) > 0, estObv = rompe >= 0 ? (oR >= 0 && oR <= rompe ? (oR < rompe ? 'rompeu_antes' : 'rompeu_junto') : 'nao_rompeu') : oR >= 0 ? 'ja_rompeu' : 'ainda_nao', fim = alvos[2].atingido;
    return { lado: d > 0 ? 'alta' : 'baixa', A: { preco: r2(A.preco), data: A.data }, B: { preco: r2(B.preco), data: B.data }, C: { preco: r2(C.preco), data: C.data }, estado: fim ? 'concluido' : rompe >= 0 ? 'rompido' : 'armado', rompeu_em: rompe >= 0 ? b[rompe].data : null, fechou_alem_em: fechou >= 0 ? b[fechou].data : null, gatilho: r2(B.preco), stop: r2(C.preco), risco_pct: r2((L / B.preco) * 100), alvos, obv: { forma_pivo_junto: junto, estado: estObv, confirma: rompe >= 0 && junto && oR >= 0 && oR <= rompe } };
  }
  function quadro(b, nome) { const I = IC(), ps = I.pivos(b, { k: 2, base: 'pavio' }), o = I.obv(b), obv = o?.serie?.length === b.length ? o.serie : b.map(() => 0); return { nome, n: b.length, tendencia: I.estrutura(ps).tendencia, pivos: [pivo(b, ps, 1, obv), pivo(b, ps, -1, obv)].filter(Boolean) }; }
  /** rows: candles diários. o: {agora, moeda}. null com menos de 60 candles fechados. */
  function ler(ticker, rows, o = {}) {
    const I = IC(); if (!I || !Array.isArray(rows)) return null; let v; try { v = I.velas(rows, { ativo: ticker, timeframe: '1d', ...(o.agora ? { agora: o.agora } : {}) }); } catch { return null; } const b = (v?.barras || []).filter((x) => !x.parcial); if (b.length < 60) return null; const u = b.at(-1), c = b.map((x) => x.c), n = c.length;
    const mm = [20, 50, 200].map((k) => { if (n < k + 5) return null; const m = (i) => c.slice(i - k, i).reduce((a, x) => a + x, 0) / k, a = m(n), z = m(n - 5); return { n: k, valor: r2(a), lado: u.c > a ? 'acima' : 'abaixo', inclinacao: a > z * 1.002 ? 'subindo' : a < z * 0.998 ? 'caindo' : 'de lado', dist_pct: r2((u.c / a - 1) * 100) }; }).filter(Boolean), m200 = mm.find((m) => m.n === 200);
    const agr = (tf) => I.agregar({ barras: b, ativo: ticker }, tf, o.agora ? { agora: o.agora, ativo: ticker } : { ativo: ticker }).filter((x) => !x.parcial), S = agr('semanal'), Me = agr('mensal'), q = { diario: quadro(b, 'diário'), semanal: S.length >= 20 ? quadro(S, 'semanal') : null, mensal: Me.length >= 12 ? quadro(Me, 'mensal') : null };
    const voto = (t) => (t === 'alta' ? 1 : t === 'baixa' ? -1 : 0), votos = { semanal: voto(q.semanal?.tendencia), diario: voto(q.diario.tendencia), mm200: m200 ? (m200.lado === 'acima' ? 1 : -1) : 0 }, V = Object.values(votos), a = V.filter((x) => x > 0).length, z = V.filter((x) => x < 0).length, lado = a >= 2 && !z ? 'alta' : z >= 2 && !a ? 'baixa' : 'misto';
    const vol = b.slice(-21, -1), mv = vol.reduce((s, x) => s + (x.v || 0), 0) / 20, h = b.at(-2), sobe = c.slice(-4, -1), rvol = mv > 0 ? r2(u.v / mv) : null;
    const pull = q.diario.tendencia === 'alta' && b.at(-2).h <= b.at(-3).h && u.h > h.h ? 'alta' : q.diario.tendencia === 'baixa' && b.at(-2).l >= b.at(-3).l && u.l < h.l ? 'baixa' : null;
    const P = q.diario.pivos.filter((p) => p.estado !== 'concluido'), pv = P.find((p) => p.lado === lado) || P.sort((x, y) => Math.abs(x.gatilho - u.c) - Math.abs(y.gatilho - u.c))[0] || null;
    return { v: VERSAO, ticker, moeda: o.moeda || 'R$', data: u.data, preco: r2(u.c), lado, votos, quadros: q, medias: mm, rvol, pullback: pull, pivo: pv };
  }
  const D = (l, v) => l.moeda + '\u00a0' + f2(v), dist = (l, v) => { const p = (v / l.preco - 1) * 100; return (p >= 0 ? '+' : '−') + f1(Math.abs(p)) + '%'; };
  const OBV = { rompeu_antes: 'o OBV rompeu antes do preço: o volume confirma', rompeu_junto: 'o OBV rompeu junto: o volume confirma', nao_rompeu: 'o OBV não rompeu junto: rompimento fraco pela sua regra', ja_rompeu: 'o OBV já passou do topo dele antes do preço', ainda_nao: 'o OBV ainda não rompeu o dele' };
  function fraseObv(p) { const t = p.lado === 'baixa' ? OBV[p.obv.estado].replace('do topo dele', 'do fundo dele') : OBV[p.obv.estado]; return p.obv.forma_pivo_junto ? t : p.obv.estado === 'nao_rompeu' || p.obv.estado === 'ainda_nao' ? t + ', e não formou o pivô com o preço' : 'o OBV passou do nível dele, mas não formou o pivô com o preço: confirmação incompleta'; }
  function frasePivo(l, p, nome) {
    const alta = p.lado === 'alta', B = D(l, p.gatilho), topo = alta ? 'topo' : 'fundo', alv = p.alvos.map((a) => a.nome + ' em ' + D(l, a.preco) + (a.atingido ? ' (atingido)' : '')).join(', ');
    return `Pivô de ${p.lado} no ${nome}: ` + (p.estado === 'armado' ? `armado. Aciona ${alta ? 'acima' : 'abaixo'} de ${B} (${topo} de ${dd(p.B.data)}, ${dist(l, p.gatilho)} do preço)` : `${p.estado === 'concluido' ? 'já cumpriu o último alvo' : 'acionado'}. Passou de ${B} em ${dd(p.rompeu_em)}${p.fechou_alem_em ? '' : ', mas ainda sem fechamento além dele'}`) + `; stop em ${D(l, p.stop)} (${dist(l, p.stop)} do preço; risco de ${f1(p.risco_pct)}% desde o gatilho); alvos ${alv}; ${fraseObv(p)}.` + (nome === 'diário' && l.lado !== 'misto' && l.lado !== p.lado ? ' Este pivô vai contra o lado do gráfico.' : '');
  }
  /** As frases que a tela mostra e a IA recebe. */
  function frases(l) {
    const q = l.quadros, L = [], lado = { alta: 'Gráfico a favor da alta', baixa: 'Gráfico a favor da baixa', misto: 'Gráfico sem lado definido' }[l.lado];
    const t = `${lado}. Estrutura ${[['semanal', q.semanal], ['diária', q.diario], ['mensal', q.mensal]].filter((x) => x[1]).map(([n, x]) => n + ' ' + TEND[x.tendencia]).join(', ')}.`;
    if (l.medias.length) L.push('Preço de ' + D(l, l.preco) + ' em ' + dd(l.data) + ': ' + l.medias.map((m) => `${m.lado} da média de ${m.n} (${D(l, m.valor)}, ${m.inclinacao})`).join('; ') + '.');
    if (l.pivo) L.push(frasePivo(l, l.pivo, 'diário')); else L.push('Nenhum pivô de pé no diário: não há gatilho nem stop definidos agora.');
    const o = q.diario.pivos.find((p) => p !== l.pivo && p.estado !== 'concluido'); if (o) L.push('Há pivô dos dois lados no diário: o de ' + o.lado + ' aciona ' + (o.lado === 'alta' ? 'acima' : 'abaixo') + ' de ' + D(l, o.gatilho) + '.');
    const s = q.semanal?.pivos.find((p) => p.estado !== 'concluido'); if (s) L.push(frasePivo(l, s, 'semanal'));
    if (l.pullback) L.push(`Pullback de ${l.pullback}: o último candle passou da ${l.pullback === 'alta' ? 'máxima' : 'mínima'} do anterior, a favor da tendência diária.`); if (l.rvol != null) L.push('Volume do último candle: ' + f2(l.rvol) + ' vez a média dos 20 anteriores.');
    return { titulo: t, linhas: L, ...sinais(l) };
  }
  function sinais(l) {
    const p = l.pivo, m = l.medias.find((x) => x.n === 200); if (p) { const alta = p.lado === 'alta', lad = alta ? 'acima' : 'abaixo', out = alta ? 'abaixo' : 'acima'; return { confirma: p.estado === 'armado' ? `Ir ${lad} de ${D(l, p.gatilho)}, com o OBV rompendo junto ou antes.` : p.obv.confirma ? `Seguir ${lad} de ${D(l, p.gatilho)}, que virou ${alta ? 'suporte' : 'resistência'}.` : `Fechar ${lad} de ${D(l, p.gatilho)} com o OBV rompendo também.`, invalida: `Ir ${out} de ${D(l, p.stop)}, o ${alta ? 'fundo' : 'topo'} do pivô.` }; }
    return m ? { confirma: 'Formar um pivô novo, com fundo mais alto (alta) ou topo mais baixo (baixa).', invalida: `Cruzar a média de 200, em ${D(l, m.valor)}, muda um dos três votos.` } : { confirma: 'Formar um pivô novo.', invalida: '' };
  }
  /** f: {nota 0–100, roe, justo, preco}. Regra da Dupla Confluência; reprovado só com nota abaixo de 40 ou preço 10% acima do justo. */
  function juntar(l, f) {
    if (!l) return null; const C = DC(), nota = C ? C.nota100(f?.nota) : null; if (nota == null) return { lado: l.lado, fundamento: null, estado: 'sem_ficha', titulo: 'Sem ficha completa', frase: 'Falta a nota da empresa para comparar com o gráfico.' };
    const justo = f.justo > 0 ? +f.justo : null, px = f.preco > 0 ? +f.preco : l.preco, bom = C.fundamentoOk({ nota, roe: f.roe, justo, preco: px }), ruim = !bom && (nota < 40 || (justo && justo < px * 0.9)), fu = bom ? 'aprovado' : ruim ? 'reprovado' : 'neutro', g = l.lado, s = sinais(l);
    const base = `Nota ${Math.round(nota)} de 100${f.roe != null ? ', ROE de ' + f1(f.roe) + '%' : ''}${justo ? ', preço justo ' + f1(Math.abs(justo / px - 1) * 100) + '% ' + (justo >= px ? 'acima' : 'abaixo') + ' do preço' : ', sem preço justo calculado'}.`;
    const [estado, titulo, fim] = bom && g === 'alta' ? ['concordam_alta', 'Concordam para cima', 'Empresa aprovada e gráfico a favor.'] : ruim && g === 'baixa' ? ['concordam_baixa', 'Concordam para baixo', 'Empresa reprovada e gráfico contra.'] : bom && g === 'baixa' ? ['brigam', 'Brigam: empresa aprovada, gráfico em baixa', 'Pode ser cedo: o gráfico ainda não virou.'] : ruim && g === 'alta' ? ['brigam', 'Brigam: gráfico em alta, empresa reprovada', 'A alta depende do gráfico, não da empresa.'] : g === 'misto' ? ['sem_acordo', 'Empresa ' + ({ neutro: 'no meio do caminho', aprovado: 'aprovada', reprovado: 'reprovada' }[fu]) + ', gráfico sem lado', 'Falta o gráfico se definir. ' + s.confirma] : ['sem_acordo', 'Gráfico em ' + g + ', empresa no meio do caminho', 'O fundamento nem aprova nem reprova.'];
    return { lado: g, fundamento: fu, estado, titulo, frase: fim + ' ' + base };
  }
  const texto = (l, j) => { if (!l) return ''; const f = frases(l); return ['[LEITURA TÉCNICA DO APP · ' + l.ticker + ' · candles fechados até ' + dd(l.data) + ' · use estes níveis, não crie outros]', f.titulo, ...f.linhas, 'Confirma: ' + f.confirma, f.invalida ? 'Invalida: ' + f.invalida : '', j ? 'Gráfico × fundamentos: ' + j.titulo + '. ' + j.frase : ''].filter(Boolean).join('\n'); };
  /** O que vai para o Conselho: frases prontas. */
  const servidor = (l, j) => { if (!l) return null; const f = frases(l); return { ticker: l.ticker, data: l.data, lado: l.lado, leitura: [f.titulo, ...f.linhas].join(' '), confirma: f.confirma, invalida: f.invalida, ...(j && j.fundamento ? { grafico_x_fundamentos: j.titulo + '. ' + j.frase } : {}) }; };
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** Cartão da leitura (chat e Conselho). L: [{l, j}]. resp: a resposta inteira, para Salvar e Baixar PDF (v1846). */
  function html(L, resp) {
    return (L || []).filter((x) => x?.l).map((x0) => { const { l, j } = x0, f = frases(l), p = l.pivo, cel = (t, v, d) => `<div style="min-width:0;padding:8px 10px;border-radius:10px;background:var(--gf-l3)"><div style="font-size:12px;color:var(--gf-tx2)">${t}</div><div style="font-weight:600">${E(v)}</div><div style="font-size:12px;color:var(--gf-tx2)">${E(d)}</div></div>`;
      const niv = p ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:6px;margin:10px 0">${cel(p.estado === 'armado' ? 'Gatilho' : 'Rompeu', D(l, p.gatilho), dist(l, p.gatilho))}${cel('Stop', D(l, p.stop), dist(l, p.stop))}${p.alvos.map((a) => cel('Alvo ' + a.nome, D(l, a.preco), a.atingido ? 'atingido' : dist(l, a.preco))).join('')}</div>` : '';
      return `<section data-leitura-tecnica="${E(l.ticker)}" aria-label="Leitura técnica de ${E(l.ticker)}" style="margin:10px 0;padding:12px;border:1px solid var(--gf-bd);border-radius:12px;background:var(--gf-l2);color:var(--gf-tx);font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums"><div style="font-weight:600">${E(l.ticker)} · ${E(f.titulo)}</div>${j ? `<div style="margin-top:8px"><b>${E(j.titulo)}.</b> ${E(j.frase)}</div>` : ''}${niv}<div><b>Confirma:</b> ${E(f.confirma)}</div>${f.invalida ? `<div><b>Invalida:</b> ${E(f.invalida)}</div>` : ''}<details style="margin-top:6px"><summary style="min-height:40px;display:flex;align-items:center;cursor:pointer">Ver a leitura completa</summary><ul style="margin:0;padding-left:18px">${f.linhas.map((x) => `<li>${E(x)}</li>`).join('')}</ul></details><div style="font-size:12px;color:var(--gf-tx2);margin-top:4px">Conta do app com candles fechados até ${dd(l.data)}. Alvo é projeção de Fibonacci, não previsão.</div>${root.DiarioAnalisesSalvas?.botoes?.(x0, resp) || ''}</section>`; }).join('');
  }
  /** Lê vários ativos no aparelho, com os candles que o Terminal já guarda. fotos: fichas de DiarioAureaFicha.foto. Nunca lança. */
  async function coletar(tickers, fotos = [], ms = 9000) {
    const T = root.TRM; if (!T?.trCandles) return [];
    const L = (await Promise.all([...new Set(tickers || [])].slice(0, 5).map(async (t) => { try { const k = 'cd|' + t + '|1d'; let v = await Promise.race([T.trCandles(t, '1d'), new Promise((okp) => setTimeout(() => okp(null), ms))]);
      for (let i = 0; i < 20 && !v && T.TR?.busy?.[k]; i++) { await new Promise((okp) => setTimeout(okp, 250)); v = T.TR?.dados?.[k]?.v || null; } // outra tela já estava baixando o mesmo gráfico
      const l = ler(t, v?.candles, { moeda: /^[A-Z]{4}\d{1,2}$/.test(t) ? 'R$' : 'US$' }); return l ? { l } : null; } catch { return null; } }))).filter(Boolean);
    const F = new Map(((await Promise.resolve(fotos).catch(() => [])) || []).filter(Boolean).map((f) => [f.ticker, f])); return L.map(({ l }) => ({ l, j: juntar(l, daFicha(F.get(l.ticker))) }));
  }
  const daFicha = (f) => (f ? { nota: f.nota, roe: (f.itens || []).find((x) => x.k === 'roe')?.v ?? null, justo: f.precoJusto?.justo ?? null, preco: f.preco } : null);
  return Object.freeze({ VERSAO, ler, frases, juntar, daFicha, texto, servidor, html, coletar });
});
