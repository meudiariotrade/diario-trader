/* v1694 — Tela canônica do ciclo econômico em 6 estágios, em Tempo › Cadeia Macro. Contas em src/analysis/ciclo-pring-v1693.js;
 * dados em dados-publicos/ciclo-pring.json (diário). S&P, Ibovespa, Euro Stoxx e Treasury entram com o preço de agora.
 * Exibe escore relativo (não probabilidade calibrada), concordância, qualidade/defasagem dos dados e alternância PIB Nominal/PPP. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioCicloPringUI = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const M = () => w.DiarioCicloPring || (typeof require === 'function' ? require('../analysis/ciclo-pring-v1693.js') : null);
  const URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/ciclo-pring.json', './dados-publicos/ciclo-pring.json'];
  const REG = [['global', 'Global'], ['eua', 'EUA'], ['brasil', 'Brasil'], ['europa', 'Europa'], ['china', 'China']];
  const PPP_FALLBACK = { eua: 30.6, china: 40.7, europa: 23.2, brasil: 4.9 };
  const PIB_REF_FALLBACK = { nominal: 115.0, ppp: 198.0 };
  const S = { d: null, aba: 'global', pesoModo: 'nominal', em: 0, pedindo: null, erro: '' };
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const n = (v, c = 1) => (Number.isFinite(v) ? Number(v).toFixed(c).replace('.', ',') : '–');
  const pc = (v) => (Number.isFinite(v) ? Math.round(v * 100) + '%' : '–');
  const pct100 = (pesos) => { const P = M(); return P?.arredondar100 ? P.arredondar100(pesos) : (pesos || []).map((x) => Math.round((x || 0) * 100)); };
  const mes = (m) => (m ? m.slice(5, 7) + '/' + m.slice(0, 4) : '');
  const seta = (d) => (d > 0 ? '<i class="cp-up">▲ alta</i>' : d < 0 ? '<i class="cp-dn">▼ queda</i>' : '<i>● sem tendência</i>');
  const ESP = [['b', 'Títulos'], ['s', 'Ações'], ['c', 'Commodities']];
  function vivos(b) { const o = {}; for (const k of ['b', 's']) { const s = b?.tendencias?.[k]?.simbolo, q = s && w.DiarioMarcosVivo?.preco?.({ s }); if (q?.px > 0) o[k] = q.px; } return o; }
  function leituras(d = S.d) { const P = M(), o = {}; for (const k of Object.keys(d?.regioes || {})) o[k] = P.ler(d.regioes[k], vivos(d.regioes[k]), { refIso: d.gerado_em }); return o; }
  /** Curva canônica com o escore relativo de cada estágio (sempre soma 100%). */
  function curva(pcts, at, divergente) {
    const W = 720, H = 150, x0 = 10, lw = (W - 2 * x0) / 6, y = (t) => 78 + Math.sin(t * Math.PI * 2) * 48, pt = [];
    for (let i = 0; i <= 96; i++) pt.push((i ? 'L' : 'M') + (x0 + (i / 96) * (W - 2 * x0)).toFixed(1) + ' ' + y(i / 96).toFixed(1));
    const cx = x0 + lw * (at - 0.5), cy = y((at - 0.5) / 6), corPonto = divergente ? '#d97706' : 'var(--gf-ac)';
    return '<div class="cp-curva"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" data-gp-off="1" aria-label="Curva do ciclo. Predominante: Estágio ' + at + '"><rect x="' + (x0 + lw * (at - 1)) + '" y="4" width="' + lw + '" height="' + (H - 8) + '" rx="10" fill="var(--gf-l3)"/><path d="M' + x0 + ' 78H' + (W - x0) + '" stroke="var(--gf-bd)" stroke-width="1.5"/><path d="' + pt.join('') + '" fill="none" stroke="var(--gf-tx2)" stroke-width="2.5"/><circle cx="' + cx + '" cy="' + cy.toFixed(1) + '" r="8" fill="' + corPonto + '" stroke="var(--gf-l1)" stroke-width="3"/></svg><ol class="cp-est">' + M().ESTAGIOS.map((e, i) => '<li class="' + (e.n === at ? 'cp-sel' : '') + '"' + (e.n === at ? ' aria-current="true"' : '') + '><b>' + e.n + '</b><span>' + e.nome + '</span><em>' + (pcts[i] ?? 0) + '%</em></li>').join('') + '</ol></div>';
  }
  const palavra = (v, a, b, c) => (v > 0.2 ? a : v < -0.2 ? b : c);
  function chipsConfianca(l) {
    const cf = l?.confianca; if (!cf) return '';
    const corConc = cf.concordancia.rotulo === 'alta' ? 'cp-chip-ok' : cf.concordancia.rotulo === 'baixa' ? 'cp-chip-warn' : 'cp-chip-mid';
    const concTxt = cf.concordancia.rotulo === 'sem_vencedor_isolado' ? 'sem vencedor isolado' : cf.concordancia.rotulo;
    const corQual = cf.qualidade_dados.rotulo === 'limitada' ? 'cp-chip-warn' : cf.qualidade_dados.rotulo === 'parcial' ? 'cp-chip-mid' : '';
    const corRisco = cf.risco_transicao.rotulo === 'alto' ? 'cp-chip-warn' : cf.risco_transicao.rotulo === 'moderado' ? 'cp-chip-mid' : '';
    const def = cf.qualidade_dados.series_defasadas || [];
    return '<div class="cp-chips">'
      + '<span class="cp-chip ' + corConc + '">Concordância: <b>' + esc(concTxt) + '</b> (' + cf.concordancia.a_favor + '/' + cf.concordancia.de + ')</span>'
      + '<span class="cp-chip ' + corQual + '">Dados: <b>' + esc(cf.qualidade_dados.rotulo) + '</b> (atividade ' + esc(cf.qualidade_dados.atividade_completude) + ')</span>'
      + '<span class="cp-chip ' + corRisco + '">Risco de transição: <b>' + esc(cf.risco_transicao.rotulo) + '</b> (' + esc(cf.risco_transicao.gatilhos_ativos) + ' gatilhos)</span>'
      + '<span class="cp-chip">Método: <b>escore relativo</b> (não calibrado)</span>'
      + '</div>'
      + (cf.concordancia.insuficiente ? '<p class="cp-alerta cp-alerta-dado">ℹ Insuficiência de evidências: apenas ' + cf.concordancia.de + ' de 3 verificações disponível nesta coleta (não caracteriza divergência).</p>' : '')
      + (cf.concordancia.divergencia ? '<p class="cp-alerta">⚠ Divergência entre verificações: economia, política monetária e mercados não apontam o mesmo estágio. Trate o líder como compromisso intermediário, não como consenso.</p>' : '')
      + (def.length ? '<p class="cp-alerta cp-alerta-dado">⏱ Defasagem acima de 60 dias em ' + def.length + (def.length === 1 ? ' série: ' : ' séries: ') + def.map((x) => esc(x.nome) + ' (' + mes(x.mes) + ', ~' + x.dias + 'd)').join('; ') + '.</p>' : '');
  }
  function verificacoes(l, b) {
    const o = [], voto = (k) => (l.votos[k] ? '<span class="cp-voto' + (!l.votos[k].combina ? ' cp-div' : '') + '">' + (l.votos[k].combina ? '✓ Combina com o Estágio ' + l.estagio : '⚠ Diverge do Estágio ' + l.estagio + (l.votos[k].estagio ? ': sozinha, aponta o ' + l.votos[k].estagio : ' (sem vencedor claro)')) + '</span>' : ''), comp = (g) => (b.componentes || []).filter((c) => c.grupo === g), e = l.economia, m = l.monetario;
    const li = (c) => '<div><span>' + esc(c.nome) + ' <small>' + mes(c.mes) + '</small></span><b class="' + (c.z > 0.2 ? 'cp-up' : c.z < -0.2 ? 'cp-dn' : '') + '">' + (c.z > 0.2 ? 'acima' : c.z < -0.2 ? 'abaixo' : 'na média') + '</b></div>';
    o.push('<section><h4>1. Ciclo econômico</h4>' + (e ? '<p>Atividade <b>' + palavra(e.nivel, 'acima', 'abaixo', 'perto') + ' da tendência</b> e <b>' + palavra(e.dir, 'ganhando força', 'perdendo força', 'de lado') + '</b>. Antecedentes: ' + esc(e.antecedentes || 'sem leitura') + '.</p>' + voto('economia') + '<details' + ((w.DiarioTela?.largura?.() || 0) >= 900 ? ' open' : '') + '><summary>Ver os ' + (b.componentes || []).length + ' indicadores</summary><div class="cp-kv">' + comp('atividade').map(li).join('') + '</div><p class="cp-sub">Antecedentes</p><div class="cp-kv">' + comp('antecedente').map(li).join('') + '</div><p class="cp-nota">Contra a média dos 10 anos anteriores. ' + e.usados + ' de ' + e.total + ' indicadores de atividade com dado.' + (b?.dupla_contagem_removida ? ' Sem dupla contagem de bolsa/NFCI.' : '') + '</p></details>' : '<p class="cp-falta">Sem dados suficientes nesta coleta.</p>') + '</section>');
    o.push('<section><h4>2. Ciclo monetário</h4>' + (m ? '<p>Dinheiro <b>' + palavra(m.aperto, 'apertado', 'frouxo', 'neutro') + '</b> <small>(' + (m.aperto > 0 ? '+' : m.aperto < 0 ? '−' : '') + n(Math.abs(m.aperto), 2) + ', de −1 a +1)</small></p>' + voto('monetario') + '<div class="cp-kv">' + m.itens.map((x) => '<div><span>' + esc(x.nome) + '<small class="bl">' + esc(x.txt) + '</small></span><b>' + palavra(x.voto, 'aperta', 'alivia', 'neutro') + '</b></div>').join('') + '</div>' : '<p class="cp-falta">Sem dados suficientes nesta coleta.</p>') + '</section>');
    const perfil = l.perfil_commodities;
    o.push('<section><h4>3. Confirmação dos mercados</h4><p>Preço contra a média de 12 meses.' + (perfil ? ' <small>Perfil: ' + esc(String(perfil.papel || '').replace('_', ' ')) + '.</small>' : '') + '</p>' + voto('mercado') + '<div class="cp-kv">' + ESP.map(([k, r]) => { const t = l.tr[k]; return '<div><span>' + r + '<small class="bl">' + (t ? esc(t.nome) + (t.modo === 'taxa' ? ': juro ' + n(t.valor, 2) + '%, média ' + n(t.mm12, 2) + '%' : ', ' + (t.dist >= 0 ? '+' : '−') + n(Math.abs(t.dist)) + '% da média') + (t.vivo ? ', ao vivo' : ', ' + mes(t.mes)) : 'sem dado') + '</small></span><b>' + (t ? seta(t.dir) : '–') + '</b></div>'; }).join('') + '</div>' + (b?.fallback_acao ? '<p class="cp-nota">Fallback ativo: ' + esc(b.fallback_acao) + '.</p>' : '') + '</section>');
    const f = l.freq, g = l.gatilhos; o.push('<section><h4>4. Troca de estágio</h4>' + (f ? '<p>Nos ' + f.meses + ' meses em que <i>apenas os mercados</i> mostraram o Estágio ' + l.estagio + ' (' + f.episodios + ' períodos), 6 meses depois <b>' + pc(f.ficou) + '</b> seguiam nele e <b>' + pc(f.avancou) + '</b> estavam no Estágio ' + l.proximo + '.</p>' + (f.episodios < 8 ? '<p class="cp-nota">Amostra pequena (' + f.episodios + ' períodos): apenas referência histórica, sem validação estatística.</p>' : '') : '<p class="cp-falta">Sem histórico deste estágio nesta região.</p>') + (g.length ? '<p class="cp-sub">Sinais do Estágio ' + l.proximo + ': ' + g.filter((x) => x.virou).length + ' de ' + g.length + '</p><ul class="cp-sin">' + g.map((x) => '<li class="' + (x.virou ? 'cp-ok' : '') + '">' + (x.virou ? '✓ ' : '○ ') + esc(x.txt) + '</li>').join('') + '</ul>' : '') + '</section>');
    return '<div class="cp-4">' + o.join('') + '</div>';
  }
  /** Commodities uma a uma: o sinal que separa o Estágio 5 do 6. */
  function commodities(l) {
    if (!l?.length) return ''; const up = l.filter((x) => x.dist > 0).length;
    return '<section class="cp-com"><h4>Commodities contra a média de 12 meses</h4><p><b>' + up + ' de ' + l.length + '</b> acima da média. Referência global complementar ao S&P GSCI: no Estágio 5 costumam subir enquanto a economia perde força; no 6, caem junto.</p><div class="cp-g3">' + l.map((x) => '<div><span>' + esc(x.nome) + '</span><b class="' + (x.dist > 0 ? 'cp-up' : 'cp-dn') + '">' + (x.dist > 0 ? '▲ +' : '▼ −') + n(Math.abs(x.dist)) + '%</b></div>').join('') + '</div></section>';
  }
  /** Preço de agora na mesma fonte dos Marcos: o minério vem do contrato mensal da SGX, não do contrato que vence. */
  const comAgora = (l) => (l || []).map((x) => { const q = x.mm12 > 0 && w.DiarioMarcosVivo?.preco?.({ s: x.id }); return q?.px > 0 && Math.abs(q.px / x.valor - 1) < 0.35 ? { ...x, valor: q.px, dist: Math.log(q.px / x.mm12) * 100 } : x; });
  function html() {
    css(); carregar(); const P = M(), cab = '<div class="cp-top"><div><small class="cp-k">Ciclo econômico em 6 estágios (ideia de Martin Pring · v1698)</small>';
    if (!S.d) return '<section class="cp93" data-cp93="1">' + cab + '<h3>' + (w.DIARIO_DEMO ? 'Desligado na demonstração' : S.erro || 'Lendo o ciclo…') + '</h3></div></div></section>';
    const L = leituras();
    const modoPeso = S.pesoModo === 'ppp' ? 'ppp' : 'nominal';
    const tam = modoPeso === 'ppp' ? (S.d.tamanhos_ppp || PPP_FALLBACK) : (S.d.tamanhos || {});
    const pibMundial = modoPeso === 'ppp' ? (S.d.pib_mundial?.ppp || PIB_REF_FALLBACK.ppp) : (S.d.pib_mundial?.nominal || PIB_REF_FALLBACK.nominal);
    const g = P.consolidar(L, tam, { modoPeso, pibMundial });
    const reg = S.aba === 'global' && g ? 'global' : L[S.aba] ? S.aba : Object.keys(L).find((k) => L[k]) || 'global';
    const l = reg === 'global' ? g : L[reg], b = S.d.regioes[reg];
    if (!l) return '<section class="cp93" data-cp93="1">' + cab + '<h3>Sem dados suficientes nesta coleta</h3></div></div></section>';
    const e = P.ESTAGIOS[l.estagio - 1];
    const pcts = l.pct || pct100(l.pesos);
    const abas = '<div class="cp-abas" role="group" aria-label="Região">' + REG.filter(([k]) => k === 'global' ? g : L[k]).map(([k, r]) => '<button type="button" data-cp93-aba="' + k + '" class="' + (k === reg ? 'cp-sel' : '') + '" aria-pressed="' + (k === reg) + '">' + r + '</button>').join('') + '</div>';
    const selPeso = reg === 'global'
      ? '<div class="cp-peso" role="group" aria-label="Ponderação do PIB"><button type="button" data-cp93-peso="nominal" class="' + (modoPeso === 'nominal' ? 'cp-sel' : '') + '">PIB Nominal</button><button type="button" data-cp93-peso="ppp" class="' + (modoPeso === 'ppp' ? 'cp-sel' : '') + '">PIB PPP</button><span>Cobertura: ~' + n(g.cobertura_pib_pct, 1) + '% do PIB mundial (' + g.regioes.length + ' regiões)</span></div>'
      : '';
    const firme = reg === 'global'
      ? 'Média ponderada por PIB ' + (modoPeso === 'ppp' ? 'PPP (demanda real)' : 'nominal (fluxos financeiros)') + ' · escore relativo do líder: ' + pcts[l.estagio - 1] + '% (soma 100%)'
      : 'Escore relativo: <b>' + pcts[l.estagio - 1] + '%</b> · leitura <b>' + l.firmeza + '</b> (' + l.a_favor + ' de ' + l.de + ' verificações combinam). Em segundo: Estágio ' + l.segundo + ' (' + pcts[l.segundo - 1] + '%).';
    return '<section class="cp93" data-cp93="1">' + abas + cab
      + '<h3>Estágio ' + l.estagio + ': ' + e.nome + '</h3>'
      + '<p>' + e.resumo + '</p>'
      + '<p class="cp-firme">' + firme + '</p>'
      + selPeso
      + (reg !== 'global' ? chipsConfianca(l) : '')
      + '</div></div>'
      + curva(pcts, l.estagio, reg !== 'global' && !!l.divergencia)
      + (reg === 'global'
        ? '<div class="cp-reg">' + REG.slice(1).filter(([k]) => L[k]).map(([k, r]) => { const lk = L[k], pk = lk.pct || pct100(lk.pesos); return '<button type="button" data-cp93-aba="' + k + '"><span>' + r + (lk.divergencia ? ' <i class="cp-warn-dot" title="Verificações divergentes">⚠</i>' : '') + '</span><b>Estágio ' + lk.estagio + ' <small>' + pk[lk.estagio - 1] + '%</small></b><em>' + P.ESTAGIOS[lk.estagio - 1].nome + ' · ' + lk.a_favor + '/' + lk.de + '</em></button>'; }).join('') + '</div>' + commodities(comAgora(S.d.commodities))
        : verificacoes(l, b))
      + '<p class="cp-nota">Os percentuais são <b>escores relativos</b> do modelo (média geométrica temperada, arredondada para somar 100%), não probabilidades estatísticas calibradas. Coleta de ' + new Date(S.d.gerado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + (b?.anterior ? ' (região mantida da coleta anterior)' : '') + '. Fontes: FRED, Banco Central, Eurostat, BIS, Yahoo Finance e calendário do TradingView.</p></section>';
  }
  function repinta() { const d = w.document; d?.querySelectorAll('[data-cp93]').forEach((e) => { const t = d.createElement('div'); t.innerHTML = html(); if (t.innerHTML !== e.outerHTML) e.replaceWith(t.firstElementChild); }); }
  function carregar() {
    if (w.DIARIO_DEMO || !w.document || S.pedindo || (S.em && Date.now() - S.em < (S.d ? 36e5 : 6e4))) return S.pedindo || Promise.resolve(S.d); S.em = Date.now();
    return (S.pedindo = (async () => { for (const u of URLS) try { const r = await w.fetch(u, { credentials: 'omit' }); if (r.ok) { const j = await r.json(); if (j?.regioes) { S.d = j; return; } } } catch {} S.erro = 'Não consegui ler o ciclo agora'; })().finally(() => { S.pedindo = null; repinta(); }).then(() => S.d));
  }
  const E = 'html:root:root:root body #app#app .cp93';
  const ESTILO = `${E}{min-width:0;margin:12px 0 0!important;padding:16px!important;border:1px solid var(--gf-bd)!important;border-radius:var(--tm-raio,16px)!important;background:var(--gf-l1)!important;color:var(--gf-tx)}${E} h3{font-size:21px!important;line-height:1.25!important;margin:2px 0 4px!important}${E} h4{font-size:16px!important;margin:0 0 6px!important}${E} p{margin:0 0 6px!important;font-size:15px;line-height:1.5}${E} small,${E} .cp-firme,${E} .cp-nota,${E} .cp-voto,${E} .cp-falta{color:var(--gf-tx2)}${E} .cp-k,${E} .cp-nota,${E} .cp-voto{font-size:13.5px}${E} .cp-voto{display:block;margin-bottom:8px}${E} .cp-div{color:#b45309;font-weight:600}${E} .cp-nota{margin-top:12px!important}
${E} .cp-abas{display:flex;flex-wrap:wrap!important;overflow:visible!important;gap:8px;margin-bottom:14px}${E} button{font-family:inherit}${E} .cp-abas button{min-height:40px!important;padding:0 16px!important;border:1px solid var(--gf-bd)!important;border-radius:var(--tm-raio,10px)!important;background:none!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;font-size:15px!important;font-weight:600!important}${E} .cp-abas .cp-sel{background:var(--gf-ac)!important;border-color:var(--gf-ac)!important;color:var(--gf-ac-ink)!important}
${E} .cp-peso{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0 4px;font-size:13px;color:var(--gf-tx2)}${E} .cp-peso button{min-height:30px!important;padding:0 10px!important;border:1px solid var(--gf-bd)!important;border-radius:var(--tm-raio,8px)!important;background:none!important;color:var(--gf-tx)!important;font-size:12.5px!important;font-weight:600!important}${E} .cp-peso .cp-sel{background:var(--gf-l3)!important;border-color:var(--gf-ac)!important}
${E} .cp-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 6px}${E} .cp-chip{font-size:12.5px;padding:4px 9px;border-radius:var(--tm-raio,99px);border:1px solid var(--gf-bd);background:var(--gf-l2);color:var(--gf-tx2)}${E} .cp-chip-ok{border-color:rgba(16,185,129,.45);color:var(--gf-tx)}${E} .cp-chip-mid{border-color:rgba(148,163,184,.5)}${E} .cp-chip-warn{border-color:rgba(217,119,6,.55);background:rgba(217,119,6,.10);color:var(--gf-tx)}
${E} .cp-alerta{margin:6px 0!important;padding:8px 10px;border-radius:var(--tm-raio,8px);border:1px solid rgba(217,119,6,.45);background:rgba(217,119,6,.08);font-size:13px!important;line-height:1.4!important;color:var(--gf-tx)}${E} .cp-alerta-dado{border-color:rgba(148,163,184,.45);background:var(--gf-l2)}
${E} .cp-warn-dot{font-style:normal;color:#d97706;font-size:12px}
${E} .cp-curva{margin-top:10px;}${E} .cp-curva svg{display:block;width:100%;height:auto}${E} .cp-est{list-style:none;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));margin:0!important;padding:0 1.4%!important}${E} .cp-est li{display:grid;justify-items:center;text-align:center;gap:1px;padding:8px 2px;border-radius:var(--tm-raio,10px);font-size:13px;line-height:1.25;color:var(--gf-tx2)}${E} .cp-est b{font-size:16px}${E} .cp-est em{font-style:normal;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums}${E} .cp-est .cp-sel{color:var(--gf-tx);background:var(--gf-l3)}
${E} .cp-4{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:16px}${E} .cp-4>section{min-width:0;padding:14px!important;margin:0!important;border:1px solid var(--gf-bd);border-radius:var(--tm-raio,12px);background:var(--gf-l2)}${E} .cp-kv>div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-top:1px solid var(--gf-bd);font-size:14.5px}${E} .cp-kv span{min-width:0}${E} .cp-kv b{white-space:nowrap}${E} .bl{display:block;font-size:13px}${E} i{font-style:normal}${E} .cp-up{color:#10b981}${E} .cp-dn{color:#f87171}html:root:root:root[data-v427-tema="claro"] body #app#app .cp93 .cp-up{color:#047857}html:root:root:root[data-v427-tema="claro"] body #app#app .cp93 .cp-dn{color:#b91c1c}
${E} details{margin-top:4px}${E} summary{min-height:40px;display:flex;align-items:center;font-size:14.5px;font-weight:600;cursor:pointer}${E} .cp-sub{font-weight:700;margin-top:10px!important}${E} .cp-sin{list-style:none;margin:0!important;padding:0!important}${E} .cp-sin li{padding:4px 0;font-size:14.5px;color:var(--gf-tx2)}${E} .cp-sin .cp-ok{color:var(--gf-tx);font-weight:600}
${E} .cp-com{margin:16px 0 0!important;padding:14px!important;border:1px solid var(--gf-bd);border-radius:var(--tm-raio,12px);background:var(--gf-l2)}${E} .cp-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 24px}${E} .cp-g3>div{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--gf-bd);font-size:14.5px;font-variant-numeric:tabular-nums}${E} .cp-g3 b{white-space:nowrap}${E} .cp-reg{display:grid!important;overflow:visible!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:16px}${E} .cp-reg button{display:grid!important;gap:2px;width:100%!important;max-width:none!important;height:auto!important;margin:0!important;text-align:left!important;padding:12px 14px!important;border:1px solid var(--gf-bd)!important;border-radius:var(--tm-raio,12px)!important;background:var(--gf-l2)!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;font-weight:400!important;font-size:15px!important}${E} .cp-reg em{font-style:normal;font-size:14px;color:var(--gf-tx2)}${E} .cp-reg b{font-size:17px}
@media(min-width:901px){${E} .cp-4>section:first-child{grid-row:span 3}}@media(max-width:900px){${E} .cp-4{grid-template-columns:minmax(0,1fr)}${E} .cp-reg,${E} .cp-g3{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){${E} .cp-abas{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px!important}${E} .cp-abas button{padding:0 2px!important;font-size:14px!important;min-width:0!important;width:100%!important}${E} .cp-g3{gap:0 18px}${E} .cp-est li{font-size:12px;padding:8px 0;hyphens:auto}${E} .cp-est span{overflow-wrap:anywhere}}
`;
  function css() { const d = w.document; if (!d || d.getElementById('cp1693')) return; const s = d.createElement('style'); s.id = 'cp1693'; s.textContent = ESTILO; d.head.appendChild(s); }
  w.document?.addEventListener?.('click', (e) => {
    const ba = e.target.closest?.('[data-cp93-aba]');
    if (ba) { S.aba = ba.dataset.cp93Aba; repinta(); w.document.querySelector('.cp93 .cp-abas [data-cp93-aba="' + S.aba + '"]')?.focus({ preventScroll: true }); return; }
    const bp = e.target.closest?.('[data-cp93-peso]');
    if (bp) { S.pesoModo = bp.dataset.cp93Peso; repinta(); }
  });
  return Object.freeze({ html, carregar, repinta, leituras, _estado: S });
});
