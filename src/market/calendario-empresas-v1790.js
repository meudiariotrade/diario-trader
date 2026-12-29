/* v1790 — Calendário de empresas em Mercado › Agenda (pedido do dono, 29/12/2026, com o vídeo de referência):
 * mês em semanas de segunda a sexta, os logos das empresas em cada dia e "+N" quando não cabe; Semana e Dia em lista.
 * Usado pelos Proventos (DiarioProventos, v1695) e pelos Balanços (dados-publicos/balancos-calendario.json, v1790).
 * Tocar no logo abre a ficha do ativo (data-fa-abrir). Estado só no aparelho; um pedido por hora ao arquivo de balanços. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioCalendarioEmpresas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], MESC = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const dt = (s) => new Date(s + 'T12:00:00Z'), iso = (d) => d.toISOString().slice(0, 10), soma = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dow = (s) => dt(s).getUTCDay(), dm = (s) => +s.slice(8, 10) + ' ' + MESC[+s.slice(5, 7) - 1];
  /** Fim de semana vai para a segunda seguinte (o pagamento cai no próximo dia útil). */
  const util = (s) => (dow(s) === 6 ? soma(s, 2) : dow(s) === 0 ? soma(s, 1) : s);
  const segunda = (s) => soma(s, -((dow(s) + 6) % 7));
  const mesDe = (s) => s.slice(0, 7), mesMais = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return iso(d).slice(0, 7); };
  /** Semanas (segunda a sexta) que tocam o mês. Puro. */
  function semanas(mes) {
    const ini = segunda(mes + '-01'), fim = soma(mesMais(mes, 1) + '-01', -1), o = [];
    for (let s = ini; s <= fim; s = soma(s, 7)) o.push([0, 1, 2, 3, 4].map((i) => soma(s, i)));
    return o;
  }
  /** Eventos por dia útil: { 'AAAA-MM-DD': [ev…] }, na ordem recebida. ev = { tk, d, est?, tit?, det?, meu? }. Puro. */
  function porDia(ev) { const m = {}; for (const x of ev || []) if (x?.d && x.tk) (m[util(x.d)] ||= []).push(x); return m; }

  /* ---------- estado por calendário ---------- */
  const S = {}; const est = (id, hj) => (S[id] ||= { mes: mesDe(hj || hoje()), vista: 'mes', dia: '', auto: true });
  /** v1791: sem escolha da pessoa, abre no primeiro mês (deste até 4 à frente) com pelo menos 8 eventos daqui para a frente. Puro. */
  function mesInicial(ev, hj) { const c = {}; for (const x of ev || []) if (x?.d && x.d >= hj && !x.ja) c[x.d.slice(0, 7)] = (c[x.d.slice(0, 7)] || 0) + 1; for (let i = 0; i <= 4; i++) { const m = mesMais(mesDe(hj), i); if ((c[m] || 0) >= 8) return m; } return mesDe(hj); }
  const repintas = {};

  const logo = (tk, t) => w.DiarioLogos?.html?.(tk, t) || '<span class="ce-ini" aria-hidden="true">' + E(String(tk).slice(0, 2)) + '</span>';
  const titulo = (x) => x.tk + (x.tit ? ' · ' + x.tit : '') + (x.det ? ' · ' + x.det : '') + (x.est ? ' · estimativa' : '');
  function chip(x, t = 26, so) {
    return '<button type="button" class="ce-l' + (so ? ' so' : '') + '' + (x.est ? ' est' : '') + (x.meu ? ' meu' : '') + (x.ja ? ' ja' : '') + '" data-fa-abrir="' + E(x.tk) + '" title="' + E(titulo(x)) + '" aria-label="' + E(titulo(x)) + '">' + logo(x.tk, t) + (so ? '' : '<small>' + E(x.tk) + '</small>') + '</button>';
  }
  function barra(id, s, extra) {
    const [a, m] = s.mes.split('-');
    return '<div class="ce-top"><div class="ce-nav"><button type="button" data-ce-nav="' + id + ':-1" aria-label="Mês anterior">‹</button><b>' + MES[+m - 1] + ' de ' + a + '</b><button type="button" data-ce-nav="' + id + ':1" aria-label="Próximo mês">›</button><button type="button" data-ce-nav="' + id + ':0">Hoje</button></div>' +
      '<div class="ce-vistas" role="group" aria-label="Como mostrar">' + [['mes', 'Mês'], ['semana', 'Semana'], ['dia', 'Dia'], ['lista', 'Lista']].map(([k, t]) => '<button type="button" data-ce-vista="' + id + ':' + k + '" aria-pressed="' + (s.vista === k) + '" class="' + (s.vista === k ? 'on' : '') + '">' + t + '</button>').join('') + '</div>' + (extra || '') + '</div>';
  }
  function mesHtml(id, s, m, hj, lim) {
    const L = semanas(s.mes);
    return '<div class="ce-grade" role="table" aria-label="Calendário de ' + MES[+s.mes.slice(5, 7) - 1] + '"><div class="ce-cab" role="row"><span role="columnheader">Semana</span>' + ['seg', 'ter', 'qua', 'qui', 'sex'].map((d) => '<span role="columnheader">' + d + '</span>').join('') + '</div>' +
      L.map((sem) => { const n = sem.reduce((t, d) => t + (m[d]?.length || 0), 0), atual = sem.includes(hj);
        return '<div class="ce-sem' + (atual ? ' agora' : '') + (n ? '' : ' vazia') + '" role="row"><span class="ce-sl" role="rowheader"><b>' + (atual ? 'Esta semana' : dm(sem[0]) + ' – ' + dm(sem[4])) + '</b><small>' + (n ? n + (n === 1 ? ' evento' : ' eventos') : 'nada marcado') + '</small></span>' +
          sem.map((d) => { const ev = m[d] || [], fora = mesDe(d) !== s.mes;
            return '<div class="ce-d' + (d === hj ? ' hoje' : '') + (fora ? ' fora' : '') + (d < hj ? ' passou' : '') + (ev.length ? ' tem' : '') + '" role="cell"><button type="button" class="ce-n" data-ce-dia="' + id + ':' + d + '" aria-label="Ver ' + dm(d) + (ev.length ? ', ' + ev.length + ' eventos' : '') + '">' + +d.slice(8) + (ev.length > 1 ? '<small>' + ev.length + '</small>' : '') + '</button>' +
              (ev.length ? '<div class="ce-ls">' + ev.slice(0, lim).map((x) => chip(x, 24, true)).join('') + (ev.length > lim ? '<button type="button" class="ce-mais" data-ce-dia="' + id + ':' + d + '" aria-label="Ver os ' + ev.length + ' de ' + dm(d) + '">+' + (ev.length - lim) + '</button>' : '') + '</div>' : '') + '</div>'; }).join('') + '</div>'; }).join('') + '</div>';
  }
  function linhaHtml(x) { return '<div class="ce-li' + (x.est ? ' est' : '') + '">' + chip(x, 22) + '<span class="ce-tx"><b>' + E(x.nome || x.tk) + '</b><small>' + E([x.tit, x.det, x.est ? 'estimativa' : ''].filter(Boolean).join(' · ')) + '</small></span>' + (x.val ? '<span class="ce-v">' + x.val + '</span>' : '') + '</div>'; }
  function diasHtml(dias, m, hj) {
    const o = dias.filter((d) => m[d]?.length).map((d) => '<h4>' + (d === hj ? 'Hoje, ' : '') + SEM[dow(d)] + ', ' + dm(d) + '</h4>' + m[d].map(linhaHtml).join(''));
    return o.length ? o.join('') : '<p class="ap-mut ce-vazio">Nada marcado nesses dias.</p>';
  }
  /** Calendário completo. o = { id, eventos, lista (html da vista Lista), extra (botões a mais na barra), nota, limite }. */
  function html(o) {
    css(); const id = o.id, hj = o.hoje || hoje(), s = est(id, hj); if (s.auto) s.mes = mesInicial(o.eventos, hj); const m = porDia(o.eventos), lim = o.limite || (w.matchMedia?.('(max-width:899px)')?.matches ? 6 : 12);
    let corpo;
    if (s.vista === 'lista') corpo = o.lista || '';
    else if (s.vista === 'semana') { const ini = segunda(s.dia || (mesDe(hj) === s.mes ? hj : s.mes + '-01')); corpo = '<div class="ce-nav ce-nav2"><button type="button" data-ce-sem="' + id + ':-7" aria-label="Semana anterior">‹</button><b>' + dm(ini) + ' – ' + dm(soma(ini, 4)) + '</b><button type="button" data-ce-sem="' + id + ':7" aria-label="Próxima semana">›</button></div>' + diasHtml([0, 1, 2, 3, 4].map((i) => soma(ini, i)), m, hj); }
    else if (s.vista === 'dia') { const d = util(s.dia || hj); corpo = '<div class="ce-nav ce-nav2"><button type="button" data-ce-sem="' + id + ':-1" aria-label="Dia anterior">‹</button><b>' + SEM[dow(d)] + ', ' + dm(d) + '</b><button type="button" data-ce-sem="' + id + ':1" aria-label="Próximo dia">›</button></div>' + diasHtml([d], m, hj); }
    else corpo = mesHtml(id, s, m, hj, lim);
    const pulo = s.auto && s.vista === 'mes' && s.mes !== mesDe(hj) ? '<p class="ap-mut ce-pulo">Abri em ' + MES[+s.mes.slice(5, 7) - 1] + ', o próximo mês com bastante coisa marcada. Toque em Hoje para voltar.</p>' : '';
    return '<div class="ce90" data-ce90="' + E(id) + '">' + barra(id, s, o.extra) + pulo + corpo + (o.nota ? '<p class="ap-mut ce-nota">' + o.nota + '</p>' : '') + '</div>';
  }
  function clique(ev) {
    const b = ev.target?.closest?.('[data-ce-nav],[data-ce-vista],[data-ce-dia],[data-ce-sem]'); if (!b) return;
    const ds = b.dataset, [id, v] = (ds.ceNav || ds.ceVista || ds.ceDia || ds.ceSem).split(':'), s = est(id); s.auto = false; ev.preventDefault();
    if (ds.ceNav) { if (+v === 0) { s.mes = mesDe(hoje()); s.dia = ''; } else { s.mes = mesMais(s.mes, +v); s.dia = ''; } }
    else if (ds.ceVista) { s.vista = v; if (v !== 'mes' && !s.dia) s.dia = mesDe(hoje()) === s.mes ? hoje() : s.mes + '-01'; }
    else if (ds.ceDia) { s.dia = v; s.vista = 'dia'; }
    else if (ds.ceSem) { const base = util(s.dia || hoje()); s.dia = soma(s.vista === 'semana' ? segunda(base) : base, +v); if (s.vista === 'dia') s.dia = +v > 0 ? util(s.dia) : dow(s.dia) === 0 ? soma(s.dia, -2) : dow(s.dia) === 6 ? soma(s.dia, -1) : s.dia; s.mes = mesDe(s.dia); }
    try { repintas[id]?.(); } catch {}
    w.document?.querySelector?.('[data-ce90="' + id + '"] [aria-pressed="true"], [data-ce90="' + id + '"] .ce-nav b')?.focus?.({ preventScroll: true });
  }
  if (w?.document?.addEventListener) w.document.addEventListener('click', clique);

  /* ---------- Balanços ---------- */
  const URLS = ['./dados-publicos/balancos-calendario.json', 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/balancos-calendario.json'];
  const B = { d: null, em: 0, pedindo: null, erro: '', mercado: 'br', meus: false };
  function carregarBalancos() {
    if (w.DIARIO_DEMO || !w.fetch || B.pedindo || (B.em && Date.now() - B.em < (B.d ? 36e5 : 6e4))) return B.pedindo || Promise.resolve(B.d); B.em = Date.now();
    return (B.pedindo = (async () => { for (const u of URLS) try { const r = await w.fetch(u, { credentials: 'omit', cache: 'no-cache' }); if (r.ok) { const j = await r.json(); if (Array.isArray(j?.br)) { B.d = j; B.erro = ''; return; } } } catch {} B.erro = 'Não consegui ler o calendário de balanços agora.'; })().finally(() => { B.pedindo = null; repintaBal(); }).then(() => B.d));
  }
  const nomeDe = (tk, x) => { try { return w.DiarioAnalisesPlus?.rowsMap?.()?.get?.(tk)?.empresa || x.nome || tk; } catch { return x.nome || tk; } };
  const meu = (tk) => { try { const P = w.DiarioProventosHoje, l = P?.lancamentos?.() || []; return (P?.posicaoEm?.(l, tk, hoje()) || 0) > 0; } catch { return false; } };
  /** Eventos de balanço do arquivo: o próximo (data futura) e o último já divulgado. Puro. */
  function eventosBalanco(doc, mercado = 'br', { meus = false, ehMeu = meu, nome = nomeDe } = {}) {
    const o = []; for (const x of doc?.[mercado] || []) { const m = ehMeu(x.tk); if (meus && !m) continue; const n = nome(x.tk, x);
      if (x.prox) o.push({ tk: x.tk, d: x.prox, nome: n, tit: 'resultado', det: 'data a confirmar até o dia', meu: m, cap: x.cap || 0 });
      if (x.ult) o.push({ tk: x.tk, d: x.ult, nome: n, tit: 'resultado divulgado', ja: true, meu: m, cap: x.cap || 0 }); }
    return o.sort((a, b) => a.d.localeCompare(b.d) || (b.meu ? 1 : 0) - (a.meu ? 1 : 0) || b.cap - a.cap);
  }
  function balancos() {
    carregarBalancos();
    const cab = '<section class="ce-bal card" data-ce-bal="1"><div class="ce-h"><b>Calendário de balanços</b></div>';
    if (!B.d) return cab + '<p class="ap-mut" role="status">' + (w.DIARIO_DEMO ? 'Desligado na demonstração.' : B.erro || 'Lendo o calendário de balanços…') + '</p></section>';
    const ev = eventosBalanco(B.d, B.mercado, { meus: B.meus }), prox = ev.filter((x) => !x.ja && x.d >= hoje()).slice(0, 60);
    const extra = '<div class="ce-vistas" role="group" aria-label="Mercado">' + [['br', 'Brasil'], ['us', 'EUA']].map(([k, t]) => '<button type="button" data-ce-bmerc="' + k + '" aria-pressed="' + (B.mercado === k) + '" class="' + (B.mercado === k ? 'on' : '') + '">' + t + '</button>').join('') + '<button type="button" data-ce-bmeus="1" aria-pressed="' + B.meus + '" class="' + (B.meus ? 'on' : '') + '">Só os meus</button></div>';
    const lista = prox.length ? prox.map(linhaHtml).join('') : '<p class="ap-mut">Nenhum balanço com data nos próximos meses' + (B.meus ? ' para as ações da sua Carteira' : '') + '.</p>';
    return cab + html({ id: 'bal', eventos: ev, lista, extra, nota: 'Logo com borda: data marcada (pode mudar até o dia, a empresa confirma em comunicado). Logo apagado: já divulgou. ' + E(B.d.fonte || 'TradingView') + ', coleta de ' + new Date(B.d.gerado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + '.' }) + '</section>';
  }
  function repintaBal() { const d = w.document; d?.querySelectorAll?.('[data-ce-bal]').forEach((e) => { const t = d.createElement('div'); t.innerHTML = balancos(); const n = t.firstElementChild; if (n && n.outerHTML !== e.outerHTML) e.replaceWith(n); }); }
  repintas.bal = repintaBal;
  w.document?.addEventListener?.('click', (e) => { const b = e.target?.closest?.('[data-ce-bmerc],[data-ce-bmeus]'); if (!b) return; if (b.dataset.ceBmerc) B.mercado = b.dataset.ceBmerc; else B.meus = !B.meus; repintaBal(); });

  /* ---------- estilo ---------- */
  /* v1791: no estilo do vídeo de referência. Seletor forte e !important porque o estilo geral dos botões do app inchava os dias. */
  const R = 'html:root:root:root body #app#app .ce90', RB = R + ' button';
  const ESTILO = `${R}{min-width:0;color:var(--gf-tx)}
${RB}{-webkit-appearance:none!important;appearance:none!important;box-shadow:none!important;width:auto!important;max-width:none!important;height:auto!important;margin:0!important;font:inherit!important;text-transform:none!important;letter-spacing:0!important;-webkit-text-fill-color:currentColor!important}
${R} .ce-top{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;margin:4px 0 12px}
${R} .ce-nav{display:flex;align-items:center;gap:4px}${R} .ce-nav b{min-width:132px;text-align:center;font-size:16px;font-weight:700;text-transform:capitalize}${R} .ce-nav2{justify-content:center;margin:0 0 8px}
${R} .ce-nav button,${R} .ce-vistas button,html:root:root:root body #app#app .ce-bal .ce-vistas button{min-height:36px!important;min-width:36px!important;padding:0 12px!important;border:1px solid var(--gf-bd)!important;border-radius:999px!important;background:transparent!important;color:var(--gf-tx)!important;font-size:13px!important;cursor:pointer}
${R} .ce-vistas{display:inline-flex;flex-wrap:wrap;gap:2px;padding:2px;border:1px solid var(--gf-bd);border-radius:999px;background:var(--gf-l2)}
${R} .ce-vistas button{border-color:transparent!important}
${R} .ce-vistas button.on,html:root:root:root body #app#app .ce-bal .ce-vistas button.on{background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;-webkit-text-fill-color:var(--gf-ac-ink)!important;border-color:var(--gf-ac)!important}
${R} .ce-grade{display:grid;gap:6px;min-width:0}
${R} .ce-cab,${R} .ce-sem{display:grid;grid-template-columns:104px repeat(5,minmax(0,1fr));gap:6px}
${R} .ce-cab span{font-size:11px;color:var(--gf-tx2);padding:0 6px;text-transform:uppercase;letter-spacing:.04em}
${R} .ce-sem{padding:6px;border-radius:14px;background:var(--gf-l1);border:1px solid var(--gf-bd)}
${R} .ce-sem.agora{border-color:color-mix(in srgb,var(--gf-ac) 55%,var(--gf-bd))}
${R} .ce-sl{padding:6px}${R} .ce-sl b{display:block;font-size:13px;font-weight:700}${R} .ce-sl small{display:block;margin-top:2px;font-size:11px;color:var(--gf-tx2)}
${R} .ce-d{min-width:0;min-height:96px;padding:6px;border-radius:10px;background:var(--gf-l2);display:flex;flex-direction:column;gap:6px}
${R} .ce-sem.vazia .ce-d{min-height:40px}
${R} .ce-d.fora{opacity:.45}${R} .ce-d.passou:not(.hoje){background:color-mix(in srgb,var(--gf-l2) 60%,transparent)}
${R} .ce-d.hoje{box-shadow:inset 0 0 0 1px var(--gf-ac)}
${R} .ce-n{display:flex!important;align-items:baseline;gap:6px;min-height:24px!important;min-width:24px!important;padding:0 2px!important;border:0!important;background:transparent!important;color:var(--gf-tx2)!important;font-size:12px!important;font-weight:600!important;cursor:pointer;text-align:left}
${R} .ce-d.tem .ce-n{color:var(--gf-tx)!important}${R} .ce-n small{font-size:10px;color:var(--gf-tx2);font-weight:400}
${R} .ce-d.hoje .ce-n{color:var(--gf-ac)!important}
${R} .ce-ls{display:flex;flex-wrap:wrap;gap:4px;align-content:flex-start}
${R} .ce-l{position:relative;display:inline-flex!important;flex-direction:column;align-items:center;justify-content:center;min-width:32px!important;min-height:32px!important;padding:2px!important;border:1px solid transparent!important;border-radius:9px!important;background:transparent!important;color:var(--gf-tx)!important;cursor:pointer}
${R} .ce-l .dl-logo{border-radius:7px}
${R} .ce-l small{font-size:9px;line-height:1.1;color:var(--gf-tx2);max-width:44px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${R} .ce-l.meu{border-color:var(--gf-ac)!important}${R} .ce-l.est{border-style:dashed!important;border-color:var(--gf-tx2)!important}${R} .ce-l.ja .dl-logo{opacity:.5;filter:grayscale(.4)}
${R} .ce-mais{min-width:32px!important;min-height:32px!important;padding:0 6px!important;border:1px solid var(--gf-bd)!important;border-radius:9px!important;background:var(--gf-l1)!important;color:var(--gf-tx)!important;font-size:11px!important;cursor:pointer}
${R} .ce-ini{display:inline-flex;width:24px;height:24px;align-items:center;justify-content:center;border-radius:7px;background:var(--gf-l3);font-size:10px}
${R} h4{font-size:13px!important;margin:16px 0 4px!important;color:var(--gf-tx2)!important}
${R} .ce-li{display:flex;align-items:center;gap:12px;padding:6px 0;border-top:1px solid var(--gf-bd)}${R} .ce-li .ce-l{flex:0 0 auto}${R} .ce-tx{flex:1;min-width:0}${R} .ce-tx b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}${R} .ce-tx small{color:var(--gf-tx2);font-size:12px}
${R} .ce-v{text-align:right;font-variant-numeric:tabular-nums;font-family:var(--gf-mono,ui-monospace,monospace)}${R} .ce-v small{display:block;color:var(--gf-tx2);font-size:11px}
${R} .ce-nota{margin-top:12px;font-size:12px}${R} .ce-pulo{margin:0 0 8px;font-size:12px}
html:root:root:root body #app#app .ce-bal{min-width:0;padding:16px!important;border:1px solid var(--gf-bd)!important;border-radius:16px!important;background:var(--gf-l1)!important;color:var(--gf-tx);margin-bottom:12px}
html:root:root:root body #app#app .ce-bal .ce-h{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}html:root:root:root body #app#app .ce-bal .ce-h b{font-size:19px}
@media (max-width:899px){${R} .ce-cab{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}${R} .ce-cab span:first-child{display:none}${R} .ce-cab span{padding:0 2px;text-align:center}
${R} .ce-sem{grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;padding:4px;border-radius:12px}
${R} .ce-sl{grid-column:1/-1;display:flex;gap:8px;align-items:baseline;padding:2px 4px}
${R} .ce-sem.vazia{padding:2px 4px}${R} .ce-sem.vazia .ce-d{min-height:28px;padding:2px 4px}
${R} .ce-d{min-height:64px;padding:4px 2px;gap:2px;border-radius:8px}
${R} .ce-n{justify-content:center;font-size:11px!important;min-height:20px!important}
${R} .ce-ls{justify-content:center;gap:2px}
${R} .ce-l,${R} .ce-mais{min-width:28px!important;min-height:28px!important;padding:1px!important;border-radius:7px!important}
${R} .ce-l small{display:none}${R} .ce-nav b{min-width:112px;font-size:15px}${R} .ce-top{justify-content:center}}`;
  function css() { const d = w.document; if (!d?.head || d.getElementById('ce1790')) return; const s = d.createElement('style'); s.id = 'ce1790'; s.textContent = ESTILO; d.head.appendChild(s); }

  return Object.freeze({ html, mesInicial, balancos, carregarBalancos, eventosBalanco, semanas, porDia, util, segunda, registrar: (id, fn) => { repintas[id] = fn; }, _estado: S, _bal: B, versao: 1791 });
});
