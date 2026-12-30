/* v1633 — Fichas completas dos ativos (Research > Rankings > detalhe).
 * Lê JSONs públicos gerados no GitHub Actions (nada no Supabase) e devolve HTML pronto para as sub-abas:
 *  · Ações B3 (fichas-completas-br.json): resultados trimestrais, proventos com data com, eventos societários,
 *    insiders e recompra executada (VLMO), debêntures, segmento B3 e pares do mesmo segmento.
 *  · Fundos que têm a ação (fundos-cvm.json, CVM CDA), que o app já coletava e a ficha não mostrava.
 *  · FIIs (fiis-cvm.json): dados oficiais do Informe Mensal e Trimestral da CVM e rendimentos da B3; corrige
 *    segmento, vacância, VP e DY que vinham errados do snapshot.
 *  · Ações dos EUA (eua-extras.json + sec-fundamentos.json): insiders, participações acima de 5%, short interest,
 *    recompra e pares do mesmo setor SIC.
 * Cada bloco mostra fonte e data; o que a fonte não traz não aparece. */
(function (root, fabrica) {
  const api = fabrica(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.DiarioFichasCompletas = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const ARQ = { br: 'fichas-completas-br.json', fii: 'fiis-cvm.json', eua: 'eua-extras.json', fundos: 'fundos-cvm.json', sec: 'sec-fundamentos.json' };
  const dados = {}, pend = {}, ouvintes = new Set();

  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const nf = (v, c = 2) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const pct = (v, c = 1) => (fin(v) ? nf(v, c) + '%' : '—');
  const sinal = (v, c = 1) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), c) + '%' : '—');
  const brl = (v, c = 2) => (fin(v) ? 'R$ ' + nf(v, c) : '—');
  const usd = (v, c = 2) => (fin(v) ? 'US$ ' + nf(v, c) : '—');
  /** Valor grande compacto: 1,2 bi / 350 mi / 12 mil. */
  const cmp = (v, moeda = 'R$ ') => {
    if (!fin(v)) return '—';
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e9) return s + moeda + nf(a / 1e9, 1) + ' bi';
    if (a >= 1e6) return s + moeda + nf(a / 1e6, 1) + ' mi';
    if (a >= 1e3) return s + moeda + nf(a / 1e3, 0) + ' mil';
    return s + moeda + nf(a, 0);
  };
  const data = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—');
  const mesAno = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})/); return m ? ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m[2] - 1] + '/' + m[1].slice(2) : '—'; };
  const triLbl = (fim) => { const m = String(fim || '').match(/^(\d{4})-(\d{2})/); return m ? Math.ceil(+m[2] / 3) + 'T' + m[1].slice(2) : '—'; };
  // v1674: data de Brasília (antes UTC: depois das 21h já virava o dia seguinte).
  const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const cor = (v) => (fin(v) ? (v > 0 ? 'ap-g' : v < 0 ? 'ap-r' : '') : '');
  const cls = (tk) => (String(tk || '').toUpperCase().match(/\d+$/) || [''])[0];
  const kv = (pares) => '<div class="ap-kv">' + pares.filter(Boolean).map(([k, v]) => '<div><span>' + E(k) + '</span><b>' + E(v) + '</b></div>').join('') + '</div>';
  const fonte = (txt, em) => '<p class="ap-mut fc-fonte">Fonte: ' + E(txt) + (em ? ' · ' + E(em) : '') + '</p>';
  const card = (titulo, corpo, extra = '') => '<section class="ap-card fc-card"' + extra + '><h3>' + titulo + '</h3>' + corpo + '</section>';
  const tabela = (cab, linhas, alinhar) => '<div class="ap-scroll"><table class="ap-t fc-t"><thead><tr>' + cab.map((c, i) => '<th' + (alinhar?.[i] ? ' class="ap-n"' : '') + '>' + E(c) + '</th>').join('') + '</tr></thead><tbody>' +
    linhas.map((l) => '<tr>' + l.map((c, i) => '<td' + (alinhar?.[i] ? ' class="ap-n"' : '') + '>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const mediana = (a) => { const x = a.filter(fin).sort((p, q) => p - q); if (!x.length) return null; const m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };

  /* ---------- carga ---------- */
  function carregar(k) {
    if (dados[k] !== undefined) return Promise.resolve(dados[k]);
    if (pend[k]) return pend[k];
    pend[k] = (async () => {
      let j = null;
      for (const u of [RAW + ARQ[k], 'dados-publicos/' + ARQ[k]]) {
        try { const r = await fetch(u, { cache: 'no-cache', credentials: 'omit', signal: AbortSignal.timeout(20000) }); if (r.ok) { j = await r.json(); break; } } catch { /* próxima */ }
      }
      dados[k] = j; pend[k] = null;
      ouvintes.forEach((f) => { try { f(k); } catch { /* ouvinte isolado */ } });
      return j;
    })();
    return pend[k];
  }
  /** Garante a carga dos arquivos e chama `aoCarregar` quando cada um chega (uma vez). */
  function preparar(chaves, aoCarregar) {
    const falta = chaves.filter((k) => dados[k] === undefined);
    if (falta.length && typeof aoCarregar === 'function') {
      const sair = quando((k) => { if (falta.includes(k)) { aoCarregar(k); if (falta.every((x) => dados[x] !== undefined)) sair(); } });
    }
    falta.forEach(carregar);
    return !falta.length;
  }
  function quando(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
  const carregandoHtml = (o) => '<p class="ap-mut fc-carregando">Carregando ' + E(o) + '…</p>';

  /* ---------- Ações B3 ---------- */
  function empresaBr(tk) { const x = dados.br; const c = x?.tickers?.[String(tk || '').toUpperCase()]; return c ? x.empresas?.[c] || null : null; }
  function segmento(tk) { return empresaBr(tk)?.seg || ''; }

  function htmlTrimestres(tk) {
    if (dados.br === undefined) return carregandoHtml('resultados trimestrais');
    const t = empresaBr(tk)?.tri; if (!t?.length) return '';
    const ls = t.slice(0, 12);
    const linhas = ls.map((q) => {
      const ml = fin(q.luc) && q.rec > 0 ? (q.luc / q.rec) * 100 : null, me = fin(q.ebit) && q.rec > 0 ? (q.ebit / q.rec) * 100 : null;
      const ano = t.find((y) => y.t === (+q.t.slice(0, 4) - 1) + q.t.slice(4));
      const yoy = ano && ano.rec > 0 && fin(q.rec) ? (q.rec / ano.rec - 1) * 100 : null;
      const dl = fin(q.div) ? q.div - (q.cx || 0) : null;
      return [triLbl(q.t) + (q.q4 ? ' <small class="ap-mut" title="4º trimestre = ano (DFP) menos 9 meses (ITR)">*</small>' : ''), cmp(q.rec), '<span class="' + cor(yoy) + '">' + sinal(yoy) + '</span>', cmp(q.ebit), pct(me), '<span class="' + cor(q.luc) + '">' + cmp(q.luc) + '</span>', pct(ml), cmp(dl)];
    });
    const max = Math.max(...ls.map((q) => Math.abs(q.rec || 0)), 1);
    const barras = ls.slice().reverse().map((q, i, a) => {
      const x = 8 + i * (304 / a.length), wv = 304 / a.length - 6, hr = (Math.abs(q.rec || 0) / max) * 70, hl = (Math.abs(q.luc || 0) / max) * 70;
      return '<rect x="' + x.toFixed(1) + '" y="' + (80 - hr).toFixed(1) + '" width="' + (wv / 2).toFixed(1) + '" height="' + hr.toFixed(1) + '" rx="2" class="fc-bar-rec"></rect>' +
        '<rect x="' + (x + wv / 2).toFixed(1) + '" y="' + (80 - hl).toFixed(1) + '" width="' + (wv / 2).toFixed(1) + '" height="' + hl.toFixed(1) + '" rx="2" class="' + ((q.luc || 0) < 0 ? 'fc-bar-neg' : 'fc-bar-luc') + '"></rect>' +
        '<text x="' + (x + wv / 2).toFixed(1) + '" y="94" text-anchor="middle" class="fc-bar-lbl">' + E(triLbl(q.t)) + '</text>';
    }).join('');
    const svg = '<svg class="fc-barras" viewBox="0 0 320 100" style="width:100%;max-width:760px;max-height:190px;margin:0 auto 12px;display:block" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Receita e lucro dos últimos trimestres"><title>Receita (barra clara) e lucro (barra âmbar) por trimestre</title>' + barras + '</svg>';
    return card('Resultados trimestrais', svg + tabela(['Trimestre', 'Receita', 'Receita vs ano anterior', 'EBIT', 'Margem EBIT', 'Lucro', 'Margem líquida', 'Dívida líquida'], linhas, [0, 1, 1, 1, 1, 1, 1, 1]) +
      '<p class="ap-mut">Trimestres isolados (3 meses). * 4º trimestre calculado: ano fechado (DFP) menos os 9 meses do ITR. Dívida líquida = empréstimos e debêntures menos caixa.</p>' + fonte('CVM ITR e DFP', 'gerado em ' + data(dados.br?.gerado_em)), ' data-fc="tri"');
  }

  /** Proventos da classe do ticker (B3). preco: para o DY dos últimos 12 meses. */
  function proventosBr(tk) {
    const e = empresaBr(tk); if (!e?.prov) return [];
    if (w.DiarioFiscal?.proventosCorrigidos) return w.DiarioFiscal.proventosCorrigidos(e.prov, String(tk).toUpperCase(), e.spl); // v1699: a mesma regra da ficha certificada; v1758: vj = na quantidade de ações de hoje
    const c = cls(tk);
    const daClasse = e.prov.filter((p) => !p.cl || p.cl === c);
    return daClasse.length ? daClasse : (c === '11' ? [] : e.prov.filter((p) => !p.cl));
  }
  /* v1652: preço único (DiarioDados.px) quando a tela não passa o preço; e o DY "de manchete" da ação é o mesmo do
   * Research e do Terminal: DiarioDados.multiplos(linha do Screener, preço único).dy. */
  function pxUnico1652(tk, mk, reserva) {
    try { const v = Number(w.DiarioDados?.px?.(tk, mk || 'BR', reserva > 0 ? reserva : null)); return v > 0 ? v : (reserva > 0 ? reserva : null); } catch { return reserva > 0 ? reserva : null; }
  }
  function dyUnico1652(tk, px) {
    try {
      const D = w.DiarioDados; if (!D?.multiplos) return null;
      const r = w.DiarioAnalisesPlus?.rowsMap?.()?.get?.(String(tk || '').toUpperCase()); if (!r) return null;
      const p0 = Number(r.raw?.preco_referencia), dy0 = r._base1651 ? r._base1651.dy : (r.raw?.dividend_yield ?? r.dy);
      if (!(p0 > 0) || dy0 == null) return null;
      const m = D.multiplos({ preco_base1652: p0, dividend_yield: dy0 }, px > 0 ? px : p0);
      return m && fin(m.dy) ? m.dy : null;
    } catch { return null; }
  }
  function htmlProventos(tk, preco) {
    if (dados.br === undefined) return carregandoHtml('proventos');
    preco = preco > 0 ? preco : pxUnico1652(tk, 'BR', null); // v1652
    const e = empresaBr(tk); const ps = proventosBr(tk);
    const blocos = [];
    if (ps.length) {
      const h = hoje(), umAno = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      const ult12 = ps.filter((p) => (p.com || p.ap || '') >= umAno && (p.com || '') <= h);
      const soma = ult12.reduce((s, p) => s + (p.vj ?? p.v), 0), dy = preco > 0 ? (soma / preco) * 100 : null;
      const jcp = ult12.filter((p) => p.tipo === 'JCP').reduce((s, p) => s + (p.vj ?? p.v), 0);
      const futuros = ps.filter((p) => (p.pag || '') > h || (p.com || '') >= h);
      const lin = ps.slice(0, 16).map((p) => [E(p.tipo) + ((p.pag || '') > h ? ' <span class="ap-tag st-ativa">A pagar</span>' : (p.pag || '') === h ? ' <span class="ap-tag st-ok">Pago hoje</span>' : '') /* v1674: no dia do pagamento já é pago */, data(p.com), p.pag ? data(p.pag) : 'a definir', 'R$ ' + nf(p.v, 4), E(p.ref || '')]);
      blocos.push(card('Proventos · ' + E(tk),
        // v1652: "DY" = o mesmo número do Research/Terminal; a soma dos proventos da B3 ÷ preço fica com o nome do que é.
        kv([['Soma em 12 meses (por ação)', brl(soma, 4)], ...(dyUnico1652(tk, preco) != null ? [['DY (o mesmo do Research)', pct(dyUnico1652(tk, preco), 2)]] : []), ['Proventos 12 meses ÷ preço', dy != null ? pct(dy, 2) : '—'], ['Parte em JCP (12 meses)', soma > 0 ? pct((jcp / soma) * 100, 0) : '—'], ['Anunciados a pagar', String(futuros.length)]]) +
        tabela(['Tipo', 'Data com', 'Pagamento', 'Valor por ação', 'Referência'], lin, [0, 0, 0, 1, 0]) +
        '<p class="ap-mut">Quem tem a ação no fim do pregão da data com recebe. JCP tem 17,5% de IR retido na fonte desde 2026 (antes, 15%); dividendo só paga 10% quando passa de R$ 50 mil no mês, da mesma empresa.</p>' + fonte('B3 Empresas Listadas', 'gerado em ' + data(dados.br?.gerado_em)), ' data-fc="prov"'));
    }
    /* v1754: a B3 repete a linha para cada papel, e o "fator" de desdobramento e bonificação é o percentual de ações novas (100 = dobrou). */
    const NEV = { DESDOBRAMENTO: 'Desdobramento', GRUPAMENTO: 'Grupamento', BONIFICACAO: 'Bonificação', 'RESG TOTAL RV': 'Resgate de ações', INCORPORACAO: 'Incorporação', 'CIS RED CAP': 'Cisão', 'CIS RED CAP QTD': 'Cisão', 'REST CAP ACOES': 'Restituição de capital em ações', 'REST CAP C/ RED': 'Restituição de capital' }, vistos = new Set(), clT = cls(tk);
    const spl = (e?.spl || []).filter((s) => !s.cl || s.cl === clT).filter((s) => { const k = [s.tipo, s.com, s.f].join('|'); if (vistos.has(k)) return false; vistos.add(k); return true; });
    const efeito = (s) => (!fin(s.f) ? '—' : s.tipo === 'GRUPAMENTO' ? '1 para ' + nf(1 / s.f, 0) : /DESDOB|BONIF/.test(s.tipo) ? '+' + nf(s.f, s.f % 1 ? 2 : 0) + '% de ações' : nf(s.f, 2) + '%');
    const ev = [...spl.map((s) => [E(NEV[s.tipo] || s.tipo), data(s.com || s.ap), efeito(s)]), ...(e?.sub || []).map((s) => ['Subscrição' + (fin(s.preco) ? ' a ' + brl(s.preco) : ''), data(s.com || s.ap), fin(s.pct) ? pct(s.pct, 2) : '—'])];
    if (ev.length) blocos.push(card('Eventos em ações e subscrições', tabela(['Evento', 'Data com', 'Efeito'], ev, [0, 0, 1]) + '<p class="ap-mut">Desdobramento e grupamento mudam a quantidade de ações, não o valor da empresa. +100% = cada ação virou duas; 1 para 10 = dez viraram uma.</p>' + fonte('B3 Empresas Listadas'), ' data-fc="spl"'));
    return blocos.join('');
  }

  const TIPO_CLASSE = { Recompra: 'st-ativa', 'Cancelamento de ações': 'st-ativa', Proventos: '', Desdobramento: '', Grupamento: '', Bonificação: '', Subscrição: 'st-invalidada' };
  function htmlEventos(tk) {
    if (w?.document && w.DiarioFichaEmpresa?.htmlLinhaTempo) return ''; /* v1817: os eventos entram na Linha do tempo da aba Empresa */
    if (dados.br === undefined) return carregandoHtml('eventos da empresa');
    const ev = empresaBr(tk)?.ev; if (!ev?.length) return '';
    const lin = ev.slice(0, 15).map((x) => [data(x.d), '<span class="ap-tag ' + (TIPO_CLASSE[x.tipo] || '') + '">' + E(x.tipo) + '</span>', E(x.txt || x.cat || ''), x.link ? '<a class="ap-link" href="' + E(x.link) + '" target="_blank" rel="noopener">Documento ↗</a>' : '']);
    return card('Eventos da empresa (12 meses)', tabela(['Data', 'Evento', 'Assunto', 'Link'], lin) + fonte('CVM IPE (fatos relevantes, comunicados e avisos)', 'gerado em ' + data(dados.br?.gerado_em)), ' data-fc="ev"');
  }

  const GRUPO = { dir: 'Diretoria', cons: 'Conselho de administração', ctrl: 'Controlador', fisc: 'Conselho fiscal', cia: 'A própria empresa (tesouraria)', out: 'Outros' };
  function htmlInsidersBr(tk) {
    if (dados.br === undefined) return carregandoHtml('negociações de insiders');
    const ins = empresaBr(tk)?.ins; if (!ins?.length) return '';
    const lin = ins.slice(0, 12).map((m) => {
      const liq = (m.c || 0) - (m.v || 0);
      const grupos = Object.entries(m.g || {}).map(([g, x]) => E(GRUPO[g] || g) + ': ' + ((x.c ? 'compra ' + cmp(x.c) : '') + (x.c && x.v ? ', ' : '') + (x.v ? 'venda ' + cmp(x.v) : ''))).join('<br>');
      return [mesAno(m.m), cmp(m.c || 0), cmp(m.v || 0), '<span class="' + cor(liq) + '">' + (liq > 0 ? '+' : '') + cmp(liq) + '</span>', '<small>' + grupos + '</small>'];
    });
    const recompra = ins.reduce((s, m) => s + (m.g?.cia?.c || 0), 0);
    return card('Insiders e recompra executada (CVM 44)',
      (recompra > 0 ? kv([['Recompra executada pela empresa (12 meses)', cmp(recompra)]]) : '') +
      tabela(['Mês', 'Compras', 'Vendas', 'Líquido', 'Quem'], lin, [0, 1, 1, 1, 0]) +
      '<p class="ap-mut">Compras e vendas declaradas mês a mês por diretores, conselho, controlador e pela própria empresa. Não inclui ações recebidas como remuneração.</p>' + fonte('CVM VLMO (Resolução 44)', 'gerado em ' + data(dados.br?.gerado_em)), ' data-fc="ins"');
  }
  /** Formato do cache antigo de insiders (último mês com movimento) para a ficha não ficar em "aguardando". */
  function insidersCache() {
    const x = dados.br; if (!x?.empresas) return null;
    const porTicker = {}; let mes = '';
    for (const [tk, c] of Object.entries(x.tickers || {})) {
      const m = x.empresas[c]?.ins?.[0]; if (!m) continue;
      if (m.m > mes) mes = m.m;
      porTicker[tk] = { ticker: tk, mes: m.m, compras: m.c || 0, vendas: m.v || 0, liquido: (m.c || 0) - (m.v || 0), cargos: Object.keys(m.g || {}).map((g) => GRUPO[g] || g) };
    }
    return { mes, porTicker, atualizadoEm: Date.parse(x.gerado_em) || Date.now(), fonte: 'CVM VLMO (JSON público)' };
  }

  function htmlDebentures(tk) {
    if (dados.br === undefined) return '';
    const db = empresaBr(tk)?.deb; if (!db?.length) return '';
    const porAno = {}; for (const x of db) if (x.venc && x.valor) porAno[x.venc.slice(0, 4)] = (porAno[x.venc.slice(0, 4)] || 0) + x.valor;
    const anos = Object.keys(porAno).sort();
    const lin = db.slice(0, 15).map((x) => [x.venc ? data(x.venc) : '—', cmp(x.valor), E(x.idx || '—'), E(x.serie || x.esp || ''), x.em ? data(x.em) : '—']);
    return card('Debêntures em circulação', (anos.length ? kv(anos.slice(0, 8).map((a) => ['Vence em ' + a, cmp(porAno[a])])) : '') +
      tabela(['Vencimento', 'Valor emitido', 'Remuneração', 'Série', 'Registro'], lin, [0, 1, 0, 0, 0]) +
      '<p class="ap-mut">Valor na emissão (não desconta amortizações já pagas). Rating de crédito não tem fonte pública gratuita e fica fora.</p>' + fonte('CVM Ofertas Públicas'), ' data-fc="deb"');
  }

  function htmlFundos(tk) {
    if (dados.fundos === undefined) return carregandoHtml('fundos que têm a ação');
    const b = dados.fundos; const a = b?.ativos?.[String(tk || '').toUpperCase()]; if (!a) return '';
    const meses = b.meses || [];
    const lin = (a.f || []).map((f) => [E(f.n), ...(f.p || []).map((p) => pct(p, 2)), '<span class="' + cor(f.d) + '">' + (f.d > 0 ? '+' : '') + nf(f.d, 2) + ' p.p.</span>']);
    return card('Fundos que têm a ação (CVM)',
      kv([['Fundos com a ação (' + (meses.at(-1) || '') + ')', String(a.nf) + (fin(a.dnf) ? ' (' + (a.dnf > 0 ? '+' : '') + a.dnf + ' em ' + meses.length + ' meses)' : '')], ['Valor nas carteiras', 'R$ ' + nf(a.vm, 1) + ' mi' + (fin(a.dvm) ? ' (' + sinal(a.dvm) + ')' : '')]]) +
      (lin.length ? tabela(['Fundo', ...meses, 'Mudança'], lin, [0, ...meses.map(() => 1), 1]) + '<p class="ap-mut">Peso da ação no patrimônio de cada fundo. Fundos com PL a partir de R$ 50 mi; a CVM libera a carteira com 3 meses de atraso.</p>' : '') +
      fonte(b.fonte || 'CVM CDA', 'gerado em ' + data(b.gerado_em)), ' data-fc="fundos"');
  }

  /** Pares do mesmo segmento B3. rows: linhas do Screener (ticker, pl, pvp, roe, dy, margem_liquida). */
  function htmlParesSegmento(tk, rows) {
    if (dados.br === undefined) return carregandoHtml('pares do segmento');
    const seg = segmento(tk); if (!seg || !Array.isArray(rows)) return '';
    const pares = rows.filter((r) => segmento(r.ticker) === seg);
    if (pares.length < 2) return card('Segmento B3', '<p>' + E(seg) + '</p><p class="ap-mut">Nenhuma outra empresa do mesmo segmento está nos Rankings.</p>' + fonte('B3 Empresas Listadas'), ' data-fc="seg"');
    const M = [['P/L', 'pl', 'x'], ['P/VP', 'pvp', 'x'], ['ROE', 'roe', '%'], ['DY', 'dy', '%'], ['Margem líquida', 'margem_liquida', '%']];
    const f = (v, u) => (fin(v) ? (u === 'x' ? nf(v, 1) + 'x' : pct(v)) : '—');
    const lin = pares.sort((a, b) => (b.cap || 0) - (a.cap || 0)).slice(0, 12).map((r) => [(r.ticker === tk ? '<b>' + E(r.ticker) + '</b>' : '<button type="button" class="ap-link" data-ap-ativo="' + E(r.ticker) + '">' + E(r.ticker) + '</button>'), ...M.map(([, k, u]) => f(r[k], u))]);
    lin.push(['<b>Mediana</b>', ...M.map(([, k, u]) => '<b>' + f(mediana(pares.map((r) => r[k])), u) + '</b>')]);
    return card('Pares do mesmo segmento · ' + E(seg.split(' / ').pop()), '<p class="ap-mut">' + E(seg) + '</p>' + tabela(['Ação', ...M.map((m) => m[0])], lin, [0, 1, 1, 1, 1, 1]) + fonte('Segmento: B3 Empresas Listadas · números: Rankings'), ' data-fc="seg"');
  }

  /** Tudo da empresa B3 para a sub-aba Empresa. */
  function htmlEmpresaBr(tk) { return htmlFundos(tk) + htmlInsidersBr(tk) + htmlEventos(tk) + htmlDebentures(tk); }

  /* ---------- FIIs ---------- */
  function fundoFii(tk) { return dados.fii?.fundos?.[String(tk || '').toUpperCase()] || null; }
  /** Rendimentos dos últimos 12 meses, ajustados por desdobramento/grupamento posterior. */
  function rend12(f) {
    if (!f?.rend?.length) return null;
    const lim = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), h = hoje();
    const ls = f.rend.filter((r) => (r.com || r.pag || '') >= lim && (r.com || r.pag || '') <= h);
    if (!ls.length) return null;
    let soma = 0, ult = 0; const comUlt = ls.reduce((a, r) => ((r.com || r.pag) > a ? r.com || r.pag : a), '');
    for (const r of ls) {
      let fator = 1;
      for (const s of f.spl || []) if (fin(s.f) && s.f > 0 && s.com && s.com > (r.com || '')) fator *= /grupa/i.test(s.tipo) ? s.f : 1 / s.f;
      soma += r.v * fator; if ((r.com || r.pag) === comUlt) ult += r.v * fator;
    }
    return { soma, n: ls.length, ult, ultCom: comUlt };
  }
  const generico = (seg) => /^(multicategoria|outros|nao se aplica|hibrido)?$/.test(String(seg || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim());
  /** Segmento coerente com o que o fundo tem: o declarado à CVM só vale se bate com a composição da carteira. */
  function segmentoFii(f) {
    const t = f?.comp?.tipo, seg = f?.seg || '';
    if (t === 'Papel') return 'Recebíveis (CRI)';
    if (t === 'FOF') return 'Fundo de fundos';
    if (t === 'Híbrido') return generico(seg) || /titulos|receb/i.test(seg) ? 'Híbrido' : 'Híbrido · ' + seg;
    if (t === 'Tijolo') return generico(seg) || /titulos|receb/i.test(seg) ? 'Tijolo diversificado' : seg;
    return generico(seg) ? '' : seg;
  }
  /** Linha de FII com tipo, segmento, vacância, VP, P/VP e DY oficiais quando a CVM/B3 trazem. preco: cotação atual (Profit primeiro). */
  function ajustarFii(row, preco) {
    const f = fundoFii(row?.ticker); const px = preco > 0 ? preco : pxUnico1652(row?.ticker, 'BR', row?.cotacao); // v1652: preço único na falta do preço da tela
    if (!f) return px !== row?.cotacao ? { ...row, cotacao: px } : row;
    const out = { ...row, cotacao: px, fonteCvm: true, seg_cvm: f.seg || '' };
    if (f.comp?.tipo) { out.tipo = f.comp.tipo; out.comp = f.comp; }
    const seg = segmentoFii(f); if (seg) out.segmento = seg;
    const m = f.meses?.[0];
    if (m?.vp > 0) { out.vp_cota = m.vp; out.vp_ref = m.m; if (px > 0) out.p_vp = px / m.vp; }
    if (f.tri?.vac != null) { out.vacancia = f.tri.vac; out.vac_ref = f.tri.ref; } else if (out.tipo === 'Tijolo' && row?.vacancia > 60 && m?.dy > 0.4) { out.vacancia = null; out.vac_duvida = row.vacancia; } // vacância de 60%+ não bate com um fundo que distribui renda normal; a CVM não publica mais vacância (CVM 175)
    const r = rend12(f);
    if (r && px > 0) { out.dy = (r.soma / px) * 100; out.rend12 = r.soma; out.rendUlt = r.ult; out.rendUltCom = r.ultCom; }
    if (m?.cot) out.cotistas = m.cot;
    return out;
  }
  function htmlFii(tk, aba, ctx = {}) {
    if (dados.fii === undefined) return carregandoHtml('dados oficiais do fundo');
    const f = fundoFii(tk); if (!f) return '';
    const m = f.meses?.[0] || {}, px = ctx.preco > 0 ? ctx.preco : pxUnico1652(tk, 'BR', null); // v1652: preço único
    if (aba === 'empresa') {
      const tri = f.tri || {}, c = f.comp || {};
      const imv = (tri.imoveis || []).map((i) => [E(i.nome || '—'), fin(i.area) ? nf(i.area, 0) + ' m²' : '—', pct(i.pinv), pct(i.vac), pct(i.inad), pct(i.rec)]);
      const atv = (tri.ativos || []).map((a) => [E(a.nome), E(a.tipo || ''), a.venc ? data(a.venc) : '—', cmp(a.valor)]);
      const setores = (tri.setores || []).map((x) => [E(x.setor), pct(x.pct)]);
      const segUso = segmentoFii(f);
      return card('Fundo · dados oficiais (CVM)', kv([
        ['Tipo pela carteira', c.tipo || '—'], ['Segmento', segUso || '—'], ['Segmento declarado à CVM', f.seg || '—'], ['Mandato', f.mand || '—'], ['Gestão', f.gest || '—'], ['Administrador', f.adm || '—'], ['Público', f.pub || '—'],
        ['Patrimônio líquido', cmp(m.pl)], ['VP por cota (' + mesAno(m.m) + ')', brl(m.vp)], ['Cotistas', fin(m.cot) ? nf(m.cot, 0) : '—'], ['Taxa de administração no mês', fin(m.tx) ? pct(m.tx, 3) : '—'],
        ...(tri.vac != null ? [['Vacância (' + triLbl(tri.ref) + ')', pct(tri.vac)]] : []), ...(tri.inad != null ? [['Inadimplência', pct(tri.inad)]] : []),
      ]) + (c.tipo ? '<p class="ap-mut">Carteira (' + mesAno(c.ref) + '): imóveis ' + pct(c.imovel, 0) + ', recebíveis (CRI e outros) ' + pct(c.papel, 0) + ', cotas de FII ' + pct(c.fii, 0) + ', caixa e renda fixa ' + pct(c.liquidez, 0) + '. O segmento declarado à CVM pode ser genérico; o tipo sai do que o fundo tem.</p>' : '') +
        fonte('CVM Informe Mensal e Trimestral', 'gerado em ' + data(dados.fii?.gerado_em)), ' data-fc="fii-cad"') +
        (imv.length ? card('Imóveis (' + triLbl(tri.ref) + ')', tabela(['Imóvel', 'Área', '% do investido', 'Vacância', 'Inadimplência', '% da receita'], imv, [0, 1, 1, 1, 1, 1]) + fonte('CVM Informe Trimestral'), ' data-fc="fii-imv"') : '') +
        (setores.length ? card('Inquilinos por setor', tabela(['Setor', '% da receita'], setores, [0, 1]) + fonte('CVM Informe Trimestral'), ' data-fc="fii-inq"') : '') +
        (atv.length ? card('Maiores ativos financeiros (CRIs e outros)', tabela(['Ativo', 'Tipo', 'Vencimento', 'Valor'], atv, [0, 0, 0, 1]) + fonte('CVM Informe Trimestral'), ' data-fc="fii-atv"') : '');
    }
    if (aba === 'div') {
      const r = rend12(f);
      const lin = (f.rend || []).slice(0, 13).map((x) => [data(x.com), x.pag ? data(x.pag) : 'a definir', 'R$ ' + nf(x.v, 4), px > 0 ? pct((x.v / px) * 100, 2) : '—', E(x.ref || '')]);
      const hist = (f.meses || []).slice(0, 13).map((x) => [mesAno(x.m), brl(x.vp), pct(x.dy, 2), pct(x.rent, 2), fin(x.cot) ? nf(x.cot, 0) : '—']);
      return (lin.length ? card('Rendimentos por cota (B3)', kv([['Soma em 12 meses', r ? brl(r.soma, 4) : '—'], ['DY 12 meses na cotação atual', r && px > 0 ? pct((r.soma / px) * 100, 2) : '—'], ['Média por mês', r ? brl(r.soma / Math.max(1, r.n), 4) : '—']]) +
        tabela(['Data com', 'Pagamento', 'Por cota', 'Na cotação atual', 'Referência'], lin, [0, 0, 1, 1, 0]) + '<p class="ap-mut">Rendimento de FII é isento de IR para pessoa física nas regras atuais. Valores ajustados quando há desdobramento ou grupamento depois da data com.</p>' + fonte('B3 Fundos Listados', 'gerado em ' + data(dados.fii?.gerado_em)), ' data-fc="fii-rend"') : '') +
        (hist.length ? card('Mês a mês no informe da CVM', tabela(['Mês', 'VP por cota', 'DY do mês', 'Rentabilidade', 'Cotistas'], hist, [0, 1, 1, 1, 1]) + fonte('CVM Informe Mensal'), ' data-fc="fii-mes"') : '');
    }
    return '';
  }

  /* ---------- Ações dos EUA ---------- */
  function extrasUs(tk) { return dados.eua?.tickers?.[String(tk || '').toUpperCase()] || null; }
  function secUs(tk) { return dados.sec?.tickers?.[String(tk || '').toUpperCase()] || null; }
  function sicUs(tk) { return secUs(tk)?.sic_descricao || ''; }
  const COD = { P: 'Compra', S: 'Venda' };
  function htmlUs(tk, aba, ctx = {}) {
    if (dados.eua === undefined || dados.sec === undefined) return carregandoHtml('dados da SEC e da FINRA');
    const x = extrasUs(tk) || {}, s = secUs(tk) || {};
    const blocos = [];
    if (aba === 'raiox') {
      if (x.ins?.ult?.length) {
        const i = x.ins;
        blocos.push(card('Insiders (SEC Form 4)', kv([['Compras a mercado', usd(i.compras, 0).replace('US$ ', 'US$ ')], ['Vendas a mercado', usd(i.vendas, 0)], ['Compradores / vendedores', (i.compradores || 0) + ' / ' + (i.vendedores || 0)], ['Período', data(i.de) + ' a ' + data(i.ate)]]) +
          tabela(['Data', 'Quem', 'Cargo', 'Operação', 'Ações', 'Preço', 'Total'], i.ult.map((t) => [data(t.d), E(t.nome || '—'), E(t.cargo || ''), '<span class="' + (t.cod === 'P' ? 'ap-g' : 'ap-r') + '">' + COD[t.cod] + '</span>', nf(t.q, 0), usd(t.p), cmp(t.usd, 'US$ ')]), [0, 0, 0, 0, 1, 1, 1]) +
          '<p class="ap-mut">Só compras (P) e vendas (S) a mercado; prêmios em ações e exercícios de opção ficam fora.</p>' + fonte('SEC Insider Transactions Data Sets', i.base || ''), ' data-fc="us-ins"'));
      }
      if (x.g5?.length) blocos.push(card('Participações acima de 5% (13D/13G)', tabela(['Acionista', '% da classe', 'Ações', 'Declarado em', 'Tipo'], x.g5.map((g) => [E(g.nome), pct(g.pct, 2), fin(g.acoes) ? nf(g.acoes, 0) : '—', data(g.d), E(g.form)]), [0, 1, 1, 0, 0]) +
        '<p class="ap-mut">13G = investidor passivo; 13D = quem pode influenciar a gestão. A última declaração de cada acionista nos últimos 2 anos.</p>' + fonte('SEC EDGAR'), ' data-fc="us-g5"'));
      if (x.si) {
        const v = x.si.ant > 0 ? (x.si.pos / x.si.ant - 1) * 100 : null;
        blocos.push(card('Short interest (FINRA)', kv([['Ações vendidas a descoberto', fin(x.si.pos) ? nf(x.si.pos, 0) : '—'], ['% das ações em circulação', pct(x.si.pct, 2)], ['Dias para zerar', fin(x.si.dias) ? nf(x.si.dias, 1) : '—'], ['Variação na quinzena', sinal(v)], ['Data de liquidação', data(x.si.data)]]) +
          '<p class="ap-mut">Dias para zerar = posição vendida ÷ volume médio diário. Publicado a cada 15 dias.</p>' + fonte('FINRA consolidated short interest'), ' data-fc="us-si"'));
      }
      if (fin(s.recompra_usd) || fin(s.buyback_yield)) {
        blocos.push(card('Recompra e retorno ao acionista (último ano fiscal)', kv([['Recompra', cmp(s.recompra_usd, 'US$ ')], ['Emissão de ações', cmp(s.emissao_usd, 'US$ ')], ['Dividendos pagos', cmp(s.dividendos_pagos_usd, 'US$ ')], ['Buyback yield', pct(s.buyback_yield, 2)], ['Total shareholder yield', pct(s.total_shareholder_yield, 2)], ['Remuneração em ações / receita', pct(s.stock_based_compensation, 2)]]) +
          fonte('SEC companyfacts (10-K)', 'gerado em ' + data(dados.sec?.gerado_em)), ' data-fc="us-buy"'));
      }
      const sic = sicUs(tk);
      if (sic && Array.isArray(ctx.rows)) {
        const pares = ctx.rows.filter((r) => sicUs(r.ticker) === sic);
        if (pares.length >= 2) {
          const M = [['P/L', ['pl', 'pe', 'forward_pe'], 'x'], ['EV/EBITDA', ['ev_ebitda'], 'x'], ['ROE', ['roe'], '%'], ['Margem líquida', ['margem_liquida'], '%'], ['Cresc. receita', ['revenue_growth_yoy'], '%']];
          const g = (r, ks) => { for (const k of [].concat(ks)) { const v = fin(r[k]) ? r[k] : fin(Number(r[k])) && r[k] !== null && r[k] !== '' ? Number(r[k]) : fin(r.raw?.[k]) ? r.raw[k] : null; if (v != null) return v; } return null; };
          const f = (v, u) => (fin(v) ? (u === 'x' ? nf(v, 1) + 'x' : pct(v)) : '—');
          const lin = pares.sort((a, b) => (g(b, 'market_cap_usd') || b.cap || 0) - (g(a, 'market_cap_usd') || a.cap || 0)).slice(0, 12).map((r) => [(r.ticker === tk ? '<b>' + E(r.ticker) + '</b>' : '<button type="button" class="ap-link" data-ap-usabrir="' + E(r.ticker) + '">' + E(r.ticker) + '</button>'), ...M.map(([, k, u]) => f(g(r, k), u))]);
          lin.push(['<b>Mediana</b>', ...M.map(([, k, u]) => '<b>' + f(mediana(pares.map((r) => g(r, k))), u) + '</b>')]);
          blocos.push(card('Pares do mesmo setor (SIC) · ' + E(sic), tabela(['Ação', ...M.map((m) => m[0])], lin, [0, 1, 1, 1, 1, 1]) + fonte('Setor: SEC (código SIC) · números: Rankings EUA'), ' data-fc="us-sic"'));
        }
      }
    }
    return blocos.join('');
  }

  return { carregar, preparar, quando, dados, empresaBr, segmento, htmlTrimestres, htmlProventos, proventosBr, htmlEventos, htmlInsidersBr, insidersCache, htmlDebentures, htmlFundos, htmlParesSegmento, htmlEmpresaBr, fundoFii, ajustarFii, segmentoFii, rend12, htmlFii, htmlUs, sicUs, extrasUs };
});
