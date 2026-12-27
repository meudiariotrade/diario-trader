/* v1363 — Upgrade Institucional do Conselho da Áurea (Arquitetura TradingAgents):
 *  1) Debate Adversarial Touro (Graham + Livermore) × Urso (Munger) + Juíza (Áurea)
 *  2) Comitê de Risco com Poder de Veto (Carteira real, concentração setorial, Anti-Tilt, Agenda 48h, Medo & Ganância)
 *  3) Memória Reflexiva dos trades encerrados do usuário no mesmo ativo (acerto, resultado e lições)
 *  4) Veredito estruturado obrigatório (Tese · Maior Risco · Gatilho · Stop · Tamanho da Mão · Veredito)
 * Zero Supabase extra · 100% compatível com desktop, iPhone e testes unitários. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioConselhoDebate = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const fmtPct = (v, d = 1) => (v == null || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(d).replace('.', ',')}%`);
  const fmtBrl = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  /** Analisa trades encerrados do usuário para gerar Memória Reflexiva + alerta Anti-Tilt. */
  function memoriaReflexiva(ticker, trades) {
    const tk = String(ticker || '').trim().toUpperCase();
    const lista = (Array.isArray(trades) ? trades : []).filter((t) => t && Number.isFinite(Number(t.res ?? t.pnl ?? t.pl)));
    const pnlDe = (t) => Number(t.res ?? t.pnl ?? t.pl ?? 0);
    const ordenados = [...lista].sort((a, b) => String(b.d || b.data || b.em || '').localeCompare(String(a.d || a.data || a.em || '')));

    let stopsSeguidos = 0;
    for (const t of ordenados) {
      if (pnlDe(t) < 0) stopsSeguidos++;
      else break;
    }

    const doAtivo = tk
      ? ordenados.filter((t) => String(t.ativo || t.tk || t.ticker || t.a || '').trim().toUpperCase() === tk)
      : [];
    const nAtivo = doAtivo.length;
    const winsAtivo = doAtivo.filter((t) => pnlDe(t) > 0).length;
    const pnlAtivo = doAtivo.reduce((acc, t) => acc + pnlDe(t), 0);
    const licoes = doAtivo
      .map((t) => String(t.erro || t.nota || t.obs || t.licao || t.motivo || '').trim())
      .filter((s) => s.length >= 6)
      .slice(0, 3);

    return {
      ticker: tk,
      nAtivo,
      winsAtivo,
      acertoPct: nAtivo ? Math.round((winsAtivo / nAtivo) * 100) : null,
      pnlAtivo,
      stopsSeguidos,
      antiTilt: stopsSeguidos >= 2,
      licoes,
    };
  }

  /** Avalia risco real da operação cruzando Carteira, Memória, Sentimento e Agenda 48h. */
  function avaliarComiteRisco({ ticker, setor = '', carteiraPos = [], trades = [], sentimento = null, agendaEvs = [], agoraMs = Date.now(), riscoCarteira } = {}) {
    const tk = String(ticker || '').trim().toUpperCase();
    const sec = String(setor || '').trim().toLowerCase();
    const pos = Array.isArray(carteiraPos) ? carteiraPos : [];
    const hitPos = pos.find((p) => String(p?.tk || p?.ticker || p?.ativo || '').toUpperCase() === tk);
    const pesoAtivo = hitPos ? Number(hitPos.peso || 0) : 0;
    const pesoSetor = sec
      ? pos.filter((p) => String(p?.setor || '').trim().toLowerCase() === sec).reduce((s, p) => s + (Number(p?.peso) || 0), 0)
      : 0;

    const mem = memoriaReflexiva(tk, trades);
    const alertas = [];
    let severidade = 0; // 0 = livre, 1 = cautela (meia mão), 2+ = veto / aguardar

    if (pesoAtivo >= 12) {
      alertas.push(`Ativo já representa ${fmtPct(pesoAtivo)} da carteira (concentração elevada).`);
      severidade += 2;
    } else if (pesoAtivo >= 7) {
      alertas.push(`Ativo já está na carteira com ${fmtPct(pesoAtivo)} de peso.`);
      severidade += 1;
    }

    if (pesoSetor >= 28) {
      alertas.push(`Setor "${setor}" já ocupa ${fmtPct(pesoSetor)} da carteira.`);
      severidade += 1;
    }

    if (mem.stopsSeguidos >= 3) {
      alertas.push(`Anti-Tilt: ${mem.stopsSeguidos} stops seguidos no diário — reduza drasticamente o risco.`);
      severidade += 2;
    } else if (mem.stopsSeguidos === 2) {
      alertas.push('Anti-Tilt: 2 stops seguidos recentes — opere com meia mão.');
      severidade += 1;
    }

    if (mem.nAtivo >= 3 && mem.acertoPct != null && mem.acertoPct < 35 && mem.pnlAtivo < 0) {
      alertas.push(`Histórico desfavorável em ${tk}: ${mem.acertoPct}% de acerto em ${mem.nAtivo} trades (${fmtBrl(mem.pnlAtivo)}).`);
      severidade += 1;
    }

    const sntVal = sentimento?.b3?.valor ?? sentimento?.eua?.valor ?? null;
    if (sntVal != null && Number.isFinite(Number(sntVal))) {
      const v = Number(sntVal);
      if (v <= 20) { alertas.push(`Medo Extremo (${Math.round(v)}/100): volatilidade elevada — prefira entrada fracionada.`); severidade += 1; }
      else if (v >= 82) { alertas.push(`Ganância Extrema (${Math.round(v)}/100): risco de topo / rompimento esticado.`); severidade += 1; }
    }

    const macroProx = (Array.isArray(agendaEvs) ? agendaEvs : [])
      .filter((e) => {
        const ms = Date.parse(e?.em || '');
        if (!Number.isFinite(ms)) return false;
        const diff = ms - agoraMs;
        return diff > 0 && diff <= 48 * 36e5 && Number(e?.imp || 0) >= 1 && /copom|selic|fomc|fed|payroll|cpi|ipca|pce/i.test(String(e?.t || e?.orig || ''));
      })
      .slice(0, 2)
      .map((e) => String(e.t || e.orig || '').trim());

    if (macroProx.length) {
      alertas.push(`Evento macro de alto impacto em até 48h: ${macroProx.join(' · ')}.`);
      severidade += 1;
    }

    /* v1434: motor único de risco da carteira. Só pesa quando o cálculo do Início existe e é da carteira atual. */
    const rc = riscoCarteira === undefined ? (w.DiarioRiscoCarteira?.ultimo?.() || null) : riscoCarteira;
    let riscoCart = null;
    if (rc && !rc.erro) {
      const juntos = (Array.isArray(rc.pares) ? rc.pares : []).filter((p) => p && (p[0] === tk || p[1] === tk)).map((p) => [p[0] === tk ? p[1] : p[0], Number(p[2])]);
      const at = (Array.isArray(rc.ativos) ? rc.ativos : []).find((a) => a?.tk === tk) || null;
      const oculto = at && Number.isFinite(at.pesoRisco) && Number.isFinite(at.pesoValor) && at.pesoRisco - at.pesoValor >= 10;
      if (juntos.length) alertas.push(`${tk} anda junto com ${juntos.slice(0, 3).map(([o, c]) => `${o} (correlação ${c.toFixed(2).replace('.', ',')})`).join(', ')} na carteira: aumentar a posição concentra a mesma aposta.`);
      if (oculto) alertas.push(`${tk} é ${fmtPct(at.pesoValor)} do valor, mas responde por ${fmtPct(at.pesoRisco)} do risco da carteira.`);
      if (juntos.length || oculto) severidade += 1;
      riscoCart = { pares: juntos, pesoValor: at?.pesoValor ?? null, pesoRisco: at?.pesoRisco ?? null, ate: rc.ate || null, amostra: rc.amostra || null };
    }

    const vereditoRisco = severidade >= 3 ? 'VETADO / AGUARDAR' : severidade >= 1 ? 'MEIA MÃO' : 'MÃO CHEIA (DENTRO DO PLANO)';
    return { ticker: tk, pesoAtivo, pesoSetor, memoria: mem, sntVal, macroProx, alertas, severidade, vereditoRisco, riscoCarteira: riscoCart };
  }

  /** Monta o prompt estruturado de Debate Adversarial (TradingAgents) com contexto real do usuário. */
  function montarPromptDebate(ticker, av = null, risco = null) {
    const tk = String(ticker || av?.ticker || '').trim().toUpperCase();
    const linhasDados = [];
    if (av) {
      if (av.empresa) linhasDados.push(`Ativo: ${tk} (${av.empresa}${av.setor ? ' · ' + av.setor : ''})`);
      if (av.preco != null) linhasDados.push(`Preço atual: ${fmtBrl(av.preco)}${av.nota != null ? ` · Nota Research: ${Math.round(Number(av.nota) * 25)} de 100` : ''}${av.margem != null ? ` · Margem p/ justo: ${fmtPct(av.margem)}` : ''}${av.dy != null ? ` · DY: ${fmtPct(av.dy)}` : ''}`);
      if (av.graham?.fatos?.length) linhasDados.push(`Fatos fundamentalistas: ${av.graham.fatos.join(' · ')}`);
      if (av.livermore?.fatos?.length) linhasDados.push(`Fatos técnicos: ${av.livermore.fatos.join(' · ')}`);
      if (av.munger?.riscos?.length) linhasDados.push(`Riscos numéricos detectados: ${av.munger.riscos.join(' | ')}`);
    } else {
      linhasDados.push(`Ativo analisado: ${tk}`);
    }

    const linhasRisco = [];
    if (risco) {
      linhasRisco.push(`Parecer prévio do Comitê de Risco local: ${risco.vereditoRisco}`);
      if (risco.pesoAtivo > 0) linhasRisco.push(`Posição atual na minha carteira: ${fmtPct(risco.pesoAtivo)} (setor: ${fmtPct(risco.pesoSetor)})`);
      if (risco.memoria?.nAtivo > 0) {
        linhasRisco.push(`Minha Memória Reflexiva em ${tk}: ${risco.memoria.nAtivo} trades encerrados, ${risco.memoria.acertoPct}% de acerto, resultado ${fmtBrl(risco.memoria.pnlAtivo)}.`);
        if (risco.memoria.licoes.length) linhasRisco.push(`Minhas anotações anteriores em ${tk}: "${risco.memoria.licoes.join('" | "')}"`);
      }
      if (risco.alertas.length) linhasRisco.push(`Alertas ativos de risco: ${risco.alertas.join(' | ')}`);
    }

    /* v1437: tese registrada pelo usuário e mudanças vistas pelo Monitor de Teses (sem recomendação automática). */
    let linhasTese = [];
    try { linhasTese = w.DiarioTeses?.paraConselhoTk?.(tk) || []; } catch { linhasTese = []; }
    /* v1446: o mesmo pacote do cérebro central que a revisão de teses usa (preço justo oficial, eventos com grau de verificação, Áurea, estado da tese). */
    let linhasCentral = [];
    try { const t = w.DiarioCentralModulos?.textoConselho?.(tk); linhasCentral = t ? String(t).split('\n').filter(Boolean).slice(0, 20) : []; } catch { linhasCentral = []; }

    /* v1520: Motor Macro, Confluência Transversal e Cobertura de Evidências */
    const linhasArquitetura = [];
    let coberturaBaixa = false;
    try {
      const macro = w.DiarioMacroContext?.snapshot?.();
      if (macro) {
        linhasArquitetura.push(`Regime Macro: ${macro.regime} (estresse ${macro.estressePts}/100 · cobertura ${macro.coberturaPct}% · confiança ${macro.confianca})`);
        if (macro.alertas?.length) linhasArquitetura.push(`Alertas Macro: ${macro.alertas.join(' | ')}`);
      }
      const conf = w.DiarioConfluenciaMaster?.avaliar?.(tk, { av, macro });
      if (conf) {
        const resumoPilares = (conf.pilares || []).map((p) => `${p.nome}: ${p.score}/100 (${p.sinal})`).join(' · ');
        linhasArquitetura.push(`Confluência Transversal: ${conf.scoreTotal != null ? conf.scoreTotal + '/100' : 'N/D'} — ${conf.leitura} (cobertura ${conf.coberturaPct}% · confiança ${conf.confianca})`);
        if (resumoPilares) linhasArquitetura.push(`Pilares auditados: ${resumoPilares}`);
        if (conf.divergencias?.length) linhasArquitetura.push(`Divergências detectadas: ${conf.divergencias.join(' | ')}`);
        if (conf.limitacoes?.length) linhasArquitetura.push(`Lacunas de dados: ${conf.limitacoes.join(' | ')}`);
        if (conf.coberturaPct < 50) coberturaBaixa = true;
      }
      const hub = w.DiarioRiskHub?.estadoTotal?.();
      if (hub?.limites) {
        linhasArquitetura.push(`Limites unificados de risco: ativo ≤ ${hub.limites.ativo}% · setor ≤ ${hub.limites.setor}% · top3 ≤ ${hub.limites.top3}% · Status Motor de Risco: ${hub.status.toUpperCase()} (fator mão ${hub.fatorMao})`);
        if (hub.alertas?.length) linhasArquitetura.push(`Alertas Motor Central de Risco (D/S/M + Carteira): ${hub.alertas.join(' | ')}`);
      }
    } catch (_) {}

    return [
      `Ative o MODO DEBATE DO CONSELHO (arquitetura TradingAgents v1520) para ${tk}. Use APENAS os dados reais abaixo sem inventar preços, múltiplos ou indicadores.`,
      'REGRAS ANTI-ANCORAGEM: cada especialista analisa sob sua própria metodologia a partir do pacote de evidências abaixo, sem copiar a conclusão de outro agente. Preserve divergências reais entre fundamento, técnica e macro.',
      ...(coberturaBaixa ? ['TRAVA DE EVIDÊNCIA: a cobertura de dados está abaixo de 50%. Declare explicitamente as lacunas e NÃO aprove "Mão Cheia" sem evidência suficiente.'] : []),
      '',
      '=== DOSSIÊ DO ATIVO ===',
      ...linhasDados,
      ...(linhasArquitetura.length ? ['', '=== REGIME MACRO, CONFLUÊNCIA & COBERTURA DE EVIDÊNCIAS ===', ...Array.from(new Set(linhasArquitetura))] : []),
      ...(linhasRisco.length ? ['', '=== COMITÊ DE RISCO & MEMÓRIA REFLEXIVA DO TRADER ===', ...linhasRisco] : []),
      ...(linhasCentral.length ? ['', '=== CONTEXTO COMPARTILHADO (CÉREBRO CENTRAL) ===', ...linhasCentral, 'Eventos marcados como NÃO confirmados são alegações, não fatos.'] : []),
      ...(linhasTese.length ? ['', '=== MINHA TESE REGISTRADA ===', ...linhasTese, 'Diga se os dados e as mudanças acima confirmam, enfraquecem ou invalidam a minha tese, ponto a ponto. Uma mudança de indicador sozinha não é motivo para comprar ou vender.'] : []),
      '',
      'Estruture a resposta EXATAMENTE nestas 4 seções curtas e objetivas:',
      '1) 🐂 TOURO (Graham + Livermore): melhor argumento pró-operação com base em fundamentos, tendência e assimetria (citando apenas números presentes no pacote).',
      '2) 🐻 URSO (Charlie Munger): refute ponto a ponto o Touro de forma independente, aponte o ponto mais frágil da tese, riscos ocultos, lacunas de cobertura e vieses.',
      '3) 🛡️ COMITÊ DE RISCO (Poder de Veto): avalie limites unificados da carteira (ativo ≤ 20%, setor ≤ 35%), histórico/anti-tilt do trader, regime macro e eventos próximos — defina se permite mão cheia, reduz para meia mão ou veta.',
      '4) 📋 VEREDITO FINAL (Áurea · Gestora — Juíza baseada em evidências): conteste qualquer agente que tenha extrapolado os dados e entregue exatamente o cartão:',
      '   • Tese (1 linha): ...',
      '   • Maior Risco: ...',
      '   • Gatilho de Entrada: ...',
      '   • Stop / Invalidação: ...',
      '   • Tamanho da Mão: [Mão Cheia | Meia Mão | Fora]',
      '   • Veredito: [APROVADO | MEIA MÃO | AGUARDAR | VETADO]',
    ].join('\n');
  }

  function coletarContextoLocal(ticker, av) {
    let carteiraPos = [];
    try {
      const calc = typeof w.carCalc === 'function' ? w.carCalc() : null;
      // v1696: com o setor da mesma base do Research; antes o limite por setor nunca disparava.
      carteiraPos = w.DiarioAnalisesPlus?.carteiraSetores?.(calc) || [...(calc?.BR?.pos || []), ...(calc?.US?.pos || [])];
    } catch (_) {}
    let trades = [];
    try {
      const st = w.S || (typeof S !== 'undefined' ? S : null);
      trades = Array.isArray(st?.trades) ? st.trades : (Array.isArray(st?.ops) ? st.ops : []);
    } catch (_) {}
    const snap = w.DiarioTerminalSnapshot?.peek?.() || null;
    let sentimento = null;
    try {
      sentimento = snap?.bruto?.sentimento || w.DiarioPublico?.peek?.('/v1/sentimento') || JSON.parse(w.localStorage?.getItem('diario-snt') || 'null');
    } catch (_) {}
    let agendaEvs = [];
    try {
      const ag = snap?.bruto?.agenda || w.DiarioPublico?.peek?.('/v1/agenda?semana=0');
      const rawEvs = Array.isArray(ag?.eventos) ? ag.eventos : [];
      const seenEv = new Set();
      agendaEvs = rawEvs.filter((ev) => {
        const k = [ev?.at || ev?.data || ev?.h || '', ev?.titulo || ev?.evento || ev?.nome || ''].join('|').toLowerCase().trim();
        if (!k || seenEv.has(k)) return false;
        seenEv.add(k);
        return true;
      });
    } catch (_) {}
    return avaliarComiteRisco({ ticker, setor: av?.setor || '', carteiraPos, trades, sentimento, agendaEvs });
  }

  function promptDoAtivo(tk) {
    const av = w.DiarioAnalisesPlus?.avaliarAtivo?.(tk) || null;
    return montarPromptDebate(tk, av, coletarContextoLocal(tk, av));
  }

  // v1507: na Mesa Redonda o debate responde na própria tela da Mesa, não no chat da Áurea.
  function debateNaMesa(ticker) {
    const tk = String(ticker || '').trim().toUpperCase() || 'PETR4';
    const naAba = w.DiarioConselhoAba1507?.perguntar;
    if (typeof naAba !== 'function') return dispararDebate(tk);
    void naAba(promptDoAtivo(tk), { titulo: 'Debate Touro × Urso + Risco · ' + tk, aba: 'mesa', mesaTk: tk });
  }

  function dispararDebate(ticker) {
    const tk = String(ticker || '').trim().toUpperCase();
    if (!tk) return;
    const prompt = promptDoAtivo(tk);
    w.TraderChat?.open?.();
    if (typeof w.ecoPergunta === 'function') void w.ecoPergunta(prompt, { pergunta: prompt });
    else if (typeof ecoPergunta === 'function') void ecoPergunta(prompt, { pergunta: prompt });
  }

  const d = w.document;
  if (d && d.addEventListener) {
    const injetarBotoes = () => {
      const app = d.querySelector('#app:not(.v503-fantasma)');
      if (!app) return;
      // 1) Ficha de Ativo / FII no Research
      const acoesSec = app.querySelector('#ap-root .ap-acoes-sec');
      const tkRef = app.querySelector('#ap-root [data-ap-cetico]')?.dataset?.apCetico;
      if (acoesSec && tkRef && !acoesSec.querySelector('[data-debate-1363]')) {
        const bt = d.createElement('button');
        bt.type = 'button';
        bt.className = 'btn s ap-btn-acc';
        bt.setAttribute('data-debate-1363', tkRef);
        bt.textContent = '⚔️ Debate Touro × Urso';
        bt.title = 'Roda o Debate Adversarial (Graham+Livermore vs Munger + Comitê de Risco + Memória dos seus trades)';
        acoesSec.prepend(bt);
      }
      // 2) Mesa Redonda do Conselho em Research -> Conselho
      const mesaInp = app.querySelector('#an-mesa-tk');
      const mesaRun = app.querySelector('[data-an-mesa-run]');
      if (mesaInp && mesaRun && !mesaRun.parentElement.querySelector('[data-debate-mesa-1363]')) {
        const bt = d.createElement('button');
        bt.type = 'button';
        bt.className = 'btn s';
        bt.setAttribute('data-debate-mesa-1363', '1');
        bt.style.cssText = 'background:rgba(245,158,11,.15);border:1px solid rgba(245,158,11,.5);color:#FDE68A';
        bt.textContent = '⚔️ Debate Touro × Urso + Risco';
        mesaRun.insertAdjacentElement('afterend', bt);
      }
    };

    d.addEventListener('click', (e) => {
      const b1 = e.target?.closest?.('[data-debate-1363]');
      if (b1) { e.preventDefault(); e.stopPropagation(); dispararDebate(b1.getAttribute('data-debate-1363')); return; }
      const b2 = e.target?.closest?.('[data-debate-mesa-1363]');
      if (b2) {
        e.preventDefault();
        e.stopPropagation();
        const tk = d.getElementById('an-mesa-tk')?.value?.trim().toUpperCase() || 'PETR4';
        debateNaMesa(tk);
      }
    });
    d.addEventListener('diario:render', () => injetarBotoes()); // v1723: no mesmo desenho; um quadro depois, piscava
    // v1507: a tela do Conselho também se redesenha sozinha (dados chegando, resposta da Áurea); o botão do debate volta junto.
    d.addEventListener('diario:analises-render', () => w.requestAnimationFrame(injetarBotoes));
    d.addEventListener('click', (e) => {
      if (e.target?.closest?.('#ap-root, #an-root')) w.requestAnimationFrame(injetarBotoes);
    });
  }

  return Object.freeze({ versao: 1363, memoriaReflexiva, avaliarComiteRisco, montarPromptDebate, dispararDebate, debateNaMesa });
});
