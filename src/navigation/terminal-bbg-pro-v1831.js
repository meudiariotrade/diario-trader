/* v1831 — Terminal Bloomberg Pro · Onda 2 (ERN, SPLC e Marcadores de Eventos D/B/C no gráfico GIP)
 * - ERN: Evolução trimestral (Receita, EBIT, Lucro, Margens, YoY e QoQ) + agenda do próximo balanço (CVM / SEC).
 * - SPLC: Cadeia produtiva, receita por linha de negócio e região, sensibilidades macro e pares diretos com múltiplos.
 * - Marcadores D (Dividendos/JCP), B (Balanços) e C (Fed/Copom) desenhados diretamente nos candles do GIP com tooltip.
 * Zero chamadas novas à Cloudflare; zero dados inventados. */
(function (root) {
  'use strict';

  const fin = Number.isFinite;

  /* ============================================================================
   * 1. MOTOR PURO — RESULTADOS TRIMESTRAIS (ERN)
   * ============================================================================ */
  function rotuloTri(iso) {
    if (!iso || String(iso).length < 7) return '—';
    const [a, m] = String(iso).slice(0, 7).split('-');
    const q = Math.max(1, Math.min(4, Math.ceil(Number(m) / 3)));
    return `${q}T${a.slice(2)}`;
  }

  function analisarTrimestres(tri) {
    if (!Array.isArray(tri) || !tri.length) return { lista: [], resumo: null };
    const ordenado = [...tri]
      .filter((x) => x?.t && (fin(+x.rec) || fin(+x.luc)))
      .sort((a, b) => String(a.t).localeCompare(String(b.t)));
    if (!ordenado.length) return { lista: [], resumo: null };

    const porChave = new Map();
    for (const x of ordenado) porChave.set(String(x.t).slice(0, 7), x);

    const pct = (atual, ant) => (fin(atual) && fin(ant) && Math.abs(ant) > 1e-6 ? ((atual - ant) / Math.abs(ant)) * 100 : null);

    const lista = ordenado.map((x, i) => {
      const rec = fin(+x.rec) ? +x.rec : null;
      const ebit = fin(+x.ebit) ? +x.ebit : null;
      const luc = fin(+x.luc) ? +x.luc : null;
      const cpv = fin(+x.cpv) ? +x.cpv : null;
      const prev = i > 0 ? ordenado[i - 1] : null;
      const [ano, mes] = String(x.t).slice(0, 7).split('-');
      const yoyRef = porChave.get(`${Number(ano) - 1}-${mes}`) || null;

      return {
        t: x.t,
        rotulo: rotuloTri(x.t),
        rec,
        ebit,
        luc,
        mBruta: rec > 0 && cpv != null ? ((rec - Math.abs(cpv)) / rec) * 100 : null,
        mEbit: rec > 0 && ebit != null ? (ebit / rec) * 100 : null,
        mLiq: rec > 0 && luc != null ? (luc / rec) * 100 : null,
        recQoQ: pct(rec, prev?.rec),
        recYoY: pct(rec, yoyRef?.rec),
        lucQoQ: pct(luc, prev?.luc),
        lucYoY: pct(luc, yoyRef?.luc)
      };
    });

    const ult4 = lista.slice(-4);
    const recBeat4 = ult4.filter((x) => x.recYoY != null && x.recYoY > 0).length;
    const lucBeat4 = ult4.filter((x) => x.lucYoY != null && x.lucYoY > 0).length;
    const ult = lista[lista.length - 1];

    return {
      lista,
      resumo: {
        ultimo: ult,
        recBeat4,
        lucBeat4,
        nUlt4: ult4.length
      }
    };
  }

  /* ============================================================================
   * 2. MOTOR PURO — SEGMENTOS DE RECEITA & CADEIA (SPLC)
   * ============================================================================ */
  function analisarSegmentos(segObj) {
    const parseBloco = (arr) => {
      if (!Array.isArray(arr) || !arr.length) return null;
      const sorted = [...arr].filter((x) => Array.isArray(x) && Array.isArray(x[1]) && x[1].length).sort((a, b) => Number(b[0]) - Number(a[0]));
      if (!sorted.length) return null;
      const [anoAtual, itensAtual] = sorted[0];
      const prevMap = new Map();
      if (sorted[1]) {
        for (const [n, v] of sorted[1][1]) prevMap.set(n, Number(v));
      }
      const total = itensAtual.reduce((s, [, v]) => s + Math.max(0, Number(v) || 0), 0);
      if (!(total > 0)) return null;
      const itens = itensAtual
        .map(([nome, val]) => {
          const v = Number(val) || 0;
          const ant = prevMap.get(nome);
          const yoy = fin(ant) && Math.abs(ant) > 1e-6 ? ((v - ant) / Math.abs(ant)) * 100 : null;
          return { nome, valor: v, pct: (Math.max(0, v) / total) * 100, yoy };
        })
        .sort((a, b) => b.valor - a.valor);
      return { ano: anoAtual, total, itens };
    };
    return {
      negocios: parseBloco(segObj?.n),
      regioes: parseBloco(segObj?.r)
    };
  }

  /* ============================================================================
   * 3. MOTOR PURO — MARCADORES DE EVENTOS NO GRÁFICO (D, B, C)
   * ============================================================================ */
  function coletarEventosAtivo(tk, { provHist, provB3, fichasBr, balancos, macroEua } = {}) {
    const ativo = String(tk || '').toUpperCase().trim();
    const out = [];
    const seen = new Set();
    const add = (d, tipo, titulo, detalhe) => {
      const iso = String(d || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      const k = `${iso}|${tipo}|${titulo}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ d: iso, tipo, titulo, detalhe: detalhe || '' });
    };

    // D: Dividendos e JCP (histórico oficial B3 + próximos confirmados)
    const cnpjProv = provHist?.tickers?.[ativo];
    const classe = /\d+$/.exec(ativo)?.[0] || '';
    const histRows = cnpjProv ? provHist?.empresas?.[cnpjProv] : null;
    if (Array.isArray(histRows)) {
      const porDia = new Map();
      for (const r of histRows) {
        if (!Array.isArray(r) || r.length < 4) continue;
        const [dt, tp, cl, val] = r;
        if (classe && cl && String(cl) !== classe && cl !== '0') continue;
        const v = Number(val);
        if (!(v > 0)) continue;
        const prev = porDia.get(dt) || { v: 0, tipos: new Set() };
        prev.v += v;
        prev.tipos.add(tp === 'J' ? 'JCP' : tp === 'R' ? 'Rend.' : 'Dividendo');
        porDia.set(dt, prev);
      }
      for (const [dt, info] of porDia.entries()) {
        add(dt, 'D', [...info.tipos].join('/'), `R$ ${info.v.toFixed(4).replace('.', ',')} (data-com)`);
      }
    }
    for (const p of provB3?.confirmados || []) {
      if (p?.tk === ativo && p.com) {
        add(p.com, 'D', p.tipo || 'Provento', `R$ ${Number(p.v || 0).toFixed(4).replace('.', ',')} (pag. ${p.pag || '—'})`);
      }
    }

    // B: Balanços trimestrais (CVM) + último/próximo calendário
    const cnpjFc = fichasBr?.tickers?.[ativo];
    const empFc = cnpjFc ? fichasBr?.empresas?.[cnpjFc] : null;
    if (Array.isArray(empFc?.tri)) {
      for (const tr of empFc.tri) {
        if (!tr?.t) continue;
        const luc = fin(+tr.luc) ? `Lucro R$ ${(tr.luc / 1e9).toFixed(2).replace('.', ',')} bi` : 'Resultado trimestral';
        add(tr.t, 'B', `Balanço ${rotuloTri(tr.t)}`, luc);
      }
    }
    const calItem = (balancos?.br || []).find((x) => x.tk === ativo) || (balancos?.us || []).find((x) => x.tk === ativo);
    if (calItem?.ult) add(calItem.ult, 'B', 'Divulgação de Balanço', 'Último resultado divulgado');
    if (calItem?.prox) add(calItem.prox, 'B', 'Próximo Balanço', 'Data prevista de resultado');

    // C: Decisões do Fed (FOMC) em macro-eua-90.json
    for (const f of macroEua?.fed || []) {
      if (f?.d && /Comunicado da decisão/i.test(f.t || '')) {
        add(f.d, 'C', 'Decisão Fed (FOMC)', f.t);
      }
    }

    out.sort((a, b) => a.d.localeCompare(b.d));
    return out;
  }

  const API_PURA = Object.freeze({
    rotuloTri,
    analisarTrimestres,
    analisarSegmentos,
    coletarEventosAtivo
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API_PURA;
  }
  root.DiarioTerminalBbgPro2 = API_PURA;

  /* ============================================================================
   * 4. CAMADA DE INTERFACE DO TERMINAL PRO + OVERLAY NO GIP (BROWSER ONLY)
   * ============================================================================ */
  const d = root.document;
  const NV = root.DiarioTerminalNovidades;
  if (!d || !NV) return;

  const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const N = (v, c = 2) => (v != null && fin(+v) ? (+v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—');
  const S = (v, c = 2, u = '%') => (v != null && fin(+v) ? (v > 0 ? '+' : '') + N(v, c) + u : '—');
  const cl = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
  const dia = (x) => (x ? String(x).slice(0, 10).split('-').reverse().join('/') : '—');
  const bi = (v, m = 'R$ ') => (v == null || !fin(v) ? '—' : Math.abs(v) >= 1e9 ? m + N(v / 1e9, 2) + ' bi' : m + N(v / 1e6, 0) + ' mi');

  const CSS_BBG31 = `
.bbg31-seg{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.bbg31-seg li{display:grid;grid-template-columns:minmax(110px,220px) minmax(0,1fr) 74px 74px;gap:10px;align-items:center;font-size:13px}
.bbg31-seg .bar{height:10px;background:var(--panel2);border-radius:2px;overflow:hidden}
.bbg31-seg .bar i{display:block;height:100%;background:var(--amber)}
.bbg31-seg b{font:600 12.5px var(--mono);text-align:right}
.bbg31-ev-tip{margin-top:4px;padding-top:4px;border-top:1px solid #263142;font-size:11px;line-height:1.35}
.bbg31-ev-dot{display:inline-block;width:14px;height:14px;line-height:14px;text-align:center;border-radius:50%;font:700 9.5px var(--mono);color:#000;margin-right:4px}
@media(max-width:900px){.bbg31-seg li{grid-template-columns:minmax(80px,130px) minmax(0,1fr) 56px 56px;gap:6px;font-size:12px}}
`;

  function ensureCss() {
    if (!d.getElementById('bbg31-css')) {
      const s = d.createElement('style');
      s.id = 'bbg31-css';
      s.textContent = CSS_BBG31;
      d.head.appendChild(s);
    }
  }

  function tela(tit, sub, corpo) {
    ensureCss();
    return NV.casca(tit, sub, '<div class="t30">' + corpo + '</div>');
  }

  const sec = (t, h) => `<section class="t30-s">${t ? `<h3>${t}</h3>` : ''}${h}</section>`;
  const dois = (a, b) => `<div class="t30-2">${a}${b}</div>`;
  const nota = (t) => `<p class="t30-n">${t}</p>`;
  const vazio = (t = 'Carregando…') => sec('', `<p class="t30-v" role="status">${t}</p>`);
  const kpis = (l) => `<div class="t30-k">${l.filter(Boolean).map(([t, v, s, c]) => `<div><small>${t}</small><b class="${c || ''}">${v}</b>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</div>`;
  const tkBtn = (tk, fn = 'FICHA') => `<button type="button" data-x-fn="${fn}" data-x-tk="${E(tk)}">${E(tk)}</button>`;

  function tabela(nome, cab, lin) {
    return `<div class="nv30-tb t30-t" tabindex="0" role="region" aria-label="${E(nome)}"><table data-tab-off><thead><tr>${cab.map((c, i) => `<th scope="col" class="${i === 0 || c[1] ? 'e' : ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${lin.map((r) => {
      const l = Array.isArray(r) ? r : r.l;
      return `<tr class="${r.on ? 'on' : ''}">${l.map((x, i) => `<td class="${(i === 0 || cab[i]?.[1] ? 'e ' : '') + (x?.c || '')}">${x?.h ?? x ?? '—'}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>`;
  }

  function svgBars(items, { fmt = (v) => N(v, 1), alt = 220 } = {}) {
    if (!items.length) return '<p class="t30-n">Sem trimestres suficientes para gráfico.</p>';
    const W = root.innerWidth <= 860 ? 380 : 1240;
    const vals = items.flatMap((x) => [x.a, x.b]).filter(fin);
    if (!vals.length) return '<p class="t30-n">Sem valores numéricos.</p>';
    const minV = Math.min(0, ...vals);
    const maxV = Math.max(0.01, ...vals);
    const rng = Math.max(0.01, maxV - minV);
    const mg = 58, padR = 12, padT = 14, padB = 28;
    const plotW = W - mg - padR;
    const plotH = alt - padT - padB;
    const Y = (v) => padT + (1 - (v - minV) / rng) * plotH;
    const y0 = Y(0);
    const grpW = plotW / items.length;
    const bw = Math.max(4, Math.min(22, grpW * 0.34));
    const bars = items.map((x, i) => {
      const cx = mg + grpW * (i + 0.5);
      const rect = (v, dx, col) => {
        if (!fin(v)) return '';
        const top = Math.min(y0, Y(v));
        const h = Math.max(1.5, Math.abs(Y(v) - y0));
        return `<rect x="${(cx + dx).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${col}" rx="1.5"/>`;
      };
      const showLbl = items.length <= 8 || i % 2 === 0 || i === items.length - 1;
      return rect(x.a, -bw - 1, '#5aa2ff') + rect(x.b, 1, '#ffa028') + (showLbl ? `<text x="${cx.toFixed(1)}" y="${alt - 8}" font-size="11" text-anchor="middle">${E(x.lbl)}</text>` : '');
    }).join('');
    return `<div class="t30-g"><div class="t30-l"><span><i style="background:#5aa2ff"></i>Receita</span><span><i style="background:#ffa028"></i>Lucro Líquido</span></div><svg viewBox="0 0 ${W} ${alt}" role="img" aria-label="Receita e lucro por trimestre"><path d="M${mg} ${y0.toFixed(1)}H${W - padR}" stroke="#475569"/><text x="${mg - 6}" y="${(Y(maxV) + 4).toFixed(1)}" font-size="11" text-anchor="end">${E(fmt(maxV))}</text><text x="${mg - 6}" y="${(y0 + 4).toFixed(1)}" font-size="11" text-anchor="end">0</text>${bars}</svg></div>`;
  }

  const CACHE = {};
  async function pubJson(api, file) {
    if (!CACHE[file]) CACHE[file] = await api.fetchPublicJson(file).catch(() => null);
    return CACHE[file];
  }

  /* ============================================================================
   * TELA 5: ERN (HISTÓRICO DE RESULTADOS TRIMESTRAIS & AGENDA DE BALANÇO)
   * ============================================================================ */
  const fns = [];
  fns.push({
    fn: 'ERN',
    tk: true,
    aliases: ['EARNINGS', 'RESULTADOS', 'SURPRESA', 'TRIMESTRES'],
    titulo: 'Resultados Trimestrais: Receita, Lucro, Margens (YoY/QoQ) e Próximo Balanço',
    load: async (api) => {
      await Promise.all([
        pubJson(api, 'fichas-completas-br.json'),
        pubJson(api, 'sec-12m.json'),
        pubJson(api, 'balancos-calendario.json')
      ]);
    },
    render(api) {
      const t = api.normTicker(api.state.tk || 'PETR4');
      const tit = 'ERN · ' + t;
      const fc = CACHE['fichas-completas-br.json'];
      const secUs = CACHE['sec-12m.json'];
      const cal = CACHE['balancos-calendario.json'];
      if (!fc && !secUs) return tela(tit, 'Resultados Trimestrais', vazio('Carregando demonstrações trimestrais CVM e SEC…'));

      const cnpj = fc?.tickers?.[t];
      const empBr = cnpj ? fc?.empresas?.[cnpj] : null;
      const empUs = !empBr ? secUs?.empresas?.[t] : null;
      const moeda = empUs ? 'US$ ' : 'R$ ';
      const triRaw = empBr?.tri || empUs?.tri || [];
      const calItem = (cal?.br || []).find((x) => x.tk === t) || (cal?.us || []).find((x) => x.tk === t);

      if (!triRaw.length) {
        return tela(tit, 'Resultados Trimestrais', vazio('Sem série trimestral na CVM ou SEC para ' + E(t) + '. Tente PETR4 ERN, VALE3 ERN, ITUB4 ERN ou AAPL ERN.'));
      }

      const an = analisarTrimestres(triRaw);
      const res = an.resumo;
      const ult = res?.ultimo;
      const diasProx = calItem?.prox ? Math.round((Date.parse(calItem.prox + 'T12:00:00Z') - Date.now()) / 864e5) : null;

      const kpiHtml = kpis([
        ['Último Trimestre', ult ? E(ult.rotulo) : '—', ult ? 'Fim ' + dia(ult.t) : ''],
        ['Receita (Trim.)', bi(ult?.rec, moeda), ult?.recYoY != null ? `YoY ${S(ult.recYoY, 1)}` : '—', cl(ult?.recYoY)],
        ['Lucro Líquido (Trim.)', bi(ult?.luc, moeda), ult?.lucYoY != null ? `YoY ${S(ult.lucYoY, 1)}` : '—', cl(ult?.lucYoY)],
        ['Margem Líquida', ult?.mLiq != null ? N(ult.mLiq, 1) + '%' : '—', ult?.mEbit != null ? `EBIT ${N(ult.mEbit, 1)}%` : '—'],
        ['Consistência (4T YoY)', res ? `${res.lucBeat4}/${res.nUlt4} lucro` : '—', res ? `${res.recBeat4}/${res.nUlt4} receita em alta` : ''],
        ['Próximo Balanço', calItem?.prox ? dia(calItem.prox) : '—', diasProx != null ? (diasProx >= 0 ? `em ${diasProx} dias` : `há ${Math.abs(diasProx)} dias`) : 'Sem agenda estimada']
      ]);

      const chartItems = an.lista.slice(-12).map((x) => ({
        lbl: x.rotulo,
        a: x.rec != null ? x.rec / 1e9 : null,
        b: x.luc != null ? x.luc / 1e9 : null
      }));

      const tbRows = [...an.lista].reverse().slice(0, 16).map((x, idx) => ({
        on: idx === 0,
        l: [
          E(x.rotulo) + ` <small>${dia(x.t)}</small>`,
          bi(x.rec, moeda),
          { h: S(x.recYoY, 1), c: cl(x.recYoY) },
          { h: S(x.recQoQ, 1), c: cl(x.recQoQ) },
          bi(x.ebit, moeda),
          { h: bi(x.luc, moeda), c: cl(x.luc) },
          { h: S(x.lucYoY, 1), c: cl(x.lucYoY) },
          x.mEbit != null ? N(x.mEbit, 1) + '%' : '—',
          x.mLiq != null ? N(x.mLiq, 1) + '%' : '—'
        ]
      }));

      return tela(
        tit,
        `${empUs ? 'SEC EDGAR (10-Q/10-K)' : 'CVM Dados Abertos (ITR/DFP)'} · Evolução Trimestral Real`,
        kpiHtml
          + sec(`Receita × Lucro Líquido (${moeda} bilhões)`, svgBars(chartItems, { fmt: (v) => N(v, 1) + ' bi' }))
          + sec('Histórico Trimestral Completo', tabela('Resultados trimestrais', [['Trimestre'], ['Receita'], ['Rec YoY'], ['Rec QoQ'], ['EBIT'], ['Lucro'], ['Luc YoY'], ['M. EBIT'], ['M. Líq.']], tbRows))
          + nota('Variação YoY compara o trimestre contra o mesmo trimestre do ano anterior; QoQ compara contra o trimestre imediatamente anterior. Datas de próximo balanço vêm do calendário público e podem ser ajustadas pela companhia.')
      );
    }
  });

  /* ============================================================================
   * TELA 6: SPLC (CADEIA PRODUTIVA, RECEITA POR SEGMENTO, MACRO & PARES)
   * ============================================================================ */
  fns.push({
    fn: 'SPLC',
    tk: true,
    aliases: ['CADEIA', 'EXPOSICAO', 'SEGMENTOS', 'SUPPLY'],
    titulo: 'Cadeia Produtiva, Receita por Segmento/Região, Sensibilidade Macro e Pares Diretos',
    load: async (api) => {
      await Promise.all([
        pubJson(api, 'receita-segmentos-br.json'),
        pubJson(api, 'teia-ativos.json'),
        pubJson(api, 'empresas-sobre-br.json'),
        pubJson(api, 'fundamentos-complemento-br.json')
      ]);
    },
    render(api) {
      const t = api.normTicker(api.state.tk || 'PETR4');
      const tit = 'SPLC · ' + t;
      const segFile = CACHE['receita-segmentos-br.json'];
      const teiaFile = CACHE['teia-ativos.json'];
      const sobreFile = CACHE['empresas-sobre-br.json'];
      const fundFile = CACHE['fundamentos-complemento-br.json'];
      if (!segFile && !teiaFile) return tela(tit, 'Cadeia & Exposição', vazio('Carregando exposição setorial, segmentos e teia de pares…'));

      const cnpj = segFile?.tickers?.[t] || sobreFile?.tickers?.[t];
      const segDados = cnpj ? analisarSegmentos(segFile?.empresas?.[cnpj]) : { negocios: null, regioes: null };
      const teia = teiaFile?.ativos?.[t] || null;
      const sobre = cnpj ? sobreFile?.empresas?.[cnpj] : null;
      const fundRows = fundFile?.rows || [];
      const fundMap = new Map(fundRows.map((r) => [r.ticker, r]));

      if (!segDados.negocios && !segDados.regioes && !teia && !sobre) {
        return tela(tit, 'Cadeia & Exposição', vazio('Sem dados de cadeia produtiva ou segmentos para ' + E(t) + '. Tente PETR4 SPLC, VALE3 SPLC, WEGE3 SPLC ou ITUB4 SPLC.'));
      }

      const blocoSeg = (tituloBloco, blk) => {
        if (!blk?.itens?.length) return sec(tituloBloco, '<p class="t30-n">A companhia não reportou abertura detalhada neste bloco.</p>');
        return sec(
          `${tituloBloco} (${blk.ano} · R$ ${N(blk.total / 1e3, 1)} bi)`,
          `<ul class="bbg31-seg">${blk.itens.map((x) => `<li><span title="${E(x.nome)}">${E(x.nome)}</span><div class="bar"><i style="width:${Math.min(100, x.pct).toFixed(1)}%"></i></div><b>${N(x.pct, 1)}%</b><b class="${cl(x.yoy)}">${x.yoy != null ? S(x.yoy, 1) : '—'}</b></li>`).join('')}</ul>`
        );
      };

      const forcasHtml = teia?.forca?.length
        ? `<ul class="bbg31-seg">${teia.forca.map(([fk, corr]) => {
            const nomeF = teiaFile?.forcas?.[fk] || fk;
            const w = Math.min(100, Math.abs(corr) * 100).toFixed(1);
            const cor = corr >= 0 ? 'var(--green)' : '#ff6b61';
            return `<li><span>${tkBtn(fk, 'GIP')} <small>${E(nomeF)}</small></span><div class="bar"><i style="width:${w}%;background:${cor}"></i></div><b class="${cl(corr)}">${S(corr, 2, '')}</b><b>${Math.abs(corr) >= 0.45 ? 'Forte' : 'Moderada'}</b></li>`;
          }).join('')}</ul>`
        : '<p class="t30-n">Sem correlações macro significativas medidas para este ativo.</p>';

      const paresList = [t, ...(teia?.par || []).map((p) => p[0])];
      const corrParMap = new Map((teia?.par || []).map((p) => [p[0], p[1]]));
      const paresRows = paresList.map((pk) => {
        const f = fundMap.get(pk);
        const corr = pk === t ? 1 : corrParMap.get(pk);
        return {
          on: pk === t,
          l: [
            tkBtn(pk, 'SPLC') + (pk === t ? ' <small>(ativo)</small>' : ''),
            corr != null ? { h: N(corr, 2), c: cl(corr) } : '—',
            f?.preco_referencia != null ? 'R$ ' + N(f.preco_referencia) : '—',
            f?.pl != null ? N(f.pl, 1) : '—',
            f?.ev_ebitda != null ? N(f.ev_ebitda, 1) : '—',
            f?.roic != null ? N(f.roic, 1) + '%' : '—',
            f?.dividend_yield != null ? N(f.dividend_yield, 1) + '%' : '—',
            f?.margem_liquida != null ? N(f.margem_liquida, 1) + '%' : '—'
          ]
        };
      });

      const perfilKpis = kpis([
        ['Empresa', E(teia?.n || sobre?.nome || t), E(teia?.s || fundMap.get(t)?.setor || '—')],
        ['Correlação c/ Ibovespa', teia?.ibov != null ? N(teia.ibov, 2) : '—', `${teiaFile?.pregoes || 252} pregões`],
        ['Principal Linha', segDados.negocios?.itens?.[0] ? E(segDados.negocios.itens[0].nome) : '—', segDados.negocios?.itens?.[0] ? N(segDados.negocios.itens[0].pct, 1) + '% da receita' : '—'],
        ['Pares Diretos Mapeados', String((teia?.par || []).length), 'Clique no ticker para navegar']
      ]);

      return tela(
        tit,
        'Receita por Negócio & Geografia · Sensibilidades Macro & Comparação de Pares',
        perfilKpis
          + (sobre?.resumo ? sec('Perfil Institucional', `<p class="t30-v">${E(sobre.resumo)}</p>`) : '')
          + dois(blocoSeg('Receita por Linha de Negócio', segDados.negocios), blocoSeg('Receita por Região Geográfica', segDados.regioes))
          + sec('Sensibilidades Macro, Câmbio e Commodities (Correlação Real)', forcasHtml)
          + sec('Comparação com Pares Diretos (Múltiplos Reais)', tabela('Pares diretos', [['Ticker'], ['Corr.'], ['Preço'], ['P/L'], ['EV/EBITDA'], ['ROIC'], ['DY'], ['M. Líq.']], paresRows))
          + nota('Abertura de receita por negócio/região extraída das notas explicativas anuais; correlações macro e pares diretos calculados sobre pregões reais em teia-ativos.json.')
      );
    }
  });

  for (const def of fns) {
    if (root.DiarioTerminalProExt?.register) root.DiarioTerminalProExt.register(def);
    else (root.__dtProExtFila = root.__dtProExtFila || []).push(def);
  }

  /* ============================================================================
   * 5. OVERLAY DE MARCADORES DE EVENTOS (D, B, C) NO GRÁFICO GIP/GP
   * ============================================================================ */
  const EV_STATE = { carregando: null, pronto: false, porAtivo: new Map() };
  const EV_CORES = { D: '#00e676', B: '#ffa028', C: '#5aa2ff' };

  async function garantirDadosEventos(api) {
    if (EV_STATE.pronto) return;
    if (!EV_STATE.carregando) {
      EV_STATE.carregando = Promise.all([
        pubJson(api, 'proventos-historico-br.json'),
        pubJson(api, 'proventos-b3.json'),
        pubJson(api, 'fichas-completas-br.json'),
        pubJson(api, 'balancos-calendario.json'),
        pubJson(api, 'macro-eua-90.json')
      ]).then(() => {
        EV_STATE.pronto = true;
      }).catch(() => {});
    }
    await EV_STATE.carregando;
  }

  function eventosDoAtivo(tk) {
    const ativo = String(tk || '').toUpperCase().trim();
    if (!EV_STATE.pronto || !ativo) return [];
    if (!EV_STATE.porAtivo.has(ativo)) {
      EV_STATE.porAtivo.set(ativo, coletarEventosAtivo(ativo, {
        provHist: CACHE['proventos-historico-br.json'],
        provB3: CACHE['proventos-b3.json'],
        fichasBr: CACHE['fichas-completas-br.json'],
        balancos: CACHE['balancos-calendario.json'],
        macroEua: CACHE['macro-eua-90.json']
      }));
    }
    return EV_STATE.porAtivo.get(ativo);
  }

  function desenharMarcadoresGip(ctx, { rows, xAt, padT, padB, H, tk, brtDateKey, isIntraday }) {
    if (isIntraday || !Array.isArray(rows) || !rows.length || !tk) return;
    const api = root.DiarioTerminalProExt?.api;
    if (!EV_STATE.pronto) {
      if (api) garantirDadosEventos(api).then(() => { if (api.state?.fn === 'GIP') api.renderWorkspace?.(); });
      return;
    }
    const evs = eventosDoAtivo(tk);
    if (!evs.length) return;
    const idxPorDia = new Map();
    for (let i = 0; i < rows.length; i++) {
      const k = brtDateKey(rows[i].t);
      if (k) idxPorDia.set(k, i);
    }
    const baseY = H - padB - 12;
    let lastX = -999;
    const usados = new Map();
    for (const ev of evs) {
      const idx = idxPorDia.get(ev.d);
      if (idx == null) continue;
      const x = xAt(idx);
      const stack = usados.get(idx) || 0;
      usados.set(idx, stack + 1);
      if (stack === 0 && Math.abs(x - lastX) < 16) continue;
      lastX = x;
      const y = baseY - stack * 16;
      const cor = EV_CORES[ev.tipo] || '#ffa028';

      ctx.save();
      ctx.strokeStyle = cor;
      ctx.globalAlpha = 0.28;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, y - 7);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = cor;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.font = 'bold 9.5px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ev.tipo, x, y + 0.5);
      ctx.restore();
    }
  }

  function tooltipEventosHtml(tk, dateKey) {
    if (!EV_STATE.pronto || !tk || !dateKey) return '';
    const hits = eventosDoAtivo(tk).filter((e) => e.d === dateKey);
    if (!hits.length) return '';
    ensureCss();
    return `<div class="bbg31-ev-tip">${hits.map((h) => `<div><span class="bbg31-ev-dot" style="background:${EV_CORES[h.tipo] || '#ffa028'}">${h.tipo}</span><b>${E(h.titulo)}</b>${h.detalhe ? ' · ' + E(h.detalhe) : ''}</div>`).join('')}</div>`;
  }

  root.DiarioTerminalEventosGrafico = Object.freeze({
    carregar: garantirDadosEventos,
    eventosDoAtivo,
    desenhar: desenharMarcadoresGip,
    tooltipHtml: tooltipEventosHtml
  });
})(typeof window !== 'undefined' ? window : globalThis);
