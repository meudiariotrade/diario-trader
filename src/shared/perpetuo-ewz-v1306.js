/* v1306 — EWZ 24h (contrato perpétuo) e a tradução para Ibov, WIN e dólar (Mercado › Fluxo).
 * Fim de semana, feriado e madrugada: o perpétuo do EWZ (Hyperliquid, mercado xyz) continua negociando.
 * O app mede quanto ele andou desde o último fechamento do EWZ na NYSE e traduz para o Ibovespa e o dólar
 * pela regressão dos retornos diários do último ano (β e R² calculados no aparelho, com a amostra escrita).
 * Dados: /v1/perpetuos (borda, 20 s) e /v1/diario de EWZ, ^BVSP e BRL=X (borda, os mesmos que o Início já pede).
 * Sem Supabase e sem timers: um pedido ao abrir a aba e outro só pelo botão Atualizar (mínimo 1 min). */
;(function (w) {
'use strict';

/* ---------- conta (puro) ---------- */
const JANELA = 252;

/** Chart do Yahoo → [{d:'AAAA-MM-DD', c}] pelo fuso da própria bolsa, um fechamento por dia.
 * fx: no câmbio (BRL=X) a barra diária do Yahoo datada D traz o valor do começo do dia; o fim do dia D
 * está na barra seguinte. Com fx, cada dia recebe o valor da barra seguinte e o último recebe o preço atual
 * (meta.regularMarketPrice). Sem esse ajuste a regressão dólar × EWZ dava R² 0,001; com ele, 0,77. */
function serieDiaria(j, fx = false) {
  const r = j?.chart?.result?.[0];
  const ts = r?.timestamp, c = r?.indicators?.quote?.[0]?.close, tz = r?.meta?.exchangeTimezoneName || 'UTC';
  if (!Array.isArray(ts) || !Array.isArray(c)) return [];
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const m = new Map();
  ts.forEach((t, i) => { const v = c[i]; if (Number.isFinite(v) && v > 0) m.set(f.format(new Date(t * 1000)), v); });
  const L = [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, v]) => ({ d, c: v }));
  if (!fx) return L;
  const atual = Number(r?.meta?.regularMarketPrice);
  return L.map((x, i) => ({ d: x.d, c: i + 1 < L.length ? L[i + 1].c : atual })).filter((x) => Number.isFinite(x.c) && x.c > 0);
}

/** Retornos simples nas datas comuns (consecutivas entre si) das duas séries. */
function retornosAlinhados(a, b) {
  const mb = new Map(b.map((x) => [x.d, x.c]));
  const comuns = a.filter((x) => mb.has(x.d));
  const x = [], y = [];
  for (let i = 1; i < comuns.length; i++) {
    const p = comuns[i - 1], q = comuns[i];
    x.push(q.c / p.c - 1);
    y.push(mb.get(q.d) / mb.get(p.d) - 1);
  }
  return { x, y };
}

/** Mínimos quadrados y = α + β·x → β, α, R² e n. */
function regressao(x, y) {
  const n = Math.min(x.length, y.length);
  if (n < 30) return null;
  const mx = x.slice(0, n).reduce((s, v) => s + v, 0) / n, my = y.slice(0, n).reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  if (!(sxx > 0) || !(syy > 0)) return null;
  const beta = sxy / sxx;
  return { beta, alfa: my - beta * mx, r2: (sxy * sxy) / (sxx * syy), n };
}

/** β do Ibov e do dólar contra o EWZ no último ano de pregões comuns. */
function betas(ewz, ibov, dolar, janela = JANELA) {
  const corta = (r) => ({ x: r.x.slice(-janela), y: r.y.slice(-janela) });
  const ri = corta(retornosAlinhados(ewz, ibov)), rd = corta(retornosAlinhados(ewz, dolar));
  return { ibov: regressao(ri.x, ri.y), dolar: regressao(rd.x, rd.y) };
}

/** Movimento implícito: variação do perpétuo sobre o último fechamento do EWZ, traduzida pelos β. */
function estimar({ mark, refEwz, ibov, dolar, b }) {
  if (!(mark > 0) || !(refEwz > 0)) return null;
  const v = mark / refEwz - 1;
  const ib = b?.ibov ? b.ibov.beta * v : null, us = b?.dolar ? b.dolar.beta * v : null;
  return {
    v,
    ibovPct: ib, ibovPts: ib != null && ibov > 0 ? ibov * ib : null, ibovNivel: ib != null && ibov > 0 ? ibov * (1 + ib) : null,
    dolarPct: us, dolarNivel: us != null && dolar > 0 ? dolar * (1 + us) : null,
  };
}

/** v1805: último fechamento do EWZ na NYSE. Com o pregão aberto, regularMarketPrice já é o preço do dia: o
 * fechamento é o da última barra antes de hoje (fuso de Nova York). Fora dele (pré, pós, overnight, fechado) é o
 * próprio regularMarketPrice. → {px, em (ms ou null), d ('AAAA-MM-DD' ou null)} */
function fechamentoEwz(serie, meta, estado, hojeNY) {
  const px = Number(meta?.regularMarketPrice), em = Number(meta?.regularMarketTime) > 0 ? Number(meta.regularMarketTime) * 1000 : null;
  if (estado === 'regular' && hojeNY && Array.isArray(serie)) {
    const b = serie.filter((x) => x.d < hojeNY).at(-1);
    if (b && b.c > 0) return { px: b.c, em: null, d: b.d };
  }
  return { px: px > 0 ? px : null, em, d: null };
}
/** v1805: selo da NYSE pelo estado real da sessão (DiarioSessoes), não só aberta/fechada. */
function seloNyse(estado) {
  return ({ regular: ['NYSE ABERTA', true], pre: ['NY PRÉ-MERCADO', false], post: ['NY PÓS-MERCADO', false], overnight: ['NY OVERNIGHT', false] })[estado] || ['NYSE FECHADA', false];
}

const API = { versao: 1306, serieDiaria, retornosAlinhados, regressao, betas, estimar, fechamentoEwz, seloNyse };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
const d = w.document;
if (!d || !d.addEventListener) { w.DiarioPerpetuo = Object.freeze(API); return; }

/* ---------- tela ---------- */
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const ABAS = ['fl']; // v1312: mora em Mercado › Fluxo, junto das opções do EWZ (antes em Cotações)
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (v, c = 2) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const S = (v, c = 2) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c));
const P = (v, c = 2) => (v == null ? '—' : S(v * 100, c) + '%');
const cls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : '');
const usd = (v) => (v == null ? '—' : 'US$ ' + (v >= 1e6 ? N(v / 1e6, 1) + ' mi' : v >= 1e3 ? N(v / 1e3, 0) + ' mil' : N(v, 0)));
const hora = (t) => { try { return new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; } };

let dados = null, ctrl = null, carregando = false, erro = '', ultimoClique = 0;

async function json(url, sinal) {
  const r = await fetch(url, { signal: sinal, credentials: 'omit' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function carregar(forcar) {
  if (carregando) return;
  if (!forcar && dados && Date.now() - dados.ts < 60e3) return;
  carregando = true; erro = ''; pinta();
  ctrl = new AbortController();
  const s = ctrl.signal;
  try {
    const [pp, ewz, ib, us] = await Promise.all([
      json(PUB + '/v1/perpetuos', s),
      json(PUB + '/v1/diario?t=EWZ&range=2y', s),
      json(PUB + '/v1/diario?t=%5EBVSP&range=2y', s),
      json(PUB + '/v1/diario?t=BRL%3DX&range=2y', s),
    ]);
    const perp = (pp?.itens || []).find((x) => x.id === 'EWZ');
    if (!perp) throw new Error('perpétuo do EWZ não veio');
    const meta = (j) => j?.chart?.result?.[0]?.meta || {};
    const se = serieDiaria(ewz), si = serieDiaria(ib), su = serieDiaria(us, true);
    const ny = w.DiarioSessoes?.session?.('NYSE'), ref = fechamentoEwz(se, meta(ewz), ny?.state, ny?.date || null);
    dados = {
      ts: Date.now(), perp, consultado: pp.consultadoEm,
      refEwz: ref.px, refEm: ref.em, refDia: ref.d,
      ibov: meta(ib).regularMarketPrice, ibovEm: meta(ib).regularMarketTime * 1000,
      dolar: meta(us).regularMarketPrice,
      b: betas(se, si, su),
    };
  } catch (e) {
    if (e?.name !== 'AbortError') erro = 'Não deu para buscar agora (' + String(e?.message || e).slice(0, 60) + ').';
  } finally { carregando = false; ctrl = null; pinta(); }
}

function html() {
  const topo = `<div class="pp1306-top"><b>EWZ 24h · contrato perpétuo</b><button type="button" class="btn s" data-pp1306-atualizar="1"${carregando ? ' disabled' : ''}>${carregando ? 'Buscando…' : 'Atualizar'}</button></div>`;
  if (!dados) return topo + `<p class="pp1306-n">${E(erro || 'Buscando o perpétuo do EWZ e o histórico de 1 ano…')}</p>`;
  const { perp: p, b } = dados;
  const nyse = w.DiarioSessoes?.session?.('NYSE');
  const [rotNy, aberta] = seloNyse(nyse?.state);
  const e = estimar({ mark: p.mark, refEwz: dados.refEwz, ibov: dados.ibov, dolar: dados.dolar, b });
  const selo = `<p class="pp1306-selo"><span class="pp1306-tag${aberta ? ' ab' : ''}">${rotNy}</span> ${aberta ? 'Com a NYSE aberta o perpétuo acompanha o próprio EWZ; a leitura serve mais fora do pregão.' : 'O perpétuo segue negociando: a variação abaixo antecipa a reabertura do EWZ.'}</p>`;
  const k = (r, v, c = '', o = '') => `<div class="pp1306-k"><span>${r}</span><b class="${c}">${v}</b>${o ? `<small>${o}</small>` : ''}</div>`;
  const kpis = `<div class="pp1306-kpis">` +
    k('Perpétuo', 'US$ ' + N(p.mark), '', 'oráculo US$ ' + N(p.oraculo)) +
    k('Desde o fechamento do EWZ', e ? P(e.v) : '—', e ? cls(e.v) : '', 'fechamento US$ ' + N(dados.refEwz) + (dados.refEm ? ' · ' + hora(dados.refEm) : dados.refDia ? ' · ' + dados.refDia.slice(8, 10) + '/' + dados.refDia.slice(5, 7) : '')) +
    k('Ibov implícito', e?.ibovPct != null ? S(e.ibovPts, 0) + ' pts' : '—', e ? cls(e.ibovPct) : '', e?.ibovPct != null ? P(e.ibovPct) + ' · ' + N(e.ibovNivel, 0) + ' pts' : 'β indisponível') +
    k('Dólar implícito', e?.dolarPct != null ? 'R$ ' + N(e.dolarNivel, 4) : '—', e ? cls(e.dolarPct) : '', e?.dolarPct != null ? P(e.dolarPct) + ' sobre R$ ' + N(dados.dolar, 4) : 'β indisponível') +
    `</div>`;
  const reg = (r, nome) => r ? `${nome}: β ${(r.beta < 0 ? '−' : '') + N(Math.abs(r.beta))} · R² ${N(r.r2)} · ${r.n} pregões` : `${nome}: amostra insuficiente`;
  const win = e?.ibovPts != null ? `<p class="pp1306-n">WIN: o mini índice anda os mesmos pontos do Ibov mais a mudança do carrego (juros × dias até o vencimento), então a referência é <b class="${cls(e.ibovPts)}">${S(e.ibovPts, 0)} pts</b> sobre o último ajuste.</p>` : '';
  const mercado = `<div class="pp1306-kpis pp1306-m">` +
    k('Prêmio sobre o oráculo', P(p.premio, 3), cls(p.premio)) +
    k('Financiamento', P(p.financiamentoHora, 4) + '/h', cls(p.financiamentoHora), P(p.financiamentoAno, 1) + ' ao ano') +
    k('Posições em aberto', usd(p.posicoesUsd)) +
    k('Volume 24 h', usd(p.volume24hUsd), '', 'alavancagem máx. ' + N(p.alavancagemMax, 0) + '×') +
    `</div>`;
  return topo + selo + kpis + win + mercado +
    `<p class="pp1306-f">Ibov e dólar implícitos = β × variação do perpétuo, com β da regressão dos retornos diários contra o EWZ no último ano (${E(reg(b.ibov, 'Ibov'))}; ${E(reg(b.dolar, 'dólar'))}). R² baixo quer dizer que o EWZ explica pouco daquele movimento. O EWZ segue o MSCI Brasil em dólar, não o Ibovespa. Volume baixo no perpétuo deixa o preço mais sujeito a poucos negócios. Fonte: Hyperliquid (mercado xyz) ${dados.consultado ? 'de ' + E(hora(dados.consultado)) : ''}; fechamentos Yahoo via Cloudflare.${erro ? ' ' + E(erro) : ''}</p>`;
}

function pinta() {
  const el = d.getElementById('pp1306');
  if (!el) return;
  w.DiarioScrollAbas?.capture?.(el);
  el.innerHTML = html();
  w.DiarioScrollAbas?.restore?.(el);
}

function montar() {
  const t = typeof tab !== 'undefined' ? tab : '', mk = typeof MKT !== 'undefined' ? MKT.tab : '';
  const existe = d.getElementById('pp1306');
  if (t !== 'mercado' || (mk && !ABAS.includes(mk))) {
    if (ctrl) { try { ctrl.abort(); } catch (e) { /* segue */ } }
    if (existe) existe.remove();
    return;
  }
  const app = d.querySelector('#app:not(.v503-fantasma)'); if (!app) return;
  const host = app.querySelector('.dt395-native-mercado') || app;
  const el = existe || d.createElement('section');
  if (!existe) { el.id = 'pp1306'; el.className = 'card pp1306'; el.setAttribute('aria-label', 'EWZ 24h: contrato perpétuo'); el.innerHTML = html(); }
  const flw = d.getElementById('flwbox');
  if (flw && app.contains(flw)) { if (flw.nextElementSibling !== el) flw.after(el); }
  else if (el.parentNode !== host) host.appendChild(el);
  if (!dados && !carregando && !erro) carregar(false);
}

d.addEventListener('click', (e) => {
  if (!e.target.closest?.('[data-pp1306-atualizar]')) return;
  if (Date.now() - ultimoClique < 60e3 && dados) { erro = 'Espere 1 minuto entre atualizações.'; pinta(); return; }
  ultimoClique = Date.now(); erro = ''; carregar(true);
});
if (w.TraderUI?.onRender) w.TraderUI.onRender('perpetuo-ewz-v1306', montar);
d.addEventListener('diario:render', montar);
w.DiarioPerpetuo = Object.freeze({ ...API, montar, carregar, html });
})(typeof window !== 'undefined' ? window : globalThis);
