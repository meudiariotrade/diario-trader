/* v1305 — Volatilidade e paredes de gama na Grade de opções.
 * 1) Volatilidade realizada (20 pregões, anualizada) do ativo e onde ela está no último ano (rank e percentil),
 *    comparada com a implícita ATM. Serve de referência imediata enquanto o IV Rank local junta os 20 dias.
 *    Dados: candles diários de 1 ano pela Cloudflare (/v1/diario, cache de borda). Conta no aparelho.
 * 2) Paredes de gama: strikes com maior gama em R$ (por 1% de movimento) no preço atual, a partir dos contratos
 *    em aberto que a Grade já tem. Sem rede.
 * Sem Supabase e sem timers: um pedido por ativo por dia (memória + localStorage), cancelado ao sair da Grade. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioVolOpc = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
'use strict';

const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const JANELA = 20, ANO = 252, MIN_AMOSTRA = 60;
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (v) => Math.round(v * 100) + '%';
const num = (v, d = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Resposta do /v1/diario (formato do chart do Yahoo) → fechamentos válidos, do mais antigo ao mais recente. */
function fechamentos(j) {
  const r = j?.chart?.result?.[0];
  const c = r?.indicators?.quote?.[0]?.close;
  return Array.isArray(c) ? c.filter((x) => Number.isFinite(x) && x > 0) : [];
}

/** Volatilidade realizada anualizada: desvio-padrão amostral dos retornos logarítmicos × √252. */
function hv(closes, n = JANELA) {
  if (!Array.isArray(closes) || closes.length < n + 1) return null;
  const c = closes.slice(-(n + 1)), r = [];
  for (let i = 1; i < c.length; i++) r.push(Math.log(c[i] / c[i - 1]));
  const m = r.reduce((s, x) => s + x, 0) / r.length;
  const v = r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1);
  return Math.sqrt(v) * Math.sqrt(ANO);
}

/** Série móvel da volatilidade realizada (um valor por pregão, a partir do 21º). */
function hvSerie(closes, n = JANELA) {
  const out = [];
  for (let f = n + 1; f <= (closes || []).length; f++) out.push(hv(closes.slice(0, f), n));
  return out.filter((x) => x != null);
}

/** Leitura: vol realizada atual, rank (posição entre mín. e máx.) e percentil no último ano. */
function leitura(closes) {
  const s = hvSerie(closes).slice(-ANO);
  if (!s.length) return null;
  const atual = s[s.length - 1], min = Math.min(...s), max = Math.max(...s);
  const ok = s.length >= MIN_AMOSTRA;
  return {
    hv: atual, min, max, n: s.length,
    rank: ok && max > min ? (atual - min) / (max - min) : null,
    pct: ok ? s.filter((x) => x < atual).length / s.length : null,
  };
}

/** Implícita ATM × realizada de 20 pregões. */
function compara(iv, l) {
  if (!(iv > 0) || !l || !(l.hv > 0)) return null;
  const razao = iv / l.hv;
  return { razao, premio: iv - l.hv, txt: razao >= 1.2 ? 'implícita acima da realizada: opção mais cara que o movimento recente' : razao <= 0.85 ? 'implícita abaixo da realizada: opção mais barata que o movimento recente' : 'implícita perto da realizada' };
}

/** Paredes de gama: {strike: gama em R$ por 1%} → maiores positivas e negativas. */
function paredes(gk, n = 3) {
  const ks = Object.entries(gk || {}).map(([k, g]) => ({ k: +k, g: +g })).filter((x) => Number.isFinite(x.k) && Number.isFinite(x.g) && x.g !== 0);
  if (!ks.length) return null;
  const tot = ks.reduce((s, x) => s + Math.abs(x.g), 0);
  const pos = ks.filter((x) => x.g > 0).sort((a, b) => b.g - a.g).slice(0, n);
  const neg = ks.filter((x) => x.g < 0).sort((a, b) => a.g - b.g).slice(0, n);
  const peso = (x) => ({ ...x, part: tot > 0 ? Math.abs(x.g) / tot : 0 });
  return { pos: pos.map(peso), neg: neg.map(peso), n: ks.length };
}

const rs = (v) => {
  const a = Math.abs(v), s = v > 0 ? '+' : v < 0 ? '−' : '';
  return s + 'R$ ' + (a >= 1e9 ? num(a / 1e9) + ' bi' : a >= 1e6 ? num(a / 1e6) + ' mi' : a >= 1e3 ? num(a / 1e3, 0) + ' mil' : num(a, 0));
};

function paredesHtml(gk, spot) {
  const p = paredes(gk);
  if (!p) return '';
  const linha = (x, cls) => `<div class="vo1305-l" role="row"><b role="cell" class="mono">${num(x.k)}</b><span role="cell" class="mono ${cls}">${rs(x.g)}</span><span role="cell" class="mono mut">${pct(x.part)} do total</span><span role="cell" class="mono mut">${spot > 0 ? (x.k >= spot ? '+' : '−') + num(Math.abs(x.k / spot - 1) * 100, 1) + '% do preço' : ''}</span></div>`;
  const bloco = (lista, titulo, cls, vazio) => `<div class="vo1305-c"><h3>${titulo}</h3>${lista.length ? `<div role="table" aria-label="${E(titulo)}">${lista.map((x) => linha(x, cls)).join('')}</div>` : `<p class="sm mut">${vazio}</p>`}</div>`;
  return `<h2>Paredes de gama</h2><div class="card vo1305-par">` +
    bloco(p.pos, 'Gama positivo (amortece)', 'g', 'Nenhum strike com gama positivo na faixa.') +
    bloco(p.neg, 'Gama negativo (acelera)', 'r', 'Nenhum strike com gama negativo na faixa.') +
    `<p class="sm mut">Gama em R$ que os formadores teriam de negociar a cada 1% de movimento, por strike, no preço atual (contratos em aberto × gama de Black-Scholes). Perto de uma parede positiva o preço tende a ser segurado; numa negativa, os movimentos tendem a ganhar força. ${p.n} strikes com contratos em aberto.</p></div>`;
}

/* ---------- dados (1 pedido por ativo por dia) ---------- */
const mem = new Map();
let ctl = null;
const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const chave = (a) => 'vo1305:' + a;
function lerLocal(a) {
  try { const x = JSON.parse(w.localStorage?.getItem(chave(a)) || 'null'); return x && x.d === hoje() && Array.isArray(x.c) ? x.c : null; } catch { return null; }
}
function gravar(a, c) {
  mem.set(a, { d: hoje(), c });
  try { w.localStorage?.setItem(chave(a), JSON.stringify({ d: hoje(), c: c.map((x) => +x.toFixed(4)) })); } catch {}
}
function pintar(a) {
  const el = w.document?.getElementById('vo1305');
  if (el && el.dataset.ativo === a) el.innerHTML = corpo(a, +el.dataset.iv || null);
}
async function buscar(a) {
  if (mem.get(a)?.d === hoje() || mem.get(a)?.carregando) return;
  const loc = lerLocal(a);
  if (loc) { mem.set(a, { d: hoje(), c: loc }); return; }
  ctl?.abort(); ctl = new AbortController();
  mem.set(a, { carregando: 1 });
  try {
    const sym = /\.|\^|=/.test(a) ? a : a + '.SA';
    const r = await fetch(PUB + '/v1/diario?t=' + encodeURIComponent(sym) + '&range=1y', { credentials: 'omit', signal: ctl.signal });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const c = fechamentos(await r.json());
    if (c.length < JANELA + 1) throw Error('histórico curto');
    gravar(a, c);
  } catch (e) {
    mem.set(a, { d: hoje(), erro: e?.name === 'AbortError' ? null : String(e?.message || e) });
    if (e?.name === 'AbortError') mem.delete(a);
  }
  pintar(a);
}

function corpo(a, iv) {
  const m = mem.get(a);
  if (!m || m.carregando) return `<p class="sm mut">Calculando a volatilidade realizada de 1 ano de ${E(a)}…</p>`;
  if (m.erro || !m.c) return `<p class="sm mut">Histórico diário de ${E(a)} indisponível agora; o IV Rank segue pelo histórico do próprio app.</p>`;
  const l = leitura(m.c);
  if (!l) return '';
  const cp = compara(iv, l);
  const kv = (r, v, c = '', o = '') => `<div class="card"><span class="mut sm">${r}</span><b class="mono ${c}">${v}</b><span class="mut sm">${o}</span></div>`;
  return `<div class="kv vo1305-kv">` +
    kv('Vol. realizada 20d', pct(l.hv), '', 'anualizada') +
    kv('Rank da realizada (1 ano)', l.rank != null ? pct(l.rank) : 'coletando', '', l.rank != null ? 'entre ' + pct(l.min) + ' e ' + pct(l.max) : l.n + ' de ' + MIN_AMOSTRA + ' pregões') +
    kv('Percentil (1 ano)', l.pct != null ? String(Math.round(l.pct * 100)) : 'coletando', '', l.n + ' pregões') +
    (cp ? kv('Implícita ÷ realizada', num(cp.razao) + '×', cp.razao >= 1.2 ? 'r' : cp.razao <= 0.85 ? 'g' : '', E(cp.txt)) : '') +
    `</div><p class="sm mut">Realizada: desvio-padrão dos retornos diários dos últimos 20 pregões × √252, com fechamentos de 1 ano (Yahoo via Cloudflare). Rank e percentil comparam com as ${l.n} janelas do último ano. Frequência passada não garante o que vem.</p>`;
}

/** Bloco da Grade (chamado no render). Dispara no máximo 1 pedido por ativo por dia. */
function slot(ativo, iv) {
  const a = String(ativo || '').toUpperCase().replace(/[^A-Z0-9.^=]/g, '').slice(0, 16);
  if (!a) return '';
  if (!mem.has(a)) void buscar(a);
  return `<div id="vo1305" class="vo1305" data-ativo="${E(a)}" data-iv="${iv > 0 ? iv : ''}" aria-live="polite">${corpo(a, iv)}</div>`;
}

/* Sair da Grade cancela o pedido pendente. */
w.document?.addEventListener?.('diario:render', (ev) => {
  const r = ev?.detail?.route;
  if (r && r !== 'opgrade' && ctl) { ctl.abort(); ctl = null; for (const [k, v] of mem) if (v.carregando) mem.delete(k); }
});

return Object.freeze({ versao: 1305, fechamentos, hv, hvSerie, leitura, compara, paredes, paredesHtml, slot, _mem: mem });
});
