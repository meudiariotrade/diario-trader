/* v1437 — Monitor de Teses de Investimento (etapa 2 da inteligência de carteira).
 * Você escreve a tese (motivo, indicadores, vantagens, crescimento, valuation, riscos, o que confirma e o que
 * invalida). O app guarda os números da empresa no dia da revisão e, a cada conferência, compara com o último
 * balanço anual (CVM ou SEC, via Cloudflare), os fatos relevantes da CVM e a data do próximo balanço.
 * Mudou algo importante → pede uma nova avaliação da tese. Nunca recomenda compra ou venda.
 * As teses ficam em S.cart.teses (sincronizadas com a carteira). O resultado da conferência fica só no aparelho.
 * Sem Supabase, sem timers: confere ao abrir (no máximo a cada 12 h) ou quando você toca em "Conferir agora". */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioTeses = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1437';
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const SCREENERS = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
  const DIAS_REVISAO = 180, DIAS_BALANCO = 14, TTL_CONFERENCIA = 12 * 3600e3;
  /* Quanto um número precisa piorar desde a última revisão para pedir atenção. */
  const LIMIARES = Object.freeze({ roePP: 5, margemPP: 3, lucroQueda: 0.25, receitaQueda: 0.1, alavancagemSobe: 1, dlplSobe: 0.3, dyCorte: 0.3, caixaMin: 0.6 });
  /* Campos de texto da tese, na ordem do formulário. */
  const CAMPOS = Object.freeze([
    ['motivo', 'Motivo do investimento', 'Por que essa empresa, em uma ou duas frases.'],
    ['indicadores', 'Indicadores que sustentam a tese', 'Ex.: ROE acima de 15%, dívida baixa, margem estável.'],
    ['vantagens', 'Vantagens competitivas', 'Marca, escala, custo, rede, regulação…'],
    ['crescimento', 'Perspectiva de crescimento', 'De onde vem o crescimento e em quanto tempo.'],
    ['valuation', 'Valuation e margem de segurança', 'Quanto acha que vale e com que folga comprou.'],
    ['riscos', 'Principais riscos', 'O que pode dar errado.'],
    ['confirma', 'Condições que confirmam a tese', 'O que você espera ver se estiver certo.'],
    ['invalida', 'Condições que invalidam a tese', 'O que faria você admitir que errou.'],
  ]);
  /* Métricas que podem virar gatilho numérico (valor digitado em % quando a métrica é percentual). */
  const METRICAS = Object.freeze({
    roe: { nome: 'ROE', pct: true },
    margem: { nome: 'Margem líquida', pct: true },
    alavancagem: { nome: 'Dívida líquida / EBITDA', pct: false, suf: 'x' },
    dlpl: { nome: 'Dívida líquida / patrimônio', pct: false, suf: 'x' },
    dy: { nome: 'Dividendos dos últimos 12 meses (DY)', pct: true },
    descontoGraham: { nome: 'Preço acima (+) ou abaixo (−) do valor de Graham', pct: true },
    conversaoCaixa: { nome: 'Lucro convertido em caixa (5 anos)', pct: true },
  });

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const tkNorm = (t) => String(t || '').trim().toUpperCase().replace(/\.SA$/, '');
  const ehBR = (tk) => /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(tk);
  const raiz = (tk) => (ehBR(tk) ? tk.slice(0, 4) : null);
  const hoje = (agora = Date.now()) => new Date(agora - 3 * 3600e3).toISOString().slice(0, 10);
  const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const num = (v, c = 1) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const fmtM = (m, v) => (v == null || !fin(v) ? '—' : METRICAS[m]?.pct ? num(v * 100, 1) + '%' : num(v, 2) + (METRICAS[m]?.suf || ''));
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- dados da tese ---------------- */
  function limpaTexto(s, max = 1200) { return String(s ?? '').replace(/\r/g, '').trim().slice(0, max); }
  function normalizarGatilhos(lista) {
    return (Array.isArray(lista) ? lista : []).map((g) => ({ m: String(g?.m || ''), op: g?.op === '>' ? '>' : '<', v: String(g?.v ?? '').trim() === '' ? NaN : Number(String(g.v).replace(',', '.')), tipo: g?.tipo === 'confirma' ? 'confirma' : 'invalida' }))
      .filter((g) => METRICAS[g.m] && fin(g.v)).slice(0, 6);
  }
  /* Monta (ou atualiza) o registro guardado. Nada aqui busca dados nem decide compra ou venda. */
  function montarTese(dados, anterior = null, agora = Date.now()) {
    const tk = tkNorm(dados?.tk || anterior?.tk);
    if (!/^[A-Z0-9.-]{1,12}$/.test(tk)) throw Error('Informe o ativo (ex.: WEGE3 ou AAPL).');
    const t = {
      id: anterior?.id || 'ts-' + agora.toString(36) + Math.random().toString(36).slice(2, 6),
      tk, empresa: limpaTexto(dados?.empresa ?? anterior?.empresa, 120),
      criada: anterior?.criada || hoje(agora), revisada: anterior?.revisada || hoje(agora), u: agora,
      status: anterior?.status === 'arquivada' ? 'arquivada' : 'ativa',
      gatilhos: normalizarGatilhos(dados?.gatilhos ?? anterior?.gatilhos),
      base: anterior?.base || null,
      conselho: anterior?.conselho || null,
    };
    for (const [k] of CAMPOS) t[k] = limpaTexto(dados?.[k] ?? anterior?.[k]);
    if (!t.motivo) throw Error('Escreva o motivo do investimento.');
    if (!t.invalida && !t.gatilhos.some((g) => g.tipo === 'invalida')) throw Error('Diga o que invalidaria a tese (em texto ou num gatilho numérico).');
    return t;
  }
  /* Lista ativa a partir do mapa guardado (excluídas ficam só como marca para a sincronização não ressuscitar). */
  function listar(mapa, { arquivadas = false } = {}) {
    return Object.values(mapa && typeof mapa === 'object' ? mapa : {}).filter((t) => t && t.id && !t.excluida && (arquivadas || t.status !== 'arquivada'))
      .sort((a, b) => String(a.tk).localeCompare(String(b.tk)));
  }

  /* ---------------- números da empresa ---------------- */
  /* Recebe o resultado de DiarioHistoricoFundamentos.carregar(tk) e devolve só o que a tese acompanha. */
  function extrair(carga) {
    const c = carga?.c, meta = carga?.meta || {};
    const s = Array.isArray(c?.serie) ? c.serie : [];
    const u = s[s.length - 1];
    if (!u) return null;
    const ant = s[s.length - 2] || null;
    const alav = (x) => (x && fin(x.dl) && x.ebitda > 0 ? x.dl / x.ebitda : null);
    return {
      ano: u.ano, roe: u.roe ?? null, margem: u.margem ?? null, dlpl: u.dlpl ?? null, alavancagem: alav(u),
      receita: u.rec ?? null, lucro: u.luc ?? null, receitaAnt: ant?.rec ?? null, lucroAnt: ant?.luc ?? null,
      dy: c.atual?.dy ?? null, preco: c.atual?.preco ?? null,
      descontoGraham: fin(c.descontoMedio) ? c.descontoMedio : fin(c.desconto) ? c.desconto : null,
      conversaoCaixa: c.qualidade?.conversaoCaixa ?? null,
      dividaTendencia: c.qualidade?.divida?.tendencia || null,
      nome: meta.nome || null, setor: meta.setor || null,
      fonte: carga?.us ? 'SEC (10-K), via Cloudflare' : 'CVM (DFP), via Cloudflare', geradoEm: meta.gerado_em || null,
      em: Date.now(),
    };
  }

  /* ---------------- avaliação (puro) ---------------- */
  function compara(m, a, op, v) {
    if (!fin(a)) return null;
    const x = METRICAS[m]?.pct ? a * 100 : a;
    return op === '>' ? x > v : x < v;
  }
  /* tese + { atual (extrair), fatos [{categoria, assunto, entrega, link}], balanco {data,dias}, agora } */
  function avaliar(tese, { atual = null, fatos = [], balanco = null, erro = null, agora = Date.now() } = {}) {
    const itens = [], b = tese?.base || null;
    const add = (tipo, nivel, texto, extra = {}) => itens.push({ tipo, nivel, texto, ...extra });
    if (erro) add('dados', 'info', erro);
    if (atual && b) {
      if (fin(atual.ano) && fin(b.ano) && atual.ano > b.ano) add('balanco', 'info', `Saiu o balanço anual de ${atual.ano} desde a última revisão (a tese foi revisada com o de ${b.ano}).`);
      const pp = (x) => num(x * 100, 1) + '%';
      if (fin(atual.roe) && fin(b.roe) && (b.roe - atual.roe) * 100 >= LIMIARES.roePP) add('fundamento', 'medio', `ROE caiu de ${pp(b.roe)} para ${pp(atual.roe)}.`);
      if (fin(atual.margem) && fin(b.margem) && (b.margem - atual.margem) * 100 >= LIMIARES.margemPP) add('fundamento', 'medio', `Margem líquida caiu de ${pp(b.margem)} para ${pp(atual.margem)}.`);
      if (fin(atual.lucro) && fin(b.lucro)) {
        if (b.lucro > 0 && atual.lucro <= 0) add('fundamento', 'alto', `A empresa passou a ter prejuízo no exercício de ${atual.ano}.`);
        else if (b.lucro > 0 && atual.lucro / b.lucro - 1 <= -LIMIARES.lucroQueda) add('fundamento', 'medio', `Lucro anual caiu ${num((1 - atual.lucro / b.lucro) * 100, 0)}% desde a última revisão.`);
      }
      if (fin(atual.receita) && fin(b.receita) && b.receita > 0 && atual.receita / b.receita - 1 <= -LIMIARES.receitaQueda) add('fundamento', 'medio', `Receita anual caiu ${num((1 - atual.receita / b.receita) * 100, 0)}% desde a última revisão.`);
      if (fin(atual.alavancagem) && fin(b.alavancagem) && atual.alavancagem - b.alavancagem >= LIMIARES.alavancagemSobe) add('endividamento', 'medio', `Dívida líquida subiu de ${num(b.alavancagem, 1)} para ${num(atual.alavancagem, 1)} vezes o EBITDA.`);
      else if (fin(atual.dlpl) && fin(b.dlpl) && atual.dlpl - b.dlpl >= LIMIARES.dlplSobe) add('endividamento', 'medio', `Dívida líquida subiu de ${num(b.dlpl, 2)} para ${num(atual.dlpl, 2)} vezes o patrimônio.`);
      if (fin(atual.dy) && fin(b.dy) && b.dy >= 0.01 && atual.dy / b.dy - 1 <= -LIMIARES.dyCorte) add('proventos', 'medio', `Dividendos dos últimos 12 meses caíram de ${pp(b.dy)} para ${pp(atual.dy)} do preço.`);
      if (fin(atual.conversaoCaixa) && fin(b.conversaoCaixa) && b.conversaoCaixa >= 0.9 && atual.conversaoCaixa < LIMIARES.caixaMin) add('fundamento', 'medio', `Só ${num(atual.conversaoCaixa * 100, 0)}% do lucro virou caixa nos últimos 5 anos (era ${num(b.conversaoCaixa * 100, 0)}%).`);
      if (fin(atual.descontoGraham) && fin(b.descontoGraham) && b.descontoGraham < 0 && atual.descontoGraham >= 0.1) add('valuation', 'medio', `A margem de segurança pelo valor de Graham acabou: o preço está ${num(atual.descontoGraham * 100, 0)}% acima do valor calculado (estava ${num(-b.descontoGraham * 100, 0)}% abaixo).`);
    }
    if (atual) for (const g of tese?.gatilhos || []) {
      const hit = compara(g.m, atual[g.m], g.op, g.v);
      const alvo = num(g.v, METRICAS[g.m].pct ? 1 : 2) + (METRICAS[g.m].pct ? '%' : METRICAS[g.m].suf || '');
      if (hit === true) add(g.tipo === 'invalida' ? 'invalida' : 'confirma', g.tipo === 'invalida' ? 'alto' : 'info',
        `${g.tipo === 'invalida' ? 'Condição de invalidação atingida' : 'Condição de confirmação atingida'}: ${METRICAS[g.m].nome} ${g.op === '<' ? 'abaixo de' : 'acima de'} ${alvo} (agora ${fmtM(g.m, atual[g.m])}).`);
      else if (hit === null) add('dados', 'info', `Sem dado de ${METRICAS[g.m].nome} na fonte para conferir o gatilho.`);
    }
    const desde = String(tese?.revisada || '');
    for (const f of Array.isArray(fatos) ? fatos : []) {
      if (desde && String(f.entrega || '').slice(0, 10) < desde) continue;
      const fato = /fato/i.test(f.categoria || '');
      add('evento', fato ? 'alto' : 'info', `${fato ? 'Fato relevante' : 'Comunicado ao mercado'} em ${dataBR(f.entrega)}: ${String(f.assunto || '').slice(0, 160)}`, { link: f.link || null });
    }
    const dias = tese?.revisada ? Math.floor((agora - Date.parse(tese.revisada + 'T12:00:00-03:00')) / 864e5) : null;
    if (fin(dias) && dias >= DIAS_REVISAO) add('prazo', 'medio', `A tese não é revisada há ${dias} dias.`);
    if (balanco && fin(balanco.dias) && balanco.dias <= DIAS_BALANCO) add('agenda', 'info', `Próximo balanço em ${dataBR(balanco.data)}${balanco.dias === 0 ? ' (hoje)' : ` (em ${balanco.dias} dia${balanco.dias === 1 ? '' : 's'})`}.`);
    const altos = itens.filter((x) => x.nivel === 'alto').length, medios = itens.filter((x) => x.nivel === 'medio').length;
    const status = altos || medios >= 2 ? 'revisar' : medios ? 'atencao' : 'ok';
    const ordem = { alto: 0, medio: 1, info: 2 };
    itens.sort((x, y) => ordem[x.nivel] - ordem[y.nivel]);
    return { id: tese?.id, tk: tese?.tk, status, itens, atual, em: agora };
  }
  const ROTULO = { revisar: 'Reavaliar a tese', atencao: 'Atenção', ok: 'Sem mudança importante', sem: 'Ainda não conferida' };

  /* Linhas para o Conselho (debate e comitê): só o que você escreveu e o que mudou, sem recomendação. */
  function paraConselho(tese, res) {
    if (!tese) return [];
    const L = [`Tese registrada por mim em ${tese.tk}${tese.empresa ? ' (' + tese.empresa + ')' : ''}, revisada em ${dataBR(tese.revisada)}.`];
    for (const [k, rot] of CAMPOS) if (tese[k]) L.push(`${rot}: ${tese[k].replace(/\s+/g, ' ').slice(0, 400)}`);
    for (const g of tese.gatilhos || []) L.push(`Gatilho (${g.tipo === 'invalida' ? 'invalida' : 'confirma'}): ${METRICAS[g.m].nome} ${g.op === '<' ? 'abaixo de' : 'acima de'} ${num(g.v, METRICAS[g.m].pct ? 1 : 2)}${METRICAS[g.m].pct ? '%' : METRICAS[g.m].suf || ''}.`);
    if (res?.itens?.length) L.push(`Mudanças detectadas pelo monitor (${dataBR(new Date(res.em).toISOString())}): ${res.itens.map((x) => x.texto).join(' | ')}`);
    return L;
  }

  /* ---------------- camada do aparelho ---------------- */
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = () => 'teses-monitor-v1437:' + dono();
  const ls = (f) => { try { return f(w.localStorage); } catch { return null; } };
  const estadoS = () => (typeof S !== 'undefined' && S && typeof S === 'object' ? S : w.S || null);
  function mapa() { const st = estadoS(); return st?.cart?.teses && typeof st.cart.teses === 'object' ? st.cart.teses : {}; }
  function gravar(t) {
    const st = estadoS();
    if (!st) throw Error('A carteira ainda não carregou.');
    st.cart ??= { lanc: [], px: {}, snap: {} };
    st.cart.teses = { ...(st.cart.teses && typeof st.cart.teses === 'object' ? st.cart.teses : {}), [t.id]: t };
    try { if (typeof save === 'function') save(); else w.save?.(); } catch {}
  }
  let resultados = ls((s) => JSON.parse(s.getItem(LS()) || 'null')) || { em: 0, porId: {} };
  const guardarRes = () => ls((s) => s.setItem(LS(), JSON.stringify(resultados)));
  let conferindo = false, ctrl = null;

  async function buscarFatos(rz, signal) {
    if (!rz.length) return [];
    const r = await fetch(PUB + '/v1/cvm-docs?r=' + encodeURIComponent(rz.join(',')), { credentials: 'omit', signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j?.itens)) throw Error('CVM indisponível');
    return j.itens;
  }
  async function numeros(tk) {
    const H = w.DiarioHistoricoFundamentos;
    if (!H?.carregar) throw Error('Histórico de balanços indisponível');
    return extrair(await H.carregar(tk, ehBR(tk) ? 'BR' : 'US'));
  }
  /* Confere todas as teses ativas. Grava a base de uma tese que ainda não tem (primeira leitura após o cadastro). */
  async function conferir({ forcar = false } = {}) {
    const lista = listar(mapa());
    if (!lista.length || conferindo) return resultados;
    if (!forcar && Date.now() - (resultados.em || 0) < TTL_CONFERENCIA && lista.every((t) => resultados.porId?.[t.id])) return resultados;
    conferindo = true; ctrl?.abort(); ctrl = new AbortController(); const sig = ctrl.signal;
    pintar();
    try {
      let fatos = [], erroFatos = null;
      try { fatos = await buscarFatos([...new Set(lista.map((t) => raiz(t.tk)).filter(Boolean))], sig); } catch (e) { if (sig.aborted) return resultados; erroFatos = 'Fatos relevantes da CVM indisponíveis agora.'; }
      const porId = {};
      for (let i = 0; i < lista.length; i += 3) {
        const parte = await Promise.all(lista.slice(i, i + 3).map((t) => numeros(t.tk).then((a) => ({ t, a }), (e) => ({ t, e }))));
        if (sig.aborted) return resultados;
        for (const { t, a, e } of parte) {
          let tese = t;
          if (a && !t.base) { tese = { ...t, base: a, u: Date.now() }; try { gravar(tese); } catch {} }
          const rz = raiz(t.tk);
          const res = avaliar(tese, {
            atual: a || null,
            fatos: rz ? fatos.filter((f) => f.raiz === rz) : [],
            balanco: w.DiarioAgendaAtivos?.proxBalanco?.(t.tk) || null,
            erro: e ? `Não consegui os balanços de ${t.tk} agora (${String(e.message || e).slice(0, 80)}).` : null,
          });
          if (erroFatos && rz) res.itens.push({ tipo: 'dados', nivel: 'info', texto: erroFatos });
          res.fonte = a ? `${a.fonte}${a.geradoEm ? ', arquivo de ' + dataBR(a.geradoEm) : ''}; exercício ${a.ano}` : null;
          porId[t.id] = res;
        }
      }
      resultados = { em: Date.now(), porId };
      guardarRes();
      return resultados;
    } finally { conferindo = false; pintar(); w.document?.dispatchEvent?.(new CustomEvent('diario:teses', { detail: { em: resultados.em } })); }
  }
  const resultado = (id) => resultados.porId?.[id] || null;
  function pendentes() {
    return listar(mapa()).map((t) => ({ t, r: resultado(t.id) })).filter((x) => x.r && x.r.status !== 'ok');
  }
  /* Marca a tese como revisada hoje: os números atuais viram a nova base. Só por toque seu. */
  async function marcarRevisada(id) {
    const t = mapa()[id];
    if (!t) return;
    let base = t.base;
    try { base = (await numeros(t.tk)) || base; } catch {}
    gravar({ ...t, revisada: hoje(), base, u: Date.now() });
    if (resultados.porId) delete resultados.porId[id];
    guardarRes();
  }
  function paraConselhoTk(tk) {
    const t = listar(mapa()).find((x) => x.tk === tkNorm(tk));
    return t ? paraConselho(t, resultado(t.id)) : [];
  }


  /* ---------------- v1439: revisão da tese pelo Conselho (sete lentes) ---------------- */
  const LENTES = Object.freeze([
    ['graham', 'Graham', 'Fundamentos e valuation'], ['helmer', 'Helmer', 'Vantagem competitiva'], ['munger', 'Munger', 'Riscos'],
    ['markowitz', 'Markowitz', 'Risco e alocação'], ['livermore', 'Livermore', 'Técnico e fluxo'], ['schwartz', 'Schwartz', 'Macro'], ['dalio', 'Dalio', 'Geopolítica'],
  ]);
  const SITUACAO = Object.freeze({ confirma: 'Confirma', mantem: 'Sem mudança', enfraquece: 'Enfraquece', invalida: 'Invalida', sem_dados: 'Faltam dados' });
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  /* Carteira para Markowitz e Dalio: pesos atuais (sem buscar nada) e o último cálculo de risco, se ainda vale. */
  function contextoCarteira(tk) {
    const RC = w.DiarioRiscoCarteira;
    if (!RC?.posAtual || !RC?.exposicao) return null;
    const pos = RC.posAtual() || [];
    const exp = RC.exposicao(pos);
    if (!exp?.n) return null;
    const p = pos.find((x) => tkNorm(x.tk) === tk);
    const peso = exp.porAtivo.find((x) => tkNorm(x.tk) === tk)?.peso ?? 0;
    const setor = p?.setor || '';
    const ult = RC.ultimo?.() || null;
    const a = ult?.ativos?.find((x) => tkNorm(x.tk) === tk) || null;
    const alertas = [...(exp.alertas || []), ...(ult?.alertas || [])].map((x) => x.texto).filter((t) => t && (t.includes(tk) || /setor|3 maiores/.test(t)));
    if (!p) alertas.unshift(`${tk} não está na carteira hoje.`);
    return {
      peso: r2(peso), setor, pesoSetor: r2(exp.porSetor.find(([k]) => k === setor)?.[1] ?? null), posicoes: exp.n, usdPct: r2(exp.usdPct),
      pesoRisco: r2(a?.pesoRisco), volAnual: r2(a?.volAnual),
      pares: (ult?.pares || []).filter(([x, y]) => tkNorm(x) === tk || tkNorm(y) === tk).map(([x, y, c]) => `${x} e ${y}: correlação ${num(c, 2)}`),
      alertas: [...new Set(alertas)].slice(0, 5), porPais: (exp.porPais || []).map(([k, v]) => `${k}: ${num(v, 1)}%`),
      fonte: 'Carteira do app' + (ult ? `; risco calculado em ${dataBR(new Date(ult.em - 3 * 3600e3).toISOString())}` : '; risco ainda não calculado hoje'),
    };
  }
  function contextoTecnico(tk) {
    try {
      const av = w.DiarioAnalisesPlus?.avaliarAtivo?.(tk);
      const fatos = (av?.livermore?.fatos || []).map(String).filter(Boolean);
      return fatos.length || fin(av?.preco) ? { preco: fin(av?.preco) ? av.preco : null, fatos, fonte: 'Análises do app (dados já carregados no aparelho)' } : null;
    } catch { return null; }
  }
  const MACRO = Object.freeze([['^BVSP', 'Ibovespa'], ['BRL=X', 'Dólar (R$)'], ['DX-Y.NYB', 'Índice do dólar (DXY)'], ['^GSPC', 'S&P 500'], ['^VIX', 'VIX'], ['BZ=F', 'Petróleo Brent'], ['GC=F', 'Ouro']]);
  function contextoMacro(agora = Date.now()) {
    const itens = [];
    for (const [k, nome] of MACRO) {
      try { const q = w.DiarioMarketData?.get?.(k); if (q && fin(q.px)) itens.push({ nome, valor: q.px, variacaoPct: fin(q.d1) ? q.d1 : null, data: q.priceAt || '' }); } catch {}
    }
    let agenda = [];
    try {
      const ev = w.DiarioPublico?.peek?.('/v1/agenda?semana=0')?.eventos || [];
      agenda = ev.filter((e) => { const ms = Date.parse(e?.em || ''); return fin(ms) && ms > agora && ms - agora <= 7 * 864e5 && Number(e?.imp || 0) >= 1; })
        .slice(0, 8).map((e) => `${dataBR(new Date(Date.parse(e.em) - 3 * 3600e3).toISOString())}: ${String(e.t || e.orig || '').slice(0, 120)}`);
    } catch {}
    return itens.length || agenda.length ? { itens, agenda, fonte: 'Cotações e agenda já carregadas no app' } : null;
  }
  /* Pedido enviado ao Conselho: a tese como você escreveu, os números da revisão e de hoje, o que mudou e o contexto. */
  function montarPedidoConselho(tese, res, ctx = {}) {
    const g = (tese.gatilhos || []).map((x) => `${x.tipo === 'invalida' ? 'Invalida' : 'Confirma'} se ${METRICAS[x.m]?.nome || x.m} ${x.op === '<' ? 'abaixo de' : 'acima de'} ${num(x.v, METRICAS[x.m]?.pct ? 1 : 2)}${METRICAS[x.m]?.pct ? '%' : METRICAS[x.m]?.suf || ''}`);
    const t = { tk: tese.tk, empresa: tese.empresa || res?.atual?.nome || '', setor: res?.atual?.setor || '', revisada: tese.revisada, gatilhos: g };
    for (const [k] of CAMPOS) t[k] = tese[k] || '';
    const pick = (o) => (o ? Object.fromEntries(['ano', 'roe', 'margem', 'dlpl', 'alavancagem', 'receita', 'lucro', 'dy', 'preco', 'descontoGraham', 'conversaoCaixa'].filter((k) => fin(o[k])).map((k) => [k, o[k]])) : null);
    return {
      tese: t,
      fundamentos: { base: pick(tese.base), atual: pick(res?.atual), fonte: res?.fonte || tese.base?.fonte || '' },
      mudancas: (res?.itens || []).filter((i) => i.tipo !== 'dados').map((i) => ({ texto: i.texto, nivel: i.nivel, tipo: i.tipo })),
      carteira: ctx.carteira || null, tecnico: ctx.tecnico || null, macro: ctx.macro || null,
      ...(ctx.central ? { central: ctx.central } : {}),
    };
  }
  /* v1446: campos extras do parecer (a favor, contra, riscos, impacto, horizontes, confiança, o que muda a opinião), só se vierem. */
  function extrasParecer(p, lim) {
    const o = {};
    for (const k of ['favoraveis', 'contrarios', 'riscos', 'muda_se']) { const v = lim(p[k], 3, 200); if (v.length) o[k] = v; }
    if (p.impacto) o.impacto = String(p.impacto).slice(0, 240);
    if (p.horizontes && typeof p.horizontes === 'object') { const h = {}; for (const k of ['curto', 'medio', 'longo']) if (['positivo', 'neutro', 'negativo', 'sem_dados'].includes(p.horizontes[k])) h[k] = p.horizontes[k]; if (Object.keys(h).length) o.horizontes = h; }
    if (['alta', 'media', 'baixa'].includes(p.confianca)) o.confianca = p.confianca;
    return o;
  }
  /* Guarda só o necessário da resposta na própria tese (sincroniza com a carteira). */
  function compactarRevisao(out, agora = Date.now()) {
    const r = out?.resultado;
    if (!r || !Array.isArray(r.pareceres)) return null;
    const lim = (a, n, m) => (Array.isArray(a) ? a : []).slice(0, n).map((x) => String(x).slice(0, m));
    return {
      em: agora, modelo: String(out.modelo || '').slice(0, 60), ia: out.fallback_deterministico !== true, rotulo: String(r.rotulo || '').slice(0, 60),
      sintese: String(r.sintese_aurea || '').slice(0, 1400),
      pareceres: r.pareceres.filter((p) => LENTES.some(([id]) => id === p.id)).map((p) => ({ id: p.id, situacao: SITUACAO[p.situacao] ? p.situacao : 'sem_dados', leitura: String(p.leitura || '').slice(0, 800), evidencias: lim(p.evidencias, 4, 220), lacunas: lim(p.lacunas, 3, 200), ...extrasParecer(p, lim) })),
      divergencias: (r.divergencias || []).slice(0, 4).map((x) => ({ a: x.a, b: x.b, tema: String(x.tema || '').slice(0, 120), posicao_a: String(x.posicao_a || '').slice(0, 360), posicao_b: String(x.posicao_b || '').slice(0, 360), por_que: String(x.por_que || '').slice(0, 360) })),
      concordancias: lim(r.concordancias, 4, 300),
      munger: { premissa: String(r.contestacao_munger?.premissa_mais_fragil || '').slice(0, 400), pior: String(r.contestacao_munger?.pior_cenario || '').slice(0, 400) },
      acompanhar: lim(r.o_que_acompanhar, 5, 220), perguntas: lim(r.perguntas_para_voce, 4, 200),
    };
  }
  /* v1446: mesmo pacote do cérebro central para os 7 especialistas (sem rede; vazio se o cérebro não carregou). */
  function contextoCentral(tk) {
    try { return w.DiarioCentralModulos?.pacoteConselho?.(tk) || null; } catch { return null; }
  }
  function token() {
    try { const s = (typeof SESS !== 'undefined' && SESS) || w.SESS; return String(s?.at || s?.access_token || ''); } catch { return ''; }
  }
  let ctrlConselho = null, revisando = null;
  /* Só por toque seu: envia a tese ao Conselho e guarda a revisão nela. */
  async function revisarNoConselho(id) {
    const t = mapa()[id];
    if (!t) return null;
    const tk = token();
    if (!tk) throw Error('Entre na sua conta para pedir a revisão do Conselho.');
    let res = resultado(id);
    if (!res?.atual) {
      let atual = null, erro = null;
      try { atual = await numeros(t.tk); } catch (e) { erro = `Não consegui os balanços de ${t.tk} agora.`; }
      res = avaliar(t, { atual, erro, balanco: w.DiarioAgendaAtivos?.proxBalanco?.(t.tk) || null });
    }
    const pedido = montarPedidoConselho(t, res, { carteira: contextoCarteira(t.tk), tecnico: contextoTecnico(t.tk), macro: contextoMacro(), central: contextoCentral(t.tk) });
    ctrlConselho?.abort(); ctrlConselho = new AbortController();
    const tempo = setTimeout(() => ctrlConselho?.abort(), 90000);
    let r, out;
    try {
      r = await fetch(SCREENERS + '/v1/aurea-tese', { method: 'POST', credentials: 'omit', signal: ctrlConselho.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(pedido) });
      out = await r.json().catch(() => null);
    } finally { clearTimeout(tempo); }
    if (!r.ok || !out?.ok) throw Error(out?.erro || 'O Conselho não respondeu agora. Tente de novo em instantes.');
    const conselho = compactarRevisao(out);
    if (!conselho) throw Error('A resposta do Conselho veio incompleta.');
    gravar({ ...mapa()[id], conselho, u: Date.now() });
    return conselho;
  }
  function revisaoHtml(t) {
    const c = t.conselho;
    if (!c) return '';
    const nome = (id) => LENTES.find(([k]) => k === id)?.[1] || id;
    const chips = LENTES.map(([id, n, foco]) => { const p = c.pareceres.find((x) => x.id === id); const st = p?.situacao || 'sem_dados'; return `<span class="ts-chip ts-s-${st}" title="${E(foco)}">${E(n)}: ${E(SITUACAO[st])}</span>`; }).join('');
    const par = LENTES.map(([id, n, foco]) => { const p = c.pareceres.find((x) => x.id === id); if (!p) return ''; return `<div class="ts-par ts-s-${p.situacao}"><b>${E(n)}</b> <span class="ts-mut">${E(foco)} · ${E(SITUACAO[p.situacao])}</span><p>${E(p.leitura)}</p>${p.evidencias.length ? `<small class="ts-mut">Dados citados: ${E(p.evidencias.join(' · '))}</small>` : ''}${p.lacunas.length ? `<small class="ts-mut">Faltou: ${E(p.lacunas.join(' · '))}</small>` : ''}</div>`; }).join('');
    const div = c.divergencias.length ? `<h4>Onde o Conselho diverge</h4>${c.divergencias.map((x) => `<div class="ts-div"><b>${E(x.tema)}</b><p><b>${E(nome(x.a))}:</b> ${E(x.posicao_a)}</p><p><b>${E(nome(x.b))}:</b> ${E(x.posicao_b)}</p>${x.por_que ? `<small class="ts-mut">${E(x.por_que)}</small>` : ''}</div>`).join('')}` : '<p class="ts-mut">Sem divergência material entre os especialistas que tinham dados.</p>';
    const mg = c.munger.premissa || c.munger.pior ? `<h4>Munger contesta</h4>${c.munger.premissa ? `<p>Premissa mais frágil: ${E(c.munger.premissa)}</p>` : ''}${c.munger.pior ? `<p>Pior cenário: ${E(c.munger.pior)}</p>` : ''}` : '';
    const lst = (tit, a) => (a.length ? `<h4>${tit}</h4><ul>${a.map((x) => `<li>${E(x)}</li>`).join('')}</ul>` : '');
    return `<details class="ts-cons"><summary>Revisão do Conselho em ${dataBR(new Date(c.em - 3 * 3600e3).toISOString())}${c.ia ? '' : ' (só com os dados, sem IA)'}</summary>` +
      `<p class="ts-sint">${E(c.sintese)}</p><div class="ts-chips">${chips}</div>${par}${div}${mg}${lst('Pontos em comum', c.concordancias)}${lst('Para você responder ao revisar a tese', c.perguntas)}${lst('O que acompanhar', c.acompanhar)}` +
      `<small class="ts-mut">${E(c.rotulo || '')}. Cada especialista lê só os dados enviados: tese, balanços da CVM ou SEC, carteira, cotações e agenda já carregadas. Não é recomendação de compra ou venda.</small></details>`;
  }

  /* ---------------- tela ---------------- */
  const d = w.document;
  let vista = 'lista', editando = null, gatTmp = [], msg = '', excluir = null;
  function itemHtml(it) {
    const cor = it.nivel === 'alto' ? 'ts-alto' : it.nivel === 'medio' ? 'ts-medio' : 'ts-info';
    return `<li class="${cor}">${E(it.texto)}${it.link && /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(it.link) ? ` <a href="${E(it.link)}" target="_blank" rel="noopener noreferrer">abrir na CVM</a>` : ''}</li>`;
  }
  function cartao(t) {
    const r = resultado(t.id), st = r ? r.status : 'sem';
    return `<article class="ts-card ts-${st}"><header><b>${E(t.tk)}</b>${t.empresa ? `<span>${E(t.empresa)}</span>` : ''}<em class="ts-badge">${E(ROTULO[st])}</em></header>` +
      `<p class="ts-mot">${E(t.motivo.slice(0, 220))}${t.motivo.length > 220 ? '…' : ''}</p>` +
      (r?.itens?.length ? `<ul class="ts-itens">${r.itens.map(itemHtml).join('')}</ul>` : '') +
      `<small class="ts-mut">Revisada em ${dataBR(t.revisada)}${t.base ? ` com o balanço de ${t.base.ano}` : ' · números de base ainda não lidos'}${r?.fonte ? ` · Fonte: ${E(r.fonte)}` : ''}${r ? ` · conferida em ${dataBR(new Date(r.em - 3 * 3600e3).toISOString())}` : ''}.</small>` +
      `<div class="ts-acoes"><button type="button" class="btn s" data-ts="revisada" data-id="${E(t.id)}">Marquei como revisada</button>` +
      `<button type="button" class="btn s" data-ts="editar" data-id="${E(t.id)}">Editar</button>` +
      `<button type="button" class="btn s" data-ts="revisao" data-id="${E(t.id)}"${revisando === t.id ? ' disabled' : ''}>${revisando === t.id ? 'O Conselho está revisando…' : t.conselho ? 'Nova revisão do Conselho' : 'Revisão do Conselho'}</button>` +
      (w.DiarioConselhoDebate?.dispararDebate ? `<button type="button" class="btn s" data-ts="conselho" data-id="${E(t.id)}">Debater no chat</button>` : '') +
      (excluir === t.id ? `<button type="button" class="btn s ts-perigo" data-ts="excluir-ok" data-id="${E(t.id)}">Confirmar exclusão</button>` : `<button type="button" class="btn s" data-ts="arquivar" data-id="${E(t.id)}">Arquivar</button><button type="button" class="btn s" data-ts="excluir" data-id="${E(t.id)}">Excluir</button>`) +
      `</div>${w.DiarioRadarEventos?.htmlAtivo?.(t.tk) || ''}${revisaoHtml(t)}</article>`;
  }
  function listaHtml() {
    const L = listar(mapa()), arq = listar(mapa(), { arquivadas: true }).filter((t) => t.status === 'arquivada');
    const pend = pendentes();
    return `<p class="ts-mut">${L.length ? `${L.length} tese${L.length === 1 ? '' : 's'} ativa${L.length === 1 ? '' : 's'}${pend.length ? ` · ${pend.length} pede${pend.length === 1 ? '' : 'm'} atenção` : ''}${resultados.em ? ` · última conferência em ${new Date(resultados.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}.` : 'Nenhuma tese registrada ainda. Registre por que você tem cada empresa e o que faria você mudar de ideia.'}</p>` +
      `<div class="ts-acoes"><button type="button" class="btn" data-ts="nova">Nova tese</button>${L.length ? `<button type="button" class="btn s" data-ts="conferir"${conferindo ? ' disabled' : ''}>${conferindo ? 'Conferindo…' : 'Conferir agora'}</button>` : ''}</div>` +
      (msg ? `<p class="ts-msg">${E(msg)}</p>` : '') +
      L.map(cartao).join('') +
      (arq.length ? `<details class="ts-arq"><summary>Arquivadas (${arq.length})</summary>${arq.map((t) => `<div class="ts-arq-l"><b>${E(t.tk)}</b> <span class="ts-mut">revisada em ${dataBR(t.revisada)}</span> <button type="button" class="btn s" data-ts="reativar" data-id="${E(t.id)}">Reativar</button></div>`).join('')}</details>` : '') +
      `<p class="ts-mut ts-rodape">O monitor compara o último balanço anual (CVM ou SEC), os fatos relevantes da CVM dos últimos 7 dias e a data do próximo balanço com os números do dia da sua revisão. Ele avisa quando algo muda; quem decide se a tese continua de pé é você. Nenhum aviso é recomendação de compra ou venda.</p>`;
  }
  function gatilhoLinha(g, i) {
    return `<div class="ts-gat" data-gat="${i}"><select data-g="tipo" aria-label="Tipo do gatilho"><option value="invalida"${g.tipo !== 'confirma' ? ' selected' : ''}>Invalida se</option><option value="confirma"${g.tipo === 'confirma' ? ' selected' : ''}>Confirma se</option></select>` +
      `<select data-g="m" aria-label="Indicador">${Object.entries(METRICAS).map(([k, m]) => `<option value="${k}"${g.m === k ? ' selected' : ''}>${E(m.nome)}</option>`).join('')}</select>` +
      `<select data-g="op" aria-label="Comparação"><option value="<"${g.op !== '>' ? ' selected' : ''}>abaixo de</option><option value=">"${g.op === '>' ? ' selected' : ''}>acima de</option></select>` +
      `<input data-g="v" inputmode="decimal" value="${fin(g.v) ? String(g.v).replace('.', ',') : typeof g.v === 'string' ? E(g.v) : ''}" placeholder="valor (% ou vezes)" aria-label="Valor">` +
      `<button type="button" class="btn s" data-ts="rm-gat" data-i="${i}" aria-label="Remover gatilho">✕</button></div>`;
  }
  function formHtml() {
    const t = editando ? mapa()[editando] : null;
    return `<form class="ts-form" data-ts-form onsubmit="return false">` +
      `<div class="ts-2"><label>Ativo<input name="tk" value="${E(t?.tk || '')}" placeholder="WEGE3" autocapitalize="characters" required${t ? ' readonly' : ''}></label>` +
      `<label>Empresa<input name="empresa" value="${E(t?.empresa || '')}" placeholder="WEG"></label></div>` +
      CAMPOS.map(([k, rot, dica]) => `<label>${E(rot)}<textarea name="${k}" rows="${k === 'motivo' || k === 'invalida' ? 3 : 2}" placeholder="${E(dica)}">${E(t?.[k] || '')}</textarea></label>`).join('') +
      `<fieldset><legend>Gatilhos numéricos (opcional)</legend><p class="ts-mut">Conferidos com o último balanço. Percentuais em % (ex.: 12 para ROE de 12%); dívida em vezes.</p><div data-ts-gats>${gatTmp.map(gatilhoLinha).join('')}</div>` +
      `${gatTmp.length < 6 ? '<button type="button" class="btn s" data-ts="add-gat">Adicionar gatilho</button>' : ''}</fieldset>` +
      (msg ? `<p class="ts-msg">${E(msg)}</p>` : '') +
      `<div class="ts-acoes"><button type="button" class="btn" data-ts="salvar">Salvar tese</button><button type="button" class="btn s" data-ts="cancelar">Cancelar</button></div>` +
      `<p class="ts-mut">Data da última revisão: ${t ? dataBR(t.revisada) + ' (use "Marquei como revisada" na lista para atualizar)' : 'hoje'}.</p></form>`;
  }
  function pintar() {
    const el = d?.getElementById('ts1437-corpo');
    if (el) el.innerHTML = vista === 'form' ? formHtml() : listaHtml();
    const b = d?.querySelector?.('[data-open-ts1437]');
    if (b) b.textContent = rotuloBotao();
    const ini = d?.getElementById('ts1437-inicio');
    if (ini) ini.innerHTML = inicioCorpo();
  }
  function lerGatilhos() {
    const f = d.querySelector('[data-ts-form]');
    gatTmp = [...(f?.querySelectorAll('[data-gat]') || [])].map((el) => ({ tipo: el.querySelector('[data-g="tipo"]').value, m: el.querySelector('[data-g="m"]').value, op: el.querySelector('[data-g="op"]').value, v: el.querySelector('[data-g="v"]').value }));
  }
  function abrir(id = null) {
    if (!d) return;
    d.getElementById('ts1437')?.remove();
    const ov = d.createElement('div');
    ov.id = 'ts1437'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Monitor de teses de investimento');
    ov.innerHTML = '<div class="ts-wrap"><div class="ts-topo"><b>Teses de investimento</b><button type="button" class="btn s" data-ts="fechar" aria-label="Fechar">✕</button></div><div id="ts1437-corpo"></div></div>';
    d.body.appendChild(ov);
    vista = 'lista'; msg = ''; excluir = null;
    if (id && mapa()[id]) { vista = 'form'; editando = id; gatTmp = [...(mapa()[id].gatilhos || [])]; }
    pintar();
    void conferir().catch(() => {});
  }
  function fechar() { ctrl?.abort(); ctrlConselho?.abort(); d?.getElementById('ts1437')?.remove(); }

  async function salvar() {
    const f = d.querySelector('[data-ts-form]');
    if (!f) return;
    lerGatilhos();
    const dados = Object.fromEntries([...f.querySelectorAll('input[name],textarea[name]')].map((el) => [el.name, el.value]));
    dados.gatilhos = gatTmp;
    const ant = editando ? mapa()[editando] : null;
    let t;
    try { t = montarTese(dados, ant); } catch (e) { msg = e.message; pintar(); return; }
    if (!ant) { try { t.base = await numeros(t.tk); } catch { t.base = null; } }
    try { gravar(t); } catch (e) { msg = e.message; pintar(); return; }
    msg = ant ? `Tese de ${t.tk} atualizada.` : `Tese de ${t.tk} registrada${t.base ? ` com os números do balanço de ${t.base.ano}` : '; os números de base entram na próxima conferência'}.`;
    vista = 'lista'; editando = null; gatTmp = [];
    if (resultados.porId) delete resultados.porId[t.id];
    pintar();
    void conferir({ forcar: true }).catch(() => {});
  }

  function rotuloBotao() {
    const n = pendentes().filter((x) => x.r.status === 'revisar').length;
    return '📌 Teses de investimento' + (n ? ` · ${n} para reavaliar` : '');
  }
  /* Linha do Início (painel da carteira): só lê a última conferência; confere sozinho no máximo a cada 12 h. */
  function inicioCorpo() {
    const L = listar(mapa());
    if (!L.length) return '';
    const p = pendentes(), rev = p.filter((x) => x.r.status === 'revisar');
    const txt = conferindo ? 'Conferindo as teses…' : !resultados.em ? `${L.length} tese${L.length === 1 ? '' : 's'} registrada${L.length === 1 ? '' : 's'}, ainda não conferida${L.length === 1 ? '' : 's'}.`
      : rev.length ? `${rev.length} tese${rev.length === 1 ? '' : 's'} pede${rev.length === 1 ? '' : 'm'} nova avaliação: ${rev.map((x) => E(x.t.tk)).join(', ')}.`
      : p.length ? `${p.length} tese${p.length === 1 ? '' : 's'} com ponto de atenção: ${p.map((x) => E(x.t.tk)).join(', ')}.` : `${L.length} tese${L.length === 1 ? '' : 's'} sem mudança importante.`;
    return `<p class="ts-ini${rev.length ? ' ts-ini-alto' : ''}">${txt} <button type="button" class="pc-btn ts-ini-b" data-open-ts1437-ini>Abrir teses</button></p>`;
  }
  function htmlInicio() {
    if (!listar(mapa()).length) return '';
    if (!conferindo && Date.now() - (resultados.em || 0) >= TTL_CONFERENCIA) setTimeout(() => { void conferir().catch(() => {}); }, 0);
    return `<h3 class="pc-h3">Teses de investimento</h3><div id="ts1437-inicio">${inicioCorpo()}</div>`;
  }

  if (d && d.addEventListener) {
    d.addEventListener('click', (e) => {
      if (e.target.closest?.('[data-open-ts1437],[data-open-ts1437-ini]')) { e.preventDefault(); abrir(); return; }
      const ov = d.getElementById('ts1437');
      if (!ov || !ov.contains(e.target)) return;
      if (e.target === ov) { fechar(); return; }
      const b = e.target.closest?.('[data-ts]');
      if (!b) return;
      const a = b.dataset.ts, id = b.dataset.id, t = id ? mapa()[id] : null;
      msg = '';
      if (a === 'fechar') return fechar();
      if (a === 'nova') { vista = 'form'; editando = null; gatTmp = []; return pintar(); }
      if (a === 'editar' && t) { vista = 'form'; editando = id; gatTmp = [...(t.gatilhos || [])]; return pintar(); }
      if (a === 'cancelar') { vista = 'lista'; editando = null; return pintar(); }
      if (a === 'add-gat') { lerGatilhos(); gatTmp.push({ tipo: 'invalida', m: 'roe', op: '<', v: NaN }); return pintar(); }
      if (a === 'rm-gat') { lerGatilhos(); gatTmp.splice(Number(b.dataset.i), 1); return pintar(); }
      if (a === 'salvar') { b.disabled = true; void salvar(); return; }
      if (a === 'conferir') { void conferir({ forcar: true }).catch(() => {}); return; }
      if (a === 'revisada' && t) { b.disabled = true; b.textContent = 'Lendo os números atuais…'; marcarRevisada(id).then(() => { msg = `Tese de ${t.tk} marcada como revisada hoje; os números atuais viraram a nova base.`; pintar(); }); return; }
      if (a === 'arquivar' && t) { gravar({ ...t, status: 'arquivada', u: Date.now() }); msg = `Tese de ${t.tk} arquivada.`; return pintar(); }
      if (a === 'reativar' && t) { gravar({ ...t, status: 'ativa', u: Date.now() }); msg = `Tese de ${t.tk} reativada.`; return pintar(); }
      if (a === 'excluir' && t) { excluir = id; return pintar(); }
      if (a === 'excluir-ok' && t) { gravar({ id, tk: t.tk, excluida: true, u: Date.now() }); excluir = null; msg = `Tese de ${t.tk} excluída.`; if (resultados.porId) delete resultados.porId[id]; guardarRes(); return pintar(); }
      if (a === 'conselho' && t) { fechar(); w.DiarioConselhoDebate?.dispararDebate?.(t.tk); }
      if (a === 'revisao' && t && !revisando) {
        revisando = id; pintar();
        revisarNoConselho(id).then((c) => { msg = c ? `Revisão do Conselho para ${t.tk} pronta${c.ia ? '' : ', só com os dados (a IA não respondeu agora)'}. Abra "Revisão do Conselho" no cartão.` : ''; })
          .catch((e) => { msg = e?.name === 'AbortError' ? 'Revisão do Conselho cancelada.' : String(e?.message || e); })
          .finally(() => { revisando = null; pintar(); });
      }
    });
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && d.getElementById('ts1437')) fechar(); });
    /* Botão na Carteira, ao lado das abas. Sair da Carteira e do Início cancela a conferência pendente. */
    const montarBotao = () => {
      const app = d.querySelector('#app:not(.v503-fantasma)');
      const alvo = app?.querySelector('.pf .pftabs');
      if (!alvo || app.querySelector('[data-open-ts1437]')) return;
      const bt = d.createElement('button');
      bt.type = 'button'; bt.className = 'btn s ts-botao'; bt.dataset.openTs1437 = '1'; bt.textContent = rotuloBotao();
      (app.querySelector('[data-open-ql1363]') || alvo).insertAdjacentElement('afterend', bt);
    };
    d.addEventListener('diario:render', () => {
      try { if (typeof tab !== 'undefined' && !['home', 'op', 'carteira', 'carteiras'].includes(tab) && !d.getElementById('ts1437')) ctrl?.abort(); } catch {}
      montarBotao(); /* v1723: no mesmo desenho; um quadro depois, o botão nascia preto no tema claro */
    });
    const css = d.createElement('style');
    css.textContent = `
#ts1437{position:fixed;inset:0;z-index:9620;background:rgba(4,7,13,.84);display:grid;place-items:center;padding:12px}
#ts1437 .ts-wrap{width:min(760px,100%);max-height:92vh;overflow:auto;background:#0F1420;border:1px solid #1E232E;border-radius:12px;padding:14px;color:#F8FAFC;font-variant-numeric:tabular-nums}
#ts1437 .ts-topo{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}#ts1437 .ts-topo b{font-size:16px}
#ts1437 .btn{min-height:40px}#ts1437 .ts-acoes{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.ts-mut{display:block;color:#94A3B8;font-size:12px;margin:6px 0}.ts-msg{color:#FDE68A;font-size:13px}
.ts-card{border:1px solid #1E232E;border-left:3px solid #64748B;border-radius:8px;padding:10px;margin:10px 0;background:#11141C}
.ts-card.ts-revisar{border-left-color:#EF4444}.ts-card.ts-atencao{border-left-color:#F59E0B}.ts-card.ts-ok{border-left-color:#10B981}
.ts-card header{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}.ts-card header span{color:#94A3B8;font-size:13px}
.ts-badge{margin-left:auto;font-style:normal;font-size:12px;padding:2px 8px;border-radius:10px;background:#1E232E}
.ts-revisar .ts-badge{background:rgba(239,68,68,.18);color:#FCA5A5}.ts-atencao .ts-badge{background:rgba(245,158,11,.18);color:#FDE68A}.ts-ok .ts-badge{background:rgba(16,185,129,.16);color:#6EE7B7}
.ts-mot{font-size:13px;margin:6px 0}.ts-itens{list-style:none;padding:0;margin:6px 0;font-size:13px}.ts-itens li{padding:4px 8px;border-left:3px solid #64748B;margin:4px 0}
.ts-itens .ts-alto{border-color:#EF4444}.ts-itens .ts-medio{border-color:#F59E0B}.ts-itens a{color:#93C5FD}
.ts-perigo{border-color:#EF4444!important;color:#FCA5A5!important}
.ts-form label{display:block;font-size:12px;color:#94A3B8;margin:8px 0}.ts-form input,.ts-form textarea,.ts-form select{width:100%;margin-top:4px;font-size:16px;min-height:40px;box-sizing:border-box;background:#0B0F17;color:#F8FAFC;border:1px solid #1E232E;border-radius:6px;padding:6px 8px}
.ts-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ts-form fieldset{border:1px solid #1E232E;border-radius:8px;padding:8px;margin:10px 0}.ts-form legend{font-size:12px;color:#94A3B8}
.ts-gat{display:grid;grid-template-columns:1fr 1.6fr 1fr 1fr auto;gap:6px;margin:6px 0;align-items:center}.ts-gat select,.ts-gat input{margin-top:0}
@media (max-width:640px){.ts-gat{grid-template-columns:1fr 1fr}.ts-gat [data-g="m"]{grid-column:1/-1}.ts-2{grid-template-columns:1fr}#ts1437{padding:0}#ts1437 .ts-wrap{max-height:100vh;height:100%;border-radius:0}}
.ts-arq summary{cursor:pointer;min-height:40px;line-height:40px;color:#94A3B8}.ts-arq-l{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 0}
.ts-botao{margin:6px 0 10px 6px;font-size:12px;min-height:40px;padding:4px 12px}
.ts-cons{margin-top:8px;border-top:1px solid #1E232E;padding-top:6px}.ts-cons summary{cursor:pointer;min-height:40px;line-height:40px;color:#93C5FD;font-size:13px}
.ts-cons h4{font-size:13px;margin:10px 0 4px}.ts-cons p{font-size:13px;margin:4px 0}.ts-cons ul{font-size:13px;margin:4px 0;padding-left:18px}.ts-sint{color:#E2E8F0}
.ts-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.ts-chip{font-size:12px;padding:3px 8px;border-radius:10px;background:#1E232E;color:#CBD5E1}
.ts-par{border-left:3px solid #64748B;padding:4px 8px;margin:6px 0}.ts-div{border:1px solid #1E232E;border-radius:6px;padding:6px 8px;margin:6px 0}
.ts-s-confirma{border-color:#10B981}.ts-chip.ts-s-confirma{background:rgba(16,185,129,.16);color:#6EE7B7}.ts-s-enfraquece{border-color:#F59E0B}.ts-chip.ts-s-enfraquece{background:rgba(245,158,11,.18);color:#FDE68A}
.ts-s-invalida{border-color:#EF4444}.ts-chip.ts-s-invalida{background:rgba(239,68,68,.18);color:#FCA5A5}.ts-chip.ts-s-sem_dados{color:#94A3B8}
.ts-ini{font-size:13px;margin:6px 0}.ts-ini-alto{color:#FCA5A5}.pc868 .ts-ini-b{margin-top:4px}`;
    d.head?.appendChild(css);
  }

  const ativas = () => listar(mapa());
  return Object.freeze({ VERSAO, LIMIARES, CAMPOS, METRICAS, montarTese, listar, ativas, extrair, avaliar, paraConselho, paraConselhoTk, montarPedidoConselho, compactarRevisao, contextoCarteira, contextoMacro, revisarNoConselho, conferir, pendentes, resultado, marcarRevisada, abrir, fechar, htmlInicio });
});
