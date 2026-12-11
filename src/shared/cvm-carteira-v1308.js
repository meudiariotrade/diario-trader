/* v1308 — Fatos relevantes e comunicados ao mercado (CVM) das empresas da carteira, no Início.
 * Fonte: Worker /v1/cvm-docs (RAD da CVM com cache compartilhado na borda). O aparelho manda só as raízes
 * dos tickers brasileiros (PETR, VALE…), nunca valores ou quantidades. Sem Supabase e sem timers:
 * um pedido a cada 30 min no máximo, guardado no aparelho, cancelado ao sair do Início.
 * "Novo" = entregue depois da última vez que você marcou como lidos. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCvmCarteira = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
'use strict';

const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const LS_DADOS = 'cvm1308:dados', LS_VISTO = 'cvm1308:visto';
const TTL = 30 * 60e3, MIN_MANUAL = 60e3, MAX_ITENS = 8;
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = (f) => { try { return f(w.localStorage); } catch (e) { return null; } };

/** Tickers da carteira → raízes brasileiras únicas e ordenadas (PETR4, PETR3 → PETR). */
function raizes(lista) {
  return [...new Set((lista || []).map((t) => String(t || '').toUpperCase().replace(/\.SA$/, '').match(/^([A-Z][A-Z0-9]{3})\d{1,2}$/)?.[1]).filter(Boolean))].sort();
}

/** Ticker da carteira que representa a raiz (o de maior valor), para abrir a ficha. */
function tickerDaRaiz(raiz, pos) {
  const c = (pos || []).filter((p) => String(p.tk || '').toUpperCase().startsWith(raiz)).sort((a, b) => (b.v || 0) - (a.v || 0));
  return c[0]?.tk || raiz + '3';
}

/** Marca "novo" o que foi entregue depois do último "marcar como lidos". */
function marcarNovos(itens, visto) {
  return (itens || []).map((x) => ({ ...x, novo: !visto || String(x.entrega) > String(visto) }));
}

const quando = (iso) => {
  const d = new Date(iso);
  if (!Number.isFinite(+d)) return '';
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
};

/* ---------- dados ---------- */
let estado = ls((s) => JSON.parse(s.getItem(LS_DADOS) || 'null')) || null; // {em, chave, j} | {em, chave, erro}
let ctl = null, carregando = false, ultimoManual = 0;

function precisa(chave) { return !estado || estado.chave !== chave || Date.now() - (estado.em || 0) > TTL; }

async function buscar(chave) {
  if (carregando) return;
  carregando = true; ctl?.abort(); ctl = new AbortController();
  pintar();
  try {
    const r = await fetch(PUB + '/v1/cvm-docs?r=' + encodeURIComponent(chave), { credentials: 'omit', signal: ctl.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !Array.isArray(j.itens)) throw Error(j?.error || 'HTTP ' + r.status);
    estado = { em: Date.now(), chave, j };
  } catch (e) {
    if (e?.name === 'AbortError') { carregando = false; return; }
    estado = { em: Date.now(), chave, erro: 'CVM indisponível agora', j: estado?.chave === chave ? estado.j : null };
  }
  carregando = false;
  ls((s) => s.setItem(LS_DADOS, JSON.stringify(estado)));
  pintar();
  try { w.document?.dispatchEvent?.(new CustomEvent('diario:cvm', { detail: { em: estado.em } })); } catch (e) { /* v1441: avisa o radar de eventos */ }
}

/* ---------- tela ---------- */
let ultimoPos = [];
function corpo(pos) {
  const rz = raizes(pos.map((p) => p.tk));
  const chave = rz.join(',');
  const j = estado?.chave === chave ? estado.j : null;
  if (!j) {
    if (estado?.erro && estado.chave === chave) return `<p class="pc-mut">A CVM não respondeu agora; os comunicados das ${rz.length} empresas da carteira aparecem aqui quando ela voltar.</p>` + rodape(null, rz);
    return `<p class="pc-mut">Buscando fatos relevantes e comunicados das ${rz.length} empresas da carteira na CVM…</p>`;
  }
  const visto = ls((s) => s.getItem(LS_VISTO));
  const itens = marcarNovos(j.itens, visto);
  const novos = itens.filter((x) => x.novo).length;
  const lista = itens.length
    ? `<ul class="cvm1308-l">${itens.slice(0, MAX_ITENS).map((x) => {
        const tk = tickerDaRaiz(x.raiz, pos), fato = /fato/i.test(x.categoria);
        return `<li><button type="button" class="cvm1308-tk" data-fa-abrir="${E(tk)}" aria-label="Abrir a ficha de ${E(tk)}">${E(tk)}</button>` +
          `<div class="cvm1308-t"><span class="cvm1308-meta"><span class="cvm1308-cat${fato ? ' fato' : ''}">${fato ? 'FATO RELEVANTE' : 'COMUNICADO'}</span>${x.novo ? '<span class="cvm1308-novo">NOVO</span>' : ''}<time datetime="${E(x.entrega)}">${E(quando(x.entrega))}</time></span>` +
          `<a href="${E(x.link)}" target="_blank" rel="noopener noreferrer">${E(x.assunto)}<span class="sr-only"> (abre o documento na CVM)</span></a></div></li>`;
      }).join('')}</ul>` + (itens.length > MAX_ITENS ? `<p class="pc-mut">Mais ${itens.length - MAX_ITENS} documentos no período; os ${MAX_ITENS} mais recentes estão acima.</p>` : '')
    : `<p class="pc-mut">Nenhum fato relevante ou comunicado das ${rz.length} empresas da carteira nos últimos ${j.dias || 7} dias.</p>`;
  return `<div class="cvm1308-top"><span class="pc-mut">${itens.length} documento${itens.length === 1 ? '' : 's'} em ${j.dias || 7} dias${novos ? ` · ${novos} novo${novos === 1 ? '' : 's'}` : ''}</span>` +
    (novos ? '<button type="button" class="cvm1308-b" data-cvm-lido>Marcar como lidos</button>' : '') + '</div>' + lista + rodape(j, rz);
}
function rodape(j, rz) {
  const sem = j?.semCodigo?.length ? ` Fora da lista de empresas da B3 (fundos e BDRs não entram): ${E(j.semCodigo.join(', '))}.` : '';
  const ts = j?.consultadoEm || (estado?.em ? new Date(estado.em).toISOString() : '');
  const em = ts ? ' CVM lida em ' + E(quando(ts)) + '.' : '';
  return `<p class="pc-mut cvm1308-f">Fonte: CVM · RAD (Fato Relevante e Comunicado ao Mercado), ${rz.length} empresas da carteira${j ? `, entre ${Number(j.totalMercado || 0).toLocaleString('pt-BR')} documentos do mercado no período` : ''}.${em}${sem} ` +
    `<button type="button" class="cvm1308-b" data-cvm-atualizar${carregando ? ' disabled' : ''}>${carregando ? 'Atualizando…' : 'Atualizar'}</button></p>`;
}

/** Bloco do painel da carteira (chamado no render do Início). */
function html(pos) {
  const L = (pos || []).filter((p) => /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(String(p.tk || '')) && (!p.mk || /BR|B3/i.test(p.mk)));
  ultimoPos = L;
  if (!L.length) return '';
  const chave = raizes(L.map((p) => p.tk)).join(',');
  if (precisa(chave) && !carregando) void buscar(chave);
  return `<h3 class="pc-h3">Comunicados da CVM</h3><div id="cvm1308" class="cvm1308">${corpo(L)}</div>`;
}
function pintar() {
  const el = w.document?.getElementById('cvm1308');
  if (el && ultimoPos.length) { w.DiarioScrollAbas?.capture?.(el); el.innerHTML = corpo(ultimoPos); w.DiarioScrollAbas?.restore?.(el); }
}

w.document?.addEventListener?.('click', (e) => {
  if (e.target.closest?.('[data-cvm-lido]')) {
    const top = (estado?.j?.itens || []).reduce((m, x) => (String(x.entrega) > m ? String(x.entrega) : m), '');
    if (top) ls((s) => s.setItem(LS_VISTO, top));
    pintar();
    return;
  }
  if (e.target.closest?.('[data-cvm-atualizar]')) {
    if (carregando || Date.now() - ultimoManual < MIN_MANUAL || !ultimoPos.length) return;
    ultimoManual = Date.now();
    void buscar(raizes(ultimoPos.map((p) => p.tk)).join(','));
  }
});
/* Sair do Início cancela o pedido pendente. */
w.document?.addEventListener?.('diario:render', (ev) => {
  const r = ev?.detail?.route;
  if (r && r !== 'home' && !String(r).startsWith('home') && ctl && carregando) { ctl.abort(); ctl = null; carregando = false; }
});

return Object.freeze({ versao: 1308, raizes, tickerDaRaiz, marcarNovos, html });
});
