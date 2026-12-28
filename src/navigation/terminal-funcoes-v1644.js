/* Diário de Trader v1644 — funções do Bloomberg que faltavam no Terminal.
 * Por ativo: HP, VAP, QR, HVT (SKEW), BETA, SI, HDS, CACS, GF, TRA, MGMT, ESG, CRPR.
 * Gerais: MEMB (MRR), WPE, CDR, ECDR (IPO), MA.
 * Dados: velas da borda (Cloudflare), dados-publicos/*.json (CVM, B3, SEC, FINRA) e a ponte do Profit (D1 na Cloudflare).
 * Nada de Supabase. Cálculos (volatilidade, beta, volume por preço, retorno total) rodam no aparelho. */
(function (root) {
  'use strict';
  if (!root) return;
  const fila = Array.isArray(root.__dtProExtFila) ? root.__dtProExtFila : (root.__dtProExtFila = []);
  const reg = (d) => { if (root.DiarioTerminalProExt?.register) root.DiarioTerminalProExt.register(d); else fila.push(d); };

  const D1 = 'https://diario-sync.lucianosilva43567.workers.dev/v1/records/';
  const DIA = 86400;

  /* ---------- utilitários ---------- */
  const c1644 = (api) => api.state.cache.x1644 || (api.state.cache.x1644 = {});
  async function pub(api, chave, arquivo) {
    const c = c1644(api);
    if (c[chave] === undefined) c[chave] = (await api.fetchPublicJson(arquivo)) || null;
    return c[chave];
  }
  const ehBR = (api, tk) => api.isBRTicker(String(tk || '')) || /^[A-Z]{4}11$/.test(String(tk || ''));
  const fmtVol = (api, v) => {
    const n = api.num(v);
    if (n == null) return '—';
    const a = Math.abs(n);
    if (a >= 1e9) return api.fmtN(n / 1e9, 2) + ' bi';
    if (a >= 1e6) return api.fmtN(n / 1e6, 2) + ' mi';
    if (a >= 1e3) return api.fmtN(n / 1e3, 1) + ' mil';
    return api.fmtN(n, 0);
  };
  const fmtR = (api, v, moeda = 'R$') => { const n = api.num(v); return n == null ? '—' : moeda + ' ' + fmtVol(api, n); };
  const dKey = (api, t) => (api.diaBarra || api.brtDateKey)(t); // v1648: câmbio/cripto à 00:00 UTC no dia certo
  const dCurta = (api, d) => api.dataCurta(d);
  const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const desvio = (a) => { if (a.length < 2) return null; const m = media(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const retornosLog = (rows) => { const r = []; for (let i = 1; i < rows.length; i++) if (rows[i].c > 0 && rows[i - 1].c > 0) r.push(Math.log(rows[i].c / rows[i - 1].c)); return r; };
  const percentil = (arr, v) => { const ok = arr.filter(Number.isFinite); if (!ok.length || !Number.isFinite(v)) return null; return Math.round(ok.filter((x) => x <= v).length / ok.length * 100); };

  // Moldura padrão: coluna principal e coluna lateral (só no PC), no estilo das telas v1630.
  function tela(api, { titulo, badge = '', barras = '', corpo = '', nota = '', lateral = '', larg = 320 }) {
    const main = `<section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">${titulo}</div>${badge ? `<span class="pane-badge">${badge}</span>` : ''}</div>${barras}<div class="pane-body">${corpo}${nota ? `<div class="mut v1630-nota">${nota}</div>` : ''}</div></section>`;
    if (!lateral) return `<div class="dt-desk-grid" style="grid-template-columns:minmax(0,1fr)"><div class="dt-desk-col">${main}</div></div>`;
    return `<div class="dt-desk-grid" style="grid-template-columns:minmax(0,1fr) ${larg}px"><div class="dt-desk-col">${main}</div><div class="dt-desk-col dt-pc-only">${lateral}</div></div>`;
  }
  const painel = (api, titulo, corpo, extra = '') => `<section class="pane"${extra}><div class="pane-hd"><div class="pane-title">${api.E(titulo)}</div></div><div class="pane-body" style="overflow:visible">${corpo}</div></section>`;
  // Valor curto (número) em destaque; texto longo vai menor e quebra a linha, sem vazar do cartão.
  const kpis = (api, itens) => `<div class="card-grid">${itens.filter(Boolean).map(([l, v, s, cls]) => { const txt = String(v).replace(/<[^>]+>/g, '').length > 12 && !/^[-+−]?[\d.,]+/.test(String(v).replace(/<[^>]+>/g, '').replace(/^R\$ |^US\$ /, '')); return `<div class="kpi-card"><div class="kpi-lbl">${api.E(l)}</div><div class="kpi-val ${txt ? 'x1644-kv-txt' : 'num'} ${cls || ''}">${v}</div>${s ? `<div class="kpi-sub">${s}</div>` : ''}</div>`; }).join('')}</div>`;
  const vazio = (api, txt) => `<div class="empty-msg" style="padding:14px">${api.E(txt)}</div>`;
  const tabela = (cab, linhas, vazioTxt, cols) => `<table class="bbg-tbl"><thead><tr>${cab}</tr></thead><tbody>${linhas || `<tr><td colspan="${cols}" class="empty-msg">${vazioTxt}</td></tr>`}</tbody></table>`;
  const botoes = (api, lista, atual, attr) => lista.map(([k, rot]) => `<button type="button" class="pbtn${k === atual ? ' on' : ''}" ${attr}="${api.E(k)}">${api.E(rot)}</button>`).join('');

  // Menu do ativo: as funções por ativo, como o menu amarelo do Bloomberg ao digitar o ticker.
  const FN_ATIVO = [['HP', 'Histórico'], ['VAP', 'Volume por preço'], ['QR', 'Negócios'], ['HVT', 'Volatilidade'], ['BETA', 'Beta'], ['SI', 'Aluguel e short'], ['HDS', 'Acionistas'], ['CACS', 'Agenda do ativo'], ['GF', 'Fundamentos'], ['TRA', 'Retorno total'], ['MGMT', 'Administração'], ['ESG', 'ESG'], ['CRPR', 'Ratings']];
  function menuAtivo(api, fn) {
    const { E, state } = api;
    const tk = state.tk;
    return `<div class="hs-bar" role="group" aria-label="Funções do ativo"><span>${E(tk)}:</span>${FN_ATIVO.map(([k, rot]) => `<button type="button" class="pbtn${k === fn ? ' on' : ''}" data-x-fn="${k}" data-x-tk="${E(tk)}" title="${E(rot)}">${k}</button>`).join('')}<button type="button" class="pbtn" data-x-fn="GIP" data-x-tk="${E(tk)}">GIP</button><button type="button" class="pbtn" data-x-fn="FICHA" data-x-tk="${E(tk)}">FICHA</button><span class="mut" style="margin-left:6px">ou digite "VALE3 ${E(fn)}"</span></div>`;
  }

  // Empresa da B3 nas bases da CVM (fichas completas e extras) pelo CNPJ do ticker.
  async function basesBr(api) {
    const [fc, fx] = await Promise.all([pub(api, 'fc', 'fichas-completas-br.json'), api.ensureFichasBr()]);
    return { fc, fx };
  }
  function empresaBr(api, tk) {
    const c = c1644(api);
    const fc = c.fc, fx = api.state.cache.fichasBr;
    const t = String(tk || '').toUpperCase();
    const cnpj = fc?.tickers?.[t] || fx?.tickers?.[t] || fc?.tickers?.[t.replace(/F$/, '')] || null;
    return { cnpj, fc: cnpj ? fc?.empresas?.[cnpj] || null : null, fx: cnpj ? fx?.empresas?.[cnpj] || null : null };
  }
  // Tickers de cada CNPJ (para listas de mercado com o código de negociação).
  function tickersPorCnpj(api) {
    const c = c1644(api);
    if (c.porCnpj) return c.porCnpj;
    const m = new Map();
    for (const [t, cn] of Object.entries(c.fc?.tickers || {})) { if (!m.has(cn)) m.set(cn, []); m.get(cn).push(t); }
    for (const ls of m.values()) ls.sort((a, b) => a.localeCompare(b));
    if (c.fc) c.porCnpj = m;
    return m;
  }
  const classeDoTicker = (tk) => { const m = String(tk || '').match(/(\d{1,2})F?$/); return m ? m[1] : ''; };

  /* ---------- v1648: auxiliares puros da auditoria de dados (expostos para os testes) ---------- */
  // v1648: multiplicador do contrato futuro da B3 em R$ por ponto: WIN R$ 0,20; IND R$ 1; WDO R$ 10; DOL R$ 50
  // (WDO e DOL são cotados em R$ por US$ 1.000, então o ponto vale 10 e 50 reais). Fora dos futuros, 1.
  const MULT_FUT = { WIN: 0.2, IND: 1, WDO: 10, DOL: 50 };
  const raizFuturo = (tk) => { const m = /^(WIN|IND|WDO|DOL)/.exec(String(tk || '').toUpperCase()); return m ? m[1] : ''; };
  const multContrato = (tk) => MULT_FUT[raizFuturo(tk)] || 1;
  // v1648: financeiro de um negócio em R$. Na ponte estimada (profit_rtd_cf) a quantidade sai do volume financeiro
  // do Profit (R$) ÷ preço, então preço × quantidade já está em reais e não leva o multiplicador de novo;
  // no Times & Trades importado a quantidade é em contratos e leva o multiplicador.
  const financeiroNeg = (n, tk) => {
    const px = Number(n?.price), qt = Number(n?.quantity);
    if (!(px > 0 && qt > 0)) return null;
    return px * qt * (n.source === 'profit_rtd_cf' ? 1 : multContrato(tk || n.ticker));
  };
  // v1648: proventos da B3 de um papel. A unit (classe 11) tem linha própria (a soma das ações que a compõem);
  // quando ela existe, só ela vale — antes entravam as linhas ON, PN e unit juntas (SANB11 contava em dobro).
  // Unit sem linha própria fica sem proventos (somar ON + PN não dá o valor da unit) e volta marcada.
  function proventosDaClasse(prov, cl) {
    const ls = Array.isArray(prov) ? prov : [];
    if (cl === '11') {
      const da11 = ls.filter((p) => p.cl === '11');
      if (da11.length) return { lista: da11, semUnit: false };
      const semClasse = ls.filter((p) => !p.cl);
      return { lista: semClasse, semUnit: ls.length > semClasse.length };
    }
    return { lista: ls.filter((p) => !p.cl || !cl || p.cl === cl), semUnit: false };
  }
  // v1648: base de cada período do retorno total = último fechamento ANTES do início (YTD: antes de 1º de janeiro;
  // demais: no dia de início ou no último pregão antes dele). Antes pegava o primeiro pregão depois, pulando um dia.
  function indiceBase(rows, k, fimT, dias) {
    const iniT = k === 'YTD' ? Date.UTC(new Date(fimT * 1000).getUTCFullYear(), 0, 1) / 1000 : fimT - dias * DIA;
    let i0 = -1;
    for (let i = 0; i < rows.length; i++) { if (k === 'YTD' ? rows[i].t < iniT : rows[i].t <= iniT) i0 = i; else break; }
    // Mesma folga de antes para a janela longa: se as velas começam até 7 dias depois do início, usa a primeira.
    if (i0 < 0 && k !== 'YTD' && rows.length && rows[0].t <= iniT + 7 * DIA) i0 = 0;
    return { i0, iniT };
  }
  // v1648: fator de desdobramento/grupamento da B3 em linguagem de gente. A B3 manda o desdobramento como % de aumento
  // (900 = cada ação vira 10, 1:10) e o grupamento como razão (0,1 = 10 ações viram 1, 10:1); bonificação em %.
  function fatorLegivel(api, tipo, f) {
    const n = Number(f), t = String(tipo || '').toUpperCase();
    if (!(n > 0)) return 'fator não informado';
    const q = (x) => api.fmtN(x, Math.abs(x - Math.round(x)) < 1e-6 ? 0 : 2);
    if (t === 'DESDOBRAMENTO') { const k = 1 + n / 100; return `1:${q(k)} (cada ação vira ${q(k)})`; }
    if (t === 'GRUPAMENTO') { const k = 1 / n; return `${q(k)}:1 (${q(k)} ações viram 1)`; }
    if (t === 'BONIFICACAO') return `bonificação de ${api.fmtN(n, 2)}% em ações`;
    return `fator ${api.fmtN(n, 4)} (como a B3 informa)`;
  }
  // v1648: NTN-B de referência = a de vencimento mais perto de 10 anos (prefere a com juros semestrais no empate).
  function ntnbDezAnos(n) {
    const ts = Array.isArray(n?.titulos) ? n.titulos : [];
    const base = Date.parse((n?.dataBase || '') + 'T12:00:00Z') || Date.now();
    const alvo = base + 10 * 365.25 * DIA * 1000;
    let melhor = null;
    for (const t of ts) {
      if (!/^NTN-B/.test(String(t.codigo || ''))) continue;
      const taxa = Number.isFinite(t.taxaCompra) ? t.taxaCompra : Number.isFinite(t.taxaVenda) ? t.taxaVenda : null;
      const v = Date.parse(String(t.vencimento || '') + 'T12:00:00Z');
      if (taxa == null || !Number.isFinite(v)) continue;
      const dist = Math.abs(v - alvo);
      if (!melhor || dist < melhor.dist - DIA * 1000 || (Math.abs(dist - melhor.dist) <= DIA * 1000 && t.codigo === 'NTN-B' && melhor.codigo !== 'NTN-B')) melhor = { dist, taxa, venc: t.vencimento, codigo: t.codigo, data: n.dataBase };
    }
    return melhor;
  }
  // v1648: ofertas que contam no total: só as encerradas (o valor é o registrado na CVM; caducadas e em andamento ficam fora).
  const ofertaConcluida = (o) => /encerrad/i.test(String(o?.situacao || ''));
  // v1648: membros do S&P 500 com mais de uma classe (GOOG/GOOGL, FOX/FOXA, NWS/NWSA, BRK.A/BRK.B) carregam cada um
  // o valor de mercado da empresa inteira na SEC; conta a empresa uma vez só (a classe de maior valor; a outra fica sem peso).
  function semClasseDupla(lista, cikDe) {
    const porCik = new Map();
    for (const a of lista) { const ck = cikDe(a.t); if (!ck || !(a.cap > 0)) continue; const x = porCik.get(ck); if (!x || a.cap > x.cap) porCik.set(ck, a); }
    return lista.map((a) => { const ck = cikDe(a.t); return ck && a.cap > 0 && porCik.get(ck) !== a ? { ...a, cap: null, dupla: porCik.get(ck).t } : a; });
  }
  root.DiarioTerminalFuncoes1648 = Object.freeze({ multContrato, financeiroNeg, proventosDaClasse, indiceBase, fatorLegivel, ntnbDezAnos, ofertaConcluida, semClasseDupla });

  // Velas diárias alinhadas por data (Brasília).
  function porData(api, rows) { const m = new Map(); for (const r of rows || []) m.set(dKey(api, r.t), r); return m; }

  /* =========================================================== HP */
  function agrupar(api, rows, modo) {
    if (modo === 'D') return rows.map((r) => ({ ...r, d: dKey(api, r.t) }));
    const g = new Map();
    for (const r of rows) {
      const d = dKey(api, r.t);
      let k = d.slice(0, 7);
      if (modo === 'S') { const dt = new Date(d + 'T12:00:00Z'); const seg = new Date(dt.getTime() - ((dt.getUTCDay() + 6) % 7) * DIA * 1000); k = seg.toISOString().slice(0, 10); }
      const x = g.get(k);
      if (!x) g.set(k, { d: k, t: r.t, o: r.o, h: r.h, l: r.l, c: r.c, v: r.v || 0, ult: d });
      else { x.h = Math.max(x.h, r.h); x.l = Math.min(x.l, r.l); x.c = r.c; x.v += r.v || 0; x.ult = d; }
    }
    return [...g.values()];
  }
  reg({
    fn: 'HP', tk: true, aliases: ['HISTPRECO', 'TABELA'], titulo: 'Histórico de preços em tabela (diário, semanal ou mensal)',
    async load(api, force) { const per = api.state.hpPer || '1A'; await api.loadCandles(api.state.tk, per === '5A' ? '5A' : '1A', force); },
    click(api, t) {
      const b = t.closest('[data-hp-per]'); if (b) { api.state.hpPer = b.dataset.hpPer; api.recarregar(); return true; }
      const a = t.closest('[data-hp-agr]'); if (a) { api.state.hpAgr = a.dataset.hpAgr; api.renderWorkspace(); return true; }
      return false;
    },
    render(api) {
      const { state, E, fmtN, fmtPct, clsChg, resolveSymbol } = api;
      const per = state.hpPer || '1A', agr = state.hpAgr || 'D';
      const sym = resolveSymbol(state.tk);
      const cd = state.cache.candles.get(sym.cf + '|' + (per === '5A' ? '1d5a' : '1d'));
      const base = api.slicePeriod(cd?.all || [], per === '5A' ? '5A' : per);
      const lin = agrupar(api, base, agr);
      const dec = sym.dec ?? 2;
      const linhas = lin.map((r, i) => ({ ...r, var: i > 0 && lin[i - 1].c > 0 ? (r.c / lin[i - 1].c - 1) * 100 : null, amp: r.l > 0 ? (r.h / r.l - 1) * 100 : null }));
      const desc = [...linhas].reverse().slice(0, 400);
      const tr = desc.map((r) => `<tr><td class="num flat">${E(agr === 'M' ? dCurta(api, r.d) : dCurta(api, r.d))}</td><td class="num">${fmtN(r.o, dec)}</td><td class="num">${fmtN(r.h, dec)}</td><td class="num">${fmtN(r.l, dec)}</td><td class="num amb">${fmtN(r.c, dec)}</td><td class="num ${clsChg(r.var)}">${r.var == null ? '—' : fmtPct(r.var, 2)}</td><td class="num flat">${r.amp == null ? '—' : fmtN(r.amp, 2) + '%'}</td><td class="num flat">${r.v ? fmtVol(api, r.v) : '—'}</td></tr>`).join('');
      const ok = linhas.filter((r) => r.var != null);
      const max = linhas.reduce((a, r) => (!a || r.h > a.h ? r : a), null), min = linhas.reduce((a, r) => (!a || r.l < a.l ? r : a), null);
      const totalVar = linhas.length >= 2 ? (linhas[linhas.length - 1].c / linhas[0].c - 1) * 100 : null;
      const vols = linhas.map((r) => r.v).filter((v) => v > 0);
      const altas = ok.filter((r) => r.var > 0).length, baixas = ok.filter((r) => r.var < 0).length;
      const melhor = ok.reduce((a, r) => (!a || r.var > a.var ? r : a), null), pior = ok.reduce((a, r) => (!a || r.var < a.var ? r : a), null);
      const nomeAgr = { D: 'dias', S: 'semanas', M: 'meses' }[agr];
      const graf = base.length >= 2 ? api.svgLinhas([{ rot: sym.disp, cor: '#ffa028', pts: base.map((r) => [(r.t - base[0].t) / Math.max(1, base[base.length - 1].t - base[0].t), r.c]) }], { altura: 160, rotY: (v) => fmtN(v, dec), rotX: [[0, dCurta(api, dKey(api, base[0].t))], [1, dCurta(api, dKey(api, base[base.length - 1].t))]] }) : '';
      const lateral = painel(api, 'Resumo do período', kpis(api, [
        ['Variação', totalVar == null ? '—' : fmtPct(totalVar, 2), `${linhas.length} ${nomeAgr}`, clsChg(totalVar)],
        ['Máxima', max ? fmtN(max.h, dec) : '—', max ? 'em ' + E(dCurta(api, max.d)) : ''],
        ['Mínima', min ? fmtN(min.l, dec) : '—', min ? 'em ' + E(dCurta(api, min.d)) : ''],
        ['Volume médio', vols.length ? fmtVol(api, media(vols)) : '—', `por ${nomeAgr.replace(/s$/, '').replace('mese', 'mês')}`],
        [`${nomeAgr[0].toUpperCase() + nomeAgr.slice(1)} de alta`, String(altas), `${baixas} de baixa`],
        ['Maior alta', melhor ? fmtPct(melhor.var, 2) : '—', melhor ? E(dCurta(api, melhor.d)) : '', 'up'],
        ['Maior queda', pior ? fmtPct(pior.var, 2) : '—', pior ? E(dCurta(api, pior.d)) : '', 'dn']
      ]) + (graf ? `<div style="margin-top:10px">${graf}</div>` : ''));
      return tela(api, {
        titulo: `HP · Histórico de preços · ${E(sym.disp)}`, badge: `${E(sym.nome || sym.disp)} · ${linhas.length} linhas`,
        barras: menuAtivo(api, 'HP') + `<div class="hs-bar"><span>Período:</span>${botoes(api, [['1M', '1 mês'], ['6M', '6 meses'], ['1A', '1 ano'], ['5A', '5 anos']], per, 'data-hp-per')}<span style="margin-left:10px">Linha:</span>${botoes(api, [['D', 'Diária'], ['S', 'Semanal'], ['M', 'Mensal']], agr, 'data-hp-agr')}</div>`,
        corpo: tabela('<th class="num">Data</th><th class="num">Abertura</th><th class="num">Máxima</th><th class="num">Mínima</th><th class="num">Fechamento</th><th class="num">Variação</th><th class="num">Amplitude</th><th class="num">Volume</th>', tr, cd ? 'Sem velas neste período.' : 'Carregando as velas…', 8),
        nota: `Velas diárias da borda (Cloudflare); semanal começa na segunda-feira. Variação contra a linha anterior; amplitude = máxima ÷ mínima − 1.`,
        lateral
      });
    }
  });

  /* =========================================================== VAP */
  // Volume por preço a partir das velas: o volume de cada vela é repartido igualmente entre a máxima e a mínima.
  function perfilVolume(rows, faixas = 40) {
    const ok = rows.filter((r) => r.v > 0 && r.h >= r.l && r.l > 0);
    if (ok.length < 3) return null;
    const lo = Math.min(...ok.map((r) => r.l)), hi = Math.max(...ok.map((r) => r.h));
    if (!(hi > lo)) return null;
    const passo = (hi - lo) / faixas;
    const vol = new Array(faixas).fill(0);
    for (const r of ok) {
      if (r.h === r.l) { vol[Math.min(faixas - 1, Math.floor((r.c - lo) / passo))] += r.v; continue; }
      const i0 = Math.max(0, Math.floor((r.l - lo) / passo)), i1 = Math.min(faixas - 1, Math.floor((r.h - lo) / passo - 1e-9));
      for (let i = i0; i <= i1; i++) {
        const a = Math.max(r.l, lo + i * passo), b = Math.min(r.h, lo + (i + 1) * passo);
        if (b > a) vol[i] += r.v * (b - a) / (r.h - r.l);
      }
    }
    const total = vol.reduce((s, x) => s + x, 0);
    let poc = 0; for (let i = 1; i < faixas; i++) if (vol[i] > vol[poc]) poc = i;
    let a = poc, b = poc, soma = vol[poc];
    while (soma < total * 0.7 && (a > 0 || b < faixas - 1)) {
      const va = a > 0 ? vol[a - 1] : -1, vb = b < faixas - 1 ? vol[b + 1] : -1;
      if (vb >= va) { b++; soma += vol[b]; } else { a--; soma += vol[a]; }
    }
    const meio = (i) => lo + (i + 0.5) * passo;
    return { lo, hi, passo, vol, total, poc, pocPx: meio(poc), vaL: lo + a * passo, vaH: lo + (b + 1) * passo, iA: a, iB: b, pctVA: total > 0 ? soma / total * 100 : null, n: ok.length, meio };
  }
  const VAP_PER = [['5M', 'Hoje (5 min)'], ['15M', '5 dias (15 min)'], ['1H', '1 mês (60 min)'], ['6M', '6 meses (diário)']];
  reg({
    fn: 'VAP', tk: true, aliases: ['VP', 'VOLPRECO', 'PERFIL'], titulo: 'Volume por preço: preço de maior volume e área de valor',
    async load(api, force) { await api.loadCandles(api.state.tk, api.state.vapPer || '5M', force); },
    click(api, t) { const b = t.closest('[data-vap-per]'); if (b) { api.state.vapPer = b.dataset.vapPer; api.recarregar(); return true; } return false; },
    render(api) {
      const { state, E, fmtN, fmtPct, resolveSymbol } = api;
      const per = state.vapPer || '5M';
      const sym = resolveSymbol(state.tk), dec = sym.dec ?? 2;
      const iv = { '5M': '5m', '15M': '15m', '1H': '60m', '6M': '1d' }[per];
      const cd = state.cache.candles.get(sym.cf + '|' + iv);
      const rows = api.slicePeriod(cd?.all || [], per);
      const p = perfilVolume(rows);
      const ult = rows.length ? rows[rows.length - 1].c : null;
      let corpo;
      if (!p) corpo = vazio(api, cd ? (rows.length ? 'Estas velas não trazem volume (índices e moedas não têm volume na borda). Use uma ação, um ETF ou um futuro.' : 'Sem velas neste período.') : 'Carregando as velas…');
      else {
        const mx = Math.max(...p.vol);
        const iUlt = ult != null ? Math.min(p.vol.length - 1, Math.max(0, Math.floor((ult - p.lo) / p.passo))) : -1;
        const linhas = [];
        for (let i = p.vol.length - 1; i >= 0; i--) {
          const w = mx > 0 ? p.vol[i] / mx * 100 : 0;
          const dentro = i >= p.iA && i <= p.iB;
          const cor = i === p.poc ? '#ffa028' : dentro ? 'rgba(255,160,40,.45)' : 'rgba(148,163,184,.35)';
          linhas.push(`<div class="x1644-vap-l${i === iUlt ? ' x1644-vap-ult' : ''}"><span class="num">${fmtN(p.meio(i), dec)}</span><span class="x1644-vap-t"><i style="width:${w.toFixed(1)}%;background:${cor}"></i></span><b class="num flat">${fmtVol(api, p.vol[i])}</b><em>${i === p.poc ? 'POC' : i === iUlt ? 'último' : ''}</em></div>`);
        }
        corpo = `<div class="x1644-vap" role="img" aria-label="Volume por faixa de preço de ${E(sym.disp)}">${linhas.join('')}</div>`;
      }
      const pos = p && ult != null ? (ult > p.vaH ? 'acima da área de valor' : ult < p.vaL ? 'abaixo da área de valor' : 'dentro da área de valor') : '—';
      const lateral = p ? painel(api, 'Leitura', kpis(api, [
        ['Preço de maior volume (POC)', fmtN(p.pocPx, dec), ult ? `último ${fmtN(ult, dec)} · ${fmtPct((ult / p.pocPx - 1) * 100, 2)}` : ''],
        ['Topo da área de valor', fmtN(p.vaH, dec), '70% do volume abaixo deste preço e acima do fundo'],
        ['Fundo da área de valor', fmtN(p.vaL, dec), `faixa de ${fmtN(p.vaH - p.vaL, dec)} (${fmtN((p.vaH / p.vaL - 1) * 100, 2)}%)`],
        ['Último preço', E(pos), ''],
        ['Volume no período', fmtVol(api, p.total), `${p.n} velas · faixas de ${fmtN(p.passo, dec)}`]
      ])) : '';
      return tela(api, {
        titulo: `VAP · Volume por preço · ${E(sym.disp)}`, badge: E(VAP_PER.find((x) => x[0] === per)?.[1] || ''),
        barras: menuAtivo(api, 'VAP') + `<div class="hs-bar"><span>Período:</span>${botoes(api, VAP_PER, per, 'data-vap-per')}</div>`,
        corpo,
        nota: 'Estimado pelas velas da borda: o volume de cada vela é repartido por igual entre a máxima e a mínima. A área de valor reúne 70% do volume em volta do POC. Negócio a negócio fica em QR, pela ponte do Profit.',
        lateral
      });
    }
  });

  /* =========================================================== QR (Times & Trades) */
  async function lerD1(api, tabela, query) {
    const acc = api.state.cache.account || {};
    if (!acc.uid || !acc.edgeAt) return { erro: 'conta' };
    if (acc.edgeExp && Date.now() >= acc.edgeExp - 30000) return { erro: 'conta' };
    try {
      const d = await api.fetchJson(D1 + tabela + '?' + query + '&user_id=eq.' + encodeURIComponent(acc.uid), { headers: { Authorization: 'Bearer ' + acc.edgeAt, Accept: 'application/json' }, cache: 'no-store' }, 10000);
      return { rows: Array.isArray(d) ? d : (Array.isArray(d?.rows) ? d.rows : []) };
    } catch (e) { return { erro: String(e?.message || 'rede') }; }
  }
  async function carregarQr(api) {
    const tk = api.state.tk, dia = api.hojeIso();
    const c = c1644(api);
    const [neg, fl] = await Promise.all([
      lerD1(api, 'fluxo_negocios', 'select=trade_id,ticker,traded_at,price,quantity,side,buyer,seller,source&ticker=eq.' + encodeURIComponent(tk) + '&traded_at=gte.' + encodeURIComponent(dia + 'T00:00:00-03:00') + '&order=traded_at.desc,trade_id.desc&limit=500'),
      lerD1(api, 'fluxo_acoes', 'select=dia,ativo,ult,var,neg,vol,compra,venda,saldo,updated_at&ativo=eq.' + encodeURIComponent(tk) + '&dia=eq.' + dia + '&limit=1')
    ]);
    const antes = c.qr && c.qr.tk === tk ? JSON.stringify(c.qr.neg) + JSON.stringify(c.qr.fl) : '';
    c.qr = { tk, dia, em: Date.now(), erro: neg.erro || null, neg: neg.rows || [], fl: (fl.rows || [])[0] || null };
    return antes !== JSON.stringify(c.qr.neg) + JSON.stringify(c.qr.fl);
  }
  reg({
    fn: 'QR', tk: true, aliases: ['TT', 'TIMES', 'NEGOCIOS', 'TAS', 'TSALES'], titulo: 'Negócio a negócio do dia (Times & Trades) pela ponte do Profit',
    async load(api) { await carregarQr(api); },
    async live(api) {
      const c = c1644(api);
      if (c.qrLendo || (c.qr && Date.now() - c.qr.em < 10000)) return;
      c.qrLendo = true;
      try { if (await carregarQr(api)) api.renderWorkspace(); } finally { c.qrLendo = false; }
    },
    render(api) {
      const { state, E, fmtN } = api;
      const q = c1644(api).qr;
      const tk = state.tk;
      const neg = q && q.tk === tk ? q.neg : [];
      let corpo;
      if (!q) corpo = vazio(api, 'Lendo os negócios da ponte do Profit…');
      else if (q.erro === 'conta') corpo = vazio(api, 'Entre na sua conta no Diário e deixe a ponte do Profit ligada para ver os negócios de hoje aqui.');
      else if (q.erro && !neg.length) corpo = vazio(api, 'Não consegui ler a ponte agora (' + q.erro + '). Tento de novo em 10 segundos.');
      else {
        const lado = (s) => (String(s).toLowerCase() === 'buy' ? '<span class="up">COMPRA</span>' : String(s).toLowerCase() === 'sell' ? '<span class="dn">VENDA</span>' : '<span class="flat">—</span>');
        // v1648: financeiro com o multiplicador do contrato (WIN, IND, WDO, DOL); na ponte estimada de um futuro a quantidade não é de contratos.
        const fut = !!raizFuturo(tk);
        const tr = neg.slice(0, 300).map((n) => { const px = api.num(n.price), qt = api.num(n.quantity), fin = financeiroNeg(n, tk); return `<tr><td class="num flat">${E(new Date(n.traded_at).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' }))}</td><td class="num amb">${fmtN(px, 2)}</td><td class="num">${fut && n.source === 'profit_rtd_cf' ? '—' : fmtN(qt, 0)}</td><td class="num flat">${fin != null ? fmtR(api, fin) : '—'}</td><td>${lado(n.side)}</td><td class="flat">${E(n.source === 'profit_rtd_cf' ? 'Ponte (estimado)' : (n.buyer && n.buyer !== 'RTD' ? n.buyer + ' → ' + (n.seller || '') : 'Times & Trades'))}</td></tr>`; }).join('');
        corpo = tabela('<th class="num">Hora</th><th class="num">Preço</th><th class="num">Quantidade</th><th class="num">Financeiro</th><th>Agressor</th><th>Origem</th>', tr, `Sem negócios de ${E(tk)} hoje na ponte. A ponte precisa estar ligada com ${E(tk)} na lista de ativos.`, 6);
      }
      // Agressão por janela de 5 minutos.
      const jan = new Map();
      let qc = 0, qv = 0;
      for (const n of neg) {
        const fin = financeiroNeg(n, tk) || 0; // v1648: com o multiplicador do contrato nos futuros
        const d = new Date(n.traded_at); const m = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
        const k = m.slice(0, 3) + String(Math.floor(Number(m.slice(3)) / 5) * 5).padStart(2, '0');
        const x = jan.get(k) || { c: 0, v: 0 };
        if (String(n.side).toLowerCase() === 'buy') { x.c += fin; qc += fin; } else if (String(n.side).toLowerCase() === 'sell') { x.v += fin; qv += fin; }
        jan.set(k, x);
      }
      const janelas = [...jan.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14).map(([k, x]) => ({ rot: k, v: x.c - x.v }));
      const fl = q?.fl;
      const maiores = [...neg].sort((a, b) => (financeiroNeg(b, tk) || 0) - (financeiroNeg(a, tk) || 0)).slice(0, 8); // v1648
      const lateral = (neg.length || fl) ? painel(api, 'Agressão de hoje', kpis(api, [
        fl ? ['Saldo do dia (ponte)', fmtR(api, fl.saldo), `compra ${fmtR(api, fl.compra)} · venda ${fmtR(api, fl.venda)}`, api.clsChg(fl.saldo)] : null,
        ['Saldo nos negócios listados', fmtR(api, qc - qv), `${neg.length} negócios`, api.clsChg(qc - qv)],
        fl ? ['Negócios no dia', fmtN(fl.neg, 0), `volume ${fmtR(api, fl.vol)}`] : null
      ]) + (janelas.length ? `<div class="hs-stats-title" style="margin:10px 0 6px">Saldo por janela de 5 minutos</div>${api.barrasHtml(janelas, { fmt: (v) => fmtR(api, v) })}` : '') + (maiores.length ? `<div class="hs-stats-title" style="margin:10px 0 6px">Maiores negócios</div>${tabela('<th class="num">Hora</th><th class="num">Preço</th><th class="num">Financeiro</th>', maiores.map((n) => `<tr><td class="num flat">${E(new Date(n.traded_at).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' }))}</td><td class="num">${fmtN(n.price, 2)}</td><td class="num amb">${fmtR(api, financeiroNeg(n, tk))}</td></tr>`).join(''), '', 3)}` : '')) : '';
      return tela(api, {
        titulo: `QR · Negócios de hoje · ${E(tk)}`, badge: q?.em ? 'lido às ' + E(new Date(q.em).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })) + ' · atualiza a cada 10 s' : '',
        barras: menuAtivo(api, 'QR'), corpo,
        nota: 'Negócios da ponte do Profit guardados na Cloudflare (D1), só da sua conta. A ponte deduz o agressor pela direção do preço entre uma leitura e outra; um Times & Trades exportado do Profit e importado no Fluxo aparece aqui com o agressor real.' + (raizFuturo(tk) ? ` Financeiro de ${E(raizFuturo(tk))} em reais: pontos × contratos × R$ ${fmtN(multContrato(tk), 2)} por ponto; na ponte estimada a quantidade de contratos não é conhecida (vem do volume financeiro do Profit).` : ''), // v1648
        lateral
      });
    }
  });

  /* =========================================================== HVT / SKEW */
  const ncdf = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
  function bs(S, K, T, r, v, call) {
    const sq = v * Math.sqrt(T), d1 = (Math.log(S / K) + (r + v * v / 2) * T) / sq, d2 = d1 - sq;
    return call ? S * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2) : K * Math.exp(-r * T) * ncdf(-d2) - S * ncdf(-d1);
  }
  function volImplicita(preco, S, K, T, r, call) {
    if (!(preco > 0 && S > 0 && K > 0 && T > 0)) return null;
    const intr = call ? Math.max(0, S - K * Math.exp(-r * T)) : Math.max(0, K * Math.exp(-r * T) - S);
    if (preco <= intr + 0.005) return null;
    let lo = 0.01, hi = 4;
    if (bs(S, K, T, r, hi, call) < preco) return null;
    for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; if (bs(S, K, T, r, m, call) > preco) hi = m; else lo = m; }
    return (lo + hi) / 2 * 100;
  }
  // v1648: Selic na ordem que o resto do Terminal usa: /v1/juros ao vivo (selic.v), depois a meta do Banco Central
  // em macro-fiscal.json. v1699: sem nenhuma das duas, a taxa fica vazia e a tela avisa.
  function selicInfo(api) {
    const ok = (v) => { const n = api.num(v); return n != null && n > 0 && n < 60 ? n : null; };
    // v1652: Selic única do app (DiarioDados.macro.selic(), do registro de taxas). HVT (juro do Black-Scholes) e WPE leem daqui.
    const D = root.DiarioDados;
    if (D?.macro?.selic) {
      let s = null;
      try { s = D.macro.selic(); } catch { s = null; }
      if (s && ok(s.v) != null) return { v: ok(s.v), fonte: s.fonte || 'Banco Central', reserva: false };
    }
    const j = api.state.cache.juros, mf = api.state.cache.macroFiscal;
    const vivo = ok(j?.selic?.v ?? j?.selic?.valor ?? (typeof j?.selic === 'number' ? j.selic : null));
    if (vivo != null) return { v: vivo, fonte: 'juros ao vivo', reserva: false };
    const meta = ok(mf?.brasil?.selic_meta?.valor);
    if (meta != null) return { v: meta, fonte: 'meta do Banco Central', reserva: false };
    return { v: null, fonte: 'a Selic ainda não chegou do Banco Central', reserva: true };
  }
  const selic = (api) => selicInfo(api).v;
  function superficie(api, d) {
    if (!d || !Array.isArray(d.series) || !(api.num(d.spot) > 0) || selic(api) == null) return null; // v1699: sem a Selic oficial, sem volatilidade implícita
    const S = api.num(d.spot), r = Math.log(1 + selic(api) / 100);
    const base = Date.parse((d.data || api.hojeIso()) + 'T17:00:00-03:00');
    const pts = [];
    for (const x of d.series) {
      const K = api.num(x.k), u = api.num(x.u), n = api.num(x.n) || 0;
      if (!(K > 0 && u > 0 && n >= 1) || K < S * 0.7 || K > S * 1.3) continue;
      const T = (Date.parse(x.v + 'T17:00:00-03:00') - base) / (365 * DIA * 1000);
      if (!(T > 2 / 365)) continue;
      const call = x.t === 'C';
      if ((call && K < S * 0.97) || (!call && K > S * 1.03)) continue; // só fora do dinheiro (e perto dele): preço mais limpo
      const iv = volImplicita(u, S, K, T, r, call);
      if (iv != null && iv > 3 && iv < 250) pts.push({ v: x.v, K, T, iv, call, n });
    }
    const vencs = [...new Set(pts.map((p) => p.v))].sort();
    const porV = vencs.map((v) => {
      const ps = pts.filter((p) => p.v === v).sort((a, b) => a.K - b.K);
      const perto = (alvo) => ps.reduce((a, p) => (!a || Math.abs(p.K - alvo) < Math.abs(a.K - alvo) ? p : a), null);
      const atm = ps.filter((p) => Math.abs(p.K / S - 1) <= 0.03);
      const p90 = ps.filter((p) => !p.call && Math.abs(p.K / S - 0.9) <= 0.04), c110 = ps.filter((p) => p.call && Math.abs(p.K / S - 1.1) <= 0.04);
      const ivAtm = atm.length ? media(atm.map((p) => p.iv)) : perto(S)?.iv ?? null;
      const ivP = p90.length ? perto(S * 0.9)?.iv : null, ivC = c110.length ? perto(S * 1.1)?.iv : null;
      return { v, T: ps[0]?.T, ps, ivAtm, ivP, ivC, skew: ivP != null && ivC != null ? ivP - ivC : null, n: ps.length };
    }).filter((x) => x.n >= 2);
    return { S, r, porV, data: d.data };
  }
  reg({
    fn: 'HVT', tk: true, aliases: ['SKEW', 'HVG', 'OVDV', 'IVOL', 'VOLAT', 'HIVG'], titulo: 'Volatilidade histórica × implícita, skew e estrutura a termo',
    async load(api, force) {
      const tk = api.state.tk;
      await Promise.allSettled([api.loadCandles(tk, '5A', force), api.ensureFiscal(), api.ensureJuros ? api.ensureJuros() : null, ehBR(api, tk) ? api.ensureOpcoesB3(tk) : null]); // v1648: Selic ao vivo
    },
    render(api) {
      const { state, E, fmtN, resolveSymbol } = api;
      const tk = state.tk, sym = resolveSymbol(tk);
      const cd = state.cache.candles.get(sym.cf + '|1d5a') || state.cache.candles.get(sym.cf + '|1d');
      const rows = (cd?.all || []).filter((r) => r.c > 0);
      const ret = retornosLog(rows);
      const hv = (n) => ret.length >= n ? desvio(ret.slice(-n)) * Math.sqrt(252) * 100 : null;
      const janelas = [10, 20, 60, 120, 250].map((n) => [n, hv(n)]);
      // HV20 móvel (último ano para o gráfico; 5 anos para o percentil).
      const movel = [];
      for (let i = 20; i <= ret.length; i++) movel.push({ t: rows[i].t, v: desvio(ret.slice(i - 20, i)) * Math.sqrt(252) * 100 });
      const hv20 = movel.length ? movel[movel.length - 1].v : null;
      const pct = percentil(movel.map((x) => x.v), hv20);
      const ano = movel.filter((x) => x.t >= (rows[rows.length - 1]?.t || 0) - 370 * DIA);
      const graf = ano.length > 20 ? api.svgLinhas([{ rot: 'HV20', cor: '#ffa028', pts: ano.map((x) => [(x.t - ano[0].t) / Math.max(1, ano[ano.length - 1].t - ano[0].t), x.v]) }], { altura: 170, rotY: (v) => fmtN(v, 1) + '%', rotX: [[0, dCurta(api, dKey(api, ano[0].t))], [1, dCurta(api, dKey(api, ano[ano.length - 1].t))]] }) : '';
      const opc = ehBR(api, tk) ? state.cache.opcB3?.[tk] : null;
      const sup = superficie(api, opc);
      const v1 = sup?.porV.find((x) => x.T >= 7 / 365 && x.ivAtm != null) || sup?.porV[0];
      const sorriso = (() => {
        if (!v1) return [];
        const porK = new Map(); for (const p of v1.ps) { if (!porK.has(p.K)) porK.set(p.K, []); porK.get(p.K).push(p.iv); }
        const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
        const pts = [...porK.entries()].sort((a, b) => a[0] - b[0]).map(([K, ivs]) => ({ K, iv: med(ivs) }));
        // Tira o ponto que destoa mais de 25% da mediana dos vizinhos (preço velho de opção pouco negociada).
        return pts.filter((p, i) => { const viz = pts.slice(Math.max(0, i - 2), i + 3).filter((q) => q !== p).map((q) => q.iv); return viz.length < 2 || Math.abs(p.iv / med(viz) - 1) <= 0.25; });
      })();
      const smile = sorriso.length >= 3 ? api.svgLinhas([{ rot: 'IV', cor: '#38bdf8', pts: sorriso.map((p) => [(p.K - sorriso[0].K) / Math.max(1e-9, sorriso[sorriso.length - 1].K - sorriso[0].K), p.iv]) }], { altura: 200, rotY: (v) => fmtN(v, 1) + '%', rotX: [[0, 'strike ' + fmtN(sorriso[0].K, 2)], [1, fmtN(sorriso[sorriso.length - 1].K, 2)]] }) : '';
      const corpo = kpis(api, [
        ...janelas.map(([n, v]) => [`Histórica ${n} pregões`, v == null ? '—' : fmtN(v, 1) + '%', 'anualizada']),
        ['Percentil da HV20', pct == null ? '—' : pct + 'º', `contra ${movel.length} pregões`],
        v1?.ivAtm != null ? ['Implícita no dinheiro', fmtN(v1.ivAtm, 1) + '%', 'venc. ' + E(dCurta(api, v1.v))] : null,
        v1?.ivAtm != null && hv20 ? ['Implícita ÷ histórica 20', fmtN(v1.ivAtm / hv20, 2) + '×', v1.ivAtm > hv20 ? 'opções mais caras que o movimento recente' : 'opções mais baratas que o movimento recente'] : null,
        v1?.skew != null ? ['Skew 90% − 110%', (v1.skew > 0 ? '+' : '') + fmtN(v1.skew, 1) + ' p.p.', 'put 10% abaixo − call 10% acima', v1.skew > 0 ? 'dn' : 'up'] : null
      ]) + (graf ? `<div class="hs-stats-title" style="margin:12px 0 6px">Volatilidade histórica de 20 pregões · 1 ano</div>${graf}` : '') +
        (sup ? `<div class="hs-stats-title" style="margin:12px 0 6px">Estrutura a termo (implícita no dinheiro)</div>${tabela('<th class="num">Vencimento</th><th class="num">Dias</th><th class="num">IV no dinheiro</th><th class="num">IV put 90%</th><th class="num">IV call 110%</th><th class="num">Skew</th><th class="num">Séries</th>', sup.porV.slice(0, 8).map((x) => `<tr><td class="num">${E(dCurta(api, x.v))}</td><td class="num flat">${fmtN(x.T * 365, 0)}</td><td class="num amb">${x.ivAtm == null ? '—' : fmtN(x.ivAtm, 1) + '%'}</td><td class="num">${x.ivP == null ? '—' : fmtN(x.ivP, 1) + '%'}</td><td class="num">${x.ivC == null ? '—' : fmtN(x.ivC, 1) + '%'}</td><td class="num ${x.skew > 0 ? 'dn' : 'up'}">${x.skew == null ? '—' : (x.skew > 0 ? '+' : '') + fmtN(x.skew, 1)}</td><td class="num flat">${x.n}</td></tr>`).join(''), '', 7)}` : '');
      const lateral = smile ? painel(api, `Sorriso da volatilidade · ${dCurta(api, v1.v)}`, smile + `<div class="mut v1630-nota">Implícita por strike (mediana quando há call e put), só opções fora do dinheiro com negócio no dia; ponto que destoa mais de 25% dos vizinhos fica de fora.</div>` + (sorriso.length ? tabela('<th class="num">Strike</th><th class="num">IV</th><th class="num">vs à vista</th>', sorriso.map((p) => `<tr><td class="num">${fmtN(p.K, 2)}</td><td class="num amb">${fmtN(p.iv, 1)}%</td><td class="num flat">${api.fmtPct((p.K / sup.S - 1) * 100, 1)}</td></tr>`).join(''), '', 3) : '')) : '';
      return tela(api, {
        titulo: `HVT · Volatilidade · ${E(sym.disp)}`, badge: sup ? `à vista ${fmtN(sup.S, 2)} · opções de ${E(dCurta(api, sup.data))}` : E(sym.nome || ''),
        barras: menuAtivo(api, 'HVT'), corpo: rows.length ? corpo : vazio(api, cd ? 'Sem velas para calcular.' : 'Carregando as velas…'),
        nota: `Histórica = desvio dos retornos diários (log) × √252. ${ehBR(api, tk) ? (opc && selic(api) == null ? 'A Selic ainda não chegou do Banco Central: a volatilidade implícita não é calculada.' : opc ? `Implícita por Black-Scholes no último preço de cada opção (B3, COTAHIST), Selic de ${fmtN(selic(api), 2)}% como juro (${E(selicInfo(api).fonte)}${selicInfo(api).reserva ? '; confira a IV' : ''}); opção com pouco negócio pode ter preço velho.` : `${E(tk)} não tem opções líquidas na base da B3.`) : 'Implícita só para opções da B3; para SPX, SPY, QQQ e EWZ use o GEX.'}`,
        lateral
      });
    }
  });

  /* =========================================================== BETA */
  function regressao(api, a, b) {
    const ma = porData(api, a), mb = porData(api, b);
    const dias = [...ma.keys()].filter((d) => mb.has(d)).sort();
    const ra = [], rb = [], ts = [];
    for (let i = 1; i < dias.length; i++) {
      const a0 = ma.get(dias[i - 1]).c, a1 = ma.get(dias[i]).c, b0 = mb.get(dias[i - 1]).c, b1 = mb.get(dias[i]).c;
      if (a0 > 0 && a1 > 0 && b0 > 0 && b1 > 0) { ra.push(a1 / a0 - 1); rb.push(b1 / b0 - 1); ts.push(ma.get(dias[i]).t); }
    }
    const calc = (x, y) => {
      if (x.length < 20) return null;
      const mx = media(x), my = media(y);
      let cov = 0, vx = 0, vy = 0;
      for (let i = 0; i < x.length; i++) { cov += (x[i] - mx) * (y[i] - my); vx += (x[i] - mx) ** 2; vy += (y[i] - my) ** 2; }
      const beta = vy > 0 ? cov / vy : null, corr = vx > 0 && vy > 0 ? cov / Math.sqrt(vx * vy) : null;
      return { beta, corr, r2: corr != null ? corr * corr : null, alfa: beta != null ? (mx - beta * my) * 252 * 100 : null, volA: Math.sqrt(vx / (x.length - 1) * 252) * 100, volB: Math.sqrt(vy / (y.length - 1) * 252) * 100, n: x.length };
    };
    const tudo = calc(ra, rb);
    const movel = [];
    for (let i = 60; i <= ra.length; i += 1) { const r = calc(ra.slice(i - 60, i), rb.slice(i - 60, i)); if (r?.beta != null) movel.push({ t: ts[i - 1], v: r.beta }); }
    return { ...tudo, movel };
  }
  const BETA_PER = [['6M', '6 meses'], ['1A', '1 ano'], ['2A', '2 anos'], ['5A', '5 anos']];
  const refsBeta = (api, tk) => (ehBR(api, tk) ? [['IBOV', 'Ibovespa'], ['SPX', 'S&P 500'], ['USDBRL', 'Dólar']] : [['SPX', 'S&P 500'], ['NDX', 'Nasdaq 100'], ['DXY', 'Índice do dólar']]);
  reg({
    fn: 'BETA', tk: true, aliases: ['BETAS', 'SENS'], titulo: 'Beta e correlação do ativo com o índice, o S&P e o dólar',
    async load(api, force) { const tk = api.state.tk; await Promise.allSettled([tk, ...refsBeta(api, tk).map((r) => r[0])].map((x) => api.loadCandles(x, '5A', force))); },
    click(api, t) { const b = t.closest('[data-beta-per]'); if (b) { api.state.betaPer = b.dataset.betaPer; api.renderWorkspace(); return true; } return false; },
    render(api) {
      const { state, E, fmtN, fmtPct, resolveSymbol } = api;
      const tk = state.tk, per = state.betaPer || '1A';
      const corte = { '6M': 185, '1A': 370, '2A': 740, '5A': 1830 }[per] * DIA;
      const velas = (x) => { const s = resolveSymbol(x); const cd = state.cache.candles.get(s.cf + '|1d5a') || state.cache.candles.get(s.cf + '|1d'); const all = cd?.all || []; const fim = all.length ? all[all.length - 1].t : 0; return all.filter((r) => r.t >= fim - corte); };
      const a = velas(tk);
      const refs = refsBeta(api, tk).map(([r, nome]) => ({ r, nome, x: regressao(api, a, velas(r)) }));
      const p = refs[0]?.x;
      const graf = p?.movel?.length > 10 ? api.svgLinhas([{ rot: 'beta 60d', cor: '#ffa028', pts: p.movel.map((m) => [(m.t - p.movel[0].t) / Math.max(1, p.movel[p.movel.length - 1].t - p.movel[0].t), m.v]) }], { altura: 170, base: 1, rotY: (v) => fmtN(v, 2), rotX: [[0, dCurta(api, dKey(api, p.movel[0].t))], [1, dCurta(api, dKey(api, p.movel[p.movel.length - 1].t))]] }) : '';
      const tr = refs.map(({ r, nome, x }) => `<tr><td class="tk">${E(r)}</td><td class="nm">${E(nome)}</td><td class="num amb">${x?.beta == null ? '—' : fmtN(x.beta, 2)}</td><td class="num">${x?.corr == null ? '—' : fmtN(x.corr, 2)}</td><td class="num">${x?.r2 == null ? '—' : fmtN(x.r2 * 100, 0) + '%'}</td><td class="num ${api.clsChg(x?.alfa)}">${x?.alfa == null ? '—' : fmtPct(x.alfa, 1)}</td><td class="num flat">${x?.n ?? '—'}</td></tr>`).join('');
      const corpo = (p ? kpis(api, [
        [`Beta contra ${refs[0].nome}`, fmtN(p.beta, 2), p.beta > 1 ? `sobe e cai ${fmtN(p.beta, 2)} vez o índice, em média` : `move ${fmtN(p.beta * 100, 0)}% do índice, em média`],
        ['Correlação', fmtN(p.corr, 2), `R² ${fmtN(p.r2 * 100, 0)}%: parte do movimento explicada pelo índice`],
        ['Volatilidade anual', fmtN(p.volA, 1) + '%', `${refs[0].nome}: ${fmtN(p.volB, 1)}%`],
        ['Alfa anualizado', fmtPct(p.alfa, 1), 'retorno além do que o beta explica', api.clsChg(p.alfa)]
      ]) : vazio(api, a.length ? 'Poucos pregões em comum para calcular.' : 'Carregando as velas…')) +
        `<div class="hs-stats-title" style="margin:12px 0 6px">Contra cada referência</div>${tabela('<th>Ref.</th><th>Nome</th><th class="num">Beta</th><th class="num">Correlação</th><th class="num">R²</th><th class="num">Alfa a.a.</th><th class="num">Pregões</th>', tr, '', 7)}` +
        (graf ? `<div class="hs-stats-title" style="margin:12px 0 6px">Beta de 60 pregões contra ${E(refs[0].nome)} ao longo do período</div>${graf}` : '');
      return tela(api, {
        titulo: `BETA · ${E(tk)}`, badge: E(BETA_PER.find((x) => x[0] === per)?.[1] || ''),
        barras: menuAtivo(api, 'BETA') + `<div class="hs-bar"><span>Período:</span>${botoes(api, BETA_PER, per, 'data-beta-per')}</div>`,
        corpo, nota: 'Retornos diários nas datas em que os dois negociaram. Beta = covariância ÷ variância da referência. O gráfico mostra o beta de 60 pregões contra a primeira referência.',
        lateral: refs.some((r) => r.x?.movel?.length) ? painel(api, 'Beta de 60 pregões hoje', kpis(api, refs.map(({ nome, x }) => { const m = x?.movel || []; const u = m[m.length - 1]?.v, mn = m.length ? Math.min(...m.map((q) => q.v)) : null, mx = m.length ? Math.max(...m.map((q) => q.v)) : null; return [nome, u == null ? '—' : fmtN(u, 2), mn == null ? '' : `faixa no período ${fmtN(mn, 2)} a ${fmtN(mx, 2)}`]; }))) : ''
      });
    }
  });

  /* =========================================================== SI (aluguel e short interest) */
  reg({
    fn: 'SI', tk: true, aliases: ['ALUGUEL', 'BTC', 'SHORT', 'EMPRESTIMO'], titulo: 'Aluguel de ações na B3 e short interest nos EUA',
    async load(api, force) {
      const tk = api.state.tk;
      if (ehBR(api, tk)) await Promise.allSettled([pub(api, 'aluguel', 'aluguel-b3.json'), api.ensureFichasBr(), pub(api, 'fc', 'fichas-completas-br.json'), api.loadCandles(tk, '1A', force)]);
      else await pub(api, 'eua', 'eua-extras.json');
    },
    render(api) {
      const { state, E, fmtN } = api;
      const tk = state.tk;
      if (!ehBR(api, tk)) {
        const si = c1644(api).eua?.tickers?.[tk]?.si;
        const corpo = si ? kpis(api, [
          ['Ações vendidas a descoberto', fmtVol(api, si.pos), si.ant ? `quinzena anterior ${fmtVol(api, si.ant)} (${api.fmtPct((si.pos / si.ant - 1) * 100, 1)})` : ''],
          ['% das ações em circulação', si.pct == null ? '—' : fmtN(si.pct, 2) + '%', ''],
          ['Dias para zerar', si.dias == null ? '—' : fmtN(si.dias, 1), `média diária ${fmtVol(api, si.adv)}`],
          ['Data da posição', E(dCurta(api, si.d || si.data || '')), 'FINRA, quinzenal']
        ]) : vazio(api, c1644(api).eua ? `Sem short interest de ${tk} na base da FINRA.` : 'Carregando…');
        return tela(api, { titulo: `SI · Short interest · ${E(tk)}`, barras: menuAtivo(api, 'SI'), corpo, nota: 'FINRA, posição vendida a descoberto informada pelas corretoras a cada quinzena.' });
      }
      const al = c1644(api).aluguel;
      const x = al?.ativos?.[tk];
      const { fx } = empresaBr(api, tk);
      const cl = classeDoTicker(tk);
      const circ = fx?.ff ? (cl === '3' ? fx.ff.on : ['4', '5', '6'].includes(cl) ? fx.ff.pn : fx.ff.acoes) || fx.ff.acoes : null;
      const cd = state.cache.candles.get(api.resolveSymbol(tk).cf + '|1d');
      const vols = (cd?.all || []).slice(-20).map((r) => r.v).filter((v) => v > 0);
      const adv = vols.length ? media(vols) : null;
      const hist = Array.isArray(x?.hist) ? x.hist : [];
      const graf = hist.length >= 3 ? api.svgLinhas([{ rot: 'alugadas', cor: '#ffa028', pts: hist.map((h, i) => [i / Math.max(1, hist.length - 1), api.num(h[1])]) }], { altura: 150, rotY: (v) => fmtVol(api, v), rotX: [[0, dCurta(api, hist[0][0])], [1, dCurta(api, hist[hist.length - 1][0])]] }) : '';
      let corpo;
      if (!al) corpo = vazio(api, 'O aluguel da B3 ainda não foi coletado. A coleta roda todo dia útil de manhã, com a posição do pregão anterior.');
      else if (!x) corpo = vazio(api, `${tk} não aparece com posição de aluguel em aberto na B3 em ${dCurta(api, al.data)}.`);
      else corpo = kpis(api, [
        ['Ações alugadas', fmtVol(api, x.q), `R$ ${fmtVol(api, x.v)} em aberto`],
        ['% das ações em circulação', circ ? fmtN(x.q / circ * 100, 2) + '%' : '—', circ ? `${fmtVol(api, circ)} em circulação (FRE)` : 'sem o free float na CVM'],
        ['Dias para zerar', adv ? fmtN(x.q / adv, 1) : '—', adv ? `volume médio de 20 pregões ${fmtVol(api, adv)}` : ''],
        hist.length >= 2 ? ['Variação no período', api.fmtPct((x.q / api.num(hist[0][1]) - 1) * 100, 1), `desde ${dCurta(api, hist[0][0])}`, api.clsChg(x.q - api.num(hist[0][1]))] : ['Variação no período', '—', hist.length === 1 ? `só 1 dia na base (${E(dCurta(api, hist[0][0]))})` : 'sem histórico na base'] // v1648: histórico de 1 dia fica dito, não some
      ]) + (graf ? `<div class="hs-stats-title" style="margin:12px 0 6px">Ações alugadas por dia</div>${graf}` : hist.length && hist.length < 3 ? `<div class="mut v1630-nota">Histórico de aluguel com ${hist.length} ${hist.length === 1 ? 'dia' : 'dias'} na base (desde ${E(dCurta(api, hist[0][0]))}); o gráfico aparece a partir de 3 dias.</div>` : '');
      // Mais alugadas do mercado (% das ações em circulação).
      const ranking = al ? Object.entries(al.ativos || {}).map(([t, a]) => { const e = empresaBr(api, t).fx; const c2 = classeDoTicker(t); const cc = e?.ff ? (c2 === '3' ? e.ff.on : ['4', '5', '6'].includes(c2) ? e.ff.pn : e.ff.acoes) || e.ff.acoes : null; return { t, pct: cc ? a.q / cc * 100 : null, v: a.v }; }).filter((r) => r.pct != null && r.pct < 100 && r.v > 5e6).sort((a, b) => b.pct - a.pct).slice(0, 15) : [];
      return tela(api, {
        titulo: `SI · Aluguel de ações · ${E(tk)}`, badge: al ? 'posição de ' + E(dCurta(api, al.data)) : '',
        barras: menuAtivo(api, 'SI'), corpo,
        nota: 'B3, posições em aberto de empréstimo de ativos (arquivo público do dia útil anterior). Aluguel alto mostra quem aposta na queda ou faz arbitragem; não é só venda a descoberto.',
        lateral: ranking.length ? painel(api, 'Mais alugadas (% em circulação)', api.barrasHtml(ranking.map((r) => ({ rot: r.t, v: r.pct, tk: r.t, barra: 'neu', cls: 'amb' })), { fmt: (v) => fmtN(v, 1) + '%' })) : ''
      });
    }
  });

  /* =========================================================== HDS */
  const GRUPOS = { dir: 'Diretoria', cons: 'Conselho', ctrl: 'Controlador', fisc: 'Conselho fiscal', cia: 'Tesouraria', out: 'Outros' };
  reg({
    fn: 'HDS', tk: true, aliases: ['ACIONISTAS', 'HOLDERS', 'PHDC', 'INSIDERS'], titulo: 'Maiores acionistas, free float e compras e vendas de insiders',
    async load(api) { if (ehBR(api, api.state.tk)) await basesBr(api); else await pub(api, 'eua', 'eua-extras.json'); },
    render(api) {
      const { state, E, fmtN } = api;
      const tk = state.tk;
      if (!ehBR(api, tk)) {
        const x = c1644(api).eua?.tickers?.[tk];
        const g5 = (x?.g5 || []).map((h) => `<tr><td class="nm">${E(h.nome)}</td><td class="num amb">${fmtN(h.pct, 2)}%</td><td class="num">${fmtVol(api, h.acoes)}</td><td class="num flat">${E(dCurta(api, h.d))}</td><td class="flat">${E(h.form || '')}</td></tr>`).join('');
        const ins = x?.ins;
        const ult = (ins?.ult || []).map((u) => `<tr><td class="num flat">${E(dCurta(api, u.d))}</td><td class="nm">${E(u.nome)}</td><td class="nm">${E(u.cargo || '')}</td><td class="${u.cod === 'P' ? 'up' : 'dn'}">${u.cod === 'P' ? 'COMPRA' : 'VENDA'}</td><td class="num">${fmtN(u.q, 0)}</td><td class="num">${fmtN(u.p, 2)}</td><td class="num amb">US$ ${fmtVol(api, u.usd)}</td></tr>`).join('');
        return tela(api, {
          titulo: `HDS · Acionistas · ${E(tk)}`, barras: menuAtivo(api, 'HDS'),
          corpo: `<div class="hs-stats-title" style="margin-bottom:6px">Participações acima de 5% (SEC, 13D/13G)</div>${tabela('<th>Acionista</th><th class="num">%</th><th class="num">Ações</th><th class="num">Data</th><th>Formulário</th>', g5, c1644(api).eua ? 'Nenhuma participação acima de 5% declarada nos últimos 2 anos.' : 'Carregando…', 5)}<div class="hs-stats-title" style="margin:12px 0 6px">Últimas transações de insiders (Form 4)</div>${tabela('<th class="num">Data</th><th>Nome</th><th>Cargo</th><th>Tipo</th><th class="num">Ações</th><th class="num">Preço</th><th class="num">Valor</th>', ult, 'Sem transações a mercado no período.', 7)}`,
          nota: 'SEC EDGAR: formulários 13D/13G e Insider Transactions Data Sets. Só compras e vendas a mercado (códigos P e S).',
          lateral: ins ? painel(api, `Insiders de ${dCurta(api, ins.de)} a ${dCurta(api, ins.ate)}`, kpis(api, [['Compras', 'US$ ' + fmtVol(api, ins.compras), `${ins.compradores} compradores`, 'up'], ['Vendas', 'US$ ' + fmtVol(api, ins.vendas), `${ins.vendedores} vendedores`, 'dn'], ['Saldo', 'US$ ' + fmtVol(api, ins.compras - ins.vendas), '', api.clsChg(ins.compras - ins.vendas)]])) : ''
        });
      }
      const { fc, fx } = empresaBr(api, tk);
      const ac = (fx?.acionistas || []).map((a) => `<tr><td class="nm">${E(a.nome)}</td><td class="num amb">${fmtN(a.pct, 2)}%</td><td>${a.ctrl ? '<span class="amb">controlador</span>' : ''}</td></tr>`).join('');
      const ff = fx?.ff;
      // v1648: compras e vendas de insiders sem a tesouraria (g.cia = a própria companhia recomprando ou entregando ações);
      // a recompra aparece à parte. Antes a recompra da empresa somava como "compra de insider".
      const ins = (fc?.ins || []).map((m) => { const cia = m.g?.cia || {}; return { ...m, c: Math.max(0, (m.c || 0) - (cia.c || 0)), v: Math.max(0, (m.v || 0) - (cia.v || 0)), ciaC: cia.c || 0, ciaV: cia.v || 0 }; });
      const tri = ins.map((m) => `<tr><td class="num flat">${E(dCurta(api, m.m))}</td><td class="num up">${m.c ? fmtR(api, m.c) : '—'}</td><td class="num dn">${m.v ? fmtR(api, m.v) : '—'}</td><td class="num ${api.clsChg((m.c || 0) - (m.v || 0))}">${fmtR(api, (m.c || 0) - (m.v || 0))}</td><td class="flat" style="white-space:normal">${E(Object.entries(m.g || {}).map(([g, x]) => `${GRUPOS[g] || g}: ${x.c ? '+' + fmtVol(api, x.c) : ''}${x.v ? ' −' + fmtVol(api, x.v) : ''}`).join(' · '))}</td></tr>`).join('');
      const tot = ins.reduce((s, m) => ({ c: s.c + (m.c || 0), v: s.v + (m.v || 0), ciaC: s.ciaC + m.ciaC, ciaV: s.ciaV + m.ciaV }), { c: 0, v: 0, ciaC: 0, ciaV: 0 });
      const carregando = !c1644(api).fc;
      return tela(api, {
        titulo: `HDS · Acionistas · ${E(tk)}`, badge: ff ? `free float ${fmtN(ff.pct, 1)}%${/^\d{4}/.test(String(ff.data || '')) ? ' · FRE ' + E(String(ff.data).slice(0, 4)) : ''}` : '', // v1648: a data do FRE é a de referência do formulário (ex.: 31/12 do ano), não a da leitura
        barras: menuAtivo(api, 'HDS'),
        corpo: `<div class="hs-stats-title" style="margin-bottom:6px">Maiores acionistas diretos (Formulário de Referência)</div>${tabela('<th>Acionista</th><th class="num">% do capital</th><th></th>', ac, carregando ? 'Carregando…' : 'A CVM não traz a lista de acionistas desta empresa.', 3)}<div class="hs-stats-title" style="margin:12px 0 6px">Negociação de administradores e controladores por mês (VLMO)</div>${tabela('<th class="num">Mês</th><th class="num">Compras (sem tesouraria)</th><th class="num">Vendas (sem tesouraria)</th><th class="num">Saldo</th><th>Por grupo</th>', tri, carregando ? 'Carregando…' : 'Sem negociação informada nos últimos 12 meses.', 5)}`,
        nota: 'CVM: Formulário de Referência (acionistas e free float) e VLMO consolidado (valores mobiliários negociados por diretoria, conselhos, controlador e tesouraria).',
        lateral: painel(api, 'Resumo', kpis(api, [
          ff ? ['Ações em circulação', fmtVol(api, ff.acoes), `${fmtN(ff.pct, 1)}% do total${ff.on ? ` · ON ${fmtVol(api, ff.on)}` : ''}${ff.pn ? ` · PN ${fmtVol(api, ff.pn)}` : ''}`] : null,
          ['Compras de insiders (12 meses)', fmtR(api, tot.c), 'diretoria, conselhos e controlador', 'up'], ['Vendas de insiders (12 meses)', fmtR(api, tot.v), 'sem a tesouraria', 'dn'],
          tot.ciaC || tot.ciaV ? ['Recompra (tesouraria, 12 meses)', fmtR(api, tot.ciaC), tot.ciaV ? `saída da tesouraria ${fmtR(api, tot.ciaV)}` : 'a própria companhia comprando'] : null // v1648
        ]))
      });
    }
  });

  /* =========================================================== CACS (agenda do ativo) */
  function eventosAtivo(api, tk) {
    const { fc, fx } = empresaBr(api, tk);
    const cl = classeDoTicker(tk);
    const ev = [];
    for (const p of proventosDaClasse(fc?.prov, cl).lista) { // v1648: unit usa só a linha da unit (antes cada provento aparecia 3 vezes)
      if (p.com) ev.push({ d: p.com, tipo: p.tipo, txt: `Data com · R$ ${api.fmtN(p.v, 4)} por ação${p.ref ? ' · ' + p.ref : ''}`, cls: 'amb' });
      if (p.pag) ev.push({ d: p.pag, tipo: p.tipo, txt: `Pagamento · R$ ${api.fmtN(p.v, 4)} por ação`, cls: 'up' });
    }
    for (const s of fc?.spl || []) if (!s.cl || s.cl === cl) ev.push({ d: s.com, tipo: s.tipo.charAt(0) + s.tipo.slice(1).toLowerCase(), txt: fatorLegivel(api, s.tipo, s.f) }); // v1648: 1:10 / 10:1 em vez do fator cru
    for (const s of fc?.sub || []) ev.push({ d: s.com, tipo: 'Subscrição', txt: `${api.fmtN(s.pct, 2)}% a R$ ${api.fmtN(s.preco, 2)}` });
    for (const e of fc?.ev || []) ev.push({ d: e.d, tipo: e.tipo, txt: e.txt, link: e.link });
    for (const d of fc?.deb || []) if (d.venc) ev.push({ d: d.venc, tipo: 'Vencimento de debênture', txt: `${fmtR(api, d.valor)}${d.idx ? ' · ' + d.idx : ''}${d.serie ? ' · série ' + d.serie : ''}` });
    if (fx?.assembleia) { const a = fx.assembleia; ev.push({ d: a.d || a.data, tipo: 'Assembleia', txt: a.tipo || a.txt || a.assunto || 'Edital publicado', link: a.link }); }
    const cr = api.state.cache.cvmReleases?.itens?.[tk];
    for (const r of cr?.releases || []) ev.push({ d: r.data, tipo: 'Resultado', txt: r.titulo, link: r.link });
    const vistos = new Set();
    return ev.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(String(e.d || ''))).filter((e) => { const k = e.d + e.tipo + e.txt; if (vistos.has(k)) return false; vistos.add(k); return true; });
  }
  const linkCvm = (api, e) => (/^https:\/\/www\.rad\.cvm\.gov\.br\//.test(e.link || '') ? `<a href="${api.E(e.link)}" target="_blank" rel="noopener noreferrer" style="color:var(--txt)">${api.E(e.txt || '')}</a>` : api.E(e.txt || ''));
  reg({
    fn: 'CACS', tk: true, aliases: ['AGENDA', 'EVENTOSATIVO', 'DVDAG'], titulo: 'Agenda do ativo: data com, pagamentos, assembleia, resultados e desdobramentos',
    async load(api) { if (ehBR(api, api.state.tk)) await Promise.allSettled([basesBr(api), api.ensureCvmReleases()]); else await api.ensureSecFund(); },
    render(api) {
      const { state, E } = api;
      const tk = state.tk, hoje = api.hojeIso();
      if (!ehBR(api, tk)) {
        const s = state.cache.secFund?.tickers?.[tk];
        const docs = new Map();
        for (const ls of Object.values(s?.linhagem_indicadores || {})) for (const x of ls || []) if (x.documento_id && x.publicado_em) docs.set(x.documento_id, { d: x.publicado_em, comp: x.competencia });
        const tr = [...docs.values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 12).map((x) => `<tr><td class="num flat">${E(dCurta(api, x.d))}</td><td>Relatório na SEC</td><td>competência ${E(dCurta(api, x.comp))}</td></tr>`).join('');
        return tela(api, { titulo: `CACS · Agenda · ${E(tk)}`, barras: menuAtivo(api, 'CACS'), corpo: tabela('<th class="num">Data</th><th>Evento</th><th>Detalhe</th>', tr, state.cache.secFund ? 'Sem relatórios na base da SEC.' : 'Carregando…', 3), nota: 'SEC EDGAR: datas de entrega dos relatórios usados nos fundamentos. Dividendos e desdobramentos dos EUA não estão na base pública do app.' });
      }
      const ev = eventosAtivo(api, tk);
      const fut = ev.filter((e) => e.d >= hoje).sort((a, b) => a.d.localeCompare(b.d));
      const pas = ev.filter((e) => e.d < hoje).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 40);
      const linha = (e) => `<tr><td class="num ${e.d >= hoje ? 'amb' : 'flat'}">${E(dCurta(api, e.d))}</td><td class="${e.cls || ''}">${E(e.tipo || '')}</td><td style="white-space:normal">${linkCvm(api, e)}</td></tr>`;
      const carregando = !c1644(api).fc;
      // v1648: a lista de passados traz eventos antigos (desdobramentos de anos atrás); a contagem por tipo é só dos últimos 12 meses.
      const corte12 = new Date(Date.parse(hoje + 'T12:00:00Z') - 365 * DIA * 1000).toISOString().slice(0, 10);
      const porTipo = new Map(); for (const e of pas) if (e.d >= corte12) porTipo.set(e.tipo, (porTipo.get(e.tipo) || 0) + 1);
      return tela(api, {
        titulo: `CACS · Agenda do ativo · ${E(tk)}`, badge: `${fut.length} próximos · ${pas.length} passados`,
        barras: menuAtivo(api, 'CACS'),
        corpo: `<div class="hs-stats-title" style="margin-bottom:6px">Próximos</div>${tabela('<th class="num">Data</th><th>Evento</th><th>Detalhe</th>', fut.map(linha).join(''), carregando ? 'Carregando…' : 'Nada marcado à frente nas bases da B3 e da CVM.', 3)}<div class="hs-stats-title" style="margin:12px 0 6px">Anteriores (mais recentes primeiro)</div>${tabela('<th class="num">Data</th><th>Evento</th><th>Detalhe</th>', pas.map(linha).join(''), carregando ? 'Carregando…' : 'Sem eventos.', 3)}`,
        nota: 'B3 (proventos, desdobramentos e subscrições), CVM IPE (comunicados e fatos relevantes), CVM Ofertas (debêntures) e releases de resultado. Data com: quem tem a ação no fim do dia leva o provento.',
        lateral: porTipo.size ? painel(api, 'Eventos por tipo (12 meses)', api.barrasHtml([...porTipo.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ rot: k, v: n, barra: 'neu', cls: 'amb' })), { fmt: (v) => api.fmtN(v, 0) })) : ''
      });
    }
  });

  /* =========================================================== GF (fundamentos no tempo) */
  reg({
    fn: 'GF', tk: true, aliases: ['GE', 'FUNDGRAF', 'EM'], titulo: 'Receita, lucro, margens, ROE e P/L ao longo dos anos',
    async load(api, force) {
      const tk = api.state.tk;
      if (ehBR(api, tk)) await Promise.allSettled([basesBr(api), pub(api, 'hist', 'cvm-historico.json'), api.loadCandles(tk, '10A', force)]);
      else await api.ensureSecFund();
    },
    click(api, t) { const b = t.closest('[data-gf-modo]'); if (b) { api.state.gfModo = b.dataset.gfModo; api.renderWorkspace(); return true; } return false; },
    render(api) {
      const { state, E, fmtN, fmtPct } = api;
      const tk = state.tk;
      if (!ehBR(api, tk)) {
        const s = state.cache.secFund?.tickers?.[tk];
        const rec = (s?.serie_receita || []).slice().sort((a, b) => a.fim.localeCompare(b.fim));
        const b = s?.balanco;
        const corpo = s ? kpis(api, [
          ['Receita (último ano)', 'US$ ' + fmtVol(api, rec[rec.length - 1]?.valor), `crescimento ${fmtPct(s.revenue_growth_yoy, 1)} · 3 anos ${fmtPct(s.cagr_receita_3a, 1)} ao ano`],
          b ? ['Lucro líquido', 'US$ ' + fmtVol(api, b.lucro_liquido), b.lucro_liquido_anterior ? `ano anterior US$ ${fmtVol(api, b.lucro_liquido_anterior)}` : ''] : null,
          b && rec.length ? ['Margem líquida', fmtN(b.lucro_liquido / rec[rec.length - 1].valor * 100, 1) + '%', ''] : null,
          b?.patrimonio_liquido > 0 ? ['ROE', fmtN(b.lucro_liquido / b.patrimonio_liquido * 100, 1) + '%', 'lucro ÷ patrimônio'] : null,
          s.market_cap_usd && b?.lucro_liquido > 0 ? ['P/L', fmtN(s.market_cap_usd / b.lucro_liquido, 1), `valor de mercado US$ ${fmtVol(api, s.market_cap_usd)}`] : null,
          ['Lucro por ação', fmtPct(s.eps_growth_yoy, 1), `trimestre contra o mesmo de um ano antes ${fmtPct(s.eps_growth_yoy_q, 1)}`]
        ]) + (rec.length >= 2 ? `<div class="hs-stats-title" style="margin:12px 0 6px">Receita por ano</div>${api.barrasHtml(rec.map((r) => ({ rot: r.fim.slice(0, 4), v: r.valor, barra: 'neu', cls: 'amb' })), { fmt: (v) => 'US$ ' + fmtVol(api, v) })}` : '') : vazio(api, state.cache.secFund ? `${tk} não está na base da SEC do app.` : 'Carregando…');
        return tela(api, { titulo: `GF · Fundamentos · ${E(tk)}`, barras: menuAtivo(api, 'GF'), corpo, nota: 'SEC EDGAR (XBRL, 10-K/20-F).' });
      }
      const modo = state.gfModo || 'A';
      const { cnpj, fc, fx } = empresaBr(api, tk);
      const h = c1644(api).hist;
      const anos = Object.entries(h?.empresas?.[cnpj]?.a || {}).sort((a, b) => a[0].localeCompare(b[0])).map(([ano, x]) => ({ p: ano, ...x }));
      const tri = (fc?.tri || []).slice().sort((a, b) => a.t.localeCompare(b.t)).map((x) => ({ p: x.t, ...x }));
      const serie = modo === 'T' ? tri : anos;
      // P/L do fim de cada ano com o número de ações atual (aproximado).
      const cd = state.cache.candles.get(api.resolveSymbol(tk).cf + '|1d10a') || state.cache.candles.get(api.resolveSymbol(tk).cf + '|1d5a');
      // v1648: unit (classe 11) não é uma ação: preço da unit × total de ações ON+PN inflava o valor de mercado 2 a 5 vezes
      // (SANB11, TAEE11, KLBN11). A base não traz quantas ações cada unit tem, então o P/L da unit fica em branco.
      const ehUnit = classeDoTicker(tk) === '11';
      const nAcoes = ehUnit ? null : api.num(fx?.acoes?.n);
      const pxFimAno = (ano) => { let px = null; for (const r of cd?.all || []) if (dKey(api, r.t).slice(0, 4) === ano) px = r.c; return px; };
      const linhas = serie.map((x) => {
        const ml = x.rec ? x.luc / x.rec * 100 : null, me = x.rec && x.ebit != null ? x.ebit / x.rec * 100 : null, roe = x.pl > 0 && x.luc != null ? x.luc / x.pl * 100 * (modo === 'T' ? 4 : 1) : null;
        const px = modo === 'A' ? pxFimAno(x.p) : null, pl = px && nAcoes && x.luc > 0 ? px * nAcoes / x.luc : null;
        const dl = x.div != null && x.cx != null ? x.div - x.cx : null;
        return { ...x, ml, me, roe, pl, dl };
      });
      const tr = [...linhas].reverse().map((x) => `<tr><td class="num">${E(modo === 'T' ? dCurta(api, x.p) : x.p)}</td><td class="num">${fmtR(api, x.rec)}</td><td class="num">${fmtR(api, x.ebit)}</td><td class="num ${api.clsChg(x.luc)}">${fmtR(api, x.luc)}</td><td class="num">${x.me == null ? '—' : fmtN(x.me, 1) + '%'}</td><td class="num">${x.ml == null ? '—' : fmtN(x.ml, 1) + '%'}</td><td class="num">${x.roe == null ? '—' : fmtN(x.roe, 1) + '%'}</td><td class="num">${fmtR(api, x.dl)}</td>${modo === 'A' ? `<td class="num amb">${x.pl == null ? '—' : fmtN(x.pl, 1)}</td>` : ''}</tr>`).join('');
      const graf = linhas.length >= 3 ? api.svgLinhas([
        { rot: 'margem líq.', cor: '#ffa028', pts: linhas.map((x, i) => [i / (linhas.length - 1), x.ml]) },
        { rot: 'ROE', cor: '#38bdf8', pts: linhas.map((x, i) => [i / (linhas.length - 1), x.roe]) }
      ], { altura: 170, base: 0, rotY: (v) => fmtN(v, 0) + '%', rotX: [[0, String(linhas[0].p).slice(0, 7)], [1, String(linhas[linhas.length - 1].p).slice(0, 7)]] }) : '';
      const lucros = linhas.slice(-10).map((x) => ({ rot: modo === 'T' ? dCurta(api, x.p) : x.p, v: x.luc }));
      return tela(api, {
        titulo: `GF · Fundamentos no tempo · ${E(tk)}`, badge: E(h?.empresas?.[cnpj]?.n || ''),
        barras: menuAtivo(api, 'GF') + `<div class="hs-bar"><span>Base:</span>${botoes(api, [['A', 'Anual (DFP)'], ['T', 'Trimestral (ITR)']], modo, 'data-gf-modo')}</div>`,
        corpo: tabela(`<th class="num">${modo === 'T' ? 'Trimestre' : 'Ano'}</th><th class="num">Receita</th><th class="num">EBIT</th><th class="num">Lucro</th><th class="num">Margem EBIT</th><th class="num">Margem líq.</th><th class="num">ROE${modo === 'T' ? ' (anualiz.)' : ''}</th><th class="num">Dívida líquida</th>${modo === 'A' ? '<th class="num">P/L fim do ano</th>' : ''}`, tr, h || fc ? 'A CVM não tem demonstrações desta empresa na base.' : 'Carregando as demonstrações…', modo === 'A' ? 9 : 8) + (graf ? `<div class="hs-stats-title" style="margin:12px 0 6px">Margem líquida e ROE</div>${graf}` : ''),
        nota: 'CVM: DFP (anual) e ITR (trimestres isolados). Dívida líquida = empréstimos e debêntures − caixa. P/L do fim do ano usa o fechamento do último pregão do ano e o número de ações de hoje, por isso é aproximado onde houve recompra, emissão ou desdobramento.' + (ehUnit ? ' Para units o P/L fica em branco: a base não diz quantas ações formam cada unit, e o preço da unit vezes todas as ações daria um valor de mercado várias vezes maior.' : ' O preço deste papel vale para todas as ações (ON e PN juntas); onde ON e PN têm preços diferentes, o P/L é só uma aproximação.'), // v1648
        lateral: lucros.length ? painel(api, 'Lucro líquido', api.barrasHtml(lucros, { fmt: (v) => fmtR(api, v) })) : ''
      });
    }
  });

  /* =========================================================== TRA (retorno total) */
  function retornoTotal(api, rows, prov, cl) {
    // Provento entra no primeiro pregão depois da data com (data ex), reinvestido no fechamento.
    const pv = new Map();
    // v1648: unit usa só a linha da unit (antes ON + PN + unit somavam juntas e o provento da SANB11 entrava em dobro).
    for (const p of proventosDaClasse(prov, cl).lista) { if (!p.com || !(p.v > 0)) continue; pv.set(p.com, (pv.get(p.com) || 0) + p.v); }
    const datas = [...pv.keys()].sort();
    const out = []; let idx = 1, j = 0;
    for (let i = 0; i < rows.length; i++) {
      const d = dKey(api, rows[i].t);
      let div = 0;
      while (j < datas.length && datas[j] < d) { if (i > 0) div += pv.get(datas[j]); j++; }
      if (i > 0 && rows[i - 1].c > 0) idx *= (rows[i].c + div) / rows[i - 1].c;
      out.push({ t: rows[i].t, d, c: rows[i].c, idx, div });
    }
    return out;
  }
  const TRA_PER = [['1M', 31], ['3M', 92], ['6M', 183], ['YTD', 0], ['1A', 365], ['3A', 1096], ['5A', 1826]];
  reg({
    fn: 'TRA', tk: true, aliases: ['TOTALRET', 'RETORNO', 'COMPR'], titulo: 'Retorno total com proventos reinvestidos, contra Ibovespa e CDI',
    async load(api, force) {
      const tk = api.state.tk;
      await Promise.allSettled([api.loadCandles(tk, '5A', force), api.loadCandles(ehBR(api, tk) ? 'IBOV' : 'SPX', '5A', force), pub(api, 'rf', 'rf-series.json'), ehBR(api, tk) ? pub(api, 'fc', 'fichas-completas-br.json') : null]);
      // v1648: FII não está nas fichas das companhias; os rendimentos vêm de fiis-cvm.json (B3), só quando o ticker é de FII.
      if (ehBR(api, tk) && /11$/.test(tk) && !empresaBr(api, tk).cnpj) await pub(api, 'fii', 'fiis-cvm.json');
    },
    render(api) {
      const { state, E, fmtN, fmtPct, resolveSymbol } = api;
      const tk = state.tk, br = ehBR(api, tk);
      const velas = (x) => (state.cache.candles.get(resolveSymbol(x).cf + '|1d5a') || state.cache.candles.get(resolveSymbol(x).cf + '|1d'))?.all || [];
      const rows = velas(tk), ref = velas(br ? 'IBOV' : 'SPX');
      const { fc, cnpj } = br ? empresaBr(api, tk) : {};
      // v1648: de onde vêm os proventos e desde quando a base cobre. A base da B3 só tem cerca de 12 meses de proventos;
      // período que começa antes disso não pode ter o retorno "com proventos" (seria o retorno só de preço com outro nome).
      const c = c1644(api), cl = classeDoTicker(tk);
      const primeiraData = (listas) => { let m = null; for (const ls of listas) for (const p of ls || []) if (p?.com && (!m || p.com < m)) m = p.com; return m; };
      const fii = br && !cnpj && /11$/.test(tk) ? c.fii?.fundos?.[tk] || null : null;
      let provs = null, provDesde = null, semProv = '';
      if (br && cnpj) {
        if (c.provDesdeFc === undefined && c.fc) c.provDesdeFc = primeiraData(Object.values(c.fc.empresas || {}).map((e) => e.prov));
        const sel = proventosDaClasse(fc?.prov, cl);
        if (sel.semUnit) semProv = 'a B3 não informa os proventos da unit (só os das ações ON e PN)';
        else if (!(fc?.prov || []).length) semProv = 'a base da B3 não trouxe proventos deste papel';
        else { provs = root.DiarioFiscal?.proventosCorrigidos ? root.DiarioFiscal.proventosCorrigidos(fc.prov, tk, fc.spl).map((p) => ({ ...p, v: p.vj })) : fc.prov; /* v1758: a vela já vem corrigida por desdobramento; o provento tem de vir também */ provDesde = c.provDesdeFc || null; }
      } else if (fii) {
        if (c.provDesdeFii === undefined && c.fii) c.provDesdeFii = primeiraData(Object.values(c.fii.fundos || {}).map((f) => f.rend));
        // Rendimentos e amortizações: as duas são dinheiro pago ao cotista e a cota cai no dia ex nas duas.
        provs = (fii.rend || []).map((r) => ({ com: r.com, v: r.v, tipo: r.tipo })); provDesde = c.provDesdeFii || null;
        if (!provs.length) { provs = null; semProv = 'a base da B3 não trouxe rendimentos deste FII'; }
      } else if (br) semProv = c.fii || !/11$/.test(tk) ? 'este papel não está nas bases de proventos do app' : 'carregando os rendimentos';
      else semProv = 'o app ainda não tem o histórico de dividendos dos EUA';
      const tr = retornoTotal(api, rows, provs, fii ? '' : cl);
      const refM = porData(api, ref);
      const cdi = c1644(api).rf?.cdi || [];
      const cdiEm = (ts) => { let v = null; for (const [t, x] of cdi) { if (t <= ts) v = x; else break; } return v; };
      const fim = tr[tr.length - 1];
      const linhas = fim ? TRA_PER.map(([k, dias]) => {
        // v1648: base = último fechamento antes do início do período (YTD: antes de 1º de janeiro).
        const { i0 } = indiceBase(tr, k, fim.t, dias);
        if (i0 < 0 || i0 >= tr.length - 1) return { k, ok: false };
        const a = tr[i0];
        const cobre = !!provs && !!provDesde && a.d >= provDesde; // v1648: proventos cobertos desde a base do período
        const preco = (fim.c / a.c - 1) * 100, total = cobre ? (fim.idx / a.idx - 1) * 100 : null, divs = cobre ? tr.slice(i0 + 1).reduce((s, x) => s + x.div, 0) : null;
        const r0 = refM.get(a.d), r1 = refM.get(fim.d) || ref[ref.length - 1];
        const refRet = r0 && r1 ? (r1.c / r0.c - 1) * 100 : null;
        // CDI acumulado: taxa anual vigente em cada dia útil.
        let fat = 1; for (let i = i0 + 1; i < tr.length; i++) { const tx = cdiEm(tr[i].t); if (tx != null) fat *= (1 + tx / 100) ** (1 / 252); }
        // v1648: o Ibovespa é índice de retorno total, então só se compara com o "com proventos"; o S&P 500 aqui é só preço, então compara com o preço.
        const meu = br ? total : preco;
        return { k, ok: true, preco, total, divs, refRet, cdi: cdi.length ? (fat - 1) * 100 : null, a, contra: refRet == null || meu == null ? null : meu - refRet };
      }) : [];
      const trs = linhas.map((x) => x.ok ? `<tr><td class="num">${E(x.k)}</td><td class="num ${api.clsChg(x.preco)}">${fmtPct(x.preco, 2)}</td><td class="num ${api.clsChg(x.total)} amb">${x.total == null ? '—' : fmtPct(x.total, 2)}</td><td class="num flat">${x.divs > 0 ? 'R$ ' + fmtN(x.divs, 2) : '—'}</td><td class="num ${api.clsChg(x.refRet)}">${x.refRet == null ? '—' : fmtPct(x.refRet, 2)}</td>${br ? `<td class="num">${x.cdi == null ? '—' : fmtPct(x.cdi, 2)}</td>` : ''}<td class="num ${api.clsChg(x.contra)}">${x.contra == null ? '—' : (x.contra > 0 ? '+' : '') + fmtN(x.contra, 2) + ' p.p.'}</td></tr>` : `<tr><td class="num">${E(x.k)}</td><td colspan="${br ? 6 : 5}" class="flat">histórico curto</td></tr>`).join('');
      const um = tr.filter((x) => x.t >= (fim?.t || 0) - 365 * DIA);
      const umCobre = !!provs && !!provDesde && um.length && um[0].d >= provDesde; // v1648: linha "total" só com proventos cobertos
      const graf = um.length > 20 ? api.svgLinhas([
        ...(umCobre ? [{ rot: 'total', cor: '#ffa028', pts: um.map((x, i) => [i / (um.length - 1), x.idx / um[0].idx * 100]) }] : []),
        { rot: 'preço', cor: '#94a3b8', pts: um.map((x, i) => [i / (um.length - 1), x.c / um[0].c * 100]) },
        { rot: br ? 'IBOV' : 'SPX', cor: '#38bdf8', pts: um.map((x, i) => { const r = refM.get(x.d), r0 = refM.get(um[0].d); return [i / (um.length - 1), r && r0 ? r.c / r0.c * 100 : NaN]; }) }
      ], { altura: 180, base: 100, rotY: (v) => fmtN(v, 0), rotX: [[0, dCurta(api, um[0].d)], [1, dCurta(api, um[um.length - 1].d)]] }) : '';
      return tela(api, {
        titulo: `TRA · Retorno total · ${E(tk)}`, badge: fim ? 'até ' + E(dCurta(api, fim.d)) : '',
        barras: menuAtivo(api, 'TRA'),
        corpo: tabela(`<th class="num">Período</th><th class="num">Só preço</th><th class="num">Com proventos</th><th class="num">Proventos por ação</th><th class="num">${br ? 'Ibovespa' : 'S&P 500'}</th>${br ? '<th class="num">CDI</th>' : ''}<th class="num">Contra o índice</th>`, trs, rows.length ? 'Histórico curto.' : 'Carregando as velas…', br ? 7 : 6) + (graf ? `<div class="hs-stats-title" style="margin:12px 0 6px">Base 100 · 1 ano</div>${graf}` : ''),
        // v1648: diz desde quando há proventos e por que a coluna fica em branco.
        nota: (br ? `${fii ? 'Rendimentos e amortizações do FII (B3)' : 'Proventos da B3 (dividendos e JCP pelo valor bruto)'} reinvestidos no fechamento do primeiro pregão depois da data com. O Ibovespa já é um índice de retorno total, e "Contra o índice" usa o retorno com proventos. CDI do Banco Central (SGS 4389).` : 'O S&P 500 aqui é só preço, e "Contra o índice" compara só preço com só preço.') +
          (provs && provDesde ? ` A base de proventos começa em ${E(dCurta(api, provDesde))}: período que começa antes fica sem o retorno com proventos (—).` : ` Retorno com proventos em branco: ${E(semProv)}.`),
        lateral: ''
      });
    }
  });

  /* =========================================================== MGMT */
  reg({
    fn: 'MGMT', tk: true, aliases: ['ADMIN', 'DIRETORIA', 'GOV'], titulo: 'Administração: conselho, diretoria, remuneração e controlador',
    async load(api) { if (ehBR(api, api.state.tk)) await basesBr(api); else await pub(api, 'eua', 'eua-extras.json'); },
    render(api) {
      const { state, E, fmtN } = api;
      const tk = state.tk;
      if (!ehBR(api, tk)) {
        const ult = c1644(api).eua?.tickers?.[tk]?.ins?.ult || [];
        const pess = new Map();
        for (const u of ult) { const p = pess.get(u.nome) || { nome: u.nome, cargo: u.cargo, d: u.d, c: 0, v: 0 }; if (u.cod === 'P') p.c += u.usd || 0; else p.v += u.usd || 0; if (u.d > p.d) p.d = u.d; pess.set(u.nome, p); }
        const tr = [...pess.values()].map((p) => `<tr><td class="nm">${E(p.nome)}</td><td class="nm">${E(p.cargo || '')}</td><td class="num flat">${E(dCurta(api, p.d))}</td><td class="num ${api.clsChg(p.c - p.v)}">US$ ${fmtVol(api, p.c - p.v)}</td></tr>`).join('');
        return tela(api, { titulo: `MGMT · Administração · ${E(tk)}`, barras: menuAtivo(api, 'MGMT'), corpo: tabela('<th>Nome</th><th>Cargo</th><th class="num">Última negociação</th><th class="num">Saldo negociado</th>', tr, c1644(api).eua ? 'Sem diretores com negociação recente na SEC.' : 'Carregando…', 4), nota: 'SEC Form 4: diretores e executivos que negociaram ações da empresa recentemente.' });
      }
      const { fc, fx } = empresaBr(api, tk);
      const rem = (fx?.remuneracao || []).map((r) => `<tr><td class="nm">${E(r.orgao)}</td><td class="num">${fmtN(r.membros, 1)}</td><td class="num amb">${fmtR(api, r.total)}</td><td class="num">${r.membros > 0 ? fmtR(api, r.total / r.membros) : '—'}</td><td class="num flat">${E(dCurta(api, r.fim))}</td></tr>`).join('');
      const ctrl = (fx?.acionistas || []).filter((a) => a.ctrl);
      const ins = fc?.ins || [];
      const porG = {};
      for (const m of ins) for (const [g, x] of Object.entries(m.g || {})) { const p = porG[g] || (porG[g] = { c: 0, v: 0 }); p.c += x.c || 0; p.v += x.v || 0; }
      const a = fx?.assembleia;
      return tela(api, {
        titulo: `MGMT · Administração · ${E(tk)}`, badge: fc?.seg ? E(fc.seg.split(' / ').pop()) : '',
        barras: menuAtivo(api, 'MGMT'),
        corpo: `<div class="hs-stats-title" style="margin-bottom:6px">Remuneração total por órgão no último exercício (FRE)</div>${tabela('<th>Órgão</th><th class="num">Membros</th><th class="num">Total no ano</th><th class="num">Por membro</th><th class="num">Exercício</th>', rem, c1644(api).fc ? 'A CVM não traz a remuneração desta empresa.' : 'Carregando…', 5)}<div class="hs-stats-title" style="margin:12px 0 6px">Quem da administração negociou (12 meses, VLMO)</div>${api.barrasHtml(Object.entries(porG).map(([g, x]) => ({ rot: GRUPOS[g] || g, v: x.c - x.v })), { fmt: (v) => fmtR(api, v) })}`,
        nota: 'CVM: Formulário de Referência (remuneração e acionistas), VLMO (negociação por grupo) e IPE (edital da próxima assembleia). A CVM não publica a lista nominal de conselheiros em dados abertos.',
        lateral: painel(api, 'Controle e assembleia', kpis(api, [
          // v1648: % do controlador é sobre o capital total (ON + PN), não só as ON.
          ...ctrl.map((c) => ['Controlador', fmtN(c.pct, 2) + '%', E(c.nome) + ' · do capital total']),
          // v1648: assembleia com data passada não é "próxima".
          (() => { const dA = String(a?.d || a?.data || ''); if (!a) return ['Próxima assembleia', '—', 'sem edital publicado']; const passou = /^\d{4}-\d{2}-\d{2}$/.test(dA) && dA < api.hojeIso(); return [passou ? 'Última assembleia' : 'Próxima assembleia', E(dCurta(api, dA)), E(a.tipo || a.txt || '') + (passou ? ' · já realizada; sem edital novo na base' : '')]; })(),
          fx?.ff ? ['Free float', fmtN(fx.ff.pct, 1) + '%', ''] : null
        ]))
      });
    }
  });

  /* =========================================================== MEMB (composição) */
  const IDX_LISTA = [['IBOV', 'Ibovespa'], ['SMLL', 'Small Cap'], ['IDIV', 'Dividendos'], ['IFNC', 'Financeiro'], ['IMAT', 'Materiais'], ['IEEX', 'Energia elétrica'], ['UTIL', 'Utilidades'], ['ICON', 'Consumo'], ['IMOB', 'Imobiliário'], ['INDX', 'Industrial'], ['ISEE', 'ISE B3'], ['ICO2', 'Carbono'], ['SPX', 'S&P 500']];
  async function carregarRetornos(api, tks, per) {
    const c = c1644(api); const ret = c.membRet || (c.membRet = {});
    const fila2 = tks.filter((t) => ret[t + per] === undefined);
    for (let i = 0; i < fila2.length; i += 8) {
      await Promise.allSettled(fila2.slice(i, i + 8).map(async (t) => {
        const cd = await api.loadCandles(t, '1A');
        const rows = api.slicePeriod(cd?.all || [], per);
        ret[t + per] = rows.length >= 2 ? (rows[rows.length - 1].c / rows[0].c - 1) * 100 : null;
      }));
      api.renderWorkspace();
    }
  }
  function membrosSpx(api) {
    const mv = c1644(api).spx, sec = api.state.cache.secFund?.tickers || {};
    // v1648: empresa com duas classes (GOOG/GOOGL…) conta uma vez só; o peso é entre os membros que têm valor de mercado na SEC.
    // v1648: sem valor de mercado no screener (AMZN, TSLA…), usa ações em circulação da SEC × preço de fechamento (marcado como estimado).
    const capDe = (t, px) => { const c = api.num(sec[t]?.market_cap_usd); if (c > 0) return { cap: c, est: false }; const q = api.num(sec[t]?.shares_outstanding), p = api.num(px); const e = q > 0 && p > 0 ? q * p : null; return e > 1e9 && e < 8e12 ? { cap: e, est: true } : { cap: null, est: false }; };
    const at = semClasseDupla((mv?.ativos || []).map((a) => { const k = capDe(a.t, a.preco); return { t: a.t, nome: a.nome, setor: a.setor, px: a.preco, d1: a.var, cap: k.cap, capEst: k.est, abaixoMax: a.abaixoMax, rs: a.rs }; }), (t) => sec[t]?.cik || null);
    const tot = at.reduce((s, a) => s + (a.cap || 0), 0);
    const comCap = at.filter((a) => a.cap > 0).length, duplas = at.filter((a) => a.dupla).length, estimados = at.filter((a) => a.cap > 0 && a.capEst).length;
    return { data: mv?.fechamento, comCap, duplas, estimados, total: at.length, itens: at.map((a) => ({ ...a, part: tot > 0 && a.cap ? a.cap / tot * 100 : null })) };
  }
  reg({
    fn: 'MEMB', aliases: ['MRR', 'COMPOSICAO', 'CARTEIRA', 'INDEX'], titulo: 'Composição dos índices (Ibovespa, setoriais, ISE e S&P 500) com peso e retorno',
    async load(api, force) {
      const ix = api.state.membIdx || 'IBOV';
      if (ix === 'SPX') { await Promise.allSettled([pub(api, 'spx', 'minervini-sp500.json'), api.ensureSecFund()]); return; }
      const d = await api.ensureIndicesB3(force);
      await Promise.allSettled([api.ensureB3Quotes((d?.indices?.[ix]?.itens || []).map((r) => r[0]), force), api.ensureFundBr()]);
      const per = api.state.membPer || 'D';
      if (per !== 'D') carregarRetornos(api, (d?.indices?.[ix]?.itens || []).map((r) => r[0]), per);
    },
    click(api, t) {
      const b = t.closest('[data-memb-idx]'); if (b) { api.state.membIdx = b.dataset.membIdx; api.recarregar(); return true; }
      const p = t.closest('[data-memb-per]'); if (p) { api.state.membPer = p.dataset.membPer; api.recarregar(); return true; }
      const o = t.closest('[data-memb-ord]'); if (o) { api.state.membOrd = o.dataset.membOrd; api.renderWorkspace(); return true; }
      return false;
    },
    render(api) {
      const { state, E, fmtN, fmtPct } = api;
      const ix = state.membIdx || 'IBOV', per = ix === 'SPX' ? 'D' : (state.membPer || 'D'), ord = state.membOrd || 'peso';
      let itens = [], data = '', redutor = null, spxInfo = null, antiga = false;
      if (ix === 'SPX') { const m = membrosSpx(api); spxInfo = m; itens = m.itens.map((a) => ({ t: a.t, nome: a.nome, setor: a.setor, part: a.part, px: a.px, v: a.d1, extra: a.abaixoMax })); data = m.data; }
      else {
        const d = state.cache.indicesB3?.indices?.[ix];
        data = d?.data || ''; redutor = api.num(d?.redutor);
        antiga = !!(d?.antiga || state.cache.indicesB3?.antiga); // v1648: a borda devolveu a última carteira boa (a B3 não respondeu)
        const fb = state.cache.fundBr?.rows || [];
        const nomes = new Map(fb.map((r) => [r.ticker, r]));
        const ret = c1644(api).membRet || {};
        itens = (d?.itens || []).map(([t, q, part]) => { const c = api.b3Quote(t); return { t, nome: nomes.get(t)?.empresa || '', setor: api.setorB3(t), part: api.num(part), px: c?.px, v: per === 'D' ? c?.d1 : ret[t + per], pts: redutor > 0 && c?.px > 0 && c?.ant > 0 ? api.num(q) * (c.px - c.ant) / redutor : null }; });
      }
      const ordem = { peso: (a, b) => (b.part || 0) - (a.part || 0), alta: (a, b) => (b.v ?? -1e9) - (a.v ?? -1e9), baixa: (a, b) => (a.v ?? 1e9) - (b.v ?? 1e9), pts: (a, b) => (b.pts ?? -1e9) - (a.pts ?? -1e9) }[ord] || ((a, b) => (b.part || 0) - (a.part || 0));
      const lista = [...itens].sort(ordem);
      const tr = lista.slice(0, 150).map((a) => `<tr><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(a.t)}">${E(a.t)}</button></td><td class="nm">${E((a.nome || '').slice(0, 34))}</td><td class="nm">${E(a.setor || '')}</td><td class="num amb">${a.part == null ? '—' : fmtN(a.part, 2) + '%'}</td><td class="num">${fmtN(a.px, 2)}</td><td class="num ${api.clsChg(a.v)}">${a.v == null ? '—' : fmtPct(a.v, 2)}</td>${ix === 'SPX' ? `<td class="num flat">${a.extra == null ? '—' : '−' + fmtN(a.extra, 1) + '%'}</td>` : `<td class="num ${api.clsChg(a.pts)}">${a.pts == null ? '—' : (a.pts > 0 ? '+' : '') + fmtN(a.pts, 1)}</td>`}</tr>`).join('');
      const set = new Map(); for (const a of itens) set.set(a.setor || '—', (set.get(a.setor || '—') || 0) + (a.part || 0));
      const pesos = itens.map((a) => a.part || 0).sort((a, b) => b - a);
      const top = (n) => pesos.slice(0, n).reduce((s, x) => s + x, 0);
      const comV = itens.filter((a) => a.v != null);
      const media2 = comV.length ? comV.reduce((s, a) => s + a.v * (a.part || 0), 0) / Math.max(1e-9, comV.reduce((s, a) => s + (a.part || 0), 0)) : null;
      const perRot = { D: 'no dia', '1M': 'em 1 mês', '6M': 'em 6 meses', '1A': 'em 1 ano' }[per];
      return tela(api, {
        titulo: `MEMB · Composição · ${E(IDX_LISTA.find((x) => x[0] === ix)?.[1] || ix)}`, badge: `${itens.length} ações · carteira de ${E(dCurta(api, data))}${antiga ? ' (anterior: a B3 não respondeu hoje)' : ''}`, // v1648
        barras: `<div class="hs-bar"><span>Índice:</span>${botoes(api, IDX_LISTA, ix, 'data-memb-idx')}</div><div class="hs-bar"><span>Retorno:</span>${ix === 'SPX' ? botoes(api, [['D', 'No dia']], 'D', 'data-memb-per') : botoes(api, [['D', 'No dia'], ['1M', '1 mês'], ['6M', '6 meses'], ['1A', '1 ano']], per, 'data-memb-per')}<span style="margin-left:10px">Ordem:</span>${botoes(api, [['peso', 'Peso'], ['alta', 'Maiores altas'], ['baixa', 'Maiores baixas'], ...(ix === 'SPX' ? [] : [['pts', 'Pontos']])], ord, 'data-memb-ord')}</div>`,
        corpo: tabela(`<th>Ticker</th><th>Empresa</th><th>Setor</th><th class="num">${spxInfo && spxInfo.comCap < spxInfo.total - spxInfo.duplas ? `Peso entre os membros com dados (${spxInfo.comCap} de ${spxInfo.total})` : 'Peso'}</th><th class="num">Preço</th><th class="num">Retorno ${E(perRot)}</th><th class="num">${ix === 'SPX' ? 'Abaixo da máx. 52s' : 'Pontos no dia'}</th>`, tr, itens.length ? '' : 'Carregando a carteira do índice…', 7),
        nota: ix === 'SPX' ? `Membros do S&P 500 (Yahoo, fechamento) com peso aproximado pelo valor de mercado da SEC; a S&P usa o valor de mercado em circulação, então o peso real difere um pouco.${spxInfo ? ` ${spxInfo.total - spxInfo.comCap - spxInfo.duplas} membros não têm valor de mercado na base da SEC e ficam sem peso; os pesos somam 100% só entre os ${spxInfo.comCap} com dado.${spxInfo.estimados ? ` Em ${spxInfo.estimados} deles o valor de mercado é estimado (ações em circulação na SEC × preço de fechamento).` : ''}` : ''}${spxInfo?.duplas ? ` Empresas com duas classes (como GOOG e GOOGL) contam uma vez: a outra classe fica sem peso.` : ''}` : 'Carteira teórica oficial da B3 do dia; pontos = quantidade teórica × (preço − fechamento anterior) ÷ redutor. Retornos de 1 mês a 1 ano carregam as velas de cada ação.',
        lateral: painel(api, 'Concentração e setores', kpis(api, [['5 maiores', fmtN(top(5), 1) + '%', ix === 'SPX' ? 'entre os membros com valor de mercado' : 'do índice'], ['10 maiores', fmtN(top(10), 1) + '%', ''], ['Retorno médio ponderado', media2 == null ? '—' : fmtPct(media2, 2), perRot, api.clsChg(media2)], ['Altas × baixas', `${comV.filter((a) => a.v > 0).length} × ${comV.filter((a) => a.v < 0).length}`, '']]) + `<div class="hs-stats-title" style="margin:10px 0 6px">Peso por setor</div>${api.barrasHtml([...set.entries()].sort((a, b) => b[1] - a[1]).map(([s, v]) => ({ rot: s, v, barra: 'neu', cls: 'amb' })), { fmt: (v) => fmtN(v, 1) + '%' })}`)
      });
    }
  });

  /* =========================================================== WPE */
  function agregado(itens) {
    // P/L do índice = 1 ÷ lucro sobre preço ponderado pelo peso (inclui prejuízo); idem P/VP.
    let w = 0, ey = 0, wd = 0, dy = 0, wb = 0, by = 0;
    for (const a of itens) {
      const p = a.part || 0; if (!(p > 0)) continue;
      if (a.pl != null && a.pl !== 0) { w += p; ey += p / a.pl; }
      if (a.dy != null) { wd += p; dy += p * a.dy; }
      if (a.pvp != null && a.pvp > 0) { wb += p; by += p / a.pvp; }
    }
    const tot = itens.reduce((s, a) => s + (a.part || 0), 0);
    return { pl: ey > 0 ? w / ey : null, ey: w > 0 ? ey / w * 100 : null, dy: wd > 0 ? dy / wd : null, pvp: by > 0 ? wb / by : null, cob: tot > 0 ? w / tot * 100 : null };
  }
  reg({
    fn: 'WPE', aliases: ['PEIDX', 'VALUATION', 'PLINDICE'], titulo: 'P/L, P/VP e dividend yield dos índices da B3 e do S&P 500',
    async load(api) {
      await Promise.allSettled([api.ensureIndicesB3(), api.ensureFundBr(), pub(api, 'fc', 'fichas-completas-br.json'), api.ensureFichasBr(), pub(api, 'spx', 'minervini-sp500.json'), api.ensureSecFund(), api.ensureFred(), api.ensureFiscal()]);
      await pub(api, 'ntnb', 'ntnb-tesouro.json');
      // v1652: preço único das ações das carteiras (mesmo preço da FICHA para refazer P/L, P/VP e DY)
      if (api.fundUnico && root.DiarioDados?.multiplos) {
        const tks = new Set(); for (const ix of Object.values(api.state.cache.indicesB3?.indices || {})) for (const r of ix?.itens || []) tks.add(r[0]);
        await api.ensureB3Quotes([...tks]);
      }
    },
    render(api) {
      const { state, E, fmtN } = api;
      const fb = new Map((state.cache.fundBr?.rows || []).map((r) => [r.ticker, r]));
      // P/L e P/VP de cada ação: valor de mercado (TradingView) ÷ lucro e patrimônio da CVM (últimos 12 meses).
      const fund = (t) => {
        // v1652: P/L, P/VP e DY de cada ação = os da FICHA (coleta refeita pelo preço único, DiarioDados.multiplos)
        if (api.fundUnico && root.DiarioDados?.multiplos) {
          const u = fb.get(t) ? api.fundUnico(fb.get(t)) : null;
          return { pl: api.num(u?.pl), pvp: api.num(u?.pvp), dy: api.num(u?.dividend_yield) };
        }
        const r = fb.get(t), { fc, fx } = empresaBr(api, t);
        const cap = api.num(r?.valor_mercado_brl), luc = api.num(fx?.ltm?.luc), pl = (fc?.tri || [])[0]?.pl;
        return { pl: cap && luc ? cap / luc : null, pvp: cap && pl > 0 ? cap / pl : null, dy: api.num(r?.dividend_yield) };
      };
      const linhas = [];
      for (const [ix, nome] of IDX_LISTA) {
        if (ix === 'SPX') continue;
        const d = state.cache.indicesB3?.indices?.[ix];
        if (!d?.itens?.length) continue;
        const ag = agregado(d.itens.map(([t, , part]) => ({ part: api.num(part), ...fund(t) })));
        linhas.push({ ix, nome, n: d.itens.length, ...ag });
      }
      // S&P 500 e setores: Σ valor de mercado ÷ Σ lucro (SEC).
      const sec = state.cache.secFund?.tickers || {};
      const spx = c1644(api).spx?.ativos || [];
      // v1648: empresa com duas classes (GOOG/GOOGL…) entra uma vez só; antes valor de mercado e lucro contavam em dobro.
      const vistosCik = (lista) => { const v = new Set(); return lista.filter((a) => { const ck = sec[a.t]?.cik; if (!ck) return true; if (v.has(ck)) return false; v.add(ck); return true; }); };
      const somar = (lista0) => { const lista = vistosCik(lista0); let cap = 0, luc = 0, pl = 0, div = 0, n = 0; for (const a of lista) { const s = sec[a.t]; const c = api.num(s?.market_cap_usd), l = api.num(s?.balanco?.lucro_liquido), p = api.num(s?.balanco?.patrimonio_liquido); if (!(c > 0) || l == null) continue; cap += c; luc += l; if (p > 0) pl += p; div += api.num(s?.dividendos_pagos_usd) || 0; n++; } return { pl: luc > 0 ? cap / luc : null, pvp: pl > 0 ? cap / pl : null, dy: cap > 0 ? div / cap * 100 : null, ey: cap > 0 ? luc / cap * 100 : null, n }; };
      const spxAg = spx.length ? somar(spx) : null;
      // v1648: no S&P 500 a cobertura é contagem de empresas (com valor de mercado e lucro na SEC), não parte do peso.
      if (spxAg) linhas.push({ ix: 'SPX', nome: 'S&P 500', n: spx.length, ...spxAg, cob: spxAg.n / vistosCik(spx).length * 100, cobTipo: 'empresas' });
      const setores = new Map(); for (const a of spx) { if (!setores.has(a.setor)) setores.set(a.setor, []); setores.get(a.setor).push(a); }
      const setLin = [...setores.entries()].map(([s, ls]) => ({ s, ...somar(ls) })).filter((x) => x.pl != null).sort((a, b) => a.pl - b.pl);
      const tr = linhas.map((x) => `<tr><td class="tk">${E(x.ix)}</td><td class="nm">${E(x.nome)}</td><td class="num amb">${x.pl == null ? '—' : fmtN(x.pl, 1)}</td><td class="num">${x.ey == null ? '—' : fmtN(x.ey, 1) + '%'}</td><td class="num">${x.pvp == null ? '—' : fmtN(x.pvp, 2)}</td><td class="num up">${x.dy == null ? '—' : fmtN(x.dy, 1) + '%'}</td><td class="num flat">${x.cob == null ? '—' : fmtN(x.cob, 0) + '%' + (x.cobTipo === 'empresas' ? ' das empresas' : ' do peso')}</td><td class="num flat">${x.n}</td></tr>`).join('');
      // Prêmio: lucro sobre preço contra o juro de 10 anos.
      const ib = linhas.find((x) => x.ix === 'IBOV'), sp = linhas.find((x) => x.ix === 'SPX');
      // v1652: Treasury 10 anos único (DiarioDados.macro.us10y: cotação do dia; sem ela, FRED) — o mesmo do ECST e do WB
      const us10U = api.macroUnico ? api.macroUnico('us10y') : null;
      const us10 = us10U && api.num(us10U.v) != null ? api.num(us10U.v) : (() => { const raw = state.cache.fredEua?.series?.DGS10; const arr = Array.isArray(raw) ? raw : raw?.dados || []; const u = arr[arr.length - 1]; return api.num(Array.isArray(u) ? u[1] : u?.v); })();
      // v1648: ntnb-tesouro.json traz titulos[] com taxaCompra; os campos lidos antes (referencia.taxa, ref…) não existem no arquivo.
      const ntnbRef = ntnbDezAnos(c1644(api).ntnb);
      const ntnb = ntnbRef ? ntnbRef.taxa : null;
      const selicV = selic(api), selicR = selicInfo(api).reserva;
      return tela(api, {
        titulo: 'WPE · Preço sobre lucro dos índices', badge: E(dCurta(api, state.cache.indicesB3?.indices?.IBOV?.data || '')),
        corpo: tabela('<th>Índice</th><th>Nome</th><th class="num">P/L</th><th class="num">Lucro ÷ preço</th><th class="num">P/VP</th><th class="num">Dividend yield</th><th class="num">Cobertura</th><th class="num">Ações</th>', tr, 'Carregando carteiras e fundamentos…', 8) +
          (setLin.length ? `<div class="hs-stats-title" style="margin:12px 0 6px">S&P 500 por setor</div>${tabela('<th>Setor</th><th class="num">P/L</th><th class="num">P/VP</th><th class="num">Dividend yield</th><th class="num">Empresas</th>', setLin.map((x) => `<tr><td class="nm">${E(x.s)}</td><td class="num amb">${fmtN(x.pl, 1)}</td><td class="num">${x.pvp == null ? '—' : fmtN(x.pvp, 2)}</td><td class="num up">${x.dy == null ? '—' : fmtN(x.dy, 1) + '%'}</td><td class="num flat">${x.n}</td></tr>`).join(''), '', 5)}` : ''),
        nota: (api.fundUnico && root.DiarioDados?.multiplos ? 'B3: peso oficial da carteira do dia; P/L, P/VP e dividend yield de cada ação são os mesmos da FICHA (balanço oficial conferido e preço atual); o P/L' : 'B3: peso oficial da carteira do dia, valor de mercado do TradingView e lucro de 12 meses e patrimônio da CVM; o P/L') + ' do índice soma o lucro sobre preço de cada ação pelo peso (prejuízo entra negativo). S&P 500: valor de mercado e lucro do último relatório anual na SEC. Cobertura: nos índices da B3, parte do peso da carteira com P/L calculado; no S&P 500, parte das empresas com valor de mercado e lucro na SEC.' + (ntnbRef ? ` NTN-B de referência: vencimento ${E(dCurta(api, ntnbRef.venc))} (o mais perto de 10 anos), taxa de compra do Tesouro Direto em ${E(dCurta(api, ntnbRef.data))}.` : '') + (selicR ? ` Selic sem dado carregado: usando ${fmtN(selicV, 2)}% de reserva.` : ''), // v1648 · v1652: reserva única
        lateral: painel(api, 'Bolsa contra juro', kpis(api, [
          ib?.ey != null ? ['Ibovespa · lucro ÷ preço', fmtN(ib.ey, 1) + '%', ntnb != null ? `NTN-B ${E(String(ntnbRef.venc).slice(0, 4))} ${fmtN(ntnb, 2)}% + inflação · Selic ${fmtN(selicV, 2)}%${selicR ? ' (reserva)' : ''}` : `Selic ${fmtN(selicV, 2)}%${selicR ? ' (reserva)' : ''}`] : null,
          ib?.ey != null ? ['Ibovespa − Selic', (ib.ey - selicV > 0 ? '+' : '') + fmtN(ib.ey - selicV, 1) + ' p.p.', 'lucro sobre preço menos o juro nominal', api.clsChg(ib.ey - selicV)] : null,
          sp?.ey != null ? ['S&P 500 · lucro ÷ preço', fmtN(sp.ey, 1) + '%', us10 != null ? `Treasury 10 anos ${fmtN(us10, 2)}%` : ''] : null,
          sp?.ey != null && us10 != null ? ['S&P 500 − Treasury 10a', (sp.ey - us10 > 0 ? '+' : '') + fmtN(sp.ey - us10, 1) + ' p.p.', 'prêmio de risco simples', api.clsChg(sp.ey - us10)] : null
        ]))
      });
    }
  });

  /* =========================================================== CDR */
  const PRACAS = [['B3', 'B3 (São Paulo)'], ['US', 'NYSE e Nasdaq'], ['XETRA', 'Xetra (Frankfurt)'], ['EURONEXT', 'Euronext (Paris)'], ['LSE', 'Londres'], ['HKEX', 'Hong Kong'], ['CHINA', 'Xangai e Shenzhen'], ['TSE', 'Tóquio'], ['KRX', 'Coreia'], ['TWSE', 'Taiwan']];
  function diaPraca(api, p, d) {
    const w = new Date(d + 'T12:00:00Z').getUTCDay();
    if (w === 0 || w === 6) return { estado: 'fim' };
    if (p === 'B3' || p === 'US') {
      const s = root.DiarioSessoes;
      const v = s?.tradingDay?.(p === 'B3' ? 'B3' : 'NYSE', d);
      if (v === null || v === undefined) return { estado: '?' };
      const cal = s?.calendario || {};
      if (!v) return { estado: 'fechado' };
      if (p === 'US' && cal.usEarly?.has?.(d)) return { estado: 'meia', fim: '13h ET' };
      if (p === 'B3' && cal.brCinzas?.has?.(d)) return { estado: 'meia', fim: 'abre 13h' };
      return { estado: 'aberto' };
    }
    const c = root.DiarioEstadoMercado?.calendarios?.()?.[p];
    if (!c || d < '2026-12-01' || d > '2027-12-31') return { estado: '?' };
    if (c.set?.has?.(d) || (c.fechado || []).includes(d)) return { estado: 'fechado' };
    if (c.meia?.[d]) { const m = c.meia[d]; return { estado: 'meia', fim: String(Math.floor(m / 60)).padStart(2, '0') + 'h' + String(m % 60).padStart(2, '0') }; }
    return { estado: 'aberto' };
  }
  reg({
    fn: 'CDR', aliases: ['FERIADOS', 'CALENDARIO', 'HOLIDAYS'], titulo: 'Calendário das bolsas: feriados e pregões curtos',
    async load() {},
    click(api, t) { const b = t.closest('[data-cdr-dias]'); if (b) { api.state.cdrDias = Number(b.dataset.cdrDias) || 30; api.renderWorkspace(); return true; } return false; },
    render(api) {
      const { E } = api;
      const dias = api.state.cdrDias || 30;
      const hoje = api.hojeIso();
      const lista = []; for (let i = 0; i < dias; i++) lista.push(new Date(Date.parse(hoje + 'T12:00:00Z') + i * DIA * 1000).toISOString().slice(0, 10));
      const uteis = lista.filter((d) => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w !== 0 && w !== 6; });
      const sem = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
      const cel = (x) => x.estado === 'fechado' ? '<td class="dn" style="text-align:center">FECHADA</td>' : x.estado === 'meia' ? `<td class="amb" style="text-align:center">CURTO ${E(x.fim || '')}</td>` : x.estado === '?' ? '<td class="flat" style="text-align:center">a conferir</td>' : '<td class="flat" style="text-align:center">·</td>';
      const especiais = uteis.filter((d) => PRACAS.some(([p]) => ['fechado', 'meia'].includes(diaPraca(api, p, d).estado)));
      const tr = especiais.map((d) => `<tr><td class="num">${E(api.dataCurta(d))} <span class="flat">${sem[new Date(d + 'T12:00:00Z').getUTCDay()]}</span></td>${PRACAS.map(([p]) => cel(diaPraca(api, p, d))).join('')}</tr>`).join('');
      const proximo = (p) => { for (let i = 0; i < 400; i++) { const d = new Date(Date.parse(hoje + 'T12:00:00Z') + i * DIA * 1000).toISOString().slice(0, 10); const x = diaPraca(api, p, d); if (x.estado === '?') return null; if (x.estado === 'fechado' && ![0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay())) return d; } return null; };
      const estadoAgora = (p) => { const s = p === 'B3' ? root.DiarioSessoes?.session?.('B3') : p === 'US' ? root.DiarioSessoes?.session?.('NYSE') : null; return s?.state ? `${s.state}${s.reason ? ' · ' + s.reason : ''}` : ''; };
      return tela(api, {
        titulo: 'CDR · Calendário das bolsas', badge: `próximos ${dias} dias`,
        barras: `<div class="hs-bar"><span>Janela:</span>${botoes(api, [['30', '30 dias'], ['90', '90 dias'], ['365', '1 ano']], String(dias), 'data-cdr-dias')}</div>`,
        corpo: tabela(`<th class="num">Dia útil</th>${PRACAS.map(([, n]) => `<th style="text-align:center">${E(n)}</th>`).join('')}`, tr, 'Nenhuma bolsa fecha ou encurta o pregão nesta janela.', PRACAS.length + 1),
        nota: 'Calendários oficiais conferidos de dezembro de 2026 a dezembro de 2027 (B3, NYSE, Euronext, LSE, Xetra, HKEX, Xangai, Tóquio, KRX e TWSE). "A conferir" = fora da cobertura. Pregão curto: horário local de fechamento.',
        lateral: painel(api, 'Próximo feriado de cada bolsa', kpis(api, PRACAS.map(([p, n]) => { const d = proximo(p); return [n, d ? E(api.dataCurta(d)) : '—', estadoAgora(p) ? 'agora: ' + E(estadoAgora(p)) : '']; })))
      });
    }
  });

  /* =========================================================== MA, CRPR, ECDR (eventos de mercado da CVM) */
  function eventosMercado(api, tipo) {
    const fc = c1644(api).fc;
    const porC = tickersPorCnpj(api);
    const out = [];
    for (const [cn, e] of Object.entries(fc?.empresas || {})) for (const x of e.ev || []) if (x.tipo === tipo) out.push({ ...x, tks: porC.get(cn) || [], cnpj: cn });
    return out.sort((a, b) => b.d.localeCompare(a.d));
  }
  function telaEventos(api, { fn, titulo, tipo, explica, vazioTxt }) {
    const { state, E } = api;
    const todos = eventosMercado(api, tipo);
    const tk = state.tk;
    const soAtivo = state['x' + fn] === 'ativo' && ehBR(api, tk);
    const cnpjTk = empresaBr(api, tk).cnpj;
    const lista = soAtivo ? todos.filter((e) => e.cnpj === cnpjTk) : todos;
    const tr = lista.slice(0, 120).map((e) => `<tr><td class="num flat">${E(dCurta(api, e.d))}</td><td class="tk">${e.tks[0] ? `<button type="button" class="link-tk" data-x-fn="CACS" data-x-tk="${E(e.tks[0])}">${E(e.tks[0])}</button>` : '—'}</td><td class="flat">${E(e.cat || '')}</td><td style="white-space:normal">${linkCvm(api, e)}</td></tr>`).join('');
    const porMes = new Map(); for (const e of todos) porMes.set(e.d.slice(0, 7), (porMes.get(e.d.slice(0, 7)) || 0) + 1);
    const coletado = !!c1644(api).fc && Object.values(c1644(api).fc.empresas || {}).some((e) => (e.ev || []).some((x) => x.tipo === tipo));
    return tela(api, {
      titulo, badge: `${lista.length} documentos encontrados`, // v1648: a base guarda só os documentos mais recentes de cada empresa; não é o total de 12 meses
      barras: `<div class="hs-bar"><span>Mostrar:</span>${botoes(api, [['todas', 'Todas as empresas'], ['ativo', 'Só ' + tk]], soAtivo ? 'ativo' : 'todas', 'data-x-ev')}</div>`,
      corpo: tabela('<th class="num">Data</th><th>Ativo</th><th>Categoria</th><th>Documento</th>', tr, !c1644(api).fc ? 'Carregando os documentos da CVM…' : coletado ? 'Nenhum documento com este assunto.' : vazioTxt, 4),
      nota: explica + ' A base guarda os documentos mais recentes de cada empresa, então a contagem pode ficar abaixo do total publicado na CVM.', // v1648
      lateral: porMes.size ? painel(api, 'Documentos por mês', api.barrasHtml([...porMes.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([m, n]) => ({ rot: dCurta(api, m), v: n, barra: 'neu', cls: 'amb' })), { fmt: (v) => api.fmtN(v, 0) })) : ''
    });
  }
  const clickEv = (fn) => (api, t) => { const b = t.closest('[data-x-ev]'); if (b) { api.state['x' + fn] = b.dataset.xEv; api.renderWorkspace(); return true; } return false; };
  reg({
    fn: 'MA', aliases: ['FUSOES', 'AQUISICOES', 'MNA'], titulo: 'Fusões, aquisições, incorporações e venda de ativos (CVM)',
    async load(api) { await pub(api, 'fc', 'fichas-completas-br.json'); }, click: clickEv('MA'),
    render: (api) => telaEventos(api, { fn: 'MA', titulo: 'MA · Fusões e aquisições na B3', tipo: 'Fusões e aquisições', explica: 'CVM IPE: fatos relevantes e comunicados das companhias listadas sobre fusão, incorporação, aquisição ou venda de participação e de ativos, últimos 12 meses.', vazioTxt: 'A coleta de fusões e aquisições entra na próxima rodada das fichas (terça e sexta de manhã).' })
  });
  reg({
    fn: 'CRPR', tk: true, aliases: ['RATING', 'RATINGS', 'CREDITO'], titulo: 'Notas de crédito (rating) anunciadas pelas empresas na CVM',
    async load(api) { await Promise.allSettled([pub(api, 'fc', 'fichas-completas-br.json'), api.ensureFichasBr()]); }, click: clickEv('CRPR'),
    render: (api) => {
      const html = telaEventos(api, { fn: 'CRPR', titulo: 'CRPR · Ratings de crédito', tipo: 'Rating', explica: 'CVM IPE: comunicados das companhias sobre nota de crédito (S&P, Moody\'s, Fitch e outras), últimos 12 meses. As notas em si ficam nos documentos de cada agência.', vazioTxt: 'A coleta de ratings entra na próxima rodada das fichas (terça e sexta de manhã).' });
      return api.state.xCRPR === 'ativo' ? html.replace('<div class="hs-bar"><span>Mostrar:', menuAtivo(api, 'CRPR') + '<div class="hs-bar"><span>Mostrar:') : html;
    }
  });
  reg({
    fn: 'ECDR', aliases: ['IPO', 'IPOS', 'OFERTAS', 'FOLLOWON'], titulo: 'Calendário de IPOs e ofertas de ações (CVM)',
    async load(api) { await pub(api, 'fc', 'fichas-completas-br.json'); },
    render(api) {
      const { E } = api;
      const fc = c1644(api).fc;
      const of = Array.isArray(fc?.ofertas) ? fc.ofertas : null;
      const porC = tickersPorCnpj(api);
      const tr = (of || []).slice(0, 150).map((o) => { const tk = porC.get(o.cnpj)?.[0]; return `<tr><td class="num flat">${E(dCurta(api, o.d))}</td><td class="tk">${tk ? `<button type="button" class="link-tk" data-x-fn="CACS" data-x-tk="${E(tk)}">${E(tk)}</button>` : '—'}</td><td class="nm">${E(o.emissor || '')}</td><td class="${o.ipo ? 'amb' : ''}">${E(o.ipo ? 'IPO' : (o.tipo || 'Follow-on'))}</td><td class="flat">${E(o.ativo || '')}</td><td class="num amb">${fmtR(api, o.valor)}</td><td class="flat">${E(o.situacao || o.rito || '')}</td></tr>`; }).join('');
      // v1648: o total soma só ofertas encerradas; caducadas, iniciadas e com registro recém-concedido ficam fora (o valor é o máximo registrado, não o captado).
      const fechadas = (of || []).filter(ofertaConcluida);
      const tot = fechadas.reduce((s, o) => s + (o.valor || 0), 0);
      const ipos = (of || []).filter((o) => o.ipo).length;
      const porAno = new Map(); for (const o of fechadas) { const a = String(o.d || '').slice(0, 4); const x = porAno.get(a) || 0; porAno.set(a, x + (o.valor || 0)); }
      return tela(api, {
        titulo: 'ECDR · IPOs e ofertas de ações', badge: of ? `${of.length} ofertas · ${ipos} IPOs` : '',
        corpo: tabela('<th class="num">Registro</th><th>Ativo</th><th>Emissor</th><th>Tipo</th><th>Papel</th><th class="num">Valor</th><th>Rito / situação</th>', tr, !fc ? 'Carregando as ofertas da CVM…' : of ? 'Nenhuma oferta de ações nos últimos 3 anos.' : 'A coleta das ofertas de ações entra na próxima rodada das fichas (terça e sexta de manhã).', 7),
        nota: 'CVM Ofertas Públicas de Distribuição: ações, units e recibos registrados nos últimos 3 anos e os que ainda vão começar. IPO = oferta inicial marcada na CVM.',
        lateral: of?.length ? painel(api, 'Volume das ofertas encerradas por ano', kpis(api, [['Ofertas encerradas em 3 anos', fmtR(api, tot), `${fechadas.length} de ${of.length} ofertas · valor registrado na CVM`]]) + api.barrasHtml([...porAno.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([a, v]) => ({ rot: a, v, barra: 'neu', cls: 'amb' })), { fmt: (v) => fmtR(api, v) })) : ''
      });
    }
  });

  /* =========================================================== ESG */
  reg({
    fn: 'ESG', tk: true, aliases: ['ISE', 'SUSTENT'], titulo: 'ESG: presença no ISE B3 e no índice de carbono, governança e remuneração',
    async load(api) { await Promise.allSettled([api.ensureIndicesB3(), basesBr(api)]); },
    render(api) {
      const { state, E, fmtN } = api;
      const tk = state.tk;
      const ix = state.cache.indicesB3?.indices || {};
      const em = (id) => (ix[id]?.itens || []).find((r) => r[0] === tk);
      const ise = em('ISEE'), ico2 = em('ICO2'), idiv = em('IDIV');
      const { fc, fx } = empresaBr(api, tk);
      const temISE = Array.isArray(ix.ISEE?.itens);
      const membros = (id) => (ix[id]?.itens || []).slice().sort((a, b) => (b[2] || 0) - (a[2] || 0));
      const remTotal = (fx?.remuneracao || []).reduce((s, r) => s + (r.total || 0), 0);
      const luc = api.num(fx?.ltm?.luc);
      const corpo = !ehBR(api, tk) ? vazio(api, 'Para ações dos EUA o app não tem uma base pública de ESG. Digite um ticker da B3, como "WEGE3 ESG".') : kpis(api, [
        ['ISE B3 (sustentabilidade)', temISE ? (ise ? `sim · ${fmtN(ise[2], 2)}%` : 'não') : 'a coletar', temISE ? `${ix.ISEE.itens.length} empresas na carteira` : 'a carteira entra na próxima atualização da borda'],
        ['ICO2 (carbono eficiente)', Array.isArray(ix.ICO2?.itens) ? (ico2 ? `sim · ${fmtN(ico2[2], 2)}%` : 'não') : 'a coletar', ''],
        ['IDIV (dividendos)', idiv ? `sim · ${fmtN(idiv[2], 2)}%` : 'não', ''],
        fx?.ff ? ['Free float', fmtN(fx.ff.pct, 1) + '%', 'ações em circulação'] : null,
        (fx?.acionistas || []).some((a) => a.ctrl) ? ['Controle definido', 'sim', E((fx.acionistas.find((a) => a.ctrl) || {}).nome || '')] : ['Controle definido', 'não', 'capital pulverizado ou sem controlador declarado'],
        remTotal > 0 ? ['Remuneração da administração', fmtR(api, remTotal), luc > 0 ? fmtN(remTotal / luc * 100, 2) + '% do lucro de 12 meses' : ''] : null,
        fc?.seg ? ['Setor B3', E(fc.seg.split(' / ').slice(-1)[0]), E(fc.seg.split(' / ')[0])] : null
      ]);
      const tr = membros('ISEE').slice(0, 60).map(([t, , p]) => `<tr><td class="tk"><button type="button" class="link-tk" data-x-fn="ESG" data-x-tk="${E(t)}">${E(t)}</button></td><td class="num amb">${fmtN(p, 2)}%</td><td>${(ix.ICO2?.itens || []).some((r) => r[0] === t) ? 'ICO2' : ''}</td></tr>`).join('');
      return tela(api, {
        titulo: `ESG · ${E(tk)}`, barras: menuAtivo(api, 'ESG'), corpo,
        nota: 'B3: carteiras teóricas do ISE B3 (empresas avaliadas em sustentabilidade) e do ICO2 (emissões de gases de efeito estufa). CVM: Formulário de Referência. Não é nota de agência ESG; é o que as bases oficiais mostram.',
        lateral: tr ? painel(api, 'Carteira do ISE B3', tabela('<th>Ticker</th><th class="num">Peso</th><th>Também no ICO2</th>', tr, '', 3)) : ''
      });
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
