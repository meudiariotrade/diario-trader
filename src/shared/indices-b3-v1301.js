/* v1301 — Índices B3: contribuição de cada ação em pontos e amplitude por índice (Mercado › Cotações e Pulso).
 * Composição: carteira teórica oficial da B3 servida pela borda (Cloudflare /v1/indices-b3, cache de 6 h; aqui mais 12 h no aparelho).
 * Cotações: Worker público /v1/adrs (Yahoo, com atraso). Conta exata da B3, feita no aparelho:
 *   nível = Σ(quantidade teórica × preço) ÷ redutor  →  pontos da ação = quantidade × (preço − fechamento anterior) ÷ redutor.
 * Sem Supabase, sem timers: um pedido ao abrir a aba e outro só pelo botão Atualizar (mínimo 1 min). Sair da aba cancela o pedido. */
;(function (w) {
'use strict';

/* ---------- conta pura (também usada nos testes) ---------- */
const LIMIAR_ESTAVEL = 0.005; // variação em % abaixo disso conta como estável

/** carteira {redutor, itens:[[ticker, quantidade, participação%]]} + cotas {TICKER:{px, base}} → leitura do índice. */
function calcIndice(carteira, cotas) {
  if (!carteira || !(carteira.redutor > 0) || !Array.isArray(carteira.itens)) return null;
  const R = carteira.redutor, itens = [], sem = [];
  let soma = 0, somaAnt = 0, cobertura = 0, altas = 0, baixas = 0, estaveis = 0;
  for (const [t, q, part] of carteira.itens) {
    const c = cotas?.[t];
    if (!c || !(c.px > 0) || !(c.base > 0) || !(q > 0)) { sem.push(t); continue; }
    const pts = q * (c.px - c.base) / R, v = (c.px / c.base - 1) * 100;
    soma += q * c.px; somaAnt += q * c.base; cobertura += part || 0;
    if (v > LIMIAR_ESTAVEL) altas++; else if (v < -LIMIAR_ESTAVEL) baixas++; else estaveis++;
    itens.push({ t, q, part: part || 0, px: c.px, base: c.base, v, pts });
  }
  if (!itens.length) return null;
  itens.sort((a, b) => b.pts - a.pts);
  const nivel = soma / R, anterior = somaAnt / R, pts = nivel - anterior;
  const abs = itens.reduce((s, x) => s + Math.abs(x.pts), 0);
  const top3 = [...itens].sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)).slice(0, 3);
  return {
    nivel, anterior, pts, var: (nivel / anterior - 1) * 100,
    altas, baixas, estaveis, n: itens.length, total: carteira.itens.length, sem,
    cobertura: Math.min(100, cobertura),
    itens,
    pos: itens.filter((x) => x.pts > 0).slice(0, 5),
    neg: itens.filter((x) => x.pts < 0).reverse().slice(0, 5),
    top3, concentracao3: abs > 0 ? top3.reduce((s, x) => s + Math.abs(x.pts), 0) / abs * 100 : null,
  };
}

/** Respostas do /v1/adrs → {TICKER:{px, base, at, estado}} (sem o ".SA"). */
function cotasDeAdrs(respostas) {
  const out = {};
  for (const j of respostas || []) for (const it of j?.itens || []) {
    const t = String(it?.s || '').replace(/\.SA$/, '').toUpperCase();
    const px = Number(it?.px), base = Number(it?.base);
    if (t && px > 0 && base > 0) out[t] = { px, base, at: it?.regular?.at || null, estado: it?.state || it?.phase || '', atraso: it?.atraso !== false };
  }
  return out;
}

/** Lista única de tickers de todas as carteiras, em lotes de até 40 (limite do /v1/adrs). */
function lotes(indices, tam = 40) {
  const s = [...new Set(Object.values(indices || {}).flatMap((x) => (x?.itens || []).map((i) => i[0])))].sort();
  const out = [];
  for (let i = 0; i < s.length; i += tam) out.push(s.slice(i, i + tam));
  return out;
}

const API = { versao: 1301, calcIndice, cotasDeAdrs, lotes, LIMIAR_ESTAVEL };
if (typeof module !== 'undefined' && module.exports) module.exports = API;

const d = w.document;
if (!d || !d.addEventListener) { w.DiarioIndicesB3 = Object.freeze(API); return; }

/* ---------- tela ---------- */
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const ABAS = ['lab']; // v1311: um lugar só (Mercado › Pulso), antes também em Cotações
const LS_CART = 'ib1301.carteiras', LS_SEL = 'ib1301.indice';
const TTL_CART = 12 * 3600e3, TTL_COT = 60e3;
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (v, c = 2) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const S = (v, c = 2) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c));
const cls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : '');
const seta = (v) => (v > 0 ? '▲' : v < 0 ? '▼' : '■');
const dataBR = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '—');
const hora = (t) => { try { return new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; } };

let sel = 'IBOV';
try { const s = localStorage.getItem(LS_SEL); if (/^[A-Z]{4}$/.test(s || '')) sel = s; } catch (e) { /* segue */ }
let cart = null;      // {ts, j}
let cot = null;       // {ts, mapa}
let ctrl = null, carregando = false, erro = '', ultimoClique = 0;

function lerCartLocal() {
  try { const c = JSON.parse(localStorage.getItem(LS_CART) || 'null'); if (c?.j?.indices?.IBOV && Date.now() - c.ts < TTL_CART) return c; } catch (e) { /* segue */ }
  return null;
}

async function garantirCarteira(sinal) {
  if (!cart) cart = lerCartLocal();
  if (cart) return cart;
  const r = await fetch(PUB + '/v1/indices-b3', { signal: sinal, credentials: 'omit' });
  const j = await r.json().catch(() => null);
  if (!j?.indices?.IBOV) throw new Error(r.ok ? 'composição inválida' : 'HTTP ' + r.status);
  cart = { ts: Date.now(), j };
  try { localStorage.setItem(LS_CART, JSON.stringify(cart)); } catch (e) { /* segue */ }
  return cart;
}
async function buscarCotas(indices, sinal) {
  const resp = [];
  for (const l of lotes(indices)) { // um lote por vez para não pressionar o Worker
    const r = await fetch(PUB + '/v1/adrs?s=' + encodeURIComponent(l.map((t) => t + '.SA').join(',')), { signal: sinal, credentials: 'omit' });
    if (r.ok) resp.push(await r.json().catch(() => null));
  }
  return cotasDeAdrs(resp);
}

/** v1302: nível do Ibovespa à vista pela conta da B3 (usado no preço justo do WIN). Reaproveita as cotações do card se tiverem < 1 min. */
async function nivelIbov(sinal) {
  const c = await garantirCarteira(sinal);
  let mapa = cot && Date.now() - cot.ts < TTL_COT ? cot.mapa : null;
  if (!mapa) mapa = await buscarCotas({ IBOV: c.j.indices.IBOV }, sinal);
  const x = calcIndice(c.j.indices.IBOV, mapa);
  if (!x) return null;
  const st = estadoCotas(mapa);
  return { nivel: x.nivel, anterior: x.anterior, var: x.var, cobertura: x.cobertura, n: x.n, sem: x.sem, at: st.at, rotulo: st.rot, data: c.j.indices.IBOV.data };
}

async function carregar(forcar) {
  if (carregando) return;
  if (!forcar && cot && Date.now() - cot.ts < TTL_COT && cart) return;
  carregando = true; erro = ''; pinta();
  ctrl = new AbortController();
  const sinal = ctrl.signal;
  try {
    await garantirCarteira(sinal);
    const mapa = await buscarCotas(cart.j.indices, sinal);
    if (!Object.keys(mapa).length) throw new Error('sem cotações');
    cot = { ts: Date.now(), mapa };
  } catch (e) {
    if (e?.name !== 'AbortError') erro = 'Não deu para buscar agora (' + String(e?.message || e).slice(0, 60) + ').';
  } finally { carregando = false; ctrl = null; pinta(); }
}

function estadoCotas(mapa) {
  const v = Object.values(mapa || {});
  if (!v.length) return { rot: '', at: null };
  const ats = v.map((x) => Date.parse(x.at)).filter(Number.isFinite);
  const at = ats.length ? Math.max(...ats) : null;
  const fechado = v.every((x) => /closed|post|pre/i.test(x.estado));
  return { rot: fechado ? 'FECHADO' : 'ATRASADO', at };
}

// v1313: logo da empresa em toda linha de ação (DiarioLogos; sem logo, mostra as iniciais).
const logo = (t) => { try { return w.DiarioLogos?.html?.(t, 22) || ''; } catch (e) { return ''; } };
const linhaAcao = (x) => `<li><button type="button" class="ib1301-tk" data-ib1301-tk="${E(x.t)}" aria-label="Abrir a ficha de ${E(x.t)}"><span class="ib1301-t">${logo(x.t)}<span>${E(x.t)}</span></span><span class="ib1301-v ${cls(x.v)}">${S(x.v)}%</span><b class="${cls(x.pts)}">${S(x.pts, 1)} pts</b></button></li>`;

function blocoResumo(id, c, info) {
  const pa = c.n ? c.altas / c.n * 100 : 0, pb = c.n ? c.baixas / c.n * 100 : 0;
  const parcial = c.cobertura < 99.5;
  return `<div class="ib1301-b ib1301-res"><b>${E(info.nome || id)} <small>${E(id)}</small></b>
    <div class="ib1301-kpis">
      <div class="ib1301-k"><span>Pontos do dia</span><b class="${cls(c.pts)}">${seta(c.pts)} ${S(c.pts, c.nivel >= 1000 ? 0 : 2)}</b></div>
      <div class="ib1301-k"><span>Variação</span><b class="${cls(c.var)}">${S(c.var)}%</b></div>
      <div class="ib1301-k"><span>Nível calculado</span><b>${N(c.nivel, c.nivel >= 1000 ? 0 : 2)}</b></div>
      <div class="ib1301-k"><span>Cobertura</span><b>${N(c.cobertura, 1)}%</b></div>
    </div>
    <div class="ib1301-amp" role="img" aria-label="${c.altas} em alta, ${c.baixas} em baixa e ${c.estaveis} estáveis de ${c.n} ações">
      <i class="g" style="width:${pa.toFixed(1)}%"></i><i class="r" style="width:${pb.toFixed(1)}%"></i>
    </div>
    <p class="ib1301-n"><span class="g">▲ ${c.altas} em alta</span> · <span class="r">▼ ${c.baixas} em baixa</span> · ${c.estaveis} estáveis, de ${c.n} ações.</p>
    ${c.concentracao3 != null ? `<p class="ib1301-n">${E(c.top3.map((x) => x.t).join(', '))} respondem por ${N(c.concentracao3, 0)}% da soma dos pontos movidos (altas + baixas em módulo).</p>` : ''}
    ${parcial ? `<p class="ib1301-n a">Sem cotação agora: ${E(c.sem.join(', ') || '—')}. Os pontos somam só as ${c.n} ações cotadas (${N(c.cobertura, 1)}% do índice).</p>` : ''}
  </div>`;
}

function html() {
  const topo = `<div class="ib1301-top"><b>Índices B3 · quem move os pontos</b><button type="button" class="btn s ib1301-at" data-ib1301-atualizar="1"${carregando ? ' disabled' : ''}>${carregando ? 'Buscando…' : 'Atualizar'}</button></div>`;
  const j = cart?.j, mapa = cot?.mapa;
  if (!j || !mapa) return topo + `<p class="ib1301-v">${E(erro || (carregando ? 'Buscando a composição oficial da B3 e as cotações…' : 'Toque em Atualizar para buscar.'))}</p>`;
  const ids = Object.keys(j.indices);
  if (!j.indices[sel]) sel = 'IBOV';
  const calc = {}; for (const id of ids) calc[id] = calcIndice(j.indices[id], mapa);
  const c = calc[sel], info = j.indices[sel];
  const st = estadoCotas(mapa);
  const selo = `<p class="ib1301-selo"><span class="ib1301-tag${st.rot === 'FECHADO' ? '' : ' at'}">${E(st.rot)}</span> Composição B3 de ${E(dataBR(info.data))}${info.antiga || j.antiga ? ' (última leitura guardada)' : ''} · cotações Yahoo ${st.at ? 'de ' + E(hora(st.at)) : ''}${st.rot === 'ATRASADO' ? ', com atraso' : ''}${erro ? ' · ' + E(erro) : ''}</p>`;
  if (!c) return topo + selo + `<p class="ib1301-v">Nenhuma ação do ${E(sel)} veio cotada agora. Toque em Atualizar em 1 minuto.</p>`;
  const lista = (tit, L, vaz) => `<div class="ib1301-b"><b>${E(tit)}</b>${L.length ? `<ol class="ib1301-l">${L.map(linhaAcao).join('')}</ol>` : `<p class="ib1301-v">${E(vaz)}</p>`}</div>`;
  const amp = ids.filter((id) => calc[id]).map((id) => {
    const x = calc[id], on = id === sel;
    return `<li><button type="button" class="ib1301-ix${on ? ' on' : ''}" data-ib1301-ix="${E(id)}" aria-pressed="${on}"><span class="ib1301-t">${E(id)}<small>${E(j.indices[id].nome || '')}</small></span><span class="ib1301-v ${cls(x.var)}">${S(x.var)}%</span><span class="ib1301-ab"><i class="g">▲${x.altas}</i> <i class="r">▼${x.baixas}</i></span><b>${N(x.n ? x.altas / x.n * 100 : 0, 0)}% em alta</b></button></li>`;
  }).join('');
  const todas = `<details class="ib1301-todas"><summary>Todas as ${c.n} ações do ${E(sel)} por pontos</summary><ol class="ib1301-l">${c.itens.map(linhaAcao).join('')}</ol></details>`;
  return topo + selo + `<div class="ib1301-g">${blocoResumo(sel, c, info)}${lista('Mais somaram (pts)', c.pos, 'Nenhuma ação somou pontos agora.')}${lista('Mais tiraram (pts)', c.neg, 'Nenhuma ação tirou pontos agora.')}
    <div class="ib1301-b ib1301-w"><b>Amplitude por índice</b><p class="ib1301-n">Toque num índice para ver quem move os pontos dele.</p><ul class="ib1301-amps">${amp}</ul></div></div>${todas}
    <p class="ib1301-f">Pontos = quantidade teórica × (preço − fechamento anterior) ÷ redutor, a mesma conta da B3. Estável = variação entre −0,005% e +0,005%.</p>`;
}

function pinta() {
  const el = d.getElementById('ib1301');
  if (!el) return;
  const aberto = el.querySelector('.ib1301-todas')?.open;
  w.DiarioScrollAbas?.capture?.(el);
  el.innerHTML = html();
  if (aberto) { const t = el.querySelector('.ib1301-todas'); if (t) t.open = true; }
  w.DiarioScrollAbas?.restore?.(el);
}

function montar() {
  const t = typeof tab !== 'undefined' ? tab : '', mk = typeof MKT !== 'undefined' ? MKT.tab : '';
  const existe = d.getElementById('ib1301');
  if (t !== 'mercado' || (mk && !ABAS.includes(mk))) {
    if (ctrl) { try { ctrl.abort(); } catch (e) { /* segue */ } }
    if (existe) existe.remove();
    return;
  }
  const app = d.querySelector('#app:not(.v503-fantasma)'); if (!app) return;
  const host = app.querySelector('.dt395-native-mercado') || app;
  const el = existe || d.createElement('section');
  if (!existe) { el.id = 'ib1301'; el.className = 'card ib1301'; el.setAttribute('aria-label', 'Índices B3: contribuição e amplitude'); el.innerHTML = html(); }
  const liq = d.getElementById('liq-sys-panel');
  if (liq && liq.parentNode === host) { if (liq.nextSibling !== el) liq.after(el); }
  else if (el.parentNode !== host) host.appendChild(el);
  if ((!cot || !cart) && !carregando && !erro) carregar(false);
}

d.addEventListener('click', (e) => {
  const tk = e.target.closest?.('[data-ib1301-tk]');
  if (tk) { try { w.DiarioFicha?.abrir?.(tk.dataset.ib1301Tk); } catch (er) { /* segue */ } return; }
  const ix = e.target.closest?.('[data-ib1301-ix]');
  if (ix) { sel = ix.dataset.ib1301Ix; try { localStorage.setItem(LS_SEL, sel); } catch (er) { /* segue */ } pinta(); return; }
  if (e.target.closest?.('[data-ib1301-atualizar]')) {
    if (Date.now() - ultimoClique < 60e3 && cot) { erro = 'Espere 1 minuto entre atualizações.'; pinta(); return; }
    ultimoClique = Date.now(); erro = ''; carregar(true);
  }
});
if (w.TraderUI?.onRender) w.TraderUI.onRender('indices-b3-v1301', montar);
d.addEventListener('diario:render', montar);
w.DiarioIndicesB3 = Object.freeze({ ...API, montar, carregar, html, nivelIbov, selecionado: () => sel });
})(typeof window !== 'undefined' ? window : globalThis);
