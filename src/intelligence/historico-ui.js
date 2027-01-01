/* v1447 — Tela da memória histórica: "Isso já aconteceu antes?"
 * v1450 — resposta por pergunta (as dez da investigação), divergências, casos com evidência a favor/contra,
 * livros com capítulo/página e camadas separadas, qualidade das análises e ponte com a Áurea (local, sem IA).
 * Abre como folha sobre a tela atual (ficha do ativo, Máquina do Tempo ou chamada direta) e some ao fechar.
 * Só desenha: números vêm do DiarioHistoricoMotor, dados do DiarioHistoricoDados. Sem timers, sem polling.
 */
(function (w) {
  'use strict';
  if (w.DiarioHistoricoUI) return;
  const VERSAO = 1452;
  const D = () => w.DiarioHistoricoDados, M = () => w.DiarioHistoricoMotor;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
  const num = (x, c = 1) => (typeof x === 'number' && Number.isFinite(x) ? x.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const sn = (x) => (typeof x === 'number' && Number.isFinite(x) ? (x > 0 ? '+' : '') + num(x) + '%' : '—');
  const cor = (x) => (typeof x === 'number' ? (x > 0 ? 'hs-g' : x < 0 ? 'hs-r' : '') : 'hs-m');
  const dataBR = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—');
  const NOME = { IBOV: 'Ibovespa', USDBRL: 'Dólar', BTC: 'Bitcoin' };
  const nomeAtivo = (t) => NOME[t] || t;
  let ctrl = null, cssOk = false, ultimo = null;

  function css() {
    const d = w.document; if (cssOk || !d?.head) return; cssOk = true;
    const s = d.createElement('style');
    s.textContent = `
.hs1447-ov{position:fixed;inset:0;z-index:2147482500;background:rgba(5,7,12,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center}
.hs1447{width:min(760px,100%);max-height:92vh;overflow:auto;background:#0B0E15;border:1px solid #1E232E;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));color:#E2E8F0;font-variant-numeric:tabular-nums;font-size:14px}
@media(min-width:800px){.hs1447-ov{align-items:center}.hs1447{border-radius:16px}}
.hs1447 h2{font-size:18px;margin:0}.hs1447 h3{font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#94A3B8;margin:18px 0 8px}
.hs-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}
.hs-btn{min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;font-size:13px;cursor:pointer}.hs-btn.hs-pri{border-color:#93C5FD;color:#93C5FD}
.hs-form{display:flex;gap:8px}.hs-form input{flex:1;min-height:40px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;padding:0 12px;font-size:14px}
.hs-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.hs-chips button{font-size:12px}
.hs-ans{border:1px solid #1E232E;border-radius:12px;padding:10px 12px;margin:8px 0;background:#0F1420}.hs-ans dt{color:#CBD5E1;font-weight:600;margin-bottom:4px}.hs-ans dd{margin:0;line-height:1.5}
.hs-m{color:#94A3B8}.hs-s{font-size:12px;color:#64748B}.hs-g{color:#86EFAC}.hs-r{color:#FCA5A5}.hs-y{color:#FDE68A}
.hs-tab{width:100%;border-collapse:collapse;font-size:13px}.hs-tab th,.hs-tab td{padding:6px 4px;border-bottom:1px solid #1E232E;text-align:right}.hs-tab th:first-child,.hs-tab td:first-child{text-align:left}
.hs-wrap{overflow-x:auto}.hs-ev{border-top:1px solid #1E232E;padding:10px 0}.hs-ev b{display:block}.hs-li{margin:4px 0 0 16px;padding:0}.hs-li li{margin:3px 0}
.hs-q{border-left:3px solid #93C5FD;padding:6px 10px;margin:6px 0;background:#0F1420;border-radius:6px}.hs-lac{color:#FDE68A;font-size:12px}
.hs-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.hs-load{color:#94A3B8;padding:20px 0}
.hs-cam{display:inline-block;font-size:11px;line-height:1.4;padding:1px 7px;border-radius:999px;border:1px solid #1E232E;color:#94A3B8;margin-left:6px;vertical-align:middle;font-weight:500}
.hs-cam-principio_teorico{color:#C4B5FD;border-color:#4C1D95}.hs-cam-evidencia_historica{color:#93C5FD;border-color:#1E3A8A}.hs-cam-aplicacao_atual{color:#FDE68A;border-color:#78350F}.hs-cam-interpretacao{color:#FCA5A5;border-color:#7F1D1D}
.hs-foco{border-color:#93C5FD}.hs-det{border-top:1px solid #1E232E}.hs-det>summary{min-height:40px;display:flex;align-items:center;gap:8px;cursor:pointer;padding:8px 0;list-style:none}.hs-det>summary::-webkit-details-marker{display:none}
.hs-det>summary::before{content:'▸';color:#64748B;width:12px}.hs-det[open]>summary::before{content:'▾'}.hs-det .hs-in{padding:0 0 10px 20px}
.hs-tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:6px;background:#0F1420;border:1px solid #1E232E;color:#CBD5E1;margin:2px 4px 0 0}
.hs-div{border:1px dashed #78350F;border-radius:10px;padding:8px 10px;margin:6px 0}`;
    d.head.appendChild(s);
  }

  /* ---------- Resposta ---------- */
  const CAMADA = { principio_teorico: 'Princípio teórico', evidencia_historica: 'Evidência histórica', aplicacao_atual: 'Aplicação ao cenário atual', interpretacao: 'Interpretação do app' };
  const cam = (k) => (k ? `<span class="hs-cam hs-cam-${esc(k)}">${esc(CAMADA[k] || k)}</span>` : '');
  const lista = (arr, cls = '') => (arr?.length ? `<ul class="hs-li ${cls}">${arr.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
  const linkFonte = (f) => (f?.url && /^https:\/\//.test(f.url) ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.nome || f.url)}</a>` : esc(f?.nome || ''));
  const corStatus = (st) => (st === 'acerto' ? 'hs-g' : st === 'erro' ? 'hs-r' : 'hs-y');

  /* Livro: obra, autor, capítulo/página quando existem, conceitos, por que é relevante e o aviso de camada. */
  function htmlLivro(l) {
    const ref = l.referencia || [l.obra, l.capitulo, l.pagina ? 'p. ' + l.pagina : 'página não disponível'].filter(Boolean).join(' · ');
    return `<div class="hs-q"><b>${esc(l.obra)}</b>${l.autor ? ` <span class="hs-s">${esc(l.autor)}</span>` : ''}${cam('principio_teorico')}
      <div class="hs-s">${esc(ref)}</div>
      ${(l.conceitos || []).length ? `<div>${l.conceitos.slice(0, 6).map((c) => `<span class="hs-tag">${esc(c)}</span>`).join('')}</div>` : ''}
      ${l.porque ? `<div class="hs-s">Por que este trecho: ${esc(l.porque)}</div>` : ''}
      <div class="hs-s">“${esc(l.trecho)}…”</div>
      <div class="hs-s hs-y">${esc(l.aviso || 'O livro explica o princípio; não previu o acontecimento.')}</div></div>`;
  }

  /* As dez perguntas: primeiro as que a pessoa fez, depois as outras fechadas. */
  function htmlFoco(r) {
    const R = r.respostas; if (!R) return '';
    const ordem = (R._ordem || ['ja_aconteceu']).filter((k) => R[k]);
    const resto = Object.keys(R).filter((k) => !k.startsWith('_') && !ordem.includes(k));
    const item = (k, cls = '') => `<div class="hs-ans ${cls}"><dt>${esc(R[k].titulo)}${cam(R[k].camada)}</dt><dd>${esc(R[k].texto)}</dd></div>`;
    return `<h3>Resposta para a sua pergunta</h3><dl>${ordem.map((k) => item(k, 'hs-foco')).join('')}</dl>
      ${R._nota ? `<p class="hs-s">${esc(R._nota)}</p>` : ''}
      ${resto.length ? `<details class="hs-det"><summary>Outras perguntas sobre o mesmo tema</summary><div class="hs-in"><dl>${resto.map((k) => item(k)).join('')}</dl></div></details>` : ''}`;
  }

  function htmlDivergencias(r) {
    if (!(r.divergencias || []).length) return '';
    return `<h3>Leituras que divergem</h3>${r.divergencias.map((d) => `<div class="hs-div"><b>${esc(d.tema)}</b>${cam('interpretacao')}${lista(d.leituras)}<div class="hs-s">${esc(d.nota)}</div></div>`).join('')}`;
  }

  function htmlEmpresas(r) {
    const L = r.respostas?.empresas?.lista || [];
    if (!L.length) return '';
    return `<h3>Quais empresas sofreram mais (5 pregões)</h3><div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Ativo</th><th>Mediana</th><th>Subiram</th><th>Pior caso</th></tr></thead><tbody>${L.map((x) => `<tr><td>${esc(nomeAtivo(x.tk))}</td><td class="${cor(x.mediana)}">${sn(x.mediana)}</td><td>${x.positivos} de ${x.n}${x.amostraPequena ? ' <span class="hs-s">(amostra pequena)</span>' : ''}</td><td class="hs-r">${sn(x.pior)}</td></tr>`).join('')}</tbody></table></div>
      <p class="hs-s">Ordem pela mediana. Só ativos com preço medido nas datas; frequência do passado, não probabilidade.</p>`;
  }

  /* Um caso: abre para ver evidência a favor, contra, limitações, reação, opiniões, resultado, livros e fontes. */
  function htmlCaso(r, l) {
    const cc = l.comparacaoCompleta, ev = l.evidencias || { aFavor: [], contra: [], limitacoes: [] };
    const ativos = Object.keys(l.reacoes || {});
    const rows = ativos.map((t) => { const x = l.reacoes[t]; return `<tr><td>${esc(nomeAtivo(t))}</td><td class="${cor(x.janelas[1]?.pct)}">${sn(x.janelas[1]?.pct)}</td><td class="${cor(x.janelas[5]?.pct)}">${sn(x.janelas[5]?.pct)}</td><td class="${cor(x.janelas[30]?.pct)}">${sn(x.janelas[30]?.pct)}</td><td class="hs-r">${sn(x.pior)}</td></tr>`; }).join('');
    const fontes = (l.fontes || []).map(linkFonte).filter(Boolean).join(' · ');
    const ops = (l.opinioes || []).map((o) => `<div>${esc(o.origem)} em ${dataBR(o.em)}: ${esc(o.titulo)}${o.resultado ? ` <span class="${corStatus(o.resultado.status)}">→ ${esc(o.resultado.status)}${o.resultado.em ? ' em ' + dataBR(o.resultado.em) : ''}</span>` : ' <span class="hs-s">sem resultado conferido</span>'}</div>`).join('');
    const livros = (r.livros || []).filter((b) => !b.eventoId || b.eventoId === l.id);
    const dims = (cc?.dimensoes || []).filter((d) => d.status !== 'sem_dado');
    return `<details class="hs-det" data-hist-caso="${esc(l.id)}"><summary><span><b>${dataBR(l.data)} · ${esc(l.titulo)}</b><span class="hs-s">${cc ? ` comparabilidade ${esc(cc.grauTexto)}` : ''}${l.classificacao ? ` · ${esc(l.classificacao.causaNome)}` : ''}</span></span></summary><div class="hs-in">
      ${l.resumo ? `<p class="hs-s">${esc(l.resumo)}</p>` : ''}
      <div class="hs-s">Por que entrou: ${esc((l.porque || []).join(' · ') || '—')}</div>
      <h3>Evidência a favor da comparação${cam('aplicacao_atual')}</h3>${lista(ev.aFavor, 'hs-g') || '<p class="hs-m">Nenhuma.</p>'}
      <h3>Evidência contra</h3>${lista(ev.contra, 'hs-y') || '<p class="hs-m">Nenhuma nas dimensões medidas.</p>'}
      ${ev.limitacoes?.length ? `<details class="hs-det"><summary>Limitações (${ev.limitacoes.length})</summary><div class="hs-in">${lista(ev.limitacoes, 'hs-m')}</div></details>` : ''}
      ${dims.length ? `<div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Dimensão</th><th>Hoje</th><th>Na época</th></tr></thead><tbody>${dims.map((d) => `<tr><td>${esc(d.nome)}</td><td>${esc(d.hoje ?? '—')}</td><td class="${d.status === 'igual' ? 'hs-g' : 'hs-y'}">${esc(d.epoca ?? '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${cc?.conclusao ? `<p class="hs-s">${esc(cc.conclusao)}</p>` : ''}
      <h3>Reação do mercado${cam('evidencia_historica')}</h3>
      ${rows ? `<div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Ativo</th><th>1 pregão</th><th>5</th><th>30</th><th>Pior</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="hs-m">Sem preços para essa data.</div>'}
      ${l.cenario?.tendencia ? `<div class="hs-s">Véspera: Ibovespa em ${esc(l.cenario.tendencia)}, ${sn(l.cenario.drawdown)} do topo, volatilidade ${num(l.cenario.vol20)}%${l.cenario.selic ? `, Selic ${num(l.cenario.selic.valor, 2)}%` : ''}</div>` : ''}
      ${l.resultadoDepois ? `<div class="hs-s">Resultado depois: ${esc(l.resultadoDepois.texto)}</div>` : ''}
      <h3>O que se pensava antes</h3>
      ${l.antesConsenso ? `<div class="hs-q">${esc(l.antesConsenso.texto)} <span class="hs-s">(${esc(l.antesConsenso.fonte)})</span></div>` : ''}${ops ? `<div class="hs-q">${ops}</div>` : ''}${!l.antesConsenso && !ops ? '<p class="hs-m">Nada registrado antes desta data.</p>' : ''}
      ${livros.length ? `<h3>Livros ligados</h3>${livros.slice(0, 2).map(htmlLivro).join('')}` : ''}
      ${fontes ? `<div class="hs-s">Fontes (${dataBR(l.data)}): ${fontes}</div>` : '<div class="hs-s">Sem fonte externa conferida (curadoria do app).</div>'}
    </div></details>`;
  }

  function htmlResposta(r) {
    if (!r) return '';
    if (r.erro) return `<p class="hs-lac">${esc(r.erro)}</p>`;
    const e = r.reacao.estatistica, alvo = nomeAtivo(r.alvo);
    const est = (x) => (x?.n ? `<b class="${cor(x.mediana)}">${sn(x.mediana)}</b> <span class="hs-s">mediana · ${x.positivos} de ${x.n} subiram</span>` : '<span class="hs-m">sem preço</span>');
    const mp = r.maisParecido, cmp = r.cenario.maisParecido;
    const cenarioHtml = mp
      ? `<b>${esc(mp.titulo)}</b> <span class="hs-s">(${dataBR(mp.data)}) · comparabilidade ${esc(mp.grauTexto)}</span><div class="hs-s">${esc(mp.conclusao)}</div>${lista(mp.aFavor, 'hs-g')}${lista(mp.contra, 'hs-y')}`
      : cmp ? `<b>${esc(cmp.leitura)}</b> <span class="hs-s">(comparado a ${esc(cmp.titulo)}, ${cmp.score ?? '—'}% parecido)</span>${lista(cmp.importantes, 'hs-y')}${lista(cmp.semelhancas, 'hs-g')}${lista(cmp.diferencas, 'hs-m')}`
        : '<span class="hs-m">Sem dados para comparar agora.</span>';
    const blocos = [
      ['Isso já aconteceu antes?', esc(r.jaAconteceu), 'evidencia_historica'],
      ['Quando aconteceu?', r.quando.length ? r.quando.map((q) => `${dataBR(q.data)} · ${esc(q.titulo)}`).join('<br>') : '—', 'evidencia_historica'],
      ['Quais ativos foram afetados?', r.ativos.length ? esc(r.ativos.map(nomeAtivo).join(', ')) + '<div class="hs-s">Mais expostos por curadoria; a tabela de cada caso mostra o que de fato aconteceu.</div>' : '—', 'evidencia_historica'],
      [`Como ${esc(alvo)} reagiu?`, `1 pregão: ${est(e[1])}<br>5 pregões: ${est(e[5])}<br>30 pregões: ${est(e[30])}`, 'evidencia_historica'],
      ['O que se pensava antes?', r.antes.length ? r.antes.map((a) => `<div class="hs-q"><span class="hs-s">${dataBR(a.data)} · ${esc(a.titulo)}</span>${a.consenso ? `<div>${esc(a.consenso.texto)} <span class="hs-s">(${esc(a.consenso.fonte)})</span></div>` : ''}${a.opinioes.map((o) => `<div>${esc(o.origem)} em ${dataBR(o.em)}: ${esc(o.titulo)}${o.resultado ? ` <span class="${corStatus(o.resultado.status)}">→ ${esc(o.resultado.status)}</span>` : ''}</div>`).join('')}</div>`).join('') : '<span class="hs-m">Nenhuma opinião registrada antes dessas datas.</span>', 'evidencia_historica'],
      ['Qual foi o resultado depois?', r.linhas.length ? r.linhas.map((l) => `${dataBR(l.data)}: ${l.resultadoDepois ? esc(l.resultadoDepois.texto) : '<span class="hs-m">sem preço</span>'}`).join('<br>') : '—', 'evidencia_historica'],
      ['Algum livro da biblioteca explica?', r.livros.length ? r.livros.map(htmlLivro).join('') : '<span class="hs-m">Nenhum trecho ligado neste aparelho. Importe livros em Estudos → Biblioteca.</span>', 'principio_teorico'],
      ['O cenário de hoje é parecido?', cenarioHtml, 'aplicacao_atual'],
    ];
    return `${htmlFoco(r)}${htmlDivergencias(r)}
      <h3>Visão geral</h3><dl>${blocos.map(([t, h, c]) => `<div class="hs-ans"><dt>${t}${cam(c)}</dt><dd>${h}</dd></div>`).join('')}</dl>
      ${htmlEmpresas(r)}
      ${r.linhas.length ? `<h3>Caso a caso</h3><p class="hs-s">Toque num caso para ver a evidência a favor e contra, as opiniões da época, o resultado e as fontes.</p>${r.linhas.map((l) => htmlCaso(r, l)).join('')}` : ''}
      ${r.lacunas.length ? `<h3>O que falta</h3><ul class="hs-li">${r.lacunas.map((t) => `<li class="hs-lac">${esc(t)}</li>`).join('')}</ul>` : ''}
      ${r.camadas ? `<details class="hs-det"><summary>Como ler as camadas</summary><div class="hs-in">${Object.entries(r.camadas).map(([k, t]) => `<div class="hs-s">${cam(k)} ${esc(t)}</div>`).join('')}</div></details>` : ''}
      <p class="hs-s">${esc(r.nota)} Preços: Yahoo Finance via servidor do Diário. Catálogo v${esc(r.catalogoVersao)}.</p>`;
  }

  /* ---------- Qualidade das análises (livro de registros do Cérebro Central, sem rede além do catálogo em cache) ---------- */
  const DIM_QUAL = [['especialista', 'Por especialista'], ['tipoEvento', 'Por tipo de acontecimento'], ['classe', 'Por classe de ativo'], ['horizonte', 'Por horizonte'], ['tipoPrevisao', 'Por tipo de previsão'], ['confianca', 'Por confiança original']];
  function htmlQualidade(q) {
    if (!q) return '<p class="hs-m">Sem registros.</p>';
    const t = q.total;
    const taxa = (x) => (x.taxa != null ? `${num(x.taxa)}%` : `<span class="hs-s">${esc(x.aviso || '—')}</span>`);
    const tab = (rows) => `<div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Grupo</th><th>Acertos</th><th>Erros</th><th>Sem conclusão</th><th>Em aberto</th><th>Não avaliável</th><th>Taxa</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${esc(x.chave)}</td><td class="hs-g">${x.acerto}</td><td class="hs-r">${x.erro}</td><td>${x.neutro + x.inconclusivo}</td><td>${x.em_aberto + x.sem_dados}</td><td class="hs-m">${x.nao_avaliavel}</td><td>${taxa(x)}</td></tr>`).join('')}</tbody></table></div>`;
    return `<h3>Qualidade das análises${cam('evidencia_historica')}</h3>
      <p>${q.previsoes} ${q.previsoes === 1 ? 'previsão' : 'previsões'} no livro de registros: ${t.acerto} acerto${t.acerto === 1 ? '' : 's'}, ${t.erro} erro${t.erro === 1 ? '' : 's'}, ${t.neutro + t.inconclusivo} sem conclusão, ${t.em_aberto} em aberto, ${t.sem_dados} sem dados para conferir e ${t.nao_avaliavel} não avaliáve${t.nao_avaliavel === 1 ? 'l' : 'is'}.</p>
      <p class="hs-s">Taxa geral: ${taxa(t)}${q.invalidadas ? ` · ${q.invalidadas} resultado${q.invalidadas > 1 ? 's' : ''} ignorado${q.invalidadas > 1 ? 's' : ''} por usar dado anterior à previsão` : ''}${q.integridade ? ` · integridade do livro de registros: ${q.integridade.ok ? 'ok' : 'quebrada no registro ' + esc(q.integridade.quebra)}` : ''}</p>
      ${q.previsoes ? DIM_QUAL.map(([k, nome]) => (q.por?.[k]?.length ? `<details class="hs-det"><summary>${nome}</summary><div class="hs-in">${tab(q.por[k])}</div></details>` : '')).join('') : '<p class="hs-m">O Conselho e a Áurea ainda não registraram previsões neste aparelho.</p>'}
      ${htmlAprendizado1492()}
      <h3>Regras</h3>${lista(q.regras, 'hs-s')}`;
  }
  /* v1492 (Fase 4): painel de aprendizado. Cenários por versão e horizonte e o placar das hipóteses da Rádio.
   * Só leitura; nenhuma taxa sem amostra mínima. */
  const ST_CEN = { acerto: 'acertou', erro: 'errou', neutro: 'neutro', inconclusivo: 'sem dado', aberto: 'em aberto' };
  function htmlAprendizado1492() {
    let cen = [], rad = [];
    try { cen = w.DiarioCentralMemoria?.cenarios?.() || []; } catch {}
    try { rad = w.DiarioRadioHipoteses?.placar?.() || []; } catch {}
    const taxa = (x) => (x.taxa != null ? `${num(x.taxa)}%` : `<span class="hs-s">${esc(x.aviso || '—')}</span>`);
    const c = cen.slice(0, 8).map((k) => `<li><b>${esc(k.tk)}</b> · ${esc(k.direcao)} · versão ${k.versao}${k.substitui ? ' (revisão)' : ''} · ${esc(k.origem)}<small>${k.horizontes.map((h) => `${h.horizonte} ${h.horizonte === 1 ? 'pregão' : 'pregões'}: ${esc(ST_CEN[h.status] || h.status)}${h.retornoPct != null ? ` (${num(h.retornoPct)}%)` : ''}`).join(' · ')}</small></li>`).join('');
    const r = rad.map((x) => `<tr><td>${esc(x.nome)}</td><td class="hs-g">${x.confirmado}</td><td>${x.parcialmente_confirmado}</td><td class="hs-r">${x.invalidado}</td><td>${x.sem_dados}</td><td>${x.aberto}</td><td>${taxa(x)}</td></tr>`).join('');
    if (!c && !r) return '';
    return `<h3>Aprendizado</h3>
      ${c ? `<details class="hs-det"><summary>Cenários registrados (${cen.length})</summary><div class="hs-in"><ul class="hs-li">${c}</ul><p class="hs-s">Cada cenário fica congelado. Uma revisão cria uma versão nova; a anterior continua sendo conferida.</p></div></details>` : ''}
      ${r ? `<details class="hs-det"><summary>Hipóteses da Rádio</summary><div class="hs-in"><div class="hs-wrap"><table class="hs-tab"><thead><tr><th>Edição</th><th>Confirmadas</th><th>Parciais</th><th>Invalidadas</th><th>Sem dados</th><th>Em aberto</th><th>Taxa</th></tr></thead><tbody>${r}</tbody></table></div><p class="hs-s">Parcial conta como meio acerto. Acerto mostra coincidência, não causa.</p></div></details>` : ''}`;
  }
  async function mostrarQualidade() {
    const box = w.document.querySelector('.hs1447 [data-hist-res]'); if (!box || !D()?.qualidade) return;
    ctrl?.abort(); ctrl = new AbortController(); const sig = ctrl.signal;
    box.innerHTML = '<p class="hs-load">Conferindo o livro de registros…</p>';
    try { const q = await D().qualidade({ signal: sig }); if (!sig.aborted) box.innerHTML = htmlQualidade(q); }
    catch (e) { if (!sig.aborted) box.innerHTML = `<p class="hs-lac">Não consegui ler o livro de registros (${esc(e?.message || 'erro')}).</p>`; }
  }

  function htmlFolha(o) {
    const sug = o.tk ? [`${o.tk} já passou por crise parecida?`, `Como ${o.tk} reage a alta de juros?`, `Eleição mexe com ${o.tk}?`] : ['Alta de juros: como a bolsa reagiu?', 'Guerra no Oriente Médio e petróleo', 'Crise bancária: já aconteceu antes?'];
    return `<div class="hs1447" role="dialog" aria-modal="true" aria-label="Memória histórica">
      <div class="hs-top"><h2>Isso já aconteceu antes?</h2><button type="button" class="hs-btn" data-hist-fechar="1" aria-label="Fechar">✕</button></div>
      <form class="hs-form" data-hist-form="1"><input type="text" name="q" maxlength="200" placeholder="Pergunte sobre um acontecimento ou ativo" value="${esc(o.pergunta || '')}" autocomplete="off" aria-label="Pergunta"><button type="submit" class="hs-btn hs-pri">Investigar</button></form>
      <div class="hs-chips">${sug.map((s) => `<button type="button" class="hs-btn" data-hist-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div data-hist-res>${o.eventoId || o.pergunta ? '<p class="hs-load">Buscando acontecimentos e medindo os preços…</p>' : '<p class="hs-m">O app procura acontecimentos parecidos, mede a reação dos preços, mostra o que se pensava antes, os livros ligados e compara com hoje.</p>'}</div>
      <div class="hs-acts"><button type="button" class="hs-btn" data-hist-qual="1">Qualidade das análises</button><button type="button" class="hs-btn" data-hist-exp="1">Salvar backup</button><button type="button" class="hs-btn" data-hist-imp="1">Restaurar backup</button></div>
    </div>`;
  }

  /* ---------- Abrir, investigar, fechar ---------- */
  let estado = { tk: null };
  function fechar() { ctrl?.abort(); ctrl = null; w.document.querySelector('.hs1447-ov')?.remove(); }
  async function rodar(o) {
    const box = w.document.querySelector('.hs1447 [data-hist-res]'); if (!box || !D()) return;
    ctrl?.abort(); ctrl = new AbortController(); const sig = ctrl.signal;
    box.innerHTML = '<p class="hs-load">Buscando acontecimentos e medindo os preços…</p>';
    try {
      await D().arquivarOpinioes().catch(() => {});
      const r = await D().investigar({ pergunta: o.pergunta || '', tk: o.tk || null, eventoId: o.eventoId || null, signal: sig });
      if (sig.aborted) return;
      ultimo = r; box.innerHTML = htmlResposta(r);
    } catch (e) { if (!sig.aborted) box.innerHTML = `<p class="hs-lac">Não consegui terminar a investigação (${esc(e?.message || 'erro')}). Tente de novo.</p>`; }
  }
  function abrir(o = {}) {
    css(); fechar(); estado = { tk: o.tk || null };
    const ov = w.document.createElement('div'); ov.className = 'hs1447-ov'; ov.innerHTML = htmlFolha(o);
    ov.addEventListener('click', (e) => { if (e.target === ov) fechar(); });
    w.document.body.appendChild(ov);
    if (o.eventoId || o.pergunta) rodar(o);
    else ov.querySelector('input')?.focus?.();
  }

  async function salvarBackup() {
    const j = await D().exportar();
    const blob = new Blob([JSON.stringify(j)], { type: 'application/json' });
    const a = w.document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'diario-memoria-historica-' + new Date().toISOString().slice(0, 10) + '.json';
    w.document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    aviso(`Backup salvo: ${j.opinioes.length} opiniões, ${j.investigacoes.length} investigações, ${(j.ligacoes || []).length} ligações livro–acontecimento.`);
  }
  function restaurarBackup() {
    const inp = w.document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      try { const r = await D().importar(JSON.parse(await f.text())); aviso(r.ok ? `Restaurado: ${r.opinioes} opiniões, ${r.investigacoes} investigações, ${r.ligacoes || 0} ligações${r.extra.length ? ', ' + r.extra.join(' e ') : ''}.` : r.erro); }
      catch { aviso('Arquivo inválido.'); }
    };
    inp.click();
  }
  function aviso(t) { const box = w.document.querySelector('.hs1447 .hs-acts'); if (!box) return; let p = box.querySelector('.hs-s'); if (!p) { p = w.document.createElement('p'); p.className = 'hs-s'; p.style.width = '100%'; box.appendChild(p); } p.textContent = t; }

  /* ---------- Ficha do ativo ---------- */
  function htmlFicha(tk) {
    return `<p class="fa-mut" style="margin:0 0 8px">Acontecimentos parecidos que já mexeram com ${esc(tk)}, a reação medida e a comparação com hoje.</p>
      <div class="hs-chips"><button type="button" class="hs-btn hs-pri" data-hist-abrir="${esc(tk)}">Investigar ${esc(tk)}</button><button type="button" class="hs-btn" data-hist-abrir="${esc(tk)}" data-hist-perg="Como ${esc(tk)} reage a alta de juros?">Alta de juros</button><button type="button" class="hs-btn" data-hist-abrir="${esc(tk)}" data-hist-perg="${esc(tk)} em crise: já aconteceu antes?">Crises</button></div>
      <div data-hist-ficha></div>`;
  }
  /* Mostra a última investigação guardada para o ativo (sem rede). */
  async function pintarFicha(tk, body, sig) {
    const box = body?.querySelector?.('[data-fa-sec="memhist"] [data-hist-ficha]'); if (!box || !D()) return;
    const inv = (await D().investigacoes().catch(() => [])).find((x) => x.alvo === tk);
    if (sig?.aborted || !inv) return;
    const e = inv.estatistica?.[5];
    box.innerHTML = `<p class="hs-s" style="margin:6px 0 0">Última investigação (${dataBR(inv.em)}): ${e?.n ? `mediana ${sn(e.mediana)} em 5 pregões, ${e.positivos} de ${e.n} subiram` : 'sem preço medido'}${inv.cenario ? ` · cenário ${inv.cenario.score}% parecido` : ''}.</p>`;
  }

  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => {
      const el = e.target?.closest?.('[data-hist-ev],[data-hist-abrir],[data-hist-fechar],[data-hist-sug],[data-hist-exp],[data-hist-imp],[data-hist-geral],[data-hist-qual]');
      if (!el) return;
      if (el.dataset.histEv) { e.preventDefault(); abrir({ eventoId: el.dataset.histEv }); }
      else if (el.dataset.histAbrir) { e.preventDefault(); const tk = el.dataset.histAbrir; abrir({ tk, pergunta: el.dataset.histPerg || `${tk}: isso já aconteceu antes?` }); }
      else if (el.dataset.histGeral) { e.preventDefault(); abrir({}); }
      else if (el.dataset.histFechar) fechar();
      else if (el.dataset.histSug) { const inp = w.document.querySelector('.hs1447 input[name="q"]'); if (inp) inp.value = el.dataset.histSug; rodar({ pergunta: el.dataset.histSug, tk: estado.tk }); }
      else if (el.dataset.histExp) salvarBackup().catch(() => aviso('Não consegui salvar o backup.'));
      else if (el.dataset.histImp) restaurarBackup();
      else if (el.dataset.histQual) mostrarQualidade();
    });
    w.document.addEventListener('submit', (e) => {
      const f = e.target?.closest?.('[data-hist-form]'); if (!f) return;
      e.preventDefault(); const q = String(f.q?.value || '').trim(); if (q) rodar({ pergunta: q, tk: estado.tk });
    });
    w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && w.document.querySelector('.hs1447-ov')) fechar(); });
  }

  /* ---------- Ponte com a Áurea: perguntas históricas respondidas no chat, no aparelho, sem IA ----------
   * Embrulha ecoPergunta DEPOIS da ponte v1407 (investigação do Research) e marca as duas flags, para a cadeia não crescer.
   * Só intercepta pergunta com marca de história; o resto segue o caminho de sempre. */
  const nrm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const RE_HIST = /\b(ja aconteceu|aconteceu antes|ja houve|ja teve (algo|isso|caso)|precedentes?|historicamente|na historia|no passado|vezes anteriores|crises? anteriores|caso mais parecido|mais parecido com hoje|memoria historica|maquina do tempo|como o ibovespa reagiu|como a bolsa reagiu|especialistas pensavam|o que se pensava antes|quais previsoes se confirmaram|quais previsoes foram feitas|o que e diferente hoje|o que mudou de la|sofreram mais)\b/;
  const RE_SEGUE = /^(e |qual|quais|como|o que|e o|e a|e os|e as)\b/;
  function ehPerguntaHistorica(q, opt) {
    if (opt && (opt.imagem || opt.debate || opt.dadosPrivados)) return false;
    const s = String(q || '').trim();
    if (s.length < 6 || /^[@/]/.test(s)) return false;
    /* v1798: janela de sazonalidade (fim de ano, um mês, Copom, eleição) responde com os dados do app, não com a memória histórica. */
    try { const z = w.DiarioAureaDadosApp?.interpretar?.(s)?.saz; if (z && z.tipo !== 'geral') return false; } catch {}
    if (w.DiarioMeusTrades?.interpretar?.(s)) return false; // v1838
    return RE_HIST.test(nrm(s));
  }
  /* Pergunta de seguimento ("Qual o caso mais parecido?") sem tema: herda o tema da última pergunta histórica. */
  function perguntaComContexto(q, anterior) {
    const M0 = M(); if (!M0 || !anterior?.pergunta) return { pergunta: q, tk: null };
    const i = M0.interpretarPergunta(q);
    const semTema = !i.tipos.length && !i.tickers.length && !i.ano && i.palavras.length <= 3;
    return semTema && RE_SEGUE.test(nrm(q)) ? { pergunta: `${anterior.pergunta} ${q}`, tk: anterior.tk || null, herdou: true } : { pergunta: q, tk: i.tickers[0] || null };
  }
  /* Converte a investigação no formato que o chat da Áurea já desenha (texto escapado pelo próprio chat). */
  function respostaAurea(r) {
    if (!r || r.erro) return { titulo: 'Memória histórica', resumo: r?.erro || 'Não consegui investigar agora.', lacunas: [] };
    const R = r.respostas || {}, ordem = (R._ordem || ['ja_aconteceu']).filter((k) => R[k]);
    const outras = ordem.slice(1).map((k) => `${R[k].titulo} ${R[k].texto}`);
    if (!ordem.includes('ja_aconteceu')) outras.push(r.jaAconteceu);
    const mp = r.maisParecido;
    if (mp && !ordem.includes('mais_parecido')) outras.push(`Caso mais parecido: ${mp.titulo} (${dataBR(mp.data)}). ${mp.conclusao}`);
    const fatos = r.linhas.slice(0, 6).map((l) => `${dataBR(l.data)} · ${l.titulo}: ${l.resultadoDepois?.texto || 'sem preço medido'}${(l.fontes || [])[0]?.nome ? ` Fonte: ${l.fontes[0].nome}.` : ''}`);
    const emp = (R.empresas?.lista || []).slice(0, 5).map((x) => ({ mercado: x.tk, direcao: `mediana ${sn(x.mediana)} em 5 pregões`, porque: `${x.positivos} de ${x.n} casos subiram${x.amostraPequena ? ' (amostra pequena)' : ''}. Evidência histórica, não previsão.` }));
    const div = (r.divergencias || []).map((d) => `${d.tema}: ${d.leituras.join('; ')}. ${d.nota}`);
    return {
      titulo: `Memória histórica: ${R[ordem[0]]?.titulo || 'Isso já aconteceu antes?'}`,
      resumo: R[ordem[0]]?.texto || r.jaAconteceu,
      explicacao: outras.slice(0, 4),
      fatos,
      impactos: emp,
      o_que_observar: (mp?.contra || []).slice(0, 5),
      contraponto: div.length ? div.join(' ') : 'Frequência do passado não é probabilidade do futuro: cada caso teve um cenário próprio.',
      visoes: (r.livros || []).slice(0, 3).map((b) => ({ escola: `${b.obra}${b.autor ? ' (' + b.autor + ')' : ''} · ${b.referencia || 'página não disponível'}`, argumento: `Princípio teórico: ${b.porque || ''} “${String(b.trecho || '').slice(0, 220)}…” O livro não previu o acontecimento.` })),
      lacunas: [...(r.lacunas || []), 'Toque em “Isso já aconteceu antes?” na ficha do ativo para ver cada caso com evidência a favor, contra e fontes.'],
    };
  }
  const ecoChat = () => { try { /* eslint-disable-next-line no-undef */ if (typeof ECO !== 'undefined' && ECO) return ECO; } catch {} return w.ECO || null; };
  let ultHist = null;
  function conectarAurea() {
    const atual = w.ecoPergunta;
    if (typeof atual !== 'function' || atual._hist1450Wrapped) return;
    /* Espera a ponte v1407 entrar primeiro; se ela não existir na página, segue sozinho. */
    if (w.DiarioAureaInvestigacao && !atual._inv1407Wrapped) return;
    const original = atual;
    const wrapped = async function ecoPerguntaHistoricaV1450(e, opt) {
      const q = String((opt && opt.pergunta) || e || '').trim();
      const eco = ecoChat();
      if (!ehPerguntaHistorica(q, opt) || !eco || eco.busy || !D()?.investigar) return original.apply(this, arguments);
      const ger = eco.geracao, c = new AbortController();
      const ctx = perguntaComContexto(q, ultHist);
      eco.busy = 1; eco.err = ''; eco.rascunho = ''; eco.controller = c;
      eco.rota = { id: 'historia', tickers: ctx.tk ? [ctx.tk] : [], motivo: 'Memória histórica do app' };
      try { w.ecoPaint?.(); } catch {}
      try {
        await D().arquivarOpinioes().catch(() => {});
        const r = await D().investigar({ pergunta: ctx.pergunta, tk: ctx.tk, signal: c.signal });
        if (c.signal.aborted || eco.geracao !== ger) return;
        ultimo = r; ultHist = { pergunta: ctx.pergunta, tk: ctx.tk || (r.alvo !== 'IBOV' ? r.alvo : null) };
        eco.l.push({ id: Date.now().toString(36), q, em: new Date().toISOString(), r: respostaAurea(r), por: 'historia', modo: 'objetivo', motivo: 'Memória histórica do app (sem IA)', tickers: r.alvo ? [r.alvo] : [], privado: false, livros: (r.livros || []).length > 0 });
        eco.l = eco.l.slice(-20);
        try { w.ecoSalva?.(); } catch {}
      } catch (err) {
        if (!c.signal.aborted) eco.err = 'Não consegui consultar a memória histórica agora: ' + String(err?.message || err);
      } finally {
        if (eco.controller === c) eco.controller = null;
        eco.busy = 0; eco.rota = null;
        try { w.ecoPaint?.(); } catch {}
      }
    };
    wrapped._hist1450Wrapped = true;
    wrapped._inv1407Wrapped = true;
    w.ecoPergunta = wrapped;
  }
  if (w.document?.addEventListener) {
    w.document.addEventListener('DOMContentLoaded', () => { conectarAurea(); setTimeout(conectarAurea, 900); });
    w.document.addEventListener('diario:render', conectarAurea);
  }

  w.DiarioHistoricoUI = Object.freeze({ VERSAO, abrir, fechar, htmlResposta, htmlQualidade, mostrarQualidade, htmlFicha, pintarFicha, ehPerguntaHistorica, perguntaComContexto, respostaAurea, conectarAurea, ultimo: () => ultimo });
})(typeof window !== 'undefined' ? window : globalThis);
