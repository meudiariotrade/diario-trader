/* v1316 — Mercado › Agenda › "Saiu o dado": os mesmos alertas que vão para o Telegram, com o placar do Schwartz.
 * Fonte: Worker público /v1/dados-saiu (KV da Cloudflare; sem Supabase). Um pedido ao abrir a sub-aba (cache de
 * 2 min no aparelho); 👍/👎 manda um POST e atualiza só o contador. Sem timers. */
;(function (w) {
'use strict';
const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
const TTL = 120e3;
const BAND = { US: '🇺🇸', BR: '🇧🇷', EU: '🇪🇺', DE: '🇩🇪', CN: '🇨🇳', GB: '🇬🇧', JP: '🇯🇵' };
const NOME = { dolar: 'Dólar', dxy: 'DXY', us2y: 'Treasury 2 anos', us10y: 'Treasury 10 anos', ouro: 'Ouro', spx: 'S&P 500', nasdaq: 'Nasdaq 100', ibov: 'Ibovespa', btc: 'Bitcoin', usdjpy: 'USD/JPY', jp10y: 'JGB 10 anos', nikkei: 'Nikkei 225', eurusd: 'EUR/USD', stoxx: 'Euro Stoxx 50', gbpusd: 'GBP/USD', usdcny: 'USD/CNY', us30y: 'Treasury 30 anos', br10y: 'Juro BR 10 anos' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), c);
const hora = (iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const RE_MOEDA = /[$€£¥]|R\$|USD|BRL|EUR|GBP|JPY|CNY/i;
function val(v, r) {
  if (v == null) return '—';
  const u = String(r.un || '').trim(), escStr = String(r.escala || '').trim();
  if (u === '%') return nf(v, 2) + '%';
  if (RE_MOEDA.test(u) || (escStr && /^(?:B|M|T)$/i.test(escStr))) {
    const casas = Number.isInteger(v) && !escStr && !RE_MOEDA.test(u) ? 0 : 1;
    return nf(v, casas) + escStr + (u ? ' ' + u : '');
  }
  const c = Number.isInteger(v) ? 0 : (Math.abs(v) >= 10 ? 1 : 2);
  return nf(v, c) + escStr + (u ? ' ' + u : '');
}
function rotuloDesvioHtml(surpresa, z, n) {
  if (z == null || !Number.isFinite(Number(z))) return ` · <i>amostra insuficiente (${n})</i>`;
  const az = Math.abs(Number(z));
  if (az < 0.1) return ` (<span class="ds-num">0,0</span> desvio · em linha; ${n} divulgações)`;
  const dir = surpresa != null ? (surpresa < 0 ? 'abaixo' : 'acima') : (z < 0 ? 'abaixo' : 'acima');
  return ` (<span class="ds-num">${nf(az, 1)}</span> desvio${az >= 1.95 ? 's' : ''} ${dir}; ${n} divulgações)`;
}

/* v1317 — "Entenda o dado": tema da trilha de Economia (Central de Aprendizado) para cada tipo de indicador. */
/* v1625 (Frente 7) — Classificação de categoria macro, filtros de consulta e comparação de eventos semelhantes. */
function categoriaMacroDe(r) {
  const x = String((r?.orig || '') + ' ' + (r?.t || ''));
  if (/\bCPI\b|\bPCE\b|\bPPI\b|inflation|infla|IPCA|IGP/i.test(x)) return 'inflacao';
  if (/interest rate|fed|fomc|copom|selic|\bECB\b|\bBCE\b|\bBoE\b|\bBoJ\b|juros/i.test(x)) return 'juros';
  if (/payroll|nonfarm|unemploy|employment|jobless|desemprego|emprego|caged|jolts/i.test(x)) return 'emprego';
  if (/\bGDP\b|\bPIB\b|retail|varejo|industrial|\bPMI\b|ism|sales|vendas/i.test(x)) return 'atividade';
  return 'outros';
}

function filtrarItens(itens, filtros = {}) {
  const arr = Array.isArray(itens) ? itens : [];
  const pais = String(filtros.pais || '').trim().toUpperCase();
  const cat = String(filtros.categoria || '').trim().toLowerCase();
  const rel = String(filtros.relevancia || '').trim().toLowerCase();
  const busca = String(filtros.busca || '').trim().toLowerCase();
  return arr.filter((r) => {
    if (!r) return false;
    if (pais && pais !== 'TODOS' && String(r.p || '').toUpperCase() !== pais) return false;
    if (cat && cat !== 'todas' && categoriaMacroDe(r) !== cat) return false;
    if (rel && rel !== 'todas') {
      const cod = String(r.schwartz20?.alerta_inteligente?.codigo || (r.grande ? 'Critico' : 'Acompanhamento')).toLowerCase();
      if (cod !== rel) return false;
    }
    if (busca) {
      const alvo = `${r.t || ''} ${r.orig || ''} ${r.p || ''} ${r.per || ''}`.toLowerCase();
      if (!alvo.includes(busca)) return false;
    }
    return true;
  });
}

function compararEventosSemelhantes(alvo, itens = []) {
  if (!alvo) return [];
  const chaveOrig = String(alvo.orig || alvo.t || '').toLowerCase();
  return (Array.isArray(itens) ? itens : [])
    .filter((x) => x && x.id !== alvo.id && x.p === alvo.p && String(x.orig || x.t || '').toLowerCase() === chaveOrig)
    .slice(0, 4)
    .map((x) => ({
      id: x.id,
      em: x.em,
      per: x.per || '',
      atual: x.atual,
      proj: x.proj,
      surpresa: x.est?.surpresa ?? null,
      classificacao: x.schwartz20?.classificacao?.codigo || '',
    }));
}

function ressalvasHtml(r) {
  const gate = r?.schwartz20?.gate_editorial || r?.gate_editorial;
  const dets = Array.isArray(r?.schwartz20?.ressalvas_detalhadas) ? r.schwartz20.ressalvas_detalhadas : [];
  const vis = Array.isArray(gate?.ressalvas_visiveis) ? gate.ressalvas_visiveis : [];
  if (!dets.length && !vis.length) return '';
  const itensTxt = dets.length
    ? dets.slice(0, 3).map((d) => `<li><b>${esc(d.gravidade || 'Ressalva')}:</b> ${esc(d.motivo)} <span class="mut">Impacto: ${esc(d.impacto)} · Pendente: ${esc(d.confirmacao_pendente)}</span></li>`).join('')
    : vis.slice(0, 3).map((v) => `<li>${esc(v)}</li>`).join('');
  return `<div class="ds-ressalvas" role="note" aria-label="Ressalvas editoriais" style="margin:6px 0;padding:6px 8px;border:1px solid rgba(180,140,60,.45);border-radius:6px;font-size:12px"><b>⚠️ Ressalvas editoriais (${esc(gate?.status || 'COM RESSALVAS')}):</b><ul style="margin:4px 0 0 16px;padding:0">${itensTxt}</ul></div>`;
}

function acompanhamentoHtml(r) {
  const ac = r?.acompanhamento_operacional || r?.schwartz20?.acompanhamento_operacional;
  if (!ac?.horizontes) return '';
  const cols = ['D0', 'D1', 'D5', 'D20'].map((k) => {
    const h = ac.horizontes[k];
    if (!h) return '';
    const vTxt = h.variacao_ativo_principal != null ? sinal(h.variacao_ativo_principal) + '%' : (h.status === 'mercado_fechado' ? 'fechado' : 'aguardando');
    return `<span class="ds-tag">${esc(h.horizonte)}: ${esc(vTxt)}</span>`;
  }).filter(Boolean).join(' ');
  return cols ? `<p class="ds-l ds-acomp"><b>📈 Acompanhamento operacional:</b> ${cols}</p>` : '';
}

function temaDe(t) {
  const x = String(t || '');
  if (/interest rate|fed|fomc|copom|selic|\bECB\b|\bBCE\b|\bBoE\b|\bBoJ\b|juros/i.test(x)) return 'copom-fed';
  if (/payroll|nonfarm|unemploy|employment|jobless|desemprego|emprego|caged|\bGDP\b|\bPIB\b/i.test(x)) return 'pib-emprego';
  if (/\bCPI\b|\bPCE\b|\bPPI\b|inflation|infla|IPCA|IGP/i.test(x)) return 'inflacao';
  return 'indicadores';
}
/* v1317 — Markowitz: quais posições da SUA carteira o dado afeta (ligação temática do app) e o que o histórico
 * calculado pelo Worker diz do ativo mais ligado a elas. Tudo no aparelho; nada da carteira sai daqui. */
const GRUPO_ATIVO = { ACAO_BR: 'ibov', IDX_BR: 'ibov', FX_BR: 'dolar', ACAO_US: 'spx', NQ: 'spx', OURO: 'ouro' };
function posicoes() {
  try { return (typeof w.pfCalc === 'function' ? w.pfCalc().pos || [] : []).filter((p) => p && p.tk); } catch (e) { return []; }
}
function carteira(r, pos = posicoes(), AA = w.DiarioAgendaAtivos) {
  if (!AA || !pos.length) return null;
  const ev = { p: r.p, imp: 1, t: r.t };
  const rg = AA.regra(ev) || AA.regra({ ...ev, t: r.orig });
  if (!rg) return null;
  const total = pos.reduce((a, p) => a + (Number(p.v) > 0 ? Number(p.v) : 0), 0);
  const ligadas = pos.filter((p) => AA.grupos(p.tk).some((g) => rg.g.includes(g)));
  if (!ligadas.length) return null;
  const valor = ligadas.reduce((a, p) => a + (Number(p.v) > 0 ? Number(p.v) : 0), 0);
  const grupos = [...new Set(ligadas.flatMap((p) => AA.grupos(p.tk)).filter((g) => rg.g.includes(g)))];
  const ativos = [...new Set(grupos.map((g) => GRUPO_ATIVO[g]).filter(Boolean))];
  const hist = (r.hist?.ativos || []).filter((a) => ativos.includes(a.k));
  return { tema: rg.tema, tks: ligadas.map((p) => p.tk).slice(0, 6), n: ligadas.length, pct: total > 0 ? (valor / total) * 100 : null, hist };
}
function carteiraHtml(r) {
  const c = carteira(r);
  if (!c) return '';
  const h = c.hist.map((a) => `${esc(a.n)} subiu em <span class="ds-num">${a.sobe} de ${a.amostra}</span>, mediana <span class="ds-num">${a.pb ? sinal(a.mediana, 1) + ' pb' : sinal(a.mediana) + '%'}</span>`).join(' · ');
  return `<p class="ds-l ds-mk"><b>🧮 Markowitz · sua carteira:</b> ${esc(c.tks.join(', '))}${c.n > c.tks.length ? ` e mais ${c.n - c.tks.length}` : ''}${c.pct != null ? ` (<span class="ds-num">${nf(c.pct, 0)}%</span> do valor)` : ''} ligadas a ${esc(c.tema)}.${h ? ` Nas vezes parecidas: ${h}.` : ''} <span class="mut">Ligação por tema, calculada no seu aparelho; não é recomendação.</span></p>`;
}

let estado = { dados: null, em: 0, carregando: false, erro: '', votados: {} };
try { estado.votados = JSON.parse(w.localStorage?.getItem('diario-dados-saiu-votos') || '{}') || {}; } catch (e) { /* sem armazenamento */ }

/** Placar do conselheiro: acertos/total com amostra e início. */
// v1501: o placar mede do preço no momento da leitura até o fechamento; o antigo (variação do dia inteiro) aparece à parte.
function placarAntigoHtml(p) {
  const a = p?.schwartz_dia_inteiro;
  if (!a || !a.n) return '';
  return `<br><span class="mut">Placar antigo, medido pela variação do dia inteiro (não soma no atual): <span class="ds-num">${a.acertos} de ${a.n}</span>.</span>`;
}
function placarHtml(p) {
  const s = p?.schwartz;
  if (!s || !s.n) return `<p class="ds-placar"><b>Placar do Schwartz:</b> ainda sem leituras conferidas. Cada leitura traz uma direção, medida pelo código do preço no momento da leitura até o fechamento das 19h.${placarAntigoHtml(p)}</p>`;
  const pct = Math.round((s.acertos / s.n) * 100);
  const por = Object.entries(s.porEvento || {}).sort((a, b) => b[1].n - a[1].n).slice(0, 4)
    .map(([k, v]) => `${esc(k)} <span class="ds-num">${v.acertos}/${v.n}</span>`).join(' · ');
  return `<p class="ds-placar"><b>Placar do Schwartz:</b> acertou <span class="ds-num">${s.acertos} de ${s.n}</span> direções (<span class="ds-num">${pct}%</span>) desde ${esc(String(s.desde || '').split('-').reverse().join('/'))}${s.n < 20 ? ' · <i>amostra pequena</i>' : ''}${por ? `<br><span class="mut">Por dado: ${por}</span>` : ''}${s.medida === 'desde_previsao' ? '<br><span class="mut">Medido do preço no momento da leitura até o fechamento.</span>' : ''}${placarAntigoHtml(p)}</p>`;
}


/* v1417 — Identidade visual com setas (zero bolinhas coloridas) e cálculo de direção quando schwartz20 não vem pré-calculado. */
function direcaoVisualCard(r) {
  const dv = r?.schwartz20?.direcao_visual || r?.schwartz20?.mudanca_economica?.direcao_visual;
  if (dv && dv.simbolo && dv.rotulo) return dv;
  const atual = r?.atual != null ? Number(r.atual) : null;
  const proj = r?.proj != null ? Number(r.proj) : null;
  const ant = r?.ant != null ? Number(r.ant) : null;
  if (atual != null && proj != null && Number.isFinite(atual) && Number.isFinite(proj)) {
    const diff = atual - proj;
    if (Math.abs(diff) < 1e-6) return { simbolo: '=', rotulo: 'EM LINHA', base: 'consenso' };
    return diff > 0
      ? { simbolo: '↑', rotulo: 'ACIMA DO ESPERADO', base: 'consenso' }
      : { simbolo: '↓', rotulo: 'ABAIXO DO ESPERADO', base: 'consenso' };
  }
  if (atual != null && ant != null && Number.isFinite(atual) && Number.isFinite(ant)) {
    const diff = atual - ant;
    if (Math.abs(diff) < 1e-6) return { simbolo: '→', rotulo: 'ESTABILIDADE EM RELAÇÃO AO ANTERIOR', base: 'anterior' };
    return diff > 0
      ? { simbolo: '↗', rotulo: 'AUMENTO EM RELAÇÃO AO ANTERIOR', base: 'anterior' }
      : { simbolo: '↘', rotulo: 'REDUÇÃO EM RELAÇÃO AO ANTERIOR', base: 'anterior' };
  }
  return { simbolo: '→', rotulo: 'SEM REFERÊNCIA COMPARATIVA', base: 'nenhuma' };
}

/* v1417 — Painel de Auditoria e Explicação do Schwartz 2.0 + Munger (dentro do card existente). */
function auditoriaHtml(r) {
  const s20 = r && r.schwartz20;
  if (!s20 || typeof s20 !== 'object') return '';
  const mud = s20.mudanca_economica;
  const cls = s20.classificacao;
  const conf = s20.confianca;
  const munger = s20.munger;
  const e4 = s20.estrutura_4;
  const e10 = s20.estrutura_10;
  const aud = s20.auditoria;
  const rel = s20.eventos_relacionados;
  const exibirReacao = Boolean(cls?.exibir_reacao ?? ((cls?.cobertura?.validos ?? (r.reacao || []).length) >= 2));

  const resumo = [];
  if (mud?.mudanca_efetiva?.resumo) {
    resumo.push(`<p class="ds-l"><b>Mudança econômica:</b> ${esc(mud.mudanca_efetiva.resumo)}</p>`);
  }
  if (rel?.consolidado && rel.resumo_relacao) {
    resumo.push(`<p class="ds-l"><b>Eventos relacionados:</b> ${esc(rel.resumo_relacao)}</p>`);
  }
  // Regra 4: Exibir classificação da reação SOMENTE quando houver cotações suficientes (validos >= 2)
  if (exibirReacao && cls?.codigo) {
    const confReac = conf?.dimensoes?.reacao_mercado;
    const compNomes = (cls.ativos_compativeis || []).map((a) => a.n).join(', ');
    const contNomes = (cls.ativos_contrarios || []).map((a) => a.n).join(', ');
    resumo.push(`<p class="ds-l"><b>Reação do mercado:</b> <span class="ds-tag">${esc(cls.categoria_v2 || cls.codigo)}</span> · <b>Leitura dos ativos:</b> <span class="ds-tag">${esc(cls.veredito_ativos || 'INCONCLUSIVO')}</span>${confReac ? ` · <b>Confiança na reação:</b> ${esc(confReac.nivel)} (<span class="ds-num">${confReac.score}</span>/100)` : ''}${compNomes ? `<br><span class="mut">Compatíveis: ${esc(compNomes)}</span>` : ''}${contNomes ? `<br><span class="mut">Contrários: ${esc(contNomes)}</span>` : ''}</p>`);
  }
  // Regra 10: Confiança separada em dimensões
  if (conf?.dimensoes) {
    const d = conf.dimensoes;
    const pDim = [
      `Dados: <b>${esc(d.dados?.nivel || '—')}</b>`,
      `Interpretação: <b>${esc(d.interpretacao_economica?.nivel || '—')}</b>`,
    ];
    if (exibirReacao && d.reacao_mercado?.disponivel) {
      pDim.push(`Reação: <b>${esc(d.reacao_mercado.nivel)}</b>`);
    }
    resumo.push(`<p class="ds-l"><b>Confiança:</b> ${pDim.join(' · ')}</p>`);
  } else if (conf?.nivel) {
    resumo.push(`<p class="ds-l"><b>Confiança:</b> ${esc(conf.nivel)} (<span class="ds-num">${conf.score ?? 0}</span>/100)</p>`);
  }

  const riscosMunger = Array.isArray(munger?.riscos_concretos) ? munger.riscos_concretos : [];
  if ((riscosMunger.length || munger?.premissa_mais_fragil) && !(r.leitura?.risco)) {
    resumo.push(`<p class="ds-l"><b>⚖️ Munger — O que pode dar errado:</b> ${esc(riscosMunger[0] || munger.premissa_mais_fragil)}</p>`);
  }

  const blocos = [];
  if (e4) {
    const nomes4 = [
      ['FATO', e4.fato],
      ['INTERPRETAÇÃO', e4.interpretacao],
      ...(exibirReacao && e4.reacao_mercado ? [['REAÇÃO DO MERCADO', e4.reacao_mercado]] : []),
      ['CONCLUSÃO', e4.conclusao],
    ];
    blocos.push('<div class="ds-audit-sec"><b>🧠 Schwartz — Análise Macroeconômica</b>' + nomes4.filter(([, v]) => v).map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('') + '</div>');
  }
  if (e10) {
    const nomes = [
      ['1. Fato', e10.fato], ['2. Surpresa', e10.surpresa], ['3. Mudança econômica', e10.mudanca_economica],
      ['4. Interpretação', e10.interpretacao], ...(exibirReacao ? [['5. Impacto nos mercados', e10.impacto_mercados]] : []),
      ['6. Cenários', e10.cenarios], ['7. Confirmação', e10.confirmacao], ['8. Invalidação', e10.invalidacao],
      ['9. Conclusão', e10.conclusao], ['10. Acompanhamento', e10.acompanhamento]
    ];
    blocos.push('<div class="ds-audit-sec"><b>📋 Schwartz — Detalhamento completo</b>' + nomes.filter(([, v]) => v).map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('') + '</div>');
  }
  if (munger) {
    blocos.push(`<div class="ds-audit-sec"><b>⚖️ Munger — Contraponto Crítico</b>
      ${riscosMunger.length ? riscosMunger.map((rk) => `<p>• ${esc(rk)}</p>`).join('') : ''}
      ${munger.premissa_mais_fragil ? `<p><b>Premissa mais frágil:</b> ${esc(munger.premissa_mais_fragil)}</p>` : ''}
      ${munger.erro_possivel ? `<p><b>O que pode estar errado:</b> ${esc(munger.erro_possivel)}</p>` : ''}
      ${munger.informacao_faltante ? `<p><b>Informação faltante:</b> ${esc(munger.informacao_faltante)}</p>` : ''}
      ${munger.explicacao_alternativa ? `<p><b>Explicação alternativa:</b> ${esc(munger.explicacao_alternativa)}</p>` : ''}
      ${munger.risco_causalidade ? `<p><b>Correlação vs. causalidade:</b> ${esc(munger.risco_causalidade)}</p>` : ''}
    </div>`);
  }
  if (aud) {
    const t = aud.temporal || {};
    const f = aud.fontes?.principal;
    const cob = aud.regras_classificacao?.cobertura;
    const revs = (aud.revisoes || []).map((rv) => rv.resumo).filter(Boolean).join(' ');
    const lims = (aud.limitacoes || []).join(' · ');
    const vals = (aud.validacoes_executadas || []).join(' · ');
    blocos.push(`<div class="ds-audit-sec"><b>🔎 Trilha de auditoria</b>
      <p><b>Divulgação (BRT):</b> ${esc(t.horario_brasilia || '—')}${t.periodo_referencia ? ` · <b>Ref.:</b> ${esc(t.periodo_referencia)}` : ''}${t.vigencia_diferente_da_divulgacao ? ` · <b>Vigência (BRT):</b> ${esc(t.horario_vigencia_brasilia)}` : ''}</p>
      <p><b>Fonte:</b> ${esc(f?.nome || t.fonte_original || '—')}${f?.nivel ? ` (nível ${f.nivel} — ${esc(f.rotulo || '')})` : ''}</p>
      ${revs ? `<p><b>Revisões:</b> ${esc(revs)}</p>` : ''}
      ${exibirReacao && cob ? `<p><b>Cobertura da amostra:</b> consultados ${cob.consultados} · válidos ${cob.validos} · compatíveis ${cob.compativeis} · contrários ${cob.contrarios}</p>` : ''}
      ${vals ? `<p><b>Validações:</b> ${esc(vals)}</p>` : ''}
      ${lims ? `<p><b>Limitações:</b> ${esc(lims)}</p>` : ''}
      ${aud.gate_editorial?.status ? `<p><b>Gate editorial:</b> ${esc(aud.gate_editorial.status)}${aud.estado_publicacao ? ` · <b>Publicação:</b> ${esc(aud.estado_publicacao)}` : ''}</p>` : ''}
      ${Array.isArray(aud.gate_editorial?.ressalvas_visiveis) && aud.gate_editorial.ressalvas_visiveis.length ? `<p><b>Ressalvas visíveis:</b> ${esc(aud.gate_editorial.ressalvas_visiveis.join(' · '))}</p>` : ''}
    </div>`);
  }
  const sint = s20.integracao_schwartz_munger;
  if (sint && sint.sintese_editorial_final) {
    blocos.push(`<div class="ds-audit-sec"><b>🤝 Síntese Schwartz + Munger</b>
      <p>${esc(sint.sintese_editorial_final)}</p>
      ${Array.isArray(sint.pontos_concordancia) && sint.pontos_concordancia.length ? `<p><b>Concordâncias:</b> ${esc(sint.pontos_concordancia.join(' · '))}</p>` : ''}
      ${Array.isArray(sint.fragilidades_apontadas_munger) && sint.fragilidades_apontadas_munger.length ? `<p><b>Fragilidades (Munger):</b> ${esc(sint.fragilidades_apontadas_munger.join(' · '))}</p>` : ''}
      ${Array.isArray(sint.o_que_nao_pode_ser_concluido) && sint.o_que_nao_pode_ser_concluido.length ? `<p><b>Não concluível:</b> ${esc(sint.o_que_nao_pode_ser_concluido.join(' · '))}</p>` : ''}
    </div>`);
  }

  return resumo.join('') + (blocos.length
    ? `<details class="ds-audit" style="margin:6px 0;padding:6px 8px;border:1px solid rgba(180,150,90,.28);border-radius:8px;font-size:12px"><summary style="cursor:pointer;font-weight:600">🔍 Auditoria Schwartz 2.0 (fontes, análise e Munger)</summary><div style="margin-top:6px;display:grid;gap:6px">${blocos.join('')}</div></details>`
    : '');
}

function itemHtml(r) {
  const e = r.est || {};
  const dv = direcaoVisualCard(r);
  const s20 = r.schwartz20;
  const cls = s20?.classificacao;
  const exibirReacao = Boolean(cls?.exibir_reacao ?? ((r.reacao || []).length >= 2));
  const rev = s20?.mudanca_economica?.revisao;
  const casasSurp = r.un === '%' ? 2 : (RE_MOEDA.test(String(r.un || '')) || /^(?:B|M|T)$/i.test(String(r.escala || '')) ? 1 : (Number.isInteger(e.surpresa) || Math.abs(e.surpresa) >= 100 ? 0 : 2));
  const surp = e.surpresa != null
    ? `<b>${esc(dv.simbolo)} ${esc(dv.rotulo)}</b> · Surpresa <span class="ds-num">${sinal(e.surpresa, casasSurp)}${r.un === '%' ? ' p.p.' : esc(r.escala || '')}</span>${rotuloDesvioHtml(e.surpresa, e.z, e.n)}`
    : `<b>${esc(dv.simbolo)} ${esc(dv.rotulo)}</b> · <i>Sem consenso publicado. Comparação realizada somente com o período anterior.</i>`;
  const reac = exibirReacao
    ? (r.reacao || []).map((x) => `${esc(x.n)} <span class="ds-num">${x.pb ? sinal(x.v, 1) + ' pb' : sinal(x.v) + '%'}</span>`).join(' · ')
    : '';
  const hist = (r.hist?.ativos || []).slice(0, 3).map((a) => `${esc(a.n)}: subiu ${a.sobe}/${a.amostra}, mediana <span class="ds-num">${a.pb ? sinal(a.mediana, 1) + ' pb' : sinal(a.mediana) + '%'}</span>`).join(' · ');
  const le = r.leitura;
  const e4 = s20?.estrutura_4;
  const res = r.resultado && r.resultado.d1 == null ? esc(r.resultado.nota || 'não conferida') : r.resultado ? (r.resultado.acerto == null ? 'neutro (variação desprezível)' : r.resultado.acerto ? '↑ acertou' : '↓ errou') + ` · ${esc(NOME[le?.direcao?.ativo] || '')} <span class="ds-num">${sinal(r.resultado.d1)}%</span> ${r.resultado.medida === 'desde_previsao' ? 'desde a leitura' : 'no dia (medida pelo dia inteiro)'}` : le?.direcao ? 'confere às 19h' : '';
  const votado = estado.votados[r.id];
  return `<article class="ds-item" aria-label="${esc(r.t)}">
  <header class="ds-hd"><span class="ds-pais" aria-hidden="true">${BAND[r.p] || '🌐'}</span><b>${esc(r.t)}</b>${r.per ? ` <span class="mut">· ${esc(r.per)}</span>` : ''}${s20?.alerta_inteligente?.rotulo ? ` <span class="ds-tag" data-ds-relevancia="${esc(s20.alerta_inteligente.codigo)}">${esc(s20.alerta_inteligente.rotulo)}</span>` : ''}<time class="mut ds-num">${esc(hora(r.em))}</time></header>
  <div class="ds-nums" role="group" aria-label="Atual, previsão e anterior">
    <div><small>Atual</small><b class="ds-num">${esc(val(r.atual, r))}</b></div>
    <div><small>Previsão</small><b class="ds-num">${r.proj != null ? esc(val(r.proj, r)) : 'Não disponível'}</b></div>
    <div><small>Anterior</small><b class="ds-num">${esc(val(r.ant, r))}</b>${rev?.houve ? ` <small class="mut">(rev. de ${esc(val(rev.anterior_original, r))})</small>` : ''}</div>
  </div>
  <p class="ds-l">${surp}</p>
  ${reac ? `<p class="ds-l"><b>Reação do mercado</b> (antes × depois): ${reac}</p>` : ''}
  ${hist ? `<p class="ds-l"><b>Histórico</b> (${r.hist.n} vezes no mesmo sentido): ${hist}${r.hist.n < 10 ? ' · <i>amostra pequena, não é garantia</i>' : ''}</p>` : ''}
  ${le?.texto ? `<div class="ds-ia"><p class="ds-ia-h">🧠 Schwartz <span class="ds-tag">gerado por IA</span></p>
    ${e4?.fato ? `<p><b>FATO:</b> ${esc(e4.fato)}</p>` : ''}
    <p>${e4?.interpretacao ? `<b>INTERPRETAÇÃO:</b> ${esc(e4.interpretacao)}` : esc(le.texto)}</p>
    ${exibirReacao && e4?.reacao_mercado ? `<p><b>REAÇÃO DO MERCADO:</b> ${esc(e4.reacao_mercado)}</p>` : ''}
    ${e4?.conclusao ? `<p><b>CONCLUSÃO:</b> ${esc(e4.conclusao)}</p>` : ''}
    ${le.risco ? `<p><b>Munger — O que pode dar errado:</b> ${esc(le.risco)}</p>` : ''}
    ${le.direcao ? `<p class="mut">Direção para o dia: ${esc(NOME[le.direcao.ativo] || le.direcao.ativo)} ${le.direcao.sentido === 'sobe' ? '↑ sobe' : '↓ cai'}${res ? ' · ' + res : ''}</p>` : ''}
    <div class="ds-voto" role="group" aria-label="Esta leitura ajudou?"><span class="mut">Ajudou?</span>
      <button type="button" class="ds-vb" data-ds-voto="${esc(r.id)}|1" aria-pressed="${votado === 1}" ${votado ? 'disabled' : ''} aria-label="Ajudou">👍 Sim <span class="ds-num">${r.votos?.up || 0}</span></button>
      <button type="button" class="ds-vb" data-ds-voto="${esc(r.id)}|-1" aria-pressed="${votado === -1}" ${votado ? 'disabled' : ''} aria-label="Não ajudou">👎 Não <span class="ds-num">${r.votos?.down || 0}</span></button>
    </div></div>` : ''}
  ${ressalvasHtml(r)}
  ${acompanhamentoHtml(r)}
  ${auditoriaHtml(r)}
  ${carteiraHtml(r)}
  <div class="ds-acoes" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
    <button type="button" class="ds-entenda" data-ds-entenda="${esc(temaDe(r.orig + ' ' + r.t))}">📘 Entenda o dado</button>
    ${s20?.roteiro_radio?.texto_falado ? `<button type="button" class="ds-radio" data-ds-radio="${esc(r.id)}" aria-label="Ouvir boletim na Rádio do Pregão">🎙️ Boletim na Rádio</button>` : ''}
  </div>
</article>`;
}

/** HTML da sub-aba. */
function html(d = estado.dados, filtros = estado.filtros || {}) {
  if (!d) return `<section class="ds1316 card" aria-busy="${estado.carregando}"><p class="mut">${estado.erro ? esc(estado.erro) : 'Carregando os dados que saíram…'}</p></section>`;
  const baseItens = d.itens || [];
  const filtrados = filtrarItens(baseItens, filtros);
  const itens = filtrados.slice(0, 20);
  const f = filtros || {};
  const barraFiltros = baseItens.length ? `<div class="ds-filtros" role="search" aria-label="Filtrar indicadores" style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">
    <select data-ds-filtro="pais" aria-label="Filtrar por país" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit">
      <option value="TODOS"${!f.pais || f.pais === 'TODOS' ? ' selected' : ''}>Todos os países</option>
      ${['US', 'BR', 'EU', 'DE', 'CN', 'GB', 'JP'].map((c) => `<option value="${c}"${f.pais === c ? ' selected' : ''}>${BAND[c]} ${c}</option>`).join('')}
    </select>
    <select data-ds-filtro="categoria" aria-label="Filtrar por categoria" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit">
      <option value="todas"${!f.categoria || f.categoria === 'todas' ? ' selected' : ''}>Todas as categorias</option>
      <option value="inflacao"${f.categoria === 'inflacao' ? ' selected' : ''}>Inflação</option>
      <option value="juros"${f.categoria === 'juros' ? ' selected' : ''}>Juros / BC</option>
      <option value="emprego"${f.categoria === 'emprego' ? ' selected' : ''}>Emprego</option>
      <option value="atividade"${f.categoria === 'atividade' ? ' selected' : ''}>Atividade / PIB</option>
    </select>
    <select data-ds-filtro="relevancia" aria-label="Filtrar por relevância" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit">
      <option value="todas"${!f.relevancia || f.relevancia === 'todas' ? ' selected' : ''}>Todas as relevâncias</option>
      <option value="critico"${f.relevancia === 'critico' ? ' selected' : ''}>Crítico</option>
      <option value="relevante"${f.relevancia === 'relevante' ? ' selected' : ''}>Relevante</option>
      <option value="acompanhamento"${f.relevancia === 'acompanhamento' ? ' selected' : ''}>Acompanhamento</option>
    </select>
    <input type="search" data-ds-filtro="busca" value="${esc(f.busca || '')}" placeholder="Buscar indicador…" aria-label="Buscar indicador" style="flex:1;min-width:140px;padding:4px 8px;border-radius:6px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit" />
  </div>` : '';
  // v1647: mesmo cartão (L1) e mesmo cabeçalho das outras telas do app; no PC os dados vão em duas colunas.
  return `<section class="ds1316 card" aria-label="Saiu o dado">
  <div class="top"><b class="ds-t">Saiu o dado</b>${baseItens.length ? `<span class="mut ds-num">${filtrados.length} de ${baseItens.length}</span>` : ''}</div>
  <p class="mut ds-sub">Indicadores de alta importância (EUA, Brasil, Zona do Euro, Alemanha, China, Reino Unido e Japão). Os números são do código; a leitura é do Schwartz (IA). O mesmo alerta vai para o Telegram.</p>
  ${placarHtml(d.placar)}
  ${barraFiltros}
  ${itens.length ? `<div class="ds-lista">${itens.map(itemHtml).join('')}</div>` : '<p class="mut">Nenhum dado divulgado corresponde aos filtros atuais.</p>'}
</section>`;
}

function carregar(forcar = false, f = w.fetch) {
  if (estado.carregando || (!forcar && estado.dados && Date.now() - estado.em < TTL)) return Promise.resolve(estado.dados);
  estado.carregando = true;
  return f(BASE + '/v1/dados-saiu', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
    .then((j) => { estado.dados = j; estado.em = Date.now(); estado.erro = ''; })
    .catch(() => { estado.erro = 'Não foi possível carregar agora. Toque em Agenda de novo para tentar.'; })
    .finally(() => { estado.carregando = false; try { w.dispatchEvent(new CustomEvent('diario:dados-saiu')); } catch (e) { /* sem DOM */ } });
}

function votar(id, v, f = w.fetch) {
  if (estado.votados[id]) return Promise.resolve(false);
  estado.votados[id] = v;
  try { w.localStorage?.setItem('diario-dados-saiu-votos', JSON.stringify(estado.votados)); } catch (e) { /* cheio */ }
  const it = (estado.dados?.itens || []).find((x) => x.id === id);
  if (it) { it.votos ||= { up: 0, down: 0 }; if (v > 0) it.votos.up++; else it.votos.down++; }
  return f(BASE + '/v1/dados-saiu/voto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, v }) }).then((r) => r.ok).catch(() => false);
}

/** Abre a aula do tema em Estudos › Economia. */
function entender(tema) {
  const C = w.CentralAprendizado;
  try { if (C?._ui) { C._ui.modo = 'trilha'; C._ui.tema = tema; C._ui.aba = 'aula'; C._ui.slide = 0; } } catch (e) { /* segue */ }
  try { if (typeof w.irPara === 'function') w.irPara('estudos'); } catch (e) { /* segue */ }
  w.document?.querySelector('[data-dt397-view="econ"]')?.click();
}

if (w.document) {
  w.document.addEventListener('click', (e) => {
    const en = e.target.closest?.('[data-ds-entenda]');
    if (en) { e.preventDefault(); entender(en.dataset.dsEntenda); return; }
    const b = e.target.closest?.('[data-ds-voto]');
    if (!b) return;
    e.preventDefault();
    const [id, v] = String(b.dataset.dsVoto).split('|');
    votar(id, Number(v));
    const art = b.closest('.ds-voto');
    if (art) art.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x === b) { x.setAttribute('aria-pressed', 'true'); const n = x.querySelector('.ds-num'); if (n) n.textContent = String(Number(n.textContent || 0) + 1); } });
  });
}

const api = { versao: 1625, html, carregar, votar, placarHtml, itemHtml, auditoriaHtml, ressalvasHtml, acompanhamentoHtml, temaDe, categoriaMacroDe, filtrarItens, compararEventosSemelhantes, carteira, entender, _estado: () => estado };
if (typeof module === 'object' && module.exports) module.exports = api;
w.DiarioDadosSaiu = api;
})(typeof window !== 'undefined' ? window : globalThis);
