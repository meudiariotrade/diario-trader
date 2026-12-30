/* v1816 — Placar do Jornal do Pregão na tela do Jornal (Mercado › Notícias › Jornal), logo abaixo do Plano do pregão.
 * Regras em src/shared/placar-jornal-v1816.js (DiarioPlacarJornal). Aqui: guardar no aparelho cada previsão que o
 * Jornal mostrou (uma vez por edição) e cada conferência (uma vez por pregão e contrato, nunca refeita), ler as velas
 * gravadas pelo Worker (/v1/placar-jornal, no máximo a cada 30 min, pelo DiarioNuvem) e desenhar o bloco.
 * O plano vem da função "mesa" que o Jornal já chama: nenhum pedido novo ao Supabase, nada no KV.
 * O dado é o mesmo para todo mundo (edição pública), então a memória é do aparelho, não da conta. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.DiarioPlacarJornalUI) root.DiarioPlacarJornalUI = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1816;
  const LS = 'diario-placar-jornal-v1816';
  const ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/placar-jornal';
  const MAX_PREV = 60, MAX_CONF = 600, LER_CADA = 30 * 60000;
  const PJ = () => w.DiarioPlacarJornal || (typeof require === 'function' ? require('../shared/placar-jornal-v1816.js') : null);
  const st = { d: null, velas: [], lidoEm: 0, busy: false, err: '', gravou: true, fonte: '' };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, c) => (typeof v === 'number' && isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '–');
  const sinal = (v, c) => (typeof v === 'number' && isFinite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), c) : '–');
  const dm = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? m[3] + '/' + m[2] : '–'; };
  const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const diaSem = (d) => DIAS[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + dm(d);
  const VIES = { alta: 'Alta', baixa: 'Baixa', neutro: 'Neutro' };

  function ler() {
    if (st.d) return st.d;
    let d = null;
    try { d = JSON.parse(w.localStorage?.getItem(LS) || 'null'); } catch (_) { d = null; }
    st.d = d && Array.isArray(d.prev) && Array.isArray(d.conf) ? d : { v: VERSAO, prev: [], conf: [] };
    return st.d;
  }
  function gravar() {
    const d = ler();
    // A previsão já conferida nos dois contratos (ou com mais de 20 dias) pode sair: a conferência guarda o que foi dito.
    if (d.prev.length > MAX_PREV) {
      const feitos = new Set(d.conf.map((r) => r.alvo + '|' + r.a));
      const limite = PJ().somaDias(PJ().brasilia(Date.now()).dia, -20);
      d.prev = d.prev.filter((p) => !(p.alvo < limite || PJ().ATIVOS.every((a) => feitos.has(p.alvo + '|' + a)))).slice(-MAX_PREV);
    }
    if (d.conf.length > MAX_CONF) d.conf = d.conf.slice(-MAX_CONF);
    st.gravou = false;
    try { if (w.localStorage) { w.localStorage.setItem(LS, JSON.stringify(d)); st.gravou = true; } } catch (_) { st.gravou = false; }
    return st.gravou;
  }

  /** Guarda a previsão de uma edição do Jornal do Pregão (JSON da função "mesa"). Uma vez por edição e horário. */
  function registrar(m, vistoEm = Date.now()) {
    const P = PJ(); if (!P || !m) return null;
    const p = P.normalizarPrevisao(m, vistoEm);
    if (!p) return null;
    const d = ler();
    const base = p.k.split('|')[0];
    // Mesma edição já guardada com o horário do servidor: não regrava (nem quando o aparelho a vê de novo).
    if (d.prev.some((x) => x.k === p.k || (p.registro_fonte === 'aparelho' && x.k.split('|')[0] === base))) return null;
    d.prev.push(p);
    gravar();
    conferir();
    return p;
  }

  /** Confere o que ainda não foi conferido. O resultado gravado não muda depois. */
  function conferir() {
    const P = PJ(); if (!P) return [];
    const d = ler();
    const novas = P.conferirNovos(d.prev, st.velas, d.conf);
    if (novas.length) { d.conf.push(...novas); gravar(); }
    return novas;
  }

  /** Velas gravadas pelo Worker. No máximo uma leitura a cada 30 min (a vela do dia sai uma vez, depois das 18h40). */
  async function carregar(forcar = false) {
    if (st.busy || (!forcar && Date.now() - st.lidoEm < LER_CADA) || typeof w.fetch !== 'function') return false;
    st.busy = true;
    try {
      const r = await w.fetch(ROTA, { credentials: 'omit' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !Array.isArray(j.velas)) throw new Error(j.erro || 'HTTP ' + r.status);
      st.velas = j.velas; st.fonte = String(j.fonte || ''); st.err = ''; st.lidoEm = Date.now();
      conferir();
    } catch (e) { st.err = 'Velas indisponíveis agora (' + String(e?.message || e).slice(0, 60) + ').'; st.lidoEm = Date.now(); }
    finally { st.busy = false; }
    repinta();
    return true;
  }

  function linhaTotais(pl, a) {
    const P = PJ(), c = P.CASAS[a], L = [];
    const per = pl.de ? `de ${dm(pl.de)} a ${dm(pl.ate)}` : '';
    if (pl.vies.n) L.push(`<span class="pjr-big">Viés: acertou <b>${pl.vies.acertos} de ${pl.vies.n}</b> pregões (${nf(pl.vies.pct, 1)}%)${per ? ', ' + per : ''}</span>`);
    else L.push('<span class="pjr-big">Viés de alta ou baixa: nenhum pregão conferido ainda.</span>');
    L.push(`<span class="pjr-rot ${pl.vies.rotulo.nivel}">${esc(pl.vies.rotulo.texto)}</span>`);
    if (pl.neutro.n) L.push(`<span>Viés neutro: dia lateral (até ${nf(pl.neutro.faixa_pct, 2)}% entre abertura e fechamento) em <b>${pl.neutro.acertos} de ${pl.neutro.n}</b>.</span>`);
    for (const [lado, nome] of [['alta', 'Gatilho de alta'], ['baixa', 'Gatilho de baixa']]) {
      const g = pl['gatilho_' + lado];
      if (!g.n) continue;
      L.push(`<span>${nome}: acionado em <b>${g.acionados} de ${g.n}</b>` + (g.acionados ? `; depois andou em média <b>${sinal(g.favor_medio, c)}</b> pts a favor até a ${lado === 'alta' ? 'máxima' : 'mínima'}; fechou a favor em <b>${g.fechou_a_favor} de ${g.acionados}</b>.` : '.') + '</span>');
    }
    if (pl.niveis.n) L.push(`<span>Níveis: R1 tocado em <b>${pl.niveis.r1} de ${pl.niveis.n}</b>; S1 em <b>${pl.niveis.s1} de ${pl.niveis.n}</b>; nenhum dos dois em ${pl.niveis.nenhum}.</span>`);
    return L.join('');
  }

  function celula(x, a) {
    const c = PJ().CASAS[a];
    if (x.estado === 'conferido') {
      const r = x.c, L = [];
      if (r.vies) L.push(`<span class="l">${VIES[r.vies.dito]} → <b class="${r.var_pct > 0 ? 'up' : r.var_pct < 0 ? 'dn' : ''}">${sinal(r.var_pct, 2)}%</b> ${r.vies.acertou ? '<b class="up">✓ acertou</b>' : '<b class="dn">✗ errou</b>'}</span>`);
      else L.push(`<span class="l">Sem viés · fez ${sinal(r.var_pct, 2)}%</span>`);
      if (r.niveis) L.push(`<span class="l mut">R1 ${r.niveis.r1 ? 'tocado' : 'não tocado'} · S1 ${r.niveis.s1 ? 'tocado' : 'não tocado'}</span>`);
      const g = [];
      if (r.gat_alta) g.push('▲ ' + esc(r.gat_alta.de) + ' ' + nf(r.gat_alta.nivel, c) + (r.gat_alta.acionado ? ` acionado, ${sinal(r.gat_alta.favor, c)} pts a favor` : ' não acionado'));
      if (r.gat_baixa) g.push('▼ ' + esc(r.gat_baixa.de) + ' ' + nf(r.gat_baixa.nivel, c) + (r.gat_baixa.acionado ? ` acionado, ${sinal(r.gat_baixa.favor, c)} pts a favor` : ' não acionado'));
      if (g.length) L.push(`<span class="l mut">${g.join(' · ')}</span>`);
      return L.join('');
    }
    const dito = x.p && x.p.vies ? VIES[x.p.vies] + ' · ' : '';
    if (x.estado === 'aguardando') return `<span class="l">${dito}aguardando o fechamento</span>`;
    if (x.estado === 'sem_vela') return `<span class="l">${dito}<span class="mut">sem vela do contrato: Conferir (não conta)</span></span>`;
    if (x.estado === 'depois_das_9') return '<span class="l mut">Previsão feita depois das 9h: não conta</span>';
    return '<span class="l mut">Sem previsão guardada neste aparelho</span>';
  }

  /** HTML do bloco "Placar". Sem dados, diz por quê; nunca estima. */
  function blocoHtml(agoraMs = Date.now()) {
    const P = PJ(); if (!P) return '';
    const d = ler();
    if (!st.lidoEm && !st.busy) setTimeout(() => { carregar(false); }, 0);
    const sem = P.semana(d.prev, d.conf, st.velas, agoraMs);
    const tot = P.ATIVOS.map((a) => {
      const pl = P.placar(d.conf, a);
      return `<article class="m562-card pjr-card"><h3>${a === 'win' ? 'Mini índice · WIN' : 'Mini dólar · WDO'}</h3><div class="pjr-tot">${pl.pregoes ? linhaTotais(pl, a) : '<span>Ainda sem pregão conferido. O placar começa no primeiro pregão com previsão feita antes das 9h e vela gravada depois do fechamento.</span>'}</div></article>`;
    }).join('');
    const linhas = sem.map((s) => `<tr><th scope="row">${esc(diaSem(s.dia))}</th>${s.ativos.map((x) => `<td>${celula(x, x.a)}</td>`).join('')}</tr>`).join('');
    const fonte = st.err ? `<span class="dn">${esc(st.err)}</span>` : st.lidoEm ? 'Velas: ' + esc(st.fonte || 'TradingView') + '.' : 'Lendo as velas…';
    return `<div class="pjr" data-pjr="${VERSAO}"><h2 class="m562-st" id="pjr-h">Placar do Jornal</h2>
<p class="m562-nota">O que o Jornal do Pregão disse antes das 9h × o que o WIN e o WDO fizeram. Conferência por código, sem IA.</p>
<div class="m562-grid2">${tot}</div>
<h3 class="m562-h">Semana</h3>
<div class="m562-tw"><table class="pjr-sem" data-tab-off="1"><thead><tr><th scope="col">Pregão</th><th scope="col">WIN</th><th scope="col">WDO</th></tr></thead><tbody>${linhas}</tbody></table></div>
<p class="m562-nota">${fonte}${st.gravou ? '' : ' <span class="dn">Não consegui guardar o placar neste aparelho (memória cheia).</span>'}</p>
<details class="pjr-regras"><summary>Como é conferido</summary><ul>
<li>Viés de alta acerta se o fechamento ficou acima da abertura; de baixa, abaixo. Neutro acerta se o dia andou até ${nf(P.FAIXA_NEUTRO_PCT, 2)}% entre abertura e fechamento (cerca de 300 pontos no WIN e 15 no WDO).</li>
<li>Gatilho: o nível citado no texto (R1, S1, pivô ou o número). Acionado se a máxima (alta) ou a mínima (baixa) passou dele; "a favor" vai do nível até a máxima ou a mínima do dia. Com vela diária não dá para saber a ordem dos movimentos dentro do dia.</li>
<li>Só conta a previsão registrada antes das 9h do pregão (horário em que a edição foi fechada no servidor). A edição da tarde e a do fim de semana valem para o pregão seguinte. Dia sem vela do contrato não conta.</li>
<li>"Acima do acaso" só com ${P.AMOSTRA_MIN} pregões ou mais e t ≥ ${P.T_MIN} contra 50%. Frequência passada não garante o próximo pregão.</li>
<li>O Bom Dia não entra: ele descreve o que move o mercado, sem viés nem nível para conferir.</li>
<li>As previsões ficam neste aparelho (só as edições que o app abriu); as velas (WIN1! e WDO1!, contrato contínuo) são gravadas uma vez no servidor depois do fechamento.</li>
</ul></details></div>`;
  }

  function repinta() {
    const el = typeof document !== 'undefined' ? document.getElementById('pjr816') : null;
    if (!el) return;
    const h = blocoHtml();
    if (el.__pjr !== h) { el.innerHTML = h; el.__pjr = h; } // só escreve se mudou (§10.1)
  }
  /** Seção pronta para a tela do Jornal (mesa-v562.js põe logo depois do Plano do pregão). */
  const secao = () => `<section class="m562-sec" id="pjr816" aria-labelledby="pjr-h">${blocoHtml()}</section>`;

  return Object.freeze({ VERSAO, LS, ROTA, registrar, conferir, carregar, blocoHtml, secao, repinta, estado: () => ({ ...st, d: ler() }), _reset: () => { st.d = null; st.velas = []; st.lidoEm = 0; st.err = ''; st.busy = false; }, _velas: (v) => { st.velas = v; st.lidoEm = Date.now(); } });
});
