/* v1628 — Trend Template de Minervini (8 condições) no S&P 500 inteiro.
 * Lê dados-publicos/minervini-sp500.json (gerado no GitHub Actions por scripts/atualizar-minervini-sp500.mjs,
 * com o motor canônico tecnico-engine.trendTemplate e força relativa em percentil contra o próprio S&P 500).
 * Mostra em Research > Técnico (EUA): Oportunidades (por setor) e Central do Motor (8 condições do ativo).
 * Zero Supabase: só leitura de arquivo público.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioMinerviniSP500 = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const VERSAO = 'v1628';
  const FONTES = [
    'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/minervini-sp500.json',
    './dados-publicos/minervini-sp500.json'
  ];
  const TTL = 3 * 3600 * 1000;
  const CHAVE = 'diario.minerviniSP500.v1';
  const CONDICOES = ['Preço acima da MM50', 'MM50 acima da MM150', 'MM150 acima da MM200', 'Preço acima da MM200',
    'MM200 subindo há 1 mês (21 pregões)', 'Pelo menos 30% acima da mínima de 52 semanas',
    'No máximo 25% abaixo da máxima de 52 semanas', 'Força relativa no percentil 70+ do S&P 500'];

  const ST = { dados: null, em: 0, carregando: null, erro: '', nivel: 8, foco: '', busca: '' };

  const E = x => String(x ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const nf = (v, n = 2) => Number.isFinite(Number(v)) && v !== null ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n }) : '—';
  const dataBr = iso => /^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) + '/' + String(iso).slice(0, 4) : '—';

  function valido(d) {
    return !!(d && Array.isArray(d.ativos) && d.ativos.length && Number.isFinite(Number(d.passam8)));
  }
  function lerCache() {
    try {
      const c = JSON.parse(w.localStorage?.getItem(CHAVE) || 'null');
      if (c && valido(c.d)) { ST.dados = c.d; ST.em = Number(c.em) || 0; }
    } catch (_) {}
  }
  function avisar() {
    try { w.document?.dispatchEvent(new CustomEvent('diario:minervini-sp500')); } catch (_) {}
  }

  async function carregar(forcar = false) {
    if (!ST.dados) lerCache();
    if (!forcar && ST.dados && Date.now() - ST.em < TTL) return ST.dados;
    if (ST.carregando) return ST.carregando;
    if (!forcar && ST.falhouEm && Date.now() - ST.falhouEm < 60e3) return ST.dados; // v1752: sem rede, a tela pedia de novo a cada desenho e congelava
    ST.carregando = (async () => {
      for (const u of FONTES) {
        try {
          const r = await fetch(u, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
          if (!r.ok) continue;
          const d = await r.json();
          if (!valido(d)) continue;
          ST.dados = d; ST.em = Date.now(); ST.erro = ''; ST.falhouEm = 0;
          try { w.localStorage?.setItem(CHAVE, JSON.stringify({ em: ST.em, d })); } catch (_) {}
          return d;
        } catch (_) {}
      }
      ST.falhouEm = Date.now();
      if (!ST.dados) ST.erro = 'A varredura do S&P 500 ainda não foi publicada. Ela roda todo dia útil depois do fechamento de Nova York.';
      return ST.dados;
    })().finally(() => { ST.carregando = null; avisar(); });
    return ST.carregando;
  }
  function garantir() {
    if (!ST.dados) lerCache();
    if ((!ST.dados || Date.now() - ST.em >= TTL) && !ST.carregando && typeof fetch === 'function') carregar();
  }
  function setDados(d) { if (valido(d)) { ST.dados = d; ST.em = Date.now(); ST.erro = ''; ST.falhouEm = 0; } }

  function ativo(t) {
    const k = String(t || '').toUpperCase().replace(/-/g, '.');
    return ST.dados?.ativos?.find(a => a.t === k) || null;
  }
  function lista(nivel) {
    const q = ST.busca.trim().toUpperCase();
    return (ST.dados?.ativos || []).filter(a => a.score === nivel && (!q || a.t.includes(q) || String(a.nome || '').toUpperCase().includes(q)));
  }
  function porSetor(itens) {
    const m = new Map();
    for (const a of itens) { if (!m.has(a.setor)) m.set(a.setor, []); m.get(a.setor).push(a); }
    return [...m].sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]));
  }
  // Qual condição falta (para quem tem 7/8).
  function falta(a) {
    const i = (a.c || []).findIndex(x => !x);
    return i >= 0 ? CONDICOES[i] : '';
  }

  // As 8/8 no mesmo formato dos cards de Oportunidades do Motor Vivo (plano do motor canônico SEPA).
  function pontosSepa(a) {
    const p = a.plano || {};
    const rs = Number.isFinite(Number(a.rs)) ? Math.min(99, Math.max(70, Number(a.rs))) : 70;
    return Math.max(0, Math.min(100, Math.round(60 + (rs - 70) * 0.6 + (p.vcp ? 10 : 0) + (p.rompeu ? 6 : 0) + (a.abaixoMax != null && a.abaixoMax <= 5 ? 6 : 0))));
  }
  function oportunidades() {
    garantir();
    return (ST.dados?.ativos || []).filter(a => a.score === 8 && a.plano && Number.isFinite(Number(a.plano.entrada))).map(a => {
      const p = a.plano, pts = pontosSepa(a), sp = a.sepa || null, f = sp?.fund || {};
      const lucroTag = sp?.etapas?.[1] ? (f.lucroStatus === 'virou_lucro' ? 'Virou lucro' : 'Lucro +' + nf(f.lucro, 0) + '%') : '';
      const letra = pts >= 82 ? 'A+' : pts >= 68 ? 'A' : pts >= 52 ? 'B' : 'C';
      return {
        key: a.t + '|buy', ticker: a.t, nome: a.nome || '', setor: a.setor || '', market: 'US', tf: '1d', dir: 'buy',
        // v1629: "Compra confirmada" só quando passa no SEPA completo (lucro e receita, ponto de compra e mercado).
        conflito: false, confirmado: !!sp?.completo, sepa: true, letra, pontos: pts, nota10: Number((pts / 10).toFixed(1)),
        stage: p.rompeu ? 'rompimento' : 'pre-rompimento', preco: a.preco, fontePreco: 'Fechamento', varDia: Number.isFinite(Number(a.var)) ? Number(a.var) : null,
        entry: p.entrada, stop: p.stop, target1: p.alvo, rr: Number.isFinite(Number(p.rr)) ? Number(p.rr) : null,
        alvos: [{ tag: 'Alvo', valor: p.alvo }], alvoLabel: 'Alvo (2,5x)', modoAlvo: 'sepa', modoAlvoLabel: 'Alvo em 2,5 vezes o risco',
        aFavor1D: true, trend1d: 'alta', antiFomo: { esticado: false, direcaoEsticado: null, motivo: '', pctB: null, distMm20Pct: null },
        paAtivos: [p.vcp ? 'VCP' : '', lucroTag].filter(Boolean), estIds: ['minervini_sepa'], estNomes: [sp?.completo ? 'SEPA completo' : 'SEPA 8/8', a.setor].filter(Boolean),
        obv: false, mtf: false, rowRef: null
      };
    });
  }

  function ensureCss() {
    if (typeof document === 'undefined' || document.getElementById('mm1628-css')) return;
    const st = document.createElement('style');
    st.id = 'mm1628-css';
    st.textContent = `
.mm16{background:var(--mv-card,#121b28);border:1px solid var(--mv-bd,#223045);border-radius:12px;padding:10px 11px;margin:0 0 10px}
.mm16-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px}
.mm16-top strong{font-size:13px}
.mm16-top small{color:var(--mv-mut,#94a3b8);font-size:11px;font-variant-numeric:tabular-nums}
.mm16-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px}
.mm16-kpis div{background:#0c131d;border:1px solid var(--mv-bd,#223045);border-radius:10px;padding:6px;text-align:center}
.mm16-kpis span{display:block;font-size:9px;color:var(--mv-mut,#94a3b8);text-transform:uppercase}
.mm16-kpis b{display:block;font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
.mm16-kpis .ok b{color:#4ade80}.mm16-kpis .gd b{color:#fbbf24}
.mm16-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}
.mm16-bar input{flex:1 1 120px;min-width:0;background:#0c131d;border:1px solid var(--mv-bd,#223045);color:var(--mv-tx,#e8edf5);border-radius:8px;padding:6px 8px;font-size:12px}
.mm16-set{margin:0 0 8px}
.mm16-set h5{margin:0 0 5px;font-size:11px;font-weight:700;color:var(--mv-mut,#94a3b8);text-transform:uppercase;letter-spacing:.03em}
.mm16-set h5 b{color:#fbbf24;font-variant-numeric:tabular-nums}
.mm16-tks{display:flex;flex-wrap:wrap;gap:5px}
.mm16-tk{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--mv-bd,#223045);background:#0c131d;color:var(--mv-tx,#e8edf5);border-radius:8px;padding:5px 8px;font-size:12px;font-weight:700;cursor:pointer;font-variant-numeric:tabular-nums}
.mm16-tk small{font-size:10px;font-weight:600;color:var(--mv-mut,#94a3b8)}
.mm16-tk:hover,.mm16-tk.on{border-color:#f59e0b;background:rgba(245,158,11,.1)}
.mm16-nota{margin:6px 0 0;font-size:11px;color:var(--mv-mut,#94a3b8)}
.mm16-vazio{padding:12px;text-align:center;color:var(--mv-mut,#94a3b8);font-size:12px}
.mm16-ck{display:grid;gap:4px}
.mm16-ck div{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11px;padding:4px 6px;border-radius:6px;background:#0c131d}
.mm16-ck b{white-space:nowrap;font-variant-numeric:tabular-nums}
.mm16-ck .ok b{color:#4ade80}.mm16-ck .no b{color:#f87171}
.mm16-sel{width:100%;background:#0c131d;border:1px solid var(--mv-bd,#223045);color:var(--mv-tx,#e8edf5);border-radius:8px;padding:6px 8px;font-size:12px;margin-bottom:6px}
@media(max-width:640px){.mm16-tk,.mm16 .mv16-chip,.mm16-bar input,.mm16-sel{min-height:40px}}
`;
    document.head.appendChild(st);
  }

  function cabecalho(d) {
    const n7 = (d.ativos || []).filter(a => a.score === 7).length;
    return `<div class="mm16-top"><strong>Trend Template 8/8 · S&amp;P 500 inteiro</strong><small>Fechamento ${E(dataBr(d.fechamento))}</small></div>
      <div class="mm16-kpis">
        <div class="ok"><span>Passam 8/8</span><b>${Number(d.passam8)}</b></div>
        <div class="gd"><span>Falta 1 (7/8)</span><b>${n7}</b></div>
        <div><span>Ações lidas</span><b>${Number(d.comDados)}/${Number(d.universo)}</b></div>
      </div>`;
  }

  function renderOportunidades() {
    ensureCss(); garantir();
    const d = ST.dados;
    if (!d) return `<section class="mm16" aria-label="Trend Template no S&amp;P 500"><div class="mm16-top"><strong>Trend Template 8/8 · S&amp;P 500 inteiro</strong></div>
      <div class="mm16-vazio">${E(ST.erro || 'Carregando a varredura do S&P 500...')}</div></section>`;
    const itens = lista(ST.nivel), grupos = porSetor(itens);
    return `<section class="mm16" aria-label="Trend Template no S&amp;P 500">${cabecalho(d)}
      <div class="mm16-bar">
        <div class="mv16-chips" role="tablist" aria-label="Quantas condições">
          <button type="button" role="tab" aria-selected="${ST.nivel === 8}" class="mv16-chip up ${ST.nivel === 8 ? 'on' : ''}" data-mm-nivel="8">8/8</button>
          <button type="button" role="tab" aria-selected="${ST.nivel === 7}" class="mv16-chip ${ST.nivel === 7 ? 'on' : ''}" data-mm-nivel="7">7/8</button>
        </div>
        <input type="search" data-mm-busca value="${E(ST.busca)}" placeholder="Buscar no S&amp;P 500..." autocomplete="off" aria-label="Buscar ação do S&amp;P 500">
      </div>
      ${grupos.length ? grupos.map(([setor, as]) => `<div class="mm16-set"><h5>${E(setor)} · <b>${as.length}</b></h5><div class="mm16-tks">${as.map(a =>
        `<button type="button" class="mm16-tk${ST.foco === a.t ? ' on' : ''}" data-mm-foco="${E(a.t)}" title="${E(a.nome)}${ST.nivel === 7 ? ' · falta: ' + E(falta(a)) : ''}">${E(a.t)}<small>FR ${a.rs ?? '—'}</small></button>`).join('')}</div></div>`).join('')
        : `<div class="mm16-vazio">${ST.busca ? 'Nenhuma ação com esse nome neste grupo.' : 'Nenhuma ação neste grupo hoje.'}</div>`}
      <p class="mm16-nota">FR = força relativa de 0 a 99 contra as ~500 ações do S&amp;P 500 (40% 3 meses, 20% 6, 9 e 12 meses). Toque numa ação para ver as 8 condições na Central do Motor.</p>
    </section>`;
  }

  function linhaCondicao(a, i) {
    const ok = !!a.c?.[i];
    const det = [
      nf(a.preco) + ' × ' + nf(a.mm50), nf(a.mm50) + ' × ' + nf(a.mm150), nf(a.mm150) + ' × ' + nf(a.mm200), nf(a.preco) + ' × ' + nf(a.mm200),
      ok ? 'subindo' : 'caindo', a.acimaMin != null ? '+' + nf(a.acimaMin, 1) + '%' : '—',
      a.abaixoMax != null ? '−' + nf(a.abaixoMax, 1) + '%' : '—', a.rs != null ? String(a.rs) : '—'
    ][i];
    return `<div class="${ok ? 'ok' : 'no'}"><span>${E(CONDICOES[i])}</span><b>${ok ? '✓' : '✕'} ${E(det)}</b></div>`;
  }

  // v1629: etapas do SEPA depois das 8 condições.
  function linhasSepa(a) {
    const sp = a?.sepa;
    if (!sp) return '';
    const f = sp.fund || {}, e = sp.entrada || {}, m = ST.dados?.sepa?.mercado || {};
    const pc = v => v == null ? '—' : (v > 0 ? '+' : '') + nf(v, 1) + '%';
    const linha = (ok, nome, det) => `<div class="${ok ? 'ok' : 'no'}"><span>${E(nome)}</span><b>${ok ? '✓' : '✕'} ${E(det)}</b></div>`;
    return linha(sp.etapas[1], 'Lucro e receita no trimestre', f.disponivel ? 'lucro ' + (f.lucroStatus === 'virou_lucro' ? 'virou' : pc(f.lucro)) + ' · receita ' + pc(f.receita) : (f.motivo || 'sem balanço'))
      + linha(sp.etapas[2], 'Base e ponto de compra', e.distPivo != null ? pc(e.distPivo) + ' do pivô' + (e.volumeSeco ? ' · volume secou' : '') : (e.motivo || '—'))
      + linha(sp.etapas[3], 'Mercado (S&P 500) em alta', m.ok ? 'acima das MM50 e MM200' : (m.motivo || '—'))
      + `<div class="${sp.completo ? 'ok' : 'no'}"><span>SEPA completo</span><b>${sp.completo ? '✓ passa em tudo' : '✕ ' + E(sp.motivo)}</b></div>`;
  }

  // tickerMotor: ativo em foco no Motor Vivo (EUA). Se ele estiver no S&P 500, mostra as 8 condições dele.
  function renderCentral(tickerMotor) {
    ensureCss(); garantir();
    const d = ST.dados;
    if (!d) return `<div class="mv16-box"><h4>Trend Template · S&amp;P 500</h4><div class="mm16-vazio">${E(ST.erro || 'Carregando a varredura do S&P 500...')}</div></div>`;
    const a = ativo(tickerMotor) || ativo(ST.foco) || (d.ativos || []).find(x => x.score === 8) || null;
    const oito = (d.ativos || []).filter(x => x.score === 8);
    return `<div class="mv16-box"><h4>Trend Template · S&amp;P 500 (${Number(d.passam8)} de ${Number(d.comDados)} passam)</h4>
      <select class="mm16-sel" data-mm-sel aria-label="Ação do S&amp;P 500">
        ${a && a.score !== 8 ? `<option value="${E(a.t)}" selected>${E(a.t)} · ${a.score ?? '—'}/8</option>` : ''}
        ${oito.map(x => `<option value="${E(x.t)}"${a && a.t === x.t ? ' selected' : ''}>${E(x.t)} · 8/8 · ${E(x.setor)}</option>`).join('')}
      </select>
      ${a ? `<div class="mm16-top" style="margin-bottom:6px"><strong>${E(a.t)} · ${E(a.nome || '')}</strong><small>${a.score ?? '—'}/8 · ${E(a.setor || '')}</small></div>
      ${a.score == null ? `<div class="mm16-vazio">${E(a.motivo || 'Sem histórico suficiente.')}</div>` : `<div class="mm16-ck">${CONDICOES.map((_, i) => linhaCondicao(a, i)).join('')}${linhasSepa(a)}</div>`}`
        : '<div class="mm16-vazio">Nenhuma ação passa nas 8 hoje.</div>'}
      <p class="mm16-nota">Fechamento de ${E(dataBr(d.fechamento))}. Preço × média em US$.</p>
    </div>`;
  }

  function handleAction(ev, ctx) {
    const t = ev?.target;
    if (!t || typeof t.closest !== 'function') return false;
    const nv = t.closest('[data-mm-nivel]');
    if (nv) { ST.nivel = Number(nv.dataset.mmNivel) === 7 ? 7 : 8; ctx?.render?.(); return true; }
    const f = t.closest('[data-mm-foco]');
    if (f) {
      ST.foco = String(f.dataset.mmFoco || '').toUpperCase();
      try { if (w.DiarioMotorVivo?.state) w.DiarioMotorVivo.state.focoKey = ST.foco + '|buy'; } catch (_) {}
      w.DiarioMotorVivo?.setModo?.('central');
      ctx?.render?.();
      return true;
    }
    return false;
  }
  function handleChange(ev, ctx) {
    const t = ev?.target;
    if (!t) return false;
    if (t.matches?.('[data-mm-busca]')) { ST.busca = String(t.value || ''); ctx?.render?.(); return true; }
    if (t.matches?.('[data-mm-sel]')) {
      ST.foco = String(t.value || '').toUpperCase();
      // Leva a Central do Motor (e a roleta) para a ação escolhida.
      try { if (w.DiarioMotorVivo?.state) w.DiarioMotorVivo.state.focoKey = ST.foco + '|buy'; } catch (_) {}
      ctx?.render?.();
      return true;
    }
    return false;
  }

  return Object.freeze({ VERSAO, CONDICOES, state: ST, carregar, setDados, ativo, lista, oportunidades, renderOportunidades, renderCentral, handleAction, handleChange });
});
