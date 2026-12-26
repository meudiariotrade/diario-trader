/* v1725 — Forex: calculadora de lote e força das moedas (Trades › EUA/FX › Forex › Ativos).
 * Preço das listas de Cotações (as mesmas das outras telas), saldo e alavancagem da ponte da Exness quando ela está ligada.
 * Só calcula: não envia ordem. O resultado das operações do diário continua com o câmbio informado pela pessoa. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioForex = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const MOEDAS = { USD: 'Dólar', EUR: 'Euro', GBP: 'Libra', JPY: 'Iene', CHF: 'Franco suíço', CAD: 'Dólar canadense', AUD: 'Dólar australiano', NZD: 'Dólar neozelandês' };
  const DIRETO = new Set(['EUR', 'GBP', 'AUD', 'NZD']); // cotadas como MOEDA/USD; as outras são USD/MOEDA
  const FORA = { NIKKEI: ['idx', 'TVC:NI225'], NAS100: ['idx', 'NASDAQ:NDX'], USTEC: ['idx', 'NASDAQ:NDX'], UK100: ['idx', 'TVC:UKX'], RUSSELL2000: ['idx', 'TVC:RUT'], HK50: ['idx', 'TVC:HSI'], XAUUSD: ['fx', 'OANDA:XAUUSD'], USOIL: ['cmd', 'NYMEX:CL1!'], BTCUSD: ['cri', 'BITSTAMP:BTCUSD'], ETHUSD: ['cri', 'BITSTAMP:ETHUSD'] };
  const LOTE_MIN = 0.01;
  const E = { ativo: 'EURUSD', entrada: '', stop: '', per: 'd1', todos: false }; try { const g = JSON.parse(w.localStorage?.getItem('diario-forex-lote') || 'null'); if (/^[A-Z0-9]{5,11}$/.test(g?.ativo || '')) E.ativo = g.ativo; } catch { /* sem armazenamento */ }
  const H = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const N = (v, c = 2) => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—'), U = (v) => 'US$ ' + N(v, 2);
  /** Número digitado com vírgula ou ponto. */
  const num = (t) => { const s = String(t ?? '').trim().replace(/\s/g, ''); const v = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return s && Number.isFinite(v) ? v : NaN; };
  const casas = (sym, px) => (/JPY$/.test(sym) ? 3 : px >= 100 ? 2 : px >= 10 ? 3 : 5);

  /* ---------- contas ---------- */
  /** Quantos dólares vale 1 unidade da moeda. */
  function emDolar(m, px) { if (!m || m === 'USD') return 1; if (m === 'HKD') return 1 / 7.8; const p = px(DIRETO.has(m) ? m + 'USD' : 'USD' + m); return p > 0 ? (DIRETO.has(m) ? p : 1 / p) : NaN; }
  /** Força de cada moeda: média de quanto ela andou contra as outras sete, em %. var(par) devolve a variação do par com o dólar. */
  function forca(vari) {
    const r = { USD: 0 }; for (const m of Object.keys(MOEDAS)) { if (m === 'USD') continue; const v = vari(DIRETO.has(m) ? m + 'USD' : 'USD' + m); if (!Number.isFinite(v)) return null; r[m] = DIRETO.has(m) ? v / 100 : 1 / (1 + v / 100) - 1; }
    const k = Object.keys(r); return k.map((a) => ({ m: a, v: (k.filter((b) => b !== a).reduce((s, b) => s + ((1 + r[a]) / (1 + r[b]) - 1), 0) / (k.length - 1)) * 100 })).sort((a, b) => b.v - a.v);
  }
  /** Tamanho da posição pelo risco. O lote é arredondado para baixo: o risco nunca passa do pedido. */
  function lote({ entrada, stop, risco, contrato, cambio, alav, base = NaN }) {
    const dist = Math.abs(entrada - stop); if (!(entrada > 0) || !(stop > 0) || !(risco > 0) || !(contrato > 0) || !(cambio > 0)) return { falta: 1 }; if (!(dist > 0)) return { igual: 1 };
    const porLote = dist * contrato * cambio, l = Math.floor((risco / porLote) * 100 + 1e-7) / 100, lado = stop < entrada ? 'C' : 'V', valor = contrato * (Number.isFinite(base) ? base : entrada * cambio);
    if (l < LOTE_MIN) return { minimo: porLote * LOTE_MIN, porLote, lado };
    return { lotes: l, risco: l * porLote, porLote, lado, margem: alav > 0 ? (l * valor) / alav : NaN, valor: l * valor, alvo2: lado === 'C' ? entrada + 2 * dist : entrada - 2 * dist, ganho2: 2 * l * porLote };
  }

  /* ---------- dados do app ---------- */
  let FONTE = null; // v1730: no Terminal as listas vêm dele
  const lista = (k) => { if (FONTE) return FONTE(k) || []; try { return (typeof CQ !== 'undefined' ? CQ : w.CQ)?.d?.[k]?.itens || []; } catch { return []; } }; // eslint-disable-line no-undef
  const item = (sym) => { const [k, s] = FORA[sym] || ['fx', 'FX:' + sym]; return lista(k).find((x) => x.s === s && x.px > 0) || null; };
  /** Preço de agora. Par que a lista não tem sai da conta entre os dois pares com o dólar. */
  function preco(sym) {
    const i = item(sym); if (i) return i.px; if (FORA[sym] || !/^[A-Z]{6}$/.test(sym)) return NaN;
    const a = sym.slice(0, 3), b = sym.slice(3), so = (s) => item(s)?.px ?? NaN; if (!MOEDAS[a] || !MOEDAS[b]) return NaN; return emDolar(a, so) / emDolar(b, so);
  }
  const catalogo = () => { try { return AS; } catch { return []; } }; // eslint-disable-line no-undef
  const cfg = (k, d) => { try { const v = S.ax?.[k]; return v === undefined || v === '' ? d : +v; } catch { return d; } }; // eslint-disable-line no-undef
  const conta = () => { const c = (w.DiarioExness?.contas?.() || []).filter((x) => x.moeda === 'USD'); return c.find((x) => x.real) || null; };
  const alavancagem = (sym, padrao) => { const c = conta(); return c?.alavancagem > 0 ? c.alavancagem : cfg(sym + '.lev', padrao); };
  /** A linha do ativo com preço e câmbio de agora, no formato do cartão antigo. Sem preço ao vivo, fica o cartão antigo. */
  function aoVivo(s, velho) {
    const [sym, , , tipo, base, cota, , pip] = s, px = preco(sym), q = emDolar(cota, preco); if (!(px > 0) || !(q > 0)) return velho;
    const cs = velho.cs, lev = alavancagem(sym, velho.lev), notional = tipo === 'fx' ? cs * emDolar(base, preco) : cs * px * q, pv = cs * pip * q; return { ...velho, px, lev, notional, margin: notional / lev, pv, risk: velho.stop * pv };
  }

  /* ---------- tela ---------- */
  function painelForca() {
    const l = forca((p) => { const i = item(p); return Number(i?.[E.per] ?? NaN); }), ab = [['d1', 'Hoje'], ['m1', 'No mês']];
    const bot = `<div class="fxl-abas" role="group" aria-label="Período">${ab.map(([k, t]) => `<button type="button" data-fxl-per="${k}" class="${E.per === k ? 'fxl-on' : ''}" aria-pressed="${E.per === k}">${t}</button>`).join('')}</div>`;
    if (!l) return bot + `<p class="fxl-n" role="status">${w.DIARIO_DEMO ? 'Desligado na demonstração.' : 'Carregando as moedas…'}</p>`;
    const max = Math.max(...l.map((x) => Math.abs(x.v)), 0.01), a = l[0].m, b = l.at(-1).m, par = [a + b, b + a].find((p) => catalogo().some((x) => x[0] === p)), parado = max < 0.05;
    return bot + `<ul class="fxl-f">${l.map((x) => `<li><span>${x.m}<small>${MOEDAS[x.m]}</small></span><i aria-hidden="true"><u class="${x.v >= 0 ? 'fxl-p' : 'fxl-m'}" style="width:${((Math.abs(x.v) / max) * 50).toFixed(1)}%"></u></i><b class="${x.v > 0 ? 'fxl-up' : x.v < 0 ? 'fxl-dn' : ''}">${x.v > 0 ? '+' : x.v < 0 ? '−' : ''}${N(Math.abs(x.v))}%</b></li>`).join('')}</ul>
<p class="fxl-n">${parado ? 'Moedas quase paradas.' : `Mais forte: ${MOEDAS[a].toLowerCase()}. Mais fraca: ${MOEDAS[b].toLowerCase()}.${par ? ` O par das duas é ${par}, em ${par.slice(0, 3) === a ? 'alta' : 'queda'}.` : ''}`} Média de quanto cada uma andou contra as outras sete. Mostra o que já aconteceu, não o próximo movimento.</p>`;
  }
  function resultado() {
    const s = catalogo().find((x) => x[0] === E.ativo); if (!s) return ''; const [sym, , , tipo, base, cota, cs] = s, agora = preco(sym), ent = E.entrada === '' ? agora : num(E.entrada), st = num(E.stop), risco = cfg('g.risco', 100), contrato = cfg(sym + '.cs', cs), lev = alavancagem(sym, s[9]);
    const r = lote({ entrada: ent, stop: st, risco, contrato, cambio: emDolar(cota, preco), alav: lev, base: tipo === 'fx' ? emDolar(base, preco) : NaN }), k = conta(), cap = k?.patrimonio > 0 ? k.patrimonio : cfg('g.cap', 0), c = casas(sym, ent), kv = (t, v, x = '') => `<div class="fxl-k"><small>${t}</small><b>${v}</b><span>${x}</span></div>`;
    if (r.falta) return `<p class="fxl-n">${!(agora > 0) && E.entrada === '' ? 'Sem preço ao vivo deste ativo agora: digite a entrada.' : !(st > 0) ? 'Digite o preço do stop para ver o lote.' : !(risco > 0) ? 'Digite quanto quer arriscar.' : 'Aguardando o câmbio para converter em dólar.'}</p>`;
    if (r.igual) return '<p class="fxl-n">O stop está igual à entrada.</p>';
    if (r.minimo) return `<p class="fxl-av" role="status">Stop longo demais para ${U(risco)}. O menor lote (0,01) já arrisca ${U(r.minimo)}. Aproxime o stop ou fique de fora.</p>`;
    const falta = cap > 0 && r.margem > cap;
    return `<div class="fxl-ks">${kv(r.lado === 'C' ? 'Compra de' : 'Venda de', N(r.lotes) + ' lote' + (r.lotes > 1 ? 's' : ''), r.lado === 'C' ? 'stop abaixo da entrada' : 'stop acima da entrada')}${kv('Perde no stop', U(r.risco), cap > 0 ? N((r.risco / cap) * 100, 1) + '% da conta' : 'sem contar o spread')}${kv('Margem usada', U(r.margem), 'alavancagem 1:' + N(lev, 0))}${kv('Alvo de 2 vezes o risco', N(r.alvo2, c), 'ganha ' + U(r.ganho2))}</div>${falta ? `<p class="fxl-av" role="status">A margem passa do saldo de ${U(cap)}. Com essa alavancagem cabem até ${N(Math.floor((cap / (r.margem / r.lotes)) * 100) / 100)} lote(s).</p>` : ''}`;
  }
  const rotPreco = () => { const p = preco(E.ativo); return p > 0 ? 'agora ' + N(p, casas(E.ativo, p)) : 'sem preço ao vivo'; };
  function cartao() {
    const g = {}; for (const x of catalogo()) (g[x[2]] ??= []).push(x); css(); const k = conta();
    return `<section class="card fxl" id="fxl"><b class="fxl-t">Calculadora de lote</b><div class="fxl-g"><label for="fxl-at">Ativo<select id="fxl-at">${Object.entries(g).map(([n, l]) => `<optgroup label="${n}">${l.map((x) => `<option value="${x[0]}"${x[0] === E.ativo ? ' selected' : ''}>${x[0]}</option>`).join('')}</optgroup>`).join('')}</select></label><label for="fxl-en"><span>Entrada <small id="fxl-ag">${rotPreco()}</small></span><input id="fxl-en" inputmode="decimal" autocomplete="off" value="${H(E.entrada)}" placeholder="preço de agora"></label><label for="fxl-st">Stop<input id="fxl-st" inputmode="decimal" autocomplete="off" value="${H(E.stop)}" placeholder="preço do stop"></label><label for="fxl-ri">Quanto arriscar (US$)<input id="fxl-ri" type="number" min="0" step="any" inputmode="decimal" value="${cfg('g.risco', 100)}"></label></div><div id="fxl-out" aria-live="polite">${resultado()}</div><p class="fxl-n">Lote arredondado para baixo, em passos de 0,01. ${k ? 'Saldo e alavancagem da sua conta Exness.' : 'Alavancagem do ajuste de cada ativo, na lista abaixo.'} O tamanho do contrato é o padrão do MetaTrader 5: confira em “Especificação” do ativo na corretora.</p></section>
<section class="card fxl"><b class="fxl-t">Força das moedas</b><div id="fxl-forca">${painelForca()}</div></section>`;
  }
  const todos = (html) => `<details class="card fxl-todos" ${E.todos ? 'open' : ''}><summary><b>Todos os ativos</b> <span class="sm mut">· margem e valor por lote, ajustes</span></summary>${html}</details>`;
  const X = 'html:root:root:root body #app#app';
  function css() {
    const d = w.document; if (!d || d.getElementById('fxl-css')) return; const s = d.createElement('style'); s.id = 'fxl-css';
    s.textContent = `${X} .fxl{font-variant-numeric:tabular-nums}${X} .fxl-t{display:block;font-size:16px;margin-bottom:12px}${X} .fxl-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:end;margin-bottom:12px}${X} .fxl-g label{min-width:0;margin:0!important;font-size:13px}${X} .fxl-g label span{display:block}${X} .fxl-g small{color:var(--gf-tx2);font-size:13px;white-space:nowrap}${X} .fxl-g :is(input,select){width:100%!important;min-height:44px!important;font-size:16px!important;margin:4px 0 0!important}
${X} .fxl-ks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}${X} .fxl-k{padding:12px;border-radius:12px;background:var(--gf-l2);min-width:0}${X} .fxl-k small,${X} .fxl-k span{display:block;font-size:13px;color:var(--gf-tx2)}${X} .fxl-k b{display:block;font:600 19px/1.5 var(--gf-mono,monospace);overflow-wrap:anywhere}${X} .fxl-k:first-child{outline:1px solid var(--gf-tx2)}
${X} .fxl-n{font-size:13px;line-height:1.5;color:var(--gf-tx2);margin:12px 0 0}${X} .fxl-av{font-size:14px;line-height:1.5;margin:12px 0 0;padding:12px;border:1px solid var(--gf-tx2);border-radius:12px}${X} #fxl-out{min-height:104px}
${X} .fxl-abas{display:flex;gap:8px;margin:0 0 8px}${X} .fxl-abas button{min-height:40px!important;padding:0 14px!important;border:1px solid var(--gf-bd)!important;border-radius:10px!important;background:var(--gf-l2)!important;color:var(--gf-tx)!important;font-size:14px!important;margin:0!important;width:auto!important}${X} .fxl-abas .fxl-on{background:var(--gf-ac)!important;border-color:var(--gf-ac)!important;color:var(--gf-ac-ink)!important}
${X} .fxl-f{list-style:none;margin:0;padding:0;min-height:288px}${X} .fxl-f li{display:grid;grid-template-columns:minmax(0,200px) minmax(0,1fr) 72px;gap:12px;align-items:center;min-height:36px;font-size:14px}${X} .fxl-f span{font-weight:600}${X} .fxl-f small{margin-left:8px;font-weight:400;font-size:13px;color:var(--gf-tx2)}${X} .fxl-f b{text-align:right;font-family:var(--gf-mono,monospace);font-weight:600}
${X} .fxl-f i{position:relative;height:10px;border-left:0;background:linear-gradient(90deg,transparent calc(50% - .5px),var(--gf-tx2) 0,var(--gf-tx2) calc(50% + .5px),transparent 0)!important}${X} .fxl-f u{position:absolute;top:0;height:0;border-top:10px solid #3fa56b}${X} .fxl-f u.fxl-p{left:50%}${X} .fxl-f u.fxl-m{right:50%;border-top-color:#d9534a}
${X} .fxl-up{color:var(--gf-up,#4ade80)!important}${X} .fxl-dn{color:var(--gf-dn,#f87171)!important}html:root:root:root[data-v427-tema=claro] body #app#app .fxl-up{color:#0f6b3a!important}html:root:root:root[data-v427-tema=claro] body #app#app .fxl-dn{color:#b3261e!important}${X} .fxl-todos>summary{min-height:40px;display:flex;align-items:center;gap:6px;cursor:pointer}
@media(max-width:760px){${X} .fxl-g,${X} .fxl-ks{grid-template-columns:repeat(2,minmax(0,1fr))}${X} .fxl-f li{grid-template-columns:44px minmax(0,1fr) 68px}${X} .fxl-f small{display:none}${X} #fxl-out{min-height:190px}}`; d.head.appendChild(s);
  }
  const poe = (id, h) => { const e = w.document.getElementById(id); if (e && e.__h !== h) { e.__h = h; e.innerHTML = h; } };
  const pinta = () => { if (!w.document.getElementById('fxl')) return; poe('fxl-out', resultado()); poe('fxl-forca', painelForca()); poe('fxl-ag', rotPreco()); };
  const LISTAS = () => [...new Set(['fx', (FORA[E.ativo] || ['fx'])[0]])];
  /** Com a tela aberta, pede as listas pelo mesmo caminho das Cotações, que já controla o intervalo e o mercado fechado. */
  function ler() { if (!w.document.getElementById('fxl') || w.document.visibilityState !== 'visible' || w.DIARIO_DEMO || typeof cqCarrega !== 'function') return; for (const k of LISTAS()) Promise.resolve(cqCarrega(k)).then(pinta, () => {}); } // eslint-disable-line no-undef
  if (w.document?.addEventListener) {
    const d = w.document;
    d.addEventListener('input', (e) => { const i = e.target.id; if (i === 'fxl-en') E.entrada = e.target.value; else if (i === 'fxl-st') E.stop = e.target.value; else if (i === 'fxl-ri') { try { (S.ax ??= {})['g.risco'] = e.target.value; } catch { return; } } else return; poe('fxl-out', resultado()); }); // eslint-disable-line no-undef
    d.addEventListener('change', (e) => { const i = e.target.id; if (i === 'fxl-at') { E.ativo = e.target.value; E.entrada = E.stop = ''; for (const x of ['fxl-en', 'fxl-st']) d.getElementById(x).value = ''; try { w.localStorage.setItem('diario-forex-lote', JSON.stringify({ ativo: E.ativo })); } catch { /* sem armazenamento */ } pinta(); ler(); } else if (i === 'fxl-ri') { try { save(); } catch { /* sem sessão */ } } }); // eslint-disable-line no-undef
    d.addEventListener('click', (e) => { const b = e.target.closest?.('[data-fxl-per]'); if (!b) return; E.per = b.dataset.fxlPer; pinta(); d.querySelector(`[data-fxl-per="${E.per}"]`)?.focus({ preventScroll: true }); });
    d.addEventListener('toggle', (e) => { if (e.target.matches?.('.fxl-todos')) E.todos = e.target.open; }, true);
    w.TraderUI?.onRender?.('forex-lote-v1725', ler); d.addEventListener('visibilitychange', ler); w.setInterval(ler, 15000);
  }
  return Object.freeze({ usarFonte: (f) => { FONTE = f; }, MOEDAS, casas, item, cartao, todos, aoVivo, forca, lote, emDolar, preco, num, _estado: E });
});
