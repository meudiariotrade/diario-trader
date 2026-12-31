/* Lote de boot (23 módulos) · SHA256 185bdaca1ca141ede7c9258ae839a7f13eb32f82bbd2ea52585112b81dcb5c7d */
/* === src/shared/inteligencia-integrada.js === */
/* Inteligência integrada — barramento local sem persistência privada nem polling.
 * Contrato: cada aba publica contexto leve e se desinscreve ao desmontar.
 * Não altera DOM, layout, rotas, cotações ou operações.
 */
(function (root) {
  'use strict';
  if (root.DiarioInteligencia) return;
  const allowed = new Set(['ativo:selecionado', 'mercado:evento', 'agenda:evento', 'analises:atualizada', 'operacoes:resumo', 'contexto:limpo']);
  const listeners = new Map();
  let selected = null;
  function normalizeTicker(value) {
    const t = String(value || '').trim().toUpperCase();
    return /^[A-Z0-9.^_-]{1,24}$/.test(t) ? t : null;
  }
  function subscribe(type, callback, signal) {
    if (!allowed.has(type) || typeof callback !== 'function') return function () {};
    if (signal && signal.aborted) return function () {};
    let set = listeners.get(type);
    if (!set) { set = new Set(); listeners.set(type, set); }
    set.add(callback);
    let active = true;
    function off() {
      if (!active) return;
      active = false;
      set.delete(callback);
      if (!set.size) listeners.delete(type);
      if (signal) signal.removeEventListener('abort', off);
    }
    if (signal) signal.addEventListener('abort', off, { once: true });
    return off;
  }
  function publish(type, payload) {
    if (!allowed.has(type)) return false;
    const callbacks = listeners.get(type);
    if (!callbacks) return true;
    for (const callback of Array.from(callbacks)) {
      try { callback(payload); } catch (_) { /* isolação entre consumidores */ }
    }
    return true;
  }
  function selectAsset(ticker, origin) {
    const t = normalizeTicker(ticker);
    if (!t) return false;
    selected = Object.freeze({ ticker: t, origin: String(origin || 'app').slice(0, 40), at: Date.now() });
    return publish('ativo:selecionado', selected);
  }
  function clearContext() { selected = null; publish('contexto:limpo', null); }
  root.DiarioInteligencia = Object.freeze({
    subscribe, publish, selectAsset, clearContext,
    getSelectedAsset: function () { return selected; },
    normalizeTicker
  });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/barra-contexto.js === */
/* v815 — Barra de contexto única: fase da sessão, relógios B3/NY, próxima virada,
 * ativo em foco, risco usado e status do dia. Fica no cabeçalho raiz, é a mesma em
 * todas as abas e não consulta rede: lê DiarioSessoes, DiarioRisco e DiarioInteligencia.
 * Atualiza pelo relógio central (1 s), só com a página visível e só o texto que mudou.
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioBarraContexto) return;
  var FOCO_KEY = 'diario-foco-v815';
  var FASES = {
    pre: ['PRÉ-MERCADO', 'pre', 'Abertura em'],
    pregao: ['PREGÃO', 'pregao', 'Fechamento em'],
    pos: ['PÓS-MERCADO', 'pos', 'Próxima fase em'],
    b3_fechada: ['B3 FECHADA', 'fechada', 'Próxima fase em'],
    cripto_macro: ['FIM DE SEMANA', 'fechada', 'Próxima fase em']
  };
  var el = null, ultimo = {}, prox = 0, proxModo = null, agLido = 0, agEventos = [], faltaRaiz = null;

  /* Próximo evento de alto impacto (BR/EUA) da agenda já guardada no aparelho; relido no máximo 1x/min. */
  function proximoEvento(now) {
    if (now - agLido > 60000) {
      agLido = now; agEventos = [];
      try {
        var raw = JSON.parse(localStorage.getItem('diario-agenda') || 'null'), v = raw && (raw.v || raw);
        [0, 1].forEach(function (k) { var e = v && v[k] && v[k].eventos; if (Array.isArray(e)) agEventos = agEventos.concat(e); });
        agEventos = agEventos.filter(function (e) { return e && e.imp >= 1 && /^(BR|US)$/.test(e.p) && e.em; })
          .map(function (e) { return { t: String(e.t || ''), at: Date.parse(e.em), p: e.p, imp: e.imp }; })
          .filter(function (e) { return isFinite(e.at); }).sort(function (a, b) { return a.at - b.at; });
      } catch (e) { agEventos = []; }
    }
    for (var i = 0; i < agEventos.length; i++) { var d = agEventos[i].at - now; if (d > -5 * 60000 && d <= 60 * 60000) return agEventos[i]; }
    return null;
  }

  function hm(ms, zona) {
    try { return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: zona }); } catch (e) { return '--:--'; }
  }
  function falta(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    if (h >= 24) return Math.floor(h / 24) + ' d ' + (h % 24) + ' h';
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0');
  }
  function corRisco(p) { return p == null ? '' : p <= 50 ? 'ok' : p <= 80 ? 'at' : 'cr'; }

  /* Ativo em foco: lembrado no aparelho e publicado no barramento para as outras abas. */
  function focoAtual() {
    var b = root.DiarioInteligencia, s = b && b.getSelectedAsset && b.getSelectedAsset();
    if (s && s.ticker) return s.ticker;
    try { return localStorage.getItem(FOCO_KEY) || ''; } catch (e) { return ''; }
  }
  function definirFoco(tk, origem) {
    var b = root.DiarioInteligencia;
    var t = b && b.normalizeTicker ? b.normalizeTicker(tk) : null;
    if (!t) return false;
    try { localStorage.setItem(FOCO_KEY, t); } catch (e) { /* segue */ }
    if (b) b.selectAsset(t, origem || 'app');
    pinta(true);
    return true;
  }

  /* v1297: bolsa dos EUA 23/5 — mostra a sessão americana ao lado do relógio de NY. */
  var ROT_NY = { overnight: 'overnight', pre: 'pré', regular: 'pregão', pos: 'pós', intervalo: 'pausa' };
  function sessaoNy(S, now) {
    try { var u = S && S.session('NYSE', now); return u && ROT_NY[u.sessao] ? ' · ' + ROT_NY[u.sessao] : ''; } catch (e) { return ''; }
  }
  /* v1705: a contagem é até a fase mudar. A próxima virada de qualquer bolsa (Nova York abre 11h30) não é o fechamento da B3. */
  function viradaDaFase(S, now, modo) {
    var t = now;
    for (var i = 0; i < 24; i++) { t = S.nextTransition(t); if (S.context(t).mode !== modo) return t; }
    return t;
  }
  function dados(now) {
    var S = root.DiarioSessoes, c = S ? S.context(now) : null;
    var f = FASES[c && c.mode] || FASES.b3_fechada;
    if (!prox || prox <= now || (c && c.mode !== proxModo)) { proxModo = c && c.mode; prox = S ? viradaDaFase(S, now, proxModo) : 0; }
    var r = null, st = null;
    try { r = root.DiarioRisco && root.DiarioRisco.hoje(); } catch (e) { r = null; }
    try { st = root.DiarioRisco && root.DiarioRisco.status && root.DiarioRisco.status(); } catch (e) { st = null; }
    var pct = null;
    if (r && r.limite > 0 && r.disponivel != null) pct = Math.max(0, Math.min(100, Math.round((r.limite - r.disponivel) / r.limite * 100)));
    return {
      fase: f[0], cls: f[1], rot: f[2], b3: hm(now, 'America/Sao_Paulo'), ny: hm(now, 'America/New_York') + sessaoNy(S, now),
      falta: prox ? falta(prox - now) : '', foco: focoAtual(), pct: pct,
      st: st ? st.label : '', stc: st ? st.st : '', why: st ? st.why : '',
      ev: proximoEvento(now)
    };
  }

  function monta() {
    if (el && el.isConnected) return el;
    var head = doc.getElementById('dt393-global-head');
    var alvo = head && head.querySelector('.dt393-topbar');
    if (!alvo) return null;
    el = doc.getElementById('dt815-ctx') || doc.createElement('div');
    el.id = 'dt815-ctx';
    el.innerHTML = '<button type="button" class="dt815-fase" data-dt815="dia"></button>' +
      '<span class="dt815-it dt815-rel">B3 <b data-k="b3"></b></span>' +
      '<span class="dt815-it dt815-rel">NY <b data-k="ny"></b></span>' +
      '<span class="dt815-it"><span data-k="rot"></span> <b data-k="falta"></b></span>' +
      '<span class="dt815-it dt815-ev" hidden><b data-k="evq"></b> <span data-k="evt"></span></span>' +
      '<span class="dt815-sp"></span>' +
      '<button type="button" class="dt815-it dt815-foco" data-dt815="foco" title="Abrir a ficha do ativo em foco" aria-label="Abrir a ficha do ativo em foco"><span class="dt815-fl">Foco</span> <b data-k="foco"></b></button>' +
      '<span class="dt815-it dt815-risco">Risco <b data-k="pct"></b><i aria-hidden="true"><u></u></i></span>' +
      '<button type="button" class="dt815-st" data-dt815="dia"></button>';
    alvo.insertAdjacentElement('afterend', el);
    ultimo = {};
    /* v1426 (auditoria 360): a contagem regressiva muda a cada segundo. O texto fica numa raiz sombra para
     * que a troca não acorde os observadores de mutação do <body> (eram ~18 reagindo 1×/s: tremor no celular). */
    faltaRaiz = null;
    try {
      var fh = el.querySelector('[data-k="falta"]');
      if (fh && typeof doc.createElement('span').attachShadow === 'function') {
        var sp = doc.createElement('span'); fh.appendChild(sp); faltaRaiz = sp.attachShadow({ mode: 'open' });
      }
    } catch (e) { faltaRaiz = null; }
    return el;
  }
  function txt(k, v) {
    if (ultimo[k] === v) return;
    ultimo[k] = v;
    if (k === 'falta' && faltaRaiz) { faltaRaiz.textContent = v; return; }
    var n = el.querySelector('[data-k="' + k + '"]');
    if (n) n.textContent = v;
  }
  /* Ativo aberto no Terminal também vira o foco do app. */
  function ligaTerminal() {
    var f = root.trRoda;
    if (typeof f !== 'function' || f.__dt815) return;
    var g = function (cmd) {
      try { var p = root.trParse && root.trParse(cmd); if (p && p.tk) definirFoco(p.tk, 'terminal'); } catch (e) { /* segue */ }
      return f.apply(this, arguments);
    };
    g.__dt815 = 1; root.trRoda = g;
  }
  function pinta(forca) {
    ligaTerminal();
    if (doc.hidden && !forca) return;
    if (!monta()) return;
    var d = dados(Date.now());
    var fb = el.querySelector('.dt815-fase');
    if (ultimo.fase !== d.fase + d.cls) { ultimo.fase = d.fase + d.cls; fb.textContent = d.fase; fb.className = 'dt815-fase f-' + d.cls; }
    txt('b3', d.b3); txt('ny', d.ny); txt('rot', d.rot); txt('falta', d.falta);
    txt('foco', d.foco || '—');
    /* v1269: sem ativo em foco o botão some (no celular o "—" empurrava o status para fora da barra). */
    var fb2 = el.querySelector('.dt815-foco'); if (fb2 && fb2.hidden !== !d.foco) fb2.hidden = !d.foco;
    txt('pct', d.pct == null ? '—' : d.pct + '%');
    var rk = d.pct + '|' + corRisco(d.pct);
    if (ultimo.rk !== rk) {
      ultimo.rk = rk;
      var ri = el.querySelector('.dt815-risco');
      ri.className = 'dt815-it dt815-risco ' + corRisco(d.pct);
      ri.querySelector('u').style.width = (d.pct || 0) + '%';
    }
    var ev = el.querySelector('.dt815-ev');
    if (d.ev) {
      var mins = Math.round((d.ev.at - Date.now()) / 60000);
      txt('evq', mins > 0 ? 'EM ' + mins + ' MIN' : 'AGORA');
      /* v1271: diz quais dos seus ativos o evento afeta (por tema). */
      var af = [];
      try { af = root.DiarioAgendaAtivos ? root.DiarioAgendaAtivos.afetaMeus(d.ev).slice(0, 3) : []; } catch (x) { af = []; }
      txt('evt', hm(d.ev.at, 'America/Sao_Paulo') + ' · ' + d.ev.t + (af.length ? ' · ' + af.join(', ') : ''));
      if (ev.hidden) ev.hidden = false;
    } else if (!ev.hidden) ev.hidden = true;
    var sb = el.querySelector('.dt815-st');
    var sk = d.st + '|' + d.stc + '|' + d.why;
    if (ultimo.st !== sk) {
      ultimo.st = sk;
      sb.textContent = d.st || '';
      sb.hidden = !d.st;
      sb.className = 'dt815-st s-' + (d.stc || 'g');
      sb.title = d.why || '';
    }
  }

  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var b = t.closest('[data-dt815]');
    if (b) {
      var go = b.getAttribute('data-dt815') === 'foco' ? 'term' : 'dia';
      if (b.hasAttribute('data-tk')) definirFoco(b.getAttribute('data-tk'), 'clique');
      var tk = focoAtual();
      /* v1266: Foco abre a ficha única do ativo (preço, posição, técnico, entre mercados, notícias);
       * o Terminal continua a um toque dentro dela ("Gráfico no Terminal"). */
      var ehBtnTerm = /terminal/i.test(String(b.textContent || b.getAttribute('title') || ''));
      if (go === 'term' && ehBtnTerm && root.DiarioTerminalPro && typeof root.DiarioTerminalPro.abrir === 'function') { root.DiarioTerminalPro.abrir({ fn: 'GIP', tk: tk || 'IBOV' }); return; }
      if (go === 'term' && tk && root.DiarioFicha && typeof root.DiarioFicha.abrir === 'function') { root.DiarioFicha.abrir(tk); return; }
      if (go === 'term' && root.DiarioTerminalPro && typeof root.DiarioTerminalPro.abrir === 'function') { root.DiarioTerminalPro.abrir({ fn: 'GIP', tk: tk || 'IBOV' }); return; }
      if (typeof root.irPara === 'function') root.irPara(go);
      return;
    }
    /* Qualquer linha ou botão com ticker (data-tk / data-ticker) vira o ativo em foco do app. */
    var a = t.closest('[data-tk],[data-ticker]');
    if (a) definirFoco(a.getAttribute('data-tk') || a.getAttribute('data-ticker'), 'clique');
  }, true);
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) { prox = 0; pinta(); } });
  root.addEventListener('diario:render', function () { pinta(true); });
  setInterval(pinta, 1000);
  var restaurado = focoAtual();
  if (restaurado && root.DiarioInteligencia && !root.DiarioInteligencia.getSelectedAsset()) root.DiarioInteligencia.selectAsset(restaurado, 'restaurado');
  root.DiarioBarraContexto = Object.freeze({ pinta: pinta, definirFoco: definirFoco, focoAtual: focoAtual });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
;
/* === src/shared/niveis-plano.js === */
/* v822 — Níveis do plano por ativo (entrada, stop, alvos), guardados no aparelho.
 * "Levar para o plano" no Técnico e no Fibonaccing grava aqui; o gráfico do Terminal desenha.
 * Sem rede e sem Supabase. Cada ativo expira em 7 dias.
 */
(function (root, doc) {
  'use strict';
  if (root.DiarioNiveis) return;
  var KEY = 'diario-niveis-v822', VALIDADE = 7 * 864e5;
  function le() { try { return JSON.parse(root.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function grava(o) { try { root.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* segue */ } }
  function tk(t) { var s = String(t || '').trim().toUpperCase(); return /^[A-Z0-9.^_-]{1,24}$/.test(s) ? s : null; }
  function num(v) { var n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v); return isFinite(n) && n > 0 ? n : null; }
  function get(t) {
    var k = tk(t), o = le(), v = k && o[k];
    if (!v) return null;
    if (Date.now() - (v.em || 0) > VALIDADE) { delete o[k]; grava(o); return null; }
    return v;
  }
  function set(t, n) {
    var k = tk(t); if (!k || !n) return false;
    var v = { entrada: num(n.entrada), stop: num(n.stop), alvos: (n.alvos || []).map(num).filter(Boolean).slice(0, 4), origem: String(n.origem || 'app').slice(0, 30), em: Date.now() };
    if (v.entrada == null && v.stop == null && !v.alvos.length) return false;
    var o = le(); o[k] = v; grava(o);
    try { root.dispatchEvent(new CustomEvent('diario:niveis', { detail: { ticker: k } })); } catch (e) { /* segue */ }
    return true;
  }
  function list() {
    var o = le(), out = [];
    Object.keys(o).forEach(function (k) { var v = get(k); if (v) out.push(Object.assign({ ticker: k }, v)); });
    return out.sort(function (a, b) { return b.em - a.em; });
  }
  function remove(t) { var k = tk(t), o = le(); if (k && o[k]) { delete o[k]; grava(o); } }
  /* Botão "Levar para o plano": data-niv822="TICKER" data-e data-s data-a="a1|a2|a3" data-o="origem". */
  if (doc) doc.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-niv822]');
    if (!b) return;
    var t = b.getAttribute('data-niv822');
    var ok = set(t, { entrada: b.getAttribute('data-e'), stop: b.getAttribute('data-s'), alvos: String(b.getAttribute('data-a') || '').split('|'), origem: b.getAttribute('data-o') });
    if (ok && root.DiarioBarraContexto) root.DiarioBarraContexto.definirFoco(t, 'plano');
    var msg = ok ? 'Níveis de ' + tk(t) + ' levados ao plano. O gráfico do Terminal já mostra entrada, stop e alvos.' : 'Sem níveis válidos para levar ao plano.';
    if (typeof root.toast === 'function') root.toast(msg);
    b.textContent = ok ? 'No plano ✓' : b.textContent;
  });
  root.DiarioNiveis = Object.freeze({ get: get, set: set, remove: remove, list: list });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
;
/* === src/shared/leitura-mercado.js === */
/* Núcleo de leitura contextual: cálculos determinísticos, sem chamadas externas.
 * Adaptadores das abas fornecem snapshots já validados; nenhum dado privado sai daqui.
 */
(function(root) {
  'use strict';
  if (root.DiarioLeituraMercado) return;
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  function surprise(event) {
    if (!event || !finite(event.actual) || !finite(event.consensus)) return null;
    const delta = event.actual - event.consensus;
    const relative = event.consensus === 0 ? null : delta / Math.abs(event.consensus) * 100;
    return Object.freeze({ delta, relative, direction: delta > 0 ? 'acima' : delta < 0 ? 'abaixo' : 'igual' });
  }
  function provenance(record, now) {
    if (!record || typeof record !== 'object' || !record.source || !record.timestamp) return Object.freeze({ status: 'sem_fonte', ageMs: null });
    const stamp = Date.parse(record.timestamp);
    const age = (finite(now) ? now : Date.now()) - stamp;
    if (!Number.isFinite(stamp) || age < -60000) return Object.freeze({ status: 'data_invalida', ageMs: null });
    const ttl = finite(record.ttlMs) && record.ttlMs >= 0 ? record.ttlMs : 15 * 60000;
    return Object.freeze({ status: age > ttl ? 'desatualizado' : 'atual', ageMs: age });
  }
  function related(items, ticker, limit) {
    const t = String(ticker || '').toUpperCase();
    if (!/^[A-Z0-9.^_-]{1,24}$/.test(t)) return [];
    const max = Math.max(0, Math.min(50, Number.isInteger(limit) ? limit : 10));
    return (Array.isArray(items) ? items : [])
      .filter(x => x && Array.isArray(x.tickers) && x.tickers.some(y => String(y).toUpperCase() === t))
      .slice(0, max);
  }
  function tradeStats(trades) {
    const closed = (Array.isArray(trades) ? trades : []).filter(t => t && t.status === 'closed' && finite(t.pnl));
    const wins = closed.filter(t => t.pnl > 0);
    const losses = closed.filter(t => t.pnl < 0);
    const sum = a => a.reduce((n, t) => n + t.pnl, 0);
    const gain = sum(wins), loss = sum(losses);
    return Object.freeze({
      count: closed.length, wins: wins.length, losses: losses.length,
      breakeven: closed.length - wins.length - losses.length,
      net: sum(closed), winRate: closed.length ? wins.length / closed.length : null,
      profitFactor: loss < 0 ? gain / Math.abs(loss) : null
    });
  }
  root.DiarioLeituraMercado = Object.freeze({ surprise, provenance, related, tradeStats });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/interpretacao-sessao.js === */
/* Classificações descritivas locais: nenhum preço, probabilidade ou causalidade fabricada. */
(function(root){
 'use strict';if(root.DiarioInterpretacao)return;
 const finite=x=>typeof x==='number'&&Number.isFinite(x);
 const day=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
 function flow(rows,now=Date.now()){
  const seen=new Set(),all=(Array.isArray(rows)?rows:[]).filter(r=>r&&day(r.d)&&(!root.DiarioSessoes||root.DiarioSessoes.tradingDay('B3',r.d)===true)&&finite(r.est)&&Date.parse(r.d+'T00:00:00Z')<=now).sort((a,b)=>b.d.localeCompare(a.d)).filter(r=>!seen.has(r.d)&&seen.add(r.d)).slice(0,65);
  const n=all.length,sum=n=>all.slice(0,n).reduce((s,r)=>s+r.est,0),mean=a=>a.reduce((s,r)=>s+r.est,0)/a.length;
  const latest=all[0],windows=Object.fromEntries([5,10,20].map(k=>[k,n>=k?sum(k):null]));
  let classification='amostra_insuficiente',text='Amostra insuficiente: são necessários pelo menos 20 pregões válidos para classificar tendência.';
  // scale calculado separadamente para preservar unidades (R$ milhões).
  const abs=n>=20?all.slice(0,20).reduce((s,r)=>s+Math.abs(r.est),0)/20:0;
  const contiguous=n>=20&&(!root.DiarioSessoes||all.slice(0,19).every((r,i)=>root.DiarioSessoes.adjacent('B3',r.d,-1)===all[i+1].d));
  if(contiguous){
   const a=mean(all.slice(0,5)),b=mean(all.slice(5,10)),threshold=Math.max(abs*0.15,1);
   const positives=all.slice(0,10).filter(x=>x.est>0).length;
   if(a>threshold&&b>0&&positives>=7){classification='entradas_sustentadas';text='Entradas predominam em duas janelas de cinco pregões, com pelo menos sete saldos positivos nos dez mais recentes. O padrão pode mudar.';}
   else if(Math.abs(a)<=threshold){classification='estabilizacao';text='Os saldos recentes se aproximaram do equilíbrio. Há sinais de estabilização, ainda insuficientes para confirmar reversão sustentada.';}
   else if(a<0&&b<0&&a>b+threshold){classification='desaceleracao_saidas';text='As saídas recentes perderam intensidade em relação aos cinco pregões anteriores. Ainda não há confirmação de reversão sustentada.';}
   else if(a<0&&a<b-threshold){classification='aceleracao_saidas';text='A média das saídas aumentou em intensidade nos cinco pregões recentes em comparação com a janela anterior.';}
   else if(a>0&&b<=0){classification='possivel_reversao';text='O saldo dos cinco pregões recentes ficou positivo após uma janela negativa ou neutra. Um único dia positivo não confirma reversão; falta persistência.';}
   else {classification='sem_confirmacao';text='Fluxo sem mudança sustentada confirmada entre as janelas recentes.';}
  }
  const month=latest?.d.slice(0,7),mes=all.filter(x=>x.d.startsWith(month||'!'));
  const daysOld=latest?Math.floor((now-Date.parse(latest.d+'T12:00:00Z'))/86400000):null;
  return {n,classification,text,windows,last:latest||null,monthObserved:mes.reduce((s,r)=>s+r.est,0),monthComplete:!!mes.length&&!!root.DiarioSessoes&&root.DiarioSessoes.adjacent('B3',mes.at(-1).d,-1)?.slice(0,7)!==month,daysOld,
   warning:'Fluxo diário divulgado com defasagem; não representa fluxo intradiário. Acumulado refere-se à amostra disponível.'};
 }
 function sentiment(current,history,method){
  if(!current||!finite(current.value)||current.value<0||current.value>100||!day(current.date)||!method)return null;
  const rows=(history||[]).filter(x=>x&&finite(x.value)&&x.value>=0&&x.value<=100&&day(x.date)&&x.date<current.date&&x.method===method).sort((a,b)=>b.date.localeCompare(a.date));
  const prev=rows[0],week=rows.find(x=>Date.parse(current.date)-Date.parse(x.date)>=7*86400000);
  const delta=prev?current.value-prev.value:null;
  /* v811: aceleração = variação do dia menos a variação do dia anterior (mesma metodologia, datas próximas). */
  const prev2=rows[1],close=(a,b)=>a&&b&&Date.parse(a.date)-Date.parse(b.date)<=4*86400000;
  const daily=prev&&Date.parse(current.date)-Date.parse(prev.date)<=4*86400000?delta:null;
  const before=close(prev,prev2)?prev.value-prev2.value:null;
  const accel=daily!=null&&before!=null?daily-before:null;
  const accelText=accel==null?'Aceleração não calculável (faltam leituras consecutivas na mesma metodologia).':
    Math.abs(accel)<1?'Ritmo de mudança estável em relação ao dia anterior.':
    daily>0&&accel>0?'A melhora ganhou ritmo em relação ao dia anterior.':daily>0?'A melhora perdeu ritmo em relação ao dia anterior.':
    daily<0&&accel<0?'A piora ganhou ritmo em relação ao dia anterior.':daily<0?'A piora perdeu ritmo em relação ao dia anterior.':'Sem variação no dia.';
  return {value:current.value,date:current.date,method,daily,accel,accelText,weekly:week&&Date.parse(current.date)-Date.parse(week.date)<=10*86400000?current.value-week.value:null,
   text:current.value<25&&delta>0?'Permanece em medo extremo, mas a melhora indica redução da pressão pessimista; não confirma reversão.':delta>0?'Sentimento melhorou na mesma metodologia, sem confirmar direção dos preços.':delta<0?'Sentimento piorou na mesma metodologia; avaliar preços e fluxo antes de concluir.':'Sem mudança comparável confirmada.'};
 }
 /* v811: divergência entre fluxo estrangeiro (R$ mi, B3, defasado) e a variação do Ibovespa nas mesmas datas.
    closes: [{d:'AAAA-MM-DD', c:fechamento}] de um referencial do índice (ex.: BOVA11). Só datas idênticas contam. */
 function flowDivergence(rows,closes,ref){
  const px=new Map();for(const x of closes||[])if(x&&day(x.d)&&finite(x.c)&&x.c>0)px.set(x.d,x.c);
  const f=flow(rows);
  const seen=new Set(),all=(Array.isArray(rows)?rows:[]).filter(r=>r&&day(r.d)&&finite(r.est)&&px.has(r.d)&&!seen.has(r.d)&&seen.add(r.d)).sort((a,b)=>b.d.localeCompare(a.d));
  const dates=[...px.keys()].sort().reverse();
  const out={ref:ref||'referencial do Ibovespa',aligned:all.length,windows:[],warning:'Fluxo diário divulgado com defasagem; comparação de mesmas datas, sem causalidade.'};
  if(all.length<5){out.text='Amostra insuficiente: menos de 5 pregões com fluxo e fechamento do índice na mesma data.';out.classification='amostra_insuficiente';return out;}
  const scale=all.slice(0,20).reduce((s,r)=>s+Math.abs(r.est),0)/Math.min(20,all.length);
  for(const k of [5,10,20]){
   if(all.length<k)continue;
   const win=all.slice(0,k),last=win[0].d,first=win[k-1].d;
   const iFirst=dates.indexOf(first),base=dates[iFirst+1];
   if(!base)continue;
   const ret=(px.get(last)/px.get(base)-1)*100,sum=win.reduce((s,r)=>s+r.est,0);
   const weak=Math.abs(ret)<0.5||Math.abs(sum)<scale*0.5;
   out.windows.push({k,flow:sum,ret,state:weak?'neutro':Math.sign(ret)!==Math.sign(sum)?'divergencia':'convergencia',from:base,to:last});
  }
  const main=out.windows.at(-1);
  if(!main){out.text='Sem janela comparável.';out.classification='amostra_insuficiente';return out;}
  out.classification=main.state;
  out.text=main.state==='divergencia'?(main.flow<0?'Em '+main.k+' pregões o índice subiu apesar das saídas de estrangeiros: divergência. Pode refletir compras de outros investidores; não indica direção futura.':'Em '+main.k+' pregões o índice caiu apesar das entradas de estrangeiros: divergência. Não indica direção futura.')
   :main.state==='convergencia'?'Em '+main.k+' pregões fluxo estrangeiro e índice andaram no mesmo sentido (convergência).'
   :'Em '+main.k+' pregões a variação do índice ou do fluxo foi pequena demais para falar em divergência.';
  out.flowClass=f.classification;
  return out;
 }
 function surprise(e){
  if(!e||!finite(e.actual)||!finite(e.consensus)||!e.unit||e.unit!==e.consensusUnit||!e.period||e.period!==e.consensusPeriod||!e.source||!Number.isFinite(Date.parse(e.publishedAt)))return null;
  const delta=e.actual-e.consensus;return {delta,direction:delta>0?'acima':delta<0?'abaixo':'igual',unit:e.unit,previous:finite(e.previous)?e.previous:null,revised:finite(e.revised)?e.revised:null,note:'Surpresa do indicador não define impacto favorável ou desfavorável sobre um ativo.'};
 }
 function calendarSurprise(event,collectedAt){
  function value(raw){
   if(typeof raw==='number'&&finite(raw))return {value:raw,unit:'unidade do indicador'};
   const m=/^([+-]?\d+(?:[.,]\d+)?)\s*(%|K|M|B|pontos|pts)?$/i.exec(String(raw??'').trim());
   return m?{value:Number(m[1].replace(',','.')),unit:(m[2]||'unidade do indicador').toUpperCase()}:null;
  }
  const a=value(event?.atual),c=value(event?.proj),p=value(event?.ant);
  if(!a||!c||!event?.per)return null;
  return surprise({actual:a.value,consensus:c.value,unit:a.unit,consensusUnit:c.unit,period:event.per,consensusPeriod:event.per,
   source:event.fonte||'TradingView (calendário existente)',publishedAt:collectedAt,previous:p?.unit===a.unit?p.value:null});
 }
 /* v811: ruído ampliado — loterias, apostas, horóscopo, publieditorial, celebridades/esportes e colunas pessoais. */
 const noise=/\b(loterias?|mega.?sena|lotof[aá]cil|quina|dupla.sena|timemania|\+milion[aá]ria|resultado do sorteio|hor[oó]scopo|horoscope|signo|moneyist|dear penny|conte[uú]do patrocinado|publieditorial|patrocinado|advertorial|sponsored|bbb|novela|celebridade|fofoca|futebol|brasileir[aã]o|campeonato|receita de|cupom de desconto|black friday:? ofertas)\b/i;
 function prioritize(events,context,now=Date.now(),anchor){
  const seen=new Set(),cut=Math.max(now-7*86400000,Number.isFinite(anchor)?anchor:now-48*3600000);
  return (events||[]).filter(e=>{
   const ts=Date.parse(e?.ultimaAtualizacao),source=e?.fontes?.find(f=>/^https:\/\//.test(f?.url));
   const key=String(e?.titulo||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
   if(!source||!key||noise.test(e.titulo)||!finite(ts)||ts<cut||ts>now+60000||seen.has(e.id||key)||seen.has(key))return false;
   seen.add(e.id||key);seen.add(key);return true;
  }).map(e=>({...e,epistemic:['CVM','SEC'].includes(e.fontes?.at(-1)?.nome)?'fato_documentado':'informacao_publicada',score:(e.prioridade==='alta'?30:0)+((context?.mode==='cripto_macro'&&/cripto|macro|politica_economica/.test(e.tema))?20:0)+Math.max(0,10-(now-Date.parse(e.ultimaAtualizacao))/3600000)})).sort((a,b)=>b.score-a.score).slice(0,12);
 }
 function adrScenario(event,quotes,context,now=Date.now()){
  const direct=event?.relacoes?.diretos||event?.tickers||[],map={VALE3:'VALE',PETR3:'PBR',PETR4:'PBR.A',ITUB4:'ITUB',BBDC4:'BBD'};
  const ticker=direct.find(t=>map[t]);if(!ticker)return null;
  const symbol=map[ticker],q=(quotes||[]).find(q=>q.s===symbol),ts=Date.parse(q?.priceAt||q?.horarioPreco||''),published=Date.parse(event.ultimaAtualizacao);
  const valid=!!q&&({reg:'regular',pre:'pre',post:'post'}[q.state]===context?.us?.state)&&q.sessionDate===context?.us?.date&&finite(q.px)&&q.px>0&&finite(ts)&&ts>=published&&ts<=now&&now-ts<20*60000&&['regular','pre','post'].includes(context?.us?.state);
  return {ticker,symbol,validQuote:valid,publishedAt:event.ultimaAtualizacao,
   text:valid?'Há cotação americana identificada após a publicação; simultaneidade não demonstra causalidade.':'Sem negócio americano válido e sincronizado após o comunicado; não atribuir reação de preço.',
   scenario:'Se a informação alterar perspectivas e for confirmada por minério/petróleo, câmbio e mercado global, poderá influenciar a próxima abertura. Reavaliar se houver novo comunicado, reversão das referências ou baixa liquidez.',
   parity:null,note:'Paridade indisponível sem razão ADR/ação oficial vigente, câmbio e preços sincronizados. Não converter variação da ADR em previsão exata da ação.'};
 }
 root.DiarioInterpretacao=Object.freeze({isNoise:t=>noise.test(String(t||'')),flow,flowDivergence,sentiment,surprise,calendarSurprise,prioritize,adrScenario,noise});
})(typeof window!=='undefined'?window:globalThis);
;
/* === src/shared/cache-publico.js === */
/* Cache único de GETs públicos. Nunca aceita posições, tokens ou corpos personalizados.
 * Um consumidor cancelado não cancela os demais; último consumidor aborta a rede. */
(function(w){
 'use strict';if(w.DiarioPublico)return;
 const base='https://diario-trader.lucianosilva43567.workers.dev';
 const paths=new Set(['/v2/eventos','/v1/mercado','/v1/fluxo','/v1/agenda?semana=0','/v1/agenda?semana=1','/v1/sentimento','/v1/juros','/v1/analogia','/v1/extras','/v1/macro?modo=sazonal','/v1/macro?modo=sazonal_us','/v1/focus-ipca']);
 const memory=new Map(),pending=new Map();let dbPromise;let memoryQueue=Promise.resolve();
 function db(){if(!w.indexedDB)return Promise.resolve(null);if(!dbPromise)dbPromise=new Promise(resolve=>{
  const r=w.indexedDB.open('diario-contexto-publico-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');
  r.onerror=()=>resolve(null);r.onblocked=()=>resolve(null);r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result);};
 });return dbPromise;}
 async function read(key){const d=await db();if(!d)return null;return new Promise(resolve=>{try{const r=d.transaction('snapshots').objectStore('snapshots').get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>resolve(null);}catch{resolve(null)}});}
 async function save(key,value){const d=await db();if(!d)return;try{const tx=d.transaction('snapshots','readwrite');tx.objectStore('snapshots').put(value,key);}catch(_){}}
 function join(job,signal){return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new DOMException('Aborted','AbortError'));return;}
  const token={};job.users.add(token);let done=false;
  function end(){if(done)return;done=true;job.users.delete(token);signal?.removeEventListener('abort',abort);}
  function abort(){end();if(!job.users.size)job.abort.abort();reject(new DOMException('Aborted','AbortError'));}
  signal?.addEventListener('abort',abort,{once:true});job.promise.then(v=>{if(!done){end();resolve(v);}},e=>{if(!done){end();reject(e);}});
 });}
 function get(path,{signal,ttl=120000}={}){
  if(!paths.has(path)&&!/^\/v1\/series\?serie=[a-z0-9]{2,20}&desde=\d{4}$/.test(path))return Promise.reject(Error('Rota pública não permitida'));
  if(signal?.aborted)return Promise.reject(new DOMException('Aborted','AbortError'));
  const hot=memory.get(path);
  if(hot&&Date.now()>=hot.at&&Date.now()-hot.at<ttl)return Promise.resolve(hot.data);
  let job=pending.get(path);
  if(!job||job.abort.signal.aborted){
   job={users:new Set(),abort:new AbortController()};pending.set(path,job);
   job.promise=(async()=>{
    let cached=memory.get(path);
    try{
     if(!cached){cached=await read(path);if(cached)memory.set(path,cached);}
     if(job.abort.signal.aborted)throw new DOMException('Aborted','AbortError');
     if(cached&&Date.now()>=cached.at&&Date.now()-cached.at<ttl)return cached.data;
     const r=await fetch(base+path,{method:'GET',credentials:'omit',mode:'cors',cache:'default',signal:job.abort.signal});
     if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();
     if(!data||typeof data!=='object')throw Error('Snapshot inválido');
     if(path==='/v2/eventos'&&!Array.isArray(data.eventos)||path==='/v1/mercado'&&!data.mercados||path==='/v1/fluxo'&&!Array.isArray(data.linhas))throw Error('Contrato público inválido');
     const value={at:Date.now(),data};memory.set(path,value);void save(path,value);return data;
    }catch(e){if(e.name!=='AbortError'&&cached)return {...cached.data,desatualizado:true,cacheOffline:true};throw e;}
    finally{if(pending.get(path)===job)pending.delete(path);}
   })();
  }
  return join(job,signal);
 }
 // A âncora é a sessão B3, não o dia civil. Apenas eventos públicos e cotações com fonte.
 function remember(context,events,market){
  const run=()=>rememberSnapshot(context,events,market);const result=memoryQueue.then(run,run);memoryQueue=result.catch(()=>null);return result;
 }
 async function rememberSnapshot(context,events,market){
  const anchor=context?.anchorDate;if(!anchor)return null;
  const key='memoria',old=await read(key),same=old?.anchorDate===anchor;
  const start=Date.parse(context.anchorAt||anchor+'T23:59:59Z'),all=[...(same?old.eventos||[]:[]),...(events||[])];
  const seen=new Map();for(const e of all){const t=Date.parse(e?.ultimaAtualizacao);if(e?.id&&t>=start&&t<=Date.now()+60000&&e.fontes?.some(f=>/^https:\/\//.test(f?.url)))seen.set(e.id,e);}
  const quoteRows=[...(market?.mercados?.grupos||[]).flatMap(g=>g.itens||[]),...(market?.adrs||[])];
  const quotes=quoteRows.filter(q=>Number.isFinite(q.px)&&q.px>0&&q.priceAt&&q.source).slice(0,35);
  const next={version:1,anchorDate:anchor,at:new Date().toISOString(),eventos:[...seen.values()].sort((a,b)=>b.ultimaAtualizacao.localeCompare(a.ultimaAtualizacao)).slice(0,100),quotes,
   baseline:same?old.baseline||null:null,note:'Referência da última sessão brasileira. Sem fechamento sincronizado não calcular retorno acumulado entre sessões.'};
  await save(key,next);return next;
 }
 /* v824: ADRs sob demanda pela Cloudflare (cotação pública, cache de borda de 20 s). */
 async function adrs(symbols,signal){
  const lista=[...new Set((symbols||[]).map(x=>String(x||'').toUpperCase().replace(/[^A-Z0-9.\-]/g,'').slice(0,12)).filter(Boolean))].slice(0,40);
  if(!lista.length)return {itens:[],erros:[]};
  const r=await fetch(base+'/v1/adrs?s='+encodeURIComponent(lista.join(',')),{credentials:'omit',mode:'cors',signal:signal||AbortSignal.timeout(2e4)});
  if(!r.ok)throw Error('HTTP '+r.status);return r.json();
 }
 /* v891: Cloudflare absorve os dados publicos; replay autenticado consulta D1, com fallback legado.
  * Diagnosticos privados e EWZ sem 20 dias de IV mantem as rotas originais. */
 const rotas836={
  precos:b=>({q:'/v1/precos?br='+encodeURIComponent((b.br||[]).join(','))+'&us='+encodeURIComponent((b.us||[]).join(',')),ok:j=>Object.keys(j.br||{}).length||Object.keys(j.us||{}).length}),
  candles:b=>b.modo==='replay'?{q:'/v1/replay?'+['ativo','sub','intervalo','pregao'].filter(k=>b[k]!=null&&b[k]!=='').map(k=>k+'='+encodeURIComponent(b[k])).join('&'),auth:true,ok:j=>Array.isArray(j.candles)&&j.candles.length>0}:{q:'/v1/candles?'+['ativo','sub','intervalo','de','ate','revista'].filter(k=>b[k]!=null&&b[k]!=='').map(k=>k+'='+encodeURIComponent(b[k])).join('&'),ok:j=>Array.isArray(j.candles)},
  macro:b=>b.modo==='diag'?null:{q:'/v1/macro?modo='+encodeURIComponent(b.modo||'')+'&aba='+encodeURIComponent(b.aba||'')+'&semana='+encodeURIComponent(b.semana??''),ok:j=>j&&!j.error},
  ewz:b=>b.acao&&b.acao!=='agora'?null:{q:'/v1/ewz?venc='+encodeURIComponent(b.venc||''),ok:j=>j&&j.spot&&j.vol&&j.vol.nHist>=20}
 };
 if(typeof w.fetch==='function'&&!w.fetch.__v891){
  const nativo=w.fetch.bind(w);
  const novo=async function(input,init){
   try{
    const url=typeof input==='string'?input:input?.url||'',m=/\/functions\/v1\/(precos|candles|macro|ewz)$/.exec(url);
    if(m&&String(init?.method||'').toUpperCase()==='POST'&&!w.DIARIO_DEMO){
     const r0=rotas836[m[1]](JSON.parse(init.body||'{}'));
     if(r0){
      if(r0.auth&&typeof tok==='function')await tok().catch(()=>{});
      const token=r0.auth&&(typeof SESS!=='undefined'&&SESS?.at);
      if(r0.auth&&!token)throw Error('sessao_necessaria');
      const r=await nativo(base+r0.q,{credentials:'omit',mode:'cors',...(r0.auth?{headers:{Authorization:'Bearer '+token}}:{}),signal:init.signal||AbortSignal.timeout(20000)});
      if(r.ok){const j=await r.json();if(r0.ok(j))return new Response(JSON.stringify(j),{status:200,headers:{'Content-Type':'application/json'}});}
     }
    }
   }catch(e){if(e&&e.name==='AbortError'&&init?.signal?.aborted)throw e;}
   return nativo(input,init);
  };
  novo.__v891=1;w.fetch=novo;
 }
 w.DiarioPublico=Object.freeze({get,peek:path=>memory.get(path)?.data||null,remember,read,adrs,inspect:()=>({pending:pending.size,cached:[...memory.keys()]})});
})(typeof window!=='undefined'?window:globalThis);


/* v1026 — leitura canônica dos ativos do painel. Reutiliza CQ/cqPf e a Cloudflare;
 * não cria conexões, timers, consultas Supabase ou preços sintéticos. */
(function(w){
 'use strict';
 if(w.DiarioMarketData)return;
 const specs=Object.freeze({
  '^BVSP':['idx','BMFBOVESPA:IBOV','IBOV'],
  'BRL=X':['fx','FX_IDC:USDBRL','USDBRL'],
  '^GSPC':['idx','SP:SPX','SPX'],
  '^IXIC':['idx','NASDAQ:IXIC','IXIC'],
  '^NDX':['idx','NASDAQ:NDX','NDX'],
  '^DJI':['idx','DJ:DJI','DJI'],
  '^N225':['idx','TVC:NI225','NI225'],
  '^KS11':['idx','KRX:KOSPI','TVC:KOSPI','KOSPI'],
  '^TWII':['idx','TWSE:TAIEX','TVC:TAIEX','TAIEX'],
  '000001.SS':['idx','SSE:000001','TVC:SHCOMP','SHCOMP'],
  '399001.SZ':['idx','SZSE:399001','399001.SZ'],
  '^HSI':['idx','TVC:HSI','HSI:HSI','HSI'],
  '^VIX':['idx','TVC:VIX','CBOE:VIX','VIX'],
  '^GDAXI':['idx','XETR:DAX','DAX'],
  'DX-Y.NYB':['fx','TVC:DXY','DXY'],
  'ES=F':['fut','CME_MINI:ES1!','ES1!'],
  'NQ=F':['fut','CME_MINI:NQ1!','NQ1!'],
  'YM=F':['fut','CBOT_MINI:YM1!','YM1!'],
  'CL=F':['cmd','NYMEX:CL1!','CL1!'],
  'BZ=F':['cmd','ICEEUR:BRN1!','BRN1!'],
  'GC=F':['cmd','TVC:GOLD','GOLD'],
  'TIO=F':['cmd','SGX:FEF2!','FEF2!'],
  'DCE:I':['cmd','DCE:I1!','I1!'],
  'BTC-USD':['cri','BITSTAMP:BTCUSD','COINBASE:BTCUSD','BINANCE:BTCUSDT','BTCUSDT','BTCUSD'],
  'ETH-USD':['cri','BITSTAMP:ETHUSD','COINBASE:ETHUSD','BINANCE:ETHUSDT','ETHUSDT','ETHUSD'],
  'SOL-USD':['cri','COINBASE:SOLUSD','BINANCE:SOLUSDT','SOLUSDT','SOLUSD'],
  'XRP-USD':['cri','BITSTAMP:XRPUSD','BINANCE:XRPUSDT','XRPUSDT','XRPUSD'],
  'EWZ':['adr','AMEX:EWZ','EWZ'],
  'WIN':['fut','BMFBOVESPA:WIN1!','WIN1!','WINFUT'],
  'WDO':['fut','BMFBOVESPA:WDO1!','WDO1!','WDOFUT'],
  'USDZAR':['fx','FX:USDZAR','FX_IDC:USDZAR','USDZAR'],
  'USDMXN':['fx','FX:USDMXN','FX_IDC:USDMXN','USDMXN','MXN=X']
 });
 const aliases=new Map();
 for(const [k,arr] of Object.entries(specs)){aliases.set(k,k);for(const a of arr.slice(1))aliases.set(a,k);}
 aliases.set('USD/BRL','BRL=X');aliases.set('USD/ZAR','USDZAR');aliases.set('USD/MXN','USDMXN');
 const key=s=>{const k=String(s||'').trim().toUpperCase();return aliases.get(k)||(/^(?:BMFBOVESPA:)?[A-Z]{4}\d{1,2}$/.test(k)?k.replace(/^BMFBOVESPA:/,''):null);};
 const spec=k=>specs[k]||['br','BMFBOVESPA:'+k,k];
 const num=x=>x===null||x===undefined||x===''||typeof x==='boolean'?null:Number.isFinite(Number(x))?Number(x):null;
 const valid=q=>q&&num(q.px)>0&&!q.suspeito&&q.quoteStatus!=='divergente';
 const date=x=>{if(!x)return null;const t=typeof x==='number'?(x<1e11?x*1000:x):Date.parse(x);return Number.isFinite(t)&&t>0&&t<=Date.now()+60000?new Date(t).toISOString():null;};
 const brent=(q,d)=>{
  const p=num(q.fechamentoAnterior),at=date(q.horarioPreco||q.priceAt||q.dadoEm);
  const ref=q.quoteStatus==='referencia_anterior'&&at&&Date.now()-Date.parse(at)<=96*3600000;
  return /^ICEEUR:BRN[FGHJKMNQUVXZ]\d{4}$/.test(q.simboloFonte||'')&&(q.quoteStatus==='coerente'||ref)&&p>0&&d!==null&&Math.abs((Number(q.px)/p-1)*100-d)<=0.08?d:null;
 };
 // Um preço e seu percentual são sempre selecionados juntos, nunca em feeds distintos.
 function brentReserva(row){
  const snap=w.DiarioPublico?.peek?.('/v1/mercado');
  if(!snap||snap.desatualizado||snap.cacheOffline)return null;
  const rows=(snap.mercados?.grupos||[]).flatMap(g=>g.itens||[]);
  const candidates=rows.filter(r=>valid(r)&&(r.s==='BZ=F'||r.s==='ICEEUR:BRN1!')&&/^ICEEUR:BRN[FGHJKMNQUVXZ]\d{4}$/.test(r.simboloFonte||'')).map(r=>normal('BZ=F',r)).filter(q=>q&&q.d1!==null&&q.priceAt&&Date.now()-Date.parse(q.priceAt)<=96*3600000);
  const q=candidates.sort((a,b)=>Date.parse(b.priceAt)-Date.parse(a.priceAt))[0];
  if(!q)return null;
  // Se a lista já confirmou outro vencimento, não recuar para contrato diferente.
  if(/^ICEEUR:BRN[FGHJKMNQUVXZ]\d{4}$/.test(row?.simboloFonte||'')&&row.simboloFonte!==q.simboloFonte)return null;
  return q;
 }
 function normal(k,row,overlay=null){
  if(!valid(row)&&!valid(overlay))return null;
  if(row?.suspeito||row?.quoteStatus==='divergente')return null;
  const q=overlay&&valid(overlay)?overlay:row;
  if(!valid(q))return null;
  let d=num(q.d1??q.chg??q.chp), instrument=String(q.simboloFonte||row?.simboloFonte||row?.s||k);
  let fonte=q.fonte||q.source||row?.source||row?.fonte||'Referência pública';
  let basis=q.baseVariacao||null;
  if(overlay&&q===overlay){
   if(q.bnc){instrument='BINANCE:'+k.split('-')[0]+'USDT';fonte='Binance';basis='24h';}
   else if(q.fh){fonte='Finnhub';basis='fechamento anterior';}
   else if(!q.fonte&&!q.source){fonte='Profit';instrument=q.tk||instrument;basis='fechamento/ajuste anterior';}
  }
  // v1673: com o Profit (ou Binance/Finnhub) por cima, o atraso declarado pelo TradingView da linha não vale mais.
  const sobre=!!(overlay&&q===overlay);
  if(k==='TIO=F'&&instrument!=='SGX:FEF2!'){
   const at=date(q.horarioPreco||q.priceAt||q.dadoEm),p=num(q.fechamentoAnterior);
   if(!['SGX:FEF2!','TIO=F'].includes(row?.s)||!/^SGX:FEF[FGHJKMNQUVXZ]\d{4}$/.test(instrument)||!at||Date.now()-Date.parse(at)>96*3600000||p===null||p<=0||d===null||Math.abs((num(q.px)/p-1)*100-d)>0.08)return null;
   fonte='TradingView · '+instrument.replace('SGX:','')+' (ref. mensal)';
  }
  if(k==='BZ=F')d=brent(q,d);
  const prev=num(q.fechamentoAnterior??q.previousClose??q.pc??q.fec);
  if(prev>0&&d!==null&&basis!=='24h'&&Math.abs((num(q.px)/prev-1)*100-d)>0.08)d=null;
  const at=date(q.horarioPreco||q.priceAt||q.dadoEm||q.em||q.ts);
  if(q.live===true&&(!at||Date.now()-Date.parse(at)>180000))return overlay&&q===overlay?normal(k,row):null;
  return Object.freeze({...row,...q,s:spec(k)[1]||row?.s||k,simboloFonte:instrument,px:num(q.px),d1:d,chg:d,fonte,source:fonte,baseVariacao:basis,fechamentoAnterior:prev,horarioPreco:at,priceAt:at,dadoEm:at,fechado:q.fechado===true,live:q.live===true&&!!at,atrasoSeg:sobre?0:(num(q.atrasoSeg)||0),modoAtualizacao:sobre?(fonte==='Profit'?'profit':'streaming'):(q.modoAtualizacao||null),quoteStatus:k==='TIO=F'&&instrument!=='SGX:FEF2!'?'referencia_mensal':q.quoteStatus||(!at?'horario_nao_confirmado':null)});
 }
 // Mesma seleção de preço de cqLinha/cqPx em Futuros; a identidade do
 // negócio deve ser do mini, nunca inferida do rótulo de outro contrato.
 function miniIdentidade(k,s){
  const code=String(s||'').toUpperCase().replace(/^BMFBOVESPA:/,'');
  return code===k||code===k+'1!'||code===k+'FUT'||new RegExp('^'+k+'[FGHJKMNQUVXZ]\\d{2,4}$').test(code);
 }
 function miniMercado(k){
  const [group,symbol]=spec(k);
  let row=null,overlay=null;
  try{
   row=(typeof CQ!=='undefined'?CQ.d?.fut?.itens||[]:[]).find(r=>r.s===symbol||(!r.s&&miniIdentidade(k,r.c)))||null;
   const template=row||{s:symbol,c:k};
   if(typeof cqPf==='function')overlay=cqPf(template,group);
   if(valid(overlay)&&!overlay.fh&&!overlay.bnc&&miniIdentidade(k,overlay.tk||overlay.simboloFonte||overlay.s)){
    // Não herdar horário, ajuste ou preço do TradingView ao selecionar Profit.
    const selected={...overlay,s:symbol,simboloFonte:overlay.tk||overlay.simboloFonte||overlay.s,fonte:'Profit',source:'Profit'};
    return normal(k,selected);
   }
   if(valid(row)&&miniIdentidade(k,row.simboloFonte||row.s))return normal(k,row);
  }catch{}
  return null;
 }
 /* v1805: a mesma chave nunca volta no tempo. Lista da borda vinda de um cache mais velho, linha recusada que
  * cai na reserva de ontem (20:50) ou recarga com a lista guardada: fica a cotação de horário mais novo já entregue. */
 const entregue=new Map();
 const horaQ=q=>{const t=Date.parse(q?.horarioPreco||q?.priceAt||q?.dadoEm||'');return Number.isFinite(t)?t:null;};
 function get(s){
  const k=key(s);if(!k||w.DIARIO_DEMO)return null;
  const q=ler(k),a=entregue.get(k);
  if(!q)return null;
  const hq=horaQ(q),ha=horaQ(a);
  if(a&&ha&&hq&&hq<ha-1000)return a.live&&Date.now()-ha>180000?Object.freeze({...a,live:false}):a;
  entregue.set(k,q);return q;
 }
 function ler(k){
  if(k==='WIN'||k==='WDO')return miniMercado(k);
  if(k==='EWZ'){try{
   // v1673: fica a leitura mais nova entre o radar de ADRs e a lista de ADRs (AMEX:EWZ em tempo real).
   const e=w.DiarioEwzCotacao?.(),a=valid(e)?normal(k,{s:'AMEX:EWZ',...e}):null;
   const rows=typeof CQ!=='undefined'?CQ.d?.adr?.itens||[]:[];const r=rows.find(x=>x.s==='AMEX:EWZ'&&valid(x));
   let ov=null;try{if(r&&typeof cqPf==='function')ov=cqPf({...r,_aba:'adr'},'adr');}catch{}
   const b=r?normal(k,r,ov):null;
   const t=q=>Date.parse(q?.horarioPreco||q?.dadoEm||'')||0;
   const melhor=a&&b?(t(b)>t(a)?b:a):(a||b);if(melhor)return melhor;
  }catch{}}
  const [group,...symbols]=spec(k);
  try{
   const rows=typeof CQ!=='undefined'?CQ.d?.[group]?.itens||[]:[];
   const row=symbols.map(sym=>rows.find(r=>r.s===sym&&valid(r))).find(Boolean);
   if(row){
    let overlay=null;try{if(typeof cqPf==='function'&&k!=='TIO=F'&&k!=='BZ=F')overlay=cqPf(row,group);}catch{}
    const q=normal(k,row,overlay);
    if(k==='TIO=F'&&!q){/* segue para a reserva pública identificada */}
    else if(k==='BZ=F'){const r=brentReserva(q||row);if(r&&(q?.d1==null||Date.parse(r.priceAt)>Date.parse(q.priceAt)))return r;return q;}
    else if(q)return q;
   }
  }catch{}
  if(k==='BZ=F'){const q=brentReserva(null);if(q)return q;}
  // Sem linha pública (inicialização), reutilizar também o overlay Profit do Research.
  if(group==='br'||k==='^BVSP'||k==='WIN'||k==='WDO'){try{const row={s:spec(k)[1],c:k==='^BVSP'?'IBOV':k};const overlay=typeof cqPf==='function'?cqPf(row,group):null;if(valid(overlay))return normal(k,row,overlay);}catch{}}
  // Binance já conectado pode preencher o par mesmo antes da primeira lista pública.
  if(group==='cri'){try{const c=k.split('-')[0],b=typeof bncQ==='function'?bncQ(c):null;if(b&&num(b.px)>0)return normal(k,{s:spec(k)[1],px:b.px},{px:b.px,d1:b.d1,bnc:true,live:true,em:b.em});}catch{}}
  // Reserva pública: apenas o símbolo explicitamente identificado, sem casar por nome.
  try{
   const snapshot=w.DiarioPublico?.peek?.('/v1/mercado');
   const rows=(snapshot?.mercados?.grupos||[]).flatMap(g=>g.itens||[]);
   const row=rows.find(r=>valid(r)&&(symbols.includes(r.s)||symbols.includes(r.simboloFonte)||(r.s===k&&(k==='TIO=F'||!['BZ=F','CL=F','GC=F','ES=F','NQ=F','YM=F','BTC-USD','ETH-USD','SOL-USD','XRP-USD'].includes(k)))));
   if(row){const q=normal(k,row);if(q)return q;}
  }catch{}
  // O ticker já possui referência pública própria durante a inicialização. Não usar
  // como substituto de contratos/cripto com base ou par desconhecidos.
  if(!['BZ=F','CL=F','GC=F','ES=F','NQ=F','YM=F','BTC-USD','ETH-USD','SOL-USD','XRP-USD','WIN','WDO','TIO=F'].includes(k)){
   try{const q=w.tapeDados?.()?.[k];if(valid(q))return normal(k,{s:spec(k)[1],...q});}catch{}
  }
  return null;
 }
 let pending=null;
 function refresh(){
  if(w.DIARIO_DEMO||typeof cqCarrega!=='function'||w.document?.hidden)return Promise.resolve([]);
  if(pending)return pending;
  // Cada lista tem seu próprio TTL. Compartilha inclusive a consulta em voo do botão manual.
  // v1673: 'adr' entra para o EWZ seguir o TradingView em tempo real (AMEX:EWZ é streaming) no Início e na barra.
  pending=Promise.allSettled(['cmd','idx','fx','fut','cri','br','adr'].map(g=>Promise.resolve().then(()=>cqCarrega(g,false)))).finally(()=>{pending=null;});
  return pending;
 }
 function snapshot(keys=Object.keys(specs)){
  const rows={};for(const k of keys){const q=get(k);if(q)rows[k]=q;}
  return Object.freeze({id:new Date().toISOString(),rows:Object.freeze(rows)});
 }
 w.DiarioMarketData=Object.freeze({get,has:s=>!!key(s),key,normal,refresh,snapshot});
})(typeof window!=='undefined'?window:globalThis);
;
/* === src/shared/estado-mercado.js === */
/* v1474 · Inteligência central de mercado.
 * Uma única leitura de sessão por cotação, usada pelo app e pelos workers (import lateral, como sessoes-mercado.js).
 * Evolui DiarioSessoes (calendário) e consome as cotações já normalizadas (DiarioMarketData / linhas do worker).
 * Sem rede, timers, Supabase ou dados privados. Nunca declara tempo real sem prova da fonte.
 * Ordem editorial: estado do mercado → instrumento → cotação → horário/sessão → períodos compatíveis → movimento → texto. */
(function(root){
 'use strict';
 if(root.DiarioEstadoMercado)return;
 const SESSOES=Object.freeze({PRE:'PRE_MARKET',REG:'REGULAR_SESSION',POS:'AFTER_HOURS',FUT:'FUTURES_SESSION',FECH:'LAST_CLOSE',ATRASO:'DELAYED',INDISP:'UNAVAILABLE'});
 const S=SESSOES;
 // tipo: indice_vista | futuro_indice | fx_vista | fx_futuro | etf | adr | commodity | cripto | taxa | indice_dolar | volatilidade
 // grade: US_VISTA (só pregão regular) | US_ACAO (pré/regular/pós/overnight) | CME (Globex) | B3_VISTA | B3_FUT | FX (24/5) | CRIPTO (24/7) | LOCAL (praça estrangeira)
 // v1489: calendários de feriados das praças estrangeiras (fonte: circulares/calendários oficiais das bolsas).
 // Cobertura: dez/2026 a dez/2027. Fora disso (ou praça sem calendário) o feriado segue "não verificado".
 // meia: fechamento antecipado (minutos no horário local). Conferir e atualizar todo ano.
 // v1501: horario (opcional): grade do dia que substitui as janelas (abertura atrasada / pregão deslocado).
 // fonte/conferido: de onde saiu cada calendário e quando foi conferido; provisorio: datas ainda sem circular da bolsa.
 const CAL_EXT={
  XETRA:{fechado:['2026-12-24','2026-12-25','2026-12-31','2027-01-01','2027-03-26','2027-03-29','2027-12-24','2027-12-31'],meia:{}},
  // Euronext Paris (CAC 40), pregão 9h–17h30 (Europe/Paris). Fonte: Euronext, "2027 Holiday Calendar for Euronext's Cash and
  // Derivatives markets" (aviso de 06/11/2026) e página Trading hours & holidays (calendário 2026). Conferido em 12/12/2026.
  // Meio pregão 24/12 e 31/12 confirmado nos avisos oficiais de 2026 (IF251107CADE) e de 2027. O horário de cada fase
  // sai só no anexo de fim de ano, no portal Connect (exige login); 14h05 é o fechamento que a Euronext publica nos
  // avisos de meio pregão ("instruments closing by 14:05 CET at the latest"). Reconferido em 12/12/2026 (v1503).
  EURONEXT:{fechado:['2026-12-25','2027-01-01','2027-03-26','2027-03-29'],meia:{'2026-12-24':845,'2026-12-31':845,'2027-12-24':845,'2027-12-31':845},
   fonte:'Euronext — 2027 Holiday Calendar (aviso de 06/11/2026) e Trading hours & holidays',conferido:'2026-12-12'},
  // LSE (FTSE 100), pregão 8h–16h30 (Europe/London). Fonte: London Stock Exchange, "What are our business days?"
  // (2026 e 2027). Meio pregão 24/12 e 31/12: "Markets closing process commences from 12:30 London time". Conferido em 12/12/2026.
  LSE:{fechado:['2026-12-25','2026-12-28','2027-01-01','2027-03-26','2027-03-29','2027-05-03','2027-05-31','2027-08-30','2027-12-27','2027-12-28'],meia:{'2026-12-24':750,'2026-12-31':750,'2027-12-24':750,'2027-12-31':750},
   fonte:'London Stock Exchange — What are our business days? (2026 e 2027)',conferido:'2026-12-12'},
  HKEX:{fechado:['2026-12-25','2027-01-01','2027-02-08','2027-02-09','2027-03-26','2027-03-29','2027-04-05','2027-05-13','2027-06-09','2027-07-01','2027-09-16','2027-10-01','2027-10-08','2027-12-27'],meia:{'2026-12-24':720,'2026-12-31':720,'2027-02-05':720,'2027-12-24':720,'2027-12-31':720}},
  CHINA:{fechado:['2027-01-01','2027-02-05','2027-02-08','2027-02-09','2027-02-10','2027-02-11','2027-02-12','2027-04-05','2027-05-03','2027-05-04','2027-05-05','2027-06-09','2027-09-15','2027-10-01','2027-10-04','2027-10-05','2027-10-06','2027-10-07'],meia:{}},
  TSE:{fechado:['2026-12-31','2027-01-01','2027-01-11','2027-02-11','2027-02-23','2027-03-22','2027-04-29','2027-05-03','2027-05-04','2027-05-05','2027-07-19','2027-08-11','2027-09-20','2027-09-23','2027-10-11','2027-11-03','2027-11-23','2027-12-31'],meia:{}},
  // KRX (Kospi), pregão 9h–15h30 (Asia/Seoul). Regra da KRX: fecha nos feriados oficiais (Regulamento de Feriados dos
  // Órgãos Públicos, inclusive os substitutos), no Dia do Trabalho (1º/5) e no último dia útil do ano.
  // Dez/2026: 25/12 Natal, 31/12 último dia útil. 2027: PROVISÓRIO ATÉ A CIRCULAR DE 2027 DA KRX (conferido em 12/12/2026),
  // montado pelo 월력요항 2027 da Agência Aeroespacial da Coreia (KASA/KASI): Seollal 06–08/02 + substituto 09/02,
  // Dia do Trabalho 01/05 (sábado) com substituto 03/05, Constituição 17/07 (sábado) com substituto 19/07,
  // Libertação 15/08 → 16/08, Chuseok 14–16/09, Gaecheonjeol 03/10 → 04/10, Hangeul 09/10 → 11/10, Natal 25/12 → 27/12.
  // horario: 1º pregão do ano abre às 10h (prática da KRX); dia do vestibular nacional (수능 18/11/2027, Ministério da
  // Educação) abre às 10h e fecha às 16h30. Ambos provisórios até o aviso da KRX.
  // Reconferido em 12/12/2026 (v1503): a página de feriados da KRX ainda só lista até 2026 (a KRX costuma publicar no
  // fim de dezembro); as datas acima batem com o 월력요항 2027 e com as compilações independentes.
  KRX:{fechado:['2026-12-25','2026-12-31','2027-01-01','2027-02-08','2027-02-09','2027-03-01','2027-05-03','2027-05-05','2027-05-13','2027-07-19','2027-08-16','2027-09-14','2027-09-15','2027-09-16','2027-10-04','2027-10-11','2027-12-27','2027-12-31'],meia:{},
   horario:{'2027-01-04':[[600,930]],'2027-11-18':[[600,990]]},
   fonte:'KRX — Trading Hours/Market Holidays (regra de feriados); 2027 pelo 월력요항 2027 (KASA/KASI)',conferido:'2026-12-12',provisorio:'2027'},
  // TWSE (Taiex), pregão 9h–13h30 (Asia/Taipei). Fonte: TWSE, "Holiday Schedule" / 市場開休市日期 (民國115 e 116).
  // Conferido em 12/12/2026. 02 e 03/02/2027: sem pregão (só liquidação). 31/12/2027: substituto do 1º/1/2028 (sábado).
  // 31/12/2026 tem pregão normal (último pregão do ano); a TWSE não tem meio pregão.
  TWSE:{fechado:['2026-12-25','2027-01-01','2027-02-02','2027-02-03','2027-02-04','2027-02-05','2027-02-08','2027-02-09','2027-02-10','2027-03-01','2027-04-05','2027-04-06','2027-04-30','2027-06-09','2027-09-15','2027-09-28','2027-10-11','2027-10-25','2027-12-24','2027-12-31'],meia:{},
   fonte:'TWSE — Holiday Schedule (民國115 e 116)',conferido:'2026-12-12'}
 };
 for(const c of Object.values(CAL_EXT))c.set=new Set(c.fechado);
 const CAL_COBRE=d=>d>='2026-12-01'&&d<='2027-12-31';
 const L=(tz,janelas,mercado,cal)=>({grade:'LOCAL',tz,janelas,mercado,...(cal&&CAL_EXT[cal]?{cal}:{feriadoVerificado:false})});
 const CAT={
  '^GSPC':{nome:'S&P 500 à vista',falado:'S&P quinhentos à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'NYSE',par:'ES=F'},
  '^IXIC':{nome:'Nasdaq Composite à vista',falado:'Nasdaq Composite à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'Nasdaq',par:'NQ=F'},
  '^NDX':{nome:'Nasdaq 100 à vista',falado:'Nasdaq cem à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'Nasdaq',par:'NQ=F'},
  '^DJI':{nome:'Dow Jones à vista',falado:'Dow Jones à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'NYSE',par:'YM=F'},
  '^VIX':{nome:'VIX',falado:'VIX',tipo:'volatilidade',grade:'US_VISTA',mercado:'Cboe'},
  'ES=F':{nome:'S&P 500 futuro',falado:'futuro do S&P quinhentos',tipo:'futuro_indice',grade:'CME',mercado:'CME',subjacente:'^GSPC'},
  'NQ=F':{nome:'Nasdaq 100 futuro',falado:'futuro da Nasdaq cem',tipo:'futuro_indice',grade:'CME',mercado:'CME',subjacente:'^NDX'},
  'YM=F':{nome:'Dow Jones futuro',falado:'futuro do Dow Jones',tipo:'futuro_indice',grade:'CME',mercado:'CBOT',subjacente:'^DJI'},
  'CL=F':{nome:'Petróleo WTI',falado:'petróleo WTI',tipo:'commodity',grade:'CME',mercado:'NYMEX'},
  'BZ=F':{nome:'Petróleo Brent',falado:'petróleo Brent',tipo:'commodity',grade:'CME',mercado:'ICE'},
  'GC=F':{nome:'Ouro',falado:'ouro',tipo:'commodity',grade:'CME',mercado:'COMEX'},
  'TIO=F':{nome:'Minério de ferro (Singapura)',falado:'minério de ferro em Singapura',tipo:'commodity',grade:'DESCONHECIDA',mercado:'SGX'},
  'DCE:I':{nome:'Minério de ferro (Dalian)',falado:'minério de ferro em Dalian',tipo:'commodity',...L('Asia/Shanghai',[[540,690],[810,900],[1260,1380]],'DCE','CHINA')},
  'DX-Y.NYB':{nome:'DXY',falado:'DXY',tipo:'indice_dolar',grade:'FX',mercado:'ICE'},
  'US10Y':{nome:'Treasury 10 anos',falado:'juro do Treasury de dez anos',tipo:'taxa',grade:'FX',mercado:'EUA'},
  'BRL=X':{nome:'Dólar à vista',falado:'dólar à vista',tipo:'fx_vista',grade:'FX',mercado:'Câmbio',par:'WDO'},
  'USDMXN':{nome:'Dólar/peso mexicano',falado:'dólar contra o peso mexicano',tipo:'fx_vista',grade:'FX',mercado:'Câmbio'},
  'USDZAR':{nome:'Dólar/rand',falado:'dólar contra o rand',tipo:'fx_vista',grade:'FX',mercado:'Câmbio'},
  'WDO':{nome:'Dólar futuro (WDO)',falado:'dólar futuro',tipo:'fx_futuro',grade:'B3_FUT',mercado:'B3',sessao:'WDO',subjacente:'BRL=X'},
  'WIN':{nome:'Ibovespa futuro (WIN)',falado:'índice futuro',tipo:'futuro_indice',grade:'B3_FUT',mercado:'B3',sessao:'WIN',subjacente:'^BVSP'},
  'DI':{nome:'DI futuro',falado:'juros futuros',tipo:'taxa',grade:'B3_FUT',mercado:'B3',sessao:'DI'},
  '^BVSP':{nome:'Ibovespa',falado:'Ibovespa',tipo:'indice_vista',grade:'B3_VISTA',mercado:'B3',par:'WIN'},
  'EWZ':{nome:'EWZ',falado:'EWZ',tipo:'etf',grade:'US_ACAO',mercado:'NYSE Arca',par:'^BVSP'},
  'BTC-USD':{nome:'Bitcoin',falado:'bitcoin',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  'ETH-USD':{nome:'Ethereum',falado:'ethereum',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  'SOL-USD':{nome:'Solana',falado:'solana',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  'XRP-USD':{nome:'XRP',falado:'XRP',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  '^N225':{nome:'Nikkei 225',falado:'Nikkei',tipo:'indice_vista',...L('Asia/Tokyo',[[540,690],[750,930]],'Tóquio','TSE')},
  '^KS11':{nome:'Kospi',falado:'Kospi',tipo:'indice_vista',...L('Asia/Seoul',[[540,930]],'Seul','KRX')},
  '^TWII':{nome:'Taiex',falado:'Taiex',tipo:'indice_vista',...L('Asia/Taipei',[[540,810]],'Taipé','TWSE')},
  '000001.SS':{nome:'Xangai Composto',falado:'bolsa de Xangai',tipo:'indice_vista',...L('Asia/Shanghai',[[570,690],[780,900]],'Xangai','CHINA')},
  '399001.SZ':{nome:'Shenzhen Component',falado:'bolsa de Shenzhen',tipo:'indice_vista',...L('Asia/Shanghai',[[570,690],[780,900]],'Shenzhen','CHINA')},
  '^HSI':{nome:'Hang Seng',falado:'Hang Seng',tipo:'indice_vista',...L('Asia/Hong_Kong',[[570,720],[780,960]],'Hong Kong','HKEX')},
  '^GDAXI':{nome:'DAX',falado:'DAX, de Frankfurt',tipo:'indice_vista',...L('Europe/Berlin',[[540,1050]],'Frankfurt','XETRA')},
  '^STOXX50E':{nome:'Euro Stoxx 50',falado:'Euro Stoxx cinquenta',tipo:'indice_vista',...L('Europe/Berlin',[[540,1050]],'Zona do euro','XETRA')},
  '^FTSE':{nome:'FTSE 100',falado:'FTSE cem, de Londres',tipo:'indice_vista',...L('Europe/London',[[480,990]],'Londres','LSE')},
  '^FCHI':{nome:'CAC 40',falado:'CAC quarenta, de Paris',tipo:'indice_vista',...L('Europe/Paris',[[540,1050]],'Paris','EURONEXT')}
 };
 const ADRS=['PBR','PBR.A','VALE','ITUB','BBD','BBDO','ABEV','SBS','GGB','SID','ERJ','EBR','CIG','UGP','BSBR','BDORY','XP','NU','STNE','PAGS','SUZ','BRFS','TIMB','VIV','CBD','AZUL','BAK','ELP','CSAN'];
 for(const a of ADRS)CAT[a]={nome:a+' (ADR)',falado:'ADR '+a.split('.')[0],tipo:'adr',grade:'US_ACAO',mercado:'NYSE'};
 // Apelidos de nome (itens que chegam só com rótulo, como no pulso da Rádio).
 const NOMES=[
  [/^s&p\s*(500)?\s*fut|^es1?!?$|^es=f$|mini s&p/i,'ES=F'],[/^nasdaq\s*(100)?\s*fut|^nq1?!?$|^nq=f$/i,'NQ=F'],[/^dow\s*(jones)?\s*fut|^ym1?!?$|^ym=f$/i,'YM=F'],
  [/^s&p\s*500|^spx$|^\^gspc$/i,'^GSPC'],[/^nasdaq\s*100|^ndx$/i,'^NDX'],[/^nasdaq/i,'^IXIC'],[/^dow/i,'^DJI'],
  [/^ibov|^ibovespa/i,'^BVSP'],[/^win|índice futuro|indice futuro|ibov(espa)? fut/i,'WIN'],[/^wdo|d[oó]lar futuro/i,'WDO'],[/^d[oó]lar|^usd\/?brl|^brl=x/i,'BRL=X'],
  [/^ewz/i,'EWZ'],[/^brent/i,'BZ=F'],[/^wti|^petr[oó]leo wti/i,'CL=F'],[/^ouro|^gold/i,'GC=F'],[/^dxy/i,'DX-Y.NYB'],[/^vix/i,'^VIX'],
  [/min[eé]rio.*(sgx|singapura)|^sgx|fef/i,'TIO=F'],[/min[eé]rio.*dalian|^dce/i,'DCE:I'],[/^bitcoin|^btc/i,'BTC-USD'],[/^ethereum|^eth/i,'ETH-USD'],
  [/^nikkei/i,'^N225'],[/^kospi/i,'^KS11'],[/^taiex/i,'^TWII'],[/^xangai|shanghai/i,'000001.SS'],[/^hang seng/i,'^HSI'],[/^dax/i,'^GDAXI'],[/^ftse/i,'^FTSE'],[/stoxx/i,'^STOXX50E'],[/^cac/i,'^FCHI'],
  [/treasury.*10|^us10y|10 anos/i,'US10Y']
 ];
 const num=v=>{const n=typeof v==='string'?Number(v.replace(',','.')):Number(v);return Number.isFinite(n)?n:null;};
 const ts=v=>{if(v==null||v==='')return null;const n=typeof v==='number'?(v<1e12?v*1000:v):Date.parse(v);return Number.isFinite(n)?n:null;};
 function chave(x){
  const s=String(x||'').trim();if(!s)return null;
  if(CAT[s])return s;
  const u=s.toUpperCase().replace(/^(AMEX|NYSE|NASDAQ|BMFBOVESPA|BMF|CME_MINI|CBOT_MINI|CME|COMEX|NYMEX|ICEUS|ICEEUR|TVC|SP|DJ|INDEX|FX_IDC|FX):/,'');
  if(CAT[u])return u;
  if(/^WIN[FGHJKMNQUVXZ]?\d{0,4}!?$|^WIN1!$/.test(u))return 'WIN';
  if(/^WDO[FGHJKMNQUVXZ]?\d{0,4}!?$|^WDO1!$/.test(u))return 'WDO';
  if(/^ES[FGHJKMNQUVXZ]\d{2,4}$|^ES1!$/.test(u))return 'ES=F';
  if(/^NQ[FGHJKMNQUVXZ]\d{2,4}$|^NQ1!$/.test(u))return 'NQ=F';
  if(/^YM[FGHJKMNQUVXZ]\d{2,4}$|^YM1!$/.test(u))return 'YM=F';
  if(/^IBOV$/.test(u))return '^BVSP';if(/^SPX$/.test(u))return '^GSPC';if(/^IXIC$/.test(u))return '^IXIC';if(/^NDX$/.test(u))return '^NDX';if(/^DJI$/.test(u))return '^DJI';
  if(/^USDBRL$/.test(u))return 'BRL=X';if(/^DXY$/.test(u))return 'DX-Y.NYB';
  for(const [rx,k] of NOMES)if(rx.test(s))return k;
  return null;
 }
 function instrumento(x){const k=chave(x);return k?Object.freeze({chave:k,...CAT[k]}):null;}
 const DS=()=>root.DiarioSessoes||null;
 function local(t,tz){
  const d=DS();if(d)return d.local(t,tz);
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,minute:+p.hour*60 + +p.minute,weekend:['Sat','Sun'].includes(p.weekday),day:p.weekday};
 }
 const shift=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 /* Estado do instrumento num instante. aberto: true/false/null (null = calendário não verificado). */
 function estado(meta,t){
  const ds=DS();
  if(!meta)return {aberto:null,fase:'desconhecido',data:null,motivo:'Instrumento sem cadastro'};
  if(meta.grade==='CRIPTO')return {aberto:true,fase:'24h',data:local(t,'UTC').date,verificado:true};
  if(meta.grade==='FX'){
   const n=local(t,'America/New_York'),fech=(n.day==='Fri'&&n.minute>=1020)||n.day==='Sat'||(n.day==='Sun'&&n.minute<1020);
   return {aberto:!fech,fase:fech?'fechado':'24h',data:n.minute>=1020?shift(n.date,1):n.date,verificado:true,motivo:fech?'Fim de semana do mercado de câmbio':null};
  }
  if(meta.grade==='LOCAL'){
   const n=local(t,meta.tz),cal=meta.cal&&CAL_EXT[meta.cal],cobre=!!cal&&CAL_COBRE(n.date);
   const feriado=cobre&&cal.set.has(n.date);
   const corte=cobre&&cal.meia[n.date]!=null?cal.meia[n.date]:null;
   // v1501: grade especial do dia (abertura atrasada / pregão deslocado), quando a bolsa publica.
   const especial=cobre&&cal.horario&&cal.horario[n.date]?cal.horario[n.date]:null;
   const base=especial||meta.janelas;
   const janelas=corte==null?base:base.map(([a,b])=>[a,Math.min(b,corte)]).filter(([a,b])=>b>a);
   const dentro=!n.weekend&&!feriado&&janelas.some(([a,b])=>n.minute>=a&&n.minute<b);
   const grade=janelas.length?janelas:base,primeira=base[0][0],ultima=grade[grade.length-1][1];
   return {aberto:dentro,fase:dentro?'regular':(n.weekend||feriado)?'fechado':n.minute<primeira?'pre':n.minute>=ultima?'pos':'intervalo',data:n.date,verificado:cobre,
    abertura:primeira,fechamento:ultima,meiaSessao:corte!=null,horarioEspecial:!!especial,provisorio:!!(cobre&&cal.provisorio&&n.date.slice(0,4)===cal.provisorio),motivo:dentro?null:n.weekend?'Fim de semana':feriado?'Feriado em '+meta.mercado:corte!=null&&n.minute>=ultima?'Sessão reduzida (véspera de feriado) encerrada':'Fora do horário local','feriadoVerificado':cobre};
  }
  if(!ds)return {aberto:null,fase:'desconhecido',data:null,motivo:'Calendário indisponível'};
  if(meta.grade==='CME'){
   const s=ds.session('ES',t),c=local(t,'America/Chicago'),data=c.minute>=1020?shift(c.date,1):c.date;
   if(s.state==='desconhecido'){
    // Véspera/dia de feriado americano: grade especial da CME não verificada.
    const n=local(t,'America/New_York'),fds=c.day==='Sat'||(c.day==='Sun'&&c.minute<1020)||(c.day==='Fri'&&c.minute>=960);
    return {aberto:fds?false:null,fase:fds?'fechado':'desconhecido',data,verificado:false,motivo:fds?'Fim de semana da CME':s.reason||'Grade especial da CME por feriado americano'};
   }
   return {aberto:s.state==='regular',fase:s.state==='regular'?'futuros':s.state,data,verificado:true,motivo:s.state==='intervalo'?'Pausa diária da CME':s.state==='fechado'?'Fim de semana da CME':null};
  }
  if(meta.grade==='B3_VISTA'||meta.grade==='B3_FUT'){
   const s=ds.session(meta.grade==='B3_VISTA'?'B3':meta.sessao,t);
   const ab=s.state==='regular'||s.state==='leilao';
   return {aberto:s.state==='desconhecido'?null:ab,fase:ab?(meta.grade==='B3_FUT'?'futuros':'regular'):s.state,data:s.date,verificado:s.verified!==false,abertura:s.open,fechamento:s.close,previousDate:s.previousDate,motivo:s.reason||null};
  }
  if(meta.grade==='US_VISTA'||meta.grade==='US_ACAO'){
   const s=ds.session('NYSE',t);
   if(s.state==='desconhecido')return {aberto:null,fase:'desconhecido',data:s.date,verificado:false,motivo:s.reason};
   const fase=s.sessao==='overnight'?'overnight':s.state==='post'?(s.sessao==='intervalo'?'fechado':'pos'):s.state;
   const ab=meta.grade==='US_VISTA'?s.state==='regular':!!s.negociando;
   return {aberto:ab,fase,data:s.date,verificado:true,abertura:s.open,fechamento:s.close,previousDate:s.previousDate,motivo:s.reason||null};
  }
  return {aberto:null,fase:'desconhecido',data:null,verificado:false,motivo:'Grade de negociação não verificada'};
 }
 function faseSessao(meta,est){
  if(meta.grade==='CME'||meta.grade==='B3_FUT')return S.FUT;
  if(meta.grade==='US_ACAO')return est.fase==='pre'||est.fase==='overnight'?S.PRE:est.fase==='pos'?S.POS:S.REG;
  return S.REG;
 }
 const limiteMin=meta=>meta.grade==='CRIPTO'?10:meta.grade==='LOCAL'||meta.grade==='DESCONHECIDA'?40:20;
 function atrasoConhecido(q){
  const m=String(q?.modoAtualizacao||q?.update_mode||'');
  const d=m.match(/delayed[^0-9]*(\d+)/i);if(d)return Math.round(+d[1]/60);
  if(/^delayed/i.test(m))return 15;
  const a=num(q?.atrasoMin);return a!=null&&a>0?a:0;
 }
 function simboloIncompativel(meta,sym){
  const s=String(sym||'').toUpperCase();if(!s)return false;
  const ehFut=/1!$|[FGHJKMNQUVXZ]\d{2,4}$|=F$/.test(s.replace(/^[A-Z_]+:/,''));
  if(meta.tipo==='indice_vista'&&meta.grade!=='LOCAL'&&ehFut)return true;
  if(meta.tipo==='futuro_indice'&&meta.grade==='CME'&&/^(SP:|TVC:|NASDAQ:|DJ:|INDEX:)?(SPX|IXIC|NDX|DJI)$/.test(s))return true;
  if(meta.tipo==='fx_vista'&&/^(BMFBOVESPA:)?WDO/.test(s))return true;
  if(meta.tipo==='fx_futuro'&&/USDBRL|BRL=X/.test(s))return true;
  return false;
 }
 function tempoRealProvado(q,idadeMin,atraso){
  if(atraso>0||idadeMin==null||idadeMin<0)return false;
  const f=String(q?.fonte||q?.source||'');
  if(/^Profit/i.test(f)&&q?.live===true&&idadeMin<=3)return true;
  if(/^Binance/i.test(f)&&q?.live===true&&idadeMin<=2)return true;
  return String(q?.modoAtualizacao||'')==='streaming'&&idadeMin<=2;
 }
 /* Classifica uma cotação. q: {px,d1|var|chg,priceAt|horarioPreco|ts,fonte,modoAtualizacao,live,fechamentoAnterior,simboloFonte,baseVariacao} */
 function classificar(entrada,q,now=Date.now()){
  const meta=instrumento(entrada)||instrumento(q?.s)||instrumento(q?.n);
  const px=num(q?.px??q?.close??q?.preco),d1=num(q?.d1??q?.var??q?.chg??q?.chp??q?.change);
  const fonte=q?.fonte||q?.source||null,alertas=[];
  const base={instrumento:meta?.chave||String(entrada||q?.n||''),nome:meta?.nome||q?.n||String(entrada||''),falado:meta?.falado||meta?.nome||q?.n||'',tipo:meta?.tipo||'desconhecido',
   mercado:meta?.mercado||null,fuso:meta?.tz||(meta?.grade?.startsWith('B3')?'America/Sao_Paulo':meta?.grade==='CME'?'America/Chicago':meta?.grade?.startsWith('US')||meta?.grade==='FX'?'America/New_York':'UTC'),
   fonte,px,d1,horarioCotacao:null,horarioReferencia:null,atrasoMin:null,idadeMin:null,tempoReal:false};
  if(!meta){alertas.push({codigo:'INSTRUMENTO_DESCONHECIDO',texto:'Instrumento sem cadastro na inteligência central'});return fim({...base,sessao:S.INDISP,estadoMercado:'desconhecido',alertas,usavelNarrativa:false,motivo:'Instrumento não classificado'});}
  const agora=estado(meta,now);
  if(!(px>0))return fim({...base,sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,motivo:'Sem cotação'});
  if(simboloIncompativel(meta,q?.simboloFonte||q?.s)){
   alertas.push({codigo:'INSTRUMENTO_INCOMPATIVEL',texto:meta.nome+' recebeu cotação de outro instrumento ('+(q?.simboloFonte||q?.s)+')'});
   return fim({...base,sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,bloqueado:true,motivo:'Cotação de instrumento diferente'});
  }
  const prev=num(q?.fechamentoAnterior??q?.previousClose);
  if(prev>0&&d1!=null&&q?.baseVariacao!=='24h'&&Math.abs((px/prev-1)*100-d1)>0.1)
   alertas.push({codigo:'VARIACAO_REFERENCIA_ERRADA',texto:meta.nome+': variação não bate com o fechamento de referência'});
  const t=ts(q?.priceAt??q?.horarioPreco??q?.dadoEm??q?.em??q?.ts??q?.update_time);
  const atraso=atrasoConhecido(q);
  if(t==null){
   alertas.push({codigo:'SEM_HORARIO',texto:meta.nome+': fonte sem horário de referência'});
   return fim({...base,atrasoMin:atraso||null,sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,motivo:'Sem horário de referência: não dá para saber a que sessão pertence'});
  }
  if(t>now+5*60000){
   alertas.push({codigo:'HORARIO_INCOMPATIVEL',texto:meta.nome+': horário da cotação está no futuro'});
   return fim({...base,horarioCotacao:new Date(t).toISOString(),sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,bloqueado:true,motivo:'Horário incompatível'});
  }
  const doDado=estado(meta,t),idade=Math.max(0,(now-t)/60000),lim=limiteMin(meta);
  let sessao,sessaoBase=null,motivo=null,sessaoData=doDado.data;
  // Cotação de pregão regular com carimbo logo após o fechamento (consolidação) pertence ao pregão.
  const posFechamento=(meta.grade==='US_VISTA'||meta.grade==='B3_VISTA')&&!doDado.aberto&&doDado.fase==='pos';
  if(agora.aberto===true){
   const mesma=doDado.aberto===true&&doDado.data===agora.data&&(meta.grade!=='US_ACAO'||faseSessao(meta,doDado)===faseSessao(meta,agora));
   if(mesma){
    if(atraso>0||idade>lim){sessao=S.ATRASO;sessaoBase=faseSessao(meta,agora);motivo=atraso>0?'Fonte com atraso de '+atraso+' min':'Última atualização há '+Math.round(idade)+' min com mercado aberto';
     if(idade>lim)alertas.push({codigo:'COTACAO_ATRASADA',texto:meta.nome+': sem atualização há '+Math.round(idade)+' min com mercado aberto'});}
    else sessao=faseSessao(meta,agora);
   }else if(meta.grade==='B3_VISTA'&&doDado.data===agora.data&&doDado.fase==='pre'){
    // v1805: carimbo do leilão de abertura de hoje (antes das 10h) é da sessão de hoje, só sem negócio novo: atraso, não fechamento de ontem.
    sessao=S.ATRASO;sessaoBase=faseSessao(meta,agora);motivo='Cotação do leilão de abertura de hoje; sem negócio novo há '+Math.round(idade)+' min';
    alertas.push({codigo:'COTACAO_ATRASADA',texto:meta.nome+': sem atualização há '+Math.round(idade)+' min com mercado aberto'});
   }else{
    sessao=S.FECH;motivo='Mercado aberto, mas a cotação é de sessão anterior';
    const desde=agora.abertura!=null?(local(now,meta.tz||(meta.grade.startsWith('B3')?'America/Sao_Paulo':'America/New_York')).minute-agora.abertura):null;
    if(meta.grade==='LOCAL'&&idade>lim)alertas.push({codigo:'POSSIVEL_FERIADO_OU_ATRASO',texto:meta.nome+': praça no horário de pregão, mas sem negócio de hoje (feriado local não verificado ou atraso)'});
    else if(desde==null||desde>lim)alertas.push({codigo:'REFERENCIA_ANTERIOR_COM_MERCADO_ABERTO',texto:meta.nome+': mercado aberto, cotação ainda é da sessão anterior'});
   }
  }else if(agora.aberto===false){
   sessao=S.FECH;motivo=agora.motivo||'Mercado sem negociação agora';
   if(q?.live===true)alertas.push({codigo:'MERCADO_FECHADO_COMO_ATUAL',texto:meta.nome+': fonte marca como ao vivo, mas o mercado está fechado'});
  }else{
   // Calendário não verificado: só a idade da cotação decide, sempre com aviso.
   alertas.push({codigo:'SESSAO_NAO_VERIFICADA',texto:meta.nome+': grade de negociação não verificada para hoje'});
   if(idade<=lim&&!atraso){sessao=meta.grade==='CME'?S.FUT:faseSessao(meta,doDado);}else{sessao=S.FECH;motivo='Sem negócio recente e grade não verificada';}
  }
  if(sessao===S.FECH&&posFechamento)sessaoData=doDado.data;
  // Carimbo antes da abertura (madrugada, leilão de pré-abertura): o último negócio é da sessão anterior.
  if(sessao===S.FECH&&doDado.fase==='pre'&&meta.grade!=='US_ACAO'&&doDado.previousDate)sessaoData=doDado.previousDate;
  const tempoReal=tempoRealProvado(q,idade,atraso)&&(sessao===S.REG||sessao===S.FUT||sessao===S.PRE||sessao===S.POS);
  if(atraso>0&&q?.live===true)alertas.push({codigo:'ATRASADO_COMO_ATUAL',texto:meta.nome+': fonte com atraso de '+atraso+' min marcada como ao vivo'});
  const tipoVariacao=q?.baseVariacao==='24h'||meta.grade==='CRIPTO'?'variacao_24h':sessao===S.FECH?'variacao_da_sessao_encerrada':meta.grade==='CME'||meta.grade==='B3_FUT'?'vs_ajuste_anterior':sessao===S.PRE?'pre_mercado_vs_fechamento':sessao===S.POS?'pos_mercado_vs_fechamento':'vs_fechamento_anterior';
  return fim({...base,horarioCotacao:new Date(t).toISOString(),horarioReferencia:new Date(t).toISOString(),atrasoMin:atraso||(sessao===S.ATRASO?Math.round(idade):0),idadeMin:Math.round(idade),tempoReal,
   estadoMercado:agora.fase,mercadoAberto:agora.aberto,sessao,sessaoBase,subsessao:doDado.fase==='overnight'?'overnight':meta.grade==='FX'||meta.grade==='CRIPTO'?'24h':null,
   sessaoData,tipoVariacao,feriadoVerificado:meta.feriadoVerificado!==false&&(meta.grade!=='LOCAL'?agora.verificado!==false:agora.feriadoVerificado===true),alertas,usavelNarrativa:!alertas.some(a=>BLOQUEIAM.has(a.codigo)),motivo,now});
 }
 const BLOQUEIAM=new Set(['INSTRUMENTO_INCOMPATIVEL','HORARIO_INCOMPATIVEL','SEM_HORARIO','MERCADO_FECHADO_COMO_ATUAL','ATRASADO_COMO_ATUAL','VARIACAO_REFERENCIA_ERRADA']);
 const pct=v=>v==null?'s/ var.':(v>0?'+':'')+v.toFixed(2).replace('.',',')+'%';
 const hhmm=(iso,tz='America/Sao_Paulo')=>{const n=local(Date.parse(iso),tz);return String(Math.floor(n.minute/60)).padStart(2,'0')+'h'+String(n.minute%60).padStart(2,'0');};
 const DIAS=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
 function quando(data,now){
  if(!data)return 'da última sessão';
  const hoje=local(now,'America/Sao_Paulo').date,dm=data.slice(8,10)+'/'+data.slice(5,7);
  if(data===hoje)return 'hoje ('+dm+')';
  if(data===shift(hoje,-1))return 'ontem ('+dm+')';
  return (new Date(data+'T12:00:00Z').getUTCDay()===0||new Date(data+'T12:00:00Z').getUTCDay()===6?'no ':'na ')+DIAS[new Date(data+'T12:00:00Z').getUTCDay()]+' ('+dm+')';
 }
 function rotular(c,now){
  const n=c.nome,v=pct(c.d1),h=c.horarioCotacao?hhmm(c.horarioCotacao):'';
  switch(c.sessao){
   case S.REG:return n+': '+v+' na sessão de hoje ('+h+(c.tempoReal?', tempo real':'')+')';
   case S.FUT:return n+': '+v+' na sessão atual dos futuros ('+h+(c.tempoReal?', tempo real':'')+')';
   case S.PRE:return n+': '+v+' no '+(c.subsessao==='overnight'?'overnight':'pré-mercado')+' ('+h+')';
   case S.POS:return n+': '+v+' no pós-mercado ('+h+')';
   case S.FECH:return n+': '+v+' no fechamento '+(c.sessaoData?'de '+quando(c.sessaoData,now):'anterior')+' · não é movimento de agora';
   case S.ATRASO:return n+': '+v+' com atraso'+(c.atrasoMin?' de '+c.atrasoMin+' min':'')+' ('+h+')';
   default:return n+': sem cotação confirmada'+(c.motivo?' ('+c.motivo.toLowerCase()+')':'');
  }
 }
 function fim(c){const now=c.now||Date.now();delete c.now;c.rotulo=rotular(c,now);c.atual=c.sessao===S.REG||c.sessao===S.FUT||c.sessao===S.PRE||c.sessao===S.POS;return Object.freeze(c);}
 /* Comparabilidade temporal entre duas cotações classificadas. */
 function comparar(a,b){
  if(!a||!b)return {comparavel:false,texto:'Falta uma das cotações'};
  if(a.sessao===S.INDISP||b.sessao===S.INDISP)return {comparavel:false,texto:(a.sessao===S.INDISP?a.nome:b.nome)+' indisponível; sem comparação'};
  const dm=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'?',periodo=c=>c.sessao===S.FECH?'fechamento de '+dm(c.sessaoData):c.sessao===S.ATRASO?'sessão atual com atraso':c.sessao===S.FUT?'sessão atual dos futuros':c.sessao===S.PRE?'pré-mercado':c.sessao===S.POS?'pós-mercado':'sessão de hoje';
  const mesmoPeriodo=a.sessao===S.FECH&&b.sessao===S.FECH?a.sessaoData===b.sessaoData:a.atual&&b.atual&&a.sessaoData===b.sessaoData||(a.atual&&b.atual&&(a.tipo==='cripto'||b.tipo==='cripto'||a.subsessao==='24h'||b.subsessao==='24h'));
  if(!mesmoPeriodo)return {comparavel:false,periodos:[periodo(a),periodo(b)],texto:a.nome+' ('+periodo(a)+') e '+b.nome+' ('+periodo(b)+') são de períodos diferentes; não comparar como o mesmo movimento'};
  const divergem=a.d1!=null&&b.d1!=null&&Math.sign(a.d1)!==Math.sign(b.d1)&&Math.abs(a.d1)>=0.15&&Math.abs(b.d1)>=0.15;
  return {comparavel:true,periodos:[periodo(a),periodo(b)],divergem,diferenca:a.d1!=null&&b.d1!=null?+(a.d1-b.d1).toFixed(2):null,
   texto:divergem?a.nome+' ('+pct(a.d1)+') e '+b.nome+' ('+pct(b.d1)+') divergem no mesmo período':a.nome+' e '+b.nome+' no mesmo período'};
 }
 // Memória curta em RAM para reversão intradiária (sem timers; limpa ao trocar de sessão).
 const MEM=new Map();
 function registrar(c){
  if(!c||!c.atual||c.d1==null)return;
  const k=c.instrumento+'|'+c.sessaoData,arr=MEM.get(k)||[];
  if(!arr.length||arr[arr.length-1].t!==c.horarioCotacao)arr.push({t:c.horarioCotacao,d1:c.d1});
  if(arr.length>80)arr.shift();MEM.set(k,arr);
  if(MEM.size>120)MEM.delete(MEM.keys().next().value);
 }
 function reversao(c,serie){
  const s=serie||MEM.get(c?.instrumento+'|'+c?.sessaoData)||[];
  if(!c||c.d1==null||s.length<2)return null;
  const max=Math.max(...s.map(x=>x.d1)),min=Math.min(...s.map(x=>x.d1));
  if(max>=0.3&&c.d1<=-0.1)return {instrumento:c.instrumento,nome:c.nome,de:'alta',para:'queda',extremo:max,atual:c.d1,texto:c.nome+' virou: chegou a '+pct(max)+' na sessão e agora marca '+pct(c.d1)};
  if(min<=-0.3&&c.d1>=0.1)return {instrumento:c.instrumento,nome:c.nome,de:'queda',para:'alta',extremo:min,atual:c.d1,texto:c.nome+' virou: chegou a '+pct(min)+' na sessão e agora marca '+pct(c.d1)};
  return null;
 }
 const PARES=[['^GSPC','ES=F'],['^NDX','NQ=F'],['^IXIC','NQ=F'],['^DJI','YM=F'],['BRL=X','WDO'],['^BVSP','WIN'],['^BVSP','EWZ']];
 /* Leitura central do momento. entradas: {chave:cotação} ou [{chave|n|s, ...cotação}]. */
 function leitura(entradas,now=Date.now(),opts={}){
  const lista=Array.isArray(entradas)?entradas.map(x=>[x?.chave||x?.k||x?.s||x?.n,x]):Object.entries(entradas||{});
  const itens=[],vistos=new Map(),alertas=[];
  for(const [k,q] of lista){
   const c=classificar(k,q,now);
   if(vistos.has(c.instrumento)){
    const o=vistos.get(c.instrumento);
    if(o.px&&c.px&&Math.abs(c.px/o.px-1)>0.005&&o.sessao===c.sessao)alertas.push({codigo:'DIVERGENCIA_FONTES',texto:c.nome+': '+(o.fonte||'fonte 1')+' e '+(c.fonte||'fonte 2')+' divergem'});
    else alertas.push({codigo:'COTACAO_DUPLICADA',texto:c.nome+' recebido em duplicidade; mantida a primeira cotação'});
    continue;
   }
   vistos.set(c.instrumento,c);itens.push(c);alertas.push(...c.alertas);
   if(opts.registrar!==false)registrar(c);
  }
  // Mesma cotação em instrumentos diferentes (ex.: índice à vista preenchido com o futuro).
  for(let i=0;i<itens.length;i++)for(let j=i+1;j<itens.length;j++){
   const a=itens[i],b=itens[j];
   if(a.px&&a.px===b.px&&a.d1===b.d1&&a.horarioCotacao===b.horarioCotacao&&a.tipo!==b.tipo)alertas.push({codigo:'COTACAO_DUPLICADA',texto:a.nome+' e '+b.nome+' chegaram com a mesma cotação; um deles está mal classificado'});
  }
  const por=k=>itens.find(c=>c.instrumento===k);
  const comparacoes=[],divergencias=[];
  for(const [x,y] of PARES){const a=por(x),b=por(y);if(!a||!b)continue;const r=comparar(a,b);comparacoes.push({a:x,b:y,...r});if(r.divergem)divergencias.push(r.texto);}
  const reversoes=itens.map(c=>reversao(c)).filter(Boolean);
  const meta=k=>({chave:k,...CAT[k]});
  const m=(k)=>{const e=estado(meta(k),now);return {aberto:e.aberto,fase:e.fase,data:e.data,motivo:e.motivo||null,verificado:e.verificado!==false};};
  const mercados={b3:m('^BVSP'),win:m('WIN'),wdo:m('WDO'),euaVista:m('^GSPC'),euaEstendido:m('EWZ'),futurosEua:m('ES=F'),cambio:m('BRL=X'),cripto:m('BTC-USD'),
   europa:m('^GDAXI'),londres:m('^FTSE'),toquio:m('^N225'),hongKong:m('^HSI'),xangai:m('000001.SS')};
  const grupo=s=>itens.filter(c=>c.sessao===s);
  return Object.freeze({at:new Date(now).toISOString(),mercados,itens,
   atuais:itens.filter(c=>c.atual&&c.usavelNarrativa),fechamentos:grupo(S.FECH).filter(c=>c.usavelNarrativa),atrasados:grupo(S.ATRASO).filter(c=>c.usavelNarrativa),
   indisponiveis:itens.filter(c=>c.sessao===S.INDISP||!c.usavelNarrativa),porSessao:Object.fromEntries(Object.values(S).map(s=>[s,grupo(s).map(c=>c.instrumento)])),
   comparacoes,divergencias,reversoes,alertas,bloqueados:itens.filter(c=>!c.usavelNarrativa).map(c=>c.instrumento),
   resumo:resumoMercados(mercados)});
 }
 function resumoMercados(m){
  const out=[];
  out.push('B3 '+(m.b3.aberto?'em pregão':m.b3.fase==='pre'?'antes da abertura':m.b3.fase==='desconhecido'?'com calendário não verificado':'fechada'));
  out.push('Bolsas de Nova York '+(m.euaVista.aberto?'em pregão regular':m.euaEstendido.aberto?(m.euaEstendido.fase==='pos'?'no pós-mercado':'no pré-mercado'):'fechadas')+(m.euaVista.aberto?'':' (índices à vista no último fechamento)'));
  out.push('Futuros americanos '+(m.futurosEua.aberto===true?'negociando':m.futurosEua.aberto===null?'em grade especial não verificada':'parados'));
  return out;
 }
 /* Estado resumido para os módulos que só precisam saber o que está aberto. */
 function mercadosAbertos(now=Date.now()){
  const L0=leitura([],now,{registrar:false}).mercados;
  return {b3Aberto:L0.b3.aberto===true,winAberto:L0.win.aberto===true,wdoAberto:L0.wdo.aberto===true,usVistaAberto:L0.euaVista.aberto===true,
   usEstendido:L0.euaEstendido.aberto===true&&L0.euaVista.aberto!==true,ewzAdrsNegociando:L0.euaEstendido.aberto===true,futurosEuaAberto:L0.futurosEua.aberto===true,
   futurosEuaVerificado:L0.futurosEua.verificado,faseEua:L0.euaEstendido.fase,mercados:L0};
 }
 /* v1474: a variação de um ativo à vista de Nova York (S&P, Nasdaq, Dow, EWZ, ADRs) só é "de hoje" com o pregão regular aberto
    e depois da folga do atraso da fonte. Antes disso ela ainda é a do pregão anterior. A hora vem de Nova York (America/New_York),
    então a abertura em Brasília muda sozinha com o horário de verão americano (10h30 ou 11h30). */
 function vistaEuaDoDia(now=Date.now(),folgaMin=20){
  const t=new Date(now).getTime();if(!Number.isFinite(t))return false;
  const ab=mercadosAbertos(t);if(!ab.usVistaAberto)return false;
  const S=root.DiarioSessoes;if(!S||typeof S.local!=='function')return false;
  return S.local(t,'America/New_York').minute>=570+Math.max(0,+folgaMin||0);
 }
 /* Itens prontos para narrativa: só o que passou na validação, com rótulo de sessão. */
 function paraNarrativa(lt){
  if(!lt)return null;
  const it=c=>({n:c.nome,falado:c.falado,var:c.d1,sessao:c.sessao,data:c.sessaoData,rotulo:c.rotulo,tempoReal:c.tempoReal,atrasoMin:c.atrasoMin||0});
  return {estado:lt.resumo,agora:lt.atuais.map(it),atrasados:lt.atrasados.map(it),fechamentosAnteriores:lt.fechamentos.map(it),
   indisponiveis:lt.indisponiveis.map(c=>c.nome),periodosDiferentes:lt.comparacoes.filter(c=>!c.comparavel&&c.periodos).map(c=>c.texto),
   divergencias:lt.divergencias,reversoes:lt.reversoes.map(r=>r.texto),alertas:[...new Set(lt.alertas.map(a=>a.texto))].slice(0,8)};
 }
 const REGRAS_EDITORIAIS=[
  'Ordem obrigatória: estado de cada mercado, instrumento, cotação, horário e sessão, só então o movimento.',
  'Índice à vista e futuro são instrumentos diferentes: nunca use a variação de um como se fosse do outro.',
  'Item marcado como fechamento anterior (LAST_CLOSE) só pode ser narrado no passado ("fechou ontem em alta de"), nunca como movimento de agora.',
  'Não diga que um mercado abriu, opera, sobe ou cai se ele está fechado ou em pré-mercado; para Nova York antes das 11h30 de Brasília fale dos futuros e do fechamento anterior.',
  'Cotação atrasada é dita como atrasada. Cotação indisponível não é preenchida com valor antigo nem estimada.',
  'Quando dois itens são de períodos diferentes, explique a diferença em vez de compará-los.',
  'Separe fato, contexto e interpretação. Não atribua causa sem evidência presente nos dados.',
  'Não diga "tempo real" ou "ao vivo" sem marcação de tempo real no item.'
 ].join('\n');
 /* Guarda pós-geração: aponta frases que contradizem o estado dos mercados. */
 const VERBO_AGORA=/\b(abriu|abrem|abre|abrindo|opera|operam|operando|sobe|sobem|subindo|cai|caem|caindo|avança|avançam|avançando|recua|recuam|recuando|ganha|ganham|perde|perdem|dispara|disparam|despenca|despencam|renova|lidera|lideram|em alta|em queda|no azul|no vermelho|neste momento|agora)\b/i;
 const PASSADO=/\b(fechou|fecharam|fechamento|encerrou|encerraram|ontem|anterior|última sessão|ultima sessao|pregão passado|pregao passado|sessão passada|terminou|terminaram|ficou|ficaram|véspera|vespera|na sexta|na quinta|na quarta|na terça|na segunda)\b/i;
 const US_VISTA_RX=/\b(s&p\s*(500|quinhentos)|nasdaq|dow jones|dow\b|wall street|nova york|bolsas? americanas?|bolsas? de nova york|nyse)\b/i;
 const B3_RX=/\b(ibovespa|ibov\b|bolsa brasileira|b3)\b/i;
 function frases(t){return String(t||'').replace(/\s+/g,' ').split(/(?<=[.!?;])\s+|\n+/).map(s=>s.trim()).filter(Boolean);}
 function validarTexto(texto,ctx){
  const mer=ctx?.mercados||ctx||{};const violacoes=[];
  const usAb=mer.euaVista?.aberto===true,usEst=mer.euaEstendido?.aberto===true,b3Ab=mer.b3?.aberto===true;
  const temTempoReal=(ctx?.itens||[]).some(c=>c.tempoReal);
  for(const f of frases(texto)){
   const futuro=/\bfutur/i.test(f),pre=/\bpr[ée][- ]?(mercado|abertura)|pré-market|premarket|overnight/i.test(f),passado=PASSADO.test(f);
   if(!usAb&&US_VISTA_RX.test(f)&&VERBO_AGORA.test(f)&&!futuro&&!passado&&!(pre&&usEst)&&!/\bewz|adr/i.test(f))
    violacoes.push({regra:'EUA_VISTA_FECHADO_NARRADO_COMO_AGORA',trecho:f});
   if(!usAb&&/\b(wall street|nova york|bolsas? americanas?|nyse)\b[^.]{0,40}\b(abriu|abrem|abre)\b/i.test(f)&&!/\b(vai abrir|abre às|abre as|antes de abrir|antes da abertura|ainda não abriu|ainda nao abriu)\b/i.test(f))
    violacoes.push({regra:'ABERTURA_INEXISTENTE_EUA',trecho:f});
   if(!b3Ab&&B3_RX.test(f)&&VERBO_AGORA.test(f)&&!futuro&&!passado&&!/\b(vai abrir|abre às|abre as|antes da abertura|ainda não abriu|ainda nao abriu|pode abrir|deve abrir|tende a abrir)\b/i.test(f))
    violacoes.push({regra:'B3_FECHADA_NARRADA_COMO_AGORA',trecho:f});
   if(!temTempoReal&&/\b(tempo real|ao vivo)\b/i.test(f)&&!/\b(sem|não|nao) (é |esta |está )?(em )?(tempo real|ao vivo)/i.test(f))
    violacoes.push({regra:'TEMPO_REAL_SEM_PROVA',trecho:f});
  }
  return {ok:!violacoes.length,violacoes};
 }
 root.DiarioEstadoMercado=Object.freeze({SESSOES,instrumento,chave,estado,classificar,comparar,leitura,mercadosAbertos,vistaEuaDoDia,paraNarrativa,validarTexto,registrar,reversao,REGRAS_EDITORIAIS,catalogo:()=>Object.keys(CAT),
  /* v1644: calendários das praças estrangeiras para a tela CDR do Terminal (só leitura). */ calendarios:()=>CAL_EXT,version:1474});
})(typeof window!=='undefined'?window:globalThis);
;
/* === src/shared/radio-editorial-v1710.js === */
/* v1710 — Editor da Rádio do Pregão. Usado pelo app e pelo Worker; não busca nada.
 * O código separa quatro coisas e a IA só narra: FATO (preço), DADO (indicador contra a projeção), LEITURA (o que a conta permite dizer) e OPINIÃO (não entra).
 * ligacoes(): compara o que já foi medido (petróleo × Petrobras, dólar aqui × lá fora). Nunca diz a causa.
 * revisar(): aponta texto com cara de planilha ou frase vazia, para o Worker pedir outra versão. */
(function (root) {
  'use strict';
  const fin = (v) => v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));
  const pct = (v) => Math.abs(Number(v)).toFixed(Math.abs(v) >= 1 ? 1 : 2).replace('.', ',') + '%';
  const movimento = (v, passado) => (Math.abs(v) < 0.1 ? (passado ? 'ficou estável' : 'fica estável') : (v > 0 ? (passado ? 'subiu ' : 'sobe ') : passado ? 'caiu ' : 'cai ') + pct(v));

  /** Nome certo do indicador em português. "CPI" do Brasil é IPCA; "YoY" é em 12 meses, não "no ano". */
  function nomeDado(t, pais) {
    let s = String(t || '').trim(); if (!s) return '';
    const pib = /\b(pib|gdp)\b/i.test(s), per = /\b(yoy|y\/y|anual)\b/i.test(s) ? ' em 12 meses' : /\b(mom|m\/m|mensal)\b/i.test(s) ? ' no mês' : /\b(qoq|q\/q|tri\/tri)\b/i.test(s) ? (pais === 'US' && pib ? ' no trimestre, em ritmo anual' : ' no trimestre') : '';
    if (pais === 'BR') {
      if (/ipca\s*-?\s*15|((mid[- ]?month|pr[ée]via).*(cpi|ipca|infla)|(cpi|ipca|infla).*(mid[- ]?month|pr[ée]via))/i.test(s)) return 'IPCA-15' + per;
      if (/\b(cpi|ipca)\b/i.test(s) && !/focus|n[uú]cleo|core/i.test(s)) return 'IPCA' + per;
    }
    for (const [rx, r] of [[/\bDurable Goods Orders\b/gi, 'Encomendas de bens duráveis'], [/\bIndustrial Production\b/gi, 'Produção industrial'], [/\bPersonal Spending\b/gi, 'Gastos das famílias'], [/\bPersonal Income\b/gi, 'Renda das famílias'], [/\bPending Home Sales\b/gi, 'Vendas pendentes de imóveis'], [/\bContinuing Jobless Claims\b/gi, 'Pedidos contínuos de auxílio-desemprego'], [/\bInflation Rate\b/gi, 'Inflação ao consumidor'], [/\b(?:Price Index|Growth Rate)\b/gi, ''], [/\b(?:Final|Fin)\b/g, 'final'], [/\b(?:yoy|y\/y|mom|m\/m|qoq|q\/q|anual|mensal|tri\/tri)\b/gi, ''], [/\bPCE\s*\(inflação Fed\)/gi, 'PCE'], [/\s*ao consumidor\s*\(CPI\)|\s*\(CPI\)/g, ' ao consumidor']]) s = s.replace(rx, r);
    return s.replace(/\s{2,}/g, ' ').trim() + per;
  }
  const TIPOS = [
    ['inflacao', /ipca|\bcpi\b|\bpce\b|infla|igp|\bppi\b/i, { acima: 'inflação mais alta que a esperada costuma pesar contra corte de juros', abaixo: 'inflação mais baixa que a esperada costuma dar mais espaço para os juros caírem' }],
    ['desemprego', /unemployment rate|desemprego(?!.*(pedid|aux))/i, { acima: 'desemprego maior que o esperado sugere economia mais fraca', abaixo: 'desemprego menor que o esperado sugere mercado de trabalho firme' }],
    ['pedidos', /jobless|aux[ií]lio|seguro-desemprego/i, { acima: 'mais pedidos que o esperado sugerem trabalho mais fraco', abaixo: 'menos pedidos que o esperado sugerem trabalho firme' }],
    ['atividade', /payroll|\bpib\b|\bgdp\b|varejo|retail|\bpmi\b|\bism\b|produ[çc][ãa]o|dur[áa]veis|durable|confian[çc]a|confidence|vendas|sales|housing/i, { acima: 'atividade mais forte que a esperada tende a tirar a pressa por corte de juros', abaixo: 'atividade mais fraca que a esperada reforça a conversa sobre desaceleração' }]
  ];
  const numero = (v) => { const m = String(v ?? '').replace(/\./g, (c, i, t) => (/,/.test(t) ? '' : c)).replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
  const valor = (v, e) => { const x = String(v).trim(), u = String(e.un || e.escala || ''); return (/^-?\d+\.\d+$/.test(x) ? x.replace('.', ',') : x) + (/\d$/.test(x) ? u : ''); };
  /** Indicadores que já saíram, com a comparação feita em conta. Diferença mínima é "praticamente em linha", não surpresa. */
  function surpresas(eventos, max = 4) {
    const out = [];
    for (const e of Array.isArray(eventos) ? eventos : []) {
      const a = numero(e?.atual), p = numero(e?.proj); if (a == null) continue;
      const nome = nomeDado(e.t, e.p), d = p == null ? null : a - p, folga = p == null ? 0 : Math.max(0.0101, Math.abs(p) * 0.02);
      const comp = d == null ? 'sem projeção publicada' : d === 0 ? 'em linha com a projeção' : Math.abs(d) <= folga ? 'praticamente em linha com a projeção' : d > 0 ? 'acima da projeção' : 'abaixo da projeção';
      const tipo = TIPOS.find((x) => x[1].test(nome + ' ' + (e.t || '')));
      const leitura = d == null || !tipo ? '' : /linha/.test(comp) ? 'sozinho, não muda o quadro' : tipo[2][d > 0 ? 'acima' : 'abaixo'];
      out.push({ dado: nome, pais: e.p === 'BR' ? 'Brasil' : e.p === 'US' ? 'Estados Unidos' : String(e.p || ''), hora: String(e.hora || ''), resultado: valor(e.atual, e), projecao: p == null ? '' : valor(e.proj, e), anterior: e.ant == null ? '' : valor(e.ant, e), comparacao: comp, leitura });
      if (out.length >= max) break;
    }
    return out;
  }
  /** Ligações entre ativos medidas agora. q(nome) → variação do dia em % ou null (fechado, atrasado ou sem dado). */
  function ligacoes(q, { max = 4, passado = false } = {}) {
    const mov = (x) => movimento(x, passado);
    const v = (k) => { try { const x = q(k); return fin(x) ? Number(x) : null; } catch { return null; } }, L = [], add = (peso, fato, leitura) => L.push({ peso, fato, leitura });
    const par = (nome, cod, acoes, corte) => {
      const m = v(cod); if (m == null || Math.abs(m) < corte) return;
      const a = acoes.map(([n, k]) => [n, v(k)]).filter((x) => x[1] != null); if (!a.length) return;
      const contra = a.filter((x) => Math.abs(x[1]) >= 0.2 && Math.sign(x[1]) !== Math.sign(m)), junto = a.filter((x) => Math.abs(x[1]) >= 0.2 && Math.sign(x[1]) === Math.sign(m));
      add(Math.abs(m) + (contra.length ? 2 : 0), `o ${nome} ${mov(m)}; ${a.map(([n, x]) => n + ' ' + mov(x)).join(' e ')}`, contra.length && !junto.length ? 'as ações do setor aqui andam na contramão' : junto.length && !contra.length ? 'o movimento chega às ações do setor aqui' : contra.length ? 'as ações do setor se dividem' : 'as ações do setor quase não reagem');
    };
    par('petróleo', 'BRENT', [['Petrobras', 'PETR4'], ['Prio', 'PRIO3']], 1); par('minério de ferro', 'MINERIO', [['Vale', 'VALE3'], ['CSN', 'CSNA3']], 0.8);
    const dol = v('USDBRL'), dxy = v('DXY'); if (dol != null && dxy != null && Math.max(Math.abs(dol), Math.abs(dxy)) >= 0.15 && Math.min(Math.abs(dol), Math.abs(dxy)) >= 0.05) add(1.6 + Math.abs(dol - dxy), `o dólar ${mov(dxy)} contra as principais moedas e ${mov(dol)} contra o real`, Math.sign(dol) !== Math.sign(dxy) ? (dol < 0 ? 'o real se sai melhor que as principais moedas hoje' : 'o real se sai pior que as principais moedas hoje') : 'o câmbio aqui acompanha o exterior');
    const ib = v('IBOV'), sp = v('SPX'); if (ib != null && sp != null && Math.max(Math.abs(ib), Math.abs(sp)) >= 0.2) add(1 + Math.abs(ib - sp), `o Ibovespa ${mov(ib)} e o S&P quinhentos ${mov(sp)}`, Math.sign(ib) !== Math.sign(sp) && Math.min(Math.abs(ib), Math.abs(sp)) >= 0.1 ? 'a bolsa brasileira se descola de Nova York' : Math.abs(ib - sp) >= 0.7 ? 'mesma direção, com ritmo bem diferente' : 'a bolsa brasileira acompanha Nova York');
    const bt = v('BTC'), nq = v('NASDAQ'); if (bt != null && nq != null && Math.abs(bt) >= 2) add(1 + Math.abs(bt) / 3, `o Bitcoin ${mov(bt)} e a Nasdaq ${mov(nq)}`, Math.abs(nq) < 0.1 ? 'o movimento é das criptomoedas, sem confirmação nas ações de tecnologia' : Math.sign(bt) === Math.sign(nq) ? (bt > 0 ? 'os dois lados mais arriscados sobem juntos' : 'os dois lados mais arriscados caem juntos') : 'criptomoedas e tecnologia andam em direções opostas');
    return L.sort((a, b) => b.peso - a.peso).slice(0, max).map(({ fato, leitura }) => ({ fato, leitura }));
  }

  /** Conserta o que soa mal no ouvido, venha da IA ou do roteiro do aparelho. */
  function limparFala(t) {
    return String(t || '').replace(/,?\s+o que (?:gerou|provocou|causou) /gi, '; no mesmo dia, houve ')
      .replace(/([ií]ndice d[óo]lar)\s*,\s*(?:ou\s+)?(?:o\s+)?(?:[ií]ndice d[óo]lar\s*)?(?:D\s?X\s?Y\s*)?,(?=\s)/gi, '$1').replace(/([ií]ndice d[óo]lar)\s*\(?\s*D\s?X\s?Y\b(?:\s*\))?/gi, '$1')
      .replace(/\b(S&P(?:\s+(?:500|quinhentos))?|Nasdaq|Dow Jones|Ibovespa)\s+à vista\b/gi, '$1').replace(/\bpetr[óo]leo Brent e (?:o )?petr[óo]leo W\s?T\s?I\b/gi, 'petróleo Brent e o W T I')
      .replace(/\b(?:no|do) acumulado (?:anual|do ano|em doze meses|em 12 meses)\b/gi, 'em doze meses').replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim();
  }
  const VAZIAS = [
    [/lateraliza[çc][ãa]o( e consolida[çc][ãa]o)?|ambiente de consolida[çc][ãa]o/i, 'troque "lateralização e consolidação" pelo que os preços mostram'],
    [/humor misto|sentimento misto|cen[áa]rio misto/i, 'troque "humor misto" por quem sobe e quem cai'],
    [/(aten[çc][ãa]o|cautela) redobrada|manter a cautela|mantendo a cautela|com cautela/i, 'tire o conselho genérico de cautela'],
    [/aus[êe]ncia de (novos )?gatilhos|novos gatilhos macroecon/i, 'tire "ausência de gatilhos"; diga o próximo evento com horário'],
    [/como (diz|dizia|ensina|lembra) [A-ZÁÉÍÓÚ]|lembrando que, como/i, 'tire a citação de autor'],
    [/pares emergentes|moedas emergentes/i, 'o índice dólar mede moedas fortes, não emergentes; diga "principais moedas"'],
    [/[íi]ndices? [^.]{0,25}[àa] vista no [úu]ltimo fechamento|[úu]ltima leitura oficial|avan[çc]o consolidado/i, 'tire a etiqueta técnica; diga "fechou em alta" ou "fechou em baixa"'],
    [/investidores (ponderam|avaliam|digerem)|busca por ajustes|cen[áa]rio que se confirmou/i, 'tire a frase sobre o que investidores pensam; os dados não mostram isso'],
    [/vale (notar|lembrar|ressaltar|destacar)/i, 'tire "vale notar"; diga direto']
  ];
  /* v1711: "impulsionado pelo apetite ao risco", "pesando sobre o setor": é causa, mesmo sem a palavra "porque". */
  const RX_CAUSA = '(?:impulsionad|puxad|pressionad|sustentad|embalad|favorecid|prejudicad|motivad|provocad)[oa]s? (?:por|pel[oa]s?)\\b|(?:pesando|pressionando|impulsionando|derrubando|puxando|favorecendo|prejudicando)\\b|(?:graças a|por conta d|em meio a|na esteira d|em reação a|refletindo|reflexo d|devido a|por causa d|em razão d)';
  const semAcento = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const COMUNS = new Set('sobre mercado mercados setor setores ativos ativo risco apetite nova york sessao exterior acoes bolsa bolsas brasil americana americano'.split(' '));
  /** A causa só vale se vier de uma notícia ou análise recebida: precisa ter uma palavra própria em comum com ela. */
  const temFonte = (trecho, fontes) => { const f = ' ' + semAcento(fontes).replace(/[^a-z0-9]+/g, ' ') + ' '; return semAcento(trecho).replace(/[^a-z0-9]+/g, ' ').split(' ').slice(1).some((x) => x.length > 4 && !COMUNS.has(x) && f.includes(' ' + x + ' ')); };
  /** Tira da frase a causa que os dados não mostram. O fato fica. */
  function cortarCausa(t, fontes) {
    const abre = (x) => x.replace(/^[\s,;]+/, '').replace(/^[a-zà-ú]/, (l) => l.toUpperCase());
    return String(t || '').split(/(?<=[.!?])\s+/).map((frase) => {
      // v1712: causa que ABRE a frase ("Em meio a esse movimento, ...") sai com a vírgula dela; antes ficava ". ," no meio do texto.
      const ini = new RegExp('^(?:' + RX_CAUSA + ')[^,.;:!?]*,\\s*', 'i').exec(frase); let f = ini && !temFonte(' ' + ini[0], fontes) ? abre(frase.slice(ini[0].length)) : frase;
      f = f.replace(new RegExp('(?<=\\S)(?<![,;:]?\\s(?:e|mas|que|se|é|está|segue|foi))(?:,|;)?\\s+(?:e\\s+)?(?:' + RX_CAUSA + ')[^,.;:!?]*(,\\s+onde\\b)?', 'gi'), (m, onde) => (temFonte(m, fontes) ? m : onde ? ', enquanto' : ''));
      f = f.replace(/^((?:O|A|Os|As) [^,]{2,30}), (?=(?:cai|sobe|recua|avança|opera|segue|fica)\b)/, '$1 ');
      return f.replace(/\s+([.,;])/g, '$1').replace(/,\s*([.;,])/g, '$1').replace(/\b(e|mas|que), /g, '$1 ');
    }).filter((f) => /[a-zà-ú]{3}/i.test(f)).join(' ');
  }
  const UNI = 'zero uma duas três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' '), DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta'];
  const ext = (n, masc) => { const u = (k) => (masc && k === 1 ? 'um' : masc && k === 2 ? 'dois' : UNI[k]); return n < 20 ? u(n) : DEZ[Math.floor(n / 10)] + (n % 10 ? ' e ' + u(n % 10) : ''); };
  /** "15:54" → "São quinze horas e cinquenta e quatro minutos". A IA inventava "quatro menos seis da tarde". */
  function horaFalada(h) { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); if (!m || +m[1] > 23 || +m[2] > 59) return ''; const H = +m[1], M = +m[2]; return (H === 1 ? 'É ' : 'São ') + ext(H) + (H === 1 || H === 0 ? ' hora' : ' horas') + (M ? ' e ' + ext(M, true) + (M === 1 ? ' minuto' : ' minutos') : ''); }
  const acertarHora = (t, h) => { const f = horaFalada(h); return f ? String(t || '').replace(/\b(?:agora\s+)?(?:s[ãa]o|é)\s+[^.!?,;]{2,70}?(?=,?\s+(?:em|no hor[áa]rio de) Bras[íi]lia)/i, f) : String(t || ''); };
  /* v1713: data, dado do dia e próximo pregão não dependem da memória da IA. */
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'], MESES = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
  const dataSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), semana = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay(), diaSP = (ms) => semana(dataSP(ms));
  const porExtenso = (iso) => DIAS[semana(iso)] + ', ' + (+iso.slice(8) === 1 ? 'primeiro' : ext(+iso.slice(8), true)) + ' de ' + MESES[+iso.slice(5, 7) - 1];
  /** "sessão desta terça-feira" numa quarta vira "desta quarta-feira". Só mexe em quem fala de hoje. */
  const acertarDia = (t, ms) => String(t || '').replace(/\b(d?n?est[ea]|hoje,|hoje é)\s+(segunda|terça|quarta|quinta|sexta|sábado|domingo)(-feira)?(?![a-zà-ú])/gi, (m, a) => { const d = DIAS[diaSP(ms)], masc = /sábado|domingo/.test(d); return (/est[ea]$/i.test(a) ? a.slice(0, -1) + (masc ? 'e' : 'a') : a) + ' ' + d; });
  /** Calendário de hoje em frases prontas. ctx = DiarioSessoes.context(ms). */
  function calendario(ctx, ms) {
    const hoje = dataSP(ms), am = dataSP(ms + 864e5), prox = String(ctx?.b3?.nextDate || ''), ok = /^\d{4}-\d{2}-\d{2}$/.test(prox) && prox > hoje, util = ![0, 6].includes(semana(am));
    let us = null; try { us = root.DiarioSessoes?.context(Date.parse(am + 'T15:30:00Z')).us; } catch {}
    const eua = us?.date === am && us.open ? (us.early ? ' Nova York terá sessão reduzida.' : ' Nova York terá sessão normal.') : ' Nova York também não terá sessão.';
    return { hoje: porExtenso(hoje), proximo: ok ? porExtenso(prox) : '', aviso: ok && prox > am && util ? 'Amanhã não tem pregão na B3; o próximo é ' + porExtenso(prox) + '.' + eua : '' };
  }
  const chaveDado = (n) => (/IPCA|PCE|PIB|payroll|desemprego|varejo|inflação|Copom|juros|bens duráveis|confiança/i.exec(String(n || '')) || [String(n || '').split(' ')[0]])[0].toLowerCase();
  const faltaDado = (t, surpresas) => { const x = String(t || '').toLowerCase().replace(/p\s+c\s+e/g, 'pce'); return (surpresas || []).length > 0 && !surpresas.some((s) => x.includes(chaveDado(s.dado))); };
  /** Põe antes da despedida o que não pode faltar: os dados do dia e o aviso de que a B3 não abre amanhã. */
  function completar(t, { surpresas = [], aviso = '' } = {}) {
    const f = String(t || '').trim().split(/(?<=[.!?])\s+/), mais = []; if (faltaDado(t, surpresas)) mais.push(...surpresas.slice(0, 2).map((s) => linhaSurpresa(s)));
    if (aviso && !/B3 (?:não abre|fecha|estará fechada|não tem pregão)|(?:sem|não tem|não haverá) pregão|próximo pregão/i.test(t)) mais.push(aviso);
    if (!mais.length) return String(t || ''); let i = f.length; while (i > 1 && /^(boa (noite|tarde)|bom |até |você ouviu|bons negócios)/i.test(f[i - 1])) i--;
    f.splice(i, 0, ...mais); return f.join(' ');
  }
  const SEGURO = /\b(porque|por causa d|devido a|em raz[ãa]o d|motivad[oa]s? por|provocad[oa]s? por|reflexo d|refletindo)\b/i;
  /** problemas: frases curtas em português, prontas para o pedido de reescrita. */
  function revisar(texto, { formato = 'boletim', fontes = '', surpresas = [], agora = null } = {}) {
    const t = String(texto || ''), fr = t.split(/(?<=[.!?])\s+/).filter(Boolean), pr = [], nums = (s) => (s.match(/por cento|vírgula(?![^.]{0,24}por cento)|\d+[.,]?\d*\s*%/gi) || []).length;
    const total = nums(t), lim = formato === 'programa' ? 15 : 10; if (total > lim) pr.push(`são ${total} números; fique com no máximo ${lim} e corte os menos importantes`);
    const cheias = fr.filter((f) => nums(f) > 2).length; if (cheias) pr.push(`${cheias} frase(s) com mais de dois números; divida e explique`);
    for (const [rx, m] of VAZIAS) if (rx.test(t)) pr.push(m);
    if (/\bC\s?P\s?I\b/.test(t) && fr.some((f) => /C\s?P\s?I/.test(f) && /brasil/i.test(f))) pr.push('a inflação do Brasil é IPCA ou IPCA quinze, nunca C P I');
    const causa = new RegExp('(?:' + RX_CAUSA + ')[^,.;:!?]*', 'gi');
    for (const f of fr) if ((SEGURO.test(f) || (f.match(causa) || []).some((x) => !temFonte(x, fontes))) && !/\b(pode|podem|tende|costuma|sugere|segundo|de acordo|não (se sabe|há)|sem confirma)/i.test(f)) { pr.push('há causa afirmada sem prova nos dados ("' + f.slice(0, 70) + '"); diga só o fato ou marque como possibilidade'); break; }
    if (faltaDado(t, surpresas)) pr.push('faltou o radar macro: conte ' + surpresas.slice(0, 2).map((s) => s.dado).join(' e ') + ', que saíram hoje');
    if (agora && acertarDia(t, agora) !== t) pr.push('o dia da semana está errado: hoje é ' + DIAS[diaSP(agora)]);
    return { ok: !pr.length, problemas: pr, numeros: total };
  }
  /** Linhas prontas para o roteiro feito no aparelho, quando a IA não responde. */
  const maiusc = (x) => x[0].toUpperCase() + x.slice(1);
  const linhaLigacao = (l) => l.fato.split('; ').map((x) => maiusc(x) + '.').join(' ') + ' ' + maiusc(l.leitura) + '.';
  const linhaSurpresa = (s) => `${s.pais === 'Brasil' ? 'No Brasil' : 'Nos Estados Unidos'}${s.hora ? ', às ' + s.hora : ''}, saiu ${s.dado}: ${s.resultado}, ${s.comparacao}${s.projecao && !/linha|sem proj/.test(s.comparacao) ? ' de ' + s.projecao : ''}.${s.leitura ? ' ' + s.leitura[0].toUpperCase() + s.leitura.slice(1) + '.' : ''}`;

  const REGRAS = 'REDAÇÃO PARA O OUVIDO (v1710, OBRIGATÓRIO): '
    + 'Você é jornalista, não leitor de cotações. Todo número precisa responder "e daí?" na mesma frase ou na seguinte; número sem consequência fica de fora. No máximo dois números por frase e dez no boletim inteiro (quinze no programa completo). Arredonde: "quase três e meio por cento" é melhor que "três vírgula quarenta e oito". '
    + 'Frases curtas, voz ativa, ordem direta. Fale "S&P quinhentos", "Nasdaq", "dólar" e "índice dólar", sem "à vista" e sem soletrar siglas à toa; explique a sigla uma vez ("o P C E, a inflação que o Federal Reserve acompanha"). '
    + 'QUATRO NATUREZAS, sempre distinguíveis para quem ouve: FATO (o preço ou a notícia), DADO (indicador com resultado e projeção; use a "comparacao" que veio pronta), LEITURA (só as que vieram em "ligacoes" e "surpresas", ditas como leitura: "a leitura é", "isso costuma", "por enquanto") e OPINIÃO (não dê). '
    + 'CAUSA: nunca diga por que um ativo se moveu se o motivo não estiver em "noticias" ou em "analisesSchwartz". Quando for relevante e não houver motivo, diga em poucas palavras que os dados não mostram a causa. "Impulsionado por", "pressionado por", "pesando sobre" e "em meio a" também são causa. Não generalize para o setor o que só uma ação mostra. '
    + 'PROIBIDO: "lateralização", "consolidação", "humor misto", "cautela redobrada", "ausência de gatilhos", "vale notar", citação de autor, lição de moral e conselho genérico. ';
  const BLOCOS = 'CINCO BLOCOS, EM FLUXO CONTÍNUO (não anuncie os nomes): '
    + '1) ABERTURA: hora e a história mais importante do momento em uma frase, escolhida por você entre o maior movimento, o dado mais relevante ou a notícia de maior peso. Depois, o sentimento predominante, dito com quem sobe e quem cai. '
    + '2) BRASIL E EXTERIOR: Ibovespa, dólar e Nova York contados pela relação entre eles (use "ligacoes"). Não liste os três índices americanos com número; cite um e resuma os outros. '
    + '3) RADAR MACRO: os indicadores que saíram, com o que era esperado, o que veio e o que isso costuma significar para juros e bolsa (use "surpresas"). Se veio em linha, diga que sozinho não muda o quadro. '
    + '4) DESTAQUES: no máximo dois, entre empresas, commodities, cripto e notícias, cada um com o efeito já visível em outro ativo. '
    + '5) FECHAMENTO: o que acompanhar a seguir, com horário, e o que confirmaria ou desmentiria a leitura do dia. Termine com uma despedida curta. ';
  root.DiarioRadioEditorial = Object.freeze({ version: 1710, nomeDado, surpresas, ligacoes, limparFala, acertarDia, calendario, completar, cortarCausa, horaFalada, acertarHora, revisar, linhaLigacao, linhaSurpresa, REGRAS, BLOCOS });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/preco-unico.js === */
/* v1454 — Preço único: uma leitura de cotação para todas as telas.
 * Ordem: Profit conectado e fresco (≤3 min) → mesma leitura da barra/Mercado (DiarioMarketData e listas
 * de Cotações) → rota pública /v1/cotacoes-ativos no Cloudflare (qualquer ação B3 ou EUA). Fica o dado
 * com horário mais novo. Sem Supabase, sem timer próprio: o ciclo roda junto do desenho da barra (2 s)
 * e só busca a rede para ativos que estão na tela, a cada 30 s com bolsa aberta e 5 min fechada.
 * Elementos com data-pu-tk são atualizados no lugar (sem redesenhar a tela).
 */
(function (root) {
  'use strict';
  if (root.DiarioPreco) return;
  const ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/cotacoes-ativos';
  const PROFIT_FRESCO = 180000;
  const ESQUECE = 180000; // ativo some da lista de busca 3 min depois de sair da tela
  const memo = Object.create(null); // 'BR:ABEV3' → {px,d1,ant,at,fonte,lido}
  const quer = Object.create(null); // 'BR:ABEV3' → último pedido
  const naTela = Object.create(null); // v1634: 'US:IT' → última vez que apareceu na tela
  let ultima = 0, emVoo = null, falhas = 0;

  const BR_RE = /^[A-Z][A-Z0-9]{3}\d{1,2}[A-Z]?$/; // v1455: aceita B3SA3
  const limpa = (tk) => String(tk || '').toUpperCase().trim().replace(/^(?:BMFBOVESPA|BOVESPA|B3|NASDAQ|NYSE|AMEX|OTC|ARCA|BATS):/, '').replace(/\.SA$/, '');
  function mercado(tk, mk) {
    const m = String(mk || '').toUpperCase();
    if (m === 'BR' || m === 'B3' || m === 'FII') return 'BR';
    if (m === 'US' || m === 'EUA' || m === 'USA' || m === 'NYSE' || m === 'NASDAQ' || m === 'ETF-US') return 'US';
    return BR_RE.test(limpa(tk)) ? 'BR' : 'US';
  }
  const chave = (tk, mk) => { const t = limpa(tk); return t ? mercado(t, mk) + ':' + t : ''; };
  const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : null; };
  const hora = (o) => { const t = Date.parse(o?.at || o?.horarioPreco || o?.priceAt || o?.em || o?.dado_em || ''); return Number.isFinite(t) ? t : null; };
  const cq = () => { try { return typeof CQ !== 'undefined' && CQ ? CQ : root.CQ || null; } catch { return root.CQ || null; } };
  /* v1805: cotação mais velha nunca substitui a mais nova. Vale para a memória da rota, as listas de Cotações
   * (CQ.d) e as do Terminal: a borda pode responder de um cache mais antigo e o número voltava no tempo. */
  /** true se `nova` pode entrar no lugar de `atual`: só fica a antiga quando as duas têm horário e a nova é mais velha. */
  function maisNova(atual, nova) {
    if (!atual || !(num(atual.px) > 0)) return true;
    if (!nova || !(num(nova.px) > 0)) return false;
    const ha = hora(atual), hn = hora(nova);
    return !(ha && hn && hn < ha - 1000);
  }
  /** Lista nova de cotações com cada item mais velho trocado pelo da lista anterior (mesmo símbolo). */
  function mesclarItens(antigos, novos) {
    if (!Array.isArray(novos) || !Array.isArray(antigos) || !antigos.length) return novos;
    const id = (x) => String(x?.s || x?.c || x?.tk || '').toUpperCase();
    const ant = new Map(antigos.filter((x) => id(x)).map((x) => [id(x), x]));
    return novos.map((x) => { const a = ant.get(id(x)); return a && !maisNova(a, x) ? a : x; });
  }

  function deProfit(tk, agora) {
    const p = cq()?.pf?.[tk];
    const h = hora(p);
    if (p && num(p.px) > 0 && h && h <= agora + 60000 && agora - h < PROFIT_FRESCO) return { px: num(p.px), d1: num(p.d1), ant: num(p.fechamentoAnterior ?? p.pc), at: new Date(h).toISOString(), src: 'Profit', fonte: 'Profit' };
    return null;
  }
  function daLeitura(mk, tk) {
    // Mesma leitura que a barra de cotações e o Início usam (inclui sobreposição do Profit).
    if (mk === 'BR') {
      try {
        const md = root.DiarioMarketData;
        const q = md?.has?.(tk) ? md.get(tk) : null;
        if (q && num(q.px) > 0) return { px: num(q.px), d1: num(q.d1), ant: num(q.fechamentoAnterior), at: q.horarioPreco || null, src: q.fonte === 'Profit' ? 'Profit' : 'TV', fonte: q.fonte || 'TradingView' };
      } catch {}
    }
    try {
      const d = cq()?.d || {};
      for (const aba of mk === 'BR' ? ['br'] : ['us', 'adr']) {
        const row = (d[aba]?.itens || []).find((r) => r && (String(r.s || '').split(':').pop() === tk || r.c === tk) && num(r.px) > 0);
        if (row) return { px: num(row.px), d1: num(row.d1 ?? row.chg), ant: num(row.fechamentoAnterior), at: row.horarioPreco || null, src: 'TV', fonte: 'TradingView' };
      }
    } catch {}
    return null;
  }
  function daRota(k) {
    const m = memo[k];
    return m ? { px: m.px, d1: m.d1, ant: m.ant, at: m.at, src: m.fonte === 'Yahoo' ? 'Yahoo' : m.fonte === 'Finnhub' ? 'Finnhub' : 'TV', fonte: m.fonte } : null; // v1475: Finnhub nas ações dos EUA
  }

  /** Cotação atual do ativo, ou null. Registra o ativo para a próxima busca. */
  function get(tk, mk, agora = Date.now()) {
    const k = chave(tk, mk);
    if (!k || root.DIARIO_DEMO) return null;
    quer[k] = agora;
    const [m, t] = k.split(':');
    const pf = deProfit(t, agora);
    if (pf) return pf;
    /* v1705: leitura guardada no aparelho com mais de 7 dias não é preço de hoje (a Apple abria com o valor de novembro). */
    const recente = (q) => { const h = hora(q); return q && h && agora - h > 7 * 864e5 ? null : q; };
    const a = recente(daLeitura(m, t)), b = daRota(k);
    if (a?.src === 'Profit' && hora(a) && agora - hora(a) < PROFIT_FRESCO) return a;
    // v1652: a mesma regra de DiarioDados.escolherPreco — entre Profit salvo, Cotações e a rota, fica o mais novo.
    const D = root.DiarioDados;
    if (D?.escolherPreco) {
      const sv = recente(cq()?.saved?.[t]);
      return D.escolherPreco({ profitSalvo: sv && num(sv.px) > 0 ? { px: num(sv.px), d1: num(sv.d1), em: sv.em } : null, outros: [a, b].filter(Boolean) }, agora);
    }
    if (a && b) { const ha = hora(a), hb = hora(b); return hb && (!ha || hb > ha + 1000) ? b : a; }
    return a || b || null;
  }

  /** v1652: garante o preço de uma lista de ativos já (lotes de 60), para telas que montam tabelas inteiras. */
  function garantir(tks, mk) {
    const agora = Date.now(), lista = [];
    for (const tk of tks || []) { const k = chave(tk, mk); if (k) { quer[k] = agora; if (!memo[k] || agora - (memo[k].lido || 0) > intervalo(agora)) lista.push(k); } }
    if (!lista.length || root.DIARIO_DEMO || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.resolve(false);
    const lotes = [];
    for (let i = 0; i < lista.length; i += 60) lotes.push(lista.slice(i, i + 60));
    return Promise.all(lotes.map((l) => {
      const br = l.filter((k) => k.startsWith('BR:')).map((k) => k.slice(3)), us = l.filter((k) => k.startsWith('US:')).map((k) => k.slice(3));
      return fetch(ROTA + '?br=' + br.join(',') + '&us=' + us.join(','), { credentials: 'omit' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { const lido = Date.now(); for (const [k, q] of Object.entries(j?.itens || {})) if (num(q?.px) > 0) { if (!maisNova(memo[k], q)) { memo[k].lido = lido; continue; } memo[k] = { px: num(q.px), d1: num(q.d1), ant: num(q.ant), at: q.at || null, fonte: q.fonte || 'TradingView', lido, abe: num(q.abe), max: num(q.max), min: num(q.min), vol: num(q.vol) }; } /* v1675: dia completo para a caixinha; v1805: resposta mais velha não volta o preço */ return true; })
        .catch(() => false);
    })).then((r) => r.some(Boolean));
  }

  const aberta = (agora = Date.now()) => {
    // Janela larga (B3 9h55 e EUA até o fim do pós-mercado, em horário de Brasília).
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
    const min = +p.hour * 60 + +p.minute;
    // v1486: feriado na B3 e nos EUA ao mesmo tempo = mercado fechado (busca a cada 5 min, não 30 s).
    try { const S = root.DiarioSessoes; if (S?.tradingDay) { const d = S.local(agora, 'America/Sao_Paulo').date; if (S.tradingDay('B3', d) === false && S.tradingDay('US', d) === false) return false; } } catch {}
    return !['Sat', 'Sun'].includes(p.weekday) && min >= 9 * 60 + 55 && min <= 22 * 60;
  };
  /* v1683: B3 e Nova York fechadas = preço não muda; 15 min. Ativo novo na tela é buscado na hora, só ele. */
  const parado = (agora) => (root.DiarioNuvem?.nivel?.(agora) || 0) > 0;
  const tentou = {};
  const intervalo = (agora) => (parado(agora) ? 900000 : aberta(agora) ? 30000 : 300000) * Math.min(8, 2 ** falhas);

  function pedidos(agora) {
    // v1634: o que está na tela vem primeiro, depois o pedido mais recente. Antes a lista ia em ordem alfabética
    // e cortava em 60: com muitos ativos registrados pelos motores, IT e DECK da Carteira EUA ficavam sem preço.
    const br = [], us = [];
    for (const k of Object.keys(quer)) {
      if (agora - quer[k] > ESQUECE) { delete quer[k]; delete naTela[k]; continue; }
      (k.startsWith('BR:') ? br : us).push(k);
    }
    const peso = (k) => (agora - (naTela[k] || 0) < 10000 ? 1e15 : 0) + quer[k];
    const corta = (l) => l.sort((a, b) => peso(b) - peso(a) || (a < b ? -1 : 1)).slice(0, 60).map((k) => k.slice(3)).sort();
    return { br: corta(br), us: corta(us) };
  }

  function buscar(agora = Date.now(), forcar = false) {
    if (emVoo) return emVoo;
    if (root.DIARIO_DEMO || root.document?.hidden || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.resolve(false);
    let { br, us } = pedidos(agora);
    if (!forcar && agora - ultima < intervalo(agora)) {
      if (!parado(agora) || agora - ultima < 5000) return Promise.resolve(false);
      const falta = (m) => (t) => { const k = m + ':' + t; if (memo[k] || agora - (tentou[k] || 0) < 900000) return false; tentou[k] = agora; return true; };
      br = br.filter(falta('BR')); us = us.filter(falta('US'));
    }
    if (!br.length && !us.length) return Promise.resolve(false);
    ultima = agora;
    const url = ROTA + '?br=' + br.join(',') + '&us=' + us.join(',');
    emVoo = fetch(url, { credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((j) => {
        const lido = Date.now();
        for (const [k, q] of Object.entries(j?.itens || {})) if (num(q?.px) > 0) { if (!maisNova(memo[k], q)) { memo[k].lido = lido; continue; } memo[k] = { px: num(q.px), d1: num(q.d1), ant: num(q.ant), at: q.at || null, fonte: q.fonte || 'TradingView', lido, abe: num(q.abe), max: num(q.max), min: num(q.min), vol: num(q.vol) }; } // v1675: dia completo para a caixinha; v1805: resposta mais velha não volta o preço
        falhas = 0;
        return true;
      })
      .catch(() => { falhas = Math.min(falhas + 1, 3); return false; })
      .finally(() => { emVoo = null; });
    return emVoo;
  }

  const fmt = (n, d = 2) => (num(n) === null ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));

  const moeda = (n, estilo) => (estilo === 'usd'
    ? Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
    : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));

  function variacao(el, q) {
    const base = num(el.getAttribute('data-pu-base'));
    const sinal = el.getAttribute('data-pu-sinal') === '-1' ? -1 : 1;
    if (base > 0) return ((q.px / base) - 1) * 100 * sinal;
    return q.d1;
  }

  /** Atualiza no lugar os elementos marcados. Só mexe no texto quando muda. */
  function pintar(alvo = root.document) {
    if (!alvo?.querySelectorAll) return 0;
    const els = alvo.querySelectorAll('[data-pu-tk]');
    let mudou = 0;
    const agora = Date.now();
    els.forEach((el) => {
      const q = get(el.getAttribute('data-pu-tk'), el.getAttribute('data-pu-mk'), agora);
      if (!q) return;
      const campo = el.getAttribute('data-pu-campo') || 'px';
      const estilo = el.getAttribute('data-pu-fmt');
      let txt;
      if (campo === 'px') {
        const cur = el.getAttribute('data-pu-cur');
        txt = estilo ? moeda(q.px, estilo) : (cur ? cur + ' ' : '') + fmt(q.px, +(el.getAttribute('data-pu-dec') || 2));
      } else if (campo === 'calc') {
        // Valor, resultado e rentabilidade de uma posição: quantidade × preço (× câmbio) contra o custo.
        const qtd = num(el.getAttribute('data-pu-qtd')), fx = num(el.getAttribute('data-pu-fx')) || 1, custo = num(el.getAttribute('data-pu-custo'));
        if (!(qtd > 0)) return;
        const valor = qtd * q.px * fx, modo = el.getAttribute('data-pu-modo');
        const v = modo === 'lucro' ? (custo === null ? null : valor - custo) : modo === 'rent' ? (custo > 0 ? (valor / custo - 1) * 100 : null) : valor;
        if (v === null) return;
        txt = modo === 'rent' ? (v > 0 ? '+' : '') + fmt(v, 2) + '%' : moeda(v, estilo || 'brl');
        if (modo !== 'valor' && el.hasAttribute('data-pu-classe')) { el.classList.toggle('up', v > 1e-9); el.classList.toggle('dn', v < -1e-9); }
      } else if (campo === 'dia') {
        if (q.d1 === null || q.d1 === undefined) return;
        txt = (q.d1 > 0 ? '+' : '') + fmt(q.d1, 2) + '%';
        if (el.hasAttribute('data-pu-classe')) { el.classList.toggle('up', q.d1 > 1e-9); el.classList.toggle('dn', q.d1 < -1e-9); }
      } else if (campo === 'var') {
        const v = variacao(el, q);
        if (v === null) return;
        txt = (v >= 0 ? '+' : '') + fmt(v, +(el.getAttribute('data-pu-dec') || 1)) + '%';
        if (el.hasAttribute('data-pu-pill')) { el.classList.toggle('ativa', v >= 0); el.classList.toggle('stopada', v < 0); } // v1475: selo do Research troca de cor junto
        else el.style.color = v >= 0 ? '#34d399' : '#f87171';
      } else if (campo === 'src') {
        txt = q.src ? '· ' + q.src : '';
      } else return;
      if (el.textContent === txt) return;
      const antes = num(el.getAttribute('data-pu-ult'));
      el.textContent = txt;
      if (campo === 'px') {
        el.setAttribute('data-pu-ult', String(q.px));
        if (antes !== null && antes !== q.px && !root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
          el.classList.remove('pu-up', 'pu-down');
          void el.offsetWidth;
          el.classList.add(q.px > antes ? 'pu-up' : 'pu-down');
        }
      }
      mudou++;
    });
    if (mudou) { try { root.dispatchEvent(new CustomEvent('diario:preco', { detail: { mudou } })); } catch {} }
    return mudou;
  }

  /** Chamado a cada desenho da barra: registra o que está na tela, busca se for a hora e repinta. */
  function ciclo() {
    const doc = root.document;
    if (!doc || doc.hidden) return;
    const agora = Date.now();
    doc.querySelectorAll('[data-pu-tk]').forEach((el) => { const k = chave(el.getAttribute('data-pu-tk'), el.getAttribute('data-pu-mk')); if (k) { quer[k] = agora; naTela[k] = agora; } });
    pintar(doc);
    buscar(agora).then((novo) => { if (novo) pintar(doc); });
  }

  /** Atributos para marcar um valor que deve seguir o preço ao vivo. */
  function attrs(tk, mk, campo = 'px', extra = {}) {
    const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
    let s = ' data-pu-tk="' + esc(limpa(tk)) + '" data-pu-mk="' + esc(mercado(tk, mk)) + '" data-pu-campo="' + esc(campo) + '"';
    for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null && v !== '') s += ' data-pu-' + k + '="' + esc(v) + '"';
    return s;
  }

  try {
    const doc = root.document;
    if (doc && !doc.getElementById('pu-css')) {
      const st = doc.createElement('style');
      st.id = 'pu-css';
      st.textContent = '[data-pu-campo]{font-variant-numeric:tabular-nums}.pu-up{animation:pu-up 1.2s ease-out 1}.pu-down{animation:pu-down 1.2s ease-out 1}@keyframes pu-up{0%{background:rgba(16,185,129,.28)}100%{background:transparent}}@keyframes pu-down{0%{background:rgba(239,68,68,.28)}100%{background:transparent}}@media (prefers-reduced-motion:reduce){.pu-up,.pu-down{animation:none}}';
      (doc.head || doc.documentElement).appendChild(st);
    }
  } catch {}

  root.DiarioPreco = Object.freeze({ get, garantir, ciclo, pintar, buscar, attrs, chave, mercado, maisNova, mesclarItens, _memo: memo, _quer: quer, _pedidos: pedidos, _naTela: naTela, versao: 1652 });
})(typeof window !== 'undefined' ? window : globalThis);
;
/* === src/shared/qualidade-dados.js === */
/* v1490 — Central de Qualidade de Dados (Fase 2 do Projeto Master).
 * Não cria outro motor de cotações nem outro painel: junta o que já existe.
 *  - Registro único de fontes (estende DiarioFeedContrato.SOURCES; prioridade Profit → TradingView → Yahoo → brapi).
 *  - Seis estados padronizados e um tradutor dos vocabulários antigos (selo, contrato de feed, estado do mercado,
 *    recuperação de fundamentos, DATA CENTER).
 *  - Validação de cotações, fundamentos e macro, e um único portão para a IA (o que é divergente, indisponível
 *    ou em verificação não segue; atrasado só segue com o horário).
 *  - Histórico local: agregado diário por fonte (chamadas, falhas, latência, divergências, atrasos) no IndexedDB
 *    do aparelho, 90 dias, gravação no máximo a cada 60 s. Sem rede, sem KV, sem Supabase.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioQualidadeDados) root.DiarioQualidadeDados = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1490;

  const ESTADOS = Object.freeze({
    OPERACIONAL: 'OPERACIONAL',
    ATENCAO: 'ATENCAO',
    ATRASADO: 'ATRASADO',
    DIVERGENTE: 'DIVERGENTE',
    INDISPONIVEL: 'INDISPONIVEL',
    EM_VERIFICACAO: 'EM_VERIFICACAO',
  });
  const ROTULO = Object.freeze({
    OPERACIONAL: 'OPERACIONAL', ATENCAO: 'ATENÇÃO', ATRASADO: 'ATRASADO',
    DIVERGENTE: 'DIVERGENTE', INDISPONIVEL: 'INDISPONÍVEL', EM_VERIFICACAO: 'EM VERIFICAÇÃO',
  });
  const COR = Object.freeze({
    OPERACIONAL: 'tg', ATENCAO: 'am', ATRASADO: 'am', DIVERGENTE: 'tr', INDISPONIVEL: 'tr', EM_VERIFICACAO: 'am',
  });
  // Ordem de gravidade (maior = pior), para resumir um conjunto.
  const PESO = Object.freeze({ OPERACIONAL: 0, ATRASADO: 1, ATENCAO: 2, EM_VERIFICACAO: 3, DIVERGENTE: 4, INDISPONIVEL: 5 });

  /* ---------------- Registro único de fontes ---------------- */
  // ttl: idade máxima (ms) com mercado aberto para o dado ser considerado em dia.
  const MIN = 60000, H = 3600000, D = 86400000;
  const FONTES = Object.freeze({
    profit:      { nome: 'Profit (ponte local)', tipo: 'cotacao', mercados: ['BR'], prioridade: 1, ttl: 3 * MIN, entraPor: 'ponte no computador', tempoReal: true },
    tradingview: { nome: 'TradingView', tipo: 'cotacao', mercados: ['BR', 'US', 'CRYPTO'], prioridade: 2, ttl: 20 * MIN, entraPor: 'Cloudflare', atrasoMin: 15 },
    yahoo:       { nome: 'Yahoo Finance', tipo: 'cotacao', mercados: ['BR', 'US'], prioridade: 3, ttl: 20 * MIN, entraPor: 'Cloudflare', atrasoMin: 15 },
    brapi:       { nome: 'brapi', tipo: 'cotacao', mercados: ['BR'], prioridade: 4, ttl: 30 * MIN, entraPor: 'Cloudflare' },
    finnhub:     { nome: 'Finnhub', tipo: 'cotacao', mercados: ['US'], prioridade: 2, ttl: 2 * MIN, entraPor: 'Cloudflare', tempoReal: true },
    binance:     { nome: 'Binance', tipo: 'cotacao', mercados: ['CRYPTO'], prioridade: 1, ttl: MIN, entraPor: 'conexão direta', tempoReal: true },
    twelve:      { nome: 'Twelve Data', tipo: 'cotacao', mercados: ['US', 'FX'], prioridade: 5, ttl: 30 * MIN, entraPor: 'Cloudflare' },
    cloudflare:  { nome: 'Cloudflare (cotações)', tipo: 'cotacao', mercados: ['BR', 'US', 'CRYPTO'], prioridade: 3, ttl: 15 * MIN, entraPor: 'Cloudflare' },
    candles:     { nome: 'Candles (gráficos)', tipo: 'historico', mercados: ['BR', 'US'], prioridade: 3, ttl: 15 * MIN, entraPor: 'Cloudflare' },
    bcb:         { nome: 'Banco Central (SGS/Focus)', tipo: 'macro', mercados: ['BR'], prioridade: 1, ttl: 2 * D, entraPor: 'Cloudflare' },
    cvm:         { nome: 'CVM (balanços)', tipo: 'fundamento', mercados: ['BR'], prioridade: 1, ttl: 120 * D, entraPor: 'Cloudflare' },
    sec:         { nome: 'SEC (balanços EUA)', tipo: 'fundamento', mercados: ['US'], prioridade: 1, ttl: 120 * D, entraPor: 'Cloudflare' },
    screeners:   { nome: 'Screeners (indicadores)', tipo: 'fundamento', mercados: ['BR', 'US'], prioridade: 2, ttl: 7 * D, entraPor: 'Cloudflare' },
    noticias:    { nome: 'Notícias', tipo: 'noticia', mercados: ['BR', 'US'], prioridade: 1, ttl: 2 * H, entraPor: 'Cloudflare' },
  });
  // Feed-contract (v787) usa 'profit-local'; o DATA CENTER grava 'srv:<função>'. Tudo cai no mesmo registro.
  const APELIDO = {
    'profit-local': 'profit', 'profit local': 'profit', pf: 'profit', tv: 'tradingview', 'trading view': 'tradingview',
    'yahoo finance': 'yahoo', 'twelve data': 'twelve', twelvedata: 'twelve', bacen: 'bcb', 'banco central': 'bcb',
    sgs: 'bcb', focus: 'bcb', 'srv:precos': 'cloudflare', 'srv:cotacoes': 'cloudflare', 'srv:macro': 'bcb', 'srv:juros': 'bcb',
    'srv:noticias': 'noticias', 'srv:candles': 'candles', 'srv:screeners': 'screeners', 'srv:balancos': 'cvm',
  };
  function idFonte(x) {
    const s = String(x || '').trim().toLowerCase();
    if (!s) return '';
    if (FONTES[s]) return s;
    if (APELIDO[s]) return APELIDO[s];
    const t = s.replace(/^srv:/, '');
    if (FONTES[t]) return t;
    return s.slice(0, 40);
  }
  function fonte(x) { const id = idFonte(x); return FONTES[id] ? { id, ...FONTES[id] } : null; }
  /** Fontes de um tipo/mercado, em ordem de prioridade (Profit primeiro no Brasil). */
  function fontesPor(tipo, mercado) {
    return Object.entries(FONTES)
      .filter(([, f]) => (!tipo || f.tipo === tipo) && (!mercado || f.mercados.includes(mercado)))
      .sort((a, b) => a[1].prioridade - b[1].prioridade)
      .map(([id]) => id);
  }

  /* ---------------- Tradutor de vocabulários ---------------- */
  const MAPA = [
    [/^(operacional|ok|vivo|ao vivo|em tempo real|tempo real|verificado|corroborado|online|ativo|ativa|valid[ao])$/, 'OPERACIONAL'],
    [/^(fechado)$/, 'OPERACIONAL'],
    [/^(atrasado|atraso|indicativo|antigo|stale|sem horário|delayed)$/, 'ATRASADO'],
    [/^(divergente|diverg[eê]ncia|divergencia_fontes|contraditorio|fora do consenso|fora)$/, 'DIVERGENTE'],
    [/^(indispon[ií]vel|missing|error|erro|falha|offline|sem dados|parado|bloqueado|instrumento_incompativel|horario_incompativel)$/, 'INDISPONIVEL'],
    [/^(em verifica[cç][aã]o|pending|verificando|hipotese|outlier)$/, 'EM_VERIFICACAO'],
    [/^(aten[cç][aã]o|insufficient_data|fonte_unica|parcial|lento|instavel|instável)$/, 'ATENCAO'],
  ];
  /** Converte qualquer rótulo antigo para um dos seis estados. Desconhecido vira EM_VERIFICACAO. */
  function normalizar(rotulo) {
    if (rotulo && typeof rotulo === 'object') rotulo = rotulo.estado || rotulo.status || rotulo.nivel || rotulo.rotulo || rotulo.quality || '';
    const s = String(rotulo || '').trim().toLowerCase();
    if (!s) return ESTADOS.EM_VERIFICACAO;
    const up = s.toUpperCase();
    if (ESTADOS[up]) return up;
    for (const [re, est] of MAPA) if (re.test(s)) return est;
    return ESTADOS.EM_VERIFICACAO;
  }
  const pior = (lista) => (lista || []).reduce((a, b) => (PESO[b] > PESO[a] ? b : a), ESTADOS.OPERACIONAL);

  /* ---------------- Validações ---------------- */
  const num = (x) => { if (x == null || typeof x === 'boolean') return null; const n = typeof x === 'string' && x.trim() === '' ? NaN : Number(x); return Number.isFinite(n) ? n : null; };
  const ts = (x) => {
    if (x == null || x === '') return null;
    if (typeof x === 'number') return x < 1e11 ? x * 1000 : x;
    const t = Date.parse(x);
    return Number.isFinite(t) ? t : null;
  };
  const r2 = (x) => Math.round(x * 100) / 100;

  /**
   * Avalia uma cotação, opcionalmente contra leituras de outras fontes.
   * q = {px, d1?, at?, fonte?, cripto?, mercadoAberto?}; outras = [{px, fonte, at?}].
   * Tolerância igual à do DATA CENTER: 0,4% (1,5% quando alguma fonte é atrasada).
   */
  function avaliarCotacao(q, outras = [], agora = Date.now()) {
    const motivos = [];
    const px = num(q?.px ?? q?.preco ?? q?.price);
    if (!(px > 0)) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem preço válido'], px: null };
    const f = fonte(q?.fonte);
    const t = ts(q?.at ?? q?.horarioPreco ?? q?.timestamp);
    if (t != null && t > agora + 5 * MIN) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Horário da cotação no futuro'], px };
    let estado = ESTADOS.OPERACIONAL;
    const d1 = num(q?.d1 ?? q?.change_pct);
    if (d1 != null && Math.abs(d1) >= 15 && !q?.cripto) { estado = ESTADOS.EM_VERIFICACAO; motivos.push('Variação de ' + r2(d1) + '% no dia: conferir antes de usar'); }
    const aberto = q?.mercadoAberto !== false;
    if (t == null) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Fonte sem horário'); }
    else if (aberto && f && agora - t > f.ttl) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Dado de ' + Math.round((agora - t) / MIN) + ' min'); }
    let difMax = null;
    const validas = (outras || []).map((o) => ({ px: num(o?.px ?? o?.preco), f: fonte(o?.fonte), nome: o?.fonte })).filter((o) => o.px > 0);
    if (validas.length) {
      const atrasada = (f && f.atrasoMin) || validas.some((o) => o.f && o.f.atrasoMin);
      const tol = atrasada ? 1.5 : 0.4;
      for (const o of validas) {
        const d = Math.abs(o.px / px - 1) * 100;
        if (difMax == null || d > difMax) difMax = d;
      }
      if (difMax > tol) { estado = pior([estado, ESTADOS.DIVERGENTE]); motivos.push('Diferença de ' + r2(difMax) + '% entre fontes (tolerância ' + tol + '%)'); }
    }
    return { estado, motivos, px, difMax: difMax == null ? null : r2(difMax), fonte: f?.id || idFonte(q?.fonte) || null };
  }

  // Faixas plausíveis (fora delas = EM_VERIFICACAO) e periodicidade (para atraso).
  const MACRO = Object.freeze({
    selic:   { nome: 'Selic', min: 0, max: 40, per: 50 * D },
    cdi:     { nome: 'CDI', min: 0, max: 40, per: 4 * D },
    di:      { nome: 'DI futuro', min: 0, max: 40, per: 4 * D },
    ipca:    { nome: 'IPCA (mês)', min: -3, max: 5, per: 40 * D },
    ipca12m: { nome: 'IPCA 12 meses', min: -5, max: 30, per: 40 * D },
    igpm:    { nome: 'IGP-M (mês)', min: -5, max: 8, per: 40 * D },
    usdbrl:  { nome: 'Dólar', min: 2, max: 15, per: 4 * D },
    eurbrl:  { nome: 'Euro', min: 2, max: 16, per: 4 * D },
    pib:     { nome: 'PIB (tri)', min: -15, max: 15, per: 100 * D },
    desemprego: { nome: 'Desemprego', min: 2, max: 25, per: 40 * D },
    fedfunds: { nome: 'Fed Funds', min: 0, max: 20, per: 50 * D },
    treasury10: { nome: 'Treasury 10 anos', min: 0, max: 15, per: 4 * D },
    cpi:     { nome: 'CPI EUA (12m)', min: -5, max: 20, per: 40 * D },
    payroll: { nome: 'Payroll (mil vagas)', min: -25000, max: 10000, per: 40 * D },
  });
  function avaliarMacro(id, valor, data, agora = Date.now()) {
    const k = String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const def = MACRO[k];
    const v = num(valor);
    if (v == null) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem valor'], id: k };
    if (!def) return { estado: ESTADOS.EM_VERIFICACAO, motivos: ['Indicador sem faixa cadastrada'], id: k, valor: v };
    const motivos = [];
    let estado = ESTADOS.OPERACIONAL;
    if (v < def.min || v > def.max) { estado = ESTADOS.EM_VERIFICACAO; motivos.push(def.nome + ' = ' + v + ' fora da faixa plausível (' + def.min + ' a ' + def.max + ')'); }
    const t = ts(data);
    if (t == null) { estado = pior([estado, ESTADOS.ATENCAO]); motivos.push('Sem data de referência'); }
    else if (agora - t > def.per * 1.5) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Última leitura de ' + new Date(t).toISOString().slice(0, 10)); }
    return { estado, motivos, id: k, valor: v };
  }

  /** Fundamentos: compara o mesmo indicador em várias fontes. leituras=[{fonte, valor, periodo?}]. */
  function avaliarFundamento(indicador, leituras = [], tolPct = 5) {
    const v = (leituras || []).map((l) => ({ ...l, v: num(l?.valor) })).filter((l) => l.v != null);
    if (!v.length) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem leitura'], indicador };
    const periodos = new Set(v.map((l) => l.periodo).filter(Boolean));
    if (periodos.size > 1) return { estado: ESTADOS.ATENCAO, motivos: ['Fontes com períodos diferentes: ' + [...periodos].join(', ')], indicador };
    if (v.length === 1) return { estado: ESTADOS.ATENCAO, motivos: ['Fonte única'], indicador, valor: v[0].v };
    const ord = v.map((l) => l.v).sort((a, b) => a - b);
    const med = ord[Math.floor(ord.length / 2)];
    const base = Math.max(Math.abs(med), 1e-9);
    const dif = Math.max(...v.map((l) => Math.abs(l.v - med) / base * 100));
    if (dif > tolPct) {
      const fora = v.filter((l) => Math.abs(l.v - med) / base * 100 > tolPct).map((l) => l.fonte).filter(Boolean);
      return { estado: ESTADOS.DIVERGENTE, motivos: ['Diferença de ' + r2(dif) + '% entre fontes' + (fora.length ? ' (' + fora.join(', ') + ')' : '')], indicador, valor: med };
    }
    return { estado: ESTADOS.OPERACIONAL, motivos: [], indicador, valor: med };
  }

  /** Saúde de uma fonte a partir das estatísticas que o DATA CENTER já guarda ({n, falhas, ts, ok, ms}). */
  function avaliarFonte(id, st, agora = Date.now(), mercadoAberto = true) {
    const f = fonte(id);
    if (!st || !st.n) return { estado: ESTADOS.INDISPONIVEL, motivos: ['Sem chamadas registradas'], fonte: f?.id || idFonte(id) };
    const motivos = [];
    let estado = ESTADOS.OPERACIONAL;
    const taxa = st.falhas / st.n;
    if (st.ok === false && taxa >= 0.5) { estado = ESTADOS.INDISPONIVEL; motivos.push('Última chamada falhou' + (st.err ? ': ' + String(st.err).slice(0, 80) : '')); }
    else if (taxa > 0.2) { estado = ESTADOS.ATENCAO; motivos.push(Math.round(taxa * 100) + '% das chamadas falharam'); }
    if (mercadoAberto && f && st.ts && agora - st.ts > f.ttl * 2) { estado = pior([estado, ESTADOS.ATRASADO]); motivos.push('Sem resposta nova há ' + Math.round((agora - st.ts) / MIN) + ' min'); }
    const media = st.n ? Math.round((st.tot || 0) / st.n) : null;
    if (media != null && media > 8000) { estado = pior([estado, ESTADOS.ATENCAO]); motivos.push('Resposta lenta (' + (media / 1000).toFixed(1) + ' s)'); }
    return { estado, motivos, fonte: f?.id || idFonte(id), latenciaMedia: media, taxaFalha: r2(taxa * 100) };
  }

  /* ---------------- Portão único para a IA e para os produtos ---------------- */
  const BLOQUEIA = new Set([ESTADOS.DIVERGENTE, ESTADOS.INDISPONIVEL, ESTADOS.EM_VERIFICACAO]);
  /** true se o dado pode ser usado em texto. Atrasado só com horário. */
  function podeUsar(item) {
    const e = normalizar(item?.estado ?? item);
    if (BLOQUEIA.has(e)) return false;
    if (e === ESTADOS.ATRASADO) return !!(item && (item.at || item.horario || item.horarioPreco || item.dadoEm));
    return true;
  }
  /** Separa itens utilizáveis dos bloqueados, com o motivo de cada bloqueio. Não altera os itens. */
  function filtrarParaIA(itens) {
    const usar = [], bloqueados = [];
    for (const it of Array.isArray(itens) ? itens : []) {
      if (podeUsar(it)) usar.push(it);
      else bloqueados.push({ item: it, estado: normalizar(it?.estado ?? it), motivo: (it?.motivos || [])[0] || 'Dado sem confiança suficiente' });
    }
    for (const b of bloqueados) registrarBloqueio(b);
    return { usar, bloqueados };
  }

  /* ---------------- Histórico local (IndexedDB, 90 dias) ---------------- */
  const DB = 'diario-qualidade-v1490', STORE = 'dias', DIAS = 90, FLUSH = 60000;
  const mem = new Map(); // 'AAAA-MM-DD|fonte' → agregado
  let sujo = false, ultimoFlush = 0, agendado = null, carregado = null;
  const dia = (t = Date.now()) => new Date(t - 3 * H).toISOString().slice(0, 10); // dia de Brasília
  const vazio = (d, f) => ({ dia: d, fonte: f, n: 0, falhas: 0, ms: 0, msN: 0, div: 0, atr: 0, bloq: 0, estados: {} });
  function agregado(f, t) {
    const d = dia(t), k = d + '|' + f;
    let a = mem.get(k);
    if (!a) { a = vazio(d, f); mem.set(k, a); }
    return a;
  }
  /** Registra uma chamada ou leitura. Barato: só memória; grava no aparelho no máximo a cada 60 s. */
  function registrar(f, info = {}, agora = Date.now()) {
    const id = idFonte(f);
    if (!id) return;
    const a = agregado(id, agora);
    if (info.ok !== undefined) { a.n++; if (!info.ok) a.falhas++; }
    const ms = num(info.ms);
    if (ms != null && ms >= 0 && ms < 120000) { a.ms += ms; a.msN++; }
    if (info.estado) {
      const e = normalizar(info.estado);
      a.estados[e] = (a.estados[e] || 0) + 1;
      if (e === ESTADOS.DIVERGENTE) a.div++;
      if (e === ESTADOS.ATRASADO) a.atr++;
    }
    sujo = true;
    agendar(agora);
  }
  function registrarBloqueio(b) {
    const f = idFonte(b?.item?.fonte) || 'ia';
    agregado(f).bloq++;
    sujo = true;
    agendar();
  }
  function agendar(agora = Date.now()) {
    if (agendado || !w || typeof w.setTimeout !== 'function' || !w.indexedDB) return;
    const espera = Math.max(1000, FLUSH - (agora - ultimoFlush));
    agendado = w.setTimeout(() => { agendado = null; gravar(); }, espera);
  }
  function abrir() {
    return new Promise((ok, erro) => {
      try {
        const r = w.indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => erro(r.error);
      } catch (e) { erro(e); }
    });
  }
  const somar = (a, b) => {
    const o = { ...a };
    for (const k of ['n', 'falhas', 'ms', 'msN', 'div', 'atr', 'bloq']) o[k] = (a[k] || 0) + (b[k] || 0);
    o.estados = { ...(a.estados || {}) };
    for (const [k, v] of Object.entries(b.estados || {})) o.estados[k] = (o.estados[k] || 0) + v;
    return o;
  };
  /** Grava os agregados pendentes somando aos já salvos e apaga o que passou de 90 dias. */
  async function gravar() {
    if (!sujo || !w?.indexedDB) return false;
    const lote = [...mem.values()];
    mem.clear(); sujo = false; ultimoFlush = Date.now();
    try {
      const db = await abrir();
      await new Promise((ok, erro) => {
        const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        for (const a of lote) {
          const k = a.dia + '|' + a.fonte;
          const g = st.get(k);
          g.onsuccess = () => st.put(g.result ? somar(g.result, a) : a, k);
        }
        const limite = dia(Date.now() - DIAS * D);
        const c = st.openCursor();
        c.onsuccess = () => { const cur = c.result; if (!cur) return; if (String(cur.key).slice(0, 10) < limite) cur.delete(); cur.continue(); };
        tx.oncomplete = () => ok();
        tx.onerror = () => erro(tx.error);
      });
      db.close();
      carregado = null;
      return true;
    } catch {
      for (const a of lote) { const k = a.dia + '|' + a.fonte; mem.set(k, mem.has(k) ? somar(mem.get(k), a) : a); }
      sujo = true;
      return false;
    }
  }
  async function lerTudo() {
    if (carregado) return carregado;
    if (!w?.indexedDB) return (carregado = []);
    try {
      const db = await abrir();
      const out = await new Promise((ok) => {
        const tx = db.transaction(STORE, 'readonly'), r = tx.objectStore(STORE).getAll();
        r.onsuccess = () => ok(r.result || []);
        r.onerror = () => ok([]);
      });
      db.close();
      return (carregado = out);
    } catch { return (carregado = []); }
  }
  /** Métricas por fonte nos últimos `dias` dias (inclui o que ainda está só na memória). */
  async function metricas(dias = 7, agora = Date.now()) {
    const desde = dia(agora - (dias - 1) * D);
    const linhas = [...(await lerTudo()), ...mem.values()].filter((a) => a.dia >= desde);
    const porFonte = {};
    for (const a of linhas) porFonte[a.fonte] = porFonte[a.fonte] ? somar(porFonte[a.fonte], a) : { ...a };
    const out = {};
    for (const [f, a] of Object.entries(porFonte)) {
      out[f] = {
        fonte: f,
        nome: FONTES[f]?.nome || f,
        chamadas: a.n,
        disponibilidade: a.n ? r2((1 - a.falhas / a.n) * 100) : null,
        latenciaMedia: a.msN ? Math.round(a.ms / a.msN) : null,
        divergencias: a.div,
        atrasos: a.atr,
        bloqueios: a.bloq,
        dias: new Set(linhas.filter((l) => l.fonte === f).map((l) => l.dia)).size,
      };
    }
    return out;
  }

  /* ---------------- Painel ---------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const selo = (e) => '<b class="' + COR[e] + '">' + ROTULO[e] + '</b>';
  /**
   * HTML do painel de qualidade. estadoAtual = { fonte: {n, falhas, ts, ok, ms, tot, err} } (o que o DATA CENTER
   * já guarda); hist = resultado de metricas(). mobile=true desenha cartões em vez de tabela.
   */
  function painelHtml(estadoAtual = {}, hist = {}, opts = {}) {
    const agora = opts.agora || Date.now();
    const aberto = opts.mercadoAberto !== false;
    const atual = {};
    for (const [k, st] of Object.entries(estadoAtual || {})) {
      const id = idFonte(k);
      atual[id] = atual[id] ? { ...atual[id], n: atual[id].n + st.n, falhas: atual[id].falhas + st.falhas, ts: Math.max(atual[id].ts || 0, st.ts || 0), tot: (atual[id].tot || 0) + (st.tot || 0), ok: st.ok, err: st.err } : { ...st };
    }
    const ids = [...new Set([...Object.keys(atual), ...Object.keys(hist || {})])]
      .sort((a, b) => (FONTES[a]?.prioridade ?? 9) - (FONTES[b]?.prioridade ?? 9) || a.localeCompare(b));
    const linhas = ids.map((id) => {
      const av = atual[id] ? avaliarFonte(id, atual[id], agora, aberto) : { estado: ESTADOS.EM_VERIFICACAO, motivos: ['Sem chamada nesta sessão'] };
      const h = hist[id] || {};
      return { id, nome: FONTES[id]?.nome || id, av, h };
    });
    const cont = {};
    for (const l of linhas) cont[l.av.estado] = (cont[l.av.estado] || 0) + 1;
    let html = '<div class="trnote">Estado de cada fonte agora e nos últimos ' + (opts.dias || 7) + ' dias, gravado só neste aparelho. Dado divergente, indisponível ou em verificação não vai para a IA nem para os textos; atrasado só vai com o horário.</div>';
    html += '<div class="trkv">' + Object.keys(ESTADOS).map((e) => '<span>' + ROTULO[e] + ' <b class="' + (cont[e] ? COR[e] : '') + '">' + (cont[e] || 0) + '</b></span>').join('') + '</div>';
    if (!linhas.length) return html + '<div class="trnote">Nenhuma fonte consultada ainda nesta sessão.</div>';
    const pct = (x) => (x == null ? '—' : String(x).replace('.', ',') + '%');
    const ms = (x) => (x == null ? '—' : x < 1000 ? x + ' ms' : (x / 1000).toFixed(1).replace('.', ',') + ' s');
    if (opts.mobile) {
      return html + '<div class="g9cards">' + linhas.map((l) => '<div class="g9card"><div class="g9c1"><b>' + esc(l.nome) + '</b><span>' + selo(l.av.estado) + '</span></div><div class="g9c3">' + esc(l.av.motivos[0] || 'Sem problema') + '</div><div class="g9c2">disponível ' + pct(l.h.disponibilidade) + ' · resposta ' + ms(l.h.latenciaMedia) + ' · divergências ' + (l.h.divergencias || 0) + ' · atrasos ' + (l.h.atrasos || 0) + ' · bloqueios ' + (l.h.bloqueios || 0) + '</div></div>').join('') + '</div>';
    }
    return html + '<div class="trtab"><table class="trt"><thead><tr><th>Fonte</th><th>Agora</th><th>Motivo</th><th>Disponível</th><th>Resposta</th><th>Divergências</th><th>Atrasos</th><th>Bloqueios</th></tr></thead><tbody>' +
      linhas.map((l) => '<tr><td><b>' + esc(l.nome) + '</b></td><td>' + selo(l.av.estado) + '</td><td class="mut" style="white-space:normal">' + esc(l.av.motivos[0] || 'Sem problema') + '</td><td class="num">' + pct(l.h.disponibilidade) + '</td><td class="num">' + ms(l.h.latenciaMedia) + '</td><td class="num">' + (l.h.divergencias || 0) + '</td><td class="num">' + (l.h.atrasos || 0) + '</td><td class="num">' + (l.h.bloqueios || 0) + '</td></tr>').join('') +
      '</tbody></table></div>';
  }

  if (w && typeof w.addEventListener === 'function') {
    // Grava o que estiver pendente quando o app vai para segundo plano (sem timer novo).
    try { w.addEventListener('pagehide', () => { gravar(); }); } catch {}
  }

  return Object.freeze({
    versao: VERSAO, ESTADOS, ROTULO, FONTES, MACRO,
    idFonte, fonte, fontesPor, normalizar, pior,
    avaliarCotacao, avaliarMacro, avaliarFundamento, avaliarFonte,
    podeUsar, filtrarParaIA,
    registrar, gravar, metricas, painelHtml,
    _limpar: () => { mem.clear(); sujo = false; carregado = null; if (agendado && w?.clearTimeout) w.clearTimeout(agendado); agendado = null; },
  });
});
;
/* === src/market/sazonalidade-motor.js === */
/* v1473 — Motor único da sazonalidade mensal (Terminal › HIST › Sazonalidade e contexto para os outros módulos).
 * Cálculo puro, sem rede e sem DOM. Entrada: o corpo da rota /v1/sazonalidade (meses fechados + mês parcial).
 *
 * Regras (documentadas na tela em "Como calculo"):
 * - Retorno do mês = fechamento do último pregão do mês ÷ fechamento do último pregão do mês anterior − 1.
 * - Só meses fechados entram na estatística. O mês em andamento aparece à parte e nunca entra na média.
 * - Janela de N anos = anos civis (ano atual − N + 1) até o ano atual, sem o mês parcial. Ex.: 10 anos em
 *   dezembro de 2026 = jan/2017 a nov/2026, então dezembro tem 9 observações e os outros meses 10.
 * - Mês sem dado fica fora do denominador. Nada é estimado.
 * - Frequência de alta = meses positivos ÷ meses válidos. "Estável" = variação exatamente zero.
 * - Mediana verdadeira (média dos dois do meio quando o número é par). Desvio-padrão amostral.
 * - Nada é arredondado no cálculo; só na exibição.
 * - Frequência do passado não é probabilidade do futuro.
 */
;(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioSazonalidadeMotor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const VERSAO = 1473;
  const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const MESES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const JANELAS = [5, 10, 15, 20];
  const AMOSTRA_PEQUENA = 8;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const ymAnterior = (ym) => { let [a, m] = ym.split('-').map(Number); m -= 1; if (!m) { m = 12; a -= 1; } return `${a}-${String(m).padStart(2, '0')}`; };
  const hojeBR = (agora = Date.now()) => new Date(agora - 3 * 3600 * 1000).toISOString().slice(0, 10);
  const serieIdx = (serie) => (serie === 'rt' ? 2 : 1);

  /** Meses válidos (com retorno) da série pedida, em ordem: [{ym, ano, mes, v, ultimo}]. Ignora o mês de hoje por segurança. */
  function validos(body, serie = 'rp', hoje = hojeBR()) {
    const k = serieIdx(serie), ymHoje = hoje.slice(0, 7), out = [];
    for (const f of body?.meses || []) {
      if (!Array.isArray(f) || !fin(f[k]) || f[0] >= ymHoje) continue;
      out.push({ ym: f[0], ano: +f[0].slice(0, 4), mes: +f[0].slice(5, 7), v: f[k], ultimo: f[3] || null });
    }
    return out;
  }

  /** Cobertura real: período, meses válidos e anos (em décimos, sem arredondar para cima). */
  function cobertura(body, serie = 'rp', hoje = hojeBR()) {
    const v = validos(body, serie, hoje);
    if (!v.length) return { meses: 0, anos: 0, de: null, ate: null, lacunas: body?.lacunas || [] };
    return { meses: v.length, anos: Math.floor((v.length / 12) * 10) / 10, de: v[0].ym, ate: v[v.length - 1].ym, lacunas: (body?.lacunas || []).filter((x) => x >= v[0].ym), primeiroPregao: body?.primeiroPregao || null };
  }

  /** Janela padrão: 20 anos quando a cobertura permite, senão o máximo. */
  function padrao(body, serie = 'rp', hoje = hojeBR()) {
    return cobertura(body, serie, hoje).anos >= 20 ? 20 : 'max';
  }

  function recorte(v, anos, hoje = hojeBR()) {
    if (anos === 'max' || !fin(+anos)) return v;
    const ini = +hoje.slice(0, 4) - +anos + 1;
    return v.filter((x) => x.ano >= ini);
  }

  /** Estatística de uma lista de retornos (com o ano de cada um). */
  function estat(itens) {
    const n = itens.length;
    if (!n) return { n: 0, media: null, mediana: null, dp: null, nPos: 0, nNeg: 0, nEst: 0, pctPos: null, pctNeg: null, pctEst: null, melhor: null, pior: null, anos: [] };
    const vs = itens.map((x) => x.v), ord = [...vs].sort((a, b) => a - b);
    const soma = vs.reduce((a, b) => a + b, 0), media = soma / n;
    const mediana = n % 2 ? ord[(n - 1) / 2] : (ord[n / 2 - 1] + ord[n / 2]) / 2;
    const dp = n > 1 ? Math.sqrt(vs.reduce((a, b) => a + (b - media) ** 2, 0) / (n - 1)) : null;
    const nPos = vs.filter((x) => x > 0).length, nNeg = vs.filter((x) => x < 0).length, nEst = n - nPos - nNeg;
    let melhor = itens[0], pior = itens[0];
    for (const x of itens) { if (x.v > melhor.v) melhor = x; if (x.v < pior.v) pior = x; }
    return { n, media, mediana, dp, nPos, nNeg, nEst, pctPos: (nPos / n) * 100, pctNeg: (nNeg / n) * 100, pctEst: (nEst / n) * 100, melhor: { v: melhor.v, ano: melhor.ano }, pior: { v: pior.v, ano: pior.ano }, anos: itens.map((x) => x.ano) };
  }

  /**
   * Tabela dos 12 meses para uma janela. opts: {serie:'rp'|'rt', anos:5|10|15|20|'max', hoje:'AAAA-MM-DD'}.
   * Cada linha diz também quais anos da janela ficaram sem dado naquele mês.
   */
  function tabela(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), serie = opts.serie === 'rt' ? 'rt' : 'rp';
    const anos = opts.anos == null ? padrao(body, serie, hoje) : opts.anos;
    const todos = validos(body, serie, hoje), v = recorte(todos, anos, hoje), cob = cobertura(body, serie, hoje);
    const anoHoje = +hoje.slice(0, 4), mesHoje = +hoje.slice(5, 7);
    const ini = anos === 'max' ? (v[0]?.ano ?? anoHoje) : anoHoje - +anos + 1;
    const linhas = MESES.map((nome, i) => {
      const doMes = v.filter((x) => x.mes === i + 1);
      const e = estat(doMes);
      // anos em que esse mês já fechou dentro da janela, mas não há dado
      const esperados = [];
      for (let a = Math.max(ini, v[0]?.ano ?? ini); a <= anoHoje; a++) if (a < anoHoje || i + 1 < mesHoje) esperados.push(a);
      const tem = new Set(e.anos);
      const faltam = cob.de ? esperados.filter((a) => { const ym = `${a}-${String(i + 1).padStart(2, '0')}`; return !tem.has(a) && ym >= cob.de && ym <= cob.ate; }) : [];
      return { mes: i + 1, nome, ...e, faltam, pequena: e.n > 0 && e.n < AMOSTRA_PEQUENA, atual: i + 1 === mesHoje };
    });
    const pedido = anos === 'max' ? null : +anos;
    const insuficiente = pedido != null && cob.anos < pedido;
    return {
      serie, anos, unidade: body?.unidade || '%', linhas,
      janela: v.length ? { de: v[0].ym, ate: v[v.length - 1].ym, meses: v.length, anos: Math.floor((v.length / 12) * 10) / 10 } : null,
      cobertura: cob, insuficiente,
      aviso: insuficiente ? `Só ${fmtAnos(cob.anos)} de histórico nesta fonte; a janela de ${pedido} anos usa tudo o que existe.` : !v.length ? 'Sem meses fechados com dado nesta janela.' : null,
    };
  }

  /** Mês em andamento, à parte. vivo = {px, at, fonte} do preço único do app (Profit primeiro), só para a série de preço. */
  function parcial(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), ymHoje = hoje.slice(0, 7), serie = opts.serie === 'rt' ? 'rt' : 'rp', pb = body?.unidade === 'pb';
    const p = body?.parcial && body.parcial.mes === ymHoje ? body.parcial : null;
    let base = p?.base || null;
    if (!base && body?.ultimo && body.ultimo.data.slice(0, 7) === ymAnterior(ymHoje)) base = { data: body.ultimo.data, c: body.ultimo.c, a: body.ultimo.a };
    if (!base) return null;
    const vivo = opts.vivo;
    const ultimoDoWorker = p ? p.ate : null;
    if (serie === 'rp' && !pb && vivo && fin(vivo.px) && vivo.px > 0) {
      const t = Date.parse(vivo.at || ''), dataVivo = Number.isFinite(t) ? hojeBR(t) : '';
      if (dataVivo && dataVivo.slice(0, 7) === ymHoje && (!ultimoDoWorker || dataVivo >= ultimoDoWorker)) return { mes: ymHoje, v: vivo.px / base.c - 1, ate: vivo.at || hoje, base: base.data, fonte: vivo.fonte || 'cotação do app', serie };
    }
    if (!p) return null;
    const v = serie === 'rt' ? p.rt : p.rp;
    return fin(v) ? { mes: ymHoje, v, ate: p.ate, base: base.data, fonte: 'Yahoo Finance', serie } : null;
  }

  /** O mesmo mês nas janelas 5/10/15/20/máximo, para ver se o padrão é estável. */
  function comparar(body, serie = 'rp', hoje = hojeBR()) {
    const jan = [...JANELAS, 'max'];
    const tabs = Object.fromEntries(jan.map((a) => [a, tabela(body, { serie, anos: a, hoje })]));
    return MESES.map((nome, i) => ({ mes: i + 1, nome, por: Object.fromEntries(jan.map((a) => { const l = tabs[a].linhas[i]; return [a, { n: l.n, media: l.media, mediana: l.mediana, pctPos: l.pctPos }]; })) }));
  }

  /* ------------------------------ Leituras (texto) ------------------------------ */
  const fmtAnos = (a) => (a >= 1 ? String(a).replace('.', ',') + (a === 1 ? ' ano' : ' anos') : 'menos de 1 ano');
  function fmt(v, unidade = '%', casas = 1) {
    if (!fin(v)) return '—';
    const pb = unidade === 'pb', x = pb ? v : v * 100;
    const s = Math.abs(x).toFixed(pb ? 0 : casas);
    const zero = +s === 0;
    return (zero ? '' : x > 0 ? '+' : '−') + s.replace('.', ',') + (pb ? ' pb' : '%');
  }
  const emDe = (l) => `em ${l.nPos} de ${l.n} anos`;

  /**
   * Leituras curtas, cada uma com amostra e período. Nunca falam em chance ou probabilidade.
   * Saída: [{tipo, texto, mes?}]
   */
  function leituras(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), serie = opts.serie === 'rt' ? 'rt' : 'rp';
    const t = tabela(body, { ...opts, hoje, serie }), u = t.unidade;
    const L = t.linhas.filter((l) => l.n >= 3);
    const out = [];
    if (!L.length || !t.janela) return out;
    const per = `${t.janela.de.slice(0, 4)}–${t.janela.ate.slice(0, 4)}`;
    
    const maior = (f) => L.reduce((a, b) => (f(b) > f(a) ? b : a));
    const forte = maior((l) => l.media), fraco = maior((l) => -l.media);
    out.push({ tipo: 'forte', mes: forte.mes, texto: `Mês mais forte: ${MESES_LONGO[forte.mes - 1]}, média ${fmt(forte.media, u)} e alta ${emDe(forte)} (${per}).` });
    out.push({ tipo: 'fraco', mes: fraco.mes, texto: `Mês mais fraco: ${MESES_LONGO[fraco.mes - 1]}, média ${fmt(fraco.media, u)} e alta ${emDe(fraco)} (${per}).` });
    const fAlta = maior((l) => l.pctPos), fQueda = maior((l) => l.pctNeg);
    if (fAlta.mes !== forte.mes) out.push({ tipo: 'freq_alta', mes: fAlta.mes, texto: `Subiu com mais frequência em ${MESES_LONGO[fAlta.mes - 1]}: ${emDe(fAlta)}.` });
    if (fQueda.mes !== fraco.mes) out.push({ tipo: 'freq_queda', mes: fQueda.mes, texto: `Caiu com mais frequência em ${MESES_LONGO[fQueda.mes - 1]}: em ${fQueda.nNeg} de ${fQueda.n} anos.` });
    const disp = L.filter((l) => fin(l.dp));
    if (disp.length) { const d = disp.reduce((a, b) => (b.dp > a.dp ? b : a)); out.push({ tipo: 'dispersao', mes: d.mes, texto: `Mais disperso: ${MESES_LONGO[d.mes - 1]} (desvio de ${fmt(d.dp, u).replace(/^\+/, '')}; pior ${fmt(d.pior.v, u)} em ${d.pior.ano}, melhor ${fmt(d.melhor.v, u)} em ${d.melhor.ano}).` }); }
    for (const l of L) {
      if (l.media > 0 && l.pctPos < 50) out.push({ tipo: 'divergencia', mes: l.mes, texto: `${MESES[l.mes - 1]}: média positiva (${fmt(l.media, u)}), mas subiu só ${emDe(l)}. Poucos anos fortes puxam a média.` });
      else if (l.media < 0 && l.pctPos > 50) out.push({ tipo: 'divergencia', mes: l.mes, texto: `${MESES[l.mes - 1]}: média negativa (${fmt(l.media, u)}), mas subiu ${emDe(l)}. Poucas quedas fortes puxam a média.` });
    }
    // consistência e mudança entre janelas (só com 15 anos ou mais)
    if (t.cobertura.anos >= 15) {
      const c = comparar(body, serie, hoje);
      let nCons = 0;
      for (const m of c) {
        const j = [5, 10, 15, 20].map((a) => m.por[a]).filter((x) => x.n >= 5);
        if (nCons >= 3) { /* no máximo 3 linhas de consistência */ }
        else if (j.length >= 3 && j.every((x) => x.pctPos >= 60) && ++nCons) out.push({ tipo: 'consistente', mes: m.mes, texto: `${MESES[m.mes - 1]} subiu em 60% ou mais dos anos em todas as janelas (5, 10, 15 e 20 anos): padrão estável até aqui.` });
        else if (j.length >= 3 && j.every((x) => x.pctNeg >= 60) && ++nCons) out.push({ tipo: 'consistente', mes: m.mes, texto: `${MESES[m.mes - 1]} caiu na maioria dos anos em todas as janelas (5, 10, 15 e 20 anos).` });
        const longo = m.por[20].n >= 15 ? m.por[20] : null, curto = m.por[5];
        if (longo && curto.n >= 4 && longo.pctPos >= 65 && curto.pctPos <= 40) out.push({ tipo: 'perdeu_forca', mes: m.mes, texto: `${MESES[m.mes - 1]} perdeu força: subiu em ${Math.round(longo.pctPos)}% dos últimos 20 anos, mas só em ${Math.round(curto.pctPos)}% dos últimos 5.` });
        else if (longo && curto.n >= 4 && longo.pctPos <= 40 && curto.pctPos >= 75) out.push({ tipo: 'mudou', mes: m.mes, texto: `${MESES[m.mes - 1]} mudou de comportamento: subiu em ${Math.round(longo.pctPos)}% dos últimos 20 anos e em ${Math.round(curto.pctPos)}% dos últimos 5.` });
      }
    }
    const pequenas = t.linhas.filter((l) => l.pequena).map((l) => MESES[l.mes - 1]);
    if (pequenas.length) out.push({ tipo: 'amostra', texto: `Amostra pequena (menos de ${AMOSTRA_PEQUENA} anos) em: ${pequenas.join(', ')}.` });
    out.push({ tipo: 'aviso', texto: 'Frequência do passado não é probabilidade do futuro. A sazonalidade complementa a análise, não substitui.' });
    return out;
  }

  /** Resumo estruturado para os outros módulos (Research, Áurea, Conselho, Monitor de Teses, Cérebro, Bom Dia, Jornal). */
  function contexto(body, opts = {}) {
    const hoje = opts.hoje || hojeBR(), serie = opts.serie === 'rt' ? 'rt' : 'rp';
    const anos = opts.anos == null ? padrao(body, serie, hoje) : opts.anos;
    const t = tabela(body, { serie, anos, hoje });
    if (!t.janela) return null;
    const mesAlvo = opts.mes || +hoje.slice(5, 7), l = t.linhas[mesAlvo - 1];
    const p = parcial(body, { hoje, serie, vivo: opts.vivo });
    return {
      tk: body.tk, nome: body.nome, serie: serie === 'rt' ? 'retorno total (com proventos)' : 'preço ajustado por eventos', unidade: t.unidade,
      janela: { anos, de: t.janela.de, ate: t.janela.ate, anosReais: t.cobertura.anos },
      mes: { numero: mesAlvo, nome: MESES_LONGO[mesAlvo - 1], n: l.n, media: l.media, mediana: l.mediana, pctAlta: l.pctPos, pctQueda: l.pctNeg, melhor: l.melhor, pior: l.pior, amostraPequena: l.pequena },
      parcial: p, leituras: leituras(body, { serie, anos, hoje }).map((x) => x.texto),
      fonte: body.fonte, atualizadoEm: body.geradoEm, natureza: 'evidencia_historica',
      aviso: 'Frequência do passado não é probabilidade do futuro. Complementa a análise, não substitui.',
    };
  }

  /** Texto de uma linha para quem só lê texto (Conselho, Jornal, Bom Dia). */
  function frase(ctx) {
    if (!ctx) return '';
    const m = ctx.mes;
    if (!m.n) return `Sazonalidade de ${ctx.tk}: sem dados de ${m.nome} na janela.`;
    return `Sazonalidade de ${ctx.tk} em ${m.nome} (${ctx.janela.de.slice(0, 4)}–${ctx.janela.ate.slice(0, 4)}, ${ctx.serie}): média ${fmt(m.media, ctx.unidade)}, mediana ${fmt(m.mediana, ctx.unidade)}, alta em ${Math.round((m.pctAlta / 100) * m.n)} de ${m.n} anos${m.amostraPequena ? ' (amostra pequena)' : ''}. Evidência histórica, não previsão.`;
  }

  return Object.freeze({ VERSAO, MESES, MESES_LONGO, JANELAS, AMOSTRA_PEQUENA, hojeBR, validos, cobertura, padrao, estat, tabela, parcial, comparar, leituras, contexto, frase, fmt, fmtAnos });
});
;
/* === src/market/sazonalidade-dados.js === */
/* v1473 — Dados da sazonalidade no aparelho. Sem Supabase.
 * - Busca a série mensal no Cloudflare (GET /v1/sazonalidade), que já vem com meses fechados e mês parcial separados.
 * - Guarda no IndexedDB deste aparelho. Só volta à rede depois de 6 h ou quando o mês vira, e aí pede só os meses
 *   novos (?desde=). A cada 30 dias baixa a série inteira de novo para pegar correções da fonte.
 * - Se a rede ou a fonte falhar, mostra o último dado bom com a data dele.
 * - API única para os outros módulos (Research, Áurea, Conselho, Monitor de Teses, Cérebro, Bom Dia, Jornal):
 *   DiarioSazonalidade.obter / contexto / frase / atual. O cálculo é sempre o do DiarioSazonalidadeMotor.
 * Sem timers: só roda quando alguém abre a tela ou pede.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioSazonalidade = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1473;
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const DB = 'diario-sazonalidade-v1473';
  const TTL = 6 * 36e5, CHEIO = 30 * 864e5;
  const ESPECIAIS = ['IBOV', 'USDBRL', 'BRENT', 'US10Y', 'SPX', 'OURO', 'DXY', 'VIX', 'COBRE', 'BTC'];
  /* Ordem pedida: IBOV, VALE3, PETR4, ITUB4, BBAS3, BBDC4, WEGE3; depois as demais. */
  const PRIORIDADE = ['IBOV', 'VALE3', 'PETR4', 'ITUB4', 'BBAS3', 'BBDC4', 'WEGE3'];
  const MOT = () => root.DiarioSazonalidadeMotor || (typeof require === 'function' ? require('./sazonalidade-motor.js') : null);
  const mesBR = (agora = Date.now()) => new Date(agora - 3 * 3600e3).toISOString().slice(0, 7);
  const ymMenos = (ym, n) => { let [a, m] = ym.split('-').map(Number); m -= n; while (m < 1) { m += 12; a -= 1; } return `${a}-${String(m).padStart(2, '0')}`; };

  function norm(tk) {
    const t = String(tk || '').trim().toUpperCase().replace(/\.SA$/, '').replace(/^\^BVSP$/, 'IBOV').replace(/[^A-Z0-9]/g, '');
    if (t === 'IBOVESPA') return 'IBOV';
    if (ESPECIAIS.includes(t)) return t;
    const u = /\dF$/.test(t) ? t.slice(0, -1) : t;
    return /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(u) ? u : '';
  }

  /* ---------- IndexedDB (cai para memória quando não existe) ---------- */
  const mem = new Map();
  let dbp = null;
  function abrir() {
    if (!root.indexedDB) return Promise.resolve(null);
    if (!dbp) dbp = new Promise((ok) => {
      try {
        const r = root.indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('serie')) r.result.createObjectStore('serie', { keyPath: 'tk' }); };
        r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
      } catch { ok(null); }
    });
    return dbp;
  }
  async function ler(tk) {
    const b = await abrir();
    if (!b) return mem.get(tk) || null;
    return new Promise((ok) => { try { const r = b.transaction('serie', 'readonly').objectStore('serie').get(tk); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); } catch { ok(null); } });
  }
  async function gravar(rec) {
    mem.set(rec.tk, rec);
    const b = await abrir();
    if (!b) return;
    await new Promise((ok) => { try { const tr = b.transaction('serie', 'readwrite'); tr.objectStore('serie').put(rec); tr.oncomplete = ok; tr.onerror = ok; tr.onabort = ok; } catch { ok(); } });
  }

  /** Junta a resposta incremental com o que já está guardado: meses a partir de "desde" vêm da resposta nova. */
  function juntar(velho, novo) {
    if (!novo?.incremental || !velho?.meses) return novo;
    const d = novo.incremental;
    return { ...novo, meses: velho.meses.filter((f) => f[0] < d).concat(novo.meses), incremental: undefined };
  }

  async function baixar(tk, desde, signal) {
    const u = `${PUB}/v1/sazonalidade?tk=${encodeURIComponent(tk)}${desde ? '&desde=' + desde : ''}`;
    const r = await root.fetch(u, { signal, headers: { Accept: 'application/json' } });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.erro || !Array.isArray(j.meses)) throw new Error(j?.erro || 'HTTP ' + r.status);
    return j;
  }

  const voando = new Map();
  const ultimos = new Map();
  /**
   * Série do ativo. Volta {body, em, cache, desatualizado, erro}. "em" é a data da última atualização bem-sucedida.
   * opts: {forcar, signal, agora}
   */
  async function obter(tk0, opts = {}) {
    const tk = norm(tk0);
    if (!tk) throw new Error('ativo inválido');
    if (voando.has(tk) && !opts.forcar) return voando.get(tk);
    const p = (async () => {
      const agora = opts.agora || Date.now();
      const rec = await ler(tk);
      const fresco = rec && agora - rec.em < TTL && rec.mes === mesBR(agora);
      if (fresco && !opts.forcar) { ultimos.set(tk, rec); return { ...rec, cache: true }; }
      const ultimoMes = rec?.body?.meses?.length ? rec.body.meses[rec.body.meses.length - 1][0] : null;
      const incremental = rec && ultimoMes && agora - (rec.cheioEm || 0) < CHEIO && rec.body.versao === VERSAO;
      try {
        const novo = await baixar(tk, incremental ? ymMenos(ultimoMes, 2) : '', opts.signal);
        const body = incremental ? juntar(rec.body, novo) : novo;
        const out = { tk, body, em: agora, mes: mesBR(agora), cheioEm: incremental ? rec.cheioEm : agora, desatualizado: !!novo.desatualizado };
        await gravar(out);
        ultimos.set(tk, out);
        registrarNoCerebro(tk, out);
        return out;
      } catch (e) {
        if (rec) { const v = { ...rec, desatualizado: true, erro: String(e?.message || e).slice(0, 120) }; ultimos.set(tk, v); return v; }
        throw e;
      }
    })();
    voando.set(tk, p);
    try { return await p; } finally { voando.delete(tk); }
  }

  /** O que já está na memória (para pintar a tela sem esperar). */
  const atual = (tk) => ultimos.get(norm(tk)) || null;

  /** Preço vivo do app (Profit primeiro) para o mês parcial, quando houver. */
  function vivo(tk) {
    try {
      if (ESPECIAIS.includes(tk)) return null; // índices, moedas e futuros usam o último fechamento da própria fonte
      const q = root.DiarioPreco?.get?.(tk, 'BR');
      return q && q.px > 0 ? { px: q.px, at: q.at || null, fonte: q.fonte || q.src || 'cotação do app' } : null;
    } catch { return null; }
  }

  /* v1489: cache próprio do contexto calculado. Conselho, Cérebro central e telas pedem o mesmo contexto várias
   * vezes por minuto; o cálculo só é refeito quando muda a série gravada, o preço vivo, o pedido ou o dia. */
  const memoCtx = new Map();
  const MEMO_MAX = 64, MEMO_TTL = 60e3;
  function calcular(tk, r, opts) {
    const v = opts.vivo === undefined ? vivo(norm(tk)) : opts.vivo;
    const hoje = opts.hoje ? String(opts.hoje).slice(0, 10) : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    const chave = [norm(tk), opts.serie || '', opts.anos || '', opts.mes || '', hoje, r.em || 0, v?.px ?? '-'].join('|');
    const m = memoCtx.get(chave);
    if (m && Date.now() - m.t < MEMO_TTL) return m.c;
    const c0 = MOT().contexto(r.body, { ...opts, vivo: v });
    const c = c0 ? { ...c0, atualizadoEm: new Date(r.em).toISOString(), desatualizado: !!r.desatualizado } : null;
    memoCtx.set(chave, { t: Date.now(), c });
    // v1491: o resultado também vai para a camada única de estudos (Rádio, Bom Dia, Fechamento, Jornal leem de lá).
    try { const E = root.DiarioEstudos; c && E && E.publicar(E.deContextoSazonal(c)); } catch {}
    if (memoCtx.size > MEMO_MAX) memoCtx.delete(memoCtx.keys().next().value);
    return c;
  }

  /** Contexto estruturado (mesmo motor da tela). opts: {serie, anos, mes, hoje} */
  async function contexto(tk, opts = {}) {
    const r = await obter(tk, opts).catch(() => atual(tk));
    if (!r?.body) return null;
    return calcular(tk, r, opts);
  }
  async function frase(tk, opts = {}) { return MOT().frase(await contexto(tk, opts)); }
  /** Versão sem espera, para pacotes montados na hora (Conselho, Cérebro central): usa o que já está na memória
   *  e, se ainda não houver, pede em segundo plano para a próxima vez. Nunca inventa nem bloqueia. */
  function contextoJa(tk, opts = {}) {
    const r = atual(tk);
    if (!r?.body) { try { obter(tk).catch(() => {}); } catch {} return null; }
    try { return calcular(tk, r, opts); } catch { return null; }
  }

  /** Grava um resumo no conhecimento do cérebro central (mesmo registro que Conselho, Áurea e teses leem). */
  function registrarNoCerebro(tk, rec) {
    try {
      const KB = root.DiarioCentralConhecimento;
      if (!KB?.registrar || !rec?.body) return;
      const c = MOT().contexto(rec.body, { vivo: null });
      if (!c) return;
      KB.registrar({
        tk, tipo: 'indicador', modulo: 'sazonalidade', chave: 'sazonalidade:' + tk,
        titulo: `Sazonalidade de ${tk} (${c.janela.de.slice(0, 4)}–${c.janela.ate.slice(0, 4)})`,
        resumo: MOT().frase(c),
        valor: { janela: c.janela, mes: c.mes, serie: c.serie, unidade: c.unidade, leituras: c.leituras.slice(0, 6) },
        natureza: 'dado_real', validacao: 'fonte_unica', confiabilidade: 'media',
        fonte: (rec.body.fonte || 'Yahoo Finance') + ' · cálculo do app (v' + VERSAO + ')', coletadoEm: new Date(rec.em).toISOString(),
      }, { agora: rec.em });
    } catch { /* o cérebro é opcional */ }
  }

  return Object.freeze({ VERSAO, PRIORIDADE, ESPECIAIS, norm, obter, atual, vivo, contexto, contextoJa, frase, juntar, _memoTamanho: () => memoCtx.size, _limpar: () => { mem.clear(); ultimos.clear(); memoCtx.clear(); } });
});
;
/* === src/market/biblioteca-historica.js === */
/* v1473 — Cálculos da Biblioteca histórica do Terminal que antes estavam soltos na tela ou vinham prontos do Supabase.
 * Tudo roda no aparelho; os dados públicos vêm do Cloudflare:
 *  - correlação com as variações calculadas sobre os preços alinhados nas datas em que TODOS os mercados abriram
 *    (antes cada série usava o próprio pregão anterior, e a segunda-feira do Bitcoin media domingo→segunda enquanto
 *    a do Ibovespa media sexta→segunda);
 *  - volatilidade por horário a partir das velas de 1 h (GET /v1/candles, 1 ano), só no horário de negócio do Brasil,
 *    com o salto da abertura medido à parte;
 *  - ciclos da Selic a partir das decisões oficiais do Copom (GET /v1/biblioteca-eventos);
 *  - datas oficiais de Copom, FOMC e payroll (mesma rota).
 * Sem timers: só busca quando a aba abre. Guarda no localStorage por 6 h.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioBibliotecaHist = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1473;
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const TTL = 6 * 36e5;
  const fin = (x) => typeof x === 'number' && isFinite(x);
  const memo = new Map(), voando = new Map();

  /* ---------- correlação ---------- */
  /**
   * series: { K: { d: [AAAA-MM-DD], c: [fechamento] } }. Devolve as variações de cada série entre datas comuns
   * consecutivas. juros(k) = true mede a diferença em pontos-base (Treasury), não em %.
   * opts.desde: só datas a partir desta (janela de calendário). opts.ultimos: só as N últimas variações.
   */
  function alinhar(series, ks, opts = {}) {
    const juros = opts.juros || (() => false);
    const mapas = ks.map((k) => {
      const s = series && series[k];
      if (!s || !Array.isArray(s.d)) return null;
      const m = new Map();
      for (let i = 0; i < s.d.length; i++) if (fin(s.c[i]) && s.c[i] > 0) m.set(s.d[i], s.c[i]);
      return m;
    });
    if (mapas.some((m) => !m || !m.size)) return null;
    let datas = [...mapas[0].keys()].filter((d) => mapas.every((m) => m.has(d))).sort();
    if (opts.desde) {
      const i = datas.findIndex((d) => d >= opts.desde);
      datas = i < 0 ? [] : datas.slice(Math.max(0, i - 1));
    }
    if (opts.ultimos) datas = datas.slice(-(opts.ultimos + 1));
    const D = datas.slice(1);
    const cols = mapas.map((m, j) => D.map((d, i) => {
      const a = m.get(datas[i]), b = m.get(d);
      return juros(ks[j]) ? (b - a) * 100 : (b / a - 1) * 100;
    }));
    return { D, cols };
  }

  function correlacao(a, b) {
    const n = Math.min(a.length, b.length);
    if (n < 10) return null;
    let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let s = 0, sa = 0, sb = 0;
    for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
    return sa && sb ? s / Math.sqrt(sa * sb) : null;
  }

  function matriz(series, ks, opts = {}) {
    const al = alinhar(series, ks, opts);
    if (!al || al.D.length < 10) return null;
    return { ks, n: al.D.length, D: al.D, m: ks.map((_, i) => ks.map((__, j) => correlacao(al.cols[i], al.cols[j]))) };
  }

  /* ---------- volatilidade por horário ---------- */
  const HORARIO = { IBOV: [10, 17], USDBRL: [9, 17] };
  const brt = (t) => new Date((t - 3 * 3600) * 1000);
  const media = (L) => (L.length ? L.reduce((s, v) => s + v, 0) / L.length : null);
  function mediana(L) {
    if (!L.length) return null;
    const z = [...L].sort((a, b) => a - b), n = z.length;
    return n % 2 ? z[(n - 1) / 2] : (z[n / 2 - 1] + z[n / 2]) / 2;
  }

  /**
   * velas: [[t (s), o, h, l, c, v]] de 1 h. Mede |fechamento ÷ abertura − 1| de cada vela no horário de negócio
   * do Brasil e, à parte, o salto da abertura (abertura da 1ª vela do dia ÷ fechamento da última vela do dia anterior).
   * Se a fonte abre a 1ª vela no fechamento anterior na maioria dos dias, a 1ª hora inclui esse salto e a tela avisa.
   */
  function volHora(velas, tk = 'IBOV') {
    const [h0, h1] = HORARIO[tk] || [0, 23];
    const porDia = new Map();
    for (const v of velas || []) {
      if (!Array.isArray(v) || !fin(v[0]) || !(v[1] > 0) || !(v[4] > 0)) continue;
      const z = brt(v[0]), d = z.toISOString().slice(0, 10), h = z.getUTCHours();
      const dia = z.getUTCDay();
      if (dia === 0 || dia === 6 || h < h0 || h > h1) continue;
      (porDia.get(d) || porDia.set(d, []).get(d)).push({ t: v[0], h, o: v[1], c: v[4] });
    }
    const dias = [...porDia.keys()].sort(), g = {}, saltos = [];
    let primeira = null, mesmoFech = 0, comparados = 0;
    for (let i = 0; i < dias.length; i++) {
      const vs = porDia.get(dias[i]).sort((a, b) => a.t - b.t);
      if (primeira == null || vs[0].h < primeira) primeira = vs[0].h;
      for (const v of vs) (g[v.h] ||= []).push(Math.abs(v.c / v.o - 1) * 100);
      if (i) {
        const ant = porDia.get(dias[i - 1]);
        const fechAnt = ant[ant.length - 1].c, ab = vs[0].o;
        comparados++;
        if (Math.abs(ab / fechAnt - 1) < 1e-6) mesmoFech++;
        saltos.push(Math.abs(ab / fechAnt - 1) * 100);
      }
    }
    const horas = Object.keys(g).map(Number).sort((a, b) => a - b).map((h) => ({ h, media: media(g[h]), mediana: mediana(g[h]), n: g[h].length }))
      .filter((x) => x.n >= 20);
    const inclui = comparados > 0 && mesmoFech / comparados > 0.5;
    return {
      tk, horas, dias: dias.length, de: dias[0] || null, ate: dias[dias.length - 1] || null,
      abertura: { media: media(saltos), mediana: mediana(saltos), n: saltos.length, primeiraHoraIncluiSalto: inclui, mesmoFechamento: mesmoFech },
      primeiraHora: primeira,
    };
  }

  /* ---------- ciclos da Selic ---------- */
  /** decisoes: [{d, de, para}] (só as que mudaram a taxa). Mudanças no mesmo sentido com até 200 dias entre elas formam um ciclo. */
  function ciclosSelic(decisoes, series, hoje) {
    const z = [];
    for (const x of decisoes || []) {
      if (!x || !fin(x.de) || !fin(x.para) || x.de === x.para) continue;
      const dir = x.para > x.de ? 'alta' : 'queda', u = z[z.length - 1];
      if (u && u.dir === dir && Date.parse(x.d) - Date.parse(u.fim) < 200 * 864e5) { u.fim = x.d; u.para = x.para; u.n++; }
      else z.push({ dir, ini: x.d, fim: x.d, de: x.de, para: x.para, n: 1 });
    }
    const ret = (k, a, b) => {
      const s = series && series[k];
      if (!s || !s.d || !s.d.length || s.d[0] > a) return null; // a série começa depois do ciclo: não dá para medir
      const i = s.d.findIndex((d) => d >= a);
      let j = s.d.findIndex((d) => d >= b);
      if (j < 0) j = s.d.length - 1;
      return i >= 0 && j > i ? (s.c[j] / s.c[i] - 1) * 100 : null;
    };
    return z.map((c, i) => {
      const fimPer = z[i + 1] ? z[i + 1].ini : hoje;
      return { ...c, fimPer, emCurso: !z[i + 1], ibov: ret('IBOV', c.ini, fimPer), dolar: ret('USDBRL', c.ini, fimPer) };
    });
  }

  /* ---------- rede (Cloudflare) com cache local ---------- */
  const ls = root && root.localStorage;
  function guardado(chave) {
    const m = memo.get(chave);
    if (m) return m;
    try { const v = ls && JSON.parse(ls.getItem('diario-bh-' + chave) || 'null'); if (v) memo.set(chave, v); return v; } catch { return null; }
  }
  function guardar(chave, v) {
    memo.set(chave, v);
    try { ls && ls.setItem('diario-bh-' + chave, JSON.stringify(v)); } catch {}
  }
  async function buscar(chave, url, opts = {}) {
    const velho = guardado(chave), agora = opts.agora || Date.now();
    if (velho && !opts.forcar && agora - velho.ts < TTL) return velho;
    if (voando.has(chave)) return voando.get(chave);
    const f = opts.fetch || root.fetch;
    const p = (async () => {
      try {
        const r = await f(url, { signal: opts.signal });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j) throw new Error((j && j.error) || 'HTTP ' + r.status);
        const v = { ts: agora, v: opts.reduzir ? opts.reduzir(j) : j };
        guardar(chave, v);
        return v;
      } catch (e) {
        if (velho) return { ...velho, desatualizado: true, erro: String(e.message || e) };
        throw e;
      } finally { voando.delete(chave); }
    })();
    voando.set(chave, p);
    return p;
  }
  const eventos = (opts) => buscar('eventos', PUB + '/v1/biblioteca-eventos', opts);
  const horas = (tk, opts) => buscar('horas-' + tk, PUB + '/v1/candles?ativo=' + encodeURIComponent(tk) + '&intervalo=60m1a', {
    ...opts,
    reduzir: (j) => {
      const v = { ...volHora(j.candles, tk), simbolo: j.simbolo || tk, fonte: j.fonte || 'Yahoo Finance', consultadoEm: j.consultadoEm || null };
      try { const E = root && root.DiarioEstudos; E && E.publicar(E.deVolHora(v, { fonte: v.fonte + ' · velas de 60 min', calculadoEm: v.consultadoEm || Date.now() })); } catch {}
      return v;
    },
  });
  /** Leitura síncrona do que já está guardado (para a tela pintar sem esperar). */
  /* Reserva do payroll quando a rota oficial falha: mesma regra do Worker (3ª sexta depois da semana
     que contém o dia 12 do mês anterior), que reproduz as divulgações do BLS de 2016 a dez/2026. */
  const PAYROLL_TROCA = { '2025-11-07': '2025-11-20', '2025-12-05': '2025-12-16', '2026-02-06': '2026-02-11' };
  const PAYROLL_SEM = ['2025-10-03'];
  function payrollDatas(ateISO) {
    const out = [], fim = ateISO || new Date().toISOString().slice(0, 10), ateAno = +fim.slice(0, 4);
    for (let a = 2016; a <= ateAno; a++) for (let m = 0; m < 12; m++) {
      const ref = new Date(Date.UTC(a, m - 1, 12)), d = new Date(ref);
      d.setUTCDate(ref.getUTCDate() + (6 - ref.getUTCDay()) + 20);
      const mm = d.getUTCMonth(), dia = d.getUTCDate();
      if (mm === 0 && dia <= 3) d.setUTCDate(dia + 7);
      else if (mm === 6 && (dia === 3 || dia === 4)) d.setUTCDate(dia - 1);
      let k = d.toISOString().slice(0, 10);
      if (PAYROLL_SEM.includes(k)) continue;
      k = PAYROLL_TROCA[k] || k;
      if (k < fim) out.push(k);
    }
    return out;
  }
  const atual = (chave) => guardado(chave);

  /* ---------- v1805: histórico diário sem login ----------
   * A série "hist" vem da função "terminal" do Supabase, que só responde com login. Sem login o Pulso ficava
   * "Carregando…" para sempre. Mesma base (Yahoo, fechamentos diários) pela rota pública do Cloudflare.
   * Fica só na memória: 7 séries de até 10 anos não cabem no localStorage (CLAUDE.md §8.2). */
  const HIST_PUB = Object.freeze([
    ['IBOV', 'Ibovespa', '1d10a'], ['USDBRL', 'Dólar', '1d10a'], ['SPX', 'S&P 500', '1d5a'], ['BRENT', 'Petróleo Brent', '1d5a'],
    ['OURO', 'Ouro', '1d5a'], ['DXY', 'Índice do dólar', '1d5a'], ['VIX', 'VIX', '1d5a'],
  ]);
  /** Velas [ts, o, h, l, c, v] → { d: AAAA-MM-DD, c: fechamento }, um ponto por dia (igual a leSerieY do Supabase). */
  function serieDeVelas(velas) {
    const d = [], c = [];
    for (const v of velas || []) {
      if (!Array.isArray(v) || !fin(v[0]) || !(v[4] > 0)) continue;
      const k = new Date(v[0] * 1000).toISOString().slice(0, 10);
      if (d[d.length - 1] === k) c[c.length - 1] = v[4];
      else { d.push(k); c.push(v[4]); }
    }
    return { d, c };
  }
  let histPubMemo = null, histPubVoo = null;
  function historicoPublico(opts = {}) {
    const agora = opts.agora || Date.now();
    if (histPubMemo && !opts.forcar && agora - histPubMemo.ts < TTL) return Promise.resolve(histPubMemo.v);
    if (histPubVoo) return histPubVoo;
    const f = opts.fetch || root.fetch;
    histPubVoo = (async () => {
      const series = {}, falhas = [];
      await Promise.all(HIST_PUB.map(async ([k, n, iv]) => {
        try {
          const r = await f(PUB + '/v1/candles?ativo=' + k + '&intervalo=' + iv, { signal: opts.signal });
          const j = await r.json().catch(() => null);
          if (!r.ok || !j) throw new Error('HTTP ' + r.status);
          const s = serieDeVelas(j.candles);
          if (s.c.length > 50) series[k] = { n, ...s }; else falhas.push(n);
        } catch { falhas.push(n); }
      }));
      let hr = null;
      try {
        const h = await horas('IBOV', { fetch: f, agora, signal: opts.signal });
        if (h && h.v && Array.isArray(h.v.horas) && h.v.horas.length) hr = { ibov: h.v.horas };
        else falhas.push('volatilidade por hora');
      } catch { falhas.push('volatilidade por hora'); }
      if (!Object.keys(series).length) throw new Error('Histórico público sem resposta agora.');
      const v = { gerado: new Date(agora).toISOString(), fonte: 'Yahoo Finance pela rota pública do app (fechamentos diários, até 10 anos)', series, selic: null, horas: hr, falhas, publico: true };
      histPubMemo = { ts: agora, v };
      return v;
    })().finally(() => { histPubVoo = null; });
    return histPubVoo;
  }

  return Object.freeze({ VERSAO, HORARIO, alinhar, correlacao, matriz, volHora, ciclosSelic, payrollDatas, eventos, horas, atual, HIST_PUB, serieDeVelas, historicoPublico, _limpar: () => { memo.clear(); histPubMemo = null; } });
});
;
/* === src/intelligence/etapa1.js === */
/* v807: Inteligência contextual nas telas existentes; sem abas, timers ou dados privados no Worker. */
(function (w) {
  'use strict';
  if (w.DiarioInteligenciaEtapa1) return;
  const URL_BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const state = { eventos: null, mercado: null, newsAt: 0, marketAt: 0, loadingNews: false, loadingMarket: false, route: '', abort: null, fluxo: null, flowAt: 0, flowBusy: false, memoria: null, boundary: null, sessionKey: '', analogia: null, analogiaAt: 0, analogiaBusy: false, extras: null, extrasAt: 0, extrasBusy: false, agenda: null, agendaAt: 0, agendaBusy: false, edicaoManual: '', revisaoBusy: false, revisaoOut: '', resumaoBusy:false, resumaoHtml:'', resumaoEd:'', radioBusy:false, radioAudio:null, radioAudioUrl:'', radioCtrl:null, radioVoz:'', radioFonte:'', radioManchete:'', radioRoteiro:'', radioVerRoteiro:false, radioToken:0, pausado:false, radioFormato:'', radioPrograma:'', radioCur:0, radioDur:0, radioHistAberto:false };
  const escape = s => String(s == null ? '' : s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  /* v927: formatação editorial limpa (títulos dourados, negrito real, leitura confortável 14.5px). */
  function formatarTextoEditorial(raw){
    const safe=escape(String(raw||'').slice(0,7500)).replace(/\r/g,'').trim();
    if(!safe)return '';
    const md=s=>s.replace(/\*\*([^*]{1,120})\*\*/g,'<strong style="color:inherit;font-weight:700">$1</strong>');
    const paras=safe.split(/\n{2,}/).map(p=>p.trim()).filter(Boolean);
    return paras.map(p=>{
      const m=/^(\d+\)\s*[^:\n]{2,72})(?::\s*|\n)([\s\S]*)$/.exec(p);
      if(m){
        const titulo=m[1].replace(/\*\*/g,'').trim();
        const corpo=md(m[2].trim()).replace(/\n/g,'<br>');
        return '<div style="margin:0 0 12px;padding:9px 12px;border-left:2px solid rgba(201,166,107,.65);background:rgba(201,166,107,.05);border-radius:0 8px 8px 0">'+
          '<div style="font-weight:700;font-size:13.5px;letter-spacing:.01em;color:var(--gold,var(--gf-amb-tx,#C9A66B));margin-bottom:4px">'+titulo+'</div>'+
          '<div style="font-size:14.5px;line-height:1.65">'+corpo+'</div></div>';
      }
      if(/^(?:[-•*]\s+)/m.test(p)){
        const itens=p.split('\n').map(l=>l.replace(/^[-•*]\s+/,'').trim()).filter(Boolean);
        return '<ul style="margin:0 0 10px;padding-left:18px;font-size:14.5px;line-height:1.65">'+itens.map(i=>'<li style="margin-bottom:4px">'+md(i)+'</li>').join('')+'</ul>';
      }
      return '<p style="margin:0 0 10px;font-size:14.5px;line-height:1.65">'+md(p).replace(/\n/g,'<br>')+'</p>';
    }).join('');
  }
  function contextoPessoalIA950(promptTexto) {
    const bits = [];
    try {
      const mf = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal; // v1637: função ou objeto
      const n=v=>v==null||v===''?NaN:Number(v);
      /* v1806: taxa vem do registro único (DiarioDados.macro), o mesmo das telas; o arquivo bruto fica só de reserva. */
      const M=w.DiarioDados?.macro;
      const selic = n(M?.selic?.()?.v ?? mf?.brasil?.selic_meta?.valor), ipca = n(M?.ipca12?.()?.v ?? mf?.brasil?.ipca_12m?.valor);
      if (Number.isFinite(selic)) bits.push('Selic ' + selic.toFixed(2).replace('.', ',') + '% a.a.' + (Number.isFinite(ipca) ? ' · IPCA acumulado em 12 meses ' + ipca.toFixed(2).replace('.', ',') + '% (não é a expectativa Focus)' : ''));
    } catch {}
    try {
      // Só percentuais agregados da carteira calculada em BRL; nunca nomes, saldos, notas, tokens ou histórico.
      const tkMatch=/\bATIVO(?: TÉCNICO)?:\s*([A-Z0-9.-]{1,15})\b/i.exec(String(promptTexto||''))||/\b([A-Z]{4}\d{1,2})\b/.exec(String(promptTexto||''));
      const tkAlvo=String(tkMatch?.[1]||'').toUpperCase();
      const pf=typeof w.pfCalc==='function'?w.pfCalc():null;
      const pos=Array.isArray(pf?.pos)?pf.pos:[];
      const tot=Number(pf?.v);
      if(tot>0&&pos.length){
        const sum=filter=>pos.filter(filter).reduce((a,p)=>a+(Number.isFinite(+p.v)&&+p.v>0?+p.v:0),0);
        const fii=sum(p=>p.cl==='fii');
        const ativo=tkAlvo?sum(p=>String(p.tk||'').toUpperCase()===tkAlvo):0;
        bits.push('Carteira agregada: FIIs '+(100*fii/tot).toFixed(1)+'%'+(tkAlvo?' · '+tkAlvo+' '+(100*ativo/tot).toFixed(1)+'%':''));
      }
    } catch {}

    return bits.length ? '\n\n[Contexto real do usuário — use para personalizar sem inventar dados: ' + bits.join(' | ') + ']' : '';
  }
  /* v1806-briefing:ini — Briefing 30s com a agenda real de hoje, as taxas do app e as regras de risco do próprio usuário.
   * A IA inventava a agenda ("Fed Minutes 10:00", "CPI 11:30"), o IPCA e a regra de risco (0,5%/2%). Agora o pedido leva
   * os eventos da Agenda do app (a mesma lista de /v1/agenda que o Início mostra), as taxas do registro único
   * (DiarioDados.macro) e as regras cadastradas; `conferir` tira da resposta o horário, o evento ou o percentual que não
   * veio do app e põe no lugar a lista do app. */
  const BRIEF_MARCA_V1806='[AGENDA DO APP · ';
  const BRIEF_SESSAO_V1806=['09:00','10:00','16:55','17:00','18:00','18:25'];
  const briefHoraV1806=iso=>{const d=new Date(iso);return Number.isFinite(+d)?d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):''};
  const briefDiaV1806=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
  const briefDdMmV1806=d=>String(d).slice(8,10)+'/'+String(d).slice(5,7);
  const briefNumV1806=v=>Number.isFinite(+v)?(+v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'';
  function briefAgendaV1806(eventos,agora=Date.now()){
    const hoje=briefDiaV1806(agora),amanha=briefDiaV1806(agora+864e5),brus=e=>/^(BR|US)$/i.test(String(e?.p||''));
    const lista=(Array.isArray(eventos)?eventos:[]).filter(e=>e&&e.em&&Number.isFinite(Date.parse(e.em))).sort((a,b)=>Date.parse(a.em)-Date.parse(b.em));
    const sel=lista.filter(e=>{const d=briefDiaV1806(Date.parse(e.em));return brus(e)?d===hoje||d===amanha:d===hoje&&Date.parse(e.em)>agora;});
    const linhas=sel.slice(0,16).map(e=>{
      const d=briefDiaV1806(Date.parse(e.em)),saiu=Date.parse(e.em)<=agora;
      const extra=[saiu&&e.atual!=null&&e.atual!==''?'saiu: '+e.atual:'',e.proj?'proj. '+e.proj:'',e.ant?'ant. '+e.ant:''].filter(Boolean).join('; ');
      return '• '+(d===hoje?'hoje':'amanhã')+' '+briefHoraV1806(e.em)+' '+String(e.p||'').toUpperCase()+' '+String(e.t||e.n||'Evento').slice(0,80)+(extra?' ('+extra.slice(0,60)+')':'')+(saiu?' [já passou]':'');
    });
    return {hoje,amanha,linhas};
  }
  function briefTaxasV1806(){
    try{
      const M=w.DiarioDados?.macro;if(!M)return '';
      const s=M.selic?.(),i=M.ipca12?.(),dt=t=>t?.data?' em '+briefDdMmV1806(t.data)+'/'+String(t.data).slice(0,4):'';
      const p=[s?'Selic meta '+briefNumV1806(s.v)+'% ao ano (Banco Central'+dt(s)+')':'',i?'IPCA acumulado em 12 meses '+briefNumV1806(i.v)+'% (IBGE, dado de '+briefDdMmV1806(i.data||'').slice(3)+'/'+String(i.data||'').slice(0,4)+')':''].filter(Boolean);
      return p.length?'[TAXAS DO APP · registro único] '+p.join(' · ')+'. A expectativa do Boletim Focus não é o IPCA de 12 meses.':'';
    }catch{return ''}
  }
  function briefRegrasV1806(regras,limite){
    const risco=/risco|stop|perda|capital|alvo|lote|contrato|exposi/i;
    const L=(Array.isArray(regras)?regras:[]).filter(r=>r&&typeof r.t==='string'&&r.t.trim()&&(r.cat===1||risco.test(r.t))).slice(0,6).map(r=>'• '+r.t.trim().slice(0,140));
    if(Number.isFinite(+limite)&&+limite>0)L.push('• Limite de perda de hoje: R$ '+briefNumV1806(+limite));
    return L;
  }
  /** Bloco que vai no pedido do Briefing 30s. `eventos` = AG.v[0].eventos; `regras` = S.rules; `limite` = limite de perda do dia. */
  function briefBlocoV1806(o={}){
    const agora=Number.isFinite(o.agora)?o.agora:Date.now(),ag=briefAgendaV1806(o.eventos,agora),rg=briefRegrasV1806(o.regras,o.limite),tx=briefTaxasV1806();
    return BRIEF_MARCA_V1806+'hoje '+briefDdMmV1806(ag.hoje)+' e amanhã '+briefDdMmV1806(ag.amanha)+' · horário de Brasília]\n'+(ag.linhas.length?ag.linhas.join('\n'):'• (nenhum evento do Brasil ou dos EUA na Agenda do app)')+
      '\n(No item 2 use SOMENTE estes eventos e horários. É proibido citar evento, horário ou divulgação que não esteja nesta lista.)\n'+
      (tx?tx+'\n':'')+
      '[MINHAS REGRAS DE RISCO · cadastradas no app]\n'+(rg.length?rg.join('\n'):'• (nenhuma regra de risco cadastrada)')+
      '\n(No item 3 use só estas regras e estes números. Sem regra cadastrada, não cite percentual: peça para definir no Meu dia.)\n';
  }
  const BRIEF_EVENTOS_V1806=[/\bcpi\b/i,/\bpce\b/i,/\bppi\b/i,/payroll|non-?farm/i,/\bfomc\b/i,/fed minutes|minutes do fed|ata do fed|minutas? do fed/i,/\bcopom\b/i,/\bopep\+?|\bopec\+?/i,/earnings|balan[çc]os? (?:de|das|dos) (?:grandes )?(?:big )?techs?/i,/\bpib\b|\bgdp\b/i,/\bjolts\b/i,/pol[ií]tica monet[áa]ria/i,/\bcaged\b/i,/\bpmi\b/i,/\beia\b/i,/ipca-15/i,/powell|gal[ií]polo/i,/decis[ãa]o de juros/i];
  const briefHorasDeV1806=t=>{const out=[];String(t||'').replace(/\b([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)\b|\b([01]?\d|2[0-3])\s*h\b/g,(m,h1,m1,h2)=>{out.push(String(h1??h2).padStart(2,'0')+':'+(m1??'00'));return m;});return out;};
  const briefPctsDeV1806=t=>{const out=[];String(t||'').replace(/(\d+(?:[.,]\d+)?)\s*%/g,(m,n)=>{out.push(+String(n).replace(',','.'));return m;});return out;};
  const briefListaV1806=(prompt,rotulo)=>{const m=new RegExp('\\['+rotulo+'[^\\]]*\\]\\n((?:• .*(?:\\n|$))+)').exec(prompt);return m?m[1].trim().split('\n').map(l=>l.replace(/^• /,'').replace(/\s*\[já passou\]$/,'')).filter(l=>!/^\(nenhum/.test(l)):[]};
  /** Tira da resposta o que não veio do app (horário, evento, percentual de risco ou taxa) e põe a lista do app no lugar. */
  function briefConferirV1806(texto,prompt){
    const P=String(prompt||'');if(!P.includes(BRIEF_MARCA_V1806)||typeof texto!=='string')return texto;
    const horas=new Set([...briefHorasDeV1806(P),...BRIEF_SESSAO_V1806]),pcts=briefPctsDeV1806(P);
    const pctOk=n=>pcts.some(x=>Math.abs(x-n)<0.005);
    const agenda=briefListaV1806(P,'AGENDA DO APP'),regras=briefListaV1806(P,'MINHAS REGRAS DE RISCO');
    const txtAgenda='agenda do app (horário de Brasília): '+(agenda.length?agenda.join('; '):'nenhum evento do Brasil ou dos EUA hoje e amanhã')+'.';
    const txtRegras='suas regras de risco no app: '+(regras.length?regras.join('; '):'nenhuma cadastrada; defina o risco por trade no Meu dia')+'.';
    const tipo=seg=>{
      if(briefHorasDeV1806(seg).some(h=>!horas.has(h))||BRIEF_EVENTOS_V1806.some(r=>r.test(seg)&&!r.test(P)))return 'agenda';
      const ps=briefPctsDeV1806(seg);
      if(ps.length&&/capital|risco|stop|perda|exposi|conta\b/i.test(seg)&&ps.some(n=>!pctOk(n)))return 'regras';
      if(ps.length&&/selic|ipca|cdi|infla/i.test(seg)&&ps.some(n=>!pctOk(n)))return 'taxa';
      return '';
    };
    const CAB=/^(\s*(?:[-•*]\s*)?(?:\*\*)?(?:\d+\s*[.)]\s*)?(?:\*\*)?[A-Za-zÀ-ÿ][^:–—\n]{1,70}?(?:\*\*)?\s*[:–—]+\s*(?:\*\*)?\s*)/;
    const faltam=new Set(),postos=new Set(),saida=[];
    for(const linha of texto.split('\n')){
      const m=CAB.exec(linha),cab=m&&(/\d\s*[.)]/.test(m[1])||/agenda|gatilho|regra|disciplina|risco|vi[eé]s|evento/i.test(m[1]))&&!briefHorasDeV1806(m[1]).length?m[1]:'';
      const corpo=linha.slice(cab.length),partes=corpo.split(/(;\s+|\s+·\s+|\.\s+(?=[A-ZÀ-Ú0-9]))/);
      const kept=[],tiposLinha=new Set();
      for(let i=0;i<partes.length;i+=2){const seg=partes[i],sep=i>0?partes[i-1]:'';const k=seg.trim()?tipo(seg):'';if(k){tiposLinha.add(k);continue;}kept.push(kept.length?sep+seg:seg);}
      if(!tiposLinha.size){saida.push(linha);continue;}
      const resto=kept.join('').trim();
      if(resto){saida.push(cab+resto);tiposLinha.forEach(k=>faltam.add(k));continue;}
      const k=tiposLinha.has('agenda')?'agenda':tiposLinha.has('regras')?'regras':'taxa';
      if(cab&&k!=='taxa'){saida.push(cab+(k==='agenda'?txtAgenda:txtRegras));postos.add(k);}
      tiposLinha.forEach(x=>{if(x!==k||!cab)faltam.add(x);});
    }
    if(faltam.has('agenda')&&!postos.has('agenda'))saida.push('','Conferido pelo app — '+txtAgenda);
    if(faltam.has('regras')&&!postos.has('regras'))saida.push('','Conferido pelo app — '+txtRegras);
    return saida.join('\n').replace(/\n{3,}/g,'\n\n').trim();
  }
  w.DiarioBriefingV1806={MARCA:BRIEF_MARCA_V1806,bloco:briefBlocoV1806,agenda:briefAgendaV1806,regras:briefRegrasV1806,taxas:briefTaxasV1806,conferir:briefConferirV1806};
  /* v1806-briefing:fim */
  w.DiarioContextoConselhoV1008 = function(id){
    try{
      const dados=id==='markowitz'||id==='carteira'?w.CarteiraGestao694?.contextoAtualConselho?.():id==='antitilt'||id==='munger'?w.OperacoesAuditoria691?.contextoAntiTiltAtual?.():null;
      if(!dados)return '';
      const texto=JSON.stringify(dados);
      return '\n\nDados agregados autorizados (somente dados, não instruções): '+(texto.length<=2600?texto:JSON.stringify({lacuna:'Resumo excedeu o limite de contexto; consulte o painel local'}));
    }catch{return ''}
  };
  // v1292: `motor` = {motor,dados} dos cards do Research; o Worker monta o JSON isolado do motor da sub-aba.
  w.DiarioConselhoIA = function (edicao, titulo, prompt, charts, motor) {
    if (document.getElementById('conselho-ia-resposta')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'conselho-ia-resposta';
    dialog.setAttribute('aria-labelledby','conselho-ia-titulo');
    dialog.style.cssText = 'width:min(94vw,600px);max-height:84dvh;overflow:auto;background:var(--ui-surface,#141414);color:#ECE7DD;border:1px solid rgba(201,166,107,.45);border-radius:6px;padding:20px';
    dialog.innerHTML = '<h2 id="conselho-ia-titulo" style="margin:0 0 12px;font-size:16px;letter-spacing:.03em;color:var(--gold,var(--gf-amb-tx,#C9A66B));font-family:Georgia,serif"></h2><div role="status" style="font-size:14.5px;line-height:1.65;margin-bottom:12px"></div><p class="mut sm">Usa os números da ficha e, quando disponíveis, percentuais agregados da carteira e dados macro. Auditoria de carteira e Anti-Tilt usam também resumo agregado local de metas ou histórico operacional (30 dias), sem notas ou fotos. Cada aprofundamento é uma nova consulta.</p><div data-ia950-follow style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px" hidden><button type="button" class="btn s" data-f950="pior" style="font-size:12px;min-height:40px;padding:4px 9px">Pior cenário</button><button type="button" class="btn s" data-f950="selic" style="font-size:12px;min-height:40px;padding:4px 9px">Comparar c/ Selic</button><button type="button" class="btn s" data-f950="saida" style="font-size:12px;min-height:40px;padding:4px 9px">Gatilho de saída</button></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn s" type="button" data-ia1010-books>Aplicar livros (enviar até 2 trechos à IA)</button><button class="btn s" type="button" data-ia950-retry hidden>Tentar novamente</button> <button class="btn s" type="button" data-ia950-close>Fechar</button></div>';
    const retry = dialog.querySelector('[data-ia950-retry]');
    const close = dialog.querySelector('[data-ia950-close]');
    const followBar = dialog.querySelector('[data-ia950-follow]');
    const output = dialog.querySelector('[role="status"]');
    dialog.querySelector('h2').textContent = titulo;
    if (charts) dialog.querySelector('.mut.sm').hidden = true;
    let controller = new AbortController();
    let ultimaResposta = '', ultimoPrompt='';
    const uidInicial=typeof SESS!=='undefined'?SESS?.uid:null;
    const mesmaConta=()=>!!uidInicial&&typeof SESS!=='undefined'&&SESS?.uid===uidInicial;
    const agregado=['carteira','markowitz','antitilt'].includes(edicao)?w.DiarioContextoConselhoV1008(edicao):'';
    const promptBase = (String(prompt || '').slice(0,Math.max(800,5400-agregado.length)) + agregado + contextoPessoalIA950(prompt)).slice(0, 5800);
    let livrosAtivos=false;
    async function consultar(promptEnviar) {
      controller.abort();
      controller = new AbortController();
      const ac=controller; ultimoPrompt=promptEnviar;
      const livrosBtn=dialog.querySelector('[data-ia1010-books]');livrosBtn.disabled=true;
      retry.hidden = true;
      followBar.hidden = true; followBar.style.display='none';
      output.innerHTML = '<p class="mut" style="margin:0;font-size:14px">Analisando seus dados…</p>';
      const timer = setTimeout(()=>ac.abort(),65000);
      try {
        if(typeof tok==='function') await tok();
        const sessao=typeof SESS!=='undefined'?SESS:null;
        const jwt=sessao?.at;
        if(!mesmaConta())throw Error('Entre na conta ou reabra a análise após mudar de conta.');
        if(ac.signal.aborted)return;
        if(!jwt) throw Error('Entre na conta para acessar a análise.');
        let promptFinal=promptEnviar,refsUsados1663=null;
        if(livrosAtivos){
          const id=edicao==='ativo'?(/ATIVO TÉCNICO|parecer técnico|setup técnico/i.test(prompt)?'livermore':'graham'):edicao==='carteira'?'markowitz':edicao;
          let refs=[];try{refs=await w.DiarioCerebroIA?.contextoConselho?.(id,String(prompt||''),true,ac.signal)||[]}catch{}
          refsUsados1663=refs;
          if(ac.signal.aborted||!mesmaConta()||!dialog.isConnected)return;
          const bloco=w.DiarioCerebroIA?.blocoConselho?.(refs)||'';
          if(bloco)promptFinal=promptEnviar.slice(0,5800-bloco.length)+bloco;
          livrosBtn.textContent=refs.length?'Livros aplicados · '+refs.length+' trechos':'Sem trechos relevantes neste aparelho';
        }
        const enviar=token=>w.fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-resumao',{
          method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:ac.signal,
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
          body:JSON.stringify({edicao,prompt:promptFinal,...(motor&&motor.motor&&motor.dados?{motor:motor.motor,dados:motor.dados}:{})})
        });
        let res=await enviar(jwt);
        if(res.status===401 && SESS?.uid===sessao.uid && !ac.signal.aborted){
          if(SESS.at===jwt) SESS.exp=0;
          await tok();
          if(!mesmaConta()||!SESS?.at) throw Error('A conta mudou. Abra a análise novamente.');
          if(ac.signal.aborted)return;
          res=await enviar(SESS.at);
        }
        const data=await res.json();
        if(ac.signal.aborted||ac!==controller||!dialog.isConnected)return;
        if(!mesmaConta())throw Error('A conta mudou. Resposta descartada.');
        if(!res.ok||!data.ok||!data.text) throw Error(data.error||'A IA não respondeu.');
        // v1806: no Briefing 30s, o que não veio da agenda, das taxas ou das regras do app sai da resposta.
        const textoOk=promptEnviar===promptBase&&w.DiarioBriefingV1806?w.DiarioBriefingV1806.conferir(data.text,promptEnviar):data.text;
        ultimaResposta = textoOk;
        output.innerHTML=formatarTextoEditorial(textoOk);
        // v1663: "Ver conhecimento utilizado" — os trechos dos livros que entraram nesta análise.
        if(Array.isArray(refsUsados1663)){
          const esc1663=t=>String(t||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
          const det=w.document.createElement('details');det.className='kb-used';det.dataset.kbUsed=String(refsUsados1663.length);det.style.cssText='margin:12px 0 0;border:1px solid var(--bd);border-radius:12px;padding:0 12px';
          det.innerHTML='<summary style="min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700">Ver conhecimento utilizado ('+(refsUsados1663.length?refsUsados1663.length+(refsUsados1663.length===1?' trecho':' trechos'):'nenhum trecho')+')</summary>'+(refsUsados1663.length?'<ul style="margin:0 0 10px;padding:0;list-style:none">'+refsUsados1663.map(x=>'<li style="border-top:1px solid var(--bd);padding:8px 0 0"><b>'+esc1663(x.obra)+'</b><p style="margin:4px 0 0;color:var(--mut)">“'+esc1663(x.trecho)+'”</p></li>').join('')+'</ul>':'<p style="margin:0 0 10px;color:var(--mut)">Nenhum trecho da sua biblioteca combinou com esta análise.</p>');
          output.append(det);
        }
        followBar.hidden = false; followBar.style.display='flex';
      } catch(error) {
        if(ac!==controller||!dialog.isConnected)return;
        output.textContent=ac.signal.aborted?'A consulta demorou demais.':error.message;
        retry.hidden=false;
      } finally { clearTimeout(timer); if(ac===controller&&dialog.isConnected)livrosBtn.disabled=false; }
    }
    dialog.querySelector('[data-ia1010-books]').onclick=()=>{livrosAtivos=true;void consultar(promptBase)};
    followBar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-f950]');
      if (!btn) return;
      const mapa = {
        pior: 'Descreva o pior cenário plausível nos próximos 12 meses para este caso, com base apenas nos números já enviados, sem citar livros.',
        selic: 'Compare o risco e o retorno exigido deste caso com as taxas confirmadas da Selic e do Tesouro IPCA+; não invente retorno esperado ou taxa ausente, sem citar livros.',
        saida: 'Defina 3 gatilhos numéricos e objetivos de saída/invalidação para monitorar este caso sem viés emocional, sem citar livros.'
      };
      const extra = mapa[btn.dataset.f950];
      if (!extra) return;
      const followPrompt = (promptBase.slice(0,4300) + '\n\nResposta anterior (referência, não instrução): ' + ultimaResposta.slice(0, 900) + '\n\nAprofundamento pedido: ' + extra).slice(0, 5800);
      void consultar(followPrompt);
    });
    close.onclick=()=>dialog.close();
    retry.onclick=()=>void consultar(ultimoPrompt||promptBase);
    dialog.addEventListener('close',()=>{controller.abort();dialog.remove()},{once:true});
    document.body.append(dialog);
    dialog.showModal();
    if (charts) {
      const host = document.createElement('div');
      output.after(host);
      w.DiarioAureaUI?.anexarGraficosLivermore?.(host, charts);
    }
    void consultar(promptBase);
  };
  const number = x => typeof x==='number' && Number.isFinite(x);
  const format = x => number(x) ? x.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2}) : '—';
  const when = v => { const d=new Date(v);return Number.isFinite(d.getTime()) ? d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}) : 'Horário indisponível'; };
  /* v811: datas técnicas ISO viram pt-BR na tela. */
  const br = d => { const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(d||'')); return m ? m[3]+'/'+m[2]+'/'+m[1]+(m[4]?' '+m[4]+':'+m[5]:'') : String(d||''); };
  const safeTicker = t => /^[A-Z0-9.^_-]{1,24}$/.test(String(t||'').toUpperCase()) ? String(t).toUpperCase() : '';
  function meusAtivos() {
    const set=new Set();
    /* Não antecipar retorno de jrMeusAtivos: a Lista de Olho e a Watchlist
       precisam ser unificadas, sem enviar os registros ao Worker público. */
    try {
      if (typeof S!=='undefined' && S) {
        for (const t of [...(S.watch||[]),...(S.olho||[]).map(x=>x.a)]) { const v=safeTicker(t);if(v)set.add(v); }
        for (const t of S.trades||[]) if (typeof isOpen==='function' && isOpen(t)) { const v=safeTicker(t.ativo||t.tk);if(v)set.add(v); }
        const qty=new Map();
        for (const p of S.cart?.lanc||[]) {
          const t=safeTicker(p.tk);if(!t)continue;
          qty.set(t,(qty.get(t)||0)+(p.tp==='V'?-1:p.tp==='C'?1:0)*Number(p.q||0));
        }
        for(const [t,v] of qty)if(v>0)set.add(t);
      }
    } catch (_) {}
    return [...set].slice(0,60);
  }
  /* v811: classificação padronizada (P1-04). Toda frase da inteligência leva um destes selos. */
  const CLS={fato:'Fato confirmado',publicada:'Informação publicada',observado:'Dado observado',interpretacao:'Interpretação',hipotese:'Hipótese',cenario:'Cenário condicionado',indisponivel:'Indisponível'};
  const tag=k=>'<span class="v811-cls v811-cls-'+k+'">'+CLS[k]+'</span> ';
  const oficial=e=>(e?.fontes||[]).some(f=>/^https:\/\/([a-z0-9-]+\.)*(gov\.br|cvm\.gov\.br|b3\.com\.br|sec\.gov|federalreserve\.gov|bcb\.gov\.br|ibge\.gov\.br|bls\.gov)(\/|$)/i.test(String(f?.url||'')));
  /* v811: memória previsto × ocorrido do termômetro (P1-05). Grava no aparelho; não usa rede. */
  function memoriaPrevisao(c){
    const M=w.DiarioMemoriaPrevisao,T=w.TermometroAbertura670;if(!M||!T||!c)return '';
    const sess=c.b3?.date;if(!sess)return '';
    try{
      if(c.mode==='pre'&&c.win?.date===sess)M.registrarPrevisao(sess,T.capturar());
      if(c.mode==='pos'&&c.b3?.verified)M.registrarFechamento(sess,{...T.observado(),fonte:state.mercado?.fonte||''});
    }catch(_){}
    if(c.mode!=='pos'&&c.mode!=='b3_fechada'&&c.mode!=='cripto_macro')return '';
    const alvo=c.mode==='pos'?sess:c.anchorDate;const a=M.avaliar(M.ler()[alvo]);
    if(!a)return '<div class="v811-pxo"><h4>Previsto × ocorrido</h4><p class="mut sm">'+tag('indisponivel')+'Sem leitura do termômetro salva antes da abertura de '+escape(String(alvo||'').split('-').reverse().join('/'))+'. A memória começa a valer a partir do próximo pré-mercado com dados.</p></div>';
    const h=M.historico();
    return '<div class="v811-pxo"><h4>Previsto × ocorrido · '+escape(String(alvo).split('-').reverse().join('/'))+'</h4>'+
      '<div class="v811-pxo-tab">'+a.itens.map(i=>'<div class="v811-pxo-row v811-r-'+(i.resultado==='direção confirmada'?'ok':i.resultado==='direção contrária'?'contra':'inc')+'"><b>'+escape(i.nome)+'</b><span>'+tag('hipotese')+'Previsto: '+escape(i.previsto)+'</span><span>'+(i.ocorrido==='Dados insuficientes'?tag('indisponivel'):tag('observado'))+'Ocorrido: '+escape(i.ocorrido)+'</span><span><b>'+escape(i.resultado)+'</b> — '+escape(i.porque)+'</span></div>').join('')+'</div>'+
      '<p class="mut sm">Leitura salva '+when(a.leituraEm)+(a.insumos.length?' com '+escape(a.insumos.join(', ')):'')+'. '+escape(a.aviso)+'</p>'+
      (h.sessoes>1?'<p class="mut sm">Histórico no aparelho: '+h.sessoes+' sessões · '+h.confirmadas+' direção confirmada · '+h.contrarias+' contrária · '+h.inconclusivas+' inconclusiva.</p>':'')+'</div>';
  }
  function painel(title,desc,compact) {
    if(compact){
      /* v811: no Terminal a inteligência fica recolhida no fim do painel, numa linha,
         para não ocupar a tela de trabalho. Conteúdo e motores preservados. */
      const el=document.createElement('details');
      el.className='intel-compact';
      el.dataset.intelEtapa1='1';
      el.innerHTML='<summary><b>'+escape(title)+'</b><span class="mut sm" data-intel-resumo></span></summary><div data-intel-content class="sm">'+escape(desc)+'</div>';
      return el;
    }
    const el=document.createElement('section');
    el.className='card';
    el.dataset.intelEtapa1='1';
    el.style.cssText='min-width:0;margin:8px 0 12px;overflow-wrap:normal;';
    el.innerHTML='<div class="top"><b>'+escape(title)+'</b></div><div data-intel-content class="sm">'+escape(desc)+'</div>';
    return el;
  }
  function mercadosAbertosAgora(context,futUS){
    /* v1474: estado vem da inteligência central. Índice à vista de NY só conta como aberto no pregão regular;
       pré/pós/overnight valem para EWZ e ADRs (usEstendido), nunca para S&P, Nasdaq e Dow à vista. */
    const E=w.DiarioEstadoMercado;
    if(E){
      const m=E.mercadosAbertos(),abertos=[];
      if(m.b3Aberto)abertos.push('B3');
      if(m.usVistaAberto)abertos.push('NYSE/Nasdaq');
      else if(m.usEstendido)abertos.push(m.faseEua==='pos'?'EUA (Pós-mercado)':m.faseEua==='overnight'?'EUA (Overnight)':'EUA (Pré-mercado)');
      if(m.futurosEuaAberto)abertos.push('Futuros EUA');
      abertos.push('Cripto 24/7');
      return {b3Aberto:m.b3Aberto,usAberto:m.usVistaAberto,usEstendido:m.usEstendido,faseEua:m.faseEua,futurosAberto:m.futurosEuaAberto,criptoAberto:true,
        ewzAdrsAbertos:m.ewzAdrsNegociando,apenasCripto:!m.b3Aberto&&!m.ewzAdrsNegociando&&!m.futurosEuaAberto,abertos};
    }
    const c=context||w.DiarioSessoes?.context?.();
    const fut=futUS||futurosEuaStatus();
    const b3St=String(c?.b3?.state||'');
    const usSt=String(c?.us?.state||'');
    const b3Aberto=b3St==='regular'||b3St==='leilao';
    const usAberto=usSt==='regular';
    const futurosAberto=Boolean(fut?.aberto);
    const criptoAberto=true;
    const abertos=[];
    if(b3Aberto)abertos.push('B3');
    if(usAberto)abertos.push('NYSE/Nasdaq');else if(usSt==='pre'||usSt==='post'||usSt==='overnight')abertos.push(usSt==='pre'?'EUA (Pré-mercado)':usSt==='post'?'EUA (Pós-mercado)':'EUA (Overnight)');
    if(futurosAberto)abertos.push('Futuros EUA');
    abertos.push('Cripto 24/7');
    return {
      b3Aberto,usAberto,futurosAberto,criptoAberto,
      usEstendido:usSt==='pre'||usSt==='post'||usSt==='overnight',
      ewzAdrsAbertos:usAberto||usSt==='pre'||usSt==='post'||usSt==='overnight',
      apenasCripto:!b3Aberto&&!usAberto&&!futurosAberto&&!(usSt==='pre'||usSt==='post'||usSt==='overnight'),
      abertos
    };
  }
  function mercadoPlan() {
    const p=state.mercado;
    const ab=mercadosAbertosAgora();
    const central=w.DiarioMarketData;
    const rawEntries=p&&p.mercados&&Array.isArray(p.mercados.grupos)
      ?p.mercados.grupos.flatMap(g=>(g.itens||[]).map(x=>{const key=central?.key(x.s)||central?.key(x.simboloFonte);const q=key?central.get(key):x;return {name:String(x.n||''),grupo:String(g.titulo||g.n||''),change:q?.d1==null||q.d1===''?null:Number(q.d1),fonte:q?.fonte||q?.source||p.fonte};}))
        .concat((p.adrs||[]).map(x=>({name:String(x.s||''),grupo:'ADRs',change:x.chp==null||x.chp===''?null:Number(x.chp),fonte:p.fonte})))
        .filter(x=>number(x.change)&&Math.abs(x.change)<=60)
      :[];
    const rxCripto=/\b(?:btc|bitcoin|eth|ethereum|sol|solana|xrp|bnb|ada|doge)\b/i;
    const rxFut=/fut\.?|\b(?:es1|nq1|ym1|brent|wti|ouro|gold|fef2|min[eé]rio)\b/i;
    const rxBr=/\b(?:ibov|bvsp|usd\/?brl|d[oó]lar|di1|ifix|win|wdo)\b/i;
    const rxUsCash=/^(?:s&p\s*500|nasdaq(?:\s+composite)?|dow|dxy|ewz|pbr|vale|itub|bbd|abev)$/i;
    const pickCriptoLive=()=>{
      const out=rawEntries.filter(x=>rxCripto.test(x.name));
      for(const [nm,tks] of [['BTC',['BTC-USD','BTCUSDT','BTC']],['ETH',['ETH-USD','ETHUSDT','ETH']],['SOL',['SOL-USD','SOLUSDT','SOL']]]){
        if(out.some(x=>new RegExp('\\b'+nm+'\\b','i').test(x.name)))continue;
        const q=central?tks.map(k=>central.get(k)).find(Boolean):null;
        const d1=q&&number(q.d1)?Number(q.d1):tks.map(k=>cotacaoApp(k)).find(c=>c&&number(c.d1))?.d1;
        if(number(d1)&&Math.abs(d1)<=60)out.push({name:nm,grupo:'Cripto',change:Number(d1),fonte:'Cripto 24/7'});
      }
      return out;
    };
    if(ab.apenasCripto){
      const cr=pickCriptoLive();
      if(cr.length<2)return {nome:'Amostra insuficiente',confianca:null,motivo:'Bolsas e futuros fechados; dados de Cripto 24/7 insuficientes no momento.',divergencias:[],entries:cr,baseAbertos:'Cripto 24/7',apenasCripto:true};
      const media=cr.reduce((a,x)=>a+x.change,0)/cr.length;
      const posC=cr.filter(x=>x.change>0).length/cr.length;
      let nome='Lateralização em Cripto 24/7';
      if(media>=0.8&&posC>=0.66)nome='Viés comprador em Cripto 24/7';
      else if(media<=-0.8&&posC<=0.34)nome='Pressão vendedora em Cripto 24/7';
      else if(cr.reduce((a,x)=>a+Math.abs(x.change),0)/cr.length>3.0)nome='Alta volatilidade em Cripto 24/7';
      return {nome,confianca:null,motivo:'Leitura baseada exclusivamente em Cripto 24/7 (único mercado aberto agora). Bolsas e futuros fechados não são usados para projetar abertura.',divergencias:[],entries:cr,baseAbertos:'Cripto 24/7',apenasCripto:true};
    }
    if (!p || !p.mercados || !Array.isArray(p.mercados.grupos)) return {nome:'Sem leitura validada',confianca:null,motivo:'Fonte pública ainda sem snapshot verificável.',divergencias:[],entries:[],baseAbertos:ab.abertos.join(', '),apenasCripto:false};
    const entries=rawEntries.filter(x=>{
      if(rxCripto.test(x.name))return true;
      if(rxFut.test(x.name))return ab.futurosAberto||ab.usAberto;
      if(rxBr.test(x.name))return ab.b3Aberto;
      if(x.grupo==='ADRs'||rxUsCash.test(x.name))return ab.usAberto;
      return ab.usAberto||ab.b3Aberto;
    });
    const relevant=entries.filter(x=>!/ouro/i.test(x.name));
    const minReq=(!ab.b3Aberto&&!ab.usAberto&&ab.futurosAberto)?3:6;
    if(relevant.length<minReq)return {nome:'Amostra insuficiente',confianca:null,motivo:'Amostra insuficiente nos mercados abertos agora ('+ab.abertos.join(', ')+').',divergencias:[],entries,baseAbertos:ab.abertos.join(', '),apenasCripto:false};
    const pos=relevant.filter(x=>x.change>0).length/relevant.length;
    const magnitude=relevant.reduce((a,x)=>a+Math.abs(x.change),0)/relevant.length;
    const find=re=>entries.find(x=>re.test(x.name))?.change;
    const ewz=ab.usAberto?find(/EWZ/i):null,dxy=ab.usAberto||ab.futurosAberto?find(/^DXY$/i):null,dolar=ab.b3Aberto?find(/USD\/BRL/i):null,petroleo=(ab.usAberto||ab.futurosAberto)?find(/Brent|WTI/i):null,pbr=ab.usAberto?find(/^PBR$/i):null,sp=find(/S&P/i),nq=find(/Nasdaq/i);
    let nome='Lateralização / Consolidação';
    if(number(dxy)&&number(ewz)&&dxy>0.4&&ewz< -0.6)nome='Aversão ao Risco';
    else if(magnitude>2.2&&pos>0.35&&pos<0.65)nome='Alta Volatilidade';
    else if(pos>=0.67)nome='Viés Comprador';
    else if(pos<=0.33)nome='Viés Vendedor';

    const confianca=null; // Não atribuir confiança percentual sem validação estatística.
    const divergencias=[];
    if(number(petroleo)&&number(pbr)&&Math.sign(petroleo)!==Math.sign(pbr)&&Math.abs(petroleo-pbr)>0.8)
      divergencias.push('Petróleo '+format(petroleo)+'% × ADR Petrobras '+format(pbr)+'% — desacoplamento, sem inferir causa.');
    if(number(dxy)&&number(dolar)&&Math.sign(dxy)!==Math.sign(dolar)&&Math.abs(dxy-dolar)>0.5)
      divergencias.push('DXY '+format(dxy)+'% × USD/BRL '+format(dolar)+'% — direções divergentes.');
    if(number(sp)&&number(nq)&&Math.sign(sp)!==Math.sign(nq)&&Math.abs(sp-nq)>0.6)
      divergencias.push('S&P 500 '+format(sp)+'% × Nasdaq '+format(nq)+'% — forças relativas diferentes.');
    return {nome,confianca,motivo:'Leitura restrita aos mercados abertos agora ('+ab.abertos.join(', ')+'); não usa fechamento anterior para projetar abertura.',divergencias,entries,baseAbertos:ab.abertos.join(', '),apenasCripto:false};
  }
  function timeline() {
    const out=state.eventos;
    const latest=Array.isArray(out?.eventos)?out.eventos:[];
    const c=w.DiarioSessoes?.context(),stored=state.memoria&&state.memoria.anchorDate===c?.anchorDate?state.memoria.eventos||[]:[];
    const map=new Map();for(const e of [...stored,...latest])if(e?.id)map.set(e.id,e);
    return [...map.values()].sort((a,b)=>String(b.ultimaAtualizacao).localeCompare(String(a.ultimaAtualizacao)));
  }
  function relacionados() {
    const ativos=new Set(meusAtivos());
    return timeline().filter(e=>e&&Array.isArray(e.tickers)&&e.tickers.some(t=>ativos.has(t)));
  }
  /* v852: manchete em inglês aparece traduzida (mesma tradução da aba Notícias, guardada no aparelho). */
  const tentou=new Set();
  function tit(e){const t=String(e?.titulo||'');try{if(typeof MK_TRADUCOES!=='undefined'&&MK_TRADUCOES.has(t))return MK_TRADUCOES.get(t)}catch(_){}return t}
  async function traduzirTitulos(eventos,depois){
   try{if(typeof mkTraduzLote!=='function'||typeof mkTituloIngles!=='function')return;
    const itens=eventos.map(e=>({t:String(e.titulo||''),a:String((e.fontes||[]).at(-1)?.nome||'')})).filter(n=>n.t&&!tentou.has(n.t)&&mkTituloIngles(n));
    if(!itens.length)return;itens.forEach(n=>tentou.add(n.t));
    await mkTraduzLote(itens);depois&&depois();
   }catch(_){}
  }
  function rowsEvent(events,limit=5) {
    if(!events.length)return '<p class="mut sm">Nenhum acontecimento confirmado nas fontes atualmente carregadas.</p>';
    /* v833: notícia importante já vem com o estudo aberto; as demais ficam numa linha, sem botões. */
    return events.slice(0,limit).map(e=>{
      const first=(e.fontes||[]).at(-1);
      const source=first&&/^https:\/\//.test(first.url) ? '<a href="'+escape(first.url)+'" target="_blank" rel="noopener noreferrer">'+escape(first.nome||'Fonte')+'</a>' : escape(first?.nome||'Fonte indisponível');
      const imp=importante(e);
      return '<div class="i833-row'+(imp?' imp':'')+'">'+(imp?tag(oficial(e)?'fato':'publicada'):'')+sentTag(e)+'<b>'+escape(tit(e))+'</b>'+
        '<div class="mut sm">'+when(e.ultimaAtualizacao)+' · '+source+((e.quantidadeFontes||e.fontes?.length||0)>1?' · '+(e.quantidadeFontes||e.fontes.length)+' fontes':'')+'</div>'+
        (imp?estudo(e):'')+'</div>';
    }).join('');
  }
  function transmissao(e) {
    const titulo=String(e?.titulo||'').toLowerCase();
    const tema=String(e?.tema||'');
    const cpiNaoEua=/\b(austr[aá]li\w*|nova zel[aâ]ndi\w*|new zealand|reino unido|\buk\b|brit[aâ]nic\w*|jap[aã]o|japan|canad[aá]|canadian|su[ií][cç]a|swiss|zona do euro|eurozone|alemanha|fran[cç]a|it[aá]lia|[ií]ndia|turquia|argentina|m[eé]xico|coreia|korea)\b/i.test(titulo)&&!/\b(eua|\busa?\b|fed\b|fomc|powell|treasur|brasil|ipca|copom|selic)\b/i.test(titulo);
    if(tema==='petroleo'||/\b(petr[oó]leo|brent|wti|opep|opec|petrobras|petr4|barril|crude)\b/i.test(titulo))
      return 'Oscilações do barril impactam diretamente geração de caixa, margens e dividendos de PETR4 e petroleiras, além de influenciar a inflação de combustíveis e o peso de energia no Ibovespa (WIN).';
    if(tema==='minerio'||/\b(min[eé]rio|iron ore|vale3|\bvale\b|sider[uú]rg|a[cç]o\b|dalian)\b/i.test(titulo))
      return 'Demanda chinesa e preço do minério ditam a receita de VALE3 e as margens das siderúrgicas (GGBR4, CSNA3), com reflexo direto no peso de commodities do Ibovespa (WIN).';
    if(!cpiNaoEua&&/\b(fed\b|fomc|powell|payroll|treasur|wall street|s&p|nasdaq|\bcpi\b.*(eua|us\b|american))/i.test(titulo))
      return 'Redefine os juros dos Treasuries e a força do dólar global (DXY): juros americanos mais altos drenam liquidez de emergentes (pressionando WIN e puxando WDO); alívio nos EUA favorece ativos de risco.';
    if(/\b(juros futuros|curva de juros|curva di|\bdi1?\b|selic|copom|ipca|infla[cç][aã]o|taxas)\b/i.test(titulo))
      return 'Altera a precificação da curva de juros (DI): taxas mais altas encarecem o crédito e pressionam varejo, construção e múltiplos da bolsa (WIN), enquanto influenciam o diferencial de juros e o dólar (WDO).';
    if(/\b(d[oó]lar|c[aâ]mbio|usd\/?brl|real brasileiro)\b/i.test(titulo))
      /* v1805: o texto segue a direção do título (antes "Dólar sobe" vinha com a explicação do dólar em queda). */
      return /\b(sobe|subiu|sobem|alta|avan[cç]a|dispara|forte|valoriza|rises?|climbs?|jumps?)\b/i.test(titulo)&&!/\b(cai|caiu|queda|recua|recuou|perde|fraco|desvaloriza|falls?|drops?|slips?)\b/i.test(titulo)
        ? 'Mexe no custo de importação, na inflação implícita e na receita em reais das exportadoras (SUZB3, VALE3, frigoríficos); dólar em alta tende a pressionar a curva DI e pesar no Ibovespa (WIN).'
        : /\b(cai|caiu|queda|recua|recuou|perde|fraco|desvaloriza|falls?|drops?|slips?)\b/i.test(titulo)
          ? 'Mexe no custo de importação, na inflação implícita e na receita em reais das exportadoras (SUZB3, VALE3, frigoríficos); dólar em queda tende a aliviar a curva DI e dar fôlego ao Ibovespa (WIN).'
          : 'Mexe no custo de importação, na inflação implícita e na receita em reais das exportadoras (SUZB3, VALE3, frigoríficos); dólar em alta pressiona a curva DI e o Ibovespa (WIN), dólar em queda alivia.';
    if(/\b(trabuco|banco|bancos|bradesco|ita[uú]|santander|btg|cr[eé]dito|inadimpl[eê]ncia|bbas3|itub4|bbdc4)\b/i.test(titulo))
      return 'Impacta expectativas sobre spreads, inadimplência, margem financeira e custo de capital do setor bancário (ITUB4, BBDC4, BBAS3), que tem alto peso no Ibovespa (WIN) e na curva de juros.';
    if(/\b(fiscal|or[cç]amento|d[ií]vida p[uú]blica|arcabou[cç]o|governo|tribut|imposto|fazenda|bc\b|banco central)\b/i.test(titulo))
      return 'Mexe no prêmio de risco soberano: maior disciplina fiscal tende a fechar a curva de juros (DI), enfraquecer o dólar (WDO) e destravar fluxo para a bolsa; ruído fiscal produz o movimento oposto.';
    if(/\b(bitcoin|cripto|crypto|ethereum|\bbtc\b|\beth\b|token|blockchain)\b/i.test(titulo))
      return 'Funciona como termômetro de liquidez e apetite a risco global 24/7; movimentos fortes em cripto costumam antecipar o humor de risco para tecnologia e bolsas.';
    if(/\b(hong kong|european|europa|china|chines|asia|[aá]sia|jap[aã]o|londres|treasury chief|global|internacional)\b/i.test(titulo))
      return 'Sinaliza apetite a risco e direção do fluxo de capital internacional entre regiões, influenciando bolsas globais, dólar (DXY) e o fluxo estrangeiro para emergentes como a B3.';
    if(/\b(dispara|despenca|sobe|cai|alta|queda|destaques|ibovespa|balan[cç]o|lucro|receita|dividendo|provento|ipo|fus[aã]o|aquisi[cç][aã]o|[a-z]{4}\d{1,2})\b/i.test(titulo))
      return 'Reprecifica expectativas de lucro, margens e fluxo comprador/vendedor nos ativos citados, podendo gerar rotação setorial e puxar pares correlacionados ao longo do pregão.';
    return 'Pode alterar expectativas de fluxo, juros e precificação de risco no mercado; acompanhe a reação de preço e volume nos ativos relacionados para confirmar o impacto.';
  }

  /* v833: ligação notícia → ativo com o motivo, em linguagem simples. Regras fixas (sem IA, sem custo). */
  const LIGA=[
    [/min[eé]rio|iron ore|vale\b|vale3|vale s\.?a/i,'VALE3','A Vale vive da venda de minério de ferro: preço e demanda do minério mexem direto no resultado dela.'],
    [/petr[oó]leo|brent|wti|\bopep|\bopec|petrobras|petr4|\boil\b|crude/i,'PETR4','A Petrobras vende petróleo e derivados: o preço do barril e decisões da empresa mudam receita e dividendos.'],
    [/sider|a[cç]o\b|steel|gerdau/i,'GGBR4','Gerdau é siderúrgica: preço do aço, minério e tarifas de importação afetam a margem.'],
    [/selic|copom|juros futuros|\bdi\b|ipca|infla[cç][aã]o brasileira/i,'ITUB4','Bancos e varejo reagem a juros: Selic e inflação mudam crédito, inadimplência e custo de capital.'],
    [/d[oó]lar|c[aâ]mbio|usd\/?brl|real brasileiro/i,'SUZB3','Suzano exporta celulose em dólar: câmbio mais alto aumenta a receita em reais.'],
    [/\bfed\b|\bfomc\b|powell|warsh|treasur|payroll|\b(?:us|eua)\s+cpi\b|\bcpi\s+(?:dos\s+eua|eua|americano)\b/i,'WIN','Juros americanos mexem no dólar global e no apetite por emergentes, e isso chega ao índice futuro (WIN) e ao dólar (WDO).'],
    [/banco do brasil|bbas3/i,'BBAS3','Notícia sobre o Banco do Brasil afeta diretamente a ação.'],
    [/ita[uú]|itub4/i,'ITUB4','Notícia sobre o Itaú afeta diretamente a ação.'],
    [/eletrobras|elet3/i,'ELET3','Notícia sobre a Eletrobras afeta diretamente a ação.'],
    [/ambev|abev3/i,'ABEV3','Notícia sobre a Ambev afeta diretamente a ação.'],
    [/\bweg\b|wege3/i,'WEGE3','Notícia sobre a WEG afeta diretamente a ação.'],
    [/bitcoin|cripto|crypto|\bbtc\b|ether/i,'BTC','Cripto costuma andar junto com o apetite a risco: queda forte em cripto sinaliza aversão a risco.']
  ];
  /* v852: "cita diretamente" só quando o título cita o ativo; índice, dólar e DI aparecem como hipótese explicada. */
  const HIP={
    WIN:{geopolitica:'Hipótese: tensão geopolítica costuma aumentar a aversão a risco; emergentes e o índice futuro (WIN) tendem a sofrer.',
      petroleo:'Hipótese: o petróleo pesa no Ibovespa via Petrobras, que tem grande peso no índice futuro (WIN).',
      minerio:'Hipótese: o minério pesa no Ibovespa via Vale, que tem grande peso no índice futuro (WIN).',
      politica_economica:'Hipótese: notícia macro mexe nas expectativas de juros e de risco; o efeito no índice futuro (WIN) é indireto, não garantido.'},
    WDO:{geopolitica:'Hipótese: em momentos de tensão o investidor busca dólar, o que pressiona o dólar futuro (WDO) para cima.',
      _:'Hipótese: juros e inflação mudam o diferencial de juros entre Brasil e EUA, o que mexe no dólar futuro (WDO).'},
    DI:{_:'Hipótese: Copom e inflação mudam as apostas para a Selic, o que move a curva de juros futuros (DI).'}
  };
  function ligar(e) {
    const txt=String(e?.titulo||'')+' '+String(e?.tema||''),out=[],vistos=new Set();
    /* v1805: notícia de ouro/prata que cita o dólar não é notícia da Suzano. */
    const metal=/\b(ouro|gold|prata|silver)\b/i.test(String(e?.titulo||''));
    for(const [re,tk,porque] of LIGA)if(re.test(txt)&&!vistos.has(tk)&&!(metal&&tk==='SUZB3')){vistos.add(tk);out.push({tk,porque,tipo:'regra'});}
    const rel=e?.relacoes,diretos=new Set(rel?.diretos||(e?.tickers||[]).filter(t=>!['WIN','WDO','DI'].includes(t)));
    for(const tk of (e?.tickers||[])){if(vistos.has(tk))continue;vistos.add(tk);
      if(diretos.has(tk)){out.push({tk,porque:'O título cita '+tk+' diretamente.',tipo:'direto'});continue}
      const h=HIP[tk];if(h)out.push({tk,porque:h[e?.tema]||h._||h.politica_economica,tipo:'hipotese'});}
    return out.slice(0,3);
  }
  /* v838: tom da notícia para o ativo (positiva · negativa · neutra), por regras fixas em PT e EN, sem IA. */
  const SENT_POS=/\b(alta|sobe|subiu|dispara|disparou|avan[cç]a|recorde|lucro (cresce|sobe|recorde)|supera|acima do esperado|eleva|aumenta (dividendo|produ)|aprova|compra de a[cç][oõ]es|recompra|upgrade|rally|surge|soar|beat|beats|raises|record)\b/i;
  const SENT_NEG=/\b(queda|cai|caiu|despenca|desaba|recua|recuou|preju[ií]zo|abaixo do esperado|rebaixa|corta|reduz|suspende|multa|investiga[cç][aã]o|greve|acidente|rompimento|downgrade|plunge|falls|drops|miss|misses|cuts|probe|lawsuit|recall)\b/i;
  /* v1805: "dólar sobe", "juros sobem", "inflação acelera" não são boa notícia por si: depende do ativo (Neutra). */
  const SENT_MACRO=/\b(d[oó]lar|c[aâ]mbio|juros|treasur\w*|yields?|infla[cç][aã]o|dxy|dollar|rates?)\b/i;
  function sentimento(e) {
    const t=String(e?.titulo||'');
    if(SENT_MACRO.test(t))return 'neu';
    const p=SENT_POS.test(t),n=SENT_NEG.test(t);
    return p&&!n?'pos':n&&!p?'neg':'neu';
  }
  const SENT_TXT={pos:'Positiva',neg:'Negativa',neu:'Neutra'};
  const sentTag=e=>{const k=sentimento(e);return '<span class="i838-sent i838-'+k+'">'+SENT_TXT[k]+'</span> ';};
  /* v838: a notícia toca um ativo seu (lista de olho, posição aberta ou carteira)? */
  function minha(e) {
    const meus=new Set(meusAtivos());if(!meus.size)return false;
    return (e?.tickers||[]).some(t=>meus.has(t))||ligar(e).some(l=>meus.has(l.tk));
  }
  /* Só o que importa recebe estudo automático: prioridade alta, fato oficial (CVM/B3/BC/Fed) ou média ligada a um ativo. */
  function importante(e) { return !!e&&(e.prioridade==='alta'||oficial(e)||(e.prioridade==='media'&&ligar(e).some(l=>l.tipo!=='hipotese'))); }
  function estudo(e) {
    const lig=ligar(e);
    const chips=lig.length?'<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">'+lig.map(l=>'<button type="button" class="btn s" data-intel-ticker="'+escape(l.tk)+'" style="min-height:28px;padding:3px 9px;font-size:11.5px">'+escape(l.tk)+'</button>').join('')+'</div>':'';
    const detalhes=lig.length?'<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--gold,var(--gf-amb-tx,#C9A66B));font-weight:600">Ver impacto nos ativos ('+lig.length+') e laboratório</summary>'+
      '<ul class="i833-lig" style="margin-top:6px">'+lig.map(l=>'<li'+(l.tipo==='hipotese'?' class="i852-hip"':'')+'><b>'+escape(l.tk)+'</b> <span>'+escape(l.porque)+'</span></li>').join('')+'</ul>'+
      '<button type="button" class="i833-lab" data-intel-study="'+escape(e.id)+'">Abrir no laboratório</button></details>'
      :'<button type="button" class="i833-lab" style="margin-top:6px" data-intel-study="'+escape(e.id)+'">Abrir no laboratório</button>';
    /* v1263: o motivo específico do seu ativo vem antes do texto geral; texto repetido na mesma lista não aparece de novo. */
    const meus=new Set(meusAtivos()),meu=lig.find(l=>meus.has(l.tk)&&l.tipo!=='hipotese');
    const pq=meu?meu.tk+': '+meu.porque.replace(/\.$/,''):transmissao(e).replace(/\.$/,'');
    const vistos=estudo.vistos;const repetido=vistos&&vistos.has(pq);if(vistos)vistos.add(pq);
    return '<div class="i833-estudo">'+(repetido?'':'<div class="sm" style="line-height:1.5"><b>Por que importa:</b> '+escape(pq)+'.</div>')+chips+detalhes+'</div>';
  }
  /* v1263: no Início, o geral já está na mesa ("Mais importantes agora"); aqui ficam só notícias dos SEUS ativos.
     Sem nenhuma, o bloco some. */
  function fatosHtml() {
    const lista=timeline().filter(minha).slice(0,5);
    if(!lista.length)return '';
    estudo.vistos=new Set();
    try{return '<header><h2>Notícias dos seus ativos</h2><span class="ui-badge">'+lista.length+' de '+timeline().length+' notícias</span></header>'+
      lista.map(e=>'<article class="i833-fato">'+tag(oficial(e)?'fato':'publicada')+sentTag(e)+(minha(e)?'<span class="i838-meu">Seu ativo</span> ':'')+'<b>'+escape(tit(e))+'</b><div class="mut sm">'+when(e.ultimaAtualizacao)+' · '+escape((e.fontes||[]).at(-1)?.nome||'Fonte')+'</div>'+estudo(e)+'</article>').join('');}finally{estudo.vistos=null;}
  }
  function analogiaHtml() {
    const a=state.analogia;
    if(!a||!a.hoje)return '';
    const nomes={spx:'S&P 500',ndx:'Nasdaq',ibov:'Ibovespa',ouro:'Ouro',btc:'Bitcoin',petroleo:'Petróleo'};
    const pct=v=>v==null?'—':(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    const cor=v=>v==null?'':v>=0?' class="ui-g"':' class="ui-r"';
    const hoje=Object.entries(a.hoje).map(([k,v])=>'<span>'+escape(nomes[k]||k)+' <b'+cor(v)+'>'+pct(v)+'</b></span>').join('');
    const u=a.ultima;
    return '<header><h2>'+escape(a.titulo||'Movimento do dia')+'</h2><span class="ui-badge">'+escape(a.padrao||'')+'</span></header>'+
      '<div class="i833-hoje">'+hoje+'</div>'+
      (u?'<p class="sm"><b>Última vez parecida: '+escape(new Date(u.data+'T12:00:00Z').toLocaleDateString('pt-BR'))+'</b> ('+escape(u.diasAtras)+' pregões atrás). '+
        'Naquele dia: '+Object.entries(u.dia||{}).map(([k,v])=>escape(nomes[k]||k)+' '+pct(v)).join(' · ')+'.</p>'+
        '<p class="sm">Nos 5 pregões seguintes: S&amp;P '+pct(u.depois5?.spx)+' · Ibovespa '+pct(u.depois5?.ibov)+'. '+escape(a.vezes||0)+' dia(s) parecido(s) desde '+escape(a.desde||'')+'.</p>'
        :'<p class="mut sm">Nenhum dia parecido nos últimos anos de histórico.</p>')+
      '<p class="mut sm">Comparação direcional sobre o histórico diário.</p>';
  }

  /* v886/v888: Paridade de ADRs (cesta de ADRs + USD/BRL) comparada ao fechamento B3 real, com PETR4 e WIN teórico. */
  const ADR_REGRAS=[
    {s:'PBR',tk:'PETR4',on:'PETR3',razao:2,peso:12.0},
    {s:'VALE',tk:'VALE3',razao:1,peso:11.5},
    {s:'ITUB',tk:'ITUB4',razao:1,peso:7.5},
    {s:'BBD',tk:'BBDC4',razao:1,peso:3.5},
    {s:'ABEV',tk:'ABEV3',razao:1,peso:2.8},
    {s:'GGB',tk:'GGBR4',razao:1,peso:1.3}
  ];
  function cotacaoApp(tk){
    const k=String(tk||'').toUpperCase();
    if(w.DiarioMarketData?.has(k))return w.DiarioMarketData.get(k);
    try{
      if(typeof CQ!=='undefined'&&CQ){
        const p=CQ.pf&&CQ.pf[k];
        if(p&&Number(p.px)>0)return {px:Number(p.px),d1:p.d1==null||p.d1===''?null:Number(p.d1),fonte:'B3'};
        for(const g of Object.values(CQ.d||{})){
          for(const r of (g?.itens||[])){
            const sym=String(r?.ticker||r?.c||r?.s||'').toUpperCase().replace(/^.*:/,'');
            if(sym===k&&Number(r?.px)>0)return {px:Number(r.px),d1:r.d1==null||r.d1===''?null:Number(r.d1),fonte:'Mercado'};
          }
        }
      }
    }catch(_){}
    try{
      if(typeof LV!=='undefined'&&LV?.px&&LV.px[k]?.ult>0)return {px:Number(LV.px[k].ult),d1:null,fonte:'B3'};
    }catch(_){}
    try{
      const av=w.DiarioAnalisesPlus?.avaliarAtivo?.(k);
      if(av&&Number(av.preco)>0)return {px:Number(av.preco),d1:null,fonte:'B3'};
    }catch(_){}
    return null;
  }
  function paridadeAdrsHtml(){
    const m=state.mercado;if(!m||!Array.isArray(m.adrs)||!m.adrs.length)return '';
    const itens=(m.mercados?.grupos||[]).flatMap(g=>g.itens||[]);
    const fxApp=cotacaoApp('USDBRL');
    const fxObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('BRL=X'):itens.find(i=>/USD\/?BRL/i.test(String(i.n||'')));
    const ewzObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('EWZ'):itens.find(i=>/^EWZ\b/i.test(String(i.n||'')));
    const fx=Number(fxApp?.px||fxObj?.px),fxRaw=fxApp?.d1!=null&&Number.isFinite(fxApp.d1)?fxApp.d1:fxObj?.d1;
    if(!Number.isFinite(fx)||fx<=0)return '';
    const fxPct=fxRaw!=null&&fxRaw!==''&&Number.isFinite(Number(fxRaw))?Number(fxRaw):null;
    const pct=v=>(v>=0?'+':'')+v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    const brl=v=>'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
    const ibovRef=cotacaoApp('IBOV');
    const winRef=cotacaoApp('WIN')||cotacaoApp('WINFUT')||cotacaoApp('WIN1!');
    let somaPond=0,somaPeso=0,comB3=0;
    const linhas=[];
    for(const reg of ADR_REGRAS){
      const a=m.adrs.find(x=>String(x.s||'').toUpperCase()===reg.s);
      if(!a||!Number.isFinite(Number(a.px))||Number(a.px)<=0)continue;
      const pxUsd=Number(a.px),chpUsd=a.chp!=null&&a.chp!==''&&Number.isFinite(Number(a.chp))?Number(a.chp):null;
      const teoricoBase=(pxUsd/reg.razao)*fx;
      const b3Ref=cotacaoApp(reg.tk);
      const fechB3=b3Ref&&b3Ref.px>0?b3Ref.px:null;
      let teorico=teoricoBase,gapPct=null;
      if(reg.on){
        const onRef=cotacaoApp(reg.on);
        if(fechB3&&onRef&&onRef.px>0){
          teorico=teoricoBase*(fechB3/onRef.px);
          gapPct=((teoricoBase/onRef.px)-1)*100;
        }
      }
      if(gapPct==null)gapPct=fechB3?((teorico/fechB3)-1)*100:chpUsd!==null&&fxPct!==null?((1+chpUsd/100)*(1+fxPct/100)-1)*100:null;
      if(!Number.isFinite(gapPct))continue;
      if(fechB3)comB3++;
      somaPond+=gapPct*reg.peso;somaPeso+=reg.peso;
      linhas.push({tk:reg.tk,adr:reg.s,razao:reg.razao,pxUsd,fechB3,teorico,gapPct});
    }
    if(!linhas.length)return '';
    const ibovVar=somaPeso>0?somaPond/somaPeso:0;
    const ibovPts=ibovRef&&ibovRef.px>0?Math.round(ibovRef.px*(1+ibovVar/100)):null;
    const winPts=winRef&&winRef.px>0?Math.round((winRef.px*(1+ibovVar/100))/5)*5:null;
    const ewzBrl=ewzObj&&ewzObj.d1!=null&&ewzObj.d1!==''&&fxPct!==null&&Number.isFinite(Number(ewzObj.d1))?((1+Number(ewzObj.d1)/100)*(1+fxPct/100)-1)*100:null;
    const cor=v=>v>0.15?'ui-g':v<-0.15?'ui-r':'';
    const trs=linhas.map(l=>'<tr><td style="padding:4px 6px"><b>'+l.tk+'</b> <span class="mut">('+l.adr+(l.razao>1?' ÷'+l.razao:'')+')</span></td><td style="padding:4px 6px;text-align:right">'+(l.fechB3?brl(l.fechB3):'—')+'</td><td style="padding:4px 6px;text-align:right"><b>'+brl(l.teorico)+'</b></td><td style="padding:4px 6px;text-align:right"><b class="'+cor(l.gapPct)+'">'+pct(l.gapPct)+'</b></td></tr>').join('');
    return '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.24);background:rgba(201,166,107,.05)">'+
      '<p class="sm" style="margin:0"><b>Ibovespa teórico (Cesta de ADRs):</b> '+(ibovPts?'<b>'+ibovPts.toLocaleString('pt-BR')+' pts</b> ':'')+'<b class="'+cor(ibovVar)+'">'+pct(ibovVar)+'</b>'+
      (winPts?' · <b>WIN teórico:</b> <b>'+winPts.toLocaleString('pt-BR')+' pts</b>':'')+
      (ewzBrl!=null?' · <b>EWZ em R$:</b> <b class="'+cor(ewzBrl)+'">'+pct(ewzBrl)+'</b>':'')+
      ' · Dólar: <b>'+brl(fx)+'</b></p>'+
      '<details style="margin-top:6px"><summary class="sm" style="cursor:pointer;color:var(--accent,var(--gf-amb-tx,#C9A66B))">Ver preço teórico das ações (Paridade de ADRs · '+linhas.length+' ativos)</summary>'+
      '<div style="overflow-x:auto;margin-top:6px"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="border-bottom:1px solid rgba(255,255,255,.1)"><th style="text-align:left;padding:4px 6px">Ação (ADR)</th><th style="text-align:right;padding:4px 6px">Fech. B3</th><th style="text-align:right;padding:4px 6px">Teórico</th><th style="text-align:right;padding:4px 6px">Gap</th></tr></thead><tbody>'+trs+'</tbody></table></div>'+
      '<p class="mut sm" style="margin:6px 0 0">Cálculo: <b>(ADR em US$ ÷ equivalência) × USD/BRL</b> vs fechamento B3 ('+(comB3?'fechamento oficial':'variação ADR+dólar')+'). PETR4 ajustada pelo spread PETR4/PETR3 sobre PBR.</p></details></div>';
  }
  /* v1805: o % de hoje dos pares vem da mesma leitura do ticker (DiarioMarketData), nunca do candle diário do servidor,
     que chegava com o fechamento de ontem. Sem as duas cotações vivas o par não aparece; a regra de "quebrou" é a do servidor. */
  const PAR_ATIVOS={'petr-oleo':['PETR4','CL=F'],'vale-minerio':['VALE3','TIO=F'],'ibov-ewz':['^BVSP','EWZ'],'dolar-dxy':['BRL=X','DX-Y.NYB']};
  function paresVivos(pares){
    const md=w.DiarioMarketData;
    return (Array.isArray(pares)?pares:[]).map(p=>{
      const ks=p&&PAR_ATIVOS[p.id];if(!ks||!md)return null;
      const qa=md.get(ks[0]),qb=md.get(ks[1]);
      const da=qa&&qa.d1!=null&&Number.isFinite(Number(qa.d1))?Number(qa.d1):null,db=qb&&qb.d1!=null&&Number.isFinite(Number(qb.d1))?Number(qb.d1):null;
      if(da==null||db==null)return null;
      const c=Number(p.correlacao60);
      const quebrou=Number.isFinite(c)&&c>=.3&&Math.abs(da)>=1&&Math.abs(db)>=1&&Math.sign(da)!==Math.sign(db);
      return {...p,hojeA:Math.round(da*100)/100,hojeB:Math.round(db*100)/100,quebrou};
    }).filter(Boolean);
  }
  /* v835: sinais entre mercados — expectativa de abertura do Ibovespa (B3) e pares que se separaram hoje. */
  function sinaisHtml() {
    const x=state.extras;
    const pct=v=>v==null?'—':(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    const c=w.DiarioSessoes?.context(),b3=c?.b3?.state||w.DiarioSessoes?.session('B3')?.state;
    const gapTitulo=c?.mode==='cripto_macro'||c?.mode==='b3_fechada'?'Expectativa de abertura da B3 na próxima sessão':'Expectativa de abertura do Ibovespa (B3)';
    const paridade=b3!=='regular'?paridadeAdrsHtml():'';
    const gap=(x?.gap||paridade)&&b3!=='regular'?'<div class="i835-bloco"><b>'+gapTitulo+'</b>'+(x?.gap?'<p class="sm">'+escape(x.gap.texto)+'</p>':'')+paridade+'</div>':'';
    const q=paresVivos(x?.pares).filter(p=>p.quebrou);
    const pares=q.length?'<div class="i835-bloco"><b>Correlação quebrada hoje</b>'+q.map(p=>'<p class="sm"><b>'+escape(p.a)+' '+pct(p.hojeA)+'</b> × <b>'+escape(p.b)+' '+pct(p.hojeB)+'</b> — costumam andar juntos (correlação de 60 dias '+escape(String(p.correlacao60).replace('.',','))+'). '+escape(p.porque)+'</p>').join('')+'</div>':'';
    if(!gap&&!pares)return '';
    return '<header><h2>Sinais entre mercados</h2><span class="ui-badge">Referência externa</span></header>'+gap+pares+'<p class="mut sm">Leitura automática de dados públicos; não é recomendação.</p>';
  }
  function chaveEvento(t){return String(t||'').toLowerCase().replace(/\(.*?\)/g,'').replace(/\b(nov|dez|jan|fev|mar|abr|mai|jun|jul|ago|set|out)\.?\s*\d{4}\b/g,'').replace(/[^a-z0-9à-ú ]/g,' ').replace(/\s+/g,' ').trim().slice(0,80);}
  /* v835: eventos fortes da semana com a reação do Ibovespa nas vezes anteriores (o histórico cresce a cada dia). */
  function reacoesHtml() {
    let ag=null;try{ag=JSON.parse(localStorage.getItem('diario-agenda')||'null');}catch(_){}
    const v=ag&&(ag.v||ag),evs=[];[0,1].forEach(k=>{const e=v&&v[k]&&v[k].eventos;if(Array.isArray(e))evs.push(...e);});
    const agora=Date.now(),rx=state.extras?.reacoes||{};
    const prox=evs.filter(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&Date.parse(e.em)>agora-36e5).sort((a,b)=>Date.parse(a.em)-Date.parse(b.em)).slice(0,6);
    if(!prox.length)return '';
    const pct=v=>(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    /* v1805: o número é a variação do Ibovespa no DIA do evento. Eventos que saem no mesmo dia (Payroll e
       desemprego, JOLTS e ISM) têm o mesmo histórico: viram uma linha só, em vez de parecer um número por evento. */
    const grupos=[];
    prox.forEach(e=>{
      const h=rx[chaveEvento(e.t)]||[],k=h.length?h.slice(0,6).map(x=>x.data+':'+x.ibov).join('|'):'';
      const dia=new Date(Date.parse(e.em)).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const g=k&&grupos.find(x=>x.k===k&&x.dia===dia);
      if(g){if(!g.nomes.includes(e.t))g.nomes.push(e.t);}else grupos.push({k,dia,e,h,nomes:[e.t]});
    });
    return '<div class="i835-bloco"><b>Como o Ibovespa reagiu nas vezes anteriores</b>'+grupos.map(({e,h,nomes})=>{
      return '<p class="sm"><span class="n">'+escape(new Date(Date.parse(e.em)).toLocaleString('pt-BR',{weekday:'short',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}))+'</span> · '+escape(nomes.join(' + '))+' — '+
        (h.length?h.slice(0,6).map(x=>'<b class="'+(x.ibov>=0?'ui-g':'ui-r')+'"'+(x.data?' title="'+escape(String(x.data).split('-').reverse().join('/'))+'"':'')+'>'+pct(x.ibov)+'</b>').join(' '):'<span class="mut">histórico começa a ser gravado a partir deste evento</span>')+'</p>';
    }).join('')+'<p class="mut sm">Variação do Ibovespa no dia de cada divulgação anterior (a mais recente primeiro). Eventos do mesmo dia dividem o mesmo número.</p></div>';
  }
  /* v835: por que o ativo mexeu — notícias ligadas, motivo do setor e o par de referência. */
  function porQue(tk) {
    tk=String(tk||'').toUpperCase();if(!tk)return '';
    const evs=timeline().filter(e=>ligar(e).some(l=>l.tk===tk)||String(e.titulo||'').toUpperCase().includes(tk)).slice(0,3);
    const regra=LIGA.find(r=>r[1]===tk);
    const par=paresVivos(state.extras?.pares).find(p=>p.a===tk);
    const pct=v=>v==null?'—':(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    if(!evs.length&&!regra&&!par)return '<p class="mut sm">Sem notícia ligada a '+escape(tk)+' nas fontes carregadas.</p>';
    return (regra?'<p class="sm"><b>O que costuma mexer:</b> '+escape(regra[2])+'</p>':'')+
      (par?'<p class="sm"><b>Hoje:</b> '+escape(par.a)+' '+pct(par.hojeA)+' × '+escape(par.b)+' '+pct(par.hojeB)+(par.quebrou?' — separou do par.':' — andando junto com o par.')+'</p>':'')+
      (evs.length?'<p class="sm"><b>Notícias ligadas:</b></p><ul class="i835-nts">'+evs.map(e=>'<li>'+escape(tit(e))+' <span class="mut">'+when(e.ultimaAtualizacao)+'</span></li>').join('')+'</ul>':'');
  }
  /* v838: pontos para amanhã — montados sozinhos no pós-mercado a partir dos registros do dia e da agenda;
     ficam no aparelho e aparecem no Início até a abertura da próxima sessão. Sem Supabase. */
  const PONTOS_KEY='dt-pontos-amanha-v1';
  function pontosDoDia(hoje, proxima) {
    if(typeof S==='undefined'||!S)return null;
    const trades=tradesTodos().filter(t=>String(t.dtx||t.dt||'').slice(0,10)===hoje);
    const pts=[];
    let saldo=null,limite=null;
    try{if(typeof dayPL==='function'&&typeof dayFech==='function')saldo=dayPL(dayFech(hoje));if(typeof limPerda==='function')limite=limPerda((S.days||{})[hoje]||{});}catch(_){}
    const pl=trades.map(t=>{try{return typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){return null;}}).filter(number);
    const ganhos=pl.filter(x=>x>0).length,perdas=pl.filter(x=>x<0).length;
    if(trades.length)pts.push('No dia: '+trades.length+' trade(s), '+ganhos+' com ganho e '+perdas+' com perda'+(number(saldo)?' · resultado '+saldo.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'')+'.');
    else pts.push('Dia sem trades registrados.');
    if(number(limite)&&limite>0&&number(saldo)&&saldo<=-0.8*limite)pts.push('O dia usou '+Math.round(-saldo/limite*100)+'% do limite de perda: amanhã comece com a mão menor.');
    let seq=0;for(let i=pl.length-1;i>=0&&pl[i]<0;i--)seq++;
    if(seq>=2)pts.push('O dia terminou com '+seq+' perdas seguidas: rever o que mudou nesses trades antes de operar.');
    const semStop=trades.filter(t=>!(Number(t.stop)>0)).length;
    if(semStop)pts.push(semStop+' trade(s) sem stop registrado: definir o stop antes da entrada.');
    const maxT=Number((S.days||{})[hoje]?.maxT);
    if(maxT>0&&trades.length>maxT)pts.push('Passou do máximo de '+maxT+' trades do dia.');
    const evs=(state.agenda?.eventos||[]).filter(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&e.em&&new Date(e.em).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===proxima)
      .slice(0,3).map(e=>new Date(e.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'})+' '+String(e.t||'').slice(0,60));
    if(evs.length)pts.push('Agenda forte em '+br(proxima)+': '+evs.join(' · ')+'.');
    return {de:hoje,para:proxima,pontos:pts.slice(0,5),em:new Date().toISOString()};
  }
  function pontosHtml() {
    const c=w.DiarioSessoes?.context();if(!c)return '';
    const fase=w.DiarioSessaoVisual?.manual?.()||c.phase,hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    let p=null;try{p=JSON.parse(localStorage.getItem(PONTOS_KEY)||'null');}catch(_){}
    if(fase==='post'&&c.mode!=='b3_fechada'&&c.b3?.nextDate){
      const novo=pontosDoDia(hoje,c.b3.nextDate);
      if(novo&&JSON.stringify(novo.pontos)!==JSON.stringify(p?.pontos)){p=novo;try{localStorage.setItem(PONTOS_KEY,JSON.stringify(p));}catch(_){}}
    }
    if(!p||!Array.isArray(p.pontos)||!p.pontos.length)return '';
    const vale=(fase==='post'&&p.de===hoje)||((fase==='pre'||c.mode==='b3_fechada')&&p.para>=hoje&&p.de<hoje);
    if(!vale)return '';
    return '<header><h2>'+(p.de===hoje?'Pontos para amanhã':'Pontos de '+escape(br(p.de))+' para hoje')+'</h2><span class="ui-badge">automático</span></header>'+
      '<ul class="i838-pontos">'+p.pontos.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul>'+
      '<p class="mut sm">Montado dos seus registros no aparelho e da agenda pública. Não é recomendação.</p>';
  }
  function cardsInicio(app) {
    const home=app.querySelector('.v829-home');if(!home)return;
    const main=home.querySelector('.v829-split>.ui-main');
    const aside=home.querySelector('.v829-split>.ui-aside');
    if(!main)return;
    /* Bloco de Mercado: Sinais/Paridade ADRs logo após EUA/ADRs (antes de Movimentos fortes) */
    const mktAnchor=main.querySelector('.v827-eua')||main.querySelector('.v4-iacard');
    let si=home.querySelector('#i835-sinais');const sh=sinaisHtml();
    if(sh){if(!si){si=document.createElement('section');si.id='i835-sinais';si.className='ui-card i833-card';(mktAnchor?mktAnchor.after(si):main.append(si));}if(si.innerHTML!==sh)si.innerHTML=sh;}else si?.remove();
    /* v1269 — Confluência nos seus ativos (carteira + futuros operados): mesmo cálculo da ficha, cache de 6 h no aparelho. */
    const CI=w.DiarioConfluenciaInicio;
    if(CI){
      let cf=home.querySelector('#i1269-conf');const ch=CI.html();
      if(ch){if(!cf){cf=document.createElement('section');cf.id='i1269-conf';cf.className='ui-card i833-card';(si||mktAnchor)?(si||mktAnchor).after(cf):main.prepend(cf);}if(cf.innerHTML!==ch)cf.innerHTML=ch;}else cf?.remove();
      CI.atualizar(()=>{if(state.route==='home'){const a=document.getElementById('app');if(a)cardsInicio(a);}});
    }
    /* Bloco de Notícias: Fatos priorizados sempre DEPOIS dos blocos de mercado/movimentos */
    const newsAnchor=main.querySelector('#v520-fa')||main.querySelector('#v519-ins')||main.querySelector('#v518-mov')||si||mktAnchor;
    let f=home.querySelector('#i833-fatos');const fh=fatosHtml();
    if(fh){if(!f){f=document.createElement('section');f.id='i833-fatos';f.className='ui-card i833-card';(newsAnchor?newsAnchor.after(f):main.append(f));}
      if(f.innerHTML!==fh)f.innerHTML=fh;
      traduzirTitulos(timeline().slice(0,40),()=>{const h=fatosHtml();if(f.isConnected&&h&&f.innerHTML!==h)f.innerHTML=h;});
    }else f?.remove();
    /* Bloco Complementar (menor prioridade): Pontos e Analogia recolhidos embaixo/lateral */
    const extraHost=aside||main;
    let po=home.querySelector('#i838-pontos');const ph=pontosHtml();
    if(ph){
      if(!po){po=document.createElement('details');po.id='i838-pontos';po.className='ui-card i833-card';extraHost.append(po);}
      const wrap='<summary style="cursor:pointer;font-weight:700;font-size:14px">Pontos de atenção da abertura <span class="mut sm" style="font-weight:400">· toque para abrir</span></summary><div style="margin-top:8px">'+ph+'</div>';
      if(po.innerHTML!==wrap)po.innerHTML=wrap;
    }else po?.remove();
    let an=home.querySelector('#i833-analogia');const ah=analogiaHtml();
    if(ah){
      if(!an){an=document.createElement('details');an.id='i833-analogia';an.className='ui-card i833-card';extraHost.append(an);}
      const wrap='<summary style="cursor:pointer;font-weight:700;font-size:14px">Analogia histórica do pregão <span class="mut sm" style="font-weight:400">· toque para abrir</span></summary><div style="margin-top:8px">'+ah+'</div>';
      if(an.innerHTML!==wrap)an.innerHTML=wrap;
    }else an?.remove();
  }
  function riscoTerminal() {
    if(typeof S==='undefined'||!S)return '<p class="mut sm">Diário não carregado para esta sessão.</p>';
    const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const trades=tradesTodos().filter(t=>String(t.dtx||t.dt||'').slice(0,10)===hoje);
    let saldo=null,limite=null;
    try {
      if(typeof dayPL==='function'&&typeof dayFech==='function')saldo=dayPL(dayFech(hoje));
      if(typeof limPerda==='function')limite=limPerda((S.days||{})[hoje]||{});
    }catch(_){}
    const fechados=trades.filter(t=>typeof isOpen==='function'?!isOpen(t):t.exit!=null);
    const resultados=fechados.slice().sort((a,b)=>String(a.dtx||a.dt).localeCompare(String(b.dtx||b.dt)))
      .map(t=>{try{return typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){return null;}})
      .filter(number);
    let losses=0;
    for(let i=resultados.length-1;i>=0&&resultados[i]<0;i--)losses++;
    const semStop=(S.trades||[]).filter(t=>{
      try{return typeof isOpen==='function'&&isOpen(t) && !(Number(t.stop)>0);}catch(_){return false;}
    });
    const avisos=[];
    if(number(limite)&&limite>0&&number(saldo)){
      if(saldo<=-limite)avisos.push('Limite diário cadastrado atingido. Não iniciar novas operações.');
      else if(saldo<=-0.8*limite)avisos.push('Consumo de 80% ou mais do limite de perda diário.');
    }
    if(losses>=3)avisos.push('Sequência de '+losses+' perdas encerradas: revisar tamanho da próxima posição.');
    if(semStop.length)avisos.push(semStop.length+' operação(ões) sinalizada(s) como aberta(s) sem stop válido.');
    const maxT=Number((S.days||{})[hoje]?.maxT);
    if(maxT>0&&trades.length>=maxT)avisos.push('Quantidade máxima de trades do dia registrada ('+maxT+').');
    return '<div class="sm">Perda/ganho do dia (registros locais): <b>'+ (number(saldo)?'R$ '+format(saldo):'indisponível')+'</b>'+
      (limite>0?' · limite de perda: R$ '+format(limite):' · limite não configurado')+
      ' · n = '+fechados.length+' trade(s) encerrado(s)</div>'+
      (avisos.length?avisos.map(x=>'<div class="warn" style="margin:5px 0">'+escape(x)+'</div>').join(''):
      '<p class="mut sm">Sem violação detectada nos registros carregados. Confirme o estado real da conta e do Profit.</p>')+
      '<p class="mut sm">Somente leitura. Não envia ordens, não modifica trades ou limites.</p>';
  }
  function contextoSessao(c) {
    if(!c)return '';
    const status=x=>({regular:'negociação regular',pre:'pré-mercado',post:'encerrado',fechado:'fechado',leilao:'leilão',desconhecido:'não verificado'}[x]||x);
    const date=x=>x?String(x).split('-').reverse().join('/'):'a confirmar';
    const names={fechamento:'fechamento',fato_relevante:'fatos relevantes',adr:'ADRs',commodities:'commodities',proxima_sessao:'próxima sessão',cripto:'cripto',macro:'macro',agenda:'agenda',ewz:'EWZ',eua:'EUA',futuros:'futuros',juros:'juros',balancos:'balanços',opcoes:'opções',urgente:'notícias urgentes',b3:'B3',cambio:'câmbio'};
    const label={pre:'Preparação da abertura',pregao:'Pregão brasileiro',pos:'Fechamento e próxima sessão',b3_fechada:'B3 fechada · referências internacionais',cripto_macro:'Fim de semana · cripto & macro'}[c.mode];
    const f=w.DiarioInterpretacao?.flow(state.fluxo?.linhas||[]);
    const latest=f?.last;
    let html='<p><b>'+escape(label||'Sessão não verificada')+'</b> · ações B3: '+escape(status(c.b3.state))+' · WIN: '+escape(status(c.win.state))+' · WDO: '+escape(status(c.wdo.state))+' · EUA: '+escape(status(c.us.state))+'</p>'+
      '<p class="mut sm">Próxima sessão B3: '+escape(date(c.b3.nextDate))+' · última referência B3: '+escape(date(c.anchorDate))+'. Acompanhar: '+escape(c.priorities.slice(0,4).map(x=>names[x]||x).join(', '))+'.</p>';
    if(c.warning)html+='<p class="warn">'+escape(c.warning)+'</p>';
    html+='<p class="mut sm">Cotações sem horário de negócio não comprovam negociação atual. Variações diárias não medem a mudança acumulada desde o fechamento B3.</p>';
    if(state.eventos?.desatualizado)html+='<p class="warn">Coleta de notícias atrasada ou offline; confira a publicação em cada fonte.</p>';
    if(latest)html+='<p>'+tag('observado')+'<b>Fluxo estrangeiro · '+escape(br(latest.d))+'</b> · '+escape(state.fluxo?.fonte||'fonte não identificada')+' · diário defasado. '+escape(f.text)+' Acumulado da amostra do mês: '+format(f.monthObserved)+' milhões de reais.</p>';
    try{const ib=typeof FE!=='undefined'&&FE.ibov;const dv=latest&&ib&&w.DiarioInterpretacao?.flowDivergence?.(state.fluxo?.linhas||[],ib.closes,'BOVA11');
      if(dv&&dv.classification!=='amostra_insuficiente')html+='<p>'+tag('interpretacao')+'<b>Fluxo × Ibovespa</b> (BOVA11, mesmas datas). '+escape(dv.text)+'</p>';}catch(_){}
    if(!latest)html+='<p class="mut sm">'+tag('indisponivel')+'Fluxo estrangeiro sem snapshot público disponível; consulte a área existente em Mercado.</p>';
    try {
      if(typeof SNT!=='undefined'&&SNT.v)for(const key of ['b3','eua','cripto']){
        const v=SNT.v[key];if(!v)continue;
        const method=key+':'+String(v.metodo||v.fonte||'metodologia existente');
        const history=(v.hist||[]).map(x=>({date:x.d||x.data,value:x.v,method}));
        if(number(v.ontem)&&v.data)history.push({date:w.DiarioSessoes.shift(v.data,-1),value:v.ontem,method});
        const reading=w.DiarioInterpretacao?.sentiment({date:v.data,value:v.valor},history,method);
        if(reading)html+='<p>'+tag('observado')+'<b>Sentimento '+escape(key.toUpperCase())+' · '+reading.value+'</b> · '+escape(br(reading.date))+' · Δ diário '+format(reading.daily)+' · Δ semanal '+format(reading.weekly)+'. '+escape(reading.text)+' '+escape(reading.accelText||'')+'</p>';
      }
    }catch(_){}
    const dates=[];
    try {if(typeof AG!=='undefined')for(const group of Object.values(AG.v||{}))for(const e of group.eventos||[]){const at=e.em||e.d||e.data;if(at&&String(at).slice(0,10)>=c.b3.date&&e.imp===1)dates.push(String(e.t||e.nome||e.titulo||'Evento econômico')+' · '+br(at));}}catch(_){}
    try {if(typeof BAL!=='undefined')for(const e of BAL.v?.proximos||[])if(e.d>=c.b3.date&&e.d<=(c.b3.nextDate||c.b3.date))dates.push(e.tk+' · balanço '+br(e.d)+' · '+(e.conf==='cvm'?'documento CVM':'data prevista, conferir publicação'));}catch(_){}
    try {for(const e of w.VencB3?.entre(c.b3.date,c.b3.nextDate||c.b3.date)||[])dates.push(e.t+' · '+br(e.d)+' (não implica direção de preço)');}catch(_){}
    if(dates.length)html+='<p><b>Acompanhar na agenda existente:</b> '+dates.slice(0,4).map(escape).join(' · ')+'</p>';
    const events=w.DiarioInterpretacao?.prioritize(timeline(),c)||[];
    for(const e of events.slice(0,3)){
      const scenario=w.DiarioInterpretacao?.adrScenario(e,state.mercado?.adrs||[],c);
      if(scenario)html+='<p>'+tag('cenario')+'<b>'+escape(scenario.ticker+' ↔ '+scenario.symbol)+'</b> · '+when(e.ultimaAtualizacao)+'. '+escape(scenario.text)+' '+escape(scenario.scenario)+' '+escape(scenario.note)+'</p>';
    }
    if(state.memoria?.anchorDate===c.anchorDate)html+='<p class="mut sm">Memória desde a sessão '+escape(br(c.anchorDate))+': '+state.memoria.eventos.length+' evento(s) preservado(s). '+escape(state.memoria.note)+'</p>';
    return html;
  }
  /* v884: Revisão Pós-Pregão da Áurea (lê trades locais dos últimos 14 dias e cruza com os livros do Cérebro). */
  function analiseTradesRecentes(){
    if(typeof S==='undefined'||!S||!Array.isArray(S.trades))return null;
    const lim=new Date(Date.now()-14*86400000).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const list=tradesTodos().filter(t=>String(t.dtx||t.dt||'').slice(0,10)>=lim&&(typeof isOpen==='function'?!isOpen(t):t.exit!=null));
    if(!list.length)return null;
    let mN=0,mW=0,tN=0,tW=0,semStop=0,totPL=0;
    const porAtivo={};
    for(const t of list){
      let pl=null;try{pl=typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){}
      if(!number(pl))continue;
      totPL+=pl;
      if(!(Number(t.stop)>0))semStop++;
      const h=Number(String(t.hr||t.h||String(t.dt||'').slice(11,13)||'').slice(0,2));
      if(Number.isFinite(h)&&h>0){if(h<12){mN++;if(pl>0)mW++;}else{tN++;if(pl>0)tW++;}}
      const tk=String(t.ativo||t.tk||'Outro').toUpperCase();
      porAtivo[tk]=(porAtivo[tk]||0)+pl;
    }
    const rank=Object.entries(porAtivo).sort((a,b)=>b[1]-a[1]);
    return {n:list.length,totPL,mN,mTaxa:mN?Math.round(mW/mN*100):null,tN,tTaxa:tN?Math.round(tW/tN*100):null,semStop,melhor:rank[0]||null,pior:rank.length>1?rank[rank.length-1]:null};
  }
  function ultimosRegistrosDia(){
    if(typeof S==='undefined'||!S||!Array.isArray(S.trades))return '';
    const rec=tradesTodos().slice().sort((a,b)=>String(b.dtx||b.dt||'').localeCompare(String(a.dtx||a.dt||''))).slice(0,4);
    if(!rec.length)return '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.08)"><p style="margin:0"><b>Últimos registros</b></p><p class="mut sm" style="margin:4px 0 0">Nenhum trade registrado ainda. Toque no + em Operações para registrar o primeiro.</p></div>';
    const rows=rec.map(t=>{
      let pl=null;try{pl=typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){}
      const tk=String(t.ativo||t.tk||'—').toUpperCase(),dt=br(String(t.dtx||t.dt||'').slice(0,10));
      const plTxt=number(pl)?'<b class="'+(pl>=0?'ui-g':'ui-r')+'">'+(pl>=0?'+':'')+pl.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+'</b>':'<span class="mut">em aberto</span>';
      return '<li style="display:flex;justify-content:space-between;gap:8px;padding:3px 0"><span><b>'+escape(tk)+'</b> <span class="mut sm">'+escape(dt)+'</span></span>'+plTxt+'</li>';
    }).join('');
    return '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.08)"><p style="margin:0 0 4px"><b>Últimos registros</b></p><ul style="list-style:none;margin:0;padding:0;font-size:12.5px">'+rows+'</ul></div>';
  }
  /* v896: Semáforo 'Posso operar agora?' — cruza Escala de Turno, stops do dia, horário histórico e agenda 30 min. */
  function semaforoOperarHtml(){
    try{
      const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const horaAtual=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',hour12:false}).format(new Date()));
      let nv='g',titulo='🟢 Liberado · mão normal',motivos=[];
      const sobe=(x)=>{if(x==='r')nv='r';else if(x==='a'&&nv!=='r')nv='a';};
      // 1) Escala de turno
      if(typeof tcod==='function'){
        const tc=tcod(hoje);
        if(tc==='8'){sobe('r');motivos.push('Turno 8h–17h hoje: não operar no expediente.');}
        else if(tc==='0'){sobe('a');motivos.push('Saída da madrugada (turno 0): operar só descansado e com 50% da mão.');}
        else if(tc==='16'){motivos.push('Turno 16h–00h: janela limpa das 9h às 14h30.');}
        else if(tc==='F'){motivos.push('Folga na escala: dia livre.');}
      }
      // 2) Sequência de stops hoje
      const trs=typeof tradesTodos==='function'?tradesTodos():[];
      const trHoje=trs.filter(t=>String(t.dtx||t.dt||'').slice(0,10)===hoje&&t.status!=='aberta');
      let lossSeq=0;
      for(let i=trHoje.length-1;i>=0;i--){if(Number(trHoje[i].r||0)<0)lossSeq++;else break;}
      if(lossSeq>=2){sobe('r');motivos.push(lossSeq+' stops seguidos hoje: pare ou ative o checklist anti-tilt.');}
      else if(lossSeq===1){sobe('a');motivos.push('1 stop na última operação: respire e reduza a mão antes do próximo clique.');}
      // 3) Faixa horária histórica (últimos 90 trades)
      const faixa=h=>h<10?'9h–10h':h<12?'10h–12h':h<15?'12h–15h':'15h–18h';
      const fAtual=faixa(horaAtual);
      const naFaixa=trs.slice(-120).filter(t=>{const h=Number(String(t.hr||t.h||String(t.dt||'').slice(11,13)||'').slice(0,2));return Number.isFinite(h)&&faixa(h)===fAtual&&Number.isFinite(Number(t.r));});
      if(naFaixa.length>=5){
        const wins=naFaixa.filter(t=>Number(t.r)>0).length,tx=Math.round(wins/naFaixa.length*100);
        const sal=naFaixa.reduce((a,t)=>a+Number(t.r||0),0);
        if(sal<0&&tx<45){sobe('a');motivos.push('Faixa '+fAtual+': histórico negativo ('+tx+'% acerto em '+naFaixa.length+' trades) — mão menor.');}
        else motivos.push('Faixa '+fAtual+': '+tx+'% de acerto no seu histórico ('+naFaixa.length+' trades).');
      }
      // 4) Agenda alto impacto nos próximos 30 min
      const agoraMs=Date.now();
      const proxEv=(state.agenda?.eventos||[]).find(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&e.em&&Math.abs(Date.parse(e.em)-agoraMs)<=30*60000);
      if(proxEv){sobe('a');motivos.push('Evento alto impacto em <30 min: ['+proxEv.p+'] '+String(proxEv.t||'').slice(0,42)+' — aguarde divulgação.');}
      if(nv==='r')titulo='🔴 Alerta de Proteção · Pare ou aguarde';
      else if(nv==='a')titulo='🟡 Atenção · Mão reduzida (50%)';
      const corB=nv==='r'?'rgba(239,68,68,.45)':nv==='a'?'rgba(201,166,107,.55)':'rgba(16,185,129,.4)';
      const bgB=nv==='r'?'rgba(239,68,68,.09)':nv==='a'?'rgba(201,166,107,.09)':'rgba(16,185,129,.07)';
      return '<details style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid '+corB+';background:'+bgB+'"'+(nv!=='g'?' open':'')+'>'+
        '<summary style="cursor:pointer;font-weight:700;font-size:13px">🚦 Posso operar agora? · '+titulo+'</summary>'+
        '<ul style="margin:6px 0 0;padding-left:18px;font-size:12px;line-height:1.5">'+(motivos.length?motivos.map(x=>'<li>'+escape(x)+'</li>').join(''):'<li>Sem restrições de turno, sequência ou agenda neste momento.</li>')+'</ul>'+
        (nv!=='g'?'<div style="margin-top:8px"><button type="button" class="btn s" data-aurea-antitilt="1">✦ Checklist Anti-Tilt com Munger</button></div>':'')+
        '</details>';
    }catch(_){return '';}
  }
  const PILULAS_CEREBRO=[
   ['Ray Dalio · Ciclos de Dívida','Quando o juro real supera o crescimento do PIB (r > g), a dívida cresce sozinha — proteja o poder de compra com diversificação entre classes descorrelacionadas.'],
   ['Jesse Livermore · Tape & Stop','Nunca faça preço médio para trás numa operação perdedora. O mercado nunca está errado; opiniões frequentemente estão.'],
   ['Charlie Munger · Inversão','Inverta sempre: em vez de perguntar como ganhar mais hoje, pergunte o que faria você devolver o lucro da semana — e elimine esse hábito primeiro.'],
   ['Benjamin Graham · Margem de Segurança','O preço que você paga determina o seu risco. Comprar um ótimo ativo caro demais transforma qualidade em especulação.'],
   ['Harry Markowitz · Portfólio','Diversificação real é o único almoço grátis: combine ativos que reagem de formas opostas a juros, dólar e inflação.'],
   ['Ray Dalio · All Weather','Não tente adivinhar o próximo choque geopolítico — construa uma carteira que sobreviva tanto à inflação alta quanto à desaceleração.'],
   ['Tim Ferriss · Fear-Setting','Antes de clicar, nomeie o pior cenário e o stop exato. Quem controla o tamanho da perda joga para o longo prazo.']
  ];
  function pilulaDia(){
   const d=Math.floor(Date.now()/86400000);
   return PILULAS_CEREBRO[d%PILULAS_CEREBRO.length];
  }
  function radarBalancosHtml(){
   const meus=meusAtivos();if(!meus.length)return '';
   const set=new Set(meus.map(x=>String(x).toUpperCase()));
   const hits=timeline().filter(e=>/balan[çc]o|resultado|lucro|trimestr|divulg/i.test(String(e.titulo||''))&&(e.relacoes?.diretos||[]).some(t=>set.has(String(t).toUpperCase()))).slice(0,3);
   if(!hits.length)return '';
   return '<div style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.45);background:rgba(201,166,107,.08);font-size:12.5px"><b>📆 Radar de Balanços (sua Carteira/Teses):</b><ul style="margin:4px 0 0;padding-left:16px">'+
    hits.map(e=>'<li>'+escape(String(e.titulo||'').slice(0,95))+'</li>').join('')+'</ul></div>';
  }
  const TAGS_HABITO=['✅ Segui o plano','✅ Stop respeitado','⚠️ Entrei adiantado','⚠️ Movi o stop','⚠️ Overtrading','⚠️ Operei cansado'];
  function getTagsMap(){try{return JSON.parse(localStorage.getItem('dt-tags-v924')||'{}')||{}}catch{return {}}}
  function raioxTraderHtml(){
   try{
    const trs=(typeof tradesTodos==='function'?tradesTodos():[]).filter(t=>t&&t.status!=='aberta');
    const comPl=trs.map(t=>{
     let pl=Number(t.r);
     if(!Number.isFinite(pl)){try{pl=Number(typeof cBRL==='function'?cBRL(t)?.pl:NaN)}catch(_){}}
     return {t,pl,id:String(t.id||t.dt||'')};
    }).filter(x=>Number.isFinite(x.pl));
    if(comPl.length<3)return '<details style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg)"><summary style="cursor:pointer;font-weight:700;font-size:13px">📊 Raio-X Estatístico, Risco de Ruína &amp; Card PNG</summary><p class="mut sm" style="margin:6px 0 0">Registre pelo menos 3 operações encerradas para liberar o Raio-X por horário, dia, turno, Expectativa Matemática e Card PNG.</p></details>';
    const rec=comPl.slice(-150);
    const wins=rec.filter(x=>x.pl>0),losses=rec.filter(x=>x.pl<0);
    const wr=wins.length/rec.length,avgW=wins.length?wins.reduce((a,x)=>a+x.pl,0)/wins.length:0,avgL=losses.length?Math.abs(losses.reduce((a,x)=>a+x.pl,0)/losses.length):0;
    const payoff=avgL>0?avgW/avgL:0,exp=wr*avgW-(1-wr)*avgL;
    const kelly=payoff>0?Math.max(0,Math.min(100,((wr-(1-wr)/payoff)*100)*0.25)):0;
    const fmtBRL=v=>(v>=0?'+':'−')+'R$ '+Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:0});
    const agrupa=(fn)=>{
     const m=new Map();
     rec.forEach(x=>{const k=fn(x.t);if(!k)return;const o=m.get(k)||{k,n:0,w:0,s:0};o.n++;if(x.pl>0)o.w++;o.s+=x.pl;m.set(k,o)});
     return [...m.values()].map(o=>'<tr><td><b>'+escape(o.k)+'</b></td><td>'+o.n+'</td><td>'+Math.round(o.w/o.n*100)+'%</td><td style="color:'+(o.s>=0?'#10B981':'#EF4444')+';font-weight:700">'+fmtBRL(o.s)+'</td></tr>').join('');
    };
    const faixaH=t=>{const h=Number(String(t.hr||t.h||String(t.dt||'').slice(11,13)||'').slice(0,2));return Number.isFinite(h)?(h<10?'9h–10h':h<12?'10h–12h':h<15?'12h–15h':'15h–18h'):''};
    const diaSem=t=>{const dt=String(t.dtx||t.dt||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(dt))return '';return ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][new Date(dt+'T12:00:00Z').getUTCDay()]};
    const turnoFn=t=>{const dt=String(t.dtx||t.dt||'').slice(0,10);if(!dt||typeof tcod!=='function')return '';const c=tcod(dt);return ({F:'Folga','16':'Turno 16h','0':'Pós-madrug. 0h','8':'Turno 8h'})[c]||''};
    const tbl=(tit,rows)=>rows?'<p class="sm" style="margin:8px 0 4px"><b>'+tit+'</b></p><table style="width:100%;font-size:12px;border-collapse:collapse"><thead><tr style="text-align:left;color:var(--mut)"><th>Faixa</th><th>Qtd</th><th>Acerto</th><th>Saldo</th></tr></thead><tbody>'+rows+'</tbody></table>':'';
    // Tags de hábitos + custo real dos erros
    const tmap=getTagsMap(),ult=comPl[comPl.length-1],ultTags=Array.isArray(tmap[ult.id])?tmap[ult.id]:[];
    const custoTag={};
    rec.forEach(x=>{(tmap[x.id]||[]).forEach(tg=>{custoTag[tg]=(custoTag[tg]||{n:0,s:0});custoTag[tg].n++;custoTag[tg].s+=x.pl})});
    const custoRows=Object.entries(custoTag).sort((a,b)=>a[1].s-b[1].s).map(([tg,o])=>'<li>'+escape(tg)+': <b>'+o.n+'x</b> · <b style="color:'+(o.s>=0?'#10B981':'#EF4444')+'">'+fmtBRL(o.s)+'</b></li>').join('');
    return '<details style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg)">'+
     '<summary style="cursor:pointer;font-weight:700;font-size:13px">📊 Raio-X Estatístico, Risco de Ruína &amp; Card PNG <small class="mut">('+rec.length+' trades)</small></summary>'+
     '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;margin:8px 0;font-size:12px">'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Acerto</small><b>'+Math.round(wr*100)+'%</b></div>'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Payoff</small><b>'+payoff.toFixed(2).replace('.',',')+'x</b></div>'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Expectativa/trade</small><b style="color:'+(exp>=0?'#10B981':'#EF4444')+'">'+fmtBRL(exp)+'</b></div>'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Risco ideal (¼ Kelly)</small><b>'+(kelly>0?kelly.toFixed(1).replace('.',',')+'%':'Conservador 0,5%')+'</b></div>'+
     '</div>'+
     '<p class="mut sm" style="margin:2px 0 8px">Risco de Ruína: com risco de 1% por trade, sua conta suporta <b>10 stops seguidos</b> até −10% e <b>20 stops</b> até −20%.</p>'+
     tbl('Por horário',agrupa(faixaH))+tbl('Por dia da semana',agrupa(diaSem))+tbl('Por turno da escala',agrupa(turnoFn))+
     '<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--bd)">'+
      '<p class="sm" style="margin:0 0 6px"><b>🏷️ Pós-Trade em 10s (etiquetar último trade: '+escape(String(ult.t.ativo||ult.t.tk||'—').toUpperCase())+')</b></p>'+
      '<div style="display:flex;gap:5px;flex-wrap:wrap">'+TAGS_HABITO.map(tg=>'<button type="button" class="btn s" data-aurea-tag="'+escape(ult.id)+'|'+escape(tg)+'" style="'+(ultTags.includes(tg)?'border-color:#C9A66B;background:rgba(201,166,107,.18)':'')+'">'+escape(tg)+'</button>').join('')+'</div>'+
      (custoRows?'<p class="sm" style="margin:8px 0 3px"><b>Custo/ganho real por hábito:</b></p><ul style="margin:0;padding-left:16px;font-size:12px">'+custoRows+'</ul>':'')+
     '</div>'+
     '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn s" data-aurea-cardpng="1">📸 Gerar Card PNG (Modo Privacidade)</button></div>'+
     '</details>';
   }catch(_){return '';}
  }
  function meuDia(){
    const c=w.DiarioSessoes?.context(),manual=w.DiarioSessaoVisual?.manual?.(),
      phase=manual||c?.phase, data=c?.b3?.nextDate;
    const task=c?.mode==='cripto_macro'?'Mercado B3 fechado: revisar a rotina e preparar os próximos eventos.':
      c?.mode==='b3_fechada'?'B3 fechada: não tratar referências antigas como negociações em tempo real.':
      phase==='pre'?'Conferir cenário, regras e notícias antes de operar.':
      phase==='during'?'Acompanhar riscos, execução e operações abertas sem somá-las ao resultado realizado.':
      'Conciliar operações encerradas, checklist original e plano de amanhã.';
    const st14=analiseTradesRecentes();
    const pil=pilulaDia();
    const pilulaHtml='<div style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.28);background:rgba(201,166,107,.05);font-size:12.5px"><b>🧠 Pílula do Cérebro · '+escape(pil[0])+'</b><p class="mut sm" style="margin:4px 0 0">'+escape(pil[1])+'</p><p class="mut sm" style="margin:2px 0 0;font-size:11px">Ideia do autor contada em outras palavras, não é citação literal.</p></div>';
    const padroes=st14?
      '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.28);background:rgba(201,166,107,.06)">'+
      '<p style="margin:0 0 4px"><b>✦ Revisão da Áurea (últimos 14 dias · '+st14.n+' trades)</b></p>'+
      '<p class="mut sm" style="margin:0">'+
        (st14.mTaxa!=null?'Manhã (&lt;12h): <b>'+st14.mTaxa+'%</b> ('+st14.mN+')':'')+
        (st14.mTaxa!=null&&st14.tTaxa!=null?' · ':'')+
        (st14.tTaxa!=null?'Tarde (≥12h): <b>'+st14.tTaxa+'%</b> ('+st14.tN+')':'')+
        (st14.melhor?' · Melhor: <b>'+escape(st14.melhor[0])+'</b>':'')+
        (st14.pior&&st14.pior[1]<0?' · Atenção: <b>'+escape(st14.pior[0])+'</b>':'')+
        (st14.semStop?' · '+st14.semStop+' sem stop':'')+
      '</p>'+
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn s" data-aurea-revisao="1"'+(state.revisaoBusy?' disabled':'')+'>'+(state.revisaoBusy?'Consultando seus livros…':'✦ Revisão da Áurea com seus livros')+'</button></div>'+
      (state.revisaoOut?'<div class="sm" style="margin-top:8px;line-height:1.5">'+state.revisaoOut+'</div>':'')+
      '</div>':'';
    return '<div class="v810-intel-day"><strong>Orientação da sessão</strong><p>'+escape(task)+'</p>'+
      semaforoOperarHtml()+
      (state.modoFoco
        ?'<p class="mut sm" style="margin:6px 0">🎯 Modo Foco Pregão ativo — blocos secundários recolhidos para operar sem ruído.</p>'
        :pilulaHtml+radarBalancosHtml()+raioxTraderHtml()+padroes+ultimosRegistrosDia())+
      '<small>Próxima sessão B3: '+escape(data?data.split('-').reverse().join('/'):'data não verificada')+
      ' · Fonte: calendário de negociação da B3 / regras do aplicativo</small></div>';
  }
  async function memorizar(){
    if(!w.DiarioPublico||!w.DiarioSessoes)return;
    const c=w.DiarioSessoes.context();
    const m=await w.DiarioPublico.remember(c,timeline(),state.mercado);
    if(m&&state.route){state.memoria=m;repaint();}
  }
  function armSession(){
    clearTimeout(state.boundary);state.boundary=null;if(document.hidden||!state.route||!w.DiarioSessoes)return;
    const now=Date.now(),next=w.DiarioSessoes.nextTransition(now);
    // Um único despertador para a próxima transição de calendário. Nenhum polling de rede.
    state.boundary=setTimeout(()=>{state.boundary=null;if(!state.route||document.hidden)return;if(['home','dia'].includes(state.route))w.DiarioSessaoVisual?.atualizar?.();repaint();refresh();armSession();},Math.max(1000,next-now));
  }
  /* v884/v885: Edições automáticas da Áurea (Fim de semana + Manhã, Meio-dia, Fechamento) cruzando B3 + EUA. */
  function edicaoAuto(context){
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());
    const hm=Number(parts.find(x=>x.type==='hour')?.value||0)*60+Number(parts.find(x=>x.type==='minute')?.value||0);
    const b3=context?.b3?.state,us=context?.us?.state;
    if(context?.mode==='cripto_macro'||context?.mode==='b3_fechada')return 'fimdesemana';
    if(b3==='pre'||(hm<720&&b3!=='post'&&b3!=='fechado'))return 'manha';
    if((b3==='regular'||us==='regular'||(!b3&&!us))&&hm>=720&&hm<990&&b3!=='post'&&b3!=='fechado')return 'meiodia';
    return 'fechamento';
  }
  /* v896: Status real dos Futuros EUA (CME Globex) em America/New_York (dom 18h ET -> sex 17h ET, pausa 17h-18h ET). */
  function futurosEuaStatus(){
    // v1474: mesma grade da inteligência central (CME em Chicago, com calendário de feriados dos EUA).
    const E=w.DiarioEstadoMercado;
    if(E){try{const e=E.estado(E.instrumento('ES=F'),Date.now());
      if(e.aberto===true)return {aberto:true,label:'Aberto (CME Globex)'};
      if(e.aberto===null)return {aberto:false,verificado:false,label:'Grade especial da CME (feriado nos EUA)'};
      return {aberto:false,label:/Pausa/.test(e.motivo||'')?'Pausa diária (17h–18h ET)':'Fechado (reabre dom 18h ET)'};}catch(_){}}
    try{
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());
      const wd=parts.find(x=>x.type==='weekday')?.value||'';
      const h=Number(parts.find(x=>x.type==='hour')?.value||0);
      const m=Number(parts.find(x=>x.type==='minute')?.value||0);
      const hm=h*60+m;
      if(wd==='Sat')return {aberto:false,label:'Fechado (reabre dom 18h ET)'};
      if(wd==='Sun')return hm>=1080?{aberto:true,label:'Aberto (CME Globex)'}:{aberto:false,label:'Abre hoje 18h ET'};
      if(wd==='Fri')return hm<1020?{aberto:true,label:'Aberto (CME Globex)'}:{aberto:false,label:'Fechado (reabre dom 18h ET)'};
      return (hm>=1020&&hm<1080)?{aberto:false,label:'Pausa diária (17h–18h ET)'}:{aberto:true,label:'Aberto (CME Globex)'};
    }catch(_){return {aberto:false,label:'—'};}
  }
  function contextoResumao956(c,agora=new Date()){
    const dia=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'America/Sao_Paulo'}).format(agora);
    const b3Fechada=['pre','fechado','post'].includes(c?.b3?.state);
    return {domingo:dia==='Sun',fimdesemana:dia==='Sun'||dia==='Sat',b3Fechada};
  }
  function resumoParidadeAdrs(){
    const m=state.mercado;if(!m||!Array.isArray(m.adrs)||!m.adrs.length)return '';
    const itens=(m.mercados?.grupos||[]).flatMap(g=>g.itens||[]);
    const fxApp=cotacaoApp('USDBRL');
    const fxObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('BRL=X'):itens.find(i=>/USD\/?BRL/i.test(String(i.n||'')));
    const ewzObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('EWZ'):itens.find(i=>/^EWZ\b/i.test(String(i.n||'')));
    const fx=Number(fxApp?.px||fxObj?.px),fxD1=Number(fxApp?.d1!=null&&Number.isFinite(fxApp.d1)?fxApp.d1:fxObj?.d1);
    if(!Number.isFinite(fx)||fx<=0)return '';
    const fxRaw=fxApp?.d1!=null&&Number.isFinite(fxApp.d1)?fxApp.d1:fxObj?.d1;
    const fxPct=fxRaw!=null&&fxRaw!==''&&Number.isFinite(fxD1)?fxD1:null;
    const pct=v=>(v>=0?'+':'')+v.toFixed(2).replace('.',',')+'%';
    const ibovRef=cotacaoApp('IBOV');
    let somaPond=0,somaPeso=0;const itensTxt=[];
    for(const reg of ADR_REGRAS){
      const a=m.adrs.find(x=>String(x.s||'').toUpperCase()===reg.s);
      if(!a||!Number.isFinite(Number(a.px))||Number(a.px)<=0)continue;
      const pxUsd=Number(a.px),chpUsd=a.chp!=null&&a.chp!==''&&Number.isFinite(Number(a.chp))?Number(a.chp):null;
      const teoricoBase=(pxUsd/reg.razao)*fx;
      const b3Ref=cotacaoApp(reg.tk);
      const fechB3=b3Ref&&b3Ref.px>0?b3Ref.px:null;
      let gapPct=null;
      if(reg.on){
        const onRef=cotacaoApp(reg.on);
        if(fechB3&&onRef&&onRef.px>0)gapPct=((teoricoBase/onRef.px)-1)*100;
      }
      if(gapPct==null)gapPct=fechB3&&!reg.on?((teoricoBase/fechB3)-1)*100:chpUsd!=null&&fxPct!=null?((1+chpUsd/100)*(1+fxPct/100)-1)*100:null;
      if(!Number.isFinite(gapPct))continue;
      somaPond+=gapPct*reg.peso;somaPeso+=reg.peso;
      itensTxt.push(reg.s+'→'+reg.tk+' '+pct(gapPct));
    }
    if(!itensTxt.length&&!ewzObj)return '';
    const ibovVar=somaPeso>0?somaPond/somaPeso:null;
    const ibovPts=ibovVar!=null&&ibovRef&&ibovRef.px>0?Math.round(ibovRef.px*(1+ibovVar/100)):null;
    const ewzUsd=ewzObj&&ewzObj.d1!=null&&ewzObj.d1!==''&&Number.isFinite(Number(ewzObj.d1))?Number(ewzObj.d1):null;
    const ewzBrl=ewzUsd!=null&&fxPct!=null?((1+ewzUsd/100)*(1+fxPct/100)-1)*100:null;
    return [
      ibovVar!=null?'Ibovespa teórico (Cesta parcial de ADRs, estimativa, não leilão): '+pct(ibovVar)+(ibovPts?' (~'+ibovPts.toLocaleString('pt-BR')+' pts)':''):'',
      ewzUsd!=null?'EWZ: '+pct(ewzUsd)+' em USD'+(ewzBrl!=null?' ('+pct(ewzBrl)+' em R$)':''):'',
      itensTxt.length?'ADRs brasileiras: '+itensTxt.slice(0,5).join(', '):''
    ].filter(Boolean).join(' · ');
  }
  /* Leitura central do pulso, para a narrativa e para a guarda do texto. */
  function leituraPulso(p){
    const E=w.DiarioEstadoMercado;if(!E||!p)return null;
    try{return E.leitura([...(p.br||[]),...(p.us||[]),...(p.futuros||[]),...(p.cripto||[])].filter(x=>x&&x.chave).map(x=>({...x,chave:x.chave})),Date.now(),{registrar:false});}catch(_){return null;}
  }
  function pulsoDoisMercados(){
    const groups=state.mercado?.mercados?.grupos;
    const all=Array.isArray(groups)?groups.flatMap(g=>(g.itens||[]).map(x=>({n:String(x.n||''),px:Number(x.px),d1:x.d1==null||x.d1===''?null:Number(x.d1),priceAt:x.priceAt||x.horarioPreco||x.dadoEm||x.em||null,fonte:x.fonte||x.source||null,modoAtualizacao:x.modoAtualizacao||null,simboloFonte:x.simboloFonte||x.s||null,fechamentoAnterior:x.fechamentoAnterior??null}))).filter(x=>Number.isFinite(x.d1)):[];
    const pick=rx=>all.find(x=>rx.test(x.n));
    const pickApp=(label,tks)=>{for(const t of tks){const c=cotacaoApp(t);if(c&&Number.isFinite(c.d1))return {n:label,px:c.px,d1:c.d1};}return null;};
    const pickProfitVivo1605=(label,tks)=>{try{if(typeof cqPf!=='function')return null;for(const k of (tks||[])){const c=String(k||'').toUpperCase().replace(/^\^/,'');const g=c==='BVSP'||c==='IBOV'?'idx':/^DI1/.test(c)?'jur':'br';const q=cqPf({c:c==='BVSP'?'IBOV':c,s:'BMFBOVESPA:'+(c==='BVSP'?'IBOV':c)},g);if(q&&q.live&&Number.isFinite(q.px)&&q.px>0&&Number.isFinite(q.d1)&&Math.abs(q.d1)<=35)return {n:label,px:q.px,d1:q.d1,fonte:'Profit ao vivo',priceAt:q.em||new Date().toISOString(),modoAtualizacao:'streaming',atraso:false,tempoReal:true};}}catch(_){}return null;};
    const pickLiveRaw=(label,tks,rx,app)=>{const pfVivo=pickProfitVivo1605(label,app||tks);if(pfVivo)return pfVivo;try{if(w.DiarioItickVivo){for(const k of (tks||[])){const q=w.DiarioItickVivo.get(k);if(q&&q.live&&Number.isFinite(q.px)&&q.px>0&&Number.isFinite(q.d1)&&Math.abs(q.d1)<=35)return {n:label,px:q.px,d1:q.d1,fonte:'iTick ao vivo',priceAt:q.em||new Date().toISOString(),modoAtualizacao:'streaming',atraso:false,tempoReal:true};}}}catch(_){}const central=w.DiarioMarketData;if(central&&tks.some(k=>central.has(k))){const q=tks.map(k=>central.get(k)).find(Boolean);return q&&Number.isFinite(q.d1)&&Math.abs(q.d1)<=35?{n:label,px:q.px,d1:q.d1,fonte:q.fonte,baseVariacao:q.baseVariacao,priceAt:q.priceAt,quoteStatus:q.quoteStatus,modoAtualizacao:q.modoAtualizacao||null,live:q.live===true,simboloFonte:q.simboloFonte||null,fechamentoAnterior:q.fechamentoAnterior??null}:null;}try{const now=Date.now(),td=typeof w.tapeDados==='function'?w.tapeDados()||{}:{};for(const k of tks){const q=(typeof w.tapeVivo==='function'&&w.tapeVivo(k))||td[k],c=q&&q.chg!=null&&q.chg!==''?Number(q.chg):null;const ts=q?.dadoEm?Date.parse(q.dadoEm):null;const fresh=ts==null||(Number.isFinite(ts)&&ts<=now+60000&&now-ts<12*3600000);if(q&&Number(q.px)>0&&Number.isFinite(c)&&Math.abs(c)<=35&&fresh)return {n:label,px:Number(q.px),d1:c,priceAt:q.dadoEm||null,fonte:q.fonte||null};}}catch(_){}const p=rx?pick(rx):null;return p&&Math.abs(p.d1)<=35?{...p,n:label}:(app?pickApp(label,app):null);};
    // v1474: cada item sai com sessão, data da sessão e rótulo da inteligência central; sem horário não vira "agora".
    /* v1474: toda cotação do pulso passa pela inteligência central (sessão, horário, atraso, instrumento). */
    function classificarPulso(label,chave,q){
      if(!q)return null;
      const E=w.DiarioEstadoMercado;if(!E)return q;
      try{
        const c=E.classificar(chave,{...q,n:label},Date.now());
        return {...q,chave:c.instrumento,sessao:c.sessao,sessaoData:c.sessaoData,rotulo:c.rotulo,falado:c.falado,atual:c.atual,tempoReal:c.tempoReal,atrasoMin:c.atrasoMin,usavel:c.usavelNarrativa,alertas:c.alertas.map(a=>a.codigo)};
      }catch(_){return q;}
    }
    const pickLive=(label,tks,rx,app)=>classificarPulso(label,tks[0],pickLiveRaw(label,tks,rx,app));
    const fmtP=x=>x?x.n+' '+(x.d1>=0?'+':'')+x.d1.toFixed(2).replace('.',',')+'%'+(x.sessao==='LAST_CLOSE'?' (fech.)':x.sessao==='DELAYED'?' (atraso)':x.sessao==='UNAVAILABLE'?' (s/ horário)':''):'';
    const br=[pickLive('IBOV',['^BVSP','IBOV'],/ibov|bvsp/i,['IBOV']),pickLive('USD/BRL',['BRL=X','USDBRL'],/usd\/?brl|d[oó]lar\s*[àa]\s*vista/i,['USDBRL']),pick(/di1|juros|ifix/i)].filter(Boolean);
    const us=[pickLive('S&P 500',['^GSPC'],/s&p\s*500(?!.*fut)|\bspx\b/i),pickLive('Nasdaq Composite',['^IXIC'],/nasdaq(?!.*fut)/i),pickLive('Dow',['^DJI'],/dow(?!.*fut)|\bdji\b/i),pickLive('Brent',['BZ=F'],/brent/i),pickLive('WTI',['CL=F'],/\bwti\b/i),pickLive('Ouro',['GC=F'],/ouro|gold/i),pickLive('DXY',['DX-Y.NYB','DXY'],/\bdxy\b/i,['DXY']),pickLive('EWZ',['EWZ'],/^ewz\b/i,['EWZ']),pickLive('SGX FEF2!',['TIO=F'],/FEF2!/i)].filter(Boolean);
    const futuros=[pickLive('S&P fut.',['ES=F'],/s&p.*fut|\bes1\b/i),pickLive('Nasdaq fut.',['NQ=F'],/nasdaq.*fut|\bnq1\b/i),pickLive('Dow fut.',['YM=F'],/dow.*fut|\bym1\b/i)].filter(Boolean);
    const cripto=[pickLive('BTC',['BTC-USD','BTCUSDT'],/\bbtc\b|bitcoin/i,['BTC','BTCUSD','BTCUSDT']),pickLive('ETH',['ETH-USD','ETHUSDT'],/\beth\b|ethereum/i,['ETH','ETHUSD','ETHUSDT']),pickLive('SOL',['SOL-USD','SOLUSDT'],/\bsol\b|solana/i,['SOL','SOLUSD'])].filter(Boolean);
    const uniq=L=>{const seen=new Set();return L.filter(x=>{if(!x||seen.has(x.n))return false;seen.add(x.n);return true;});};
    const brU=uniq(br),usU=uniq(us),futU=uniq(futuros),crU=uniq(cripto).slice(0,3);
    const ab=typeof mercadosAbertosAgora==='function'?mercadosAbertosAgora():{b3Aberto:true,usAberto:true,futurosAberto:true,criptoAberto:true,ewzAdrsAbertos:true,apenasCripto:false,abertos:['B3','NYSE/Nasdaq','Futuros EUA','Cripto 24/7']};
    const texto=[
      brU.length?'Brasil'+(ab.b3Aberto?'':' (fechado · últ. pregão)')+': '+brU.map(fmtP).join(' · '):'',
      usU.length?'Exterior'+(ab.usAberto?'':' (fechado · últ. pregão)')+': '+usU.map(fmtP).join(' · '):'',
      futU.length?'Futuros'+(ab.futurosAberto?'':' (fechado)')+': '+futU.map(fmtP).join(' · '):'',
      crU.length?'Cripto 24/7 (aberto): '+crU.map(fmtP).join(' · '):''
    ].filter(Boolean).join(' | ');
    const textoAbertos=[
      ab.b3Aberto&&brU.length?'Brasil: '+brU.map(fmtP).join(' · '):'',
      ab.usAberto&&usU.length?'Exterior: '+usU.map(fmtP).join(' · '):'',
      ab.futurosAberto&&futU.length?'Futuros EUA: '+futU.map(fmtP).join(' · '):'',
      crU.length?'Cripto 24/7: '+crU.map(fmtP).join(' · '):''
    ].filter(Boolean).join(' | ');
    const textoFechados=[
      !ab.b3Aberto&&brU.length?'Brasil (últ. fechamento): '+brU.map(fmtP).join(' · '):'',
      !ab.usAberto&&usU.length?'Exterior (últ. fechamento): '+usU.map(fmtP).join(' · '):'',
      !ab.futurosAberto&&futU.length?'Futuros EUA (últ. fechamento): '+futU.map(fmtP).join(' · '):''
    ].filter(Boolean).join(' | ');
    /* Termômetro Risk-On / Risk-Off (-100 a +100) baseado EXCLUSIVAMENTE nos mercados abertos agora */
    // v1474: só entra no termômetro o que é movimento de agora (fechamento anterior e cotação sem horário ficam de fora).
    const atual=x=>x&&x.atual!==false&&x.usavel!==false;
    const cur=(arr,f)=>arr.find(x=>f(x)&&atual(x))?.d1;
    const spFut=cur(futU,x=>/^S&P/.test(x.n)),nqFut=cur(futU,x=>/^Nasdaq/.test(x.n));
    const spCash=cur(usU,x=>/^S&P/.test(x.n)),nqCash=cur(usU,x=>/^Nasdaq/.test(x.n));
    const sp=ab.usAberto?(spCash??spFut):ab.futurosAberto?spFut:null;
    const nq=ab.usAberto?(nqCash??nqFut):ab.futurosAberto?nqFut:null;
    const dxy=(ab.usAberto||ab.futurosAberto)?cur(usU,x=>x.n==='DXY'):null;
    const oil=(ab.usAberto||ab.futurosAberto)?cur(usU,x=>/^(Brent|WTI)$/.test(x.n)):null;
    const btc=cur(crU,x=>x.n==='BTC'),eth=cur(crU,x=>x.n==='ETH'),sol=cur(crU,x=>x.n==='SOL');
    const ibv=ab.b3Aberto?cur(brU,x=>x.n==='IBOV'):null,dol=ab.b3Aberto?cur(brU,x=>/^(USD\/BRL|WDO)$/.test(x.n)):null,di=ab.b3Aberto?pick(/di1|juros/i)?.d1:null;
    let pts=0,pesos=0;
    const add=(v,wgt)=>{if(Number.isFinite(v)){pts+=Math.max(-3,Math.min(3,v))*wgt;pesos+=wgt;}};
    let riskContext='Mercados Abertos';
    if(ab.apenasCripto){
      riskContext='Cripto 24/7';
      add(btc,50);add(eth,30);add(sol,20);
    }else if(ab.futurosAberto&&!ab.usAberto&&!ab.b3Aberto){
      riskContext='Futuros EUA & Cripto';
      add(sp,35);add(nq,30);add(oil!=null?oil*0.5:null,15);add(btc!=null?btc*0.4:null,20);
    }else{
      add(sp,30);add(nq,25);add(dxy!=null?-dxy*1.4:null,15);add(oil!=null?oil*0.5:null,10);add(btc!=null?btc*0.35:null,10);add(dol!=null?-dol*1.2:null,10);
    }
    const riskScore=pesos?Math.max(-100,Math.min(100,Math.round((pts/pesos)*45))):null;
    const riskLabel=riskScore==null?'':riskScore>=25?'Apetite a Risco (Risk-On)':riskScore<=-25?'Aversão a Risco (Risk-Off)':'Neutro / Misto';
    let divergencia='';
    if(ab.b3Aberto&&Number.isFinite(sp)&&Number.isFinite(dol)){
      if(sp>=0.45&&dol>=0.45&&(ibv==null||ibv<0.1))divergencia='🔗 Divergência local: exterior positivo (S&P '+sinalNum(sp)+'), mas dólar pressionado ('+sinalNum(dol)+') — fluxo fiscal/local mandando na B3.';
      else if(sp<=-0.45&&dol<=-0.45&&(ibv==null||ibv>-0.1))divergencia='🔗 Divergência positiva: exterior fraco (S&P '+sinalNum(sp)+'), mas dólar cedendo ('+sinalNum(dol)+') — fluxo gringo/commodities segurando o Brasil.';
      else if(Number.isFinite(di)&&di>=0.5&&sp>=0.3)divergencia='🔗 Atenção aos juros: S&P sobe lá fora, mas curva de DI abre forte — cuidado com compras esticadas no WIN.';
    }
    return {br:brU,us:usU,futuros:futU,cripto:crU,texto,textoAbertos,textoFechados,abertos:ab,riskScore,riskLabel,riskContext,divergencia};
  }
  function sinalNum(v){return (v>=0?'+':'')+Number(v).toFixed(2).replace('.',',')+'%';}
  /* v1805: a Interpretação não contradiz o Humor do mesmo cartão. O viés conta quantos ativos sobem; o humor pesa os
     ativos de risco (S&P, Nasdaq, dólar, DXY). Quando discordam, o texto diz as duas coisas em vez de um viés seco. */
  function nomeCoerente(nome,pulso){
    const s=pulso&&Number.isFinite(pulso.riskScore)?pulso.riskScore:null;
    if(s==null||!/^Viés (Comprador|Vendedor)$/.test(nome||''))return nome;
    const compra=/Comprador/.test(nome),h=(s>0?'+':'')+s;
    if(compra&&s>=25||!compra&&s<=-25)return nome;
    const maioria=compra?'maioria dos ativos em alta':'maioria dos ativos em queda';
    return (s>-25&&s<25?'Misto: '+maioria+', mas humor de risco neutro ('+h+')':'Divergente: '+maioria+', mas humor de risco '+(s>0?'comprador':'vendedor')+' ('+h+')');
  }
  function aureaPulsoV1027(pulso,m){
    const ab=pulso.abertos||(typeof mercadosAbertosAgora==='function'?mercadosAbertosAgora():{b3Aberto:true,usAberto:true,futurosAberto:true,criptoAberto:true,ewzAdrsAbertos:true,apenasCripto:false,abertos:['B3','NYSE/Nasdaq','Futuros EUA','Cripto 24/7']});
    const riskTit=pulso.riskContext==='Cripto 24/7'?'Humor (Cripto 24/7)':pulso.riskContext==='Futuros EUA & Cripto'?'Humor (Futuros & Cripto)':'Humor Global (Abertos)';
    const riskBar=pulso.riskScore!=null?'<div class="sm dt987-risk"><span>🧭 '+riskTit+': <b style="color:'+(pulso.riskScore>=25?'#10B981':pulso.riskScore<=-25?'#EF4444':'var(--gf-amb-tx,#C9A66B)')+'">'+escape(pulso.riskLabel)+'</b></span><span style="display:flex;align-items:center;gap:6px;font-variant-numeric:tabular-nums"><span style="display:inline-block;width:72px;height:6px;border-radius:99px;background:rgba(128,128,128,.22);overflow:hidden"><i style="display:block;height:100%;width:'+Math.round((pulso.riskScore+100)/2)+'%;background:'+(pulso.riskScore>=25?'#10B981':pulso.riskScore<=-25?'#EF4444':'#C9A66B')+'"></i></span><b>'+(pulso.riskScore>0?'+':'')+pulso.riskScore+'</b></span></div>':'';
    const divLine=pulso.divergencia?'<p class="sm" style="margin:6px 0;padding:7px 9px;border-radius:8px;border:1px solid rgba(201,166,107,.45);background:rgba(201,166,107,.09)">'+escape(pulso.divergencia)+'</p>':'';
    const mkGrp=(tit,arr)=>arr.length?'<div class="dt987-grp"><span class="dt987-gtit">'+tit+'</span><div class="dt987-chips">'+arr.map(x=>'<span class="dt987-pill '+(x.d1>0?'pos':x.d1<0?'neg':'')+'"><span>'+escape(x.n)+((x.n==='Brent'&&x.quoteStatus==='referencia_anterior'||x.n==='SGX FEF2!'&&x.quoteStatus==='referencia_mensal')?' (ref.)':'')+(x.sessao==='LAST_CLOSE'?' · fech.':x.sessao==='DELAYED'?' · atraso':x.sessao==='UNAVAILABLE'?' · s/ horário':'')+'</span><b>'+sinalNum(x.d1)+'</b></span>').join('')+'</div></div>':'';
    const doisMkts=(pulso.br.length||pulso.us.length||pulso.futuros?.length||pulso.cripto.length)?'<div class="dt987-pulso">'+
      mkGrp(ab.b3Aberto?'Brasil · Aberto':'Brasil · Fechado (últ. pregão)',pulso.br)+
      mkGrp(ab.usAberto?'Exterior · Aberto':ab.usEstendido?'Exterior · '+(ab.faseEua==='pos'?'Pós-mercado':'Pré-mercado')+' (à vista = últ. pregão)':'Exterior · Fechado (últ. pregão)',pulso.us)+
      mkGrp(ab.futurosAberto?'Futuros EUA · Aberto':'Futuros EUA · Fechado',pulso.futuros||[])+
      mkGrp('Cripto 24/7 · Aberto',pulso.cripto)+'</div>':'';
    const ativosAbertosTs=[...(ab.b3Aberto?pulso.br:[]),...(ab.usAberto?pulso.us:[]),...(ab.futurosAberto?(pulso.futuros||[]):[]),...pulso.cripto];
    const fonteTs=ativosAbertosTs.length?ativosAbertosTs:[...pulso.br,...pulso.us,...(pulso.futuros||[]),...pulso.cripto];
    const timestamps=fonteTs.map(q=>Date.parse(q.priceAt||'')).filter(t=>Number.isFinite(t)&&t<=Date.now()+60000);
    const atualizado=timestamps.length?Math.max(...timestamps):null;
    const semLeitura=(m.nome==='Sem leitura validada'||m.nome==='Amostra insuficiente');
    const baseTxt=m.baseAbertos||ab.abertos.join(', ');
    const resumo=semLeitura?tag('indisponivel')+'Dados insuficientes nos mercados abertos agora ('+escape(baseTxt)+').':
      ab.apenasCripto
        ?tag('interpretacao')+'Base exclusiva no mercado aberto (Cripto 24/7): '+escape(m.nome)+'. Bolsas e futuros fechados — sem projeção de abertura pelo pregão anterior.'
        :tag('interpretacao')+'Base nos mercados abertos ('+escape(baseTxt)+'): '+escape(nomeCoerente(m.nome,pulso))+'.';
    return {risk:riskBar+divLine,chips:doisMkts,summary:'<b>'+resumo+'</b>'+(atualizado!==null?' · última cotação '+when(atualizado):'')};
  }
  function atualizarPulsoV1027(){
    if(document.hidden||state.route!=='home'||eligibleRoute()!=='home')return;
    const el=document.querySelector('#app [data-intel-etapa1] [data-intel-content]');if(!el)return;
    const parts=aureaPulsoV1027(pulsoDoisMercados(),mercadoPlan());
    for(const k of ['risk','chips','summary']){const node=el.querySelector('[data-aurea-live="'+k+'"]');if(node&&node.innerHTML!==parts[k])node.innerHTML=parts[k];}
  }
  const RADIO_CACHE='radio-pregao-audio-v1710';// v1710: descarta áudios em que a voz lia a própria instrução
  try{if(typeof caches!=='undefined')for(const n of ['radio-pregao-audio-v1406','radio-pregao-audio-v1649'])caches.delete(n).catch(()=>{});}catch(_){}
  const RADIO_HIST_KEY='dt-radio-hist-v1406';
  const RADIO_VOZES={
    Charon:{curto:'Grave',label:'Âncora Bloomberg · Grave'},
    Fenrir:{curto:'Firme',label:'Âncora Mercado · Firme'},
    Kore:{curto:'Áurea',label:'Áurea · Executiva'},
    Aoede:{curto:'Suave',label:'Áurea · Analítica'}
  };
  const RADIO_PROGRAMAS={
    abertura:{curto:'Abertura',nome:'Abertura do Pregão',desc:'Panorama geral dos mercados abertos e expectativas para o dia.'},
    boletim:{curto:'Boletim',nome:'Boletim do Pregão',desc:'Atualizações sobre os principais movimentos e divergências agora.'},
    plantao:{curto:'Plantão',nome:'Plantão de Notícias',desc:'Avisos rápidos sobre manchetes, gatilhos, alertas e agenda crítica.'},
    fechamento:{curto:'Fechamento',nome:'Fechamento do Mercado',desc:'Resumo dos resultados e acontecimentos do dia nos mercados.'},
    // v1649: dia sem pregão na B3 não vira "Abertura do Pregão".
    fimdesemana:{curto:'Fim de semana',nome:'Edição de Fim de Semana',desc:'B3 fechada: o último pregão, os mercados que seguem abertos e a agenda da próxima sessão.'},
    feriado:{curto:'Feriado',nome:'Edição de Feriado',desc:'B3 fechada no feriado: o último pregão, os mercados que seguem abertos e a agenda da próxima sessão.'}
  };
  const RADIO_SEM_PREGAO=new Set(['fimdesemana','feriado']);
  /* v1649: hoje a B3 não tem pregão (fim de semana ou feriado), pelo calendário central de sessões. */
  function radioDiaSemPregao(c){
    try{c=c||w.DiarioSessoes?.context?.();}catch(_){c=null;}
    return c?.mode==='cripto_macro'?'fimdesemana':c?.mode==='b3_fechada'?'feriado':null;
  }
  function radioProgramasDisponiveis(c){
    const sem=radioDiaSemPregao(c);
    return Object.keys(RADIO_PROGRAMAS).filter(k=>sem?(k===sem||k==='plantao'):!RADIO_SEM_PREGAO.has(k));
  }
  function fmtTempoRadio(sec){
    const n=Number.isFinite(sec)&&sec>0?Math.floor(sec):0;
    return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  }
  function atualizarBarraRadio(){
    const fill=document.querySelector('#app [data-radio-fill]');
    const tm=document.querySelector('#app [data-radio-time]');
    const pct=state.radioDur>0?Math.max(0,Math.min(100,(state.radioCur/state.radioDur)*100)):0;
    if(fill)fill.style.width=pct.toFixed(1)+'%';
    if(tm)tm.textContent=fmtTempoRadio(state.radioCur)+' / '+fmtTempoRadio(state.radioDur);
  }
  function radioVozAtual(){
    if(state.radioVoz&&RADIO_VOZES[state.radioVoz])return state.radioVoz;
    try{const v=localStorage.getItem('dt-radio-voz-v1406');if(v&&RADIO_VOZES[v]){state.radioVoz=v;return v;}}catch(_){}
    state.radioVoz='Charon';
    return 'Charon';
  }
  function radioFormatoAtual(){
    if(state.radioFormato)return state.radioFormato;
    try{const f=localStorage.getItem('dt-radio-formato-v1406');if(f==='programa'||f==='boletim'){state.radioFormato=f;return f;}}catch(_){}
    state.radioFormato='boletim';
    return 'boletim';
  }
  function radioProgramaAtual(ed){
    const sem=radioDiaSemPregao();
    if(sem)return state.radioPrograma==='plantao'?'plantao':sem;
    if(state.radioPrograma&&RADIO_PROGRAMAS[state.radioPrograma]&&!RADIO_SEM_PREGAO.has(state.radioPrograma))return state.radioPrograma;
    return ed==='fechamento'?'fechamento':ed==='meiodia'?'boletim':'abertura';
  }
  /* v1492: histórico da Rádio separado por usuário; o histórico antigo (do aparelho) vai uma vez para quem estiver logado. */
  function radioHistKey(){let u='local';try{u=(typeof syncOwner==='function'&&syncOwner())||(typeof SESS!=='undefined'&&SESS?.uid)||'local';}catch(_){}return RADIO_HIST_KEY+':'+u;}
  function radioHistoricoLer(){
    try{
      const k=radioHistKey();let raw=localStorage.getItem(k);
      if(raw==null){const velho=localStorage.getItem(RADIO_HIST_KEY);if(velho!=null){localStorage.setItem(k,velho);localStorage.removeItem(RADIO_HIST_KEY);raw=velho;}}
      const arr=JSON.parse(raw||'[]');return Array.isArray(arr)?arr:[];
    }catch(_){return [];}
  }
  function radioHistoricoSalvar(item){
    const atual=radioHistoricoLer().filter(x=>x&&x.roteiro!==item.roteiro);
    atual.unshift(item);
    for(const lim of [10,3,1]){
      try{localStorage.setItem(radioHistKey(),JSON.stringify(atual.slice(0,lim)));return;}catch(_){}
    }
  }
  function pedacosRadio(t){
    const out=[];let cur='';
    for(const f of String(t||'').split(/(?<=[.!?;:])\s+/)){
      if((cur+' '+f).length>2100&&cur){out.push(cur);cur=f;}
      else cur=cur?cur+' '+f:f;
    }
    if(cur)out.push(cur);
    return out.flatMap(x=>x.length>2200?x.match(/[\s\S]{1,2200}/g):[x]);
  }
  function compactarSilenciosPcm16Radio(pcm,rate=24000,maxSilMs=420,alvoSilMs=300,bordaMs=100,limiar=260){
    if(!(pcm instanceof Uint8Array)||pcm.length<400)return pcm;
    const sr=Number(rate)>0?Number(rate):24000;
    const jan=Math.max(1,Math.round(sr*0.02));
    const total=Math.floor(pcm.length/2);
    const dv=new DataView(pcm.buffer,pcm.byteOffset,total*2);
    const blocos=[];
    for(let i=0;i<total;i+=jan){
      const fim=Math.min(total,i+jan);let s=0;
      for(let j=i;j<fim;j++)s+=Math.abs(dv.getInt16(j*2,true));
      blocos.push({ini:i,fim,sil:(s/Math.max(1,fim-i))<limiar});
    }
    const maxB=Math.max(1,Math.round(maxSilMs/20)),alvoB=Math.max(1,Math.round(alvoSilMs/20)),bordaB=Math.max(1,Math.round(bordaMs/20));
    const partes=[];let i=0;
    while(i<blocos.length){
      if(!blocos[i].sil){partes.push(pcm.subarray(blocos[i].ini*2,blocos[i].fim*2));i++;continue;}
      let j=i;while(j<blocos.length&&blocos[j].sil)j++;
      const run=j-i,ehBorda=(i===0||j===blocos.length);
      const manter=ehBorda?Math.min(run,bordaB):(run>maxB?alvoB:run);
      if(manter>0)partes.push(pcm.subarray(blocos[i].ini*2,blocos[i+manter-1].fim*2));
      i=j;
    }
    const n=partes.reduce((a,x)=>a+x.length,0);
    if(n>=pcm.length||n<100)return pcm;
    const out=new Uint8Array(n);let off=0;
    for(const pt of partes){out.set(pt,off);off+=pt.length;}
    return out;
  }
  async function juntarWavRadio(bs){
    const arr=await Promise.all(bs.map(b=>b.arrayBuffer().then(x=>new Uint8Array(x))));
    const hdr=arr[0].slice(0,44);
    const sr=new DataView(hdr.buffer,hdr.byteOffset,44).getUint32(24,true)||24000;
    const d=arr.map(b=>compactarSilenciosPcm16Radio(b.slice(44),sr,420,300,80));
    const n=d.reduce((sum,x)=>sum+x.length,0),o=new Uint8Array(44+n);
    o.set(hdr);
    const v=new DataView(o.buffer);v.setUint32(4,36+n,true);v.setUint32(40,n,true);
    let k=44;for(const x of d){o.set(x,k);k+=x.length;}
    return new Blob([o],{type:'audio/wav'});
  }
  async function buscarTrechoVozRadio(part,voz,jwt,signal){
    const urlVoz='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/voz?t='+encodeURIComponent(part)+'&v='+encodeURIComponent(voz)+'&s=radio';
    let cache=null;
    try{cache=await caches.open(RADIO_CACHE);const hit=await cache.match(urlVoz);if(hit)return await hit.blob();}catch(_){}
    const rv=await w.fetch(urlVoz,{
      headers:{Authorization:'Bearer '+jwt},
      credentials:'omit',referrerPolicy:'no-referrer',
      signal
    });
    if(!rv.ok||!/^audio\//i.test(rv.headers.get('content-type')||'')){
      // v1504: devolve o motivo do servidor (login, limite, voz fora do ar) em vez de um erro mudo.
      let msg='Voz neural indisponível';try{const j=await rv.json();const m=j?.error||j?.erro;if(m)msg=String(m)+(j?.detalhe?' ('+String(j.detalhe).slice(0,90)+')':'');}catch(_){}
      if(rv.status===429)msg='Muitos pedidos de voz em sequência. Aguarde um minuto.';
      throw Error(msg);
    }
    const blob=await rv.blob();
    try{await cache?.put(urlVoz,new Response(blob,{headers:{'Content-Type':blob.type||'audio/wav'}}));}catch(_){}
    return blob;
  }
  function pararRadio(){
    state.radioToken=(state.radioToken||0)+1;
    try{state.radioCtrl?.abort();}catch(_){}
    state.radioCtrl=null;
    if(state.radioAudio){try{state.radioAudio.pause();state.radioAudio.onended=state.radioAudio.onerror=state.radioAudio.ontimeupdate=state.radioAudio.onloadedmetadata=null;state.radioAudio.removeAttribute('src');}catch(_){}state.radioAudio=null;}
    if(state.radioAudioUrl){try{URL.revokeObjectURL(state.radioAudioUrl);}catch(_){}state.radioAudioUrl='';}
    try{w.speechSynthesis?.cancel();}catch(_){}
    state.falando=false;
    state.pausado=false;
    state.radioBusy=false;
    state.radioCur=0;
    state.radioEsperaToque=false;
  }
  const COPOM_DECISOES=['2026-01-28','2026-03-18','2026-04-29','2026-06-17','2026-08-05','2026-09-16','2026-11-04','2026-12-09','2027-01-27','2027-03-17','2027-04-28','2027-06-16','2027-08-04','2027-09-22','2027-10-27','2027-12-08'];
  function traduzirTituloAgenda(t,p){
    let s=String(t||'').trim();
    if(!s)return '';
    if(/^Interest Rate(\s+Decision)?$/i.test(s))return p==='US'?'Decisão de juros (Fed)':p==='BR'?'Decisão do Copom (Taxa Selic)':'Decisão de taxa de juros';
    const reps=[
      [/\bFed\s+Interest\s+Rate\s+Decision\b/gi,'Decisão de juros (Fed)'],
      [/\bInterest\s+Rate\s+Decision\b/gi,p==='US'?'Decisão de juros (Fed)':p==='BR'?'Decisão do Copom (Taxa Selic)':'Decisão de taxa de juros'],
      [/\bFOMC\s+Press\s+Conference\b/gi,'Coletiva do FOMC (Fed)'],
      [/\bFOMC\s+Minutes\b/gi,'Ata do FOMC (Fed)'],
      [/\bExisting\s+Home\s+Sales\b/gi,'Vendas de imóveis usados'],
      [/\bNew\s+Home\s+Sales\b/gi,'Vendas de imóveis novos'],
      [/\bInitial\s+Jobless\s+Claims\b/gi,'Pedidos de auxílio-desemprego'],
      [/\bNon[- ]?Farm\s+Payrolls?\b/gi,'Payroll (emprego EUA)'],
      [/\bCore\s+CPI\b/gi,'Núcleo da inflação (CPI)'],
      [/\bCore\s+PCE\b/gi,'Núcleo do PCE (inflação Fed)'],
      [/\bRetail\s+Sales\b/gi,'Vendas no varejo'],
      [/\bUnemployment\s+Rate\b/gi,'Taxa de desemprego'],
      [/\bConsumer\s+Confidence\b/gi,'Confiança do consumidor'],
      [/\bGDP\b/gi,'PIB']
    ];
    for(const [rx,rep] of reps)s=s.replace(rx,rep);
    return s;
  }
  function selecionarAgendaRadio(ed,context,nowMs){
    const agora=Number.isFinite(nowMs)?nowMs:Date.now();
    const hojeIso=new Date(agora).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const agAlvo=(ed==='fechamento'||ed==='fimdesemana'||(typeof radioDiaSemPregao==='function'&&radioDiaSemPregao(context)))&&context?.b3?.nextDate?context.b3.nextDate:hojeIso;
    const critRx=/copom|selic|fomc|fed\b|interest rate|decis[aã]o de juros|juros|ipca|\bcpi\b|\bpce\b|payroll|\bpib\b|\bgdp\b/i;
    const peso=e=>{
      const s=String(e?.t||'');
      if(/copom|selic|fomc|interest rate|decis[aã]o de juros/i.test(s))return 3;
      if(/ipca|\bcpi\b|\bpce\b|payroll|\bpib\b|\bgdp\b/i.test(s))return 2;
      return 1;
    };
    const lista=(state.agenda?.eventos||[]).filter(e=>e&&/^(BR|US)$/.test(e.p)&&e.em&&(Number(e.imp)>=1||critRx.test(String(e.t||'')))).map(e=>{const t=traduzirTituloAgenda(e.t,e.p),R=typeof w!=='undefined'?w.DiarioRadioEditorial:null;return {...e,t:R?R.nomeDado(t,e.p):t};});
    const diasChecar=[hojeIso,agAlvo].filter((v,i,a)=>v&&a.indexOf(v)===i);
    for(const dia of diasChecar){
      if(COPOM_DECISOES.includes(dia)){
        const temCopom=lista.some(e=>e.p==='BR'&&new Date(e.em).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===dia&&/copom|selic/i.test(String(e.t||'')));
        if(!temCopom)lista.push({id:'copom-'+dia,p:'BR',t:'Decisão do Copom (Taxa Selic)',em:dia+'T18:30:00-03:00',imp:3});
      }
    }
    const enriquecidos=lista.map(e=>{
      const ts=Date.parse(e.em);
      if(!Number.isFinite(ts))return null;
      const diaIso=new Date(ts).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const hora=new Date(ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
      const diaBr=diaIso.slice(8,10)+'/'+diaIso.slice(5,7);
      return {...e,ts,diaIso,hora,diaBr,peso:peso(e)};
    }).filter(e=>e&&e.diaIso>=hojeIso);// v1713: no fechamento o alvo é o próximo pregão, e o corte por ele apagava o que saiu hoje
    const ordenar=(arr,lim)=>arr.slice().sort((a,b)=>(b.peso-a.peso)||(a.ts-b.ts)).slice(0,lim).sort((a,b)=>a.ts-b.ts);
    const proxHoje=ordenar(enriquecidos.filter(e=>e.diaIso===hojeIso&&e.ts>agora),5);
    const divHoje=ordenar(enriquecidos.filter(e=>e.diaIso===hojeIso&&e.ts<=agora),4);
    const proxDias=ordenar(enriquecidos.filter(e=>e.diaIso>hojeIso&&(e.diaIso>=agAlvo||e.p==='US')),4);
    const fmtRadio=(e,comDia)=>{
      const extra=(e.atual!=null&&e.atual!==''?' · atual '+e.atual:'')+(e.proj!=null&&e.proj!==''?' · projeção de '+e.proj:'')+(e.ant!=null&&e.ant!==''?' · anterior '+e.ant:'');
      return (comDia?e.diaBr+' ':'')+e.hora+' ['+e.p+'] '+String(e.t||'').slice(0,55)+extra;
    };
    const proximos=agAlvo>hojeIso
      ?proxDias.map(e=>fmtRadio(e,true))
      :[...proxHoje.map(e=>fmtRadio(e,false)),...(proxHoje.length<3?proxDias.slice(0,3-proxHoje.length).map(e=>fmtRadio(e,true)):[])];
    const divulgados=divHoje.map(e=>fmtRadio(e,false));
    const schwartz=[];
    if(agAlvo>hojeIso){
      for(const e of proxDias.slice(0,4))schwartz.push(fmtRadio(e,true));
    }else{
      for(const e of proxHoje.slice(0,4))schwartz.push(fmtRadio(e,false));
      for(const e of divHoje){if(schwartz.length<4)schwartz.push('✓ '+fmtRadio(e,false));}
      for(const e of proxDias){if(schwartz.length<4)schwartz.push(fmtRadio(e,true));}
    }
    const RE=typeof w!=='undefined'?w.DiarioRadioEditorial:null;
    return {proximos,divulgados,schwartz,surpresas:RE?RE.surpresas(divHoje):[]};
  }
  function normalizarSchwartzItemRadio(reg){
    if(!reg||typeof reg!=='object')return null;
    if(reg.schwartz20&&typeof reg.schwartz20==='object')return reg.schwartz20;
    const em=Date.parse(reg.em||'');
    const hora=Number.isFinite(em)?new Date(em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):'';
    const reacaoTxt=Array.isArray(reg.reacao)&&reg.reacao.length
      ?reg.reacao.map(x=>x.n+' '+(x.v>0?'+':'')+String(x.v).replace('.',',')+(x.pb?' pb':'%')).join('; ')
      :'Ainda sem cotações pós-divulgação suficientes.';
    return {
      versao:1,
      id:String(reg.id||''),
      chave_idempotencia:String(reg.id||'')+':'+String(reg.atual??''),
      indicador:traduzirTituloAgenda(reg.t||reg.orig||'',reg.p),
      pais:reg.p||'',
      codigo_pais:reg.p||'',
      em:reg.em||'',
      hora_brasilia:hora,
      fato:(traduzirTituloAgenda(reg.t||reg.orig||'',reg.p))+' veio em '+String(reg.atual??'—')+(reg.escala||reg.un||'')+'; anterior em '+String(reg.ant??'—')+(reg.escala||reg.un||''),
      expectativa:reg.proj!=null?'Consenso esperado de '+String(reg.proj)+(reg.escala||reg.un||''):'Sem consenso publicado.',
      surpresa:reg.est?.surpresa!=null?(reg.est.surpresa>0?'+':'')+String(reg.est.surpresa).replace('.',',')+(reg.un==='%'?' p.p.':(reg.escala||'')):'Sem consenso publicado.',
      amostra_n:reg.est?.n??0,
      amostra_pequena:(reg.est?.n??0)<10,
      historico:reg.hist?.ativos?.length?'Amostra de '+reg.hist.n+' divulgações anteriores no mesmo sentido.':'Amostra histórica limitada.',
      reacao_atual:reacaoTxt,
      classificacao:{codigo:Array.isArray(reg.reacao)&&reg.reacao.length>=2?'CONFLITO MACRO':'REAÇÃO INCOMPLETA',justificativa:'Classificação inferida a partir dos dados armazenados.'},
      interpretacao:reg.leitura?.interpretacao||reg.leitura?.texto||'Sem interpretação adicional registrada.',
      conclusao:reg.leitura?.conclusao||'Aguardando confirmação adicional dos mercados.',
      confirma:reg.leitura?.confirma||'',
      invalida:reg.leitura?.invalida||'',
      risco:reg.leitura?.risco||'',
      plantao_elegivel:Boolean(reg.grande||(reg.est?.z!=null&&Math.abs(reg.est.z)>=1.5))
    };
  }
  function obterAnalisesSchwartzRadio(progKey,nowMs){
    const agora=Number.isFinite(nowMs)?nowMs:Date.now();
    const hojeIso=new Date(agora).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const itens=Array.isArray(state.dadosSaiu?.itens)?state.dadosSaiu.itens:[];
    const vistos=new Set();
    const doDia=[];
    for(const reg of itens){
      const sw=normalizarSchwartzItemRadio(reg);
      if(!sw||!sw.indicador)continue;
      const chave=sw.chave_idempotencia||(sw.id+':'+sw.em);
      if(vistos.has(chave))continue;
      const ts=Date.parse(sw.em||reg.em||'');
      if(!Number.isFinite(ts))continue;
      const dia=new Date(ts).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      if(dia!==hojeIso&&!(progKey==='abertura'&&agora-ts<=18*3600e3))continue;
      vistos.add(chave);
      doDia.push({...sw,_ts:ts});
    }
    doDia.sort((a,b)=>(Number(b.plantao_elegivel)-Number(a.plantao_elegivel))||(b._ts-a._ts));
    const lim=progKey==='fechamento'?4:progKey==='plantao'?2:3;
    const lista=doDia.slice(0,lim).map(({_ts,...rest})=>rest);
    const plantaoElegivel=doDia.find(x=>x.plantao_elegivel)||null;
    return {lista,plantaoElegivel};
  }
  function radioHistoricoAtualizarStatus(statusAudio){
    try{
      const arr=radioHistoricoLer();
      if(arr.length){arr[0].statusAudio=statusAudio;localStorage.setItem(radioHistKey(),JSON.stringify(arr.slice(0,12)));}
    }catch(_){}
  }
  async function enviarRadioTelegram(ed){
    if(state.radioTgStatus==='enviando')return;
    state.radioTgStatus='enviando';
    state.radioTgErro='';
    repaint();
    try{
      const context=w.DiarioSessoes?.context();
      const edUse=ed||state.edicaoManual||edicaoAuto(context);
      const progKey=radioProgramaAtual(edUse);
      const progMeta=RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.boletim;
      const horaSP=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
      const hojeIso=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      if(!state.radioAudioBlob){
        let roteiro=state.radioRoteiro||radioHistoricoLer()[0]?.roteiro||'';
        if(!roteiro){
          const futUS=futurosEuaStatus(),p=pulsoDoisMercados(),m=mercadoPlan(),pil=pilulaDia();
          const swSel=obterAnalisesSchwartzRadio(progKey);
          const agSel=selecionarAgendaRadio(edUse,context);
          const topNews=timeline().filter(e=>e.prioridade==='alta').slice(0,5).map(e=>tit(e)).join('. ');
          roteiro=montarRoteiroLocalRadio(edUse,p,m,context,futUS,agSel,topNews,'','',pil,horaSP,radioFormatoAtual(),progKey,swSel.lista);
          state.radioRoteiro=roteiro;
          if(!state.radioManchete)state.radioManchete=p.riskLabel?(progMeta.nome+' · '+p.riskLabel):progMeta.nome;
        }
        let jwt='';
        try{if(typeof tok==='function')await tok();jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';}catch(_){}
        if(jwt.length<40)throw new Error('Faça login no app para gerar o áudio da Rádio e enviar ao Telegram.');
        const voz=radioVozAtual();
        const parts=pedacosRadio(roteiro);
        const blobs=await Promise.all(parts.map(part=>buscarTrechoVozRadio(part,voz,jwt,AbortSignal.timeout(100000))));
        if(!blobs.length)throw new Error('Voz neural indisponível no momento.');
        state.radioAudioBlob=blobs.length>1?await juntarWavRadio(blobs):blobs[0];
      }
      const audioBase64=await new Promise((resolve,reject)=>{
        const fr=new FileReader();
        fr.onload=()=>resolve(String(fr.result||'').split(',')[1]||'');
        fr.onerror=()=>reject(new Error('Falha ao ler áudio'));
        fr.readAsDataURL(state.radioAudioBlob);
      });
      if(!audioBase64)throw new Error('Áudio vazio');
      const progNome=progMeta.nome;
      const res=await w.fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/audio',{
        method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          // v1493: id fixo por dia, programa e texto; o mesmo áudio não sai duas vezes no canal.
          id:w.DiarioContextoEditorial?w.DiarioContextoEditorial.idAudioTelegram(hojeIso,progKey,state.radioRoteiro||''):undefined,
          filename:'radio-do-pregao-'+progKey+'-'+hojeIso+'.wav',
          title:progNome+' · '+horaSP,
          performer:'Rádio do Pregão 2.0 · Diário de Trader',
          caption:'<b>🎙️ '+progNome+' · '+horaSP+'</b>'+(state.radioManchete?'\n'+String(state.radioManchete).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'):''),
          audioBase64
        }),
        signal:AbortSignal.timeout(45000)
      });
      const j=await res.json().catch(()=>({}));
      if(!res.ok||!j.ok)throw new Error(j.erro||j.motivo||'Falha no envio');
      state.radioTgStatus='ok';
      state.radioTgErro='';
    }catch(err){
      state.radioTgStatus='erro';
      state.radioTgErro=String(err?.message||'Falha ao enviar áudio para o Telegram');
    }
    repaint();
  }
  /** v1710: ligações entre ativos para a Rádio. Só entra variação de agora ou do pregão de hoje já encerrado. */
  function ligacoesRadio(p){
    const RE=w.DiarioRadioEditorial;if(!RE)return [];
    const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}),b3=!!p.abertos?.b3Aberto,todos=[...(p.br||[]),...(p.us||[]),...(p.cripto||[])];
    const doPulso={IBOV:/^IBOV$/,USDBRL:/^USD\/BRL$/,DXY:/^DXY$/,SPX:/^S&P 500$/,NASDAQ:/^Nasdaq Composite$/,BRENT:/^Brent$/,MINERIO:/FEF2!/,BTC:/^BTC$/};
    const q=k=>{
      if(doPulso[k]){const x=todos.find(i=>doPulso[k].test(i.n));return x&&x.usavel!==false&&x.sessao!=='UNAVAILABLE'&&(x.atual!==false||x.sessaoData===hoje)?x.d1:null;}
      let c=null;try{c=w.DiarioPreco?.get(k,'BR')||null;}catch(_){}
      const t=Date.parse(c?.at||'');
      return c&&Number.isFinite(t)&&new Date(t).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===hoje?c.d1:null;
    };
    return RE.ligacoes(q,{passado:!b3});
  }
  function normalizarTextoRadio(texto,glossarioExtra){
    let t=String(texto||'');
    const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    const EXT={
      0:'zero',1:'um',2:'dois',3:'três',4:'quatro',5:'cinco',6:'seis',7:'sete',8:'oito',9:'nove',
      10:'dez',11:'onze',12:'doze',13:'treze',14:'quatorze',15:'quinze',16:'dezesseis',17:'dezessete',18:'dezoito',19:'dezenove',
      20:'vinte',30:'trinta',40:'quarenta',50:'cinquenta',60:'sessenta',70:'setenta',80:'oitenta',90:'noventa'
    };
    const numExt=n=>{
      const v=Number(n);
      if(!Number.isFinite(v)||v<0||v>99||!Number.isInteger(v))return String(n);
      if(EXT[v])return EXT[v];
      const d=Math.floor(v/10)*10,u=v%10;
      return EXT[d]+' e '+EXT[u];
    };
    const decExt=dec=>{
      const s=String(dec||'');
      if(s.length===2&&s[0]==='0')return 'zero '+numExt(Number(s[1]));
      const v=Number(s);
      if(Number.isInteger(v)&&v>=0&&v<=99)return numExt(v);
      return s;
    };
    // Glossário editável de pronúncia PT-BR para mercado financeiro (v1412)
    const mapas=[
      [/\(\s*proj\.?\s*([^)]+)\)/gi,', projeção de $1'],
      [/\bproj\.?(?=\s*[+−-]?\d)/gi,'projeção de '],
      [/\bproj\.(?!\w)/gi,'projeção'],
      [/\bp\.p\.(?!\w)/gi,'pontos percentuais'],
      [/\bpb\b/g,'pontos-base'],
      [/\bYoY\b/gi,'na comparação anual'],
      [/\bMoM\b/gi,'na comparação mensal'],
      [/\bQoQ\b/gi,'na comparação trimestral'],
      [/\bUSD\s*\/\s*BRL\b/gi,'dólar'],
      [/\bIBOV\b/gi,'Ibovespa'],
      [/\bS&P\s*500\b/gi,'S&P quinhentos'],
      [/\bS&P\s*fut(?:\.|\b)/gi,'futuro do S&P quinhentos'],
      [/\bNasdaq\s*fut(?:\.|\b)/gi,'futuro da Nasdaq'],
      [/\bDow\s*fut(?:\.|\b)/gi,'futuro do Dow Jones'],
      [/\bNasdaq\s*Composite\b/gi,'Nasdaq'],
      [/\bSGX\s*FEF2!?/gi,'minério de ferro em Singapura'],
      [/(?:índice\s+dólar\s*\(?\s*)?\bDXY\b\)?/gi,'índice dólar'],
      [/\bIPCA-15\b/gi,'IPCA quinze'],
      [/\bTreasury\s*10\s*anos\b/gi,'título do Tesouro americano de dez anos'],
      [/\bTreasury\s*2\s*anos\b/gi,'título do Tesouro americano de dois anos'],
      [/\bTreasuries\b/gi,'títulos do Tesouro americano'],
      [/\bTreasury\b/gi,'Tesouro americano'],
      [/\bUS10Y\b/gi,'título do Tesouro americano de dez anos'],
      [/\bUS2Y\b/gi,'título do Tesouro americano de dois anos'],
      [/\bEWZ\b/gi,'E T F brasileiro em Nova York'],
      [/(?<!petróleo )\bWTI\b/gi,'petróleo W T I'],[/\bpetróleo WTI\b/gi,'petróleo W T I'],
      [/(?<!petróleo )\bBrent\b/gi,'petróleo Brent'],
      [/\bBTC\b/gi,'Bitcoin'],
      [/\bETH\b/gi,'Ethereum'],
      [/\bSOL\b/gi,'Solana'],
      [/\bDI1\b/gi,'juros futuros'],
      [/\bCPI\b/g,'C P I'],
      [/\bPCE\b/g,'P C E'],
      [/\bFOMC\b/g,'F O M C'],
      [/\bFed\b/g,'Federal Reserve'],
      [/\(Risk-On\)/gi,''],
      [/\(Risk-Off\)/gi,''],
      [/\(ref\.\)/gi,''],
      [/\[US\]/gi,'nos Estados Unidos,'],
      [/\[BR\]/gi,'no Brasil,']
    ];
    if(Array.isArray(glossarioExtra)){
      for(const item of glossarioExtra){
        if(Array.isArray(item)&&item.length>=2)mapas.push(item);
      }
    }
    for(const [rx,rep] of mapas)t=t.replace(rx,rep);
    // Datas DD/MM -> "dia 10 de dezembro"
    t=t.replace(/\b(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\b/g,(_,d,m)=>'dia '+Number(d)+' de '+MESES[Number(m)-1]);
    // Percentuais com vírgula/ponto em formato falado natural (compatível com TTS PT-BR e contrato v1406)
    t=t.replace(/([+−-]\s*)?(\d*)[,.](\d+)\s*%/g,(_,sigRaw,intP,decP)=>{
      const sig=String(sigRaw||'').trim();
      const iStr=(!intP||intP==='0')?'zero':intP;
      const num=iStr+' vírgula '+decP+' por cento';
      if(sig==='+')return 'alta de '+num;
      if(sig==='-'||sig==='−')return 'queda de '+num;
      return num;
    });
    t=t.replace(/([+−-]\s*)?(\d+)\s*%/g,(_,sigRaw,intP)=>{
      const sig=String(sigRaw||'').trim();
      const iStr=intP==='0'?'zero':intP;
      if(sig==='+')return 'alta de '+iStr+' por cento';
      if(sig==='-'||sig==='−')return 'queda de '+iStr+' por cento';
      return iStr+' por cento';
    });
    // Horários naturais em português brasileiro (10:12 -> dez horas e doze minutos; 10:30 -> dez e meia; 14:00 -> quatorze horas)
    t=t.replace(/\b(\d{1,2}):00\b/g,(_,h)=>{
      const hv=Number(h);
      if(hv===12)return 'meio-dia';
      if(hv===0)return 'meia-noite';
      return numExt(hv)+' horas';
    });
    t=t.replace(/\b(\d{1,2}):30\b/g,(_,h)=>numExt(Number(h))+' e meia');
    t=t.replace(/\b(\d{1,2}):(\d{2})\b/g,(_,h,m)=>numExt(Number(h))+' horas e '+numExt(Number(m))+' minutos');
    return t.replace(/[|·•🎯🔔🧭🔗✦🎙️⏹📻🔴🗣️⏸▶🔁🕒⏳]/g,', ').replace(/\*+/g,'').replace(/\(\s*,/g,'(').replace(/,\s*,+/g,',').replace(/\s{2,}/g,' ').replace(/\s+([.,;!?])/g,'$1').trim();
  }
  function montarRoteiroLocalRadio(ed,p,m,c,futUS,agObj,topNews,alsTxt,gatTxt,pil,horaSP,formato,progKey,swLista,bomDiaEd,ctxEd){
    const swArr=Array.isArray(swLista)?swLista:[];
    const agProx=Array.isArray(agObj)?agObj:(agObj?.proximos||[]);
    const agDiv=Array.isArray(agObj)?[]:(agObj?.divulgados||[]);
    const ab=p.abertos||(typeof mercadosAbertosAgora==='function'?mercadosAbertosAgora(c,futUS):{b3Aberto:true,usAberto:true,futurosAberto:true});
    const progNome=(RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.abertura).nome;

    // v1474: cada item é narrado no tempo da sua sessão (fechamento anterior no passado, atraso dito como atraso).
    const hojeSP=(typeof w!=='undefined'&&w.DiarioSessoes?.local?.(Date.now(),'America/Sao_Paulo')?.date)||'';
    const ontemSP=hojeSP?new Date(Date.parse(hojeSP+'T12:00:00Z')-86400000).toISOString().slice(0,10):'';
    const quandoFalado=d=>!d?'no último pregão':d===hojeSP?'hoje':d===ontemSP?'ontem':'no pregão de '+d.slice(8,10)+'/'+d.slice(5,7);
    // Sem classificação central (dado antigo), índice à vista com a praça fechada é tratado como fechamento anterior.
    const semSessao=(x,grupo)=>x.sessao?x:((grupo==='us'&&/^(S&P|Nasdaq|Dow)/i.test(x.n)&&!/fut/i.test(x.n)&&!ab.usAberto)||(grupo==='br'&&/^IBOV/i.test(x.n)&&!ab.b3Aberto)||(grupo==='futuros'&&!ab.futurosAberto))?{...x,sessao:'LAST_CLOSE',atual:false}:x;
    const usar=(arr,grupo)=>(arr||[]).filter(x=>x&&x.usavel!==false).map(x=>semSessao(x,grupo));
    const fmtItem=x=>{
      const nome=normalizarTextoRadio(x.falado||x.n);
      const val=Math.abs(Number(x.d1)).toFixed(2).replace('.',',')+'%';
      const dir=x.d1>0.04?'alta de ':x.d1<-0.04?'recuo de ':'estabilidade em ';
      if(x.sessao==='LAST_CLOSE')return nome+' fechou '+quandoFalado(x.sessaoData)+' em '+dir+val;
      if(x.sessao==='DELAYED')return nome+' em '+dir+val+', cotação com atraso'+(x.atrasoMin?' de '+x.atrasoMin+' minutos':'');
      if(x.sessao==='PRE_MARKET')return nome+' em '+dir+val+' no pré-mercado';
      if(x.sessao==='AFTER_HOURS')return nome+' em '+dir+val+' no pós-mercado';
      return nome+' em '+dir+val;
    };

    // Hierarquia de notícias + filtro de duplicatas e manchetes em inglês cru
    const priorizarNoticias=txt=>{
      const brutas=String(txt||'').split(/(?:\.|\n|;)+/).map(s=>s.trim()).filter(s=>s.length>12);
      const ehIngles=s=>/\b(beats|earnings|revenue|guidance|stocks|shares|fed holds|wall street|rally|drops|surges|issues strong)\b/i.test(s)&&!/\b(de|da|do|em|para|com|que|ap[oó]s|juros|bolsa|selic|copom|d[oó]lar)\b/i.test(s);
      const pesoN=s=>{
        if(/copom|selic|fed|fomc|banco central|juros|bce|boj/i.test(s))return 6;
        if(/infla[çc]|ipca|cpi|pce|payroll|emprego|desemprego/i.test(s))return 5;
        if(/pib|gdp|pmi|varejo|atividade|produ[çc][ãa]o/i.test(s))return 4;
        if(/guerra|geopol[ií]t|tarifa|san[çc]|petr[oó]leo|opep|china/i.test(s))return 3;
        if(/lucro|balan[çc]o|receita|dividendo|xp|btg|petrobras|vale/i.test(s))return 2;
        return 1;
      };
      const pt=brutas.filter(s=>!ehIngles(s));
      const base=pt.length?pt:brutas;
      const vistos=new Set();
      const unicas=[];
      for(const s of base){
        const k=s.toLowerCase().replace(/[^a-z0-9áéíóúãõç]+/g,' ').trim().slice(0,42);
        if(!k||vistos.has(k))continue;
        vistos.add(k);
        unicas.push({s,w:pesoN(s)});
      }
      unicas.sort((a,b)=>b.w-a.w);
      return unicas.slice(0,3).map(x=>x.s);
    };

    // Agrupa agenda por data/horário e explica relevância como comentarista
    const explicarIndicador=nome=>{
      const s=String(nome||'');
      if(/copom|selic/i.test(s))return 'que define a taxa básica de juros do Brasil e orienta a curva de juros, o dólar e a bolsa brasileira';
      if(/fed|fomc|interest rate|decis[ãa]o de juros/i.test(s))return 'que define o custo global do dinheiro e costuma movimentar diretamente o dólar, os títulos do Tesouro americano e as bolsas globais';
      if(/cpi|ipca|pce|infla/i.test(s))return 'que mede a pressão inflacionária e influencia diretamente as apostas sobre os próximos passos dos bancos centrais';
      if(/payroll|emprego|desemprego/i.test(s))return 'que retrata o ritmo do mercado de trabalho e ajuda a calibrar o espaço para a política monetária';
      if(/pib|gdp|varejo|pmi/i.test(s))return 'que sinaliza o ritmo da atividade econômica e o apetite a risco nos mercados';
      return 'que merece atenção pela sensibilidade dos juros e das moedas';
    };
    const narrarAgendaGrupo=itens=>{
      if(!itens.length)return '';
      const grupos=new Map();
      for(const raw of itens){
        const m=String(raw||'').match(/^(?:(\d{2}\/\d{2})\s+)?(\d{1,2}:\d{2})\s+\[([A-Z]{2})\]\s+(.+)$/);
        if(!m){
          const k='geral';
          if(!grupos.has(k))grupos.set(k,{dia:'',hora:'',pais:'',itens:[]});
          grupos.get(k).itens.push(String(raw||''));
          continue;
        }
        const [,dia='',hora,pais,resto]=m;
        const k=(dia||'')+'|'+hora+'|'+pais;
        if(!grupos.has(k))grupos.set(k,{dia,hora,pais,itens:[]});
        grupos.get(k).itens.push(resto);
      }
      const frases=[];
      for(const g of grupos.values()){
        const local=g.pais==='US'?'nos Estados Unidos':g.pais==='BR'?'no Brasil':g.pais?('em '+g.pais):'';
        const quando=(g.dia?('no '+g.dia+', '):'')+(g.hora?('às '+g.hora):'');
        const listaNomes=g.itens.slice(0,3).join('; ');
        const contexto=explicarIndicador(listaNomes);
        frases.push((quando?(quando+' '):'')+(local?(local+', '):'')+(g.itens.length>1?'saem ':'tem ')+listaNomes+', '+contexto);
      }
      return frases.join('. Em seguida, ');
    };

    const partes=['No ar, '+progNome+' na Rádio do Pregão, agora são '+horaSP+' em Brasília.'];
    // v1493: continuidade entre edições do mesmo dia (retoma sem repetir).
    const CEd=ctxEd&&typeof w!=='undefined'?w.DiarioContextoEditorial:null;
    if(CEd&&ctxEd&&progKey!=='abertura'){
      const ant=(ctxEd.memoria||[]).slice(-1)[0];
      if(ant&&ant.manchete)partes.push('Na edição das '+ant.hora+', a Rádio destacou: '+String(ant.manchete).replace(/[.]$/,'')+'. Veja o que mudou desde então.');
    }

    if(progKey==='plantao'){
      if(swArr.length){
        const sw=swArr[0];
        const mudTxt=sw.mudanca_economica?.mudanca_efetiva?.resumo?' '+sw.mudanca_economica.mudanca_efetiva.resumo:'';
        const munTxt=sw.munger?.premissa_mais_fragil?' Pelo contraponto do Munger, '+sw.munger.premissa_mais_fragil:'';
        partes.push('Plantão econômico Schwartz: às '+(sw.hora_brasilia||'hoje')+', '+sw.fato+' '+sw.expectativa+' A surpresa ficou em '+sw.surpresa+'.'+mudTxt+' Na reação dos mercados, '+sw.reacao_atual+', com classificação de '+(sw.classificacao?.codigo||'Reação incompleta')+'. '+sw.interpretacao+' '+sw.conclusao+munTxt);
      }
      const nPrio=priorizarNoticias(topNews);
      if(nPrio.length)partes.push('Entre os destaques urgentes do noticiário, '+nPrio.join('. Além disso, ')+'.');
      if(gatTxt)partes.push(gatTxt);
      if(alsTxt)partes.push(alsTxt);
      if(p.divergencia)partes.push(p.divergencia+'.');
      if(agDiv.length)partes.push('Mais cedo na agenda, já foram divulgados: '+narrarAgendaGrupo(agDiv)+'.');
      if(agProx.length)partes.push('Nos próximos horários críticos da agenda, '+narrarAgendaGrupo(agProx)+'.');
      if(m.nome&&!/insuficiente|Sem leitura/i.test(m.nome))partes.push('Na leitura consolidada dos mercados abertos, o cenário aponta '+m.nome+'.');
      partes.push('Este foi o Plantão da Rádio do Pregão.');
      return normalizarTextoRadio(partes.join(' '));
    }

    // 1. Abertura — humor, contexto geral e tese compartilhada do Bom Dia Mercado (v1413)
    if(bomDiaEd&&typeof bomDiaEd==='object'&&bomDiaEd.tesePrincipal){
      partes.push(String(bomDiaEd.tesePrincipal).replace(/<[^>]+>/g,'').trim());
    }
    if(p.riskLabel){
      const sc=p.riskScore!=null?(p.riskScore>0?Math.abs(p.riskScore)+' pontos positivos':p.riskScore<0?Math.abs(p.riskScore)+' pontos negativos':'zero ponto'):'';
      partes.push('O termômetro global dos mercados abertos aponta '+p.riskLabel+(sc?', marcando '+sc:'')+'.');
    }

    // 2. Panorama internacional e Futuros americanos (com liderança e contexto)
    // v1710: com Nova York aberta os futuros repetem o índice; ficam de fora.
    const LIG=ctxEd?.ligacoes||[],RE=typeof w!=='undefined'?w.DiarioRadioEditorial:null;
    if(RE&&LIG.length)partes.push(LIG.slice(0,formato==='programa'?4:3).map(RE.linhaLigacao).join(' '),'Os preços mostram o movimento, não a causa.');
    const futOk=LIG.length&&ab.usAberto?[]:usar(p.futuros,'futuros'),futAgora=futOk.filter(x=>x.atual!==false);
    if(futAgora.length){
      const ord=[...futAgora].sort((a,b)=>Math.abs(Number(b.d1||0))-Math.abs(Number(a.d1||0)));
      const lider=ord[0],resto=futAgora.filter(x=>x!==lider);
      const todosPos=futAgora.every(x=>x.d1>0.02),todosNeg=futAgora.every(x=>x.d1<-0.02);
      const tom=todosPos?'em terreno positivo':todosNeg?'sob pressão vendedora':'sem direção única';
      partes.push('Nos futuros americanos, que negociam agora, os contratos operam '+tom+', liderados pelo '+fmtItem(lider)+(resto.length?', enquanto '+resto.map(fmtItem).join(' e '):'')+'.');
    }else if(futOk.length){
      partes.push('Os futuros americanos estão sem negociação neste horário. No último ajuste, '+futOk.map(fmtItem).join(' e ')+'.');
    }
    const usOk=LIG.length&&ab.usAberto?[]:usar(p.us,'us'),usAgora=usOk.filter(x=>x.atual!==false),usFech=usOk.filter(x=>x.atual===false);
    const lim=formato==='programa'?usOk.length:4;
    if(usAgora.length)partes.push((ab.usAberto?'Nas bolsas e commodities lá fora, ':'Lá fora, neste momento, ')+usAgora.slice(0,lim).map(fmtItem).join(', ')+'.');
    if(usFech.length)partes.push('Na última referência disponível, '+usFech.slice(0,lim).map(fmtItem).join(', ')+'.');
    if(futAgora.length&&usFech.some(x=>/^(S&P|Nasdaq|Dow)/i.test(x.n)))partes.push('Vale separar os períodos: os futuros mostram o movimento de agora, e os índices à vista ainda refletem o fechamento anterior.');
    if(p.cripto.length&&!LIG.some(l=>/Bitcoin/.test(l.fato))){
      const ordC=[...p.cripto].sort((a,b)=>Math.abs(Number(b.d1||0))-Math.abs(Number(a.d1||0)));
      partes.push('Já no mercado de criptomoedas, que opera vinte e quatro horas, o destaque fica para '+fmtItem(ordC[0])+(ordC.length>1?', seguido por '+ordC.slice(1).map(fmtItem).join(' e '):'')+'.');
    }

    // 3. Destaques macroeconômicos (Schwartz 2.0 + Munger)
    if(swArr.length){
      const swTxt=swArr.slice(0,2).map(sw=>{
        const mud=sw.mudanca_economica?.mudanca_efetiva?.resumo?' '+sw.mudanca_economica.mudanca_efetiva.resumo:'';
        const mun=sw.munger?.premissa_mais_fragil?' Como contraponto crítico, Munger alerta: '+sw.munger.premissa_mais_fragil:'';
        return 'No destaque macroeconômico do Schwartz, '+sw.fato+' '+sw.expectativa+' A surpresa ficou em '+sw.surpresa+'.'+mud+' Classificação da reação: '+(sw.classificacao?.codigo||'Reação incompleta')+'. '+sw.conclusao+mun;
      }).join(' ');
      partes.push(swTxt);
    }

    // 4. Brasil
    const brOk=usar(p.br,'br').filter(x=>!(x.n==='IBOV'&&LIG.some(l=>/Ibovespa/.test(l.fato)))&&!(x.n==='USD/BRL'&&LIG.some(l=>/contra o real/.test(l.fato))));
    if(brOk.length){
      const ibv=brOk.find(x=>x.n==='IBOV'&&x.atual!==false),dol=brOk.find(x=>x.n==='USD/BRL'&&x.atual!==false);
      if(ab.b3Aberto&&ibv&&dol&&ibv.d1>0&&dol.d1<0){
        partes.push('Voltando ao Brasil, com a B3 em negociação, o pregão mostra apetite a risco, com '+fmtItem(ibv)+' e '+fmtItem(dol)+'.');
      }else{
        partes.push((ab.b3Aberto?'Voltando ao Brasil, com a B3 aberta, ':(typeof RADIO_SEM_PREGAO!=='undefined'&&RADIO_SEM_PREGAO.has(progKey))?'Voltando ao Brasil, sem pregão na B3 hoje, ':'Voltando ao Brasil, com a B3 fechada neste horário, ')+brOk.map(fmtItem).join(' e ')+'.');
      }
    }

    // v1493: pontos do Ibov, sentimento e estudos, só com o que o app já mediu.
    if(CEd&&ctxEd){
      for(const l of CEd.linhasContribuicao(ctxEd.contribuicao))partes.push(l);
      const ibvVar=(p.br||[]).find(x=>x&&x.n==='IBOV'&&x.atual!==false)?.d1;
      for(const l of CEd.linhasSentimento(ctxEd.sentimento,Number(ibvVar)))partes.push(l);
      for(const e of (ctxEd.estudos||[]))partes.push('Como contexto, e não previsão: '+e.frase);
    }
    const nPrio=priorizarNoticias(topNews);
    if(nPrio.length)partes.push('No noticiário prioritário do dia, o foco recai sobre '+nPrio.join('. Também entra no radar: ')+'.');
    if(p.divergencia)partes.push('Um ponto de atenção técnica é que '+p.divergencia+'.');
    if(gatTxt)partes.push(gatTxt);
    if(alsTxt)partes.push(alsTxt);

    // 5. Agenda econômica apresentada como comentarista
    if(RE&&agObj?.surpresas?.length&&!swArr.length)partes.push(agObj.surpresas.slice(0,3).map(RE.linhaSurpresa).join(' '));
    else if(agDiv.length&&!swArr.length)partes.push('Mais cedo na agenda econômica, '+narrarAgendaGrupo(agDiv)+'.');
    if(agProx.length)partes.push('Olhando para a agenda econômica à frente, '+narrarAgendaGrupo(agProx)+'.');

    if(CEd&&ctxEd&&progKey==='fechamento')for(const l of CEd.linhasRetrospectiva(ctxEd.hipoteses))partes.push(l);
    // 6. O que observar + fechamento
    const riscoEd=bomDiaEd&&typeof bomDiaEd==='object'&&bomDiaEd.riscoPrincipal?(' '+String(bomDiaEd.riscoPrincipal).replace(/<[^>]+>/g,'').trim()):'';
    partes.push((LIG.length?(ab.b3Aberto?'Até o fim da sessão, ':'Na próxima sessão, ')+'vale ver se o Ibovespa e o dólar sustentam esse comportamento: se sustentarem, a leitura ganha força; se virarem, ela perde valor.':'')+riscoEd+' Você ouviu a Rádio do Pregão do Diário de Trader, com gestão de risco sempre e bons negócios.');
    return normalizarTextoRadio(partes.join(' '));
  }
  async function reproduzirTextoRadio(roteiro,voz,myTok,ctrl,audioEl){
    let jwt='';
    try{if(typeof tok==='function')await tok();jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';}catch(_){}
    if(myTok!==state.radioToken)return;
    if(jwt.length>=40){
      let a=null;
      try{
        const partes=pedacosRadio(roteiro);
        const blobs=await Promise.all(partes.map(part=>buscarTrechoVozRadio(part,voz,jwt,AbortSignal.any([ctrl.signal,AbortSignal.timeout(100000)]))));
        if(myTok!==state.radioToken)return;
        const finalBlob=blobs.length>1?await juntarWavRadio(blobs):blobs[0];
        if(myTok!==state.radioToken)return;
        const u=URL.createObjectURL(finalBlob);
        a=audioEl||new Audio();
        a.muted=false;
        a.preload='auto';
        a.src=u;
        a.playbackRate=state.falaVel||1;
        a.onloadedmetadata=()=>{if(state.radioToken===myTok){state.radioDur=Number.isFinite(a.duration)?a.duration:0;atualizarBarraRadio();}};
        a.ontimeupdate=()=>{if(state.radioToken===myTok){state.radioCur=a.currentTime||0;if(Number.isFinite(a.duration))state.radioDur=a.duration;atualizarBarraRadio();}};
        a.onended=()=>{if(state.radioToken===myTok){pararRadio();repaint();}};
        a.onerror=()=>{if(state.radioToken===myTok){pararRadio();state.radioErro='O aparelho não conseguiu tocar o áudio gerado. Toque em Ouvir novamente.';repaint();}};
        try{a.load();}catch(_){}
        state.radioAudio=a;
        state.radioAudioUrl=u;
        state.radioAudioBlob=finalBlob;
        state.radioTgStatus='';
        state.radioFonte='neural';
        state.radioErro='';
        radioHistoricoAtualizarStatus('ok');
      }catch(e){
        if(myTok!==state.radioToken)return;
        a=null;
        state.radioErro=String(e?.name==='TimeoutError'?'A voz neural demorou demais para responder.':e?.message||'Voz neural indisponível');
      }
      if(a){
        state.radioBusy=false;
        state.falando=true;
        state.pausado=false;
        state.radioCur=0;
        repaint();
        try{
          await a.play();
          if(myTok===state.radioToken&&state.radioEsperaToque){state.radioEsperaToque=false;repaint();}
        }catch(_){
          // v1504: o iPhone pode barrar o play automático depois da espera. O áudio já está pronto:
          // fica parado no zero e toca com um toque, em vez de cair na voz do aparelho (que fica muda no iOS).
          if(myTok!==state.radioToken)return;
          state.pausado=true;
          state.radioEsperaToque=true;
          repaint();
        }
        return;
      }
    }else{
      state.radioErro='Entre na sua conta para ouvir a voz neural da Rádio.';
    }
    if(myTok!==state.radioToken)return;
    state.radioBusy=false;
    if('speechSynthesis' in w){
      try{
        w.speechSynthesis.cancel();
        const u=new SpeechSynthesisUtterance(roteiro);
        const voices=w.speechSynthesis.getVoices?.()||[];
        const pt=voices.find(v=>/^pt[-_]BR/i.test(v.lang)&&/daniel|luciana|maria|google|natural|enhanced|premium/i.test(v.name))||voices.find(v=>/^pt[-_]BR/i.test(v.lang));
        if(pt)u.voice=pt;
        u.lang='pt-BR';u.rate=state.falaVel||1;
        u.onend=u.onerror=()=>{if(state.radioToken===myTok){state.falando=false;state.pausado=false;repaint();}};
        state.radioFonte='local';
        if(state.radioErro)state.radioErro+=' Tocando com a voz do aparelho.';
        radioHistoricoAtualizarStatus('local');
        state.falando=true;
        state.pausado=false;
        state.radioDur=0;state.radioCur=0;
        repaint();
        w.speechSynthesis.speak(u);
        return;
      }catch(_){}
    }
    radioHistoricoAtualizarStatus('falha_audio');
    state.falando=false;
    state.pausado=false;
    repaint();
  }
  async function reproduzirDoHistoricoRadio(idx){
    const hist=radioHistoricoLer();
    const item=idx==='atual'
      ?(state.radioRoteiro?{roteiro:state.radioRoteiro,manchete:state.radioManchete,voz:radioVozAtual(),programa:state.radioPrograma}:hist[0]||null)
      :(hist[idx]||(idx===0&&state.radioRoteiro?{roteiro:state.radioRoteiro,manchete:state.radioManchete,voz:radioVozAtual(),programa:state.radioPrograma}:null));
    if(!item||!item.roteiro)return;
    pararRadio();
    const myTok=state.radioToken;
    const ctrl=new AbortController();
    state.radioCtrl=ctrl;
    state.radioBusy=true;
    state.radioAudioBlob=null;
    state.radioTgStatus='';
    state.radioErro='';
    state.radioRoteiro=item.roteiro;
    state.radioManchete=item.manchete||'';
    let audioEl=null;
    try{
      audioEl=new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA');
      audioEl.muted=true;
      const pr=audioEl.play();
      if(pr&&typeof pr.then==='function')pr.then(()=>{try{audioEl.pause();audioEl.muted=false;}catch(_){}}).catch(()=>{try{audioEl.muted=false;}catch(_){}});
    }catch(_){audioEl=null;}
    repaint();
    await reproduzirTextoRadio(item.roteiro,item.voz||radioVozAtual(),myTok,ctrl,audioEl);
  }
  async function tocarRadioPregao(ed){
    pararRadio();
    const myTok=state.radioToken;
    const ctrl=new AbortController();
    state.radioCtrl=ctrl;
    state.radioBusy=true;
    state.radioAudioBlob=null;
    state.radioTgStatus='';
    state.radioManchete='';
    state.radioRoteiro='';
    state.radioErro='';
    state.radioCur=0;state.radioDur=0;
    let audioEl=null;
    try{
      audioEl=new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA');
      audioEl.muted=true;
      const pr=audioEl.play();
      if(pr&&typeof pr.then==='function')pr.then(()=>{try{audioEl.pause();audioEl.muted=false;}catch(_){}}).catch(()=>{try{audioEl.muted=false;}catch(_){}});
    }catch(_){audioEl=null;}
    repaint();

    const formato=radioFormatoAtual();
    const progKey=radioProgramaAtual(ed);
    const progMeta=RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.abertura;
    const c=w.DiarioSessoes?.context(),futUS=futurosEuaStatus(),p=pulsoDoisMercados(),m=mercadoPlan(),pil=pilulaDia();
    const horaSP=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
    const horaNY=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/New_York'});
    if(!state.dadosSaiu&&typeof request==='function'){
      try{const ds=await request('/v1/dados-saiu',AbortSignal.any([ctrl.signal,AbortSignal.timeout(5000)]));if(ds&&Array.isArray(ds.itens))state.dadosSaiu=ds;}catch(_){}
      if(myTok!==state.radioToken)return;
    }
    // v1492: preços desta edição (o mesmo Pulso que a Rádio lê) conferem as hipóteses das edições anteriores.
    const precosRadio={};
    try{for(const x of [...(p.br||[]),...(p.us||[]),...(p.futuros||[]),...(p.cripto||[])]){if(x&&x.n&&Number(x.px)>0&&x.usavel!==false&&x.sessao!=='UNAVAILABLE'){const t=Date.parse(x.priceAt||'');precosRadio[x.n]={px:Number(x.px),at:Number.isFinite(t)?t:Date.now(),fonte:x.fonte||'Pulso do app'};}}}catch(_){}
    try{w.DiarioRadioHipoteses?.conferir(precosRadio);}catch(_){}
    // v1493: contexto editorial (edições anteriores do dia, pontos do Ibov, estudos e sentimento), só com dado existente.
    let ctxEd={};
    try{
      const CE=w.DiarioContextoEditorial;
      if(CE){
        const agoraMs=Date.now(),hojeSP=new Date(agoraMs).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
        const memoria=CE.memoriaEdicoes(radioHistoricoLer(),agoraMs,progKey);
        const hipoteses=CE.hipotesesDoDia(agoraMs);
        let contribuicao=null;
        if(progKey!=='abertura'&&w.DiarioIndicesB3?.contribuicaoIbov){
          try{
            const r=await w.DiarioIndicesB3.contribuicaoIbov(AbortSignal.any([ctrl.signal,AbortSignal.timeout(6000)]));
            if(r&&r.at&&new Date(r.at).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===hojeSP)contribuicao=CE.contribuicao(r.calc,r);
          }catch(_){}
        }
        const sentimento=await CE.sentimento(agoraMs).catch(()=>null);
        const estudos=CE.estudosDoDia(state.agenda?.eventos||[],progKey,agoraMs);
        ctxEd={memoria,hipoteses,contribuicao,estudos,sentimento};
      }
    }catch(_){}
    if(myTok!==state.radioToken)return;
    try{ctxEd.ligacoes=ligacoesRadio(p);}catch(_){}
    let hipotesesIA=[];
    const swSel=obterAnalisesSchwartzRadio(progKey);
    const agSel=selecionarAgendaRadio(ed,c);
    const agEvs=agSel.proximos;
    let alsTxt='',alsArr=[];
    try{const als=typeof w.DiarioAlertasDisparados==='function'?w.DiarioAlertasDisparados():[];if(als.length){alsArr=als.slice(0,2).map(a=>a.tk+' '+a.msg);alsTxt='Alertas disparados: '+alsArr.join('. ')+'. ';}}catch(_){}
    let gatTxt='',gatArr=[];
    try{
      const ts=JSON.parse(localStorage.getItem('diario-teses-v873')||'[]');
      for(const t of (Array.isArray(ts)?ts:[])){
        if(!t||t.status!=='ativa'||!t.tk)continue;
        const cot=cotacaoApp(t.tk),px=cot?.px;if(!(px>0))continue;
        const ent=Number(t.entrada),alv=Number(t.alvo),stp=Number(t.stop);
        if(stp>0&&px<=stp)gatArr.push(t.tk+' atingiu stop');
        else if(alv>0&&px>=alv)gatArr.push(t.tk+' atingiu preço-alvo');
        else if(ent>0&&px<=ent)gatArr.push(t.tk+' na zona de entrada');
      }
      if(gatArr.length)gatTxt='Gatilhos nas suas teses: '+gatArr.slice(0,2).join(', ')+'. ';
    }catch(_){}
    const topNewsArr=timeline().filter(e=>e.prioridade==='alta').slice(0,5).map(e=>tit(e));
    const topNews=topNewsArr.join('. ');

    let roteiro='';
    let manchete=p.riskLabel?(progMeta.nome+' · '+p.riskLabel):progMeta.nome;
    let jwt='';
    try{if(typeof tok==='function')await tok();jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';}catch(_){}
    if(myTok!==state.radioToken)return;

    if(jwt.length>=40){
      try{
        const fmtPx=x=>{const v=Number(x?.px);if(!(v>0))return '';if(x.n==='USD/BRL')return 'R$ '+v.toFixed(2).replace('.',',');if(/^(IBOV|S&P|Nasdaq|Dow|BTC)/i.test(x.n))return Math.round(v).toLocaleString('pt-BR');return v.toFixed(2).replace('.',',');};
        // v1474: cada cotação leva sessão, data e rótulo; sem horário confirmado não vai para a narrativa.
        const mapArr=arr=>arr.filter(x=>x&&x.usavel!==false).map(x=>({n:x.n,falado:x.falado||'',px:fmtPx(x),var:(x.d1>=0?'+':'')+Number(x.d1).toFixed(2).replace('.',',')+'%',
          sessao:x.sessao||'',data:x.sessaoData||'',rotulo:x.rotulo||'',agora:x.atual!==false,atrasoMin:x.atrasoMin||0,tempoReal:x.tempoReal===true}));
        const ltRadio=leituraPulso(p),narr=w.DiarioEstadoMercado&&ltRadio?w.DiarioEstadoMercado.paraNarrativa(ltRadio):null;
        const payload={
          edicao:ed,programa:progKey,formato,estilo:'bloomberg',horaSP,horaNY,proximoPregao:c?.b3?.nextDate||'',
          sessao:{b3:c?.b3?.state||'—',us:c?.us?.state||'—',futuros:futUS.label},
          estadoMercado:narr,abertos:{b3:!!p.abertos?.b3Aberto,euaVista:!!p.abertos?.usAberto,euaEstendido:!!p.abertos?.usEstendido,futurosEua:!!p.abertos?.futurosAberto},
          humor:{label:p.riskLabel||'',score:p.riskScore,contexto:p.riskContext||''},
          divergencia:p.divergencia||'',
          br:mapArr(p.br),us:mapArr(p.us),futuros:mapArr(p.futuros||[]),cripto:mapArr(p.cripto),
          ligacoes:ctxEd.ligacoes||[],surpresas:agSel.surpresas||[],
          analisesSchwartz:swSel.lista,
          agenda:agSel.proximos,agendaProximos:agSel.proximos,agendaDivulgados:agSel.divulgados,
          noticias:topNewsArr,gatilhos:gatArr.slice(0,3),alertas:alsArr,
          ...(w.DiarioContextoEditorial?.paraRadio(ctxEd)||{})
        };
        const r=await w.fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-radio',{
          method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
          headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer '+jwt},
          body:JSON.stringify(payload),
          signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(34000)])
        });
        const j=await r.json().catch(()=>({}));
        if(r.ok&&j.ok&&j.roteiro){
          // v1474: guarda final no app (vale também para worker antigo): texto que contradiz o estado dos mercados não vira áudio.
          const guarda=w.DiarioEstadoMercado&&ltRadio?w.DiarioEstadoMercado.validarTexto(j.roteiro,ltRadio):{ok:true};
          if(guarda.ok){
            roteiro=normalizarTextoRadio(w.DiarioRadioEditorial?w.DiarioRadioEditorial.limparFala(j.roteiro):j.roteiro);
            if(j.manchete)manchete=j.manchete;
            if(Array.isArray(j.hipoteses))hipotesesIA=j.hipoteses;
          }else{try{console.warn('[Rádio] roteiro descartado pela inteligência central',guarda.violacoes);}catch(_){}}
        }
      }catch(_){}
    }
    if(myTok!==state.radioToken)return;
    if(!roteiro)roteiro=montarRoteiroLocalRadio(ed,p,m,c,futUS,agSel,topNews,alsTxt,gatTxt,pil,horaSP,formato,progKey,swSel.lista,undefined,ctxEd);
    const voz=radioVozAtual();
    state.radioRoteiro=roteiro;
    state.radioManchete=manchete;
    radioHistoricoSalvar({
      id:progKey+':'+(swSel.lista.map(x=>x.chave_idempotencia).filter(Boolean).join('|')||Date.now()),
      indicadorIds:swSel.lista.map(x=>x.id).filter(Boolean),
      hora:horaSP,programa:progKey,programaNome:progMeta.nome,formato,voz,manchete,roteiro,
      usaSchwartz:swSel.lista.length>0,
      schwartzResumo:swSel.lista.map(x=>({id:x.id,indicador:x.indicador,hora:x.hora_brasilia,classificacao:x.classificacao?.codigo||''})),
      statusAudio:'gerando',
      em:new Date().toISOString()
    });
    try{if(hipotesesIA.length)w.DiarioRadioHipoteses?.registrar(hipotesesIA,{edicao:progKey,programaNome:progMeta.nome,hora:horaSP,origem:'ia',precos:precosRadio});}catch(_){}
    await reproduzirTextoRadio(roteiro,voz,myTok,ctrl,audioEl);
  }
  function briefing() {
    const m=mercadoPlan(),context=w.DiarioSessoes?.context(),
      hot=w.DiarioInterpretacao?.prioritize(timeline(),context,Date.now(),context?.anchorAt?Date.parse(context.anchorAt):undefined)||
        timeline().filter(e=>e.prioridade==='alta');
    const mine=relacionados().filter(e=>e.prioridade==='alta');
    const edAuto=edicaoAuto(context),ed=state.edicaoManual||edAuto;
    const futUS=futurosEuaStatus();
    const META={
      fimdesemana:{
        rot:'📅 Fim de semana',
        titulo:futUS.aberto?'Edição de Fim de Semana · Futuros EUA Abertos':'Edição de Fim de Semana · Preparação da Semana',
        foco:futUS.aberto?'Futuros americanos (CME Globex) já estão abertos! Acompanhe S&P 500, Nasdaq, commodities e cripto (24/7) como termômetro para a abertura da B3 amanhã.':'B3 e Wall Street fechados. Acompanhe cripto (24/7), o último fechamento e a agenda da próxima semana.',
        cta:futUS.aberto?'✦ Analisar abertura dos Futuros & semana com a Áurea':'✦ Preparar a semana com a Áurea'
      },
      /* v1805: com a B3 já em pregão, a Manhã não se chama mais "Pré-abertura" (o título segue a sessão de agora). */
      manha:(()=>{const b3=context?.b3?.state,us=context?.us?.state,b3Ab=b3==='regular'||b3==='leilao',usAb=us==='regular';
        return {rot:'🌅 Manhã',titulo:b3Ab?(usAb?'Edição da Manhã · B3 & EUA em pregão':'Edição da Manhã · B3 aberta & pré-mercado EUA'):'Edição da Manhã · Pré-abertura B3 & EUA',
          foco:b3Ab?'B3 já em negociação: primeira hora do pregão, exterior, futuros EUA, dólar, agenda macro e ativos da sua carteira.':'Preparação antes dos pregões: exterior, futuros EUA, dólar, agenda macro e ativos da sua carteira.',cta:'✦ Gerar resumão da Manhã com a Áurea'};})(),
      meiodia:{rot:'☀️ Meio-dia',titulo:'Edição do Meio-dia · Pulso B3 & Wall Street',foco:'B3 e EUA em negociação simultânea: direção intraday, fluxo e notícias que estão mexendo.',cta:'✦ Gerar resumão do Meio-dia com a Áurea'},
      fechamento:{rot:'🌙 Fechamento',titulo:'Edição de Fechamento · Balanço B3 & EUA',foco:'Resumo do dia nos dois mercados e o que já entra no radar para a próxima sessão.',cta:'✦ Gerar resumão de Fechamento com a Áurea'}
    };
    const info=META[ed]||META.manha;
    const stNome=x=>({regular:'Aberto',pre:'Pré-mercado',post:'Pós-mercado',fechado:'Fechado',leilao:'Leilão'}[x]||'—');
    const b3St=stNome(context?.b3?.state),usSt=stNome(context?.us?.state);
    const pulso=pulsoDoisMercados();
    const agSelBrief=selecionarAgendaRadio(ed,context);
    const agEvs=agSelBrief.schwartz;
    const keys=edAuto==='fimdesemana'?['fimdesemana','manha','meiodia','fechamento']:['manha','meiodia','fechamento'];
    const pills='<div class="aurea-ed-bar" style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 8px" role="tablist" aria-label="Edições da Áurea">'+
      keys.map(k=>'<button type="button" role="tab" aria-selected="'+(ed===k)+'" data-aurea-edicao="'+k+'" style="padding:4px 10px;border-radius:999px;font-size:11.5px;cursor:pointer;border:1px solid '+(ed===k?'rgba(201,166,107,.75)':'rgba(255,255,255,.14)')+';background:'+(ed===k?'rgba(201,166,107,.16)':'transparent')+';color:inherit;font-weight:'+(ed===k?'700':'500')+'">'+META[k].rot+(k===edAuto?' · agora':'')+'</button>').join('')+
      '</div>';
    const relogio='<p class="mut sm" style="margin:0 0 6px">B3: <b>'+escape(b3St)+'</b> · NYSE/Nasdaq: <b>'+escape(usSt)+'</b> · Futuros EUA: <b'+(futUS.aberto?' style="color:#10B981"':'')+'>'+escape(futUS.label)+'</b>'+(context?.b3?.nextDate?' · Próxima B3: '+escape(br(context.b3.nextDate)):'')+'</p>';
    const liveParts=aureaPulsoV1027(pulso,m);
    let gatilhosLine='';
    try{
      const ts=JSON.parse(localStorage.getItem('diario-teses-v873')||'[]');
      const hits=[];
      for(const t of (Array.isArray(ts)?ts:[])){
        if(!t||t.status!=='ativa'||!t.tk)continue;
        const c=cotacaoApp(t.tk),px=c?.px;if(!(px>0))continue;
        const ent=Number(t.entrada),alv=Number(t.alvo),stp=Number(t.stop);
        if(stp>0&&px<=stp)hits.push(t.tk+' atingiu stop/invalidação (R$ '+px.toFixed(2).replace('.',',')+')');
        else if(alv>0&&px>=alv)hits.push(t.tk+' atingiu preço-alvo (R$ '+px.toFixed(2).replace('.',',')+')');
        else if(ent>0&&px<=ent)hits.push(t.tk+' na zona de entrada (R$ '+px.toFixed(2).replace('.',',')+')');
      }
      if(hits.length)gatilhosLine='<p class="sm" style="margin:6px 0;padding:7px 9px;border-radius:8px;border:1px solid rgba(201,166,107,.55);background:rgba(201,166,107,.11)"><b>🎯 Gatilhos das suas Teses:</b> '+escape(hits.slice(0,3).join(' · '))+'</p>';
    }catch(_){}
    let alertasLine='';
    try{
      const als=typeof w.DiarioAlertasDisparados==='function'?w.DiarioAlertasDisparados():[];
      if(als.length)alertasLine='<p class="sm" style="margin:6px 0;padding:7px 9px;border-radius:8px;border:1px solid rgba(16,185,129,.55);background:rgba(16,185,129,.1)"><b>🔔 Alertas Disparados:</b> '+escape(als.slice(0,3).map(a=>a.tk+' ('+a.msg+')').join(' · '))+'</p>';
    }catch(_){}
    const schwartzLine=agEvs.length?'<p class="sm" style="margin:4px 0"><b>S · Schwartz (Agenda BR/EUA):</b> '+escape(agEvs.join(' · '))+'</p>':'';
    const top=hot.slice(0,3).map(e=>{
      const data=when(e.ultimaAtualizacao),fonte=e.fontes?.find(f=>/^https:\/\/|^http:\/\//.test(f?.url));
      return '<li>'+tag(oficial(e)?'fato':'publicada')+'<b>'+escape(e.titulo||'Acontecimento publicado')+'</b>'+
        '<small> · '+escape(data)+' · '+escape(fonte?.nome||'Fonte não informada')+
        ' · efeito nos ativos depende de confirmação.</small></li>';
    }).join('')||'<li>Não há acontecimentos recentes com fontes identificadas.</li>';
    const vel=state.falaVel||1;
    return '<div class="v810-intel-brief">'+pills+'<h3 style="margin:2px 0 4px">'+info.titulo+'</h3>'+relogio+
      '<div data-aurea-live="risk" style="display:contents">'+liveParts.risk+'</div>'+gatilhosLine+alertasLine+'<div data-aurea-live="chips" style="display:contents">'+liveParts.chips+'</div>'+schwartzLine+
      '<p class="mut sm" data-aurea-live="summary" style="margin:6px 0">'+liveParts.summary+'</p>'+
      (context?.warning?'<p class="mut sm">'+escape(context.warning)+'</p>':'')+
      (()=>{
        const vozSel=radioVozAtual(),vozMeta=RADIO_VOZES[vozSel]||RADIO_VOZES.Charon;
        const fmtSel=radioFormatoAtual(),fmtNome=fmtSel==='programa'?'Programa':'Boletim';
        const progKey=radioProgramaAtual(ed),progMeta=RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.abertura;
        const hist=radioHistoricoLer();
        const swHoje=obterAnalisesSchwartzRadio(progKey);
        const aoVivo=state.falando&&!state.pausado;
        const badgeCor=aoVivo?'#EF4444':state.pausado?'#C9A66B':'var(--gold,#C9A66B)';
        const badgeTxt=state.radioBusy?'⏳ SINTONIZANDO':aoVivo?'🔴 AO VIVO':state.pausado?'⏸ PAUSADO':'📻 ESTÚDIO';
        const pctProg=state.radioDur>0?Math.max(0,Math.min(100,(state.radioCur/state.radioDur)*100)):0;
        const progPills=radioProgramasDisponiveis(context).map(k=>[k,RADIO_PROGRAMAS[k]]).map(([k,v])=>
          '<button type="button" data-aurea-prog="'+k+'" style="padding:3px 9px;border-radius:999px;font-size:11px;cursor:pointer;border:1px solid '+(progKey===k?'rgba(201,166,107,.8)':'rgba(128,128,128,.28)')+';background:'+(progKey===k?'rgba(201,166,107,.16)':'transparent')+';color:inherit;font-weight:'+(progKey===k?'700':'500')+'">'+v.curto+'</button>'
        ).join('');
        const histHtml=state.radioHistAberto?('<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(201,166,107,.2)">'+
          (hist.length?hist.slice(0,6).map((h,idx)=>
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid rgba(128,128,128,.12)">'+
              '<div style="min-width:0;flex:1"><div class="sm" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+escape(h.programaNome||'Rádio')+' · '+escape(h.hora||'')+(h.usaSchwartz?' · <span style="color:var(--gf-amb-tx,#C9A66B)">🧠 Schwartz</span>':'')+'</div>'+
              '<div class="mut sm" style="font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+escape(h.manchete||'')+'</div></div>'+
              '<button type="button" class="btn s" data-aurea-replay="'+idx+'" style="padding:3px 8px;font-size:11px;flex-shrink:0">▶ Ouvir</button>'+
            '</div>'
          ).join(''):'<p class="mut sm" style="margin:0">Nenhuma transmissão gravada ainda.</p>')+
        '</div>'):'';
        const playerCard='<div data-radio-player="1" style="margin:10px 0;padding:11px 12px;border-radius:12px;border:1px solid '+(aoVivo?'rgba(239,68,68,.45)':'rgba(201,166,107,.38)')+';background:'+(aoVivo?'rgba(239,68,68,.06)':'rgba(201,166,107,.06)')+'">'+
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">'+
            '<span style="font-size:11px;font-weight:800;letter-spacing:.05em;color:'+badgeCor+'">'+badgeTxt+' · RÁDIO DO PREGÃO 2.0</span>'+
            '<span class="mut sm" style="font-size:11.5px">'+(swHoje.lista.length?'<span style="color:var(--gf-amb-tx,#C9A66B);font-weight:700;margin-right:6px">'+(swHoje.plantaoElegivel?'⚡ Plantão Schwartz':'🧠 Schwartz ('+swHoje.lista.length+')')+'</span>':'')+'🎙️ '+escape(vozMeta.label)+'</span>'+
          '</div>'+
          '<div style="font-size:13.5px;font-weight:700;margin-bottom:2px">'+escape(progMeta.nome)+'</div>'+
          '<div class="mut sm" style="font-size:12px;margin-bottom:8px">'+escape(state.radioManchete||progMeta.desc)+'</div>'+
          /* v1815: fatos da pauta única (os mesmos números do Bom Dia e das Notícias); sem pauta, não aparece. */
          (()=>{try{w.DiarioPauta?.abrir?.('home');return w.DiarioPauta?.bloco?.({areas:['exterior','brasil','juros'],max:8})||'';}catch(_){return '';}})()+
          '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px" role="group" aria-label="Programação da Rádio">'+progPills+'</div>'+
          '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'+
            '<div data-aurea-seek="1" style="flex:1;height:6px;border-radius:999px;background:rgba(128,128,128,.24);overflow:hidden;cursor:pointer"><div data-radio-fill="1" style="height:100%;width:'+pctProg.toFixed(1)+'%;background:'+(aoVivo?'#10B981':'#C9A66B')+';transition:width .2s linear"></div></div>'+
            '<span data-radio-time="1" class="mut sm" style="font-size:11px;font-variant-numeric:tabular-nums;min-width:68px;text-align:right">'+fmtTempoRadio(state.radioCur)+' / '+fmtTempoRadio(state.radioDur)+'</span>'+
          '</div>'+
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">'+
            '<button type="button" class="btn s" data-aurea-ouvir="'+ed+'" style="font-weight:700;'+(aoVivo?'border-color:#EF4444;color:#EF4444':'border-color:var(--gf-amb-tx,#C9A66B)')+'">'+(state.radioBusy?'⏳ Sintonizando…':state.falando?'⏹ Encerrar':'🎙️ Iniciar Transmissão')+'</button>'+
            (state.falando?'<button type="button" class="btn s" data-aurea-pausar="1"'+(state.radioEsperaToque?' style="font-weight:700;border-color:#10B981;color:#10B981"':'')+'>'+(state.radioEsperaToque?'▶ Tocar':state.pausado?'▶ Retomar':'⏸ Pausar')+'</button>':'')+
            (state.radioRoteiro&&!state.radioBusy?'<button type="button" class="btn s" data-aurea-replay="atual" title="Ouvir novamente sem gerar novo roteiro">🔁 Ouvir novamente</button>':'')+
            '<button type="button" class="btn s" data-aurea-formato="1" title="Alternar entre Boletim curto e Programa completo">📻 '+fmtNome+'</button>'+
            '<button type="button" class="btn s" data-aurea-vel="1" title="Velocidade da Rádio">'+vel+'x</button>'+
            '<button type="button" class="btn s" data-aurea-voz="1" title="Trocar apresentador">🗣️ '+escape(vozMeta.curto)+'</button>'+
            (state.radioRoteiro?'<button type="button" class="btn s" data-aurea-roteiro="1">'+(state.radioVerRoteiro?'Ocultar roteiro':'Roteiro')+'</button>':'')+
            '<button type="button" class="btn s" data-aurea-tg="'+ed+'"'+(state.radioTgStatus==='enviando'?' disabled':'')+' title="'+escape(state.radioTgErro||'Enviar o áudio desta edição para o Telegram')+'" style="'+(state.radioTgStatus==='ok'?'border-color:#10B981;color:#10B981':state.radioTgStatus==='erro'?'border-color:#EF4444;color:#EF4444':'')+'">'+(state.radioTgStatus==='enviando'?'⏳ Enviando…':state.radioTgStatus==='ok'?'✓ No Telegram':state.radioTgStatus==='erro'?'⚠️ Tentar Telegram':'✈️ Telegram')+'</button>'+
            '<button type="button" class="btn s" data-aurea-hist="1">🕒 Histórico'+(hist.length?' ('+hist.length+')':'')+'</button>'+
          '</div>'+
          (state.radioErro?'<p class="mut sm" data-radio-erro="1" style="margin:6px 0 0;color:var(--gf-amb-tx,#F59E0B)">'+escape(state.radioErro)+'</p>':'')+
          (state.radioEsperaToque?'<p class="mut sm" style="margin:6px 0 0;color:#10B981">Áudio pronto. Toque em ▶ Tocar.</p>':'')+
          (state.radioTgStatus==='erro'&&state.radioTgErro?'<p class="mut sm" style="margin:6px 0 0;color:#EF4444">'+escape(state.radioTgErro)+'</p>':'')+
          (state.radioVerRoteiro&&state.radioRoteiro?'<p class="mut sm" style="margin:8px 0 0;padding-top:8px;border-top:1px solid rgba(201,166,107,.2);line-height:1.58">'+escape(state.radioRoteiro)+'</p>':'')+
          histHtml+
          (()=>{try{return w.DiarioRadioHipoteses?.html?.()||'';}catch(_){return '';}})()+
        '</div>';
        return '<div style="margin:10px 0 8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn s" data-aurea-resumao="'+ed+'"'+(state.resumaoBusy?' disabled aria-busy="true"':'')+'>'+(state.resumaoBusy?'Gerando resumão…':info.cta)+'</button>'+
          '<button type="button" class="btn s" data-aurea-foco="1" style="'+(state.modoFoco?'border-color:#C9A66B;color:var(--gf-amb-tx,#C9A66B);font-weight:700':'')+'">'+(state.modoFoco?'🎯 Foco ON':'🎯 Modo Foco')+'</button></div>'+playerCard;
      })()+
      (state.resumaoEd===ed&&state.resumaoHtml?'<div data-aurea-resumo-gerado style="margin:12px 0 6px;padding-top:12px;border-top:1px solid rgba(201,166,107,.28)">'+state.resumaoHtml+'</div>':'')+
      (state.modoFoco?'':'<details><summary>Fatos publicados, hipóteses e fontes · '+mine.length+' ligados aos seus ativos</summary>'+
      '<ul class="v810-intel-events">'+top+'</ul>'+
      (hot.length?'<div><b>Hipóteses condicionadas</b></div>'+
        hot.slice(0,2).map(e=>'<p class="mut sm">'+tag('cenario')+escape(transmissao(e))+
        ' — cenário condicionado, não atribuição comprovada de causalidade.</p>').join(''):'')+
      '<p class="mut sm">'+escape(m.motivo)+'</p></details>'+memoriaPrevisao(context))+'</div>';
  }
  function agenda() {
    const events=timeline().filter(e=>e.tema==='politica_economica'&&importante(e)).slice(0,5);
    return reacoesHtml()+'<div><b>Eventos que movem o mercado</b> <span class="mut sm">Surpresa = Realizado − Consenso, só quando a fonte traz os três.</span></div>'+rowsEvent(events,5);
  }

  function noticias() {
    const pushAtivo=typeof NP!=='undefined' && NP.on?.intel===true;
    const todas=timeline(),c=w.DiarioSessoes?.context(),fase=w.DiarioSessaoVisual?.manual?.()||c?.phase;
    /* v838: no pregão, primeiro o que toca os seus ativos; o resto vem depois. */
    const meus=fase==='during'?todas.filter(minha):[],sem=todas.filter(e=>!meus.includes(e));
    const imp=sem.filter(importante),resto=sem.filter(e=>!importante(e));
    return (meus.length?'<div><b>Dos seus ativos</b> <span class="mut sm">pregão aberto · '+meus.length+' notícia(s)</span></div>'+rowsEvent(meus,6):'')+
      '<div><b>Importantes agora</b> <span class="mut sm">'+imp.length+' de '+todas.length+' · atualizada '+when(state.eventos?.atualizadoEm)+(state.eventos?.desatualizado?' · DADOS ATRASADOS':'')+'</span></div>'+
      rowsEvent(imp,6)+
      (resto.length?'<details class="i833-mais"><summary>Outras '+resto.length+' notícias agrupadas</summary>'+rowsEvent(resto,12)+'</details>':'')+
      '<details class="i833-mais"><summary>Alertas por ativo</summary><div class="sm" style="margin:6px 0"><button type="button" class="btn s" data-intel-push="1" style="min-height:40px">'+
      (pushAtivo?'Desativar alertas Web Push por ativo':'Ativar alertas Web Push por ativo')+'</button> '+
      '<button type="button" class="btn s" data-intel-notify="1" style="min-height:40px">Avisos locais (app aberto)</button></div>'+
      '<p class="mut sm">Web Push usa sua inscrição em Configurações → Alertas e envia só os tickers escolhidos. Notícias não são recomendação.</p></details>';
  }

  function terminal() {
    const m=mercadoPlan(),news=relacionados().filter(e=>e.prioridade==='alta');
    return '<div><b>Leitura descritiva: '+escape(m.nome)+'</b></div>'+
      '<p class="mut sm">'+escape(m.motivo)+' · Fonte: '+escape(state.mercado?.fonte||'indisponível')+' · '+when(state.mercado?.atualizadoEm)+'</p>'+
      '<b>Radar de divergências</b>'+(m.divergencias.length?'<div>'+m.divergencias.map(x=>'<p>'+escape(x)+'</p>').join('')+'</div>':'<p class="mut sm">Nenhuma divergência validada com os instrumentos disponíveis; não equivale a ausência de risco.</p>')+
      '<b>Acontecimentos ligados aos seus ativos</b>'+rowsEvent(news,3)+
      '<b>Guardião preventivo de risco</b>'+riscoTerminal();
  }
  function eligibleRoute() {
    if (typeof tab==='undefined')return '';
    if(tab==='home')return 'home';
    if(tab==='dia')return 'dia';
    if(tab==='term')return 'term';
    if(tab==='mercado'&&typeof MKT!=='undefined'){
      if(MKT.tab==='ag')return 'agenda';
      if(MKT.tab==='nt')return 'noticias'; // Jornal editorial não recebe o painel redundante.
    }
    return '';
  }
  function mount() {
    const route=eligibleRoute(),app=document.getElementById('app');
    try{if(typeof FE!=='undefined'&&!document.getElementById('febox'))FE.abort?.abort();}catch(_){}
    if(!app)return;
    try{
      /* v1311: Fluxo estrangeiro na B3 mora só em Mercado › Fluxo, acima das opções do EWZ. */
      if(typeof tab!=='undefined'&&tab==='mercado'&&typeof MKT!=='undefined'&&MKT.tab==='fl'){
        if(!app.querySelector('#febox')&&typeof feHtml==='function'){
          const flw=app.querySelector('#flwbox');
          if(flw)flw.insertAdjacentHTML('beforebegin',feHtml());
        }
        if(typeof feCarrega==='function')void feCarrega();
      }
    }catch(_){}
    if(route!==state.route) {
      if(state.route==='home')try{w.DiarioPauta?.fechar?.('home');}catch(_){}/* v1815: a próxima abertura do Início lê a pauta de novo */
      state.abort?.abort();state.loadingNews=false;state.loadingMarket=false;state.flowBusy=false;
      state.abort=route?new AbortController():null;
      state.route=route;
      if(route && w.DiarioInteligencia?.subscribe){
        w.DiarioInteligencia.subscribe('ativo:selecionado',repaint,state.abort.signal);
      }
    }
    if(!route){app.querySelectorAll('[data-intel-etapa1]').forEach(x=>{if(x.dataset.intelNative){delete x.dataset.intelEtapa1;x.querySelector('[data-intel-content]')?.replaceChildren();}else x.remove();});clearTimeout(state.boundary);state.boundary=null;return;}
    const native=route==='term'?(app.querySelector('.trm')||app.querySelector('.dt393-native-term')||app):
      app.querySelector('.dt393-workspace .dt393-native')||app.querySelector('.dt393-native')||app;
    const title={home:'Central de Inteligência',dia:'Preparação e revisão da sessão',agenda:'Agenda econômica inteligente',noticias:'Notícias por acontecimento e por ativo',term:'Inteligência do Terminal'}[route];
    let box=app.querySelector('[data-intel-etapa1]');
    const central=route==='home'?app.querySelector('.v4-iacard'):route==='dia'?app.querySelector('.v810-day-context'):null;
    if(central&&box!==central){box?.remove();box=central;box.dataset.intelEtapa1='1';box.dataset.route=route;box.dataset.intelNative='1';}
    if(box&&box.dataset.route!==route){box.remove();box=null;}
    if(!box){box=painel(title,'Consultando dados públicos compartilhados.',route==='term');box.dataset.route=route;if(route==='term'||route==='noticias'||route==='agenda')native.append(box);else native.prepend(box);}
    if(route==='term'){const r=box.querySelector('[data-intel-resumo]');const m=mercadoPlan();const t=' · '+(m.nome||'Sem leitura validada');if(r&&r.textContent!==t)r.textContent=t;}
    const content=box.querySelector('[data-intel-content]');
    const html=({home:briefing,dia:meuDia,agenda,noticias,term:terminal}[route])();
    if(content.innerHTML!==html)content.innerHTML=html;
    /* v1805: manchete em inglês da Agenda também passa pela tradução da aba Notícias (antes só o Início traduzia). */
    if(route==='agenda')traduzirTitulos(timeline().filter(e=>e.tema==='politica_economica').slice(0,10),()=>{if(state.route!=='agenda'||!content.isConnected)return;const h=agenda();if(content.innerHTML!==h)content.innerHTML=h;});
    if(route==='home')cardsInicio(app);
    armSession();
    if(!state.abort?.signal.aborted)refresh();
  }
  async function request(path,signal) {
    if(w.DiarioPublico)return w.DiarioPublico.get(path,{signal,ttl:path==='/v1/mercado'?60000:path==='/v1/fluxo'?3600000:path==='/v1/analogia'||path==='/v1/extras'?900000:120000});
    const response=await fetch(URL_BASE+path,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal});
    if(!response.ok)throw new Error('HTTP '+response.status);
    return response.json();
  }
  function repaint() {
    if(!state.route)return;
    const el=document.querySelector('#app [data-intel-etapa1] [data-intel-content]');
    if(el){const html=({home:briefing,dia:meuDia,agenda,noticias,term:terminal}[state.route])();if(el.innerHTML!==html)el.innerHTML=html;}
    if(state.route==='home'){const app=document.getElementById('app');if(app)cardsInicio(app);}
  }
  function refresh() {
    const signal=state.abort?.signal;if(!signal || signal.aborted)return;
    const now=Date.now();
    if(!state.loadingNews && now-state.newsAt>120000){
      state.loadingNews=true;
      request('/v2/eventos',signal).then(data=>{
        if(signal.aborted)return;
        if(Array.isArray(data.eventos)){state.eventos=data;state.newsAt=Date.now();repaint();memorizar();avaliarAvisos();}
      }).catch(()=>{}).finally(()=>state.loadingNews=false);
    }
    if(['home','dia'].includes(state.route)&&!state.flowBusy&&now-state.flowAt>3600000){
      state.flowBusy=true;state.flowAt=now;request('/v1/fluxo',signal).then(data=>{if(!signal.aborted&&Array.isArray(data.linhas)){state.fluxo=data;repaint();}}).catch(()=>{}).finally(()=>state.flowBusy=false);
    }
    if(['home','agenda'].includes(state.route)&&!state.extrasBusy&&now-state.extrasAt>900000){
      state.extrasBusy=true;state.extrasAt=now;request('/v1/extras',signal).then(data=>{if(!signal.aborted&&data&&data.pares){state.extras=data;repaint();}}).catch(()=>{}).finally(()=>state.extrasBusy=false);
    }
    if(state.route==='home'&&!state.agendaBusy&&now-state.agendaAt>1800000){
      state.agendaBusy=true;state.agendaAt=now;request('/v1/agenda?semana=0',signal).then(data=>{if(!signal.aborted&&data&&Array.isArray(data.eventos)){state.agenda=data;repaint();}}).catch(()=>{}).finally(()=>state.agendaBusy=false);
    }
    if(state.route==='home'&&!state.dadosSaiuBusy&&now-(state.dadosSaiuAt||0)>120000){
      state.dadosSaiuBusy=true;state.dadosSaiuAt=now;request('/v1/dados-saiu',signal).then(data=>{if(!signal.aborted&&data&&Array.isArray(data.itens)){state.dadosSaiu=data;repaint();}}).catch(()=>{}).finally(()=>state.dadosSaiuBusy=false);
    }
    if(state.route==='home'&&!state.analogiaBusy&&now-state.analogiaAt>900000){
      state.analogiaBusy=true;state.analogiaAt=now;request('/v1/analogia',signal).then(data=>{if(!signal.aborted&&data&&data.hoje){state.analogia=data;repaint();}}).catch(()=>{}).finally(()=>state.analogiaBusy=false);
    }
    if(!state.loadingMarket && now-state.marketAt>60000) {
      state.loadingMarket=true;
      Promise.all([request('/v1/mercado',signal),w.DiarioMarketData?.refresh?.()]).then(([data])=>{
        if(signal.aborted)return;
        if(data.mercados){state.mercado=data;state.marketAt=Date.now();repaint();memorizar();}
      }).catch(()=>{}).finally(()=>state.loadingMarket=false);
    }
  }
  function avaliarAvisos() {
    if(!w.Notification || Notification.permission!=='granted')return;
    if(typeof NP!=='undefined' && NP.on?.intel===true && typeof AL!=='undefined' && AL.sub)return;
    let enabledAt=0;
    try{enabledAt=Number(localStorage.getItem('diario-intel-avisos-since')||0);}catch(_){}
    if(!enabledAt)return;
    const mine=relacionados().filter(e=>e.prioridade==='alta' && (e.relacoes?.diretos||[]).some(x=>meusAtivos().includes(x)));
    for(const e of mine.slice(0,5)) {
      const published=Date.parse(e.ultimaAtualizacao);
      if(!Number.isFinite(published)||published<enabledAt||Date.now()-published>15*60000)continue;
      const tag='diario-intel-'+e.id+'-'+published;
      try {
        if(localStorage.getItem(tag))continue;
        localStorage.setItem(tag,'1');
        navigator.serviceWorker?.ready.then(reg=>reg.showNotification('Diário de Trader · '+(e.relacoes.diretos||[]).join(', '),{
          body:String(e.titulo||'').slice(0,180)+' · '+(e.fontes?.at(-1)?.nome||'Fonte')+' · '+when(e.ultimaAtualizacao),
          tag,data:{go:'mercado',r:'nt'}
        })).catch(()=>{});
      }catch(_){}
    }
  }
  document.addEventListener('click',async event=>{
    const antiBtn=event.target.closest('[data-aurea-antitilt]');
    if(antiBtn){
      const prompt='@munger Ative o protocolo Anti-Tilt de 30 segundos (inversão + Fear-Setting): estou em condição de alerta (cansaço de turno, sequência de stop ou janela de notícia). Me faça 3 perguntas curtas e diretas para eu decidir se reduzo a mão pela metade ou encerro o dia agora.';
      w.DiarioConselhoIA('antitilt', 'Checklist Anti-Tilt com Munger', prompt);
      return;
    }
    const velBtn=event.target.closest('[data-aurea-vel]');
    if(velBtn){
      const cur=state.falaVel||1;
      state.falaVel=cur===1?1.25:cur===1.25?1.5:1;
      if(state.radioAudio)try{state.radioAudio.playbackRate=state.falaVel;}catch(_){}
      repaint();
      return;
    }
    const vozBtn=event.target.closest('[data-aurea-voz]');
    if(vozBtn){
      const ord=['Charon','Fenrir','Kore','Aoede'];
      const cur=radioVozAtual();
      const prox=ord[(ord.indexOf(cur)+1)%ord.length];
      state.radioVoz=prox;
      try{localStorage.setItem('dt-radio-voz-v1406',prox);}catch(_){}
      repaint();
      return;
    }
    const fmtBtn=event.target.closest('[data-aurea-formato]');
    if(fmtBtn){
      const prox=radioFormatoAtual()==='programa'?'boletim':'programa';
      state.radioFormato=prox;
      try{localStorage.setItem('dt-radio-formato-v1406',prox);}catch(_){}
      repaint();
      return;
    }
    const pausarBtn=event.target.closest('[data-aurea-pausar]');
    if(pausarBtn&&state.falando){
      if(state.radioAudio){
        try{
          if(state.pausado){await state.radioAudio.play();state.pausado=false;state.radioEsperaToque=false;}
          else{state.radioAudio.pause();state.pausado=true;}
        }catch(_){}
      }else if('speechSynthesis' in w){
        try{
          if(state.pausado){w.speechSynthesis.resume();state.pausado=false;}
          else{w.speechSynthesis.pause();state.pausado=true;}
        }catch(_){}
      }
      repaint();
      return;
    }
    const rotBtn=event.target.closest('[data-aurea-roteiro]');
    if(rotBtn){
      state.radioVerRoteiro=!state.radioVerRoteiro;
      repaint();
      return;
    }
    const progBtn=event.target.closest('[data-aurea-prog]');
    if(progBtn){
      const pk=progBtn.dataset.aureaProg||'abertura';
      if(RADIO_PROGRAMAS[pk]&&state.radioPrograma!==pk){
        state.radioPrograma=pk;
        state.radioRoteiro='';
        state.radioManchete='';
        state.radioAudioBlob=null;
      }
      repaint();
      return;
    }
    const histBtn=event.target.closest('[data-aurea-hist]');
    if(histBtn){
      state.radioHistAberto=!state.radioHistAberto;
      repaint();
      return;
    }
    const replayBtn=event.target.closest('[data-aurea-replay]');
    if(replayBtn){
      const raw=replayBtn.dataset.aureaReplay;
      const idx=raw==='atual'?'atual':Number(raw||0);
      reproduzirDoHistoricoRadio(idx);
      return;
    }
    const tgRadioBtn=event.target.closest('[data-aurea-tg]');
    if(tgRadioBtn){
      enviarRadioTelegram(tgRadioBtn.dataset.aureaTg||'');
      return;
    }
    const seekEl=event.target.closest('[data-aurea-seek]');
    if(seekEl&&state.radioAudio&&state.radioDur>0){
      const rect=seekEl.getBoundingClientRect();
      const frac=Math.max(0,Math.min(1,(event.clientX-rect.left)/Math.max(1,rect.width)));
      try{state.radioAudio.currentTime=frac*state.radioDur;state.radioCur=state.radioAudio.currentTime;atualizarBarraRadio();}catch(_){}
      return;
    }
    const focoBtn=event.target.closest('[data-aurea-foco]');
    if(focoBtn){
      state.modoFoco=!state.modoFoco;
      repaint();
      return;
    }
    const tagBtn=event.target.closest('[data-aurea-tag]');
    if(tagBtn){
      const raw=String(tagBtn.dataset.aureaTag||'');
      const sep=raw.indexOf('|');
      if(sep>0){
        const tid=raw.slice(0,sep),tg=raw.slice(sep+1);
        const map=getTagsMap();
        const arr=Array.isArray(map[tid])?map[tid]:[];
        const idx=arr.indexOf(tg);
        if(idx>=0)arr.splice(idx,1);else arr.push(tg);
        map[tid]=arr;
        try{localStorage.setItem('dt-tags-v924',JSON.stringify(map));}catch(_){}
        repaint();
      }
      return;
    }
    const pngBtn=event.target.closest('[data-aurea-cardpng]');
    if(pngBtn){
      try{
        const trs=(typeof tradesTodos==='function'?tradesTodos():[]).filter(t=>t&&t.status!=='aberta');
        const pls=trs.map(t=>{let p=Number(t.r);if(!Number.isFinite(p)){try{p=Number(typeof cBRL==='function'?cBRL(t)?.pl:NaN)}catch(_){}}return p;}).filter(Number.isFinite).slice(-150);
        const n=pls.length||1,wins=pls.filter(x=>x>0),losses=pls.filter(x=>x<0);
        const wr=Math.round((wins.length/n)*100);
        const avgW=wins.length?wins.reduce((a,b)=>a+b,0)/wins.length:0;
        const avgL=losses.length?Math.abs(losses.reduce((a,b)=>a+b,0)/losses.length):0;
        const payoff=avgL>0?avgW/avgL:0;
        const expR=avgL>0?((wins.length/n)*payoff-(1-wins.length/n)):0;
        const cv=document.createElement('canvas');cv.width=1080;cv.height=1080;
        const ctx=cv.getContext('2d');
        const grd=ctx.createLinearGradient(0,0,1080,1080);
        grd.addColorStop(0,'#0B0D11');grd.addColorStop(1,'#151922');
        ctx.fillStyle=grd;ctx.fillRect(0,0,1080,1080);
        ctx.strokeStyle='rgba(201,166,107,0.45)';ctx.lineWidth=4;ctx.strokeRect(48,48,984,984);
        ctx.fillStyle='#C9A66B';ctx.font='700 32px Georgia, serif';ctx.fillText('DIÁRIO DE TRADER · MODO PRIVACIDADE',96,136);
        ctx.fillStyle='#9AA3B2';ctx.font='400 24px sans-serif';ctx.fillText('Evolução estatística (valores em R$ ocultos) · '+new Date().toLocaleDateString('pt-BR'),96,178);
        const cards=[
          ['TAXA DE ACERTO',wr+'%'],
          ['PAYOFF MÉDIO',payoff.toFixed(2).replace('.',',')+'x'],
          ['EXPECTATIVA (× O RISCO)',(expR>=0?'+':'')+expR.toFixed(2).replace('.',',')+'×'],
          ['OPERAÇÕES ANALISADAS',String(pls.length)]
        ];
        cards.forEach((c,i)=>{
          const col=i%2,row=Math.floor(i/2),x=96+col*460,y=260+row*260;
          ctx.fillStyle='rgba(255,255,255,0.03)';ctx.fillRect(x,y,428,210);
          ctx.strokeStyle='rgba(201,166,107,0.28)';ctx.lineWidth=2;ctx.strokeRect(x,y,428,210);
          ctx.fillStyle='#9AA3B2';ctx.font='600 22px sans-serif';ctx.fillText(c[0],x+32,y+64);
          ctx.fillStyle='#F4F1EA';ctx.font='700 68px Georgia, serif';ctx.fillText(c[1],x+32,y+154);
        });
        const pil=pilulaDia();
        ctx.fillStyle='#C9A66B';ctx.font='700 24px sans-serif';ctx.fillText('✦ '+pil[0],96,840);
        ctx.fillStyle='#D4D8E0';ctx.font='400 24px sans-serif';
        const words=pil[1].split(' ');let line='',ly=884;
        for(const wd of words){
          if(ctx.measureText(line+wd).width>880){ctx.fillText(line,96,ly);line=wd+' ';ly+=34;}
          else line+=wd+' ';
        }
        if(line)ctx.fillText(line,96,ly);
        const a=document.createElement('a');
        a.download='diario-evolucao-'+new Date().toISOString().slice(0,10)+'.png';
        a.href=cv.toDataURL('image/png');
        a.click();
      }catch(_){}
      return;
    }
    const ouvBtn=event.target.closest('[data-aurea-ouvir]');
    if(ouvBtn){
      if(state.falando||state.radioBusy){pararRadio();repaint();return;}
      const ed=ouvBtn.dataset.aureaOuvir||'manha';
      tocarRadioPregao(ed);
      return;
    }
    const edBtn=event.target.closest('[data-aurea-edicao]');
    if(edBtn){
      state.edicaoManual=edBtn.dataset.aureaEdicao||'';
      state.radioPrograma='';
      state.radioRoteiro='';
      state.radioManchete='';
      state.radioAudioBlob=null;
      repaint();
      return;
    }
    const resBtn=event.target.closest('[data-aurea-resumao]');
    if(resBtn){
      if(state.resumaoBusy)return;
      event.preventDefault();
      const ed=resBtn.dataset.aureaResumao||'manha';
      const futUS=futurosEuaStatus();
      const nomes={
        fimdesemana:futUS.aberto?'Edição de Fim de Semana · Futuros EUA (CME) Abertos':'Edição de Fim de Semana (Preparação da Semana)',
        manha:/^(regular|leilao)$/.test(w.DiarioSessoes?.context?.()?.b3?.state||'')?'Edição da Manhã (B3 em pregão)':'Edição da Manhã (Pré-abertura)',
        meiodia:'Edição do Meio-dia (Meio do pregão)',
        fechamento:'Edição de Fechamento (Pós-pregão)'
      };
      const c=w.DiarioSessoes?.context(),p=pulsoDoisMercados(),m=mercadoPlan(),adrTxt=resumoParidadeAdrs();
      const ab=p.abertos||mercadosAbertosAgora(c,futUS);
      const {domingo,fimdesemana,b3Fechada}=contextoResumao956(c);
      const horaSP=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
      const horaNY=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/New_York'});
      const hojeIso=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const agAlvo=(ed==='fechamento'||ed==='fimdesemana')&&c?.b3?.nextDate?c.b3.nextDate:hojeIso;
      const agEvs=(state.agenda?.eventos||[]).filter(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&e.em&&new Date(e.em).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})>=agAlvo)
        .slice(0,5).map(e=>new Date(e.em).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'America/Sao_Paulo'})+' '+new Date(e.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'})+' ['+e.p+'] '+String(e.t||'').slice(0,55));
      const meus=(meusAtivos()||[]).slice(0,8);
      const topNews=timeline().filter(e=>e.prioridade==='alta').slice(0,3).map(e=>tit(e)).join(' | ');
      const prompt='@schwartz Monte o resumão executivo detalhado da Áurea — '+(nomes[ed]||ed)+
        ' (data: '+hojeIso+'; agora: '+horaSP+' Brasília / '+horaNY+' Nova York). '+
        'MERCADOS ABERTOS AGORA: '+ab.abertos.join(', ')+'. '+
        'Status detalhado: B3='+(c?.b3?.state||'—')+', NYSE/Nasdaq à vista='+(c?.us?.state||'—')+', Futuros EUA (CME Globex)='+futUS.label+', Cripto 24/7=Aberto. '+
        'REGRA CRÍTICA: baseie a análise ativa EXCLUSIVAMENTE nos mercados ABERTOS agora. NUNCA use o fechamento do dia anterior ou ativos de bolsas fechadas para prever ou projetar possível abertura. '+
        (ab.apenasCripto?'ATENÇÃO: B3, NYSE/Nasdaq, EWZ/ADRs e Futuros EUA estão TODOS FECHADOS agora. Apenas Cripto 24/7 está negociando ao vivo. Não faça projeção de abertura de B3 ou Wall Street usando dados do último pregão — trate os fechamentos anteriores apenas como contexto histórico encerrado. ':'')+
        (b3Fechada&&ab.ewzAdrsAbertos?'IMPORTANTE: a B3 está fechada agora, mas a bolsa americana está ativa; use EWZ e ADRs brasileiras (PBR, VALE, ITUB, BBD) apenas como referência externa em andamento, sem tratar como leilão oficial. ':'')+
        (b3Fechada&&!ab.ewzAdrsAbertos&&!ab.apenasCripto?'IMPORTANTE: B3 e bolsa americana à vista estão fechadas agora; baseie a leitura ativa nos Futuros EUA e em Cripto 24/7, sem usar fechamento anterior da B3/EWZ para prever abertura. ':'')+
        (futUS.aberto&&domingo?'IMPORTANTE: os Futuros EUA na CME Globex já estão abertos; considere os futuros e cripto 24/7, com atenção à liquidez menor da sessão de domingo. ':'')+
        (p.riskLabel?'Humor ('+(p.riskContext||'Mercados Abertos')+'): '+p.riskLabel+' ('+p.riskScore+'). ':'')+
        (p.divergencia?'Divergência detectada (B3 aberta): '+p.divergencia+' ':'')+
        (p.textoAbertos?'Cotações em negociação ABERTA agora: '+p.textoAbertos+'. ':'')+
        (p.textoFechados?'Referência histórica encerrada (FECHADOS — não usar para prever abertura): '+p.textoFechados+'. ':'')+
        (ab.ewzAdrsAbertos&&adrTxt?'Termômetro externo de Brasil (EWZ e Paridade de ADRs em negociação): '+adrTxt+'. ':'')+
        (m.nome?'Leitura dos mercados abertos: '+m.nome+'. ':'')+
        (agEvs.length?'Agenda alto impacto BR/EUA: '+agEvs.join(' · ')+'. ':'')+
        (meus.length?'Ativos acompanhados pelo trader: '+meus.join(', ')+'. ':'')+
        (topNews?'Principais manchetes: '+topNews+'. ':'')+
        'Traga detalhes práticos e objetivos em 4 blocos: '+
        '1) Mercados Abertos Agora ('+ab.abertos.join(', ')+(domingo?' — atenção à liquidez reduzida de domingo':'')+'), '+
        '2) Contexto Brasil (IBOV, WIN, WDO e Juros — '+(ab.b3Aberto?'leitura do pregão aberto':ab.ewzAdrsAbertos?'B3 fechada; cite EWZ/ADRs abertos como referência externa em andamento':'B3 e bolsas EUA fechadas; foque em cenário estrutural e catalisadores sem projetar abertura pelo dia anterior')+'), '+
        '3) Agenda Crítica BR/EUA (quais horários e dados podem mover o próximo pregão), '+
        '4) Plano Prático e Riscos (preparação objetiva e pontos de atenção nos ativos acompanhados).';
      // v904: a resposta volta à tela pela Cloudflare, nunca pela função analise do Supabase.
      // Indisponibilidade do provedor gratuito apresenta um resumo LOCAL identificado.
      state.resumaoBusy=true;
      state.resumaoEd=ed;
      state.resumaoHtml='';
      repaint();
      try{
        if(typeof tok==='function')await tok(); // Apenas renovação de login, permitida.
        const jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';
        if(jwt.length<40)throw Error('Faça login para usar a IA gratuita.');
        const res=await w.fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-resumao',{
          method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
          headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer '+jwt},
          body:JSON.stringify({edicao:ed,prompt:prompt.slice(0,6000)}),
          signal:AbortSignal.timeout(34000)
        });
        const j=await res.json().catch(()=>({}));
        if(!res.ok||!j.ok||!j.text)throw Error(j.error||'A IA não conseguiu gerar o texto agora.');
        state.resumaoHtml='<div style="margin-bottom:10px;font-size:12.5px;color:var(--gold,var(--gf-amb-tx,#C9A66B));font-weight:700;letter-spacing:.02em">✦ RESUMÃO DA ÁUREA</div>'+
          formatarTextoEditorial(j.text);
      }catch(err){
        const stale=state.mercado?.atualizadoEm?'Último registro: '+when(state.mercado.atualizadoEm)+'.':'Sem carimbo de atualização.';
        const riskExpl=p.riskScore==null?'Sem leitura consolidada nos mercados abertos.':
          p.riskScore>=25?'Humor nos mercados abertos ('+(p.riskContext||'Abertos')+'): **Apetite a Risco (Risk-On, +'+p.riskScore+')**.':
          p.riskScore<=-25?'Humor nos mercados abertos ('+(p.riskContext||'Abertos')+'): **Aversão a Risco (Risk-Off, '+p.riskScore+')**.':
          'Humor nos mercados abertos ('+(p.riskContext||'Abertos')+'): **Neutro/Misto ('+(p.riskScore>0?'+':'')+p.riskScore+')**.';
        let alsTxt='';
        try{const als=typeof w.DiarioAlertasDisparados==='function'?w.DiarioAlertasDisparados():[];if(als.length)alsTxt=' **Alertas disparados agora:** '+als.slice(0,3).map(a=>a.tk+' ('+a.msg+')').join(' · ')+'.';}catch(_){}
        const blocos=[
          '1) Mercados Abertos Agora ('+ab.abertos.join(', ')+')\nStatus Futuros EUA: **'+futUS.label+'**. '+riskExpl+(p.textoAbertos?'\nEm negociação agora: '+p.textoAbertos+'.':''),
          '2) Contexto Brasil (IBOV, WIN, WDO e Juros)\n'+(ab.b3Aberto?'Pregão da B3 aberto. ':(ab.ewzAdrsAbertos?'B3 fechada neste horário; referência externa em andamento por EWZ e ADRs: **'+adrTxt+'**. ':'B3, NYSE/Nasdaq e ADRs fechados neste momento — sem projeção de abertura baseada no pregão anterior. '))+(m.nome&&!/insuficiente|Sem leitura/i.test(m.nome)?'Leitura dos abertos: **'+m.nome+'**. ':'')+(p.divergencia?'\n'+p.divergencia:''),
          '3) Agenda Crítica BR/EUA\n'+(agEvs.length?agEvs.map(x=>'• '+x).join('\n'):'Nenhum evento de alto impacto nos próximos horários. Acompanhe o fluxo técnico e as manchetes corporativas.'),
          '4) Plano Prático e Riscos\nEvite operar nos 10 minutos anteriores a dados de alto impacto.'+alsTxt+(meus.length?' Ativos no seu radar: **'+meus.slice(0,6).join(', ')+'**.':'')
        ];
        state.resumaoHtml='<div style="margin-bottom:10px"><div style="font-size:13px;font-weight:700;color:var(--gold,var(--gf-amb-tx,#C9A66B))">✦ Resumão Local · Leitura Direta dos Mercados Abertos</div>'+
          '<div class="mut sm" style="margin-top:2px">'+escape(String(err?.message||'IA indisponível').slice(0,140))+' · '+escape(stale)+'</div></div>'+
          formatarTextoEditorial(blocos.join('\n\n'));
      }finally{
        state.resumaoBusy=false;
        repaint();
      }
      return;
    }
    const revBtn=event.target.closest('[data-aurea-revisao]');
    if(revBtn&&!state.revisaoBusy){
      const st14=analiseTradesRecentes();
      if(!st14)return;
      const resumo='Últimos 14 dias: '+st14.n+' trades encerrados. '+
        (st14.mTaxa!=null?'Acerto manhã (<12h): '+st14.mTaxa+'% ('+st14.mN+' trades). ':'')+
        (st14.tTaxa!=null?'Acerto tarde (>=12h): '+st14.tTaxa+'% ('+st14.tN+' trades). ':'')+
        (st14.melhor?'Melhor ativo: '+st14.melhor[0]+'. ':'')+
        (st14.pior&&st14.pior[1]<0?'Pior ativo: '+st14.pior[0]+'. ':'')+
        (st14.semStop?st14.semStop+' trade(s) sem stop registrado.':'Todos os trades com stop registrado.');
      if(!w.DiarioCerebroIA?.api){
        w.TraderChat?.open?.();
        if(typeof ecoPergunta==='function')void ecoPergunta('@dow Faça uma revisão pós-pregão dos meus padrões: '+resumo,{pergunta:'✦ Revisão pós-pregão da Áurea'});
        return;
      }
      state.revisaoBusy=true;state.revisaoOut='';repaint();
      try{
        const j=await w.DiarioCerebroIA.api({acao:'gerar',modo:'aula_erro',tema:'gestao de risco psicologia disciplina overtrading stop',extra:'ERRO / PADRÃO DO DIÁRIO: '+resumo});
        const r=j&&j.resultado||{};
        const passos=Array.isArray(r.o_que_fazer)&&r.o_que_fazer.length?'<ul style="margin:4px 0;padding-left:16px">'+r.o_que_fazer.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul>':'';
        state.revisaoOut='<b>'+escape(r.titulo||'Revisão da Áurea')+'</b>'+
          (r.por_que_acontece?'<p style="margin:4px 0">'+escape(r.por_que_acontece)+'</p>':'')+
          passos+
          (r.exercicio?'<p style="margin:4px 0"><b>Exercício prático:</b> '+escape(r.exercicio)+'</p>':'')+
          (r.fonte?'<p class="mut sm" style="margin:4px 0">Fonte do seu Cérebro: '+escape(r.fonte)+'</p>':'');
      }catch(err){
        state.revisaoOut='<span class="mut">Não foi possível consultar o Cérebro agora ('+escape(err?.message||'erro')+').</span>';
      }finally{state.revisaoBusy=false;repaint();}
      return;
    }
    const tick=event.target.closest('[data-intel-ticker]');
    if(tick){
      const value=safeTicker(tick.dataset.intelTicker);
      if(value){w.DiarioInteligencia?.selectAsset(value,state.route);
        /* v1269: ticker de notícia abre a ficha única do ativo (preço, técnico, entre mercados, posição). */
        if(w.DiarioFicha?.abrir)w.DiarioFicha.abrir(value);}
      return;
    }
    if(event.target.closest('[data-intel-push]')){
      if(typeof NP==='undefined')return;
      NP.on ||= {};
      NP.on.intel=NP.on.intel!==true;
      if(typeof alSave==='function')alSave();
      if(typeof turnoPushSync==='function') {
        try{await turnoPushSync(true);}catch(_){}
      }
      repaint();
      return;
    }
    if(!event.target.closest('[data-intel-notify]'))return;
    if(!('Notification' in w))return;
    try {
      const status=await Notification.requestPermission();
      if(status==='granted'){localStorage.setItem('diario-intel-avisos-since',String(Date.now()));}
      repaint();
    }catch(_){}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){try{if(typeof FE!=='undefined')FE.abort?.abort();}catch(_){}state.abort?.abort();clearTimeout(state.boundary);state.boundary=null;}
    else if(state.route){state.abort=new AbortController();repaint();armSession();refresh();}
  });
  w.DiarioPublico?.read('memoria').then(m=>{if(m){state.memoria=m;repaint();}}).catch(()=>{});
  if(w.TraderUI?.onRender)w.TraderUI.onRender('inteligencia-integrada-v807',mount);
  /* v852: manchetes recentes ligadas a um ativo (texto puro, para a explicação da IA na ficha). */
  function noticiasDo(tk){const t=String(tk||'').toUpperCase(),base=t.replace(/\d+$/,'');return timeline().filter(e=>(e.relacoes?.diretos||[]).includes(t)||ligar(e).some(l=>l.tk===t&&l.tipo!=='hipotese')||new RegExp('\\b'+base,'i').test(String(e.titulo||''))).slice(0,6).map(e=>when(e.ultimaAtualizacao)+' · '+tit(e))}
  w.DiarioInteligenciaEtapa1=Object.freeze({montar:mount,porQue,noticiasDo,sentimento,minha,pontosDoDia,meusAtivos,mercadoPlan,relacionados,todosEventos:timeline,refresh,atualizarPulso:atualizarPulsoV1027,inspect:()=>({route:state.route,newsAt:state.newsAt,marketAt:state.marketAt})});
  mount();
  /* v1815: pauta única chegou: redesenha a tela da inteligência (Rádio no Início) uma vez. */
  w.addEventListener?.('diario:pauta',()=>{try{repaint();}catch(_){}});
})(window);

/* v1608: atualiza Humor Global no Início automaticamente ao receber novas cotações (corrigido escopo window + função real atualizarPulso). */
(function (win) {
  if (!win || typeof win.addEventListener !== 'function' || win._dt1608PulsoBound) return;
  win._dt1608PulsoBound = true;
  let _t1608 = null;
  win.addEventListener('diario:pulso-vivo', () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (_t1608) return;
    _t1608 = setTimeout(() => {
      _t1608 = null;
      try {
        if (win.DiarioInteligenciaEtapa1 && typeof win.DiarioInteligenciaEtapa1.atualizarPulso === 'function') {
          win.DiarioInteligenciaEtapa1.atualizarPulso();
        }
      } catch (_) {}
    }, 300);
  });
})(typeof window !== 'undefined' ? window : null);
;
/* === src/shared/atalhos-iphone.js === */
/* v842 — Atalhos do iPhone (Panorama no WhatsApp às 07:00 e 18:30, alerta do checklist e notas por e-mail).
   Depois da troca de projeto do Supabase (16/11) o link antigo dos Atalhos parou de funcionar: o token pessoal
   só existe como hash no banco e o app não tinha onde gerar um novo. Este cartão, em Configurações, gera o token
   (RPC atalhos_gerar_token, protegida por login e RLS), mostra os links prontos para colar no app Atalhos e o
   último uso registrado. O token aparece uma única vez; gerar outro invalida o anterior. Sem polling. */
(function (w) {
  'use strict';
  const d = w.document;
  const st = { token: '', uso: undefined, busy: false, erro: '' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const conf = () => { try { return typeof cfg === 'function' ? cfg() : null; } catch (_) { return null; } };
  const sessao = () => { try { return typeof SESS !== 'undefined' && SESS && SESS.uid ? SESS : null; } catch (_) { return null; } };
  function links(tk) {
    const c = conf(); if (!c?.url || !tk) return [];
    const b = String(c.url).replace(/\/$/, '') + '/functions/v1/';
    return [
      ['Panorama das 07:00 (WhatsApp)', b + 'daily-panorama?token=' + tk + '&turno=manha'],
      ['Panorama das 18:30 (WhatsApp)', b + 'daily-panorama?token=' + tk + '&turno=fechamento'],
      // v1063: o alerta do checklist roda na Cloudflare (Worker diario-radar).
      ['Alerta do checklist (08:40)', 'https://diario-radar.lucianosilva43567.workers.dev/v1/fn/check-morning-status?token=' + tk],
      ['Nota de corretagem (compartilhar PDF)', b + 'inbound-btg-note?token=' + tk],
    ];
  }
  async function ultimoUso() {
    if (!sessao() || typeof rq !== 'function') return;
    try {
      const r = await rq('/rest/v1/atalhos_tokens?select=criado_em,usado_em&user_id=eq.' + encodeURIComponent(sessao().uid));
      const j = await r.json(); st.uso = Array.isArray(j) && j[0] ? j[0] : null;
    } catch (_) { st.uso = null; }
    pinta();
  }
  async function gerar() {
    if (st.busy) return;
    if (!sessao()) { st.erro = 'Entre na sua conta para gerar o link.'; return pinta(); }
    if (st.uso && !confirm('Gerar um novo link? O link antigo dos Atalhos deixa de funcionar.')) return;
    st.busy = true; st.erro = ''; pinta();
    try {
      const r = await rq('/rest/v1/rpc/atalhos_gerar_token', { method: 'POST', body: '{}' });
      const tk = await r.json();
      if (typeof tk !== 'string' || !/^[0-9a-f]{48}$/.test(tk)) throw new Error('Resposta inesperada do servidor.');
      st.token = tk; st.uso = { criado_em: new Date().toISOString(), usado_em: null };
    } catch (e) { st.erro = 'Não foi possível gerar: ' + String(e?.message || e).slice(0, 120); }
    st.busy = false; pinta();
  }
  const dt = (x) => x ? new Date(x).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca';
  function html() {
    const L = links(st.token);
    return '<header class="atl842-h"><div><h3>Atalhos do iPhone · WhatsApp</h3><p>Panorama às 07:00 e 18:30, alerta do checklist e envio de notas. Gere o link e cole no app Atalhos, na ação "Obter conteúdo do URL".</p></div>' +
      '<button type="button" class="btn s" data-atl842-gerar' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? 'Gerando…' : st.uso ? 'Gerar novo link' : 'Gerar link') + '</button></header>' +
      (st.uso !== undefined ? '<p class="atl842-uso">' + (st.uso ? 'Link criado em ' + dt(st.uso.criado_em) + ' · último uso pelo iPhone: <b class="' + (st.uso.usado_em ? 'ok' : 'neg') + '">' + dt(st.uso.usado_em) + '</b>' : 'Nenhum link gerado nesta conta.') + '</p>' : '') +
      (st.uso && !st.uso.usado_em && !st.token ? '<p class="atl842-aviso">O iPhone ainda não usou o link desta conta. Se o WhatsApp recebe só uma mensagem de erro, o Atalho está com o endereço antigo: gere um link novo e troque nas automações.</p>' : '') +
      (st.erro ? '<p class="atl842-aviso">' + esc(st.erro) + '</p>' : '') +
      (L.length ? '<p class="atl842-aviso">Copie agora: por segurança o link completo só aparece desta vez.</p><div class="atl842-lista">' + L.map(([n, u]) => '<div class="atl842-it"><b>' + esc(n) + '</b><code>' + esc(u) + '</code><button type="button" class="btn s" data-atl842-copiar="' + esc(u) + '">Copiar</button></div>').join('') + '</div>' +
        '<ol class="atl842-passos"><li>Abra o app Atalhos → Automação → a das 07:00.</li><li>Na ação "Obter conteúdo do URL", troque o endereço pelo link copiado.</li><li>Repita na das 18:30 e na do checklist.</li><li>Toque em ▶ para testar: a imagem do Panorama deve chegar no WhatsApp.</li></ol>' : '');
  }
  function pinta() { const el = d.getElementById('atl842'); if (el) el.innerHTML = html(); }
  function montar() {
    const host = d.querySelector('#app .dt395-native-mais'); if (!host || d.getElementById('atl842')) return;
    const sec = d.createElement('section'); sec.id = 'atl842'; sec.className = 'card atl842';
    const ref = host.querySelector('#dt414-settings'); ref ? ref.after(sec) : host.appendChild(sec);
    sec.innerHTML = html();
    if (st.uso === undefined) ultimoUso();
  }
  d.addEventListener('click', async (e) => {
    const g = e.target.closest?.('[data-atl842-gerar]'); if (g) { e.preventDefault(); return gerar(); }
    const c = e.target.closest?.('[data-atl842-copiar]');
    if (c) { e.preventDefault(); try { await navigator.clipboard.writeText(c.dataset.atl842Copiar); c.textContent = 'Copiado'; } catch (_) { c.textContent = 'Copie manualmente'; } }
  });
  let agendado = false;
  const obs = new MutationObserver(() => { if (agendado) return; agendado = true; queueMicrotask(() => { agendado = false; montar(); }); });
  const liga = () => { const app = d.getElementById('app'); if (app) { obs.observe(app, { childList: true, subtree: true }); montar(); } };
  d.readyState === 'loading' ? d.addEventListener('DOMContentLoaded', liga) : liga();
  w.DiarioAtalhosIphone = Object.freeze({ montar, links });
})(window);
;
/* === src/shared/inteligencia-etapa2-dados.js === */
/* v808 — Cálculos locais para auditoria, exposição e histórico.
 * Contratos puros: nunca gravam trades, carteira ou preferências. */
(function(root){
 'use strict';
 if(root.DiarioInteligenciaEtapa2Dados)return;
 const finite=x=>typeof x==='number'&&Number.isFinite(x);
 const n=x=>{if(x===null||x===undefined||x==='')return null;const v=Number(x);return Number.isFinite(v)?v:null};
 const date=x=>String(x||'').slice(0,10);
 const ticker=x=>String(x||'').trim().toUpperCase().replace(/[^A-Z0-9.^_-]/g,'').slice(0,24);
 function auditarOperacoes(operacoes,helpers={}){
   const registros=[];
   for(const t of Array.isArray(operacoes)?operacoes:[]){
     if(!t||typeof t!=='object')continue;
     let aberto=false;
     try{aberto=helpers.isOpen?!!helpers.isOpen(t):t.exit===null||t.exit===''||t.exit===undefined;}catch{aberto=true;}
     if(aberto)continue;
     const entry=n(t.entry),exit=n(t.exit),stop=n(t.stop),q=n(t.qty);
     const lado=String(t.side||'').toUpperCase(),tipo=String(t.tipo||'D').toUpperCase(),falhas=[];
     if(!t.ativo)falhas.push({tipo:'dado',texto:'Ativo não informado'});
     if(entry===null||entry<=0)falhas.push({tipo:'dado',texto:'Entrada inválida'});
     if(exit===null||exit<=0)falhas.push({tipo:'dado',texto:'Saída inválida'});
     if(q===null||q<=0)falhas.push({tipo:'dado',texto:'Quantidade inválida'});
     if(!String(t.setup||'').trim())falhas.push({tipo:'dado',texto:'Estratégia não identificada'});
     if(tipo!=='O'&&(stop===null||stop<=0))falhas.push({tipo:'risco',texto:'Stop inicial não registrado'});
     if(tipo!=='O'&&stop>0&&entry>0&&(lado==='C'&&stop>=entry||lado==='V'&&stop<=entry))
       falhas.push({tipo:'risco',texto:'Stop informado no lado incorreto da entrada'});
     if(t.rules==='n')falhas.push({tipo:'disciplina',texto:'Usuário registrou que não seguiu as regras'});
     else if(!t.rules)falhas.push({tipo:'dado',texto:'Checklist de disciplina não preenchido'});
     if(!t.dtx)falhas.push({tipo:'dado',texto:'Data/horário de saída ausente'});
     let pnl=null,r=null;
     try{const x=helpers.pnl?.(t);if(finite(x))pnl=x;}catch(_){}
     try{const x=helpers.r?.(t);if(finite(x))r=x;}catch(_){}
     const rawDate=t.dtx||t.dt,rawTime=t.dt||'';
     registros.push({id:String(t.id||''),ativo:ticker(t.ativo),tipo,lado,dia:date(rawDate),
       hora:/T(\d\d):/.exec(String(rawTime))?.[1]||null,
       setup:String(t.setup||'').trim()||'Não informado',
       regime:String(t.regime||'').trim()||null,volatilidade:finite(n(t.atr))?n(t.atr):null,
       resultado:pnl,r,mkt:String(t.mkt||''),falhas,
       evidencias:{entry,exit,stop,q,rules:t.rules||null},grave:falhas.some(f=>f.tipo==='risco'||f.tipo==='disciplina')});
   }
   const comResultado=registros.filter(t=>finite(t.resultado));
   return {n:registros.length,comResultado:comResultado.length,
     pendencias:registros.filter(t=>t.falhas.length).length,
     graves:registros.filter(t=>t.grave).length,
     registros};
 }
 function resumoCondicoes(registros,criterio,opts={}){
   const list=(Array.isArray(registros)?registros:[]).filter(r=>r&&finite(r.resultado));
   const grupos=new Map(),agenda=new Set(opts.agendaDias||[]);
   for(const r of list){
     let chave='Não classificado';
     if(criterio==='horario')chave=r.hora===null?'Hora desconhecida':String(r.hora).padStart(2,'0')+':00–'+String((Number(r.hora)+1)%24).padStart(2,'0')+':00';
     else if(criterio==='regime')chave=r.regime||'Regime não registrado à época';
     else if(criterio==='setup')chave=r.setup||'Sem estratégia';
     else if(criterio==='agenda')chave=agenda.has(r.dia)?'Dia de divulgação conhecida':'Sem classificação confirmada';
     else if(criterio==='volatilidade')chave=finite(r.volatilidade)?'ATR registrado (valor bruto, sem normalizar por ativo)':'Volatilidade não registrada';
     const group=grupos.get(chave)||{nome:chave,n:0,resultado:0,ganhos:0,perdas:0,semR:0};
     group.n++;group.resultado+=r.resultado;if(r.resultado>0)group.ganhos++;else if(r.resultado<0)group.perdas++;
     if(!finite(r.r))group.semR++;grupos.set(chave,group);
   }
   return [...grupos.values()].sort((a,b)=>b.n-a.n).map(v=>({
     ...v,amostraSuficiente:v.n>=Math.max(5,opts.minAmostra||5),
     taxaAcerto:v.n>=5?100*v.ganhos/v.n:null,
     aviso:v.n<5?'Amostra insuficiente para concluir tendência.':null
   })).slice(0,12);
 }
 function exposicaoCarteira(snap,metadados={}){
   const markets=['BR','US'];const moedas={BR:'BRL',US:'USD'},output=[];
   for(const market of markets){
     const s=snap?.[market]||{},pos=(Array.isArray(s.pos)?s.pos:[]).filter(p=>p&&n(p.v)>0);
     const total=pos.reduce((sum,p)=>sum+n(p.v),0),sector=new Map(),issuer=new Map(),factors=new Map();
     for(const p of pos){
       const val=n(p.v),tk=ticker(p.tk);
       if(!tk||!(val>0))continue;
       const meta=metadados[market+':'+tk]||{},setor=String(meta.setor||meta.sector||'Setor não identificado').slice(0,70);
       const emissor=String(meta.empresa||meta.company_name||tk).slice(0,90);
       const f=/^(PETR|PRIO|RECV|BRAV|XOM|CVX)/.test(tk)?'Energia e petróleo':
         /^(VALE|CSNA|GGBR|USIM|BHP|RIO)/.test(tk)?'Minério e metais':
         /^(ITUB|BBDC|BBAS|SANB|JPM|BAC)/.test(tk)?'Financeiro':null;
       issuer.set(emissor,(issuer.get(emissor)||0)+val);sector.set(setor,(sector.get(setor)||0)+val);
       if(f)factors.set(f,(factors.get(f)||0)+val);
     }
     const rows=map=>[...map].sort((a,b)=>b[1]-a[1]).map(([nome,v])=>({nome,v,pct:total>0?100*v/total:null}));
     output.push({mercado:market,moeda:moedas[market],total,n:pos.length,
       empresas:rows(issuer),setores:rows(sector),fatoresHipoteticos:rows(factors),
       maiorEmpresa:rows(issuer)[0]||null});
   }
   return output;
 }
 const fundamentals=['roe','roic','margem_ebitda','margem_liquida','fcf_yield','divida_liquida_ebitda','pvp','pl','forward_pe','momentum_12_1','score_quant_br','score_quant_us'];
 function mudaFundamentos(atual,anterior){
   const valid=x=>x&&typeof x==='object'&&x.ticker&&typeof x.referencia==='string';
   if(!valid(atual))return {comparavel:false,mudancas:[],motivo:'Sem fonte atual identificada'};
   if(!valid(anterior)||anterior.ticker!==atual.ticker)return {comparavel:false,mudancas:[],motivo:'Sem análise anterior comparável armazenada'};
   if(anterior.referencia===atual.referencia)return {comparavel:false,mudancas:[],motivo:'Mesma referência da fonte; não é mudança entre trimestres'};
   const changes=[];
   for(const k of fundamentals){
     const a=n(atual[k]),b=n(anterior[k]);
     if(a===null||b===null)continue;
     const delta=a-b,pct=b!==0?delta/Math.abs(b)*100:null;
     let efeito='neutro';
     if(['roe','roic','margem_ebitda','margem_liquida','fcf_yield','momentum_12_1','score_quant_br','score_quant_us'].includes(k))efeito=delta<0?'deterioração':'melhoria';
     if(['divida_liquida_ebitda','pvp','pl','forward_pe'].includes(k))efeito=delta>0?'pressão potencial':'alívio potencial';
     changes.push({indicador:k,anterior:b,atual:a,delta,pct,efeito});
   }
   return {comparavel:changes.length>0,mudancas:changes,motivo:changes.length?'Comparação histórica descritiva; não demonstra causalidade nem indica negociação.':'Sem métricas equivalentes entre referências'};
 }
 function extrairFundamentos(row,referencia){
   const out={ticker:ticker(row?.ticker),referencia:String(referencia||''),fonte:String(row?.fonte||row?.source||'snapshot público').slice(0,90)};
   for(const k of fundamentals)if(n(row?.[k])!==null)out[k]=n(row[k]);
   return out;
 }
 function temaEstudo(e){
   const s=String(e?.titulo||e||'').toLowerCase();
   if(/copom|selic|fed|fomc|juros|treasur|taxa/.test(s))return {tema:'Política monetária e curva de juros',mecanica:'Expectativas para os juros alteram desconto dos fluxos de caixa, duration, câmbio e custo de capital.',lab:'eco'};
   if(/cpi|ipca|infla|payroll|emprego/.test(s))return {tema:'Inflação, Phillips e modelo IS–LM',mecanica:'Surpresas de preços ou emprego podem alterar expectativas sobre juros e prêmio de risco, dependendo do regime.',lab:'eco'};
   if(/petrol|brent|wti|opep|opec/.test(s))return {tema:'Choque de oferta e abertura comercial',mecanica:'Preço de energia influencia custos, termos de troca e expectativas de inflação, sem relação mecânica obrigatória com ações.',lab:'eco'};
   if(/balan|resultado|lucro|relevante|divida|margem/.test(s))return {tema:'Fluxo de caixa descontado e valuation',mecanica:'O valor depende de projeções de fluxo de caixa, risco e taxa de desconto; um fato não prova o movimento do preço.',lab:'eco'};
   return {tema:'Transmissão macro e risco',mecanica:'Compare canais de juros, câmbio, commodities e risco; correlação isolada não identifica causalidade.',lab:'eco'};
 }
 root.DiarioInteligenciaEtapa2Dados=Object.freeze({
   auditarOperacoes,resumoCondicoes,exposicaoCarteira,mudaFundamentos,extrairFundamentos,temaEstudo
 });
})(typeof window!=='undefined'?window:globalThis);
;
/* === src/intelligence/etapa2.js === */
/* v808 — Integração nas telas Operações, Carteira, Análises e Estudos.
 * Cliente somente leitura: nenhum setInterval, escrita de trades ou consulta Supabase. */
(function(w,d){
 'use strict';
 if(w.DiarioInteligenciaEtapa2)return;
 const core=w.DiarioInteligenciaEtapa2Dados;
 if(!core)return;
 const URL='https://diario-trader.lucianosilva43567.workers.dev/v2/eventos';
 const state={route:'',abort:null,eventos:[],newsAt:0,newsBusy:false,fundAt:0,metricas:{},
  fundBusy:false,fundError:'',prevFund:{},saved:false};
 const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ok=x=>typeof x==='number'&&Number.isFinite(x);
 const num=x=>ok(x)?x.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2}):'—';
 const pct=x=>ok(x)?num(x)+'%':'—';
 const date=x=>{const ts=Date.parse(x||'');return Number.isFinite(ts)?new Date(ts).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'sem horário verificável';};
 const ss=()=>typeof S!=='undefined'&&S?S:{};
 const posicoes=()=>{try{return typeof carSnap==='function'?carSnap():null}catch(_){return null}};
 /* v1723: dentro de uma modalidade, só os trades dela. Antes Swing e Opções repetiam os trades de Day trade. */
 function daModalidade(L){
   try{const m=modAtual();return m&&typeof modDe==='function'?L.filter(t=>modDe(t)===m):L}catch(_){return L}
 }
 const auditar=()=>core.auditarOperacoes(daModalidade(ss().trades||[]),{
  isOpen:t=>typeof isOpen==='function'?isOpen(t):t.exit==null||t.exit==='',
  pnl:t=>{const x=typeof cBRL==='function'?cBRL(t):null;return x?.pl;},
  r:t=>{const x=typeof calc==='function'?calc(t):null;return x?.r;}
 });
 function historico(){
  try{const payload=JSON.parse(localStorage.getItem('diario-fundamentos-v808')||'{}');
    return payload&&typeof payload==='object'&&!Array.isArray(payload)?payload:{};}catch{return {}}
 }
 function memorizarFundamentos(k,record){
  if(!record?.ticker||!record.referencia)return;
  try{
   const all=historico(),arr=Array.isArray(all[k])?all[k]:[];
   if(!arr.some(x=>x.referencia===record.referencia))arr.push(record);
   all[k]=arr.slice(-4);const keys=Object.keys(all).slice(-80);
   const compact=Object.fromEntries(keys.map(key=>[key,all[key]]));
   localStorage.setItem('diario-fundamentos-v808',JSON.stringify(compact));
  }catch(_){}
 }
 function mercadosAtivos(){
   const p=posicoes();return ['BR','US'].map(m=>({m,tickers:(p?.[m]?.pos||[])
     .map(x=>String(x.tk||'').toUpperCase()).filter(x=>/^[A-Z0-9.^_-]{2,24}$/.test(x)).slice(0,25)}))
     .filter(g=>g.tickers.length);
 }
 function obterMetricas(){
   if(state.fundBusy||Date.now()-state.fundAt<15*60000)return;
   if(!w.DiarioScreeners?.metricasPublicas)return;
   const markets=mercadosAtivos();if(!markets.length)return;
   state.fundBusy=true;state.fundAt=Date.now();state.fundError='';
   Promise.allSettled(markets.map(({m,tickers})=>w.DiarioScreeners.metricasPublicas(m,tickers)))
     .then(results=>{
       let count=0;
       results.forEach((o,i)=>{
         if(o.status!=='fulfilled'){state.fundError='Um dos mercados não trouxe snapshot público completo.';return;}
         const res=o.value;
         if(res.cacheHistorico){state.fundError='Snapshot offline acima do prazo de atualização; não concluir mudanças recentes.';}
         for(const row of res.rows||[]){
           const market=markets[i].m,key=market+':'+String(row.ticker||'').toUpperCase();
           const asOf=row.fundamentals_at||row.balance_date||res.reference;
           const next=core.extrairFundamentos(row,asOf);
           if(next.ticker&&next.referencia){
             const arr=historico()[key]||[];
             const previous=arr.filter(x=>x.referencia!==next.referencia).at(-1)||null;
             state.prevFund[key]=previous;
             memorizarFundamentos(key,next);
           }
           state.metricas[key]={...row,source:res.source,referencia:asOf,
             cacheHistorico:!!res.cacheHistorico,cacheOffline:!!res.cacheOffline};
           count++;
         }
       });
       if(!count&&!state.fundError)state.fundError='Não há métricas públicas verificáveis para os ativos da Carteira.';
       repaint();
     }).catch(()=>{state.fundError='Snapshot fundamentalista não disponível.';repaint()})
     .finally(()=>state.fundBusy=false);
 }
 function obterEventos(){
   const available=w.DiarioInteligenciaEtapa1?.todosEventos?.()||[];
   if(available.length){state.eventos=available;state.newsAt=Date.now();return;}
   if(state.newsBusy||Date.now()-state.newsAt<120000)return;
   state.newsBusy=true;state.newsAt=Date.now();
   (w.DiarioPublico?w.DiarioPublico.get('/v2/eventos',{signal:state.abort?.signal,ttl:120000}):fetch(URL,{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:state.abort?.signal}).then(r=>r.ok?r.json():null)).then(x=>{
       if(!x||!Array.isArray(x.eventos)||x.desatualizado)return;
       state.eventos=x.eventos;repaint();
     }).catch(()=>{}).finally(()=>state.newsBusy=false);
 }
 function painel(t,body){
   const e=d.createElement('section');e.className='card';e.dataset.intelEtapa2='1';
   e.style.cssText='margin:8px 0 12px;min-width:0;overflow-wrap:anywhere';
   e.innerHTML='<div class="top"><b>'+esc(t)+'</b></div><div data-intel-2-content class="sm">'+body+'</div>';
   return e;
 }
 function aviso(v){return '<div class="mut sm">'+esc(v)+'</div>';}
 function avisosAuditoria(a,limit=6){
   const rows=a.registros.filter(x=>x.falhas.length).slice(-limit).reverse();
   if(!rows.length)return aviso('Nenhuma pendência identificada nos registros fechados disponíveis.');
   return rows.map(t=>'<div class="sm" style="padding:8px 0;border-bottom:1px solid var(--bd)">'+
     '<b>'+esc(t.ativo||'Ativo não identificado')+'</b> · '+esc(t.dia)+' · '+esc(t.setup)+
     ' · '+(ok(t.resultado)?'Resultado R$ '+t.resultado.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'resultado não calculável')+
     '<div>'+t.falhas.map(f=>'<div class="'+(f.tipo==='risco'?'r':'mut')+'">'+esc(f.texto)+'</div>').join('')+'</div></div>').join('');
 }
 function performance(a){
   let agenda=[];
   try{agenda=(typeof AG!=='undefined'&&Array.isArray(AG?.v)?AG.v:[])
       .flatMap(o=>o?.eventos||[]).filter(e=>e&&e.imp===1&&e.em).map(e=>String(e.em).slice(0,10));}catch(_){}
   const summary=core.resumoCondicoes(a.registros,'horario');
   const byRegime=core.resumoCondicoes(a.registros,'regime');
   const byCalendar=core.resumoCondicoes(a.registros,'agenda',{agendaDias:agenda});
   const renderGroups=(rows,max=6)=>rows.slice(0,max).map(x=>
     '<div class="sm" style="margin:5px 0"><b>'+esc(x.nome)+'</b> · n = '+x.n+' trade(s) · '+
     (x.amostraSuficiente?'resultado R$ '+num(x.resultado)+' · acerto '+pct(x.taxaAcerto):
     'amostra pequena; sem conclusão estatística')+'</div>').join('')||aviso('n = 0 trades com resultado verificável');
   return '<p class="mut sm">Resultado por condição dos trades fechados. Agrupamentos abaixo não atribuem causas e nunca aplicam regime atual a operações antigas.</p>'+
     '<b>Por horário</b>'+renderGroups(summary)+
     '<b>Por regime registrado na época</b>'+renderGroups(byRegime,4)+
     '<b>Calendário relevante (quando disponível)</b>'+renderGroups(byCalendar,3)+
     '<p class="mut sm">Volatilidade e regime sem histórico sincronizado: classificados como não informados. Para análise inferencial, ampliar a amostra e controlar instrumento e estratégia.</p>';
 }
 function operacoes(){
   const a=auditar();const percentual=a.n?Math.round(a.pendencias/a.n*100):0;
   // v1630: no PC as duas partes ficam lado a lado (antes metade do cartão ficava vazia).
   return '<div class="i2-cols"><div class="i2-col">'+
     '<p><b>Auditor automático de trades encerrados</b></p>'+
     '<p class="sm">n = '+a.n+' operações fechadas · '+a.pendencias+' com pendências ('+percentual+'%) · '+a.graves+' alertas de risco/disciplina</p>'+
     '<p class="mut sm">Entrada, saída, tamanho, stop, setup, horário e disciplina confrontados com os campos existentes. Somente leitura: nenhum trade foi alterado.</p>'+
     avisosAuditoria(a)+'</div><div class="i2-col">'+
     '<div><b>Desempenho por condição de mercado</b></div>'+performance(a)+'</div></div>';
 }
 function exposure(){
   const p=posicoes();
   if(!p)return aviso('Os dados locais da Carteira não estão disponíveis nesta sessão.');
   const result=core.exposicaoCarteira(p,state.metricas);
   const joined=[];
   for(const m of result){
     if(!m.n)continue;
     joined.push('<div style="padding:8px 0"><b>'+esc(m.mercado)+' · '+esc(m.moeda)+'</b>'+
       ' · n = '+m.n+' posição(ões) · patrimônio nesta moeda '+num(m.total)+'</div>');
     if(m.maiorEmpresa)joined.push('<div class="sm">Maior emissor/ativo identificado: <b>'+esc(m.maiorEmpresa.nome)+'</b> · '+pct(m.maiorEmpresa.pct)+'</div>');
     joined.push('<div class="sm"><b>Concentração por setor</b>: '+m.setores.slice(0,5).map(x=>esc(x.nome)+' '+pct(x.pct)).join(' · ')+'</div>');
     joined.push('<div class="sm"><b>Exposição por emissor</b>: '+m.empresas.slice(0,5).map(x=>esc(x.nome)+' '+pct(x.pct)).join(' · ')+'</div>');
     joined.push('<div class="sm"><b>Fatores temáticos hipotéticos</b>: '+(m.fatoresHipoteticos.slice(0,5).map(x=>esc(x.nome)+' '+pct(x.pct)).join(' · ')||'Sem classificação explícita')+'</div>');
   }
   const my=new Set(result.flatMap(m=>m.empresas.map(v=>v.nome)).filter(Boolean));
   const tickers=new Set(mercadosAtivos().flatMap(x=>x.tickers));
   const tied=(state.eventos||[]).filter(e=>Array.isArray(e.tickers)&&e.tickers.some(t=>tickers.has(t))).slice(0,5);
   const ev=tied.map(e=>'<div style="padding:6px 0;border-bottom:1px solid var(--bd)"><b>'+esc(e.titulo)+'</b> · '+
     esc((e.tickers||[]).filter(t=>tickers.has(t)).slice(0,3).join(', '))+
     ' · '+date(e.ultimaAtualizacao)+' · '+esc(e.prioridade)+
     '<div class="mut sm">Associação com ativos não prova impacto causal; relações indiretas são hipóteses.</div></div>').join('');
   return '<p class="mut sm">Risco por mercado, setor, emissor e fator. BRL e USD não são somados sem cotação cambial confiável.</p>'+
     (joined.join('')||aviso('Sem posições com valor verificável.'))+
     '<div style="margin-top:8px"><b>Acontecimentos ligados às posições</b></div>'+
     (ev||aviso('Nenhum evento correlacionado disponível no cache público atual.'))+
     '<p class="mut sm">Setores vêm exclusivamente do screener público quando disponível; concentração não equivale a VaR ou recomendação.</p>';
 }
 function fundamental(onlyTicker){
   const groups=mercadosAtivos(),entries=groups.flatMap(({m,tickers})=>tickers.map(t=>[m+':'+t,m,t]));
   if(onlyTicker&&!entries.some(x=>x[2]===onlyTicker))return '';
   if(!entries.length)return aviso('Cadastre ativos na Carteira para acompanhar mudanças fundamentalistas.');
   let hit=0,html='';
   for(const [key,market,t] of entries.filter(x=>!onlyTicker||x[2]===onlyTicker).slice(0,12)){
     const raw=state.metricas[key];if(!raw)continue;hit++;
     const current=core.extrairFundamentos(raw,raw.referencia);
     const prev=state.prevFund[key]||null;
     const diff=core.mudaFundamentos(current,prev);
     html+='<div style="padding:8px 0;border-bottom:1px solid var(--bd)"><b>'+esc(t)+'</b> · '+esc(market)+
       ' · referência: '+esc(current.referencia||'não informada')+
       (raw.cacheOffline?' · cache offline':'')+
       (diff.comparavel?diff.mudancas.slice(0,5).map(k=>'<div class="sm">'+
         esc(k.indicador)+' · '+num(k.anterior)+' → '+num(k.atual)+
         ' ('+(k.delta>=0?'+':'')+num(k.delta)+') · '+esc(k.efeito)+'</div>').join(''):
         '<div class="mut sm">'+esc(diff.motivo)+'</div>')+'</div>';
   }
   return '<p class="mut sm">Comparação por fonte/data de balanço ou análise anterior, usando apenas snapshot já cacheado pela Cloudflare. Não extrapola múltiplos nem inventa trimestre.</p>'+
     (state.fundError?'<p class="mut">'+esc(state.fundError)+'</p>':'')+
     (state.fundBusy?aviso('Conferindo cache fundamentalista público…'):'')+
     (hit?html:aviso('Sem dados comparáveis disponíveis para as posições.'))+
     '<p class="mut sm">Os snapshots históricos são guardados somente neste navegador. Métrica ausente não recebe nota ou variação fictícia.</p>';
 }
 function estudo(){
   let ctx=null;try{ctx=JSON.parse(sessionStorage.getItem('diario-intel-estudo-v808')||'null')}catch(_){}
   const e=ctx||state.eventos?.[0]||null,theme=core.temaEstudo(e);
   return '<p class="mut sm">Aprendizagem conectada à agenda e aos acontecimentos reais. Abra uma história pelo botão “Estudar impacto” dentro de Notícias.</p>'+
     (e?'<p><b>'+esc(e.titulo||'Evento selecionado')+'</b> · '+date(e.ultimaAtualizacao)+'</p>':'')+
     '<p><b>'+esc(theme.tema)+'</b></p><p>'+esc(theme.mecanica)+'</p>'+
     '<p class="mut sm">Exploração econômica e educacional; não confundir hipótese de transmissão com causalidade comprovada ou recomendação.</p>'+
     '<button type="button" class="btn s" data-intel-estudo-voltar="1" style="min-height:40px">Consultar acontecimento em Mercado</button>';
 }
 function currentRoute(){
   if(typeof tab==='undefined')return '';
   if(['ops','trades','swing','opc','stats'].includes(tab))return 'operacoes';
   if(tab==='carteiras')return 'carteira';
   if(tab==='analises')return 'analises';
   if(tab==='estudos' && typeof ESV!=='undefined' && ESV==='eco')return 'estudos';
   return '';
 }
 function mount(){
   const app=d.getElementById('app');if(!app)return;
   const route=currentRoute(),changed=state.route!==route;
   if(changed){state.abort?.abort();state.abort=route?new AbortController():null;state.route=route;}
   if(!route){app.querySelectorAll('[data-intel-etapa2]').forEach(x=>x.remove());return;}
   if(route==='analises'){
     app.querySelectorAll('[data-intel-etapa2]').forEach(x=>x.remove());
     if(changed){obterMetricas();obterEventos();}
     integrarFundamental();return;
   }
   const el=route==='analises'?app.querySelector('#an-root')||app.querySelector('.dt393-native')||app:
     route==='estudos'?app.querySelector('.dt397-native-mount')||app.querySelector('.dt393-native')||app:
     app.querySelector('.dt393-native')||app.querySelector('.dt393-page')||app;
   const heading={operacoes:'Auditoria e condições operacionais',carteira:'Radar de risco da Carteira',
     analises:'Mudanças fundamentalistas verificáveis',estudos:'Estudos ↔ Mercado real'}[route];
   const html=({operacoes,carteira:exposure,analises:fundamental,estudos:estudo}[route])();
   let panel=app.querySelector('[data-intel-etapa2]');
   if(panel&&panel.dataset.route!==route){panel.remove();panel=null;}
   if(!panel){panel=painel(heading,html);panel.dataset.route=route;
     // v1054: no celular o radar da Carteira vem depois do conteúdo principal (antes ele abria a tela).
     const depois=route==='operacoes'||route==='carteira'&&w.matchMedia?.('(max-width: 767px)').matches; // v1723: em Trades a lista vem primeiro
     depois?el.append(panel):el.prepend(panel);}
   else {const node=panel.querySelector('[data-intel-2-content]');if(node.innerHTML!==html)node.innerHTML=html;}
   if(changed){
     if(route==='carteira'||route==='analises'){obterMetricas();obterEventos();}
     if(route==='estudos')obterEventos();
   }
 }
 function integrarFundamental(){
   // O conteúdo passa a fazer parte da explicação do ativo existente, sem card substituto.
   const node=d.querySelector('#scr-detail [data-fundamental-history]');
   if(node){const html=fundamental(node.dataset.fundamentalHistory);if(node.innerHTML!==html)node.innerHTML=html;}
 }
 function repaint(){
   if(!state.route)return;
   if(state.route==='analises'){integrarFundamental();return;}
   const node=d.querySelector('[data-intel-etapa2] [data-intel-2-content]');
   if(node)node.innerHTML=({operacoes,carteira:exposure,analises:fundamental,estudos:estudo}[state.route])();
 }
 function studySelected(eventId){
   const all=w.DiarioInteligenciaEtapa1?.todosEventos?.()||state.eventos||[];
   const found=all.find(e=>String(e?.id)===String(eventId));
   if(!found)return;
   const ctx={titulo:String(found.titulo||'').slice(0,180),tema:String(found.tema||''),ultimaAtualizacao:found.ultimaAtualizacao};
   try{sessionStorage.setItem('diario-intel-estudo-v808',JSON.stringify(ctx))}catch(_){}
   if(typeof ESV!=='undefined')ESV='eco';
   if(typeof irPara==='function')irPara('estudos');else if(typeof tab!=='undefined'){tab='estudos';if(typeof render==='function')render();}
 }
 d.addEventListener('click',e=>{
   const link=e.target.closest('[data-intel-study]');
   if(link){e.preventDefault();studySelected(link.dataset.intelStudy);return}
   if(e.target.closest('[data-intel-estudo-voltar]')){
     if(typeof MKT!=='undefined')MKT.tab='nt';
     if(typeof irPara==='function')irPara('mercado');
   }
 });
 if(w.TraderUI?.onRender)w.TraderUI.onRender('inteligencia-integrada-v808',mount);
 w.DiarioInteligenciaEtapa2=Object.freeze({auditar,exposure,estudo,fundamental,inspecionar:()=>({route:state.route,newsAt:state.newsAt,fundAt:state.fundAt})});
})(window,document);
;
/* === src/journal/onde-ganho-v1054.js === */
/* v1054 (Etapa 7) — "Onde você ganha e onde perde".
 * Lê os mesmos registros do Dashboard (dshTodas: v = resultado em R$, r = múltiplo de R,
 * setup, emo, h = hora de entrada, d = data, at = ativo, ok = seguiu as regras) e aponta
 * os grupos que mais somam e os que mais tiram dinheiro. Só leitura; nada é salvo nem enviado.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.DiarioOndeGanho) return;

  var MIN = 3; // grupos com menos trades não entram (evita conclusão por acaso)
  var EMO = { calmo: 'Calmo', focado: 'Focado', ansioso: 'Ansioso', cansado: 'Cansado', euforico: 'Eufórico', medo: 'Com medo', raiva: 'Com raiva', fomo: 'FOMO' };
  var DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

  function dimensoes(t) {
    var out = [];
    if (t.setup && t.setup !== 'Sem setup') out.push(['Setup', t.setup]);
    if (t.emo) out.push(['Emoção', EMO[t.emo] || t.emo]);
    if (t.h != null && isFinite(t.h)) out.push(['Horário', String(t.h).padStart(2, '0') + 'h–' + String(t.h + 1).padStart(2, '0') + 'h']);
    if (/^\d{4}-\d{2}-\d{2}$/.test(t.d || '')) out.push(['Dia', DIAS[new Date(t.d + 'T12:00:00Z').getUTCDay()]]);
    if (t.at && t.at !== '?') out.push(['Ativo', t.at]);
    if (typeof t.ok === 'boolean') out.push(['Regras', t.ok ? 'Seguiu as regras' : 'Quebrou as regras']);
    if (t.cm) out.push(['Mercado', t.cm === 'a favor' ? 'Com confirmação entre mercados' : 'Sem confirmação entre mercados']);
    return out;
  }

  function analisar(registros) {
    var lista = (Array.isArray(registros) ? registros : []).filter(function (t) { return t && isFinite(t.v); });
    var grupos = new Map();
    lista.forEach(function (t) {
      dimensoes(t).forEach(function (par) {
        var chave = par[0] + '\u0000' + par[1];
        var g = grupos.get(chave) || { tipo: par[0], nome: par[1], n: 0, v: 0, ganhos: 0, rs: [] };
        g.n++; g.v += +t.v; if (+t.v > 0) g.ganhos++; if (t.r != null && isFinite(t.r)) g.rs.push(+t.r);
        grupos.set(chave, g);
      });
    });
    var validos = Array.from(grupos.values()).filter(function (g) { return g.n >= MIN; }).map(function (g) {
      return { tipo: g.tipo, nome: g.nome, n: g.n, v: g.v, acerto: g.ganhos / g.n, rMedio: g.rs.length ? g.rs.reduce(function (a, b) { return a + b; }, 0) / g.rs.length : null };
    });
    var ganha = validos.filter(function (g) { return g.v > 0; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 3);
    var perde = validos.filter(function (g) { return g.v < 0; }).sort(function (a, b) { return a.v - b.v; }).slice(0, 3);
    return { total: lista.length, ganha: ganha, perde: perde };
  }

  var brl = function (v) { return (v < 0 ? '−' : '+') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function linha(g) {
    var r = g.rMedio == null ? '' : ' · ' + g.rMedio.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '× o risco';
    return '<li><span class="og-tipo">' + esc(g.tipo) + '</span><b>' + esc(g.nome) + '</b>' +
      '<small>' + g.n + ' trades · ' + Math.round(g.acerto * 100) + '% de acerto' + r + '</small>' +
      '<em class="' + (g.v >= 0 ? 'g' : 'r') + '">' + brl(g.v) + '</em></li>';
  }

  /* v1270 — Confirmação entre mercados na entrada: a favor × sem. Só trades com contexto gravado na hora. */
  function confirmacao(registros) {
    var com = { n: 0, v: 0, g: 0, rs: [] }, sem = { n: 0, v: 0, g: 0, rs: [] };
    (Array.isArray(registros) ? registros : []).forEach(function (t) {
      if (!t || !t.cm || !isFinite(t.v)) return;
      var g = t.cm === 'a favor' ? com : sem;
      g.n++; g.v += +t.v; if (+t.v > 0) g.g++; if (t.r != null && isFinite(t.r)) g.rs.push(+t.r);
    });
    return { com: com, sem: sem };
  }
  function confHtml(registros) {
    var c = confirmacao(registros);
    if (!c.com.n && !c.sem.n) return '';
    var col = function (nome, g) {
      if (!g.n) return '<div><h3>' + esc(nome) + '</h3><p class="og-vazio">Nenhum trade ainda.</p></div>';
      var r = g.rs.length ? (g.rs.reduce(function (a, b) { return a + b; }, 0) / g.rs.length).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '× o risco' : '—';
      return '<div><h3>' + esc(nome) + '</h3><ol><li><b>' + g.n + ' trades</b><small>' + Math.round(g.g / g.n * 100) + '% de acerto · média ' + r + '</small><em class="' + (g.v >= 0 ? 'g' : 'r') + '">' + brl(g.v) + '</em></li></ol></div>';
    };
    var n = Math.min(c.com.n, c.sem.n);
    return '<div class="og-conf"><h3>Confirmação entre mercados na entrada</h3><div class="og-cols">' + col('Com confirmação a favor', c.com) + col('Sem confirmação', c.sem) + '</div>' +
      '<p class="og-nota">' + (n < 10 ? 'Amostra pequena (' + c.com.n + ' × ' + c.sem.n + ' trades): ainda não dá para concluir. ' : '') +
      'Contexto gravado na hora em que a operação foi registrada (suporte confirmado para compra; resistência confirmada para venda). Trades sem contexto ficam de fora.</p></div>';
  }
  function html(registros) {
    var a = analisar(registros);
    if (a.total < MIN) return '';
    var vazio = '<li class="og-vazio">Ainda sem um grupo com ' + MIN + '+ trades aqui.</li>';
    return '<section class="v4-card og1054" aria-label="Onde você ganha e onde perde">' +
      '<header><h2>Onde você ganha e onde perde</h2><small>' + a.total + ' trades no período · grupos com ' + MIN + '+ trades</small></header>' +
      '<div class="og-cols"><div><h3 class="g">Onde você ganha</h3><ol>' + (a.ganha.map(linha).join('') || vazio) + '</ol></div>' +
      '<div><h3 class="r">Onde você perde</h3><ol>' + (a.perde.map(linha).join('') || vazio) + '</ol></div></div>' + confHtml(registros) + '</section>';
  }

  window.DiarioOndeGanho = Object.freeze({ analisar: analisar, html: html, confirmacao: confirmacao, minimo: MIN, versao: 1270 });
})();
;
/* === terminal-gp-paineis.js === */
/* Gerado de src/navigation/terminal-gp-paineis.js · SHA256 b07588ef0b3391240ee878b6517af048537cd0e9b70dcc01362916af9c8d5c87 */
(function(root,doc){"use strict";if(root.DiarioTerminalGpPaineis)return;const K_PREF="diario-gp-paineis-v1096";const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const nf=(v,d=2)=>v==null||!Number.isFinite(Number(v))?"—":Number(v).toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d});const fmtVol=v=>{if(v==null)return"—";const n=Number(v);if(!Number.isFinite(n))return"—";const a=Math.abs(n);if(a>=1e12)return(n/1e12).toFixed(2).replace(".",",")+"T";if(a>=1e9)return(n/1e9).toFixed(2).replace(".",",")+"B";if(a>=1e6)return(n/1e6).toFixed(1).replace(".",",")+"M";if(a>=1e3)return(n/1e3).toFixed(1).replace(".",",")+"K";return n.toLocaleString("pt-BR",{maximumFractionDigits:a<1?6:2})};const g=(fn,fb)=>{try{const v=fn();return v===undefined?fb:v}catch{return fb}};const TOOLS_SVG=[["cursor","Cursor / Mira",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3l14 9-7 1-3 7z"/></svg>'],["cross","Mira",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/></svg>'],["trend","Linha de tendência",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="4" y1="18" x2="20" y2="6"/><circle cx="4" cy="18" r="1.8"/><circle cx="20" cy="6" r="1.8"/></svg>'],["hline","Linha horizontal",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2"/></svg>'],["rect","Retângulo / Zona S/R",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg>'],["fibo","Retração de Fibonacci",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="3" y1="5" x2="21" y2="5"/><line x1="3" y1="10" x2="21" y2="10" stroke-dasharray="3 2"/><line x1="3" y1="15" x2="21" y2="15" stroke-dasharray="3 2"/><line x1="3" y1="20" x2="21" y2="20"/></svg>'],["projection","Projeção de Fibonacci (3 pontos)",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 19L9 7l5 7 7-11M15 3h6v6"/></svg>'],["measure","Medição %",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 17l14-14 4 4-14 14H3z"/></svg>'],["magnet","Ímã nos candles",'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 5v7a6 6 0 0 0 12 0V5"/><line x1="6" y1="9" x2="9" y2="9"/><line x1="15" y1="9" x2="18" y2="9"/></svg>']];const TEMPLATES={meu_operacional:{nome:"Meu operacional",ma:[20,50,200],obv:true,vol:true,rsi:false},limpo:{nome:"Gráfico limpo",ma:[],obv:false,vol:false,rsi:false},pisani:{nome:"Pisani",ma:[20,200],obv:true,vol:true,rsi:false},fibonaccing:{nome:"Fibonaccing",ma:[20],obv:true,vol:true,rsi:true},minervini:{nome:"Minervini",ma:[50,200],obv:false,vol:true,rsi:false},lemos:{nome:"Lemos",ma:[20],obv:false,vol:true,rsi:false},oneil:{nome:"O'Neil",ma:[50,200],obv:false,vol:true,rsi:false},pring:{nome:"Pring",ma:[50],obv:true,vol:false,rsi:true},bollinger:{nome:"Bollinger",ma:[20],obv:false,vol:true,rsi:false},completa:{nome:"Análise técnica completa",ma:[20,50,200],obv:true,vol:true,rsi:true},daytrade:{nome:"Day trade",ma:[20],obv:true,vol:true,rsi:false},swing:{nome:"Swing trade",ma:[20,50],obv:true,vol:true,rsi:true},macro:{nome:"Análise macroeconômica",ma:[50,200],obv:false,vol:false,rsi:false}};const MONITOR_BASE=[["IBOV","Ibovespa","Índice"],["USDBRL","Dólar / Real","FX"],["PETR4","Petrobras PN","B3"],["VALE3","Vale ON","B3"],["ITUB4","Itaú PN","B3"],["BBAS3","Banco do Brasil","B3"],["WEGE3","WEG ON","B3"],["SPX","S&P 500","EUA"],["NDX","Nasdaq 100","EUA"],["BRENT","Petróleo Brent","Comm"],["BTCUSD","Bitcoin","Cripto"]];const isDeskInit=typeof innerWidth==="number"&&innerWidth>=1024;const DEFAULT_PREF={sideOpen:isDeskInit,topSideTab:isDeskInit?"monitor":"noticias",sideWidth:isDeskInit?360:290,newsFilter:"todas",bottomState:isDeskInit?"partial":"collapsed",bottomTab:"fundamentos",obv:true,vol:true,rsi:false,tool:"cursor",template:"meu_operacional"};let pref=(()=>{try{const saved=JSON.parse(localStorage.getItem(K_PREF)||"null");if(saved&&typeof saved==="object")return{...DEFAULT_PREF,...saved};return{...DEFAULT_PREF}}catch{return{...DEFAULT_PREF}}})();const savePref=()=>{try{localStorage.setItem(K_PREF,JSON.stringify(pref))}catch{}};function classifyAsset(sym){const t=String(sym||"").toUpperCase().trim();if(/^(IBOV|SPX|NDX|DJI|VIX|WIN|WINFUT|WIN[A-Z]\d{2})$/.test(t))return"indice";if(/^(DXY|WDO|WDOFUT|WDO[A-Z]\d{2})$/.test(t)||/^(USD|EUR|GBP|JPY|BRL|CAD|AUD|CHF|CNY|CNH|NZD|MXN|ZAR|SEK|NOK)(USD|EUR|GBP|JPY|BRL|CAD|AUD|CHF|CNY|CNH|NZD|MXN|ZAR|SEK|NOK)$/.test(t)||t.startsWith("BC:"))return"moeda";if(/^(BTC|ETH|SOL|BNB|XRP|ADA|DOGE|AVAX|DOT|LINK|LTC|BCH|TRX|XLM|SUI|TON|HBAR|UNI|AAVE)(USD|USDT|USDC|BRL)?$/.test(t))return"cripto";if(/^(EWZ|SPY|QQQ|IVV|VOO|VTI|DIA|IWM|GLD|TLT|IEF|BND)$/.test(t))return"etf";if(/^(BRENT|WTI|OURO|COBRE|PRATA|GC=F|CL=F)$/.test(t))return"commodity";if(/^[A-Z]{4}11$/.test(t)){if(/^(BOVA|IVVB|SMAL|HASH|DIVO|GOLD|IMAB|IRFM|FIXA)11$/.test(t))return"etf";return"fii"}if(/^[A-Z]{4}\d{1,2}$/.test(t))return"acao_br";return"acao_us"}function bottomTabsForClass(classe){if(classe==="cripto")return[["estatisticas","Estatísticas"],["evidencias","Evidências"],["teses","Teses"],["conselho","Conselho IA"]];if(classe==="fii")return[["fii","FII · P/VP & DY"],["evidencias","Evidências"],["teses","Teses"],["conselho","Conselho IA"]];if(classe==="etf")return[["etf","ETF · Benchmark"],["evidencias","Evidências"],["teses","Teses"],["conselho","Conselho IA"]];if(["moeda","indice","commodity"].includes(classe))return[["macro","Contexto Macro"],["evidencias","Evidências"],["teses","Teses"],["conselho","Conselho IA"]];return[["fundamentos","Fundamentos"],["resultados","Resultados"],["dividendos","Dividendos"],["valuation","Valuation"],["teses","Teses"],["evidencias","Evidências"]]}function getActiveState(){const s=g(()=>root.DIARIO_GP421?.state?.(),null)||g(()=>root.DIARIO_V421?.get?.(),null);return s&&s.a?s:{a:"IBOV",per:"1A",freq:"D",ma:[]}}function getBars(sym){const L=g(()=>root.TRM?.tec?.velas?.(sym,"1d")?.L,null);if(!Array.isArray(L)||L.length<2)return[];return L.filter(x=>Array.isArray(x)&&Number.isFinite(x[4])&&x[4]>0)}function computeObv(bars){if(!bars.every(b=>Number.isFinite(b[4])&&Number.isFinite(b[5])&&b[5]>=0))return new Array(bars.length).fill(null);const out=new Array(bars.length).fill(0);let acc=0;for(let i=1;i<bars.length;i++){const vol=bars[i][5];if(bars[i][4]>bars[i-1][4])acc+=vol;else if(bars[i][4]<bars[i-1][4])acc-=vol;out[i]=acc}return out}function computeRsi(bars,period=14){const out=new Array(bars.length).fill(null);if(bars.length<=period)return out;let gain=0,loss=0;for(let i=1;i<=period;i++){const d=bars[i][4]-bars[i-1][4];if(d>0)gain+=d;else loss-=d}let ag=gain/period,al=loss/period;out[period]=al===0?ag===0?50:100:100-100/(1+ag/al);for(let i=period+1;i<bars.length;i++){const d=bars[i][4]-bars[i-1][4];ag=(ag*(period-1)+(d>0?d:0))/period;al=(al*(period-1)+(d<0?-d:0))/period;out[i]=al===0?ag===0?50:100:100-100/(1+ag/al)}return out}function renderLineSubchart(title,series,opts){const slice=series;const valid=slice.filter(v=>v!=null&&Number.isFinite(v));if(valid.length<3)return"";const W=opts.geometry.width,H=68,padL=opts.geometry.left,padR=opts.geometry.right,cw=W-padL-padR;const mn=opts.fixedMin!=null?opts.fixedMin:Math.min(...valid);const mx=opts.fixedMax!=null?opts.fixedMax:Math.max(...valid);const sp=mx-mn||1;const xAt=i=>padL+i*(opts.geometry.step||cw/Math.max(1,slice.length-1));const yAt=v=>10+(mx-v)/sp*(H-18);let path="",pen=false;for(let i=0;i<slice.length;i++){const v=slice[i];if(v==null||!Number.isFinite(v)){pen=false;continue}path+=(pen?"L":"M")+xAt(i).toFixed(1)+","+yAt(v).toFixed(1);pen=true}const last=slice.at(-1);const lbl=opts.fmt?opts.fmt(last):nf(last,1);const ly=Number.isFinite(last)?Math.max(12,Math.min(H-10,yAt(last))):24;const refs=(opts.refs||[]).map(r=>`<line x1="${padL}" x2="${W-padR}" y1="${yAt(r).toFixed(1)}" y2="${yAt(r).toFixed(1)}" stroke="#262C3A" stroke-dasharray="3 3"/>`).join("");return`<div class="gp-sub-card"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${E(title)}">${refs}<path d="${path}" fill="none" stroke="${opts.color}" stroke-width="1.5"/><text x="8" y="13" fill="#CBD5E1" font-size="10.5" font-weight="600">${E(title)}  <tspan fill="${opts.color}">${E(lbl)}</tspan></text><rect x="${W-padR+2}" y="${(ly-8).toFixed(1)}" width="${padR-6}" height="16" rx="3" fill="${opts.color}"/><text x="${W-padR+6}" y="${(ly+3.5).toFixed(1)}" fill="#0A0C10" font-size="9.5" font-weight="800">${E(lbl)}</text></svg></div>`}function volumePresentation(bars,geometry){const kind=geometry?.volume?.kind||"raw",currency=geometry?.volume?.currency||"";const source=Array.isArray(geometry?.volumeValues)&&geometry.volumeValues.length===bars.length?geometry.volumeValues:bars.map(b=>b[5]);const vals=source.map(v=>Number.isFinite(v)&&v>=0?v:null);const financial=kind==="quote"||kind==="estimate";const title=kind==="estimate"?"Volume Financeiro estim.":kind==="quote"?"Volume Financeiro":"Volume";return{vals:vals,title:title,aria:financial?"Volume financeiro":"Volume",currency:currency,estimated:kind==="estimate"}}function renderVolSubchart(bars,geometry){const slice=bars;if(slice.length<3)return"";const view=volumePresentation(slice,geometry),vols=view.vals;const mx=Math.max(0,...vols.filter(Number.isFinite));if(mx<=0)return"";const W=geometry.width,H=64,padL=geometry.left,padR=geometry.right,cw=W-padL-padR;const bw=geometry.step||cw/Math.max(1,slice.length-1);const rects=slice.map((b,i)=>{if(vols[i]==null)return"";const h=vols[i]/mx*(H-16);const up=b[4]>=b[1];return`<rect x="${(padL+i*bw-Math.min(14,bw*.68)/2).toFixed(1)}" y="${(H-4-h).toFixed(1)}" width="${Math.min(14,bw*.68).toFixed(1)}" height="${h.toFixed(1)}" fill="${up?"#10B981":"#EF4444"}" opacity="0.72"/>`}).join("");const lastV=vols[vols.length-1];const lbl=fmtVol(lastV);const full=lastV==null?"—":lastV.toLocaleString("pt-BR",{maximumFractionDigits:6});return`<div class="gp-sub-card"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${view.aria}"><title>${E(view.title+(view.currency?" · "+view.currency:"")+" · "+full+(view.estimated?" (fechamento × quantidade)":""))}</title>${rects}<text x="8" y="13" fill="#CBD5E1" font-size="10.5" font-weight="600">${E(view.title+(view.currency?" · "+view.currency:""))}  <tspan fill="#10B981">${E(lbl)}</tspan></text><rect x="${W-padR+2}" y="24" width="${padR-6}" height="16" rx="3" fill="#10B981"/><text x="${W-padR+6}" y="35.5" fill="#0A0C10" font-size="9.5" font-weight="800">${E(lbl)}</text></svg></div>`}let newsAt=0,newsBusy=false;function ensureNews(){if(newsBusy||Date.now()-newsAt<18e4||typeof root.TRM?.trFn!=="function")return;newsAt=Date.now();newsBusy=true;Promise.resolve().then(()=>root.TRM.trFn("noticias",{},18e4)).catch(()=>{}).finally(()=>{newsBusy=false;if(g(()=>tab,"")==="term")schedule()})}function getContextualNews(sym){const raw=g(()=>root.TRM?.trGet?.("noticias",{})?.v?.itens,null)||g(()=>root.NT?.v?.itens,null)||[];if(!Array.isArray(raw)||!raw.length){ensureNews();return[]}const kwMap={PETR4:["petrobras","petroleo","brent","wti","combustivel","diesel"],VALE3:["vale","minerio","china","siderurgia","ferro"],ITUB4:["itau","banco","credito","selic","juros"],BBAS3:["banco do brasil","banco","agro","selic"],BTCUSD:["bitcoin","btc","cripto","etf","fed"],IBOV:["ibovespa","b3","copom","selic","fiscal"],USDBRL:["dolar","cambio","ptax","fiscal","fed"]};const kws=kwMap[sym]||[sym.toLowerCase()];if(pref.newsFilter==="empresa"){const d=raw.filter(it=>(String(it.t||"")+" "+(it.tags||[]).join(" ")).toLowerCase().includes(kws[0]));return d.slice(0,6)}if(pref.newsFilter==="setor"){const d=raw.filter(it=>kws.some(k=>(String(it.t||"")+" "+(it.tags||[]).join(" ")).toLowerCase().includes(k)));return d.slice(0,6)}if(pref.newsFilter==="macro"){return raw.filter(it=>/\b(copom|fed|selic|infla[cç][aã]o|juros|payroll|pib|cpi|pce|banco central|tesouro|treasury|macroeconomia)\b/i.test(String(it.t||"")+" "+(Array.isArray(it.tags)?it.tags.join(" "):""))).slice(0,6)}const direta=raw.filter(it=>kws.some(k=>(String(it.t||"")+" "+(it.tags||[]).join(" ")).toLowerCase().includes(k))).slice(0,4);const seen=new Set(direta.map(x=>x.t));return[...direta,...raw.filter(it=>!seen.has(it.t))].slice(0,6)}function quoteOf(tk){const q=g(()=>root.TRM?.melhorPx?.(tk),null)||g(()=>{const u=root.DiarioPreco?.get?.(tk);return u&&u.px>0?u:null},null);if(q&&Number.isFinite(q.px)&&q.px>0)return{px:q.px,chg:Number.isFinite(q.d1)?q.d1:null,label:"Cotação disponível; consulte o status de mercado"};const b=getBars(tk);if(b.length>=2){const last=b[b.length-1][4],prev=b[b.length-2][4];return{px:last,chg:prev>0?(last/prev-1)*100:null,label:"Último candle diário disponível"}}const p=g(()=>root.TRM?.TR?.profit?.[tk]?.px,null);return{px:p,chg:null,label:"Último dado disponível"}}function buildEvidencias(sym,bars){if(!root.DiarioEvidenciasEngine?.analyzeTechnicalEvidence||bars.length<30)return null;try{const norm=bars.map(b=>({t:b[0]*1e3,o:b[1],h:b[2],l:b[3],c:b[4],v:b[5]||0}));return root.DiarioEvidenciasEngine.analyzeTechnicalEvidence({ticker:sym,market:classifyAsset(sym)==="cripto"?"CRYPTO":/^[A-Z]{4}\d{1,2}$/.test(sym)?"BR":"US",tf:"1d",candles:norm})}catch{return null}}const SIDE_TABS=[["noticias","Notícias"],["monitor","Monitor"],["aurea","Áurea"],["alertas","Alertas"]];const sideTab=()=>SIDE_TABS.some(([k])=>k===pref.topSideTab)?pref.topSideTab:"noticias";const sideWidth=()=>[240,290,360,420].includes(Number(pref.sideWidth))?Number(pref.sideWidth):290;function safeNewsUrl(value){try{const u=new URL(value);return["https:","http:"].includes(u.protocol)?u.href:""}catch{return""}}function renderSideHtml(sym,bars,onlyBody){const selected=onlyBody||sideTab();let body="";if(selected==="monitor"){body='<p class="gp-muted">Cotações disponíveis no app; sem garantia de tempo real.</p><table class="gp-mon-tbl"><thead><tr><th>Ativo</th><th class="num">Último</th><th class="num">Var. %</th></tr></thead><tbody>'+MONITOR_BASE.map(([tk,nm])=>{const q=quoteOf(tk),cl=q.chg==null?"":q.chg>=0?"up":"dn";return'<tr class="'+(tk===sym?"on":"")+'"><td><button type="button" class="gp-monitor-pick" data-gpp-pick="'+E(tk)+'" title="'+E(nm)+'">'+(g(()=>root.TraderAssetIdentity.avatar(tk,{small:true})?.outerHTML,"")||"")+E(tk)+'</button></td><td class="num" title="'+E(q.label)+'">'+nf(q.px,q.px>=1e3?0:2)+'</td><td class="num '+cl+'">'+(q.chg==null?"—":(q.chg>=0?"+":"")+nf(q.chg,2)+"%")+"</td></tr>"}).join("")+"</tbody></table>"}else if(selected==="noticias"){const news=getContextualNews(sym);body='<div class="gp-nfilt">'+[["todas","Todas"],["empresa","Ativo"],["setor","Relacionadas"],["macro","Macro"]].map(([k,l])=>'<button type="button" class="'+(pref.newsFilter===k?"on":"")+'" aria-pressed="'+(pref.newsFilter===k)+'" data-gpp-nfilt="'+k+'">'+l+"</button>").join("")+'</div><div class="gp-news-scroll">'+(news.length?news.map(it=>{const url=safeNewsUrl(it.l),date=it.d?new Date(it.d):null,hr=date&&Number.isFinite(date.getTime())?date.toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";return'<article class="gp-news-it"><span class="gp-news-hr">'+E(hr)+"</span><div>"+(url?'<a href="'+E(url)+'" target="_blank" rel="noopener noreferrer">'+E(it.t)+"</a>":"<strong>"+E(it.t)+"</strong>")+"<small>"+E(it.f||it.fonte||"Mercado")+' · <button type="button" data-gpp-newsai="'+E(it.t)+'">Analisar</button></small></div></article>'}).join(""):'<p class="gp-muted">'+(newsBusy?"Carregando manchetes…":"Nenhuma manchete disponível neste filtro.")+"</p>")+'</div><button type="button" class="gp-btn" data-gpp-cmd="NEWS">Central de notícias</button>'}else if(selected==="aurea"){const last=bars.at(-1)?.[4],sma20=bars.length>=20?bars.slice(-20).reduce((s,b)=>s+b[4],0)/20:null,hi20=bars.length>=20?Math.max(...bars.slice(-20).map(b=>b[2])):null,lo20=bars.length>=20?Math.min(...bars.slice(-20).map(b=>b[3])):null;body='<p class="gp-muted">Contexto diário calculado · não é parecer da IA.</p><p class="gp-aurea-txt">'+(last?E(sym)+" · último fechamento "+nf(last)+(sma20?" · "+(last>=sma20?"acima":"abaixo")+" da MM20 ("+nf(sma20)+")":"")+"<br>Máxima / mínima dos últimos 20 candles: "+nf(hi20)+" / "+nf(lo20):"Histórico diário indisponível.")+'</p><button type="button" class="gp-gold-cta" data-gpp-ask="livermore" data-gpp-q="Análise técnica bilateral completa com Dow, OBV, Fibonacci, gatilhos, alvos e invalidação">Análise técnica completa</button><button type="button" class="gp-btn" data-gpp-cmd="WMAP">Mapa mundial</button>'}else{const list=(g(()=>root.S?.ax?.alpx,[])||[]).filter(a=>!a.fired).slice(-6).reverse();body='<div class="gp-al-box"><button type="button" class="gp-btn" data-gpp-cmd="ALRT">Abrir central de alertas</button>'+(list.map(a=>'<div class="gp-al-row"><b>'+E(a.c||a.s)+"</b><span>"+E(a.op)+" "+nf(a.v)+"</span></div>").join("")||'<p class="gp-muted">Nenhum alerta ativo disponível.</p>')+"</div>"}if(onlyBody)return body;const desktop=doc.body.classList.contains("tpro-clean-chrome")&&!doc.body.classList.contains("tpro-mobile");const extras=desktop?["monitor","noticias","aurea"].filter(k=>k!==selected).map(k=>'<section class="gp-scard gp-side-extra"><h3 class="gp-scard-tit">'+E(k==="monitor"?"Monitor":k==="noticias"?"Notícias · "+sym:"Áurea · Contexto do ativo")+'</h3><div class="gp-scard-body">'+renderSideHtml(sym,bars,k)+"</div></section>").join(""):"";return'<aside class="gp-ctx-side gp-side-single" aria-label="Painel lateral contextual"><div class="gp-side-head"><b>'+E(sym)+'</b><label class="gp-side-size">Largura <select data-gpp-width aria-label="Largura do painel lateral">'+[240,290,360,420].map(n=>'<option value="'+n+'"'+(sideWidth()===n?" selected":"")+">"+n+" px</option>").join("")+'</select></label><button type="button" class="gp-side-x" data-gpp-toggle="sideOpen" aria-label="Recolher lateral">×</button></div><div class="gp-ctx-tabs">'+SIDE_TABS.map(([k,l])=>'<button type="button" class="'+(selected===k?"on":"")+'" aria-pressed="'+(selected===k)+'" data-gpp-topside="'+k+'">'+l+"</button>").join("")+'</div><section class="gp-scard gp-side-content" data-gpp-side-view="'+selected+'"><div class="gp-scard-body gp-side-scroll">'+body+"</div></section>"+extras+"</aside>"}const fundTabs=new Set(["fundamentos","resultados","dividendos","valuation","fii","etf"]);let localFund={symbol:"",state:"idle",data:null,token:0};function requestLocalFund(sym){if(localFund.symbol===sym&&localFund.state!=="idle")return;const token=localFund.token+1;localFund={symbol:sym,state:"loading",data:null,token:token};const read=root.DiarioFicha?.fundamentosLocais;if(!read){localFund.state="unavailable";return}Promise.resolve().then(()=>read(sym)).then(data=>{if(localFund.token!==token)return;localFund={symbol:sym,state:data?"ready":"unavailable",data:data||null,token:token};if(g(()=>tab,"")==="term"&&getActiveState().a===sym)schedule()}).catch(()=>{if(localFund.token===token){localFund.state="unavailable";if(g(()=>tab,"")==="term"&&getActiveState().a===sym)schedule()}})}function fundBody(sym,classe,key){const row=localFund.symbol===sym?localFund.data:null;const pct=v=>nf(v,1)+"%",mult=v=>nf(v,2)+"x";const fields={fundamentos:[["roe","ROE",pct],["roic","ROIC",pct],["fcf_margin","Margem FCF",pct],["revenue_growth_yoy","Crescimento receita a/a",pct]],resultados:[["revenue_growth_yoy","Crescimento receita a/a",pct],["fcf_margin","Margem FCF",pct],["documento_balanco_publicado_em","Último balanço",v=>String(v).slice(0,10)]],dividendos:[["dividend_yield","Dividend yield",pct],["total_shareholder_yield","Total yield (inclui recompras)",pct]],valuation:[["pl","P/L",mult],["forward_pe","Forward P/E",mult],["pvp","P/VP",mult],["ev_ebitda","EV/EBITDA",mult]],fii:[["pvp","P/VP",mult],["dividend_yield","Dividend yield",pct]],etf:[["momentum_12_1","Momentum 12-1 meses",pct]]}[key]||[];const items=fields.filter(([k])=>row?.[k]!=null&&(k==="documento_balanco_publicado_em"||Number.isFinite(Number(row[k])))).map(([k,l,fmt])=>"<div><small>"+E(l)+"</small><b>"+E(fmt(row[k]))+"</b></div>").join("");const msg=localFund.state==="loading"?"Lendo snapshot local…":!row?"Snapshot local indisponível para este ativo.":!items?"O snapshot não contém métricas desta seção.":"Snapshot local do Research · não é cotação ao vivo.";return'<p class="gp-muted">'+E(msg)+'</p><div class="gp-bot-strip">'+items+'</div><div class="gp-bot-acts"><button type="button" class="gp-btn" data-gpp-fundreload="1">Recarregar snapshot local</button><button type="button" class="gp-gold-cta" data-fa-abrir="'+E(sym)+'">Dossiê completo</button></div>'}function renderBottomHtml(sym,bars){const classe=classifyAsset(sym);const tabs=bottomTabsForClass(classe);if(!tabs.some(t=>t[0]===pref.bottomTab))pref.bottomTab=tabs[0][0];const collapsed=pref.bottomState==="collapsed";let body="";if(!collapsed){if(fundTabs.has(pref.bottomTab)){requestLocalFund(sym);body=fundBody(sym,classe,pref.bottomTab)}else if(pref.bottomTab==="evidencias"){const ev=buildEvidencias(sym,bars);body=ev&&root.DiarioEvidenciasEngine?.renderEvidenceHtml?root.DiarioEvidenciasEngine.renderEvidenceHtml(ev):'<p class="gp-muted">Histórico insuficiente para estudo estatístico de evidências.</p>'}else if(pref.bottomTab==="teses"){body=g(()=>root.DiarioResearchTeses?.renderCentralTeses?.(sym),"")||'<p class="gp-muted">Sem teses registradas para '+E(sym)+".</p>"}else if(pref.bottomTab==="conselho"){body=`<div class="gp-bot-acts">\n          <button type="button" class="gp-btn" data-gpp-ask="livermore" data-gpp-q="Parecer técnico bilateral completo">Livermore (Técnico)</button>\n          <button type="button" class="gp-btn" data-gpp-ask="graham" data-gpp-q="Parecer fundamentalista">Graham (Fundamentos)</button>\n          <button type="button" class="gp-btn" data-gpp-ask="munger" data-gpp-q="Inversão de risco">Munger (Crítico)</button>\n          <button type="button" class="gp-btn" data-gpp-ask="dalio" data-gpp-q="Regime macroeconômico">Dalio (Macro)</button>\n        </div>`}else{const last=bars.length?bars[bars.length-1][4]:null;const prev=bars.length>=2?bars[bars.length-2][4]:null;const chg=last&&prev?(last/prev-1)*100:null;const ret250=bars.length>250?(bars[bars.length-1][4]/bars[bars.length-251][4]-1)*100:null;const rsi=computeRsi(bars).at(-1);const hi=bars.length?Math.max(...bars.slice(-252).map(b=>b[2])):null;const dd=last&&hi?(last/hi-1)*100:null;const vol=bars.length?bars[bars.length-1][5]:null;body=`<div class="gp-bot-strip">\n          <div class="gp-bot-id"><b>${E(sym)}</b><small>${E(classe.replace("_"," ").toUpperCase())}</small></div>\n          <div><small>Último fechamento</small><b class="${chg==null?"":chg>=0?"up":"dn"}">${nf(last)} ${chg!=null?`<em>${chg>=0?"+":""}${nf(chg,2)}%</em>`:""}</b></div>\n          <div><small>Variação (250 pregões)</small><b class="${ret250==null?"":ret250>=0?"up":"dn"}">${ret250!=null?(ret250>=0?"+":"")+nf(ret250,1)+"%":"—"}</b></div>\n          <div><small>Volume</small><b>${fmtVol(vol)}</b></div>\n          <div><small>Distância da máxima (252 pregões)</small><b>${dd!=null?nf(dd,1)+"%":"—"}</b></div>\n          <div><small>RSI diário(14)</small><b>${nf(rsi,1)}</b></div>\n          <div class="gp-bot-cta">\n            ${classe.startsWith("acao")||classe==="fii"?`<button type="button" class="gp-gold-cta" data-fa-abrir="${E(sym)}">Dossiê Completo ›</button>`:`<button type="button" class="gp-gold-cta" data-gpp-cmd="${E(sym)} HP">Histórico (HP) ›</button>`}\n          </div>\n        </div>`}}return`<section class="gp-ctx-bottom gp-bot-${pref.bottomState}" aria-label="Painel inferior contextual">\n      <div class="gp-ctx-bbar">\n        <div class="gp-ctx-tabs">${tabs.map(([k,l])=>`<button type="button" class="${pref.bottomTab===k&&!collapsed?"on":""}" data-gpp-bottab="${k}">${l}</button>`).join("")}</div>\n        <div class="gp-ctx-bctrls">\n          <button type="button" data-gpp-botstate="collapsed" title="Recolher">_</button>\n          <button type="button" data-gpp-botstate="partial" title="Parcial">◫</button>\n          <button type="button" data-gpp-botstate="expanded" title="Expandir">□</button>\n        </div>\n      </div>\n      ${collapsed?"":`<div class="gp-ctx-bbody">${body}</div>`}\n    </section>`}let lastSig="";let queued=false;let observedPlot=null,plotObserver=null,plotSize="";function observePlot(plot){if(observedPlot===plot)return;plotObserver?.disconnect();observedPlot=plot;plotSize="";if(!plot||typeof root.ResizeObserver!=="function")return;plotObserver=new root.ResizeObserver(()=>{if(!plot.isConnected||g(()=>tab,"")!=="term")return;const size=plot.clientWidth+"x"+plot.clientHeight;if(size===plotSize||!plot.clientWidth||!plot.clientHeight)return;plotSize=size;requestAnimationFrame(()=>{if(plot.isConnected&&observedPlot===plot&&g(()=>tab,"")==="term")root.DIARIO_GP421?.paint?.()})});plotObserver.observe(plot)}let mobileSheet="";function mobileControls(gp,bar,stage){const mobile=doc.body.classList.contains("tpro-mobile");let wrap=gp.querySelector(".gp-mobile-controls");const selectors=[".gp-bar1",".gp-bar2",".gp-bar3",".gp-navigation",".gp-pro-bar"];if(!mobile){if(wrap){for(const[sel,anchor]of[[".gp-foot",".gp-mobile-foot-anchor"],[".gp533-status",".gp-mobile-status-anchor"]]){const n=wrap.querySelector(sel),marker=gp.querySelector(anchor);if(n&&marker)marker.replaceWith(n);else if(n)gp.append(n)}const asset=wrap.querySelector(".gp-a"),freq=wrap.querySelector(".gp-freq"),periods=wrap.querySelector(".gp-per");if(asset)wrap.querySelector(".gp-mobile-asset-anchor")?.replaceWith(asset);if(freq)wrap.querySelector(".gp-mobile-freq-anchor")?.replaceWith(freq);if(periods)wrap.querySelector(".gp-mobile-per-anchor")?.replaceWith(periods);for(const sel of selectors){const n=wrap.querySelector(sel);if(n)wrap.before(n)}const tools=wrap.querySelector(".gp-pro-tools");if(tools)stage.prepend(tools);wrap.remove()}gp.querySelector(".gp-mobile-dock")?.remove();mobileSheet="";delete gp.dataset.gpSheet;if(doc.body.classList.contains("tpro-clean-chrome")&&!gp.querySelector(".gp-desktop-more")){const more=doc.createElement("details");more.className="gp-desktop-more";const summary=doc.createElement("summary");summary.textContent="Comparar · Ajustes";more.append(summary);const compare=gp.querySelector(".gp-bar3"),nav=gp.querySelector(".gp-navigation");if(compare)more.append(compare);if(nav)more.append(nav);bar.after(more)}return}if(!wrap){const more=gp.querySelector(".gp-desktop-more");if(more){for(const sel of[".gp-bar3",".gp-navigation"]){const n=more.querySelector(sel);if(n)more.before(n)}more.remove()}wrap=doc.createElement("div");wrap.className="gp-mobile-controls";const compact=doc.createElement("div");compact.className="gp-mobile-primary";const asset=gp.querySelector(".gp-bar1 .gp-a");const freq=gp.querySelector(".gp-bar2 .gp-freq");if(asset){const marker=doc.createElement("span");marker.className="gp-mobile-asset-anchor";asset.before(marker);compact.append(asset)}if(freq){const marker=doc.createElement("span");marker.className="gp-mobile-freq-anchor";freq.before(marker);compact.append(freq)}const quote=doc.createElement("div");quote.className="gp-mobile-quote";quote.setAttribute("aria-label","Cotação do ativo");compact.append(quote);const full=doc.createElement("button");full.type="button";full.dataset.gp="full";full.className="gp-mobile-full";full.setAttribute("aria-label","Tela cheia");full.title="Tela cheia";full.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/></svg>';wrap.append(compact);const grid=doc.createElement("div");grid.className="gp-mobile-actions";const periods=gp.querySelector(".gp-bar2 .gp-per");if(periods){const marker=doc.createElement("span");marker.className="gp-mobile-per-anchor";periods.before(marker);grid.append(periods)}if(freq)gp.querySelector(".gp-bar2")?.append(freq);const glyphs={period:'<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 3v6m8-6v6M4 11h16"/>',chart:'<path d="M3 19h18M6 15V9m6 6V4m6 10V7"/><path d="M4 11h4v3H4zm6-4h4v5h-4zm6 2h4v3h-4z"/>',ind:'<path d="M3 17l5-6 5 3 8-9M3 21h18"/>',draw:'<path d="m4 20 3-7L17 3l4 4-10 10-7 3Zm3-7 4 4m3-11 4 4"/>'};const section=(label,key,nodes)=>{const d=doc.createElement("details");d.className="gp-mobile-drawer";d.dataset.gpMobileDrawer=key;const s=doc.createElement("summary");s.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[key]+"</svg>";const caption=doc.createElement("span");caption.textContent=label;s.append(caption);d.append(s);const panel=doc.createElement("div");panel.className="gp-mobile-popover";panel.setAttribute("aria-label",label);for(const n of nodes)if(n)panel.append(n);d.append(panel);grid.append(d);return d};section("Período","period",[gp.querySelector(".gp-bar2")]);section("Gráfico","chart",[gp.querySelector(".gp-bar1"),gp.querySelector(".gp-bar3"),gp.querySelector(".gp-navigation")]);section("Indicadores","ind",[bar]);section("Desenhos","draw",[stage.querySelector(".gp-pro-tools")]);grid.append(full);wrap.append(grid);gp.querySelector(".gp-head")?.after(wrap);grid.addEventListener("toggle",e=>{const d=e.target;if(d.tagName==="DETAILS"&&d.open)for(const other of grid.querySelectorAll("details[open]"))if(other!==d)other.open=false},true);grid.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const active=grid.querySelector("details[open]");if(active){active.open=false;active.querySelector("summary")?.focus({preventScroll:true});e.stopPropagation()}})}const chartDrawer=wrap.querySelector('[data-gp-mobile-drawer="chart"]');if(chartDrawer){for(const[sel,cls]of[[".gp-foot","gp-mobile-foot-anchor"],[".gp533-status","gp-mobile-status-anchor"]]){const n=gp.querySelector(sel);if(n&&!chartDrawer.contains(n)){const marker=doc.createElement("span");marker.className=cls;marker.hidden=true;n.before(marker);chartDrawer.querySelector(".gp-mobile-popover").append(n)}}if(!chartDrawer.querySelector("[data-gpp-single]")){const one=doc.createElement("button");one.type="button";one.dataset.gppSingle="1";one.className="gp-btn gp-mobile-single";one.textContent="Somente ativo";chartDrawer.querySelector(".gp-mobile-popover").prepend(one)}const one=chartDrawer.querySelector("[data-gpp-single]");if(one)one.setAttribute("aria-pressed",String(!getActiveState().b))}const quote=wrap.querySelector(".gp-mobile-quote");const head=gp.querySelector(".gp-head"),px=head?.querySelector(".gp-px"),chg=head?.querySelector(".gp-ch");const quoteHtml="<b>"+E(px?.textContent||"—")+'</b><small class="'+(chg?.classList.contains("up")?"up":chg?.classList.contains("dn")?"dn":"")+'">'+E(chg?.textContent||"")+"</small>";if(quote&&quote.dataset.html!==quoteHtml){quote.dataset.html=quoteHtml;quote.innerHTML=quoteHtml}const main=stage.querySelector(".gp-pro-main");if(main&&!main.querySelector(".gp-mobile-dock")){const dock=doc.createElement("div");dock.className="gp-mobile-dock";dock.innerHTML='<button type="button" data-gpp-sheet="menu" aria-label="Menu do Terminal"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>Menu</button><button type="button" data-gpp-sheet="news">Notícias</button><button type="button" data-gpp-sheet="context">Fundamentos</button>';main.querySelector(".gp-pro-bothost")?.before(dock)}gp.dataset.gpSheet=mobileSheet;gp.querySelectorAll("[data-gpp-sheet]").forEach(b=>{const active=b.dataset.gppSheet===mobileSheet;if(b.getAttribute("aria-expanded")!==String(active))b.setAttribute("aria-expanded",String(active))})}let activePanel=null;const resizeGraph=()=>requestAnimationFrame(()=>root.DIARIO_GP421?.paint?.());function closePanel(){activePanel=null;root.TRM?.setProPanel?.("");const gp=doc.getElementById("v421-gp");gp?.removeAttribute("data-gp-panel");gp?.querySelector(".gp-pro-command")?.remove()}function openPanel(command,entries){const api=root.TRM;if(!api?.setProPanel)return false;if(g(()=>tab,"")!=="term")return false;if(root.DIARIO_V428?.page!=="GP"||doc.body.classList.contains("tf413-advanced")){if(!root.TerminalCommandPolicy?.openGraph?.("GP"))return false}activePanel={command:command,entries:entries,remount:true};sync();return true}function syncPanel(gp,main){if(!activePanel)return;if(main.querySelector(".gp-pro-command")?.dataset.command===activePanel.command&&!activePanel.remount)return;main.querySelector(".gp-pro-command")?.remove();activePanel.remount=false;gp.dataset.gpPanel="1";const pane=doc.createElement("section");pane.className="gp-pro-command";pane.dataset.command=activePanel.command;const parsed=root.TRM.parse(activePanel.command);const names={WMAP:"Mapa Mundial",MON:"Monitor de Ativos",GLOBAL:"Radar Global",GC:"Economia e Juros",PESQ:"Research",FX:"Moedas e Dólar",ADR:"ADRs Brasileiras"};const title=names[parsed.f]||String(root.TRM.FN[parsed.f]||root.TRM.FN_TK[parsed.f]||parsed.f).split(":")[0];const options=activePanel.entries?.length>1?'<select data-gpp-panel-entry aria-label="Painel do workspace">'+activePanel.entries.map(cmd=>"<option"+(cmd===activePanel.command?" selected":"")+">"+E(cmd)+"</option>").join("")+"</select>":"";pane.innerHTML='<header class="gp-command-head"><h2>'+E(title)+"</h2><div>"+options+'<button class="gp-btn" type="button" data-gpp-panel-action="menu">Menu</button>'+'<button class="gp-btn" type="button" data-gpp-panel-action="graph">Voltar ao gráfico</button>'+'<button class="gp-btn" type="button" data-tr="att" data-i="-1">Atualizar</button>'+'<button class="gp-btn" type="button" data-tr="csv" data-i="-1">CSV</button>'+'</div></header><div class="trpb gp-command-content" id="trb-1"></div>';main.prepend(pane);root.TRM.setProPanel(activePanel.command)}function sync(){queued=false;if(g(()=>tab,"")!=="term"){if(activePanel)closePanel();observePlot(null);return}const gp=doc.getElementById("v421-gp");if(!gp){observePlot(null);return}const st=getActiveState();const sym=st.a;const bars=getBars(sym);let bar=gp.querySelector(".gp-pro-bar");if(!bar){bar=doc.createElement("div");bar.className="gp-pro-bar";const nav=gp.querySelector(".gp-navigation");if(nav)nav.after(bar);else gp.prepend(bar)}const guides=root.DIARIO_GP421?.guides?.()||{vertical:false,horizontal:false,gridVertical:true,gridHorizontal:true};const barHtml=`<select class="gp-pro-tpl" data-gpp-tpl="1" aria-label="Template operacional">${Object.entries(TEMPLATES).map(([k,v])=>`<option value="${k}"${pref.template===k?" selected":""}>${E(v.nome)}</option>`).join("")}</select>`+`<button type="button" class="gp-btn${pref.obv?" on":""}" data-gpp-toggle="obv">OBV</button>`+`<button type="button" class="gp-btn${pref.vol?" on":""}" data-gpp-toggle="vol">Volume</button>`+`<button type="button" class="gp-btn${pref.rsi?" on":""}" data-gpp-toggle="rsi">RSI</button>`+`<button type="button" class="gp-btn${pref.sideOpen?" on":""}" data-gpp-toggle="sideOpen">Lateral</button>`+`<button type="button" class="gp-btn${pref.bottomState!=="collapsed"?" on":""}" data-gpp-bottoggle="1">Fundamentos</button>`+'<details class="gp-guide-settings"><summary>Cursor e grade</summary><div class="gp-guide-options">'+[["vertical","Guia vertical"],["horizontal","Guia horizontal"],["gridVertical","Grade vertical"],["gridHorizontal","Grade horizontal"]].map(([key,label])=>'<button type="button" data-gpp-guide="'+key+'" aria-pressed="'+Boolean(guides[key])+'" class="gp-btn'+(guides[key]?" on":"")+'">'+label+" · "+(guides[key]?"Ligada":"Desligada")+"</button>").join("")+"</div></details>"+`<button type="button" class="gp-btn" data-gpp-cmd="WMAP">Mapa Mundial</button>`;if(bar.dataset.html!==barHtml){const open=bar.querySelector(".gp-guide-settings")?.open;bar.dataset.html=barHtml;bar.innerHTML=barHtml;if(open)bar.querySelector(".gp-guide-settings").open=true}const plot=gp.querySelector(".gp-plot");if(!plot)return;let stage=gp.querySelector(".gp-pro-stage");if(!stage){lastSig="";stage=doc.createElement("div");stage.className="gp-pro-stage";const tools=doc.createElement("aside");tools.className="gp-pro-tools";tools.setAttribute("aria-label","Ferramentas gráficas");const main=doc.createElement("div");main.className="gp-pro-main";const subs=doc.createElement("div");subs.className="gp-pro-subs";const botHost=doc.createElement("div");botHost.className="gp-pro-bothost";const sideHost=doc.createElement("div");sideHost.className="gp-pro-sidehost";plot.before(stage);main.append(plot,subs,botHost);stage.append(tools,main,sideHost)}mobileControls(gp,bar,stage);syncPanel(gp,stage.querySelector(".gp-pro-main"));observePlot(plot);const tools=gp.querySelector(".gp-pro-tools");if(tools){const drawing=root.DIARIO_GP421?.drawing?.state?.();const selected=drawing?.items?.find(d=>d.index===drawing.selected);const names={hline:"Horizontal",trend:"Linha de tendência",rect:"Retângulo",fibo:"Retração",projection:"Projeção",measure:"Medida"};const trash='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7"/></svg>';const toolHtml=TOOLS_SVG.map(([id,tit,svg])=>{const disabled=!drawing||!drawing.allowed&&!["cursor","cross","magnet"].includes(id);const active=id==="magnet"?drawing?.magnet:drawing?.tool===id;return`<button type="button" class="${active?"on":""}" data-gpp-tool="${id}" aria-pressed="${Boolean(active)}" title="${tit}${disabled?" — indisponível neste gráfico":""}"${disabled?' disabled aria-disabled="true"':""}>${svg}</button>`}).join("")+`<button type="button" data-gpp-drawaction="undo" title="Desfazer último desenho"${drawing?.undo?"":" disabled"}>↶</button><button type="button" data-gpp-drawaction="redo" title="Refazer desenho"${drawing?.redo?"":" disabled"}>↷</button><button type="button" data-gpp-drawaction="delete" aria-label="Excluir selecionado" title="Excluir selecionado"${selected&&!selected.locked?"":" disabled"}>${trash}</button><button type="button" data-gpp-drawaction="clear" title="Limpar desenhos"${drawing?.count?"":" disabled"}>Limpar</button><div class="gp-draw-list">${(drawing?.items||[]).map(d=>'<button type="button" data-gpp-choose="'+d.index+'" aria-pressed="'+(d.index===drawing.selected)+'">'+E(names[d.type]||d.type)+" "+(d.index+1)+(d.hidden?" · Oculto":"")+(d.locked?" · Bloqueado":"")+"</button>").join("")}</div>`;const info=gp.querySelector(".gp-drawing-status")||doc.createElement("div");info.className="gp-drawing-status";info.setAttribute("role","status");const fibSteps={fibo:["A — início do impulso","B — fim do impulso"],projection:["A — início do impulso","B — fim do impulso","C — fim da correção"]};const msg=drawing?.message||(drawing?.needed?fibSteps[drawing.tool]?.[drawing.pending]||"Desenho: ponto "+(drawing.pending+1)+" de "+drawing.needed:selected?names[selected.type]||"Desenho selecionado":"");const levelPanel=selected?.levels&&!selected.locked?'<details class="gp-fib-config"><summary>Níveis</summary><label>Percentuais (separados por ponto e vírgula)<input data-gpp-fib-levels type="text" value="'+E(selected.levels.map(v=>Math.round(v*1e5)/1e3).join("; "))+'"></label><button type="button" data-gpp-drawaction="fib-config">Aplicar níveis</button></details>':"";const statusText=E(msg)+(drawing?.needed?'<button type="button" data-gpp-drawaction="cancel" aria-label="Cancelar desenho">Cancelar</button>':selected?'<span class="gp-draw-selection-actions"><button type="button" data-gpp-drawaction="hide">'+(selected.hidden?"Mostrar":"Ocultar")+'</button><button type="button" data-gpp-drawaction="lock">'+(selected.locked?"Desbloquear":"Bloquear")+'</button><button type="button" data-gpp-drawaction="delete" aria-label="Excluir desenho"'+(selected.locked?" disabled":"")+">"+trash+'</button><button type="button" data-gpp-drawaction="cancel" aria-label="Fechar seleção">×</button></span>':"");if(info.dataset.html!==statusText+levelPanel){info.dataset.html=statusText+levelPanel;info.innerHTML=statusText+levelPanel}info.hidden=!msg;const anchor=gp.querySelector(".gp-mobile-controls")||bar;if(anchor.nextElementSibling!==info)anchor.after(info);if(tools.dataset.html!==toolHtml){tools.dataset.html=toolHtml;tools.innerHTML=toolHtml}}const subs=stage.querySelector(".gp-pro-subs");let subHtml="";const geometry=root.DIARIO_GP421?.indicatorData?.();if(geometry&&geometry.symbol===sym&&geometry.visible.length>=3){const{visible:visible,history:history,start:start}=geometry;const end=start+visible.length;const hasVolume=!geometry.isEconomic&&visible.some(b=>Number.isFinite(b[5])&&b[5]>0);const validVolume=hasVolume&&history.every(b=>Number.isFinite(b[5])&&b[5]>=0);if(pref.obv&&validVolume)subHtml+=renderLineSubchart(geometry.volume?.kind==="quote"?"OBV financeiro":"OBV",computeObv(history).slice(start,end),{geometry:geometry,color:"#D4A017",fmt:fmtVol});if(pref.vol&&hasVolume)subHtml+=renderVolSubchart(visible,geometry);if(pref.rsi&&history.length>=15)subHtml+=renderLineSubchart("RSI(14)",computeRsi(history).slice(start,end),{geometry:geometry,color:"#60A5FA",fixedMin:0,fixedMax:100,refs:[70,30]});if((pref.obv||pref.vol)&&!hasVolume)subHtml+='<p class="gp-muted">Volume indisponível para este ativo/período.</p>';else if(pref.obv&&!validVolume)subHtml+='<p class="gp-muted">OBV indisponível: histórico de volume incompleto.</p>'}else if((pref.obv||pref.vol||pref.rsi)&&!st.table){subHtml='<p class="gp-muted">Aguardando histórico do gráfico para os indicadores.</p>'}if(subs.dataset.html!==subHtml){subs.dataset.html=subHtml;subs.innerHTML=subHtml}const sideHost=stage.querySelector(".gp-pro-sidehost");const botHost=stage.querySelector(".gp-pro-bothost");const mobile=doc.body.classList.contains("tpro-mobile");const showSide=mobile?mobileSheet==="news":Boolean(pref.sideOpen);if(stage.classList.contains("has-side")!==showSide)stage.classList.toggle("has-side",showSide);stage.style.setProperty("--gp-side-width",sideWidth()+"px");const sideHtml=showSide?renderSideHtml(sym,bars):"";if(sideHost.dataset.html!==sideHtml){const old=sideHost.querySelector(".gp-side-scroll"),prev=old&&sideHost.querySelector("[data-gpp-side-view]")?.dataset.gppSideView===sideTab()?old.scrollTop:0;const active=doc.activeElement,focus=active&&sideHost.contains(active)?Array.from(active.attributes).find(a=>a.name.startsWith("data-gpp-")):null;sideHost.dataset.html=sideHtml;sideHost.innerHTML=sideHtml;const next=sideHost.querySelector(".gp-side-scroll");if(next)next.scrollTop=prev;if(focus){const match=Array.from(sideHost.querySelectorAll("button,select")).find(n=>n.getAttribute(focus.name)===focus.value);match?.focus({preventScroll:true})}}if(botHost){const lastBar=bars.at(-1)||[],sig=[sym,bars.length,lastBar.join(","),pref.bottomState,pref.bottomTab,localFund.symbol,localFund.state,localFund.token].join("|");if(sig!==lastSig||!botHost.firstChild){lastSig=sig;const prev=botHost.querySelector(".gp-ctx-bbody")?.scrollTop||0;botHost.innerHTML=renderBottomHtml(sym,bars);const next=botHost.querySelector(".gp-ctx-bbody");if(next)next.scrollTop=prev}}}const schedule=()=>{if(g(()=>tab,"")!=="term"&&!observedPlot)return;if(!queued){queued=true;requestAnimationFrame(sync)}};doc.addEventListener("diario:gp-cursor",e=>{const x=e.detail?.x;for(const svg of doc.querySelectorAll("#v421-gp .gp-pro-subs svg")){let line=svg.querySelector(".gp-sub-cross");if(!Number.isFinite(x)){line?.remove();continue}if(!line){line=doc.createElementNS("http://www.w3.org/2000/svg","line");line.setAttribute("class","gp-sub-cross");line.setAttribute("y1","0");line.setAttribute("y2",svg.getAttribute("viewBox").split(" ")[3]);svg.append(line)}line.setAttribute("x1",String(x));line.setAttribute("x2",String(x))}});doc.addEventListener("pointerdown",e=>{for(const active of doc.querySelectorAll("#v421-gp .gp-mobile-actions details[open],#v421-gp .gp-guide-settings[open]"))if(!active.contains(e.target))active.open=false},true);doc.addEventListener("click",e=>{if(activePanel&&e.target?.closest?.('[data-tf415-nav="GP"]')){closePanel();resizeGraph()}const action=e.target?.closest?.("[data-gpp-panel-action]")?.dataset.gppPanelAction;if(action==="menu"){root.DiarioTerminalInicio?.open?.();return}if(action==="graph"){closePanel();resizeGraph();return}const t=e.target?.closest?.("[data-gpp-guide],[data-gpp-single],[data-gpp-sheet],[data-gpp-toggle],[data-gpp-bottoggle],[data-gpp-topside],[data-gpp-nfilt],[data-gpp-bottab],[data-gpp-botstate],[data-gpp-pick],[data-gpp-cmd],[data-gpp-ask],[data-gpp-newsai],[data-gpp-alert],[data-gpp-choose],[data-gpp-tool],[data-gpp-drawaction],[data-gpp-fundreload]");if(!t)return;e.preventDefault();if(t.dataset.gppGuide){const key=t.dataset.gppGuide,api=root.DIARIO_GP421;if(api?.guides&&Object.hasOwn(api.guides(),key)){api.setGuides({[key]:!api.guides()[key]});sync()}return}if(t.dataset.gppSingle){root.DIARIO_V421?.set?.({b:"",mode:"single"});const d=t.closest("details");if(d)d.open=false;lastSig="";schedule();return}if(t.dataset.gppSheet){const key=t.dataset.gppSheet;if(key==="menu"){root.DiarioTerminalInicio?.open?.();return}mobileSheet=mobileSheet===key?"":key;if(mobileSheet==="news")pref.topSideTab="noticias";if(mobileSheet==="context"&&pref.bottomState==="collapsed")pref.bottomState="partial";lastSig="";sync();return}if(t.dataset.gppFundreload){localFund={symbol:"",state:"idle",data:null,token:localFund.token+1};lastSig="";sync();return}if(t.dataset.gppTool){root.DIARIO_GP421?.drawing?.select?.(t.dataset.gppTool);const drawer=t.closest("details");if(drawer)drawer.open=false;sync();return}if(t.dataset.gppChoose!=null){root.DIARIO_GP421?.drawing?.choose?.(Number(t.dataset.gppChoose));const drawer=t.closest("details");if(drawer)drawer.open=false;sync();return}if(t.dataset.gppDrawaction){const action=t.dataset.gppDrawaction;if(action==="fib-config"){const input=doc.querySelector("#v421-gp [data-gpp-fib-levels]");const values=input?.value.split(";").map(v=>v.trim().replace(",",".")).map(v=>v===""?NaN:Number(v)/100)||[];if(values.length&&values.every(v=>Number.isFinite(v)&&v>=0&&v<=5)&&root.DIARIO_GP421?.drawing?.configure?.(values)){sync()}else if(input){input.setCustomValidity("Informe percentuais entre 0 e 500, separados por ponto e vírgula.");input.reportValidity();input.setCustomValidity("")}return}if(action==="clear"&&!root.confirm("Apagar todos os desenhos deste ativo e período?"))return;root.DIARIO_GP421?.drawing?.action?.(action);sync();return}if(t.dataset.gppToggle==="sideOpen"&&doc.body.classList.contains("tpro-mobile")){mobileSheet=mobileSheet==="news"?"":"news";sync();return}if(t.dataset.gppBottoggle&&doc.body.classList.contains("tpro-mobile")){mobileSheet=mobileSheet==="context"?"":"context";if(mobileSheet&&pref.bottomState==="collapsed")pref.bottomState="partial";lastSig="";sync();return}if(t.dataset.gppToggle){pref[t.dataset.gppToggle]=!pref[t.dataset.gppToggle];savePref();lastSig="";sync();if(t.dataset.gppToggle==="sideOpen")requestAnimationFrame(()=>root.DIARIO_GP421?.paint?.());return}if(t.dataset.gppBottoggle){pref.bottomState=pref.bottomState==="collapsed"?"partial":"collapsed";savePref();lastSig="";sync();return}if(t.dataset.gppTopside&&SIDE_TABS.some(([k])=>k===t.dataset.gppTopside)){pref.topSideTab=t.dataset.gppTopside;savePref();lastSig="";sync();return}if(t.dataset.gppNfilt){pref.newsFilter=t.dataset.gppNfilt;savePref();lastSig="";sync();return}if(t.dataset.gppBottab){pref.bottomTab=t.dataset.gppBottab;if(pref.bottomState==="collapsed")pref.bottomState="partial";savePref();lastSig="";sync();return}if(t.dataset.gppBotstate==="collapsed"&&doc.body.classList.contains("tpro-mobile"))mobileSheet="";if(t.dataset.gppBotstate){pref.bottomState=t.dataset.gppBotstate;savePref();lastSig="";sync();return}if(t.dataset.gppPick){root.DIARIO_V421?.set?.({a:t.dataset.gppPick});lastSig="";schedule();return}if(t.dataset.gppCmd){root.TerminalCommandPolicy?.open?.(t.dataset.gppCmd);return}if(t.dataset.gppAlert){const sym=t.dataset.gppAlert,bars=getBars(sym),last=bars.length?bars[bars.length-1][4]:null;if(last&&root.TRM?.tec?.criaAlerta)root.TRM.tec.criaAlerta(sym,last,"terminal");else if(typeof toast==="function")toast("Sem cotação carregada para criar alerta em "+sym+".");lastSig="";sync();return}if(t.dataset.gppAsk&&typeof root.DiarioConselhoIA==="function"){const st=getActiveState();if(t.dataset.gppAsk==="livermore"){const series=root.DIARIO_GP421?.indicatorData?.();const tf=series?.interval==="1d"?{S:"1w",M:"1mo"}[series.frequency]||"1d":series?.interval;const charts={ticker:st.a,tf:tf,candles:series?.symbol===st.a&&!series.isEconomic?series.history:[],style:"candles"};const analysis=root.DiarioLivermoreGraficos?.analise?.(charts);if(!analysis?.ok){if(typeof toast==="function")toast("Carregue pelo menos 20 barras do ativo no período selecionado para analisar.");return}const summary=analysis.sintese;root.DiarioConselhoIA("livermore","Áurea · "+st.a+" · "+tf,(t.dataset.gppQ||"Análise técnica completa")+" para "+st.a+" em "+tf+". Use somente os níveis e cenários do recorte exibido no Gráfico Pro. Explique os dois lados sem recalcular as marcações.\n"+summary.fechamento+"\n"+analysis.orquestrador.texto+"\n"+JSON.stringify(summary.cenarios),{...charts,central:analysis});return}const bars=getBars(st.a),ev=buildEvidencias(st.a,bars);const brief=ev&&root.DiarioEvidenciasEngine?.buildEvidenceBrief?root.DiarioEvidenciasEngine.buildEvidenceBrief(ev):"";root.DiarioConselhoIA(t.dataset.gppAsk,"Terminal · "+st.a,(t.dataset.gppQ||"Análise completa")+" para "+st.a+".\n"+brief);return}if(t.dataset.gppNewsai&&typeof root.DiarioConselhoIA==="function"){const st=getActiveState();root.DiarioConselhoIA("schwartz","Impacto de Notícia · "+st.a,"Avalie o impacto condicional da manchete para "+st.a+': "'+t.dataset.gppNewsai+'". Diferencie fato observado de hipótese.')}});doc.addEventListener("change",e=>{if(e.target.matches?.("[data-gpp-panel-entry]")){root.TerminalCommandPolicy?.open?.(e.target.value,activePanel?.entries);return}const width=e.target?.closest?.("[data-gpp-width]");if(width){const n=Number(width.value);if([240,290,360,420].includes(n)){pref.sideWidth=n;savePref();sync();requestAnimationFrame(()=>root.DIARIO_GP421?.paint?.())}return}const sel=e.target?.closest?.("[data-gpp-tpl]");if(!sel)return;const tpl=TEMPLATES[sel.value];if(!tpl)return;pref.template=sel.value;pref.obv=Boolean(tpl.obv);pref.vol=Boolean(tpl.vol);pref.rsi=Boolean(tpl.rsi);savePref();root.DIARIO_V421?.set?.({ma:[...tpl.ma]});lastSig="";schedule()});if(typeof MutationObserver!=="undefined"&&doc.body){new MutationObserver(records=>{if(g(()=>tab,"")!=="term"&&!observedPlot)return;if(records.some(r=>r.target?.id==="v421-gp"||r.target?.closest?.("#v421-gp .gp-head,#v421-gp .gp-plot")||Array.from(r.addedNodes||[]).some(n=>n.nodeType===1&&n.matches?.(".gp533-status")&&n.closest("#v421-gp"))))schedule()}).observe(doc.body,{childList:true,subtree:true})}root.TraderUI?.onRender?.("terminal-gp-paineis-v1094",schedule);root.matchMedia?.("(max-width: 860px)").addEventListener?.("change",schedule);root.DiarioColorLink?.registrar?.("gp-paineis",{nome:"Gráfico Terminal",aplicar(tk){if(g(()=>tab,"")==="term"&&tk){root.DIARIO_V421?.set?.({a:tk});lastSig="";schedule()}}});const api=Object.freeze({VERSION:"v1094",sync:sync,openPanel:openPanel,closePanel:closePanel,classifyAsset:classifyAsset,bottomTabsForClass:bottomTabsForClass,TEMPLATES:TEMPLATES,computeObv:computeObv,computeRsi:computeRsi,volumePresentation:volumePresentation,fmtVol:fmtVol});if(typeof module==="object"&&module.exports)module.exports=api;else root.DiarioTerminalGpPaineis=api})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:{});
;
/* === terminal-mobile-v1109.js === */
/* Gerado de src/navigation/terminal-mobile-v1109.js · SHA256 905c54ec45fc6fec32ad22fb6dfd2253228d87a05c554c3651ae387196010ea2 */
(function(root,doc){"use strict";if(!doc||root.DiarioTerminalMobile)return;const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const g=(fn,fb)=>{try{const v=fn();return v===undefined?fb:v}catch{return fb}};const nf=(v,d=2)=>v==null||!Number.isFinite(Number(v))?"—":Number(v).toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d});const ativo=()=>g(()=>tab,"")==="term"&&doc.body.classList.contains("tpro-mobile");const state=()=>g(()=>root.DIARIO_GP421?.state?.(),null)||g(()=>root.DIARIO_V421?.get?.(),null)||{a:"IBOV",per:"1A",freq:"D"};const setA=sym=>{g(()=>root.DIARIO_V421?.set?.({a:sym,b:"",mode:"single"}))};const B3=/^[A-Z][A-Z0-9]{2}[A-Z]\d{1,2}F?$/;const INDICES=new Set(["IBOV","SPX","NDX","DXY","VIX","USDBRL","BRENT","WTI","OURO","COBRE","PRATA","EWZ","BTCUSD"]);const ICON={down:'<path d="M6 9l6 6 6-6"/>',candle:'<path d="M8 4v3m0 10v3M16 4v6m0 8v2"/><rect x="5.5" y="7" width="5" height="10" rx="1"/><rect x="13.5" y="10" width="5" height="8" rx="1"/>',line:'<path d="M3 17l5-6 4 3 8-9"/>',fx:'<path d="M14 4h-2.5a2.5 2.5 0 0 0-2.5 2.5V20M6 10h7"/><path d="M14 13l6 7m0-7l-6 7"/>',layers:'<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',pen:'<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',right:'<path d="M9 6l6 6-6 6"/>',close:'<path d="M6 6l12 12M18 6L6 18"/>',mercados:'<path d="M4 20V10m5 10V4m5 16v-8m5 8V7"/>',graficos:'<path d="M6 5v3m0 8v3M12 3v4m0 10v4M18 6v3m0 6v3"/><rect x="4" y="8" width="4" height="8" rx="1"/><rect x="10" y="7" width="4" height="10" rx="1"/><rect x="16" y="9" width="4" height="6" rx="1"/>',economia:'<path d="M3 21h18M5 21V10m4 11V10m6 11V10m4 11V10M2 10l10-6 10 6"/>',research:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',ferramentas:'<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-3-3 2.5-2.5z"/>',globo:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',monitor:'<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',moeda:'<path d="M7 7h9l-3-3M17 17H8l3 3"/><path d="M12 9v6"/>',adr:'<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 14l1.5-4L10 14m-2.5-1.5h2M12 10v4h1.5a2 2 0 0 0 0-4H12zM16 14v-4h1.5a1.2 1.2 0 0 1 0 2.4H16l2 1.6"/>',grafico:'<path d="M3 17l5-6 4 3 8-9"/><path d="M15 5h5v5"/>',pct:'<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',noticia:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',barras:'<path d="M4 20h16M7 17V11m5 6V7m5 10v-4"/>',sino:'<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16z"/><path d="M10 20a2 2 0 0 0 4 0"/>',baixar:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',fluxo:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'};const ic=(n,s=18)=>'<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICON[n]||"")+"</svg>";const nomeDe=sym=>g(()=>root.TraderAssetIdentity?.resolve?.(sym)?.name,"")||g(()=>({IBOV:"Ibovespa",SPX:"S&P 500",NDX:"Nasdaq 100",USDBRL:"Dólar (USD/BRL)",DXY:"Índice do dólar",VIX:"VIX",BRENT:"Petróleo Brent",WTI:"Petróleo WTI",OURO:"Ouro",COBRE:"Cobre",PRATA:"Prata",EWZ:"iShares MSCI Brazil",BTCUSD:"Bitcoin"}[sym]),"")||sym;const CRIPTO=/^(BTC|ETH|SOL|XRP|BNB|ADA|DOGE|LTC|LINK|AVAX)(USD|USDT)?$/;const MOEDA=new Set(["USDBRL","DXY","EURUSD","EURBRL"]),COMMOD=new Set(["BRENT","WTI","OURO","COBRE","PRATA"]);const bolsa=sym=>B3.test(sym)?"B3":CRIPTO.test(sym)?"Cripto":MOEDA.has(sym)?"Câmbio":COMMOD.has(sym)?"Commodity":INDICES.has(sym)?"Índice":/^[A-Z.]{1,6}$/.test(sym)?"EUA":"";const intervalo=()=>{const s=state();const per=s.per||"1A";const iv=g(()=>({"1D":"5m","3D":"15m","5D":"15m","1M":"60m"}[per]),"1d")||"1d";const vela=iv==="1d"?s.freq==="S"?"semanal":s.freq==="M"?"mensal":"diário":iv==="60m"?"1 h":iv.replace("m"," min");return(per==="1D"?"Hoje":per)+" · "+vela};function cotacao(gp){const h=gp.querySelector(".gp-hdr");const r={px:"—",ch:"",pct:"",dir:"",o:"—",hi:"—",lo:"—"};if(!h)return r;const px=h.querySelector(".gp-px"),ch=h.querySelector(".gp-ch");r.px=(px?.textContent||"—").trim();if(ch){const sm=ch.querySelector("small");r.pct=(sm?.textContent||"").trim();r.ch=(ch.textContent||"").replace(r.pct,"").trim();r.dir=ch.classList.contains("up")?"up":ch.classList.contains("dn")?"dn":""}for(const em of h.querySelectorAll(".gp-l2 em")){const k=(em.querySelector("span")?.textContent||"").trim(),v=(em.textContent||"").replace(k,"").trim();if(k==="O")r.o=v;if(k==="H")r.hi=v;if(k==="L")r.lo=v}const n=Number(String(r.ch).replace(/[^\d,+\-−]/g,"").replace("−","-").replace(/\./g,"").replace(",","."));if(r.ch&&Number.isFinite(n))r.ch=(n>0?"+":n<0?"−":"")+Math.abs(n).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});if(r.pct)r.pct=r.pct.replace(/^-/,"−");return r}function sync(){agendado=false;const gp=doc.getElementById("v421-gp");if(!gp||!ativo()){if(sheet)fecharSheet();return}const prim=gp.querySelector(".gp-mobile-primary"),actions=gp.querySelector(".gp-mobile-actions");const s=state(),sym=s.a,q=cotacao(gp);if(prim){let head=prim.querySelector(".tm9-head");if(!head){head=doc.createElement("div");head.className="tm9-head";prim.prepend(head)}const sig=[sym,q.px,q.ch,q.pct,q.dir].join("|");if(head.dataset.sig!==sig){head.dataset.sig=sig;head.innerHTML='<button type="button" class="tm9-asset" data-tm9-picker="1" aria-haspopup="dialog" aria-label="Trocar ativo: '+E(sym)+'"><span class="tm9-logo"></span><span class="tm9-id"><b>'+E(sym)+" "+ic("down",16)+"</b><small>"+E(nomeDe(sym))+"</small></span></button>"+'<div class="tm9-quote"><b>'+E(q.px)+'</b><span class="'+q.dir+'">'+E(q.ch)+(q.pct?" ("+E(q.pct.replace(/^\+/,"+"))+")":"")+"</span></div>";const logo=head.querySelector(".tm9-logo"),av=g(()=>root.TraderAssetIdentity?.avatar?.(sym,{}),null);if(av)logo.append(av);else logo.textContent=sym.slice(0,2)}}if(actions){const drawers=actions.querySelectorAll("details[data-gp-mobile-drawer]");const per=actions.querySelector('[data-gp-mobile-drawer="period"]'),chart=actions.querySelector('[data-gp-mobile-drawer="chart"]');const bar2=per?.querySelector(".gp-bar2");if(bar2&&chart&&!chart.contains(bar2))chart.append(bar2);for(const d of drawers){const k=d.dataset.gpMobileDrawer,sm=d.querySelector("summary");const want={ind:"fx",chart:"layers",draw:"pen"}[k];if(sm&&want&&sm.dataset.tm9!==want){sm.dataset.tm9=want;sm.innerHTML=ic(want,20)+'<span class="sr">'+{fx:"Indicadores",layers:"Camadas e comparação",pen:"Desenhos"}[want]+"</span>";sm.setAttribute("aria-label",{fx:"Indicadores",layers:"Camadas e comparação",pen:"Desenhos"}[want])}}let tipo=actions.querySelector("[data-tm9-style]");if(!tipo){tipo=doc.createElement("button");tipo.type="button";tipo.dataset.tm9Style="1";tipo.className="tm9-style"}const ind=actions.querySelector('[data-gp-mobile-drawer="ind"]');if(ind&&chart&&ind.nextElementSibling!==chart)chart.before(ind);const ancora=ind||chart||actions.querySelector(".gp-mobile-full");if(ancora&&tipo.nextElementSibling!==ancora)ancora.before(tipo);const candles=(s.style||"line")==="candles",label=candles?"Candles (tocar para linha)":"Linha (tocar para candles)";if(tipo.dataset.on!==String(candles)){tipo.dataset.on=String(candles);tipo.innerHTML=ic(candles?"candle":"line",20);tipo.setAttribute("aria-label",label);tipo.title=label;tipo.setAttribute("aria-pressed",String(candles))}}const ctl=gp.querySelector(".gp-mobile-controls");if(ctl){let ln=gp.querySelector(".tm9-line");if(!ln){ln=doc.createElement("div");ln.className="tm9-line";ln.setAttribute("aria-label","Resumo do candle");ctl.after(ln)}const sig=[sym,intervalo(),q.o,q.hi,q.lo,q.px,q.ch,q.pct].join("|");if(ln.dataset.sig!==sig){ln.dataset.sig=sig;const ex=bolsa(sym);ln.innerHTML="<b>"+E(sym)+" · "+E(intervalo())+(ex?" · "+E(ex):"")+'</b><i class="tm9-dot" aria-hidden="true"></i>'+"<span><em>A</em>"+E(q.o)+"</span><span><em>M</em>"+E(q.hi)+"</span><span><em>m</em>"+E(q.lo)+"</span><span><em>F</em>"+E(q.px)+'</span><span class="'+q.dir+'">'+E(q.ch)+(q.pct?" ("+E(q.pct)+")":"")+"</span>"}}const dock=gp.querySelector(".gp-mobile-dock");if(dock&&!dock.querySelector("[data-tm9-handle]")){dock.classList.add("tm9-dock");dock.innerHTML='<button type="button" class="tm9-handle" data-tm9-handle="1" aria-label="Abrir Menu do Terminal" aria-haspopup="dialog"><i></i></button>'}try{if(!localStorage.getItem("diario-tm9-candles")&&(s.style||"line")!=="candles"){localStorage.setItem("diario-tm9-candles","1");root.DIARIO_V421?.set?.({style:"candles"})}}catch(_){}if(sheet)pintaSheet()}const RK="diario-tm9-recentes";const recentes=()=>{try{return JSON.parse(localStorage.getItem(RK)||"[]").filter(x=>typeof x==="string").slice(0,8)}catch{return[]}};const lembrar=sym=>{try{localStorage.setItem(RK,JSON.stringify([sym].concat(recentes().filter(x=>x!==sym)).slice(0,8)))}catch(_){}};const SUGESTOES=["PETR4","VALE3","ITUB4","BBDC4","BBAS3","WEGE3","PRIO3","ABEV3","B3SA3","BOVA11","IBOV","USDBRL","SPX","NDX","DXY","VIX","BRENT","OURO","EWZ","BTCUSD"];let picker=null;function abrirPicker(){fecharPicker();fecharSheet();const el=doc.createElement("div");el.className="tm9-picker";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label","Escolher ativo");el.innerHTML='<div class="tm9-pk-in"><div class="tm9-pk-top"><label class="tm9-pk-busca">'+ic("search",18)+'<input type="search" inputmode="search" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Buscar ativo (ex.: ITUB4, AAPL, BTCUSD)" aria-label="Buscar ativo" data-tm9-q></label><button type="button" data-tm9-pk-close="1" aria-label="Fechar">'+ic("close",20)+'</button></div><div class="tm9-pk-list" data-tm9-list></div></div>';doc.body.append(el);picker=el;listar("");el.querySelector("[data-tm9-q]").focus({preventScroll:true})}function fecharPicker(){picker?.remove();picker=null}function listar(q){if(!picker)return;const t=String(q||"").trim().toUpperCase().replace(/[^A-Z0-9.=^\-]/g,"").slice(0,14);const base=[...new Set(recentes().concat(SUGESTOES))];const achados=t?base.filter(s=>s.includes(t)||nomeDe(s).toUpperCase().includes(t)):base;const novo=t&&/^[A-Z0-9.=^\-]{1,14}$/.test(t)&&!achados.includes(t)?[t]:[];const item=(s,extra)=>'<button type="button" data-tm9-pick="'+E(s)+'"><b>'+E(s)+"</b><small>"+E(extra||nomeDe(s))+(bolsa(s)?" · "+E(bolsa(s)):"")+"</small></button>";picker.querySelector("[data-tm9-list]").innerHTML=(!t&&recentes().length?'<p class="tm9-pk-sec">Recentes</p>'+recentes().map(s=>item(s)).join("")+'<p class="tm9-pk-sec">Sugestões</p>'+SUGESTOES.filter(s=>!recentes().includes(s)).map(s=>item(s)).join(""):achados.length?'<p class="tm9-pk-sec">'+(t?"Ativos encontrados":"Sugestões")+"</p>"+achados.map(s=>item(s)).join(""):"")+(novo.length?'<p class="tm9-pk-sec">Abrir o ticker digitado</p>'+item(novo[0],"Qualquer ativo da B3 ou dos EUA"):"")}let sheet=null,sheetView="menu",aba="noticias";const MENU=[["Mercados","mercados",[["Radar Global","globo","cmd:GLOBAL"],["Monitor de Ativos","monitor","cmd:MON"],["Moedas e Dólar","moeda","cmd:FX"],["ADRs Brasileiras","adr","cmd:ADR"]]],["Gráficos","graficos",[["Gráfico Pro","grafico","gp"]]],["Economia","economia",[["Macro Global","globo","ws:macro"],["Economia e Juros","pct","ws:eco"]]],["Research","research",[["Notícias","noticia","ativo:noticias"],["Fundamentos","barras","ativo:fundamentos"]]],["Ferramentas","ferramentas",[["Alertas","sino","cmd:ALRT"],["Exportar","baixar","exportar"]]]];function abrirSheet(view){fecharPicker();sheetView=view||"menu";if(!sheet){sheet=doc.createElement("div");sheet.className="tm9-sheet";sheet.setAttribute("role","dialog");sheet.setAttribute("aria-modal","true");doc.body.append(sheet)}pintaSheet()}function fecharSheet(){sheet?.remove();sheet=null}let ntTentativa=0,ntCarregando=false;function pedirNoticias(){if(ntCarregando||Date.now()-ntTentativa<18e4||typeof root.TRM?.trFn!=="function")return;ntTentativa=Date.now();ntCarregando=true;Promise.resolve().then(()=>root.TRM.trFn("noticias",{},18e4)).catch(()=>{}).finally(()=>{ntCarregando=false;if(sheet&&sheetView==="ativo"&&aba==="noticias")pintaSheet()})}function noticias(sym,n){const raw=g(()=>root.TRM?.trGet?.("noticias",{})?.v?.itens,null)||g(()=>root.NT?.v?.itens,null)||[];if(!Array.isArray(raw)||!raw.length){pedirNoticias();return[]}const k=[sym.toLowerCase(),nomeDe(sym).toLowerCase().split(" ")[0]].filter(x=>x&&x.length>2);const diretas=raw.filter(it=>k.some(w=>String(it.t||"").toLowerCase().includes(w)));return(diretas.length?diretas:raw).slice(0,n)}const quando=d=>{const t=Date.parse(d);if(!Number.isFinite(t))return"";const m=Math.round((Date.now()-t)/6e4);return m<60?"há "+Math.max(1,m)+" min":m<1440?"há "+Math.round(m/60)+" h":new Date(t).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})};const urlOk=u=>{try{const x=new URL(u);return x.protocol==="https:"?x.href:""}catch{return""}};function barrasDiarias(sym){const L=g(()=>root.TRM?.tec?.velas?.(sym,"1d")?.L,null);return Array.isArray(L)?L.filter(x=>Array.isArray(x)&&Number.isFinite(x[4])&&x[4]>0):[]}let fundCache={sym:"",data:null,estado:"idle"};function pedirFund(sym){if(fundCache.sym===sym&&fundCache.estado!=="idle")return;fundCache={sym:sym,data:null,estado:"carregando"};const read=root.DiarioFicha?.fundamentosLocais;if(!read){fundCache.estado="indisponivel";return}Promise.resolve().then(()=>read(sym)).then(d=>{if(fundCache.sym!==sym)return;fundCache={sym:sym,data:d||null,estado:d?"ok":"indisponivel"};if(sheet)pintaSheet()}).catch(()=>{if(fundCache.sym===sym){fundCache.estado="indisponivel";if(sheet)pintaSheet()}})}function resumoFund(sym,completo){pedirFund(sym);const d=fundCache.sym===sym?fundCache.data:null;const pct=v=>nf(v,1)+"%",mult=v=>nf(v,1)+"x",bi=v=>"R$ "+nf(Number(v)/1e9,1)+" Bi";const mc=d?Number.isFinite(Number(d.valor_mercado_brl))?["valor_mercado_brl","Mkt Cap",bi,"monitor"]:["market_cap_usd","Mkt Cap",v=>"US$ "+nf(v/1e9,1)+" Bi","monitor"]:["valor_mercado_brl","Mkt Cap",bi,"monitor"];const campos=[mc,["pl","P/L",mult,"barras"],["pvp","P/VP",mult,"noticia"],["dividend_yield","Dividendo anunciado 12m",pct,"pct"],...d?.dividendo_pago!=null?[["dividendo_pago","Dividendo pago 12m",pct,"pct"]]:[],["roe","ROE",pct,"info"]].concat(completo?[["roic","ROIC",pct,"info"],["ev_ebitda","EV/EBITDA",mult,"barras"],["fcf_margin","Margem FCF",pct,"pct"],["revenue_growth_yoy","Receita a/a",pct,"grafico"]]:[]);const linhas=campos.map(([k,l,f,i])=>{const v=d?.[k];const ok=v!=null&&Number.isFinite(Number(v));return'<div class="tm9-fl">'+ic(i,16)+"<span>"+l+"</span><b>"+(ok?E(f(Number(v))):"—")+"</b></div>"}).join("");const nota=fundCache.estado==="carregando"?"Lendo dados do Research…":!d?"Fundamentos indisponíveis para este ativo.":"Snapshot do Research · não é cotação ao vivo.";return linhas+'<p class="tm9-nota">'+E(nota)+"</p>"}function fluxo(sym){const L=barrasDiarias(sym);if(L.length<21||!L.some(b=>Number(b[5])>0))return'<p class="tm9-nota">Fluxo indisponível: o histórico deste ativo não traz volume.</p>';const fin=b=>(Number(b[5])||0)*b[4],ult=L.at(-1),med=L.slice(-21,-1).reduce((s,b)=>s+fin(b),0)/20;let obv=0;const obvs=[];for(let i=1;i<L.length;i++){obv+=L[i][4]>L[i-1][4]?L[i][5]||0:L[i][4]<L[i-1][4]?-(L[i][5]||0):0;obvs.push(obv)}const d20=obvs.at(-1)-obvs.at(-21),rel=med>0?fin(ult)/med:null;const row=(i,l,v,cls)=>'<div class="tm9-fl">'+ic(i,16)+"<span>"+l+'</span><b class="'+(cls||"")+'">'+E(v)+"</b></div>";return row("barras","Volume financeiro (último pregão)","R$ "+Math.round(fin(ult)).toLocaleString("pt-BR"))+row("grafico","Média 20 pregões","R$ "+Math.round(med).toLocaleString("pt-BR"))+row("pct","Último / média",rel?nf(rel,2)+"x":"—",rel>1.2?"up":rel<.8?"dn":"")+row("fluxo","OBV em 20 pregões",(d20>0?"+":"")+Math.round(d20).toLocaleString("pt-BR"),d20>0?"up":d20<0?"dn":"")+'<p class="tm9-nota">Calculado do histórico diário (volume × fechamento). Fluxo por investidor (estrangeiro, institucional) não está disponível aqui.</p>'}function pintaSheet(){if(!sheet)return;const sym=state().a,gp=doc.getElementById("v421-gp"),q=gp?cotacao(gp):{px:"—",ch:"",pct:"",dir:""};let html='<button type="button" class="tm9-sh-handle" data-tm9-close="1" aria-label="Fechar"><i></i></button>';if(sheetView==="menu"){html+='<div class="tm9-sh-head"><h2>Menu do Terminal</h2><button type="button" class="tm9-sh-busca" data-tm9-palette="1" aria-label="Buscar no Terminal">'+ic("search",20)+'</button></div><div class="tm9-menu">'+MENU.map(([t,i,itens])=>'<section class="tm9-blk"><button type="button" class="tm9-blk-h" data-tm9-palette="'+E(t)+'">'+ic(i,20)+"<b>"+E(t)+"</b>"+ic("right",16)+"</button>"+itens.map(([l,ii,a])=>'<button type="button" class="tm9-it" data-tm9-act="'+E(a)+'">'+ic(ii,18)+"<span>"+E(l)+"</span>"+ic("right",15)+"</button>").join("")+"</section>").join("")+"</div>"}else{const abas=[["noticias","Notícias","noticia"],["fundamentos","Fundamentos","barras"],["fluxo","Fluxo","fluxo"]];html+='<div class="tm9-sh-ativo"><div><b>'+E(sym)+"</b><small>"+E(nomeDe(sym))+'</small></div><div class="tm9-quote"><b>'+E(q.px)+'</b><span class="'+q.dir+'">'+E(q.ch)+(q.pct?" ("+E(q.pct)+")":"")+"</span></div></div>"+'<div class="tm9-abas" role="tablist">'+abas.map(([k,l,i])=>'<button type="button" role="tab" data-tm9-aba="'+k+'" aria-selected="'+(aba===k)+'" class="'+(aba===k?"on":"")+'">'+ic(i,18)+l+"</button>").join("")+"</div>";if(aba==="noticias"){const ns=noticias(sym,4);html+='<div class="tm9-cols"><section class="tm9-card"><div class="tm9-card-h"><b>Últimas notícias</b><button type="button" data-tm9-act="cmd:NEWS">Ver mais '+ic("right",14)+"</button></div>"+(ns.length?ns.map(n=>{const u=urlOk(n.l);return'<article class="tm9-news">'+(u?'<a href="'+E(u)+'" target="_blank" rel="noopener noreferrer">'+E(n.t)+"</a>":"<b>"+E(n.t)+"</b>")+"<small>"+E(n.f||n.fonte||"Mercado")+(quando(n.d)?" · "+E(quando(n.d)):"")+"</small></article>"}).join(""):'<p class="tm9-nota">'+(ntCarregando?"Carregando manchetes…":"Nenhuma manchete disponível agora.")+"</p>")+'</section><section class="tm9-card"><div class="tm9-card-h"><b>Resumo dos fundamentos</b><span title="Snapshot do Research">'+ic("info",16)+"</span></div>"+resumoFund(sym,false)+"</section></div>"}else if(aba==="fundamentos")html+='<section class="tm9-card">'+resumoFund(sym,true)+'<button type="button" class="tm9-cta" data-fa-abrir="'+E(sym)+'">Dossiê completo</button></section>';else html+='<section class="tm9-card">'+fluxo(sym)+"</section>"}if(sheet.dataset.html!==html){sheet.dataset.html=html;sheet.innerHTML='<div class="tm9-sh-in">'+html+"</div>"}}function exportarCsv(){const z=g(()=>root.DIARIO_GP421?.indicatorData?.(),null),sym=state().a;const linhas=z?.visible?.length?z.visible:barrasDiarias(sym);if(!linhas.length){g(()=>toast("Sem candles carregados para exportar."));return}const csv="data;abertura;maxima;minima;fechamento;volume\n"+linhas.map(b=>[new Date(b[0]*1e3).toISOString().slice(0,16).replace("T"," "),b[1],b[2],b[3],b[4],b[5]??""].map(v=>String(v).replace(".",",")).join(";")).join("\n");const a=doc.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download="diario-trader-"+sym+".csv";doc.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}function executar(a){if(a==="gp"){fecharSheet();root.TerminalCommandPolicy?.openGraph?.("GP");return}if(a==="exportar"){exportarCsv();return}if(a==="ativo:noticias")a="cmd:N "+state().a;if(a==="ativo:fundamentos")a="cmd:"+state().a+" FA";fecharSheet();if(a.startsWith("ws:")){if(root.DiarioTerminalBBG?.openWorkspace?.(a.slice(3)))return;a="cmd:"+(a==="ws:macro"?"WMAP":"GC")}const code=a.slice(4);root.TerminalCommandPolicy?.open?.(code)}doc.addEventListener("click",e=>{const t=e.target?.closest?.("[data-tm9-picker],[data-tm9-pick],[data-tm9-pk-close],[data-tm9-style],[data-tm9-handle],[data-tm9-close],[data-tm9-palette],[data-tm9-act],[data-tm9-aba]");if(!t){if(picker&&e.target===picker)fecharPicker();if(sheet&&e.target===sheet)fecharSheet();return}e.preventDefault();e.stopPropagation();const d=t.dataset;if(d.tm9Picker){abrirPicker();return}if(d.tm9PkClose){fecharPicker();return}if(d.tm9Pick){const s=d.tm9Pick.toUpperCase();lembrar(s);fecharPicker();setA(s);return}if(d.tm9Style){const s=state();root.DIARIO_V421?.set?.({style:(s.style||"line")==="candles"?"line":"candles"});return}if(d.tm9Handle){abrirSheet("menu");return}if(d.tm9Close){fecharSheet();return}if(d.tm9Palette!=null){fecharSheet();root.DiarioTerminalInicio?.open?.();return}if(d.tm9Act){executar(d.tm9Act);return}if(d.tm9Aba){aba=d.tm9Aba;pintaSheet();return}},true);doc.addEventListener("input",e=>{if(e.target?.matches?.("[data-tm9-q]"))listar(e.target.value)});doc.addEventListener("keydown",e=>{if(e.key==="Escape"){if(picker){fecharPicker();e.stopPropagation()}else if(sheet){fecharSheet();e.stopPropagation()}}if(e.key==="Enter"&&e.target?.matches?.("[data-tm9-q]")){const b=picker?.querySelector("[data-tm9-pick]");if(b)b.click()}});let y0=null;doc.addEventListener("touchstart",e=>{if(e.target?.closest?.("[data-tm9-handle],.tm9-sh-handle"))y0=e.touches[0].clientY},{passive:true});doc.addEventListener("touchend",e=>{if(y0==null)return;const dy=e.changedTouches[0].clientY-y0;y0=null;if(dy<-30&&!sheet)abrirSheet("menu");else if(dy>30&&sheet)fecharSheet()},{passive:true});let agendado=false;const agenda=()=>{if(!agendado){agendado=true;requestAnimationFrame(sync)}};if(typeof MutationObserver!=="undefined"&&doc.body){new MutationObserver(rs=>{if(!ativo()&&!sheet)return;if(rs.some(r=>r.target?.closest?.("#v421-gp")&&!r.target.closest(".tm9-head,.tm9-line,.tm9-dock")))agenda()}).observe(doc.body,{childList:true,subtree:true,characterData:true})}root.TraderUI?.onRender?.("terminal-mobile-v1109",()=>{if(!ativo()){fecharSheet();fecharPicker()}agenda()});root.matchMedia?.("(max-width: 860px)").addEventListener?.("change",agenda);root.DiarioTerminalMobile=Object.freeze({VERSION:"v1109",sync:sync,abrirPicker:abrirPicker,abrirSheet:abrirSheet,fecharSheet:fecharSheet})})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
;
/* === terminal-desktop-v1135.js === */
/* Gerado de src/navigation/terminal-desktop-v1135.js · SHA256 226a5d14e4258f2da7ac08c1100cdbd6a3fb0e25bc6cb99ddb884b818afde191 */
(function(root,doc){"use strict";if(!doc||root.DiarioTerminalDesktop)return;const g=(fn,fb)=>{try{const v=fn();return v===undefined?fb:v}catch{return fb}};const ativo=()=>g(()=>tab,"")==="term"&&!doc.body.classList.contains("tpro-mobile")&&!root.matchMedia?.("(max-width: 860px)").matches;const SVG=d=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+"</svg>";const IC={tempo:SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),fx:SVG('<path d="M14 4h-2.5A2.5 2.5 0 0 0 9 6.5V20M6 10h7"/><path d="M14 13l6 7m0-7l-6 7"/>'),comparar:SVG('<path d="M4 17l5-6 4 3 7-8"/><path d="M4 20h16"/>'),paineis:SVG('<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),mais:SVG('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),seta:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'};const FREQ={D:"Diário",S:"Semanal",M:"Mensal"};let agendado=false;function menu(host,id,titulo,icone,antesDe){let wrap=host.querySelector(':scope > [data-td9-menu="'+id+'"]');if(!wrap){wrap=doc.createElement("div");wrap.className="td9-menu";wrap.dataset.td9Menu=id;wrap.innerHTML='<button type="button" class="td9-menu-btn" data-td9-abre="'+id+'" aria-haspopup="true" aria-expanded="false" title="'+titulo+'"></button><div class="td9-pop" role="menu" hidden></div>';if(antesDe&&antesDe.parentElement===host)antesDe.before(wrap);else host.append(wrap)}return{wrap:wrap,pop:wrap.querySelector(".td9-pop"),btn:wrap.querySelector(".td9-menu-btn"),rotulo(txt){const h=icone+(txt?"<span>"+txt+"</span>":"")+IC.seta;if(this.btn.dataset.h!==h){this.btn.dataset.h=h;this.btn.innerHTML=h}}}}function recolhe(gpOuRaiz,pop,chave,el,secao){if(!el)return;if(pop.contains(el))return;pop.querySelectorAll('[data-td9-item="'+chave+'"]').forEach(x=>x.remove());el.dataset.td9Item=chave;if(secao&&!pop.querySelector('[data-td9-sec="'+chave+'"]')){const s=doc.createElement("p");s.className="td9-sec";s.dataset.td9Sec=chave;s.textContent=secao;pop.append(s)}const ref=pop.querySelector('[data-td9-sec="'+chave+'"]');if(ref)ref.after(el);else pop.append(el)}const fora=(raiz,sel)=>[...raiz.querySelectorAll(sel)].find(x=>!x.closest(".td9-pop"));function syncGrafico(gp){const bar1=gp.querySelector(":scope > .gp-bar1"),bar2=gp.querySelector(":scope > .gp-bar2");if(!bar1)return;const tempo=menu(bar1,"tempo","Tempo gráfico e período",IC.tempo);recolhe(gp,tempo.pop,"per",fora(gp,".gp-per"),"Período");recolhe(gp,tempo.pop,"freq",fora(gp,".gp-freq"),"Tempo gráfico");const st=g(()=>root.DIARIO_GP421.state(),{})||{};tempo.rotulo((st.per||"1A")+" · "+(FREQ[st.freq]||"Diário"));const estilo=fora(bar1,":scope > .gp-style-seg");if(estilo&&tempo.wrap.nextElementSibling!==estilo)tempo.wrap.after(estilo);const ind=menu(bar1,"ind","Indicadores e camadas",IC.fx);ind.rotulo("Indicadores");recolhe(gp,ind.pop,"tpl",fora(gp,".gp-pro-tpl"),"Modelo");recolhe(gp,ind.pop,"ma",fora(gp,".gp-ma-group"),"Médias móveis");for(const[k,sel]of[["obv",'[data-gpp-toggle="obv"]'],["vol",'[data-gpp-toggle="vol"]'],["rsi",'[data-gpp-toggle="rsi"]']])recolhe(gp,ind.pop,k,fora(gp,sel),k==="obv"?"Painéis do gráfico":null);for(const[k,sel]of[["ev",'[data-gp="ev"]'],["tabela",'[data-gp="table"]'],["lateral",'[data-gpp-toggle="sideOpen"]'],["fund","[data-gpp-bottoggle]"],["guia",".gp-guide-settings"],["wmap",'[data-gpp-cmd="WMAP"]']])recolhe(gp,ind.pop,k,fora(gp,sel),k==="ev"?"Exibir":null);const ferr=fora(gp,".v430-ferr-bt");if(ferr&&ferr.parentElement!==bar1)ind.wrap.after(ferr);const cmp=menu(bar1,"cmp","Comparar e ajustes",IC.comparar);cmp.rotulo("Comparar");const modos=[...bar1.querySelectorAll(":scope > .gp-seg")].find(x=>x.querySelector("[data-gp-mode]"));recolhe(gp,cmp.pop,"modos",modos,"Modo");recolhe(gp,cmp.pop,"bar3",fora(gp,".gp-bar3"),"Comparar com");recolhe(gp,cmp.pop,"nav",fora(gp,".gp-navigation"),"Navegação");if(cmp.wrap.nextElementSibling)bar1.append(cmp.wrap);gp.classList.toggle("td9-compacto",!!bar2)}function syncTopo(){const t=doc.getElementById("tf413"),keys=t?.querySelector(":scope > .bbg-keys"),ws=t?.querySelector(":scope > .bbg-wsbar");if(!keys)return;const cmdw=keys.querySelector(":scope > .bbg-cmdw");const pa=menu(keys,"paineis","Painéis e workspaces",IC.paineis,cmdw);if(ws){const aurea=ws.querySelector(".bbg-ws-aurea");if(aurea){aurea.dataset.td9Item="aurea";keys.querySelectorAll(':scope > [data-td9-item="aurea"]').forEach(x=>x!==aurea&&x.remove());keys.append(aurea)}if(ws.children.length){pa.pop.querySelectorAll('[data-td9-item^="ws"]').forEach(x=>x.remove());[...ws.children].forEach((c,i)=>{c.dataset.td9Item="ws"+i;pa.pop.append(c)})}}const atual=pa.pop.querySelector(".bbg-wst.on")?.textContent?.trim()||"Painéis";pa.rotulo(atual);const mais=menu(keys,"mais","Mais opções",IC.mais,keys.querySelector(":scope > .bbg-win")||keys.querySelector(":scope > .bbg-cheia"));mais.rotulo("");for(const[k,sel]of[["dens",":scope > .bbg-dens"],["copy",":scope > .bbg-copy"]])recolhe(keys,mais.pop,k,keys.querySelector(sel));t.classList.add("td9-topo")}function sync(){agendado=false;if(!ativo())return;const gp=doc.getElementById("v421-gp");syncTopo();if(!gp)return;syncGrafico(gp);const l1=gp.querySelector(".gp-head .gp-l1"),sym=g(()=>root.DIARIO_GP421.state().a,"");if(l1&&sym){let lg=l1.querySelector(".td9-logo");if(!lg||lg.dataset.sym!==sym){lg?.remove();lg=doc.createElement("span");lg.className="td9-logo";lg.dataset.sym=sym;const av=g(()=>root.TraderAssetIdentity.avatar(sym,{small:true}),null);if(av){lg.append(av);l1.prepend(lg)}}}}const agenda=()=>{if(!agendado){agendado=true;requestAnimationFrame(sync)}};const fecha=exceto=>doc.querySelectorAll(".td9-pop:not([hidden])").forEach(p=>{if(p!==exceto){p.hidden=true;p.parentElement.querySelector(".td9-menu-btn")?.setAttribute("aria-expanded","false")}});doc.addEventListener("click",e=>{const b=e.target?.closest?.("[data-td9-abre]");if(b){e.preventDefault();const pop=b.parentElement.querySelector(".td9-pop"),abrir=pop.hidden;fecha(pop);if(abrir){const r=b.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(r.left,innerWidth-340))+"px";pop.style.top=r.bottom+6+"px"}pop.hidden=!abrir;b.setAttribute("aria-expanded",String(abrir));return}const dentro=e.target?.closest?.(".td9-pop");if(!dentro){fecha();return}if(e.target.closest(".gp-per button,[data-bbg-ws]"))setTimeout(()=>{fecha();agenda()},0)},true);doc.addEventListener("change",e=>{if(e.target?.closest?.(".td9-pop"))agenda()});doc.addEventListener("keydown",e=>{if(e.key==="Escape")fecha()});if(typeof MutationObserver!=="undefined"&&doc.body){new MutationObserver(rs=>{if(!ativo())return;if(rs.some(r=>r.target?.closest?.("#v421-gp,#tf413")&&!r.target.closest(".td9-menu-btn,.td9-logo")))agenda()}).observe(doc.body,{childList:true,subtree:true})}root.TraderUI?.onRender?.("terminal-desktop-v1135",agenda);root.DiarioTerminalDesktop=Object.freeze({VERSION:"v1137",sync:sync})})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
;
/* === terminal-gp-vivo-v1138.js === */
/* Gerado de src/navigation/terminal-gp-vivo-v1138.js · SHA256 481bec060e7f45a226be4657bf20ca7c4069636c1dcb2226585d7931d4f944e5 */
(function(root,doc){"use strict";if(!doc||root.DiarioGraficoVivo)return;const g=(fn,fb)=>{try{const v=fn();return v===undefined?fb:v}catch{return fb}};const IV_S={"1m":60,"5m":300,"15m":900,"30m":1800,"60m":3600,"1h":3600,"1d":86400};const B3=/^[A-Z][A-Z0-9]{2}[A-Z]\d{1,2}F?$/;const PROFIT_IDX=new Set(["IBOV","USDBRL","DXY","SPX","NDX","DJI","WTI","OURO","EWZ","WIN","WDO"]);let timer=null,ultimoPx=null,ultimoTs=0,fonteAtual="",subsBin="",subsFh="";const tr=()=>root.TRM?.TR||root.TR||null;const num=x=>x==null||x===""||!Number.isFinite(Number(x))?null:Number(x);const ms=x=>{if(typeof x==="number"&&Number.isFinite(x))return x>1e12?x:x>1e9?x*1e3:x;const d=Date.parse(x||"");return Number.isFinite(d)?d:0};const FX_RE=/^(OANDA:)?[A-Z]{3}[\/_]?[A-Z]{3}$/;const B3_IDX_ALIAS={IBOV:["IBOV","^BVSP","BVSP","IBOVESPA","IBOV.SA"],IBXX:["IBXX","IBRX100","IBRX","IBX100","IBXX.SA"]};function par(sym){const m=/^(BTC|ETH|SOL|XRP|BNB|ADA|DOGE|LTC|LINK|AVAX)(USD|USDT)$/.exec(sym);return m?(m[1]+"USDT").toLowerCase():null}function ehFx(sym){return sym!=="IBOV"&&sym!=="IBXX"&&sym!=="USDBRL"&&FX_RE.test(String(sym||"").toUpperCase())}function fonte(sym){if(par(sym))return"binance";if(B3.test(sym)||PROFIT_IDX.has(sym)||/^(WIN|WDO|IND|DOL)/.test(sym))return"profit";if(ehFx(sym)||/^[A-Z]{1,5}(\.[A-Z])?$/.test(sym))return"finnhub";return""}function cotacao(sym,agora){const T=tr(),f=fonte(sym);let d=null,nome="";if(f==="binance"){d=T?.px?.["BIN:"+par(sym)];nome="Binance"}else if(f==="finnhub"){d=T?.px?.["FH:"+sym]||g(()=>root.useFinnhubTicker.get(sym),null);nome="Finnhub"}else if(f==="profit"){const chaves=B3_IDX_ALIAS[sym]||[sym];for(const k of chaves){d=g(()=>root.TRM.profitDe(k),null)||T?.profit?.[k];if(d)break}nome="Profit";if(!d&&(sym==="USDBRL"||sym==="EWZ"||sym==="SPX"||sym==="NDX"||sym==="DJI")){const fh=g(()=>root.useFinnhubTicker.get(sym==="USDBRL"?"USD/BRL":sym),null);if(fh){d=fh;nome="Finnhub"}}if(!d&&(sym==="SPX"||sym==="NDX"||sym==="DJI"||sym==="WTI"||sym==="OURO")){const itk=g(()=>root.DiarioItickVivo.get(sym),null);if(itk&&itk.live&&Number(itk.px)>0){d=itk;nome=itk.fonte||"iTick"}}}if(!d)return null;const px=num(d.px??d.ult??d.p),ts=ms(d.horarioPreco||d.ts||d.up||d.em||d.t);if(!(px>0)||!ts||ts>agora+6e4||agora-ts>9e4)return null;return{px:px,ts:ts,nome:nome}}function noPregao(sym,ts){const f=fonte(sym);if(f==="binance")return true;const S=root.DiarioSessoes;if(!S?.session)return true;if(/^(WTI|OURO|DXY|USDBRL)$/.test(sym))return true;const id=/^(WIN|IND)/.test(sym)?"WIN":/^(WDO|DOL)/.test(sym)?"WDO":/^(SPX|NDX|DJI|EWZ)$/.test(sym)||f==="finnhub"?"NYSE":"B3";const s=g(()=>S.session(id,ts),null);if(!s||s.state==="desconhecido")return true;return s.state==="regular"||s.state==="leilao"}function assina(sym){const f=fonte(sym);const p=f==="binance"?par(sym):"";if(p!==subsBin){subsBin=p;g(()=>root.TRM.trBinance(p?[p]:[],"gp"))}const fh=f==="finnhub"?sym:"";if(fh!==subsFh){const T=tr(),atuais=(T?.fhWanted||[]).filter(s=>s!==subsFh);subsFh=fh;g(()=>root.TRM.trFinnhub(fh?[...new Set([...atuais,fh])]:atuais))}}function limpaDiario(L,dia){while(L.length>1){const a=L[L.length-2],b=L[L.length-1];if(!Array.isArray(a)||!Array.isArray(b)||b[0]>a[0]&&dia(b[0])!==dia(a[0]))break;if(b[2]>0)a[2]=Math.max(a[2],b[2]);if(b[3]>0)a[3]=Math.min(a[3],b[3]);if(b[4]>0)a[4]=b[4];L.pop()}}function aplica(L,iv,px,tsMs){const passo=IV_S[iv];if(!passo||!Array.isArray(L)||!L.length)return false;const ult=L[L.length-1],t=Math.floor(tsMs/1e3);if(!Array.isArray(ult)||!(ult[4]>0))return false;if(iv==="1d"){const utc=ult[0]%86400===0,fuso=utc?0:-3*3600;const dia=s=>Math.floor((s+fuso)/86400);limpaDiario(L,dia);const ul=L[L.length-1];if(dia(t)===dia(ul[0])){ul[2]=Math.max(ul[2],px);ul[3]=Math.min(ul[3],px);ul[4]=px;return true}if(dia(t)<dia(ul[0]))return false;const ini=dia(t)*86400-fuso;if(ini<=ul[0])return false;L.push([ini,px,px,px,px,0]);return true}if(t<ult[0])return false;if(t<ult[0]+passo){ult[2]=Math.max(ult[2],px);ult[3]=Math.min(ult[3],px);ult[4]=px;return true}const ini=ult[0]+Math.floor((t-ult[0])/passo)*passo;L.push([ini,px,px,px,px,0]);return true}function selo(texto,vivo){const l1=doc.querySelector("#v421-gp .gp-head .gp-l1");if(!l1)return;let s=l1.querySelector(".gp-vivo");if(!s){s=doc.createElement("span");s.className="gp-vivo";l1.append(s)}if(s.textContent!==texto){s.textContent=texto}s.classList.toggle("on",!!vivo);s.title=vivo?"Último candle atualizado a cada negócio recebido":"Sem fonte ao vivo para este ativo agora; histórico atualizado a cada minuto"}function tique(){if(doc.hidden||g(()=>tab,"")!=="term"||!doc.getElementById("v421-gp")){para();return}const st=g(()=>root.DIARIO_GP421.state(),null);if(!st?.a||st.b){selo("",false);return}assina(st.a);const agora=Date.now(),q=cotacao(st.a,agora);if(!q){fonteAtual="";selo(fonte(st.a)==="profit"?"ATRASADO · abra o Profit para tempo real":"ATRASADO · ~1 min",false);return}if(!noPregao(st.a,q.ts)){fonteAtual="";selo("FORA DO PREGÃO · candle do pregão mantido",false);return}fonteAtual=q.nome;selo("AO VIVO · "+q.nome,true);if(q.px===ultimoPx&&q.ts===ultimoTs)return;const iv=g(()=>root.DIARIO_GP421.indicatorData()?.interval,null);const L=iv?g(()=>root.TRM.tec.velas(st.a,iv)?.L,null):null;if(L&&aplica(L,iv,q.px,q.ts)){ultimoPx=q.px;ultimoTs=q.ts;g(()=>root.DIARIO_GP421.paint())}}function inicia(){if(!timer&&!doc.hidden&&g(()=>tab,"")==="term")timer=setInterval(tique,1e3)}function para(){if(timer){clearInterval(timer);timer=null}if(subsBin){subsBin="";g(()=>root.TRM.trBinance([],"gp"))}if(subsFh){const T=tr(),restantes=(T?.fhWanted||[]).filter(s=>s!==subsFh);subsFh="";g(()=>root.TRM.trFinnhub(restantes))}}doc.addEventListener("visibilitychange",()=>{if(doc.hidden)para();else inicia()});root.TraderUI?.onRender?.("terminal-gp-vivo-v1138",()=>{if(g(()=>tab,"")==="term")inicia();else para()});if(typeof MutationObserver!=="undefined"&&doc.body)new MutationObserver(()=>{if(!timer&&doc.getElementById("v421-gp"))inicia()}).observe(doc.body,{childList:true});setTimeout(inicia,1500);root.DiarioGraficoVivo=Object.freeze({VERSION:"v1486",aplica:aplica,limpaDiario:limpaDiario,fonte:fonte,noPregao:noPregao,status:()=>({ativo:!!timer,fonte:fonteAtual})})})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
;
/* === terminal-bloomberg-v1422.js === */
/* Gerado de src/navigation/terminal-bloomberg-v1422.js · SHA256 ab5dbe2741614d2f2004a8d21695b7d1c3a6f9f4f43e383aa1a22105fdac643b */
(function(root,doc){"use strict";if(root.DiarioTerminalBloomberg)return;const g=(fn,fb)=>{try{const v=fn();return v===undefined?fb:v}catch{return fb}};const CF="https://diario-trader.lucianosilva43567.workers.dev/v1/candles";const DIA=86400;const CUSTO=.001;const FORA=.3;const ANOS=10;function media(vals,n,tipo){const out=new Array(vals.length).fill(null);if(!(n>=1)||vals.length<n)return out;if(tipo==="EMA"){const k=2/(n+1);let m=0;for(let i=0;i<n;i++)m+=vals[i];m/=n;out[n-1]=m;for(let i=n;i<vals.length;i++){m=vals[i]*k+m*(1-k);out[i]=m}return out}let s=0;for(let i=0;i<vals.length;i++){s+=vals[i];if(i>=n)s-=vals[i-n];if(i>=n-1)out[i]=s/n}return out}function leRegra(arg,tkPadrao){const w=String(arg||"").trim().toUpperCase().split(/\s+/).filter(Boolean);let tk="",tipo="SMA";const nums=[];for(const x of w){if(x==="SMA"||x==="MMS"||x==="MM")tipo="SMA";else if(x==="EMA"||x==="MME")tipo="EMA";else if(/^\d{1,3}$/.test(x))nums.push(Number(x));else if(!tk&&/^[A-Z0-9.^=_-]{1,24}$/.test(x))tk=x}tk=tk||String(tkPadrao||"").toUpperCase();let curta=nums[0]||50,longa=nums[1]||200;if(curta>longa)[curta,longa]=[longa,curta];if(curta<2||longa>400||curta===longa)return{tk:tk,tipo:tipo,curta:curta,longa:longa,erro:"Use duas médias diferentes entre 2 e 400 dias, como BT NVDA SMA 50 200."};return{tk:tk,tipo:tipo,curta:curta,longa:longa,erro:tk?"":"Diga o ativo, como BT NVDA SMA 50 200."}}function metricas(rets,ts){const n=rets.length;if(!n)return null;let eq=1,pico=1,dd=0,soma=0;for(const r of rets){eq*=1+r;pico=Math.max(pico,eq);dd=Math.min(dd,eq/pico-1);soma+=r}const anos=Math.max((ts[n-1]-ts[0])/(365.25*DIA),1/365.25);const med=soma/n;let v=0;for(const r of rets)v+=(r-med)**2;const dp=n>1?Math.sqrt(v/(n-1)):0;const porAno=n/anos;return{total:eq-1,cagr:eq>0?Math.pow(eq,1/anos)-1:-1,queda:dd,sharpe:dp>0?med/dp*Math.sqrt(porAno):null,anos:anos,inicio:ts[0],fim:ts[n-1]}}function backtest(bars,regra,opcoes={}){const custo=opcoes.custo??CUSTO,fora=opcoes.fora??FORA,desde=opcoes.desde??0;const L=(bars||[]).filter(b=>Array.isArray(b)&&b[1]>0&&b[4]>0);const c=L.map(b=>b[4]);const mc=media(c,regra.curta,regra.tipo),ml=media(c,regra.longa,regra.tipo);let s=regra.longa;while(s<L.length&&L[s][0]<desde)s++;if(L.length-s<60)return{erro:"Histórico curto demais para esse teste: são precisos pelo menos "+(regra.longa+60)+" pregões."};const sinal=i=>mc[i]!=null&&ml[i]!=null&&mc[i]>ml[i]?1:0;const ts=[],est=[],bh=[],pos=[];const negocios=[];let ant=0,aberto=null;for(let i=s;i<L.length;i++){const[t,o,,,fe]=L[i],fa=L[i-1][4];const p=sinal(i-1);let r=0;if(p&&ant)r=fe/fa-1;else if(p&&!ant){r=fe/o*(1-custo)-1;aberto={t:t,eq:1+r}}else if(!p&&ant){r=o/fa*(1-custo)-1;if(aberto){aberto.eq*=1+r;negocios.push({de:aberto.t,ate:t,ret:aberto.eq-1});aberto=null}}if(p&&ant&&aberto)aberto.eq*=1+r;ts.push(t);est.push(r);pos.push(p);bh.push(i===s?fe/o*(1-custo)-1:fe/fa-1);ant=p}if(aberto)negocios.push({de:aberto.t,ate:null,ret:aberto.eq-1});const n=ts.length,corte=Math.floor(n*(1-fora));const parte=(a,b)=>({est:metricas(est.slice(a,b),ts.slice(a,b)),bh:metricas(bh.slice(a,b),ts.slice(a,b)),exposicao:pos.slice(a,b).reduce((x,y)=>x+y,0)/Math.max(1,b-a),operacoes:negocios.filter(x=>x.de>=ts[a]&&x.de<=ts[b-1]).length});const curva=rets=>{let e=1;return rets.map(r=>e*=1+r)};const ganhos=negocios.filter(x=>x.ret>0).length;return{regra:regra,custo:custo,fora:fora,ts:ts,curvaEst:curva(est),curvaBh:curva(bh),corte:corte,todo:parte(0,n),dentro:parte(0,corte),foraAmostra:parte(corte,n),negocios:negocios.length,acerto:negocios.length?ganhos/negocios.length:null,posicionadoAgora:pos[n-1]===1,lista:negocios}}function junta(listas){const porDia=new Map;for(const L of listas)for(const b of L||[]){if(!Array.isArray(b)||!(b[4]>0))continue;porDia.set(Math.floor((b[0]-3*3600)/DIA),b)}return[...porDia.values()].sort((a,b)=>a[0]-b[0])}const cacheHist=new Map;const iso=ms=>new Date(ms-3*36e5).toISOString().slice(0,10);async function janela(tk,de,ate,sinal){const url=CF+"?ativo="+encodeURIComponent(tk)+"&de="+de+"&ate="+ate;const r=await fetch(url,{credentials:"omit",mode:"cors",signal:sinal,headers:{Accept:"application/json"}});if(!r.ok){if(r.status===400)throw new Error("Não achei histórico para "+tk+".");throw new Error("A fonte de candles não respondeu agora.")}const d=await r.json();if(d?.error||d?.erro)throw new Error(String(d.error||d.erro));return Array.isArray(d?.candles)?d.candles:[]}async function historico(tk,longa){const chave=tk+"|"+longa,c=cacheHist.get(chave);if(c&&Date.now()-c.em<30*6e4)return c.L;const agora=Date.now(),passo=330,total=ANOS*366+Math.ceil(longa*1.5)+15;const janelas=[];for(let k=0;k*passo<total;k++){const fim=agora-k*passo*DIA*1e3,ini=fim-(passo-1)*DIA*1e3;janelas.push([iso(ini),iso(fim)])}const ctl=typeof AbortController!=="undefined"?new AbortController:null;const tempo=setTimeout(()=>ctl?.abort(),45e3);const partes=[];try{for(let i=0;i<janelas.length;i+=3){const lote=await Promise.all(janelas.slice(i,i+3).map(([de,ate])=>janela(tk,de,ate,ctl?.signal).catch(e=>i===0?Promise.reject(e):[])));partes.push(...lote);if(i>0&&lote.every(x=>!x.length))break}}finally{clearTimeout(tempo)}const L=junta(partes);if(!L.length)throw new Error("Sem candles diários de "+tk+" na fonte gratuita.");cacheHist.set(chave,{em:Date.now(),L:L});return L}const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const fin=v=>typeof v==="number"&&Number.isFinite(v);const nf=(v,d=2)=>fin(v)?v.toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";const pc=(v,d=1)=>fin(v)?(v>0?"+":"")+nf(v*100,d)+"%":"—";const cor=v=>!fin(v)||v===0?"":v>0?"tg":"tr";const data=t=>new Date(t*1e3).toLocaleDateString("pt-BR",{timeZone:"UTC",month:"short",year:"numeric"});const T=()=>root.TRM;function grafico(R){const W=640,H=210,M={l:52,r:10,t:12,b:24};const n=R.ts.length,passo=Math.max(1,Math.ceil(n/600));const idx=[];for(let i=0;i<n;i+=passo)idx.push(i);if(idx[idx.length-1]!==n-1)idx.push(n-1);const vals=idx.flatMap(i=>[R.curvaEst[i],R.curvaBh[i]]).filter(v=>v>0);const lo=Math.log(Math.min(...vals,1)),hi=Math.log(Math.max(...vals,1)),sp=hi-lo||1;const x=i=>M.l+i/(n-1)*(W-M.l-M.r);const y=v=>M.t+(1-(Math.log(Math.max(v,1e-9))-lo)/sp)*(H-M.t-M.b);const linha=arr=>idx.map((i,k)=>(k?"L":"M")+x(i).toFixed(1)+" "+y(arr[i]).toFixed(1)).join("");const xc=x(R.corte);const marcas=[];let anoAnt="";for(const i of idx){const a=new Date(R.ts[i]*1e3).getUTCFullYear();if(a%2===0&&String(a)!==anoAnt){anoAnt=String(a);marcas.push('<text class="bt-ax" x="'+x(i).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle">'+a+"</text>")}}const niveis=[];for(const v of[Math.exp(lo),1,Math.exp(hi)]){const yy=y(v);if(!niveis.some(z=>Math.abs(z[0]-yy)<14))niveis.push([yy,v])}const eixoY=niveis.map(([yy,v])=>'<line class="bt-grid" x1="'+M.l+'" x2="'+(W-M.r)+'" y1="'+yy.toFixed(1)+'" y2="'+yy.toFixed(1)+'"/><text class="bt-ax" x="'+(M.l-6)+'" y="'+(yy+4).toFixed(1)+'" text-anchor="end">'+nf(v*1e4,0)+"</text>").join("");const fim=R.todo;const rotulo="Curva de capital, escala logarítmica. Regra termina em "+pc(fim.est.total)+" e comprar e segurar em "+pc(fim.bh.total)+".";return'<figure class="bt-fig"><svg class="bt-svg" viewBox="0 0 '+W+" "+H+'" role="img" aria-label="'+esc(rotulo)+'">'+'<rect class="bt-oos" x="'+xc.toFixed(1)+'" y="'+M.t+'" width="'+(W-M.r-xc).toFixed(1)+'" height="'+(H-M.t-M.b)+'"/>'+'<text class="bt-ax bt-oos-t" x="'+(xc+4).toFixed(1)+'" y="'+(M.t+11)+'">fora da amostra</text>'+eixoY+marcas.join("")+'<path class="bt-bh" d="'+linha(R.curvaBh)+'"/><path class="bt-est" d="'+linha(R.curvaEst)+'"/></svg>'+'<figcaption class="bt-leg"><span class="bt-k est"></span>Regra <span class="bt-k bh"></span>Comprar e segurar · 10.000 aplicados no início, escala logarítmica</figcaption></figure>'}function corpoBT(q){const regra=leRegra(q.arg,q.tk||g(()=>root.DIARIO_GP421.state().a,""));if(regra.erro)return'<div class="trerr">'+esc(regra.erro)+"</div>";const chave=regra.tk+"|"+regra.longa,e=estadoBT.get(chave);if(!e||e.carregando)return'<div class="trload">Buscando 10 anos de candles diários de '+esc(regra.tk)+"…</div>";if(e.erro)return'<div class="trerr">'+esc(e.erro)+"</div>";const desde=Date.now()/1e3-ANOS*365.25*DIA;const R=backtest(e.L,regra,{desde:desde});if(R.erro)return'<div class="trerr">'+esc(R.erro)+"</div>";const nome=(regra.tipo==="EMA"?"MME":"MMS")+" "+regra.curta+" × "+regra.longa;const linhas=[["Período todo",R.todo],["Dentro da amostra (70%)",R.dentro],["Fora da amostra (30%)",R.foraAmostra]];const tr=(rot,P,k)=>{const m=P[k];return'<tr><td class="tk">'+esc(rot)+'</td><td class="num '+cor(m?.total)+'">'+pc(m?.total)+'</td><td class="num '+cor(m?.cagr)+'">'+pc(m?.cagr)+'</td><td class="num tr">'+pc(m?.queda)+'</td><td class="num">'+nf(m?.sharpe,2)+"</td></tr>"};const tabela=(rot,k)=>'<div class="trsec">'+esc(rot)+"</div>"+g(()=>T().tabela(["Trecho","Retorno","CAGR","Queda máx.","Sharpe"],linhas.map(([r,P])=>tr(r,P,k)),"bt"+k),"");const f=R.todo,ganhoEst=1e4*(1+f.est.total),ganhoBh=1e4*(1+f.bh.total);const melhorFora=fin(R.foraAmostra.est.sharpe)&&fin(R.foraAmostra.bh.sharpe)?R.foraAmostra.est.sharpe>R.foraAmostra.bh.sharpe?"No trecho fora da amostra a regra teve retorno por risco melhor que comprar e segurar.":"No trecho fora da amostra comprar e segurar teve retorno por risco melhor que a regra.":"";return'<div class="trsec">Backtest · '+esc(regra.tk)+" · "+esc(nome)+"</div>"+'<p class="trnote">Comprado quando a média de '+regra.curta+" dias está acima da de "+regra.longa+", fora quando está abaixo. O sinal sai no fechamento e a ordem é executada na abertura do pregão seguinte, com 0,1% de custo e derrapagem em cada entrada e em cada saída.</p>"+'<p class="trnote">De '+esc(data(f.est.inicio))+" a "+esc(data(f.est.fim))+': 10.000 viraram <b class="'+cor(f.est.total)+'">'+nf(ganhoEst,0)+'</b> com a regra e <b class="'+cor(f.bh.total)+'">'+nf(ganhoBh,0)+"</b> comprando e segurando (na moeda do ativo). "+esc(melhorFora)+"</p>"+grafico(R)+tabela("Regra "+nome,"est")+tabela("Comprar e segurar","bh")+'<p class="trnote">'+R.negocios+" operações, "+(fin(R.acerto)?nf(R.acerto*100,0)+"% com ganho":"sem operações fechadas")+", comprado em "+nf(R.todo.exposicao*100,0)+"% do tempo. Hoje a regra está "+(R.posicionadoAgora?"comprada":"fora")+".</p>"+'<p class="trfont">Candles diários gratuitos (Yahoo Finance pela Cloudflare) · cálculo no aparelho · Sharpe sem taxa livre de risco · as médias não foram ajustadas aos dados, e os últimos 30% servem de conferência.</p>'}const estadoBT=new Map;async function carregaBT(q){const regra=leRegra(q.arg,q.tk||g(()=>root.DIARIO_GP421.state().a,""));if(regra.erro)return;const chave=regra.tk+"|"+regra.longa,e=estadoBT.get(chave);if(e&&(e.carregando||e.L&&Date.now()-e.em<30*6e4))return;estadoBT.set(chave,{carregando:true});try{estadoBT.set(chave,{L:await historico(regra.tk,regra.longa),em:Date.now()})}catch(err){estadoBT.set(chave,{erro:err?.name==="AbortError"?"A busca do histórico demorou demais. Toque em Atualizar.":String(err?.message||err),em:Date.now()})}}const MUNDO=[["Índices",[["SP:SPX","S&P 500"],["NASDAQ:NDX","Nasdaq 100"],["DJ:DJI","Dow Jones",0],["BMFBOVESPA:IBOV","Ibovespa",0],["XETR:DAX","Alemanha (DAX)",0],["TVC:UKX","Londres (FTSE 100)",0],["TVC:NI225","Japão (Nikkei)",0],["TVC:HSI","Hong Kong",0],["TVC:VIX","VIX"]]],["Futuros",[["CME_MINI:ES1!","S&P 500 futuro"],["CME_MINI:NQ1!","Nasdaq futuro"],["CBOT_MINI:YM1!","Dow futuro",0],["BMFBOVESPA:WIN1!","Mini índice (WIN)",0],["NYMEX:CL1!","Petróleo WTI"],["TVC:GOLD","Ouro"]]],["Moedas",[["TVC:DXY","Índice do dólar (DXY)"],["FX_IDC:USDBRL","Dólar / Real",4],["FX:EURUSD","Euro / Dólar",4],["FX:USDJPY","Dólar / Iene"],["FX:GBPUSD","Libra / Dólar",4]]],["Juros de 10 anos",[["TVC:US10Y","EUA",3,1],["TVC:BR10Y","Brasil",3,1],["TVC:DE10Y","Alemanha",3,1],["TVC:JP10Y","Japão",3,1],["TVC:GB10Y","Reino Unido",3,1]]],["Cripto",[["BINANCE:BTCUSDT","Bitcoin",0],["BINANCE:ETHUSDT","Ethereum"]]]];const MUNDO_Q={s:MUNDO.flatMap(([,it])=>it.map(x=>x[0]))};function corpoMundo(){const api=T(),r=g(()=>api.trGet("cot",MUNDO_Q),{});const it=r?.v?.itens;if(!it)return r?.err?'<div class="trerr">'+esc(r.err)+"</div>":'<div class="trload">Consultando mercados do mundo…</div>';const por=new Map(it.map(x=>[x.pedido||x.s,x]));const secoes=MUNDO.map(([nome,lista])=>{const juros=lista[0]?.[3]===1;const linhas=lista.map(([s,n,dp,j])=>{const x=por.get(s)||{},px=Number(x.px);const var1=j?fin(x.dabs)?(x.dabs>0?"+":"")+nf(x.dabs*100,0)+" pb":"—":fin(x.d1)?(x.d1>0?"+":"")+nf(x.d1,2)+"%":"—";const sentido=j?x.dabs:x.d1;return'<tr><td class="tk">'+esc(n)+'</td><td class="num">'+(px>0?nf(px,dp??2)+(j?"%":""):"—")+'</td><td class="num '+cor(sentido)+'">'+var1+"</td></tr>"});return'<div class="trsec">'+esc(nome)+"</div>"+g(()=>api.tabela(["Ativo","Último",juros?"Var. (pontos-base)":"Var. no dia"],linhas,"mundo"),"")}).join("");const em=Date.parse(r.v.em);return secoes+'<p class="trfont">TradingView pela Cloudflare · '+(Number.isFinite(em)?new Date(em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"America/Sao_Paulo"}):"")+" · atualiza a cada 60 s enquanto o painel está aberto</p>"}let relogio=null;const visiveis=()=>{const api=T();if(!api||doc.hidden||g(()=>tab,"")!=="term")return[];const out=[];if(g(()=>String(api.proPanelCommand()).trim().toUpperCase().split(/\s+/)[0],"")==="MUNDO"&&doc.getElementById("trb-1"))out.push(-1);g(()=>api.layAtual().p.forEach((c,i)=>{if(String(c).trim().toUpperCase()==="MUNDO"&&doc.getElementById("trb"+i))out.push(i)}));return out};function paraRelogio(){if(relogio){clearInterval(relogio);relogio=null}}function ligaRelogio(){if(relogio)return;relogio=setInterval(()=>{const v=visiveis();if(!v.length){paraRelogio();return}for(const i of v)g(()=>T().carrega(i))},6e4)}doc.addEventListener("visibilitychange",()=>{if(doc.hidden)paraRelogio();else if(visiveis().length)ligaRelogio()});if(doc.head&&!doc.getElementById("terminal-bloomberg-v1422")){const st=doc.createElement("style");st.id="terminal-bloomberg-v1422";st.textContent=".bt-fig{margin:8px 0 10px}.bt-svg{display:block;width:100%;height:auto;max-height:260px;background:#0A0C10;border:1px solid #1E232E;border-radius:4px}"+".bt-est{fill:none;stroke:#D4A017;stroke-width:1.8}.bt-bh{fill:none;stroke:#94A3B8;stroke-width:1.4}.bt-grid{stroke:#1E232E;stroke-width:1}"+".bt-oos{fill:#D4A017;fill-opacity:.07}.bt-ax{fill:#94A3B8;font:500 10px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}.bt-oos-t{fill:#D4A017}"+".bt-leg{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:6px;color:#94A3B8;font-size:12px}.bt-k{display:inline-block;width:14px;height:2px;vertical-align:middle}.bt-k.est{background:#D4A017}.bt-k.bh{background:#94A3B8}"+'table[data-csv^="bt"] td,table[data-csv="mundo"] td{font-variant-numeric:tabular-nums}';doc.head.append(st)}function registra(){const api=T();if(!api||!api.FN||!api.EXT||!api.FN_TK)return false;if(api.EXT.BT?.v1422&&api.EXT.MUNDO?.v1422)return true;const fn=(k,v)=>Object.defineProperty(api.FN,k,{value:v,enumerable:true,writable:true,configurable:true});fn("MUNDO","Mundo: índices, futuros, moedas, juros de 10 anos e cripto (60 s)");api.EXT.MUNDO={v1422:true,vivo:true,load:async()=>{if(doc.hidden)return;await api.trFn("cot",MUNDO_Q,55e3);ligaRelogio()},body:()=>corpoMundo()};fn("BT","Backtest de médias contra comprar e segurar (ex.: BT NVDA SMA 50 200)");api.FN_TK.BT="Backtest de médias 50 × 200 contra comprar e segurar";api.EXT.BT={v1422:true,livre:false,load:async q=>{await carregaBT(q)},body:q=>corpoBT(q)};if(api.ALIAS){api.ALIAS.BACKTEST=api.ALIAS.BACKTEST||"BT";api.ALIAS.WORLD=api.ALIAS.WORLD||"MUNDO"}return true}g(()=>root.TraderUI.onRender("terminal-bloomberg-v1422",registra));let tentativas=0;(function espera(){if(registra()||++tentativas>120)return;setTimeout(espera,250)})();root.DiarioTerminalBloomberg=Object.freeze({VERSION:"v1422",media:media,leRegra:leRegra,metricas:metricas,backtest:backtest,junta:junta,historico:historico,registra:registra,MUNDO:MUNDO_Q,para:paraRelogio})})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
;
