/* v1815 — DiarioPauta: a pauta única do dia (/v1/pauta) no aparelho.
 * Os mesmos fatos conferidos que escrevem o Bom Dia do Telegram aparecem no Jornal, na Rádio, no Pulso, nas Notícias e
 * no contexto da Áurea. Lê pela DiarioNuvem (o fetch do app), um pedido por abertura de tela, sem timer.
 * Sem pauta (nuvem fora, modo demo), nada muda: cada tela continua como antes. Não guarda nada além da memória da aba. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document && !root.DiarioPauta) root.DiarioPauta = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const ROTA = '/v1/pauta';
  const MIN_ENTRE = 30000;      /* duas aberturas seguidas dentro de 30 s usam a mesma leitura */
  const VALE_IA = 10 * 60000;   /* a Áurea usa a pauta de até 10 min sem pedir outra */
  let dado = null, em = 0, voo = null, aberta = '';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fin = (v) => v != null && v !== '' && Number.isFinite(Number(v));
  const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
  const hora = (x) => { const t = Date.parse(x || ''); return Number.isFinite(t) ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : ''; };

  /** A resposta é uma pauta de verdade (versão, dia e lista de fatos)? */
  function valida(p) { return !!(p && typeof p === 'object' && Number(p.versao) >= 1815 && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dia || '')) && Array.isArray(p.fatos)); }

  function avisa() { try { w.dispatchEvent?.(new CustomEvent('diario:pauta', { detail: { gerado: dado?.gerado || null } })); } catch {} }
  function carregar(signal) {
    if (voo) return voo;
    if (w.DIARIO_DEMO || typeof w.fetch !== 'function') return Promise.resolve(dado);
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ac ? setTimeout(() => ac.abort(), 12000) : 0;
    const fim = () => ac?.abort();
    signal?.addEventListener?.('abort', fim, { once: true });
    em = Date.now();
    voo = w.fetch(BASE + ROTA, { credentials: 'omit', headers: { Accept: 'application/json' }, signal: ac?.signal })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((p) => {
        const novo = valida(p) && (!dado || dado.gerado !== p.gerado);
        if (valida(p)) dado = p;
        return { novo, falhou: !dado };
      })
      .finally(() => { clearTimeout(t); signal?.removeEventListener?.('abort', fim); voo = null; })
      .then((r) => { if (r.novo || r.falhou) avisa(); return dado; }); /* falhou: as telas tiram o lugar guardado */
    return voo;
  }
  /** Uma tela abriu (chave = qual tela). Um pedido por abertura; desenhar de novo a mesma tela não pede outro. */
  function abrir(chave) {
    const k = String(chave || '');
    if (k === aberta) return dado;
    aberta = k;
    if (!voo && !(dado && Date.now() - em < MIN_ENTRE)) void carregar();
    return dado;
  }
  /** A tela saiu: a próxima abertura dela pede de novo. */
  function fechar(chave) { if (aberta === String(chave || '')) aberta = ''; }
  /** Para a Áurea: a pauta recente (até 10 min) ou uma leitura nova. */
  function garantir(signal) {
    if (dado && Date.now() - em < VALE_IA) return Promise.resolve(dado);
    return carregar(signal).catch(() => dado);
  }
  const atual = () => dado;
  const fato = (id) => (dado?.fatos || []).find((f) => f && f.id === id) || null;
  const COTAS = ['es', 'nq', 'spx', 'ixic', 'ewz', 'win', 'usdbrl', 'wdo', 'dxy', 'us10y', 'brent', 'minerio', 'ouro'];

  /** Texto da variação na unidade certa: taxa em pontos-base, o resto em %. */
  function variacaoTxt(f) {
    if (!f || !fin(f.variacao)) return '';
    return f.unidade === 'pb' ? sinal(Number(f.variacao), 0) + ' pb' : sinal(Number(f.variacao)) + '%';
  }
  function valorTxt(f) { return fin(f?.valor) ? (f.pre || '') + nBr(f.valor, f.casas ?? 2) + (f.suf || '') : 'Conferir'; }
  function estadoTxt(f) {
    if (!f) return '';
    if (f.area === 'agenda') return f.valor != null ? 'divulgado' : 'previsto';
    if (f.estado === 'pre') return 'pré-mercado';
    if (f.estado === 'fechado') return 'fech.' + (f.ref ? ' ' + f.ref : '');
    return 'agora' + (f.ref ? ' (desde ' + f.ref + ')' : '');
  }
  const fonteCurta = (f) => String(f?.fonte || '').split(/\s*[(:]/)[0].trim();

  /** Cotações para a edição de reserva do Jornal (mesmo formato das edições do servidor). Taxa fica de fora: o Jornal mostra %. */
  function cotacoesJornal(max = 8) {
    if (!dado) return [];
    const por = new Map(dado.fatos.map((f) => [f.id, f]));
    return COTAS.filter((k) => por.has(k) && por.get(k).unidade !== 'pb').map((k) => por.get(k)).filter((f) => fin(f.valor)).slice(0, max)
      .map((f) => ({ k: f.id, n: f.nome, px: Number(f.valor), d1: fin(f.variacao) ? Number(f.variacao) : null, estado: f.estado, fonte: f.fonte, hora: f.hora || null, ref: f.ref || '' }));
  }
  /** Linhas de contexto para a Áurea: os números da pauta, com estado, fonte e hora. */
  function contextoIA() {
    if (!dado) return '';
    const fatos = dado.fatos.filter((f) => f && f.area !== 'agenda' && f.area !== 'adr' && fin(f.valor)).slice(0, 16);
    const adrs = dado.fatos.filter((f) => f && f.area === 'adr' && f.estado === 'pre' && fin(f.variacao)).slice(0, 6);
    if (!fatos.length) return '';
    const L = [`[PAUTA ÚNICA DO APP v${dado.versao} (${dado.dia}, montada às ${hora(dado.gerado)} de Brasília pelo código, sem IA). Use estes números como os oficiais do app; "fech." é fechamento anterior, não preço de agora; Treasury varia em pontos-base.]`];
    L.push('Fatos: ' + fatos.map((f) => `${f.nome} ${valorTxt(f)}${variacaoTxt(f) ? ' (' + variacaoTxt(f) + ')' : ''} [${estadoTxt(f)}; ${fonteCurta(f)}]`).join(' ; '));
    if (adrs.length) L.push('ADRs no pré-mercado: ' + adrs.map((f) => `${f.nome} ${variacaoTxt(f)}`).join(' ; '));
    const man = (dado.manchetes || []).slice(0, 4);
    if (man.length) L.push('Manchetes (jornais que publicaram): ' + man.map((m) => `${m.titulo} (${m.jornais || 1})`).join(' | '));
    if ((dado.avisos || []).length) L.push('Avisos: ' + dado.avisos.slice(0, 3).join(' '));
    return L.join('\n').slice(0, 1800);
  }

  let css = false;
  function estilo() {
    if (css || !w.document?.head) return;
    css = true;
    const st = w.document.createElement('style');
    st.id = 'pauta-v1815-css';
    st.textContent = '.pt1815{min-height:120px;box-sizing:border-box;margin:8px 0;padding:10px 12px;border:1px solid var(--gf-bd,rgba(128,128,128,.28));border-radius:12px;background:var(--gf-l2,transparent);min-width:0}' +
      '.pt1815-hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:6px}.pt1815-hd b{font-size:13px}' +
      '.pt1815-sub{font-size:11.5px;color:var(--gf-tx2,inherit)}' +
      '.pt1815-ls{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,170px),1fr));gap:2px 14px;margin:0;padding:0;list-style:none}' +
      '.pt1815-it{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 8px;min-width:0;padding:4px 0;border-top:1px solid var(--gf-bd2,rgba(128,128,128,.18));font-size:12.5px}' +
      '.pt1815-n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.pt1815-v,.pt1815-d{font-family:var(--gf-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}' +
      '.pt1815-d{font-size:11.5px}.pt1815-d.g{color:var(--gf-ganho,#22c55e)}.pt1815-d.r{color:var(--gf-perda,#f87171)}' +
      '.pt1815-e{font-size:11px;color:var(--gf-tx2,inherit);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.pt1815-av,.pt1815-man{margin:6px 0 0;font-size:11.5px;color:var(--gf-tx2,inherit)}.pt1815-man b{color:var(--gf-tx,inherit)}';
    w.document.head.appendChild(st);
  }

  /** Bloco compacto "Fatos do dia". opts: areas, ids, max, manchete, avisos, titulo. Sem pauta: ''. */
  function bloco(opts = {}) {
    /* Enquanto a primeira leitura chega, guarda o lugar do bloco (menos salto de tela); sem pauta, nada. */
    if (!dado && voo) { estilo(); return `<section class="pt1815 pt1815-espera" aria-label="Fatos do dia" aria-busy="true"><div class="pt1815-hd"><b>${esc(opts.titulo || 'Fatos do dia')}</b><span class="pt1815-sub">lendo a pauta única…</span></div></section>`; }
    if (!dado || !dado.fatos.length) return '';
    estilo();
    const areas = opts.areas || ['exterior', 'brasil', 'juros'];
    const ids = opts.ids || null;
    const por = new Map(dado.fatos.map((f) => [f.id, f]));
    let fatos = ids ? ids.map((k) => por.get(k)).filter(Boolean) : dado.fatos.filter((f) => areas.includes(f.area) && f.id !== 'copom');
    fatos = fatos.filter((f) => fin(f.valor)).slice(0, opts.max || 10);
    if (!fatos.length) return '';
    const itens = fatos.map((f) => {
      const v = variacaoTxt(f), up = Number(f.variacao) > 0, dn = Number(f.variacao) < 0;
      const h = f.estado === 'fechado' && f.ref ? '' : hora(f.hora);
      return `<li class="pt1815-it" data-pauta="${esc(f.id)}"><span class="pt1815-n">${esc(f.nome)}</span><span class="pt1815-v">${esc(valorTxt(f))}</span>` +
        `<span class="pt1815-e">${esc(estadoTxt(f))} · ${esc(fonteCurta(f))}${h ? ' ' + esc(h) : ''}</span>` +
        `<span class="pt1815-d${up ? ' g' : dn ? ' r' : ''}">${v ? (up ? '▲ ' : dn ? '▼ ' : '') + esc(v) : ''}</span></li>`;
    }).join('');
    const man = opts.manchete !== false ? (dado.manchetes || [])[0] : null;
    const av = opts.avisos !== false ? (dado.avisos || [])[0] : '';
    return `<section class="pt1815" aria-label="Fatos do dia"><div class="pt1815-hd"><b>${esc(opts.titulo || 'Fatos do dia')}</b>` +
      `<span class="pt1815-sub">pauta única · ${esc(hora(dado.gerado))}${dado.desatualizado ? ' · salva, sem nuvem agora' : ''}</span></div>` +
      `<ul class="pt1815-ls">${itens}</ul>` +
      (man ? `<p class="pt1815-man"><b>${esc(man.titulo)}</b>${Number(man.jornais) >= 2 ? ' · ' + esc(man.jornais) + ' jornais' : ''}</p>` : '') +
      (av ? `<p class="pt1815-av">${esc(av)}</p>` : '') + '</section>';
  }

  /* Testes: injeta a pauta sem rede. */
  function _definir(p) { dado = valida(p) ? p : null; em = dado ? Date.now() : 0; aberta = ''; return dado; }

  return Object.freeze({ versao: 1815, ROTA, abrir, fechar, garantir, atual, fato, valida, bloco, cotacoesJornal, contextoIA, variacaoTxt, estadoTxt, _definir });
});
