/* v1316 — Mercado › Agenda › "Saiu o dado": os mesmos alertas que vão para o Telegram, com o placar do Schwartz.
 * Fonte: Worker público /v1/dados-saiu (KV da Cloudflare; sem Supabase). Um pedido ao abrir a sub-aba (cache de
 * 2 min no aparelho); 👍/👎 manda um POST e atualiza só o contador. Sem timers. */
;(function (w) {
'use strict';
const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
const TTL = 120e3;
const BAND = { US: '🇺🇸', BR: '🇧🇷', EU: '🇪🇺', DE: '🇩🇪', CN: '🇨🇳', GB: '🇬🇧', JP: '🇯🇵' };
const NOME = { dolar: 'Dólar', dxy: 'DXY', us2y: 'Treasury 2 anos', us10y: 'Treasury 10 anos', ouro: 'Ouro', spx: 'S&P 500', nasdaq: 'Nasdaq 100', ibov: 'Ibovespa', btc: 'Bitcoin' };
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
function placarHtml(p) {
  const s = p?.schwartz;
  if (!s || !s.n) return '<p class="ds-placar"><b>Placar do Schwartz:</b> ainda sem leituras conferidas. Cada leitura traz uma direção para o fechamento do dia, conferida pelo código às 19h.</p>';
  const pct = Math.round((s.acertos / s.n) * 100);
  const por = Object.entries(s.porEvento || {}).sort((a, b) => b[1].n - a[1].n).slice(0, 4)
    .map(([k, v]) => `${esc(k)} <span class="ds-num">${v.acertos}/${v.n}</span>`).join(' · ');
  return `<p class="ds-placar"><b>Placar do Schwartz:</b> acertou <span class="ds-num">${s.acertos} de ${s.n}</span> direções (<span class="ds-num">${pct}%</span>) desde ${esc(String(s.desde || '').split('-').reverse().join('/'))}${s.n < 20 ? ' · <i>amostra pequena</i>' : ''}${por ? `<br><span class="mut">Por dado: ${por}</span>` : ''}</p>`;
}


/* v1411 — Painel de Auditoria e Explicação do Schwartz 2.0 + Munger (dentro do card existente). */
function auditoriaHtml(r) {
  const s20 = r && r.schwartz20;
  if (!s20 || typeof s20 !== 'object') return '';
  const mud = s20.mudanca_economica;
  const cls = s20.classificacao;
  const conf = s20.confianca;
  const munger = s20.munger;
  const e10 = s20.estrutura_10;
  const aud = s20.auditoria;
  const rel = s20.eventos_relacionados;

  const resumo = [];
  if (mud?.mudanca_efetiva?.resumo) {
    resumo.push(`<p class="ds-l"><b>Mudança econômica:</b> ${esc(mud.mudanca_efetiva.resumo)}</p>`);
  }
  if (rel?.consolidado && rel.resumo_relacao) {
    resumo.push(`<p class="ds-l"><b>Eventos relacionados:</b> ${esc(rel.resumo_relacao)}</p>`);
  }
  if (cls?.codigo || conf?.nivel) {
    const tagSem = cls?.sem_surpresa ? ' · <span class="ds-tag">SEM SURPRESA</span>' : '';
    const tagConf = conf?.nivel ? ` · <b>Confiança:</b> ${esc(conf.nivel)} (<span class="ds-num">${conf.score ?? 0}</span>/100)` : '';
    resumo.push(`<p class="ds-l"><b>Reação:</b> <span class="ds-tag">${esc(cls?.categoria_v2 || cls?.codigo || 'REAÇÃO INCOMPLETA')}</span>${tagSem}${tagConf}</p>`);
  }
  if (munger?.premissa_mais_fragil && !(r.leitura?.risco)) {
    resumo.push(`<p class="ds-l"><b>⚖️ Munger (contraponto):</b> ${esc(munger.premissa_mais_fragil)}</p>`);
  }

  const blocos = [];
  if (e10) {
    const nomes = [
      ['1. Fato', e10.fato], ['2. Surpresa', e10.surpresa], ['3. Mudança econômica', e10.mudanca_economica],
      ['4. Interpretação', e10.interpretacao], ['5. Impacto nos mercados', e10.impacto_mercados],
      ['6. Cenários', e10.cenarios], ['7. Confirmação', e10.confirmacao], ['8. Invalidação', e10.invalidacao],
      ['9. Conclusão', e10.conclusao], ['10. Acompanhamento', e10.acompanhamento]
    ];
    blocos.push('<div class="ds-audit-sec"><b>🧠 Schwartz — 10 blocos</b>' + nomes.filter(([, v]) => v).map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('') + '</div>');
  }
  if (munger) {
    blocos.push(`<div class="ds-audit-sec"><b>⚖️ Munger — Contraponto Crítico</b>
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
      ${cob ? `<p><b>Cobertura da amostra:</b> consultados ${cob.consultados} · válidos ${cob.validos} · compatíveis ${cob.compativeis} · contrários ${cob.contrarios} · sem dados ${cob.sem_dados}</p>` : ''}
      ${vals ? `<p><b>Validações:</b> ${esc(vals)}</p>` : ''}
      ${lims ? `<p><b>Limitações:</b> ${esc(lims)}</p>` : ''}
    </div>`);
  }

  return resumo.join('') + (blocos.length
    ? `<details class="ds-audit" style="margin:6px 0;padding:6px 8px;border:1px solid rgba(180,150,90,.28);border-radius:8px;font-size:12px"><summary style="cursor:pointer;font-weight:600">🔍 Auditoria Schwartz 2.0 (fontes, 10 blocos e Munger)</summary><div style="margin-top:6px;display:grid;gap:6px">${blocos.join('')}</div></details>`
    : '');
}

function itemHtml(r) {
  const e = r.est || {};
  const casasSurp = r.un === '%' ? 2 : (RE_MOEDA.test(String(r.un || '')) || /^(?:B|M|T)$/i.test(String(r.escala || '')) ? 1 : (Number.isInteger(e.surpresa) || Math.abs(e.surpresa) >= 100 ? 0 : 2));
  const surp = e.surpresa != null ? `Surpresa <span class="ds-num">${sinal(e.surpresa, casasSurp)}${r.un === '%' ? ' p.p.' : esc(r.escala || '')}</span>${rotuloDesvioHtml(e.surpresa, e.z, e.n)}` : '<i>sem consenso publicado</i>';
  const reac = (r.reacao || []).map((x) => `${esc(x.n)} <span class="ds-num">${x.pb ? sinal(x.v, 1) + ' pb' : sinal(x.v) + '%'}</span>`).join(' · ');
  const hist = (r.hist?.ativos || []).slice(0, 3).map((a) => `${esc(a.n)}: subiu ${a.sobe}/${a.amostra}, mediana <span class="ds-num">${a.pb ? sinal(a.mediana, 1) + ' pb' : sinal(a.mediana) + '%'}</span>`).join(' · ');
  const le = r.leitura;
  const res = r.resultado ? (r.resultado.acerto == null ? 'neutro (variação desprezível)' : r.resultado.acerto ? '✅ acertou' : '❌ errou') + ` · ${esc(NOME[le?.direcao?.ativo] || '')} <span class="ds-num">${sinal(r.resultado.d1)}%</span> no dia` : le?.direcao ? 'confere às 19h' : '';
  const votado = estado.votados[r.id];
  return `<article class="ds-item" aria-label="${esc(r.t)}">
  <header class="ds-hd"><span class="ds-pais" aria-hidden="true">${BAND[r.p] || '🌐'}</span><b>${esc(r.t)}</b>${r.per ? ` <span class="mut">(${esc(r.per)})</span>` : ''}<time class="mut ds-num">${esc(hora(r.em))}</time></header>
  <div class="ds-nums" role="group" aria-label="Esperado, veio e anterior">
    <div><small>Esperado</small><b class="ds-num">${esc(val(r.proj, r))}</b></div>
    <div><small>Veio</small><b class="ds-num">${esc(val(r.atual, r))}</b></div>
    <div><small>Anterior</small><b class="ds-num">${esc(val(r.ant, r))}</b></div>
  </div>
  <p class="ds-l">${surp}</p>
  ${reac ? `<p class="ds-l"><b>Reação</b> (antes × depois): ${reac}</p>` : ''}
  ${hist ? `<p class="ds-l"><b>Histórico</b> (${r.hist.n} vezes no mesmo sentido): ${hist}${r.hist.n < 10 ? ' · <i>amostra pequena, não é garantia</i>' : ''}</p>` : ''}
  ${le?.texto ? `<div class="ds-ia"><p class="ds-ia-h">🧠 Schwartz <span class="ds-tag">gerado por IA</span></p><p>${esc(le.texto)}</p>${le.confirma ? `<p><b>Confirma:</b> ${esc(le.confirma)}</p>` : ''}${le.invalida ? `<p><b>Invalida:</b> ${esc(le.invalida)}</p>` : ''}${le.risco ? `<p><b>Munger:</b> ${esc(le.risco)}</p>` : ''}${le.direcao ? `<p class="mut">Direção para o dia: ${esc(NOME[le.direcao.ativo] || le.direcao.ativo)} ${le.direcao.sentido === 'sobe' ? 'sobe' : 'cai'}${res ? ' · ' + res : ''}</p>` : ''}
    <div class="ds-voto" role="group" aria-label="Esta leitura ajudou?"><span class="mut">Ajudou?</span>
      <button type="button" class="ds-vb" data-ds-voto="${esc(r.id)}|1" aria-pressed="${votado === 1}" ${votado ? 'disabled' : ''} aria-label="Ajudou">👍 Sim <span class="ds-num">${r.votos?.up || 0}</span></button>
      <button type="button" class="ds-vb" data-ds-voto="${esc(r.id)}|-1" aria-pressed="${votado === -1}" ${votado ? 'disabled' : ''} aria-label="Não ajudou">👎 Não <span class="ds-num">${r.votos?.down || 0}</span></button>
    </div></div>` : ''}
  ${auditoriaHtml(r)}
  ${carteiraHtml(r)}
  <button type="button" class="ds-entenda" data-ds-entenda="${esc(temaDe(r.orig + ' ' + r.t))}">📘 Entenda o dado</button>
</article>`;
}

/** HTML da sub-aba. */
function html(d = estado.dados) {
  if (!d) return `<section class="ds1316" aria-busy="${estado.carregando}"><p class="mut">${estado.erro ? esc(estado.erro) : 'Carregando os dados que saíram…'}</p></section>`;
  const itens = (d.itens || []).slice(0, 20);
  return `<section class="ds1316" aria-label="Saiu o dado">
  <h3 class="ds-t">Saiu o dado</h3>
  <p class="mut ds-sub">Indicadores de alta importância (EUA, Brasil, Zona do Euro, Alemanha, China, Reino Unido e Japão). Os números são do código; a leitura é do Schwartz (IA). O mesmo alerta vai para o Telegram.</p>
  ${placarHtml(d.placar)}
  ${itens.length ? itens.map(itemHtml).join('') : '<p class="mut">Nenhum dado divulgado desde que o alerta foi ligado. O próximo de alta importância aparece aqui alguns minutos depois de sair.</p>'}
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

const api = { versao: 1411, html, carregar, votar, placarHtml, itemHtml, auditoriaHtml, temaDe, carteira, entender, _estado: () => estado };
if (typeof module === 'object' && module.exports) module.exports = api;
w.DiarioDadosSaiu = api;
})(typeof window !== 'undefined' ? window : globalThis);
