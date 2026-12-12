/* v1510 — Métricas fundamentais das ações dos EUA na ficha do Research.
 * Lê /v1/metricas-eua (worker diario-trader): SEC EDGAR, Finnhub e TradingView, cada número com fonte e data.
 * Sem Supabase: cache local de 12 h no aparelho. Nenhum número aparece sem fonte.
 */
(function (root, fabrica) {
  const api = fabrica(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.DiarioMetricasEua = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1510;
  const URL_BASE = 'https://diario-trader.lucianosilva43567.workers.dev/v1/metricas-eua?ticker=';
  const K_CACHE = 'diario-metricas-eua-v1510:';
  const TTL = 12 * 36e5;
  const GRUPOS = [['balanco', 'Balanço oficial (SEC)'], ['valuation', 'Preço e múltiplos'], ['rentabilidade', 'Rentabilidade e margens'], ['crescimento', 'Crescimento'],
    ['solidez', 'Solidez e risco de balanço'], ['eficiencia', 'Eficiência e qualidade do lucro'], ['dividendos', 'Dividendos'], ['por_acao', 'Por ação'], ['preco', 'Preço, risco e volume']];
  const FONTE = { sec: 'SEC', finnhub: 'Finnhub', tradingview: 'TradingView' };
  const PERIODO = {
    ano_fiscal: 'Ano fiscal', ttm: '12 meses', trimestre: 'Último trimestre', atual: 'Atual', '3a': '3 anos, ao ano', '5a': '5 anos',
    '52s': '52 semanas', '26s': '26 semanas', '13s': '13 semanas', ano: 'Desde janeiro', '10d': '10 dias', '3m': '3 meses',
  };
  const estado = new Map(); // ticker -> {carregando, dado, erro, avisos:Set}
  const abertos = new Set();

  const E = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, casas) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v);
  const dataBr = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4) : '');
  const limpar = (tk) => String(tk || '').trim().toUpperCase().replace(/^(?:NASDAQ|NYSE|AMEX):/, '');
  const moedaRotulo = (m) => (!m || m === 'USD' ? 'US$ ' : m + ' ');

  function grande(v, prefixo) {
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e12) return s + prefixo + nf(a / 1e12, 2) + ' tri';
    if (a >= 1e9) return s + prefixo + nf(a / 1e9, 2) + ' bi';
    if (a >= 1e6) return s + prefixo + nf(a / 1e6, 1) + ' mi';
    if (a >= 1e3) return s + prefixo + nf(a / 1e3, 1) + ' mil';
    return s + prefixo + nf(a, 2);
  }

  /** Valor formatado de uma métrica. Unidades: %, x, moeda, milhoes, usd, milhoes_acoes, pontos. */
  function formatar(m) {
    const v = m && m.valor;
    if (typeof v !== 'number' || !Number.isFinite(v)) return '';
    const neg = (t) => (v < 0 ? '−' + t.replace(/^-/, '') : t);
    switch (m.unidade) {
      case '%': return neg(nf(Math.abs(v), Math.abs(v) >= 100 ? 0 : 1)) + '%';
      case 'x': return neg(nf(Math.abs(v), Math.abs(v) >= 100 ? 0 : 2)) + 'x';
      case 'moeda': return grande(v, moedaRotulo(m.moeda));
      case 'milhoes': return grande(v * 1e6, 'US$ ');
      case 'usd': return Math.abs(v) >= 1e4 ? grande(v, 'US$ ') : neg('US$ ' + nf(Math.abs(v), 2));
      case 'milhoes_acoes': return nf(v, v >= 100 ? 0 : 1) + ' mi ações';
      case 'pontos':
        if (m.id === 'piotroski') return nf(v, 0) + ' de 9';
        return nf(v, 2);
      default: return nf(v, 2);
    }
  }

  function rotuloPeriodo(m) {
    const p = PERIODO[m.periodo] || '';
    if (m.periodo === 'ano_fiscal' && m.data) return 'Ano fiscal até ' + dataBr(m.data);
    if (m.periodo === '5a' && /^cresc/.test(m.id)) return '5 anos, ao ano';
    if (m.periodo === '5a') return 'Média de 5 anos';
    return p;
  }

  /** "Fonte · data" de uma métrica. A data é a do balanço quando a fonte informa, senão a da consulta. */
  function rotuloFonte(m, fontes) {
    const nome = FONTE[m.fonte] || m.fonte;
    if (m.fonte === 'sec') {
      const f = (fontes && fontes.sec) || {};
      return nome + ' · ' + (f.form || 'balanço anual') + (f.arquivado_em ? ', arquivado em ' + dataBr(f.arquivado_em) : '');
    }
    if (m.data && m.periodo !== 'ano_fiscal') return nome + ' · balanço de ' + dataBr(m.data);
    return nome + ' · consultado em ' + dataBr(m.consultado);
  }

  function linhaConferencia(m) {
    const c = (m.conferencia || []).filter((x) => typeof x.valor === 'number');
    if (!c.length) return '';
    const partes = c.map((x) => (FONTE[x.fonte] || x.fonte) + ' ' + formatar({ ...m, valor: x.valor }));
    return m.divergente
      ? '<span class="me-div">Fontes diferem: ' + E(partes.join(', ')) + '</span>'
      : '<span class="me-ok">Confere com ' + E(partes.join(', ')) + '</span>';
  }

  function linha(m, fontes) {
    const valor = formatar(m);
    const nota = [];
    if (m.id === 'altman_z' && m.zona) nota.push('Zona ' + m.zona);
    if (m.quando) nota.push('em ' + dataBr(m.quando));
    if (m.nota) nota.push(m.nota);
    if (!valor) {
      if (!m.nota) return '';
      return '<li class="me-li me-sem"><div class="me-l1"><span class="me-nome">' + E(m.nome) + '</span><b class="me-val">—</b></div>' +
        '<div class="me-l2">' + E(rotuloFonte(m, fontes)) + ' · ' + E(m.nota) + '</div></li>';
    }
    let crit = '';
    if (m.id === 'piotroski' && Array.isArray(m.criterios) && m.criterios.length) {
      crit = '<ul class="me-crit">' + m.criterios.map((c) => '<li>' + (c.ponto === 1 ? 'Sim' : c.ponto === 0 ? 'Não' : '—') + ': ' + E(c.nome) + '</li>').join('') + '</ul>';
    }
    return '<li class="me-li"><div class="me-l1"><span class="me-nome">' + E(m.nome) + ' <small>' + E(rotuloPeriodo(m)) + '</small></span><b class="me-val">' + E(valor) + '</b></div>' +
      '<div class="me-l2">' + E(rotuloFonte(m, fontes)) + (nota.length ? ' · ' + E(nota.join(' · ')) : '') + '</div>' +
      (m.conferencia && m.conferencia.length ? '<div class="me-l3">' + linhaConferencia(m) + '</div>' : '') + crit + '</li>';
  }

  function cabecalhoFontes(dado) {
    const f = dado.fontes || {};
    const itens = [];
    if (f.sec && f.sec.ok) {
      const txt = 'SEC ' + (f.sec.form || '') + ' do ano até ' + dataBr(f.sec.periodo_fim);
      itens.push(f.sec.url ? '<a href="' + E(f.sec.url) + '" target="_blank" rel="noopener">' + E(txt) + ' ↗</a>' : E(txt));
    } else itens.push('SEC sem resposta');
    itens.push(f.finnhub && f.finnhub.ok ? 'Finnhub ' + E(dataBr(f.finnhub.consultado_em)) : 'Finnhub sem resposta');
    itens.push(f.tradingview && f.tradingview.ok ? 'TradingView ' + E(dataBr(f.tradingview.consultado_em)) : 'TradingView sem resposta');
    return itens.join(' · ');
  }

  /** HTML da seção. Sempre desenha os 9 grupos para a altura não mudar quando os dados chegam. */
  function htmlSecao(tk, s) {
    const dado = s && s.dado;
    const grupos = new Map(((dado && dado.grupos) || []).map((g) => [g.id, g]));
    const sub = dado ? cabecalhoFontes(dado) : s && s.erro ? 'Não consegui ler as fontes agora. Tento de novo na próxima abertura.' : 'Buscando na SEC, no Finnhub e no TradingView…';
    let h = '<section class="ap-card me-card" data-me-tk="' + E(tk) + '" aria-busy="' + (dado || (s && s.erro) ? 'false' : 'true') + '">' +
      '<header class="ap-amp-hd"><h3>Métricas de três fontes</h3><small class="ap-mut me-fontes">' + sub + '</small></header>' +
      '<p class="me-ajuda ap-mut">Quando as fontes discordam no mesmo período, vale o balanço oficial da SEC e a diferença aparece na linha.</p>';
    for (const [id, titulo] of GRUPOS) {
      const g = grupos.get(id);
      const ms = g ? g.metricas : [];
      const comValor = ms.filter((m) => typeof m.valor === 'number').length;
      const div = ms.filter((m) => m.divergente).length;
      const resumo = !dado ? (s && s.erro ? 'sem dados' : 'carregando') : comValor ? comValor + (comValor === 1 ? ' métrica' : ' métricas') + (div ? ' · ' + div + (div === 1 ? ' diferença' : ' diferenças') + ' entre fontes' : '') : 'nenhuma fonte trouxe dado';
      const chave = tk + ':' + id;
      h += '<details class="me-grupo" data-me-g="' + E(chave) + '"' + (dado && abertos.has(chave) ? ' open' : '') + '>' +
        '<summary><span>' + E(titulo) + '</span><small class="ap-mut">' + E(resumo) + '</small></summary>';
      if (dado && abertos.has(chave)) h += '<ul class="me-lista">' + ms.map((m) => linha(m, dado.fontes)).join('') + '</ul>';
      h += '</details>';
    }
    return h + '</section>';
  }

  function lerCache(tk) {
    try {
      const raw = w.localStorage && w.localStorage.getItem(K_CACHE + tk);
      if (!raw) return null;
      const j = JSON.parse(raw);
      if (!j || j.versao !== VERSAO || !j.gerado_em || Date.now() - Date.parse(j.gerado_em) > TTL) return null;
      return j;
    } catch (_) { return null; }
  }
  function gravarCache(tk, j) {
    try { w.localStorage && w.localStorage.setItem(K_CACHE + tk, JSON.stringify(j)); } catch (_) {}
  }

  function validar(j, tk) {
    return !!(j && j.ok && j.ticker === tk && Array.isArray(j.grupos) && j.fontes);
  }

  async function carregar(ticker, opts) {
    const tk = limpar(ticker);
    if (!/^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z])?$/.test(tk)) throw new Error('Código inválido');
    const cache = lerCache(tk);
    if (cache) return cache;
    const f = (opts && opts.fetch) || w.fetch;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), 30000) : null;
    try {
      const r = await f(URL_BASE + encodeURIComponent(tk), { signal: ctl ? ctl.signal : undefined, headers: { Accept: 'application/json' } });
      const j = await r.json().catch(() => null);
      if (!validar(j, tk)) throw new Error((j && j.erro) || 'Resposta sem métricas');
      gravarCache(tk, j);
      return j;
    } finally { if (t) clearTimeout(t); }
  }

  /** Para a ficha: devolve o HTML na hora e, quando os dados chegam, chama aoCarregar para a tela redesenhar. */
  function htmlFicha(ticker, opts) {
    const tk = limpar(ticker);
    if (!tk) return '';
    let s = estado.get(tk);
    if (!s) {
      const c = lerCache(tk);
      s = c ? { dado: c } : { carregando: true };
      estado.set(tk, s);
      if (!c) {
        carregar(tk).then((dado) => { estado.set(tk, { dado }); }, (e) => { estado.set(tk, { erro: String((e && e.message) || e) }); })
          .then(() => { if (opts && typeof opts.aoCarregar === 'function') opts.aoCarregar(tk); else trocarNoLugar(tk); });
      }
    }
    return htmlSecao(tk, estado.get(tk));
  }

  function trocarNoLugar(tk) {
    const d = w.document;
    if (!d) return;
    d.querySelectorAll('[data-me-tk="' + tk + '"]').forEach((el) => { el.outerHTML = htmlSecao(tk, estado.get(tk)); });
  }

  /** Abrir ou fechar um grupo desenha só aquele grupo e guarda a escolha para o próximo redesenho da ficha. */
  function aoAlternar(ev) {
    const det = ev.target;
    if (!det || !det.matches || !det.matches('details.me-grupo')) return;
    const chave = det.getAttribute('data-me-g') || '';
    const tk = chave.split(':')[0], id = chave.split(':')[1];
    if (det.open) abertos.add(chave); else abertos.delete(chave);
    const s = estado.get(tk);
    if (!det.open || !s || !s.dado || det.querySelector('.me-lista')) return;
    const g = (s.dado.grupos || []).find((x) => x.id === id);
    det.insertAdjacentHTML('beforeend', '<ul class="me-lista">' + (g ? g.metricas : []).map((m) => linha(m, s.dado.fontes)).join('') + '</ul>');
  }
  if (w.document && w.document.addEventListener) w.document.addEventListener('toggle', aoAlternar, true);

  /** Uma métrica já carregada (para outras telas reaproveitarem, como a margem bruta). */
  function get(ticker, id, periodo) {
    const s = estado.get(limpar(ticker)) || { dado: lerCache(limpar(ticker)) };
    for (const g of (s.dado && s.dado.grupos) || []) for (const m of g.metricas) if (m.id === id && (!periodo || m.periodo === periodo) && typeof m.valor === 'number') return m;
    return null;
  }

  return { versao: VERSAO, carregar, htmlFicha, htmlSecao, formatar, rotuloFonte, rotuloPeriodo, get, _estado: estado, _abertos: abertos };
});
