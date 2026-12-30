/* v1277 — Mesa cripto (Mercado › Mundo/Cotações/Laboratório, logo abaixo do Termômetro de Liquidez).
 * Dados: Worker público /v1/cripto (Cloudflare, cache de 5 min), um pedido ao abrir a aba e outro só pelo botão Atualizar.
 * Contas no aparelho pelo motor central (DiarioEvidenciasEngine): quadrante preço×contratos, funding ponderado com percentil,
 * zonas de liquidação ESTIMADAS. Cada número diz de qual corretora veio. Sem Supabase, sem timers; sai da aba → cancela o pedido. */
;(function (w) {
'use strict';
const d = w.document;
if (!d) return;
const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const ABAS = ['mu', 'lab']; // v1312: só em Pulso (antes também em Cotações)
const LS = 'cr1277.ativo';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (v, c = 2) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const S = (v, c = 2) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c));
const USD = (v) => { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v); return 'US$ ' + (a >= 1e9 ? N(a / 1e9, 2) + ' bi' : a >= 1e6 ? N(a / 1e6, 1) + ' mi' : a >= 1e3 ? N(a / 1e3, 0) + ' mil' : N(a, 0)); };
const PX = (v) => (v == null || !isFinite(v) ? '—' : 'US$ ' + N(v, v >= 1000 ? 0 : 2));
const cls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : '');
const hora = (t) => { try { return new Date(t * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; } };
const EV = () => w.DiarioEvidenciasEngine;

let ativo = 'BTC';
try { const a = localStorage.getItem(LS); if (a === 'ETH' || a === 'BTC') ativo = a; } catch (e) { /* segue */ }
const memo = new Map(); // ativo → {ts, j}
let ctrl = null, carregando = false, erro = '', ultimoClique = 0;

async function carregar(forcar) {
  const m = memo.get(ativo);
  if (!forcar && m && Date.now() - m.ts < 300e3) return;
  if (carregando) return;
  carregando = true; erro = ''; pinta();
  ctrl = new AbortController();
  const a = ativo;
  try {
    const r = await fetch(PUB + '/v1/cripto?ativo=' + a, { signal: ctrl.signal, credentials: 'omit' });
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.fontes)) throw new Error(r.ok ? 'resposta inválida' : 'HTTP ' + r.status);
    memo.set(a, { ts: Date.now(), j });
  } catch (e) {
    if (e?.name !== 'AbortError') erro = 'Não deu para buscar agora (' + String(e?.message || e).slice(0, 60) + ').';
  } finally { carregando = false; ctrl = null; pinta(); }
}

/* ---------- blocos ---------- */
const bloco = (tit, corpo, fonte, extra = '') => `<div class="cr1277-b${extra}"><b>${E(tit)}</b>${corpo}${fonte ? `<small class="cr1277-f">${E(fonte)}</small>` : ''}</div>`;
const kv = (k, v, c = '') => `<div class="cr1277-kv"><span>${E(k)}</span><b class="${c}">${v}</b></div>`;
const vazio = (txt) => `<p class="cr1277-v">${E(txt)}</p>`;
const ultimo = (L) => (Array.isArray(L) && L.length ? L.at(-1) : null);

function blocoQuadrante(j) {
  const eng = EV(); if (!eng?.quadranteOI || !j.preco) return bloco('Preço × contratos em aberto', vazio('Sem preço do perpétuo agora.'), '');
  const q4 = eng.quadranteOI(j.preco.h1, j.oi, 4), q24 = eng.quadranteOI(j.preco.h1, j.oi, 24);
  const linha = (q, h) => q ? `<div class="cr1277-q"><span class="cr1277-tag">${h} h</span><b>${E(q.rotulo)}</b><small>Preço <i class="${cls(q.dPreco)}">${S(q.dPreco)}%</i> · contratos <i class="${cls(q.dOi)}">${S(q.dOi)}%</i> (${USD(q.oi1)})</small></div>` : `<div class="cr1277-q"><span class="cr1277-tag">${h} h</span><small>sem contratos em aberto suficientes</small></div>`;
  const ex = [...new Set([...(q4?.corretoras || []), ...(q24?.corretoras || [])])];
  return bloco('Preço × contratos em aberto', linha(q4, 4) + linha(q24, 24) + (q4 ? `<p class="cr1277-n">${E(q4.texto)}</p>` : ''),
    'Preço: perpétuo ' + j.preco.ex + ' · contratos: ' + (ex.length ? ex.join(' + ') : '—'));
}
function blocoFunding(j) {
  const eng = EV(); const f = eng?.fundingCripto?.(j.funding, j.oiAtual);
  if (!f) return bloco('Funding', vazio('Nenhuma corretora devolveu o funding agora.'), '');
  const linhas = f.corretoras.map((c) => kv(c.ex, `${S(c.atual * 100, 4)}%${c.pct != null ? ` · <span class="cr1277-p">percentil ${N(c.pct, 0)}</span>` : ''}`, cls(c.atual))).join('');
  const amostra = f.corretoras.filter((c) => c.n).map((c) => `${c.ex}: ${c.n} taxas em ${N(c.dias, 0)} dias`).join(' · ');
  const alto = f.corretoras.filter((c) => c.pct != null && c.pct >= 90).map((c) => c.ex), baixo = f.corretoras.filter((c) => c.pct != null && c.pct <= 10).map((c) => c.ex);
  return bloco('Funding (por 8 h)', kv(f.ponderadoPorOi ? 'Média ponderada pelos contratos' : 'Média simples', `${S(f.ponderado * 100, 4)}% · ${S(f.anualizado, 1)}% ao ano`, cls(f.ponderado)) + linhas +
    (alto.length ? `<p class="cr1277-n a">Funding entre os 10% mais altos do período em ${E(alto.join(', '))}: comprados pagando caro para manter posição.</p>` : '') +
    (baixo.length ? `<p class="cr1277-n a">Funding entre os 10% mais baixos do período em ${E(baixo.join(', '))}: vendidos pagando para manter posição.</p>` : ''),
    'Percentil contra o histórico de cada corretora (' + (amostra || 'sem histórico') + ').' + (f.corretoras.some((c) => c.ex === 'Hyperliquid') ? ' Hyperliquid cobra por hora: taxa ×8 para comparar.' : '') + ' Frequência passada não é probabilidade.');
}
function blocoLS(j) {
  const L = j.ls || {}, top = ultimo(L.topBinance), vb = ultimo(L.varejoBinance);
  const soma4 = (S) => { if (!Array.isArray(S) || !S.length) return null; const fim = S.at(-1)[0], x = S.filter((r) => r[0] > fim - 4 * 3600); const b = x.reduce((s, r) => s + (r[1] || 0), 0), v = x.reduce((s, r) => s + (r[2] || 0), 0); return b > 0 && v > 0 ? b / v : null; };
  /* Só as corretoras que responderam agora; as que não responderam vão para a nota (nunca linha vazia). */
  const razoes = [['Grandes contas (Binance, por posição)', top], ['Varejo Binance (contas)', vb], ['Varejo Bybit (contas)', ultimo(L.varejoBybit)], ['Varejo OKX (contas)', ultimo(L.varejoOkx)], ['Varejo Bitget (contas)', ultimo(L.varejoBitget)]];
  const agr = [['Binance', soma4(L.takerBinance)], ['OKX', soma4(L.takerOkx)], ['Bitget', soma4(L.takerBitget)]];
  const tem = razoes.filter(([, x]) => x && Number.isFinite(x[1])), temA = agr.filter(([, x]) => x);
  const faltam = [...razoes.filter(([, x]) => !(x && Number.isFinite(x[1]))).map(([k]) => k.replace(/ \(.*\)/, '')), ...agr.filter(([, x]) => !x).map(([k]) => 'Agressão ' + k)];
  if (!tem.length && !temA.length) return bloco('Comprados ÷ vendidos', vazio('Nenhuma corretora devolveu long/short agora.'), '');
  const corpo = tem.map(([k, x]) => kv(k, N(x[1], 2), cls(x[1] - 1))).join('') + temA.map(([k, x]) => kv('Agressão compra ÷ venda, 4 h · ' + k, N(x, 2), cls(x - 1))).join('');
  const div = top && vb ? (top[1] - 1) * (vb[1] - 1) < 0 : false;
  return bloco('Comprados ÷ vendidos', corpo + (div ? `<p class="cr1277-n a">Grandes contas e varejo em lados opostos na Binance (${N(top[1], 2)} × ${N(vb[1], 2)}).</p>` : ''),
    'Razão > 1 = mais comprados. Leitura das últimas horas (1 h por ponto).' + (faltam.length ? ' Sem resposta agora: ' + faltam.join(', ') + '.' : ''));
}
function blocoPremio(j) {
  const p = j.premio, b = j.basis;
  const corpo = (p ? kv('Prêmio Coinbase (US$) × ' + (p?.usdtFonte || 'Binance') + ' (USDT)', `${S(p.pct, 3)}%`, cls(p.pct)) : kv('Prêmio Coinbase', 'sem as duas cotações agora')) +
    (b ? kv('Basis CME (futuro ÷ spot)', `${S(b.pct, 2)}%`, cls(b.pct)) + kv('Basis anualizado', b.anual != null ? `${S(b.anual, 1)}% ao ano` : 'vencimento próximo') + `<p class="cr1277-n">${N(b.dias, 0)} dias até o vencimento estimado.</p>` : kv('Basis CME', 'sem o futuro agora'));
  return bloco('Prêmio dos EUA e basis', corpo, [p ? 'Coinbase ' + PX(p.coinbase) + ' · ' + (p.usdtFonte || 'Binance') + ' ' + PX(p.usdt ?? p.binance) + '. ' + p.nota : '', b ? b.fonte + ' (contrato contínuo) contra spot ' + b.spotFonte + '; vencimento estimado na última sexta-feira do mês.' : ''].filter(Boolean).join(' '));
}
function blocoLiq(j) {
  const l = j.liq, eng = EV(), z = j.preco && eng?.zonasLiquidacao ? eng.zonasLiquidacao(j.preco.h1, j.oi) : null;
  let corpo = l && l.n ? kv('Comprados liquidados', USD(l.longUsd), 'r') + kv('Vendidos liquidados', USD(l.shortUsd), 'g') + `<p class="cr1277-n">${l.n} ordens desde ${E(hora(l.desde))}. Maior: ${USD(l.maiores[0]?.usd)} (${l.maiores[0]?.lado === 'long' ? 'comprado' : 'vendido'} a ${PX(l.maiores[0]?.px)}).</p>` : vazio('A OKX não devolveu liquidações agora.');
  if (z && (z.abaixo.length || z.acima.length)) {
    const li = (x) => `<li><span>${PX(x.px)}</span><b>${USD(x.usd)}</b></li>`;
    corpo += `<div class="cr1277-z"><span class="cr1277-tag est">ESTIMATIVA</span><div><small>Acima (vendidos)</small><ul>${z.acima.map(li).join('') || '<li>—</li>'}</ul></div><div><small>Abaixo (comprados)</small><ul>${z.abaixo.map(li).join('') || '<li>—</li>'}</ul></div></div>` +
      `<p class="cr1277-n">Hipótese: cada aumento de contratos nas últimas ${z.horas} h dividido meio a meio entre compra e venda, com alavancagem de ${z.alavancagens.join('×, ')}×. Não é dado observado.</p>`;
  }
  return bloco('Liquidações', corpo, 'Executadas: OKX (últimas 100 da API). Zonas: cálculo do app com contratos em aberto de ' + ((j.oi || []).map((x) => x.ex).join(' + ') || '—') + '.');
}
function blocoLivro(j) {
  if (!j.prof || !j.prof.length) return bloco('Profundidade do livro', vazio('Livro indisponível agora.'), '');
  const linhas = j.prof.map((p) => `<div class="cr1277-lv"><span>${E(p.ex)} <small>${E(p.par)}</small></span>` +
    kv('±1%: compra · venda', `${USD(p.bid1)} · ${USD(p.ask1)}`) + kv('±2%: compra · venda', `${USD(p.bid2)} · ${USD(p.ask2)}`) +
    kv('Desequilíbrio ±1% (compra ÷ venda)', p.ask1 > 0 ? N(p.bid1 / p.ask1, 2) : '—', p.ask1 > 0 ? cls(p.bid1 / p.ask1 - 1) : '') + '</div>').join('');
  const inc = j.prof.filter((p) => !p.completo).map((p) => p.ex);
  return bloco('Profundidade do livro (spot)', `<div class="cr1277-wg">${linhas}</div>` +
    (inc.length ? `<p class="cr1277-n">${E(inc.join(', '))}: a API não devolveu o livro até ±2%; o valor de ±2% pode estar subestimado.</p>` : ''), 'Soma em dólar das ordens a até 1% e 2% do preço médio.', ' cr1277-w');
}
function blocoTermometro(j) {
  const eng = EV(), st = j.stable, dv = j.dvol, sk = j.skew;
  const varN = (L, dias) => { if (!Array.isArray(L) || L.length < 2) return null; const fim = L.at(-1); const a = L.filter((x) => x[0] <= fim[0] - dias * 86400).at(-1); return a && a[1] > 0 ? (fim[1] / a[1] - 1) * 100 : null; };
  let corpo = '';
  if (st && st.length) { const u = st.at(-1); corpo += kv('Stablecoins em circulação', USD(u[1])) + kv('Variação 7 dias · 30 dias', `<i class="${cls(varN(st, 7))}">${S(varN(st, 7))}%</i> · <i class="${cls(varN(st, 30))}">${S(varN(st, 30))}%</i>`); }
  else corpo += kv('Stablecoins', 'sem dado agora');
  if (dv && dv.length) { const u = dv.at(-1), h = dv.map((x) => x[1]), pc = eng?.percentilDe?.(h, u[1]); corpo += kv('DVOL (vol. implícita 30 dias)', `${N(u[1], 1)}${pc != null ? ` · <span class="cr1277-p">percentil ${N(pc, 0)} em ${h.length} dias</span>` : ''}`); }
  else corpo += kv('DVOL', (j.fontes || []).some((f) => f.id === 'deribit.dvol' && !f.ok) ? 'a Deribit não respondeu ao servidor agora' : 'sem dado agora');
  if (sk) corpo += kv('Inclinação (put −10% menos call +10%)', `${S(sk.rr, 1)} pts de vol.`, sk.rr > 0 ? 'r' : 'g') + `<p class="cr1277-n">Vencimento de ${N(sk.dias, 0)} dias: put ${PX(sk.put.k)} a ${N(sk.put.iv, 1)}% · call ${PX(sk.call.k)} a ${N(sk.call.iv, 1)}%. Positivo = proteção contra queda mais cara.</p>`;
  return bloco('Termômetro de liquidez cripto', `<div class="cr1277-wg">${corpo}</div>`, 'Stablecoins: DefiLlama (oferta total em dólar). DVOL e inclinação: Deribit.', ' cr1277-w');
}

function html() {
  const m = memo.get(ativo), j = m?.j;
  const seg = `<div class="cr1277-seg" role="tablist" aria-label="Ativo">${['BTC', 'ETH'].map((a) => `<button type="button" role="tab" aria-selected="${a === ativo}" class="${a === ativo ? 'on' : ''}" data-cr1277-ativo="${a}">${a}</button>`).join('')}</div>`;
  const topo = `<div class="cr1277-top"><b>Mesa cripto</b>${seg}<button type="button" class="btn s cr1277-at" data-cr1277-atualizar="1"${carregando ? ' disabled' : ''}>${carregando ? 'Buscando…' : 'Atualizar'}</button></div>`;
  if (!j) return topo + (erro ? `<p class="cr1277-v">${E(erro)}</p>` : `<p class="cr1277-v">${carregando ? 'Buscando contratos, funding e livro nas corretoras…' : 'Toque em Atualizar para buscar.'}</p>`);
  const ok = j.fontes.filter((f) => f.ok).length, falhas = j.fontes.filter((f) => !f.ok);
  const fx = [...new Set(falhas.map((f) => f.id.split('.')[0]))];
  /* v1805: diz quem bloqueou o servidor (HTTP 451/403) e de onde vieram os blocos, em vez de só listar quem falhou. */
  const NOME = { binance: 'Binance', bybit: 'Bybit', deribit: 'Deribit', bitget: 'Bitget', okx: 'OKX', coinbase: 'Coinbase', kraken: 'Kraken', hyperliquid: 'Hyperliquid', defillama: 'DefiLlama', yahoo: 'Yahoo' };
  const nm = (x) => NOME[x] || x;
  const bloq = fx.filter((x) => falhas.some((f) => f.id.split('.')[0] === x && /HTTP (451|403)/.test(f.erro || '')));
  const outras = fx.filter((x) => !bloq.includes(x));
  const okEx = [...new Set(j.fontes.filter((f) => f.ok).map((f) => f.id.split('.')[0]))];
  const selo = `<p class="cr1277-selo">Dados de ${E(hora(Date.parse(j.em) / 1000))} · ${ok} de ${j.fontes.length} consultas responderam${okEx.length ? ' (' + E(okEx.map(nm).join(', ')) + ')' : ''}${bloq.length ? ' · ' + E(bloq.map(nm).join(', ')) + ' bloqueiam o servidor do app neste país' : ''}${outras.length ? ' · sem resposta: ' + E(outras.map(nm).join(', ')) : ''}${erro ? ' · ' + E(erro) : ''}</p>`;
  return topo + selo + `<div class="cr1277-g">${blocoQuadrante(j)}${blocoFunding(j)}${blocoLS(j)}${blocoPremio(j)}${blocoLiq(j)}${blocoLivro(j)}${blocoTermometro(j)}</div>`;
}

function pinta() {
  const el = d.getElementById('cr1277');
  if (!el) return;
  w.DiarioScrollAbas?.capture?.(el);
  el.innerHTML = html();
  w.DiarioScrollAbas?.restore?.(el);
}
function montar() {
  const t = typeof tab !== 'undefined' ? tab : '', mk = typeof MKT !== 'undefined' ? MKT.tab : '';
  const existe = d.getElementById('cr1277');
  if (t !== 'mercado' || (mk && !ABAS.includes(mk))) {
    if (ctrl) { try { ctrl.abort(); } catch (e) { /* segue */ } }
    if (existe) existe.remove();
    return;
  }
  const app = d.querySelector('#app:not(.v503-fantasma)'); if (!app) return;
  const host = app.querySelector('.dt395-native-mercado') || app;
  const el = existe || d.createElement('section');
  if (!existe) { el.id = 'cr1277'; el.className = 'card cr1277'; el.setAttribute('aria-label', 'Mesa cripto'); el.innerHTML = html(); }
  /* v1301: o card de Índices B3 entra logo depois do Termômetro; a mesa cripto vem em seguida. */
  /* v1306: o EWZ 24h entra depois dos Índices B3; a mesa cripto fica depois dele. */
  const pp = d.getElementById('pp1306'), ib0 = d.getElementById('ib1301'), ib = pp && pp.parentNode === host ? pp : ib0, liq = ib && ib.parentNode === host ? ib : d.getElementById('liq-sys-panel');
  if (liq && liq.parentNode === host) { if (liq.nextSibling !== el) liq.after(el); }
  else if (el.parentNode !== host) host.appendChild(el);
  if (!memo.has(ativo) && !carregando && !erro) carregar(false);
}

d.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-cr1277-ativo]');
  if (a) { ativo = a.dataset.cr1277Ativo; erro = ''; try { localStorage.setItem(LS, ativo); } catch (er) { /* segue */ } pinta(); carregar(false); return; }
  if (e.target.closest?.('[data-cr1277-atualizar]')) {
    if (Date.now() - ultimoClique < 60e3 && memo.has(ativo)) { erro = 'Espere 1 minuto entre atualizações (o servidor guarda 5 min).'; pinta(); return; }
    ultimoClique = Date.now(); carregar(true);
  }
});
if (w.TraderUI?.onRender) w.TraderUI.onRender('cripto-mesa-v1277', montar);
d.addEventListener('diario:render', montar);
w.DiarioCriptoMesa = Object.freeze({ versao: 1277, montar, carregar, html });
})(typeof window !== 'undefined' ? window : globalThis);
