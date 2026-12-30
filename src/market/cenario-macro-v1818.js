/* v1818 — Cenário macro dentro de Mercado › Tempo › Juros & Cenários (sem aba nova).
 * Como juros (Selic/Copom, Fed/Treasury), inflação (IPCA, Focus) e fiscal (dívida/PIB) mexem no DI, no dólar e no WIN.
 * Código calcula (§9): cada ligação é medida mês a mês no histórico que o app já tem, com amostra e período:
 *   - Selic: CDI do Banco Central (dados-publicos/rf-series.json, SGS 4389), valor de fim de mês;
 *   - DI de 1 ano e DI longo: Tesouro Prefixado perto de 1 e de 5 anos (dados-publicos/macro-historica.json), régua pública da curva de DI;
 *   - IPCA 12 meses e dívida bruta/PIB: macro-historica.json (Banco Central); o IPCA entra no mês em que sai (um mês depois);
 *   - Treasury de 10 anos: dados-publicos/us10y-historia.json (FRED GS10);
 *   - Ibovespa (WIN) e dólar (WDO): retorno mensal da Sazonalidade do app (DiarioSazonalidade, IBOV e USDBRL), a mesma de Pulso › Sazonalidade.
 * A frase "o que costuma acontecer" sai da conta; amostra pequena ganha ressalva. Interpretação mostra os dois lados, sem opinião política.
 * Estado atual de cada peça: DiarioDados.macro (registro único de taxas) com a data de DiarioMacroData.
 * "Entender" abre o capítulo certo da Financial Academy (DiarioCursos), só se o capítulo existir.
 * Sem Supabase, sem KV, sem timer. Arquivos de dados-publicos vão ao GitHub (DiarioNuvem); IBOV e USDBRL usam o cache de 6 h da Sazonalidade. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.DiarioCenarioMacro = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1818;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r2 = (x) => Math.round(x * 100) / 100;
  const ymMenos = (ym, n) => { let [a, m] = ym.split('-').map(Number); m -= n; while (m < 1) { m += 12; a -= 1; } while (m > 12) { m -= 12; a += 1; } return a + '-' + String(m).padStart(2, '0'); };
  const ymDe = (d) => {
    if (typeof d === 'number') return new Date(d > 1e12 ? d : d * 1000).toISOString().slice(0, 7);
    const s = String(d || ''); return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : null;
  };
  /** Pontos [data, valor] → Map ym → valor (último do mês), em ordem. */
  function porMes(pts) {
    const m = new Map();
    for (const p of pts || []) { if (!Array.isArray(p)) continue; const ym = ymDe(p[0]), v = Number(p[1]); if (ym && p[1] != null && Number.isFinite(v)) m.set(ym, v); }
    return new Map([...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  }
  /** Série em degraus (só os dias de mudança, como o CDI do Banco Central) → valor em vigor no fim de cada mês, até `ate`. */
  function escada(pts, ate) {
    const m = porMes(pts); if (!m.size) return m;
    const ks = [...m.keys()], fim = ate || ks[ks.length - 1], out = new Map();
    let ym = ks[0], v = null;
    while (ym <= fim) { if (m.has(ym)) v = m.get(ym); if (v != null) out.set(ym, v); ym = ymMenos(ym, -1); }
    return out;
  }
  /** Variação de um mês para o seguinte, só entre meses vizinhos (mês faltando não vira variação de dois meses). */
  function variacoes(m) {
    const out = new Map();
    for (const [ym, v] of m) { const a = m.get(ymMenos(ym, 1)); if (a != null) out.set(ym, r2(v - a)); }
    return out;
  }
  /** Variação de 12 meses tirada uma vez por ano, no mês `mes` (sem sobrepor anos). */
  function anual(m, mes) {
    const out = new Map();
    for (const [ym, v] of m) { if (ym.slice(5) !== mes) continue; const a = m.get(ymMenos(ym, 12)); if (a != null) out.set(ym.slice(0, 4), r2(v - a)); }
    return out;
  }
  /** Retorno do ano, juntando os 12 retornos mensais (só ano completo). */
  function retornoAno(ret) {
    const anos = new Map();
    for (const [ym, v] of ret) { const a = ym.slice(0, 4); if (!anos.has(a)) anos.set(a, []); anos.get(a).push(v); }
    const out = new Map();
    for (const [a, l] of anos) if (l.length === 12) out.set(a, r2((l.reduce((p, x) => p * (1 + x / 100), 1) - 1) * 100));
    return out;
  }
  /** Ibovespa e dólar da Sazonalidade: [[ym, rp, ...]] ou o corpo inteiro {meses}. Mês em andamento fica de fora. */
  function retornosSaz(x, hojeYm) {
    const l = Array.isArray(x) ? x : x?.meses || [];
    return porMes(l.filter((f) => Array.isArray(f) && fin(f[1]) && (!hojeYm || f[0] < hojeYm)).map((f) => [f[0], f[1]]));
  }

  /**
   * Liga X a Y nos meses (ou anos) que os dois têm. y no período t, x no período t − lag.
   * Volta { n, de, ate, corr, beta, sobe:{n, a_favor, pct, media}, cai:{...} }; sobe = x > lim, cai = x < −lim.
   */
  function ligar(x, y, o = {}) {
    const lim = o.lim ?? 0, lag = o.lag || 0, pares = [];
    for (const [t, vy] of y) { const tx = lag ? ymMenos(t, lag) : t, vx = x.get(tx); if (fin(vx) && fin(vy)) pares.push([t, vx, vy]); }
    pares.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const n = pares.length;
    if (!n) return { n: 0, de: null, ate: null, corr: null, beta: null, sobe: { n: 0 }, cai: { n: 0 } };
    const mx = pares.reduce((s, p) => s + p[1], 0) / n, my = pares.reduce((s, p) => s + p[2], 0) / n;
    let sxy = 0, sxx = 0, syy = 0; for (const [, a, b] of pares) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; }
    const grupo = (l, sobe) => { const k = l.length; if (!k) return { n: 0, a_favor: 0, pct: null, media: null }; const f = l.filter((p) => (sobe ? p[2] > 0 : p[2] < 0)).length; return { n: k, a_favor: f, pct: Math.round((f / k) * 100), media: r2(l.reduce((s, p) => s + p[2], 0) / k) }; };
    return {
      n, de: pares[0][0], ate: pares[n - 1][0],
      corr: sxx > 0 && syy > 0 ? Math.round((sxy / Math.sqrt(sxx * syy)) * 100) / 100 : null,
      beta: sxx > 0 ? Math.round((sxy / sxx) * 1000) / 1000 : null,
      sobe: grupo(pares.filter((p) => p[1] > lim), true),
      cai: grupo(pares.filter((p) => p[1] < -lim), false),
    };
  }

  /* ---------------------------------------------------------------- peças e ligações */
  /* Capítulos da Financial Academy (id do capítulo → título). O teste confere que cada um existe em cursos/<curso>/. */
  const CAPITULOS = Object.freeze({
    'economia-juros': 'Poupança, investimento e juros',
    'economia-moeda': 'Dinheiro, bancos e inflação',
    'economia-ciclo': 'Do dado ao preço: ciclo, Phillips e notícia',
    'intermercados-juros': 'Juros como centro de gravidade dos mercados',
    'intermercados-dolar': 'Dólar: o preço que liga o Brasil ao mundo',
    'mercado-di': 'DI futuro: taxa, preço unitário e curva',
    'mercado-indice': 'Mini índice e índice cheio na prática',
  });
  const ALVO = { di1a: { n: 'DI de 1 ano', u: 'p.p.', cap: 'mercado-di' }, dilongo: { n: 'DI longo (5 anos)', u: 'p.p.', cap: 'mercado-di' }, dolar: { n: 'Dólar (WDO)', u: '%', cap: 'intermercados-dolar' }, win: { n: 'Ibovespa (WIN)', u: '%', cap: 'mercado-indice' } };
  /* x: série que mexe; y: o que responde; lim: o tamanho mínimo do movimento de x para contar. */
  const LIGACOES = Object.freeze([
    { id: 'selic-di1a', peca: 'juros_br', x: 'dSelic', nx: 'a Selic', ux: 'p.p.', y: 'dDi1a', alvo: 'di1a', lim: 0.05 },
    { id: 'selic-dolar', peca: 'juros_br', x: 'dSelic', nx: 'a Selic', ux: 'p.p.', y: 'usd', alvo: 'dolar', lim: 0.05 },
    { id: 'selic-win', peca: 'juros_br', x: 'dSelic', nx: 'a Selic', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.05 },
    { id: 'us10y-dilongo', peca: 'juros_eua', x: 'dUs10y', nx: 'o Treasury de 10 anos', ux: 'p.p.', y: 'dDiLongo', alvo: 'dilongo', lim: 0.2 },
    { id: 'us10y-dolar', peca: 'juros_eua', x: 'dUs10y', nx: 'o Treasury de 10 anos', ux: 'p.p.', y: 'usd', alvo: 'dolar', lim: 0.2 },
    { id: 'us10y-win', peca: 'juros_eua', x: 'dUs10y', nx: 'o Treasury de 10 anos', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.2 },
    { id: 'ipca-di1a', peca: 'inflacao', x: 'dIpca', nx: 'o IPCA de 12 meses', ux: 'p.p.', y: 'dDi1a', alvo: 'di1a', lim: 0.1, lag: 1, nota: 'O IPCA entra no mês em que é divulgado (um mês depois do mês de referência).' },
    { id: 'ipca-win', peca: 'inflacao', x: 'dIpca', nx: 'o IPCA de 12 meses', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.1, lag: 1, nota: 'O IPCA entra no mês em que é divulgado (um mês depois do mês de referência).' },
    { id: 'divida-dilongo', peca: 'fiscal', x: 'aDivida', nx: 'a dívida bruta/PIB', ux: 'p.p.', y: 'aDiLongo', alvo: 'dilongo', lim: 0.5, anual: true, nota: 'Uma conta por ano: dívida de outubro contra outubro anterior (o mês que já saiu em dezembro) e DI longo de dezembro contra dezembro.' },
    { id: 'divida-dolar', peca: 'fiscal', x: 'aDivida', nx: 'a dívida bruta/PIB', ux: 'p.p.', y: 'aUsd', alvo: 'dolar', lim: 0.5, anual: true, nota: 'Uma conta por ano: dívida de outubro contra outubro anterior e dólar de janeiro a dezembro.' },
    { id: 'dilongo-win', peca: 'ponte', x: 'dDiLongo', nx: 'o DI longo', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.3 },
    { id: 'dilongo-dolar', peca: 'ponte', x: 'dDiLongo', nx: 'o DI longo', ux: 'p.p.', y: 'usd', alvo: 'dolar', lim: 0.3 },
  ]);
  const PECAS = Object.freeze([
    { id: 'juros_br', t: 'Juros no Brasil: Selic e Copom', cap: ['economia-juros'],
      lados: ['Juro mais alto atrai dinheiro de fora e tende a segurar o dólar; encarece o crédito e desconta o lucro futuro das empresas, o que pesa no índice.', 'Se a alta vem por medo de inflação ou de risco fiscal, o dólar pode subir junto; e uma alta que segura a inflação pode tirar risco mais à frente.'] },
    { id: 'juros_eua', t: 'Juros nos EUA: Fed e Treasury de 10 anos', cap: ['intermercados-juros'],
      lados: ['Treasury subindo puxa o juro dos emergentes e fortalece o dólar no mundo: costuma pesar no real e na bolsa daqui.', 'Quando o Treasury sobe porque a economia americana cresce, commodities e exportadoras podem segurar o índice brasileiro.'] },
    { id: 'inflacao', t: 'Inflação: IPCA e Focus', cap: ['economia-moeda', 'economia-ciclo'],
      lados: ['Inflação acima do esperado faz o mercado apostar em juro mais alto: o DI curto sobe.', 'Se o Banco Central já subiu antes, a mesma surpresa pode baixar a inflação esperada lá na frente e aliviar o DI longo.'] },
    { id: 'fiscal', t: 'Fiscal: dívida bruta/PIB', cap: ['economia-ciclo'],
      lados: ['Quem vê risco: dívida crescendo pede prêmio maior no juro longo e enfraquece o real.', 'Quem relativiza: pesa mais a trajetória esperada, o crescimento e o juro real; dívida alta com economia crescendo pressiona menos. A tela mede o que aconteceu; não diz qual política é melhor.'] },
    { id: 'ponte', t: 'A ponte: DI contra WIN e dólar', cap: ['mercado-di'],
      lados: ['DI longo é a taxa de desconto do lucro das empresas: subindo, o índice costuma cair.', 'Em choque externo tudo pode cair junto, e em alívio global o DI cai com a bolsa subindo; a ligação muda de força com o momento.'] },
  ]);
  const AMOSTRA_MIN = { mes: 24, ano: 10 };

  const nb = (v, c = 2) => (fin(v) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const sn = (v, u, c = 2) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + nb(Math.abs(v), c) + (u === '%' ? '%' : ' ' + u) : '—');
  const mesAno = (ym) => (ym ? (ym.length === 4 ? ym : ym.slice(5, 7) + '/' + ym.slice(0, 4)) : '');

  /** Frase do que costuma acontecer, feita pela conta (nunca pela IA). */
  function frase(def, m) {
    const A = ALVO[def.alvo], per = def.anual ? 'anos' : 'meses', min = def.anual ? AMOSTRA_MIN.ano : AMOSTRA_MIN.mes;
    if (!m || !m.n) return { texto: 'Conferir: o histórico desta ligação ainda não carregou no aparelho.', costuma: null, pequena: true };
    const p = [], lado = (g, sobe) => {
      if (!g.n) return;
      const dir = g.pct >= 50 ? (sobe ? 'subiu' : 'caiu') : (sobe ? 'caiu' : 'subiu'), pct = g.pct >= 50 ? g.pct : 100 - g.pct;
      p.push('Nos ' + g.n + ' ' + per + ' em que ' + def.nx + (sobe ? ' subiu' : ' caiu') + ' mais de ' + nb(def.lim, def.lim < 0.1 ? 2 : 1) + ' ' + def.ux + ', ' + A.n.replace(/ \(.*\)$/, '') + ' ' + dir + ' em ' + pct + '% deles (média ' + sn(g.media, A.u) + ').');
    };
    lado(m.sobe, true); lado(m.cai, false);
    /* "Costuma" só com 65% ou mais dos casos no mesmo sentido; entre 36% e 64% não há direção firme. */
    const s = m.sobe, costuma = s.n >= 5 ? (s.pct >= 65 ? 'sobe' : s.pct <= 35 ? 'cai' : 'sem_direcao') : null;
    const pequena = s.n < min || m.cai.n < min, pre = pequena && costuma ? 'Em poucos casos, q' : 'Q';
    const cab = costuma === 'sobe' ? pre + 'uando ' + def.nx + ' sobe, ' + A.n + ' costuma subir.' : costuma === 'cai' ? pre + 'uando ' + def.nx + ' sobe, ' + A.n + ' costuma cair.' : costuma === 'sem_direcao' ? pre + 'uando ' + def.nx + ' sobe, ' + A.n + ' não tem direção firme.' : 'Poucos casos de alta de ' + def.nx + ' para dizer o que costuma acontecer.';
    const ress = pequena ? ' Amostra pequena (' + s.n + ' de alta e ' + m.cai.n + ' de queda): leia como exemplo, não como regra.' : '';
    const corr = fin(m.corr) ? ' Correlação em ' + m.n + ' ' + per + ': ' + nb(m.corr, 2) + (fin(m.beta) ? '; cada 1 ' + def.ux + ' de ' + def.nx.replace(/^(a|o) /, '') + ' veio com ' + sn(m.beta, A.u) + ' em média' : '') + '. Andar junto não prova causa.' : '';
    return { texto: cab + ' ' + p.join(' ') + corr + ress + ' Frequência do passado, não promessa.', costuma, pequena };
  }

  /**
   * Mede todas as ligações. fontes = { rf: rf-series.json, mh: macro-historica.json, us10y: us10y-historia.json,
   *   ibov: [[ym, ret%]] ou corpo da Sazonalidade, usd: idem, hojeYm: 'AAAA-MM' (mês em andamento fica de fora) }.
   */
  function medir(f = {}) {
    const hoje = f.hojeYm || null, S = f.mh?.series || {};
    const ultMes = (m) => { const k = [...m.keys()]; return k[k.length - 1] || null; };
    const di1a = porMes(S.preCurto), diLongo = porMes(S.preLongo), ipca = porMes(S.ipca12), div = porMes(S.divBruta);
    const fechado = (m) => new Map([...m].filter(([k]) => !hoje || k < hoje));
    const selic = fechado(escada(f.rf?.cdi, hoje ? ymMenos(hoje, 1) : ultMes(di1a) || undefined));
    const us10y = fechado(porMes((f.us10y?.pontos || []).map((p) => [p[0], p[1]])));
    const ibov = retornosSaz(f.ibov, hoje), usd = retornosSaz(f.usd, hoje);
    const X = {
      dSelic: variacoes(selic), dDi1a: variacoes(fechado(di1a)), dDiLongo: variacoes(fechado(diLongo)), dUs10y: variacoes(us10y), dIpca: variacoes(ipca),
      ibov, usd, aDivida: anual(div, '10'), aDiLongo: anual(fechado(diLongo), '12'), aUsd: retornoAno(usd),
    };
    const L = LIGACOES.map((def) => {
      const m = ligar(X[def.x], X[def.y], { lim: def.lim, lag: def.lag });
      const fz = frase(def, m);
      return { ...def, alvoNome: ALVO[def.alvo].n, uy: ALVO[def.alvo].u, cap: ALVO[def.alvo].cap, ...m, periodo: m.n ? mesAno(m.de) + ' a ' + mesAno(m.ate) : '', frase: fz.texto, costuma: fz.costuma, pequena: fz.pequena };
    });
    const ultimo = (m) => { const k = ultMes(m); return k ? { v: m.get(k), ym: k } : null; };
    return { versao: VERSAO, ligacoes: L, ultimos: { di1a: ultimo(di1a), diLongo: ultimo(diLongo), ipca12: ultimo(ipca), divBruta: ultimo(div), selic: ultimo(selic), us10y: ultimo(us10y) }, gerado_mh: f.mh?.gerado_em || null };
  }

  /* ---------------------------------------------------------------- estado atual (com a data de DiarioMacroData) */
  const MD = () => w.DiarioMacroData || (typeof require === 'function' ? (() => { try { return require('../shared/macro-data-v1818.js'); } catch { return null; } })() : null);
  const tx = (id) => { try { const t = w.DiarioDados?.macro?.[id]?.(); return t && fin(Number(t.v)) ? t : null; } catch { return null; } };
  const mfObj = () => { try { const g = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal; return g?.brasil ? g : w.DiarioDados?._cache?.mf || null; } catch { return null; } };
  /** Linhas de estado de cada peça: [{n, v, r (rótulo de data)}]. Sem valor: "Conferir". */
  function estado(peca, med) {
    const M = MD(), l = [], mf = mfObj(), j = w.DiarioDados?._cache?.juros, carregadoEm = w.DiarioDados?._cache?.em || null;
    const taxa = (n, id, u = '%') => { const t = tx(id); l.push({ n, v: t ? nb(Number(t.v)) + u : null, r: M ? M.rotulo({ id, ref: t?.data ?? null, atualizado: carregadoEm }) : null, fonte: t?.fonte || '' }); };
    if (peca === 'juros_br') {
      taxa('Selic', 'selic');
      let p = null; try { p = w.DiarioBancosCentrais?.proxima?.('COPOM') || null; } catch {}
      l.push({ n: 'Próximo Copom', v: p ? (p.data ? p.data.split('-').reverse().join('/') : '') + (p.decisao ? ': ' + p.decisao + (fin(p.chance) ? ' (' + nb(p.chance, 0) + '% na curva de DI)' : '') : '') : null, r: null, fonte: p?.fonte || 'Placar dos Bancos Centrais' });
    } else if (peca === 'juros_eua') {
      const f = tx('fed'); l.push({ n: 'Fed (faixa)', v: f ? f.texto || nb(f.v) + '%' : null, r: M ? M.rotulo({ id: 'fed', ref: f?.data ?? null }) : null, fonte: f?.fonte || '' });
      taxa('Treasury de 10 anos', 'us10y');
    } else if (peca === 'inflacao') {
      taxa('IPCA em 12 meses', 'ipca12'); taxa('IPCA esperado em 12 meses (Focus)', 'focus12m');
    } else if (peca === 'fiscal') {
      const d = mf?.brasil?.divida_bruta_pib, u = med?.ultimos?.divBruta;
      const v = fin(Number(d?.valor)) ? Number(d.valor) : u?.v ?? null, ref = fin(Number(d?.valor)) ? d.data : u?.ym ?? null;
      l.push({ n: 'Dívida bruta do governo / PIB', v: fin(v) ? nb(v, 1) + '%' : null, r: M ? M.rotulo({ id: 'divida_bruta', ref, atualizado: mf?.gerado_em ?? med?.gerado_mh }) : null, fonte: 'Banco Central (SGS 13762)' });
    } else if (peca === 'ponte') {
      const a = med?.ultimos?.di1a, b = med?.ultimos?.diLongo;
      l.push({ n: 'DI de 1 ano (Tesouro Prefixado ~1 ano)', v: a ? nb(a.v) + '%' : null, r: M ? M.rotulo({ id: 'di1a', freq: 'mensal', ref: a?.ym ?? null, atualizado: med?.gerado_mh }) : null, fonte: 'Tesouro Nacional, fechamento do mês' });
      l.push({ n: 'DI longo (Tesouro Prefixado ~5 anos)', v: b ? nb(b.v) + '%' : null, r: M ? M.rotulo({ id: 'di1a', freq: 'mensal', ref: b?.ym ?? null, atualizado: med?.gerado_mh }) : null, fonte: 'Tesouro Nacional, fechamento do mês' });
      if (fin(Number(j?.curva_info?.taxa_1a))) l.push({ n: 'DI1 de 1 ano na B3 agora', v: nb(Number(j.curva_info.taxa_1a)) + '%', r: M ? M.rotulo({ id: 'di1a', ref: j.consultadoEm ?? j.em ?? j.gerado_em ?? null }) : null, fonte: 'Curva de DI (B3)' });
    }
    return l;
  }

  /* ---------------------------------------------------------------- carga (sob demanda, uma vez por sessão; 6 h) */
  const ST = { med: null, em: 0, voo: null, erro: '', ibov: null, usd: null, aoCarregar: null, abertas: new Set() };
  const jget = async (u) => { try { const r = await w.fetch(u, { credentials: 'omit' }); return r.ok ? await r.json() : null; } catch { return null; } };
  function carregar(forcar = false) {
    if (ST.voo) return ST.voo;
    if (!forcar && ST.med && Date.now() - ST.em < 6 * 36e5) return Promise.resolve(ST.med);
    if (w.DIARIO_DEMO || typeof w.fetch !== 'function') return Promise.resolve(null);
    try { w.DiarioDados?.carregar?.(); } catch {}
    const saz = (tk) => (w.DiarioSazonalidade?.obter ? w.DiarioSazonalidade.obter(tk).then((r) => r?.body || null).catch(() => w.DiarioSazonalidade.atual?.(tk)?.body || null) : Promise.resolve(null));
    ST.voo = Promise.all([jget('./dados-publicos/rf-series.json'), jget('./dados-publicos/macro-historica.json'), jget('./dados-publicos/us10y-historia.json'), saz('IBOV'), saz('USDBRL')])
      .then(([rf, mh, us10y, ibov, usd]) => {
        if (!mh && !rf) { ST.erro = 'Não consegui ler o histórico agora.'; return ST.med; }
        const hojeYm = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 7);
        ST.med = medir({ rf, mh, us10y, ibov, usd, hojeYm }); ST.em = Date.now(); ST.erro = '';
        ST.ibov = !!ibov; ST.usd = !!usd;
        return ST.med;
      }).finally(() => { ST.voo = null; try { ST.aoCarregar?.(); } catch {} });
    return ST.voo;
  }

  /* ---------------------------------------------------------------- tela */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const capOk = (id) => !!CAPITULOS[id] && (!w.DiarioCursos?.tem || !!w.DiarioCursos.tem(id));
  const entender = (id) => (capOk(id) ? '<button type="button" class="cm18-ent" data-cm1818-cap="' + esc(id) + '" aria-label="Entender: capítulo ' + esc(CAPITULOS[id]) + '">Entender: ' + esc(CAPITULOS[id]) + '</button>' : '');
  function linhaEstado(e) {
    const M = MD(), data = e.r && M ? M.html(e.r) : '';
    return '<div class="cm18-est"><span>' + esc(e.n) + '</span><b>' + (e.v == null ? 'Conferir' : esc(e.v)) + '</b><small>' + (e.v == null ? 'sem valor da fonte agora' : data) + (e.fonte && e.v != null ? ' · ' + esc(e.fonte) : '') + '</small></div>';
  }
  function linhaLigacao(L) {
    const cor = L.costuma === 'sobe' ? '▲' : L.costuma === 'cai' ? '▼' : '■';
    return '<li class="cm18-lig"><div class="cm18-lig-t"><b>' + esc(L.nx.replace(/^(a|o) /, '').replace(/^./, (c) => c.toUpperCase())) + ' → ' + esc(L.alvoNome) + '</b>' + (L.n ? '<small>' + L.n + (L.anual ? ' anos' : ' meses') + ' · ' + esc(L.periodo) + (L.pequena ? ' · <span class="cm18-peq">amostra pequena</span>' : '') + '</small>' : '') + '</div>'
      + (L.n ? '<div class="cm18-num" role="group" aria-label="Números da ligação"><span><small>' + esc(L.nx.replace(/^(a|o) /, '')) + ' subiu</small><b>' + (L.sobe.n ? L.sobe.n + ' casos · ' + esc(L.alvoNome.replace(/ \(.*\)$/, '')) + ' ' + (L.sobe.pct >= 50 ? '↑ ' + L.sobe.pct : '↓ ' + (100 - L.sobe.pct)) + '%' : '—') + '</b></span><span><small>' + esc(L.nx.replace(/^(a|o) /, '')) + ' caiu</small><b>' + (L.cai.n ? L.cai.n + ' casos · ' + esc(L.alvoNome.replace(/ \(.*\)$/, '')) + ' ' + (L.cai.pct >= 50 ? '↓ ' + L.cai.pct : '↑ ' + (100 - L.cai.pct)) + '%' : '—') + '</b></span><span><small>Correlação</small><b>' + (fin(L.corr) ? nb(L.corr) : '—') + '</b></span></div>' : '')
      + '<p><span aria-hidden="true">' + cor + '</span> ' + esc(L.frase) + (L.nota ? ' <small>' + esc(L.nota) + '</small>' : '') + '</p>' + entender(L.cap) + '</li>';
  }
  /** Bloco do cenário. opts.aoCarregar: quem redesenha a tela quando o histórico chega. */
  function html(opts = {}) {
    css();
    if (opts.aoCarregar) ST.aoCarregar = opts.aoCarregar;
    if (!ST.med && !ST.voo && !w.DIARIO_DEMO) void carregar();
    const med = ST.med, M = MD();
    const pecas = PECAS.map((p) => {
      const L = (med?.ligacoes || []).filter((x) => x.peca === p.id), est = estado(p.id, med);
      const aberto = ST.abertas.has(p.id);
      return '<details class="cm18-peca" data-cm1818-peca="' + p.id + '"' + (aberto ? ' open' : '') + '><summary><b>' + esc(p.t) + '</b><span class="cm18-mini">' + est.slice(0, 2).map((e) => esc(e.n.replace(/ \(.*\)$/, '')) + ' ' + (e.v == null ? 'Conferir' : esc(e.v)) + (e.r?.velho ? ' VELHO' : '')).join(' · ') + '</span></summary>'
        + '<div class="cm18-ests">' + est.map(linhaEstado).join('') + '</div>'
        + '<ul class="cm18-ligs">' + (L.length ? L.map(linhaLigacao).join('') : '<li class="cm18-lig"><p>' + (ST.voo ? 'Medindo no histórico…' : esc(ST.erro || 'Histórico ainda não carregou.')) + '</p></li>') + '</ul>'
        + '<div class="cm18-lados"><small>Duas leituras (interpretação, não conta)</small><ul>' + p.lados.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul></div>'
        + '<div class="cm18-caps">' + p.cap.map(entender).join('') + '</div></details>';
    }).join('');
    const faltaSaz = med && (!ST.ibov || !ST.usd) ? '<p class="cm18-nota">Conferir: ' + [!ST.ibov && 'o Ibovespa', !ST.usd && 'o dólar'].filter(Boolean).join(' e ') + ' mês a mês ainda não chegou da Sazonalidade; as ligações com ' + (ST.ibov ? 'ele' : ST.usd ? 'ele' : 'eles') + ' ficam sem número até lá.</p>' : '';
    return '<section class="v4-card cm18" aria-label="Cenário macro">'
      + '<small class="ext1329-kick">CENÁRIO · JUROS, INFLAÇÃO E FISCAL</small><h3>Como cada peça mexe no DI, no dólar e no WIN</h3>'
      + '<p class="cm18-nota">Cada ligação foi medida mês a mês no histórico do app (Banco Central, Tesouro, FRED e a Sazonalidade do Ibovespa e do dólar). O DI vem do Tesouro Prefixado de prazo parecido, régua pública da curva da B3; WIN e WDO seguem o Ibovespa e o dólar à vista. Toque numa peça para abrir.</p>'
      + faltaSaz + '<div class="cm18-pecas">' + pecas + '</div>'
      + '<p class="cm18-nota">Fontes: Banco Central (SGS 4389, 13522, 13762), Tesouro Nacional, FRED (GS10), Yahoo (Ibovespa e dólar). Código calcula; o texto das duas leituras é explicação, não previsão.' + (med?.gerado_mh && M ? ' Histórico ' + M.texto(M.rotulo({ freq: 'diaria', ref: M.diaSp(med.gerado_mh) })) + '.' : '') + '</p></section>';
  }

  /* ---------------------------------------------------------------- capítulo da Academy em janela (Esc fecha e devolve o foco) */
  let voltaFoco = null;
  function abrirCapitulo(id, botao) {
    const d = w.document; if (!d || !capOk(id) || !w.DiarioCursos?.html) return false;
    fechar(); voltaFoco = botao || d.activeElement;
    const o = d.createElement('div'); o.className = 'cm18-modal'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Capítulo: ' + CAPITULOS[id]);
    o.innerHTML = '<div class="cm18-modal-box" tabindex="-1"><div class="cm18-modal-top"><b>' + esc(CAPITULOS[id]) + '</b><button type="button" class="cm18-fecha" data-cm1818-fecha="1">Fechar</button></div><div class="cm18-modal-corpo">' + w.DiarioCursos.html(id) + '</div></div>';
    d.body.appendChild(o); o.querySelector('.cm18-modal-box')?.focus();
    return true;
  }
  function fechar() { const o = w.document?.querySelector('.cm18-modal'); if (!o) return; o.remove(); try { voltaFoco?.focus?.(); } catch {} voltaFoco = null; }
  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-cm1818-cap]'); if (b) { if (abrirCapitulo(b.dataset.cm1818Cap, b)) e.preventDefault(); return; }
      if (e.target.closest?.('[data-cm1818-fecha]') || e.target.classList?.contains('cm18-modal')) fechar();
    });
    w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && w.document.querySelector('.cm18-modal')) fechar(); });
    /* A peça aberta continua aberta quando a tela se redesenha (o histórico chega depois). */
    w.document.addEventListener('toggle', (e) => { const p = e.target?.dataset?.cm1818Peca; if (p) ST.abertas[e.target.open ? 'add' : 'delete'](p); }, true);
  }

  const E = 'html body .cm18';
  const ESTILO = `${E}{min-width:0}${E} h3{margin:2px 0 6px}${E} .cm18-nota{font-size:13px;color:var(--gf-tx2);margin:4px 0 10px;line-height:1.45}
${E} .cm18-pecas{display:grid;gap:8px}${E} .cm18-peca{border:1px solid var(--gf-bd);border-radius:12px;background:var(--gf-l2);padding:0}
${E} .cm18-peca>summary{cursor:pointer;min-height:44px;padding:10px 12px;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;list-style-position:inside}${E} .cm18-mini{font-size:13px;color:var(--gf-tx2);font-variant-numeric:tabular-nums}
${E} .cm18-ests{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px;padding:0 12px 8px}${E} .cm18-est{min-width:0;border:1px solid var(--gf-bd);border-radius:10px;padding:8px 10px;background:var(--gf-l1)}
${E} .cm18-est span{display:block;font-size:12px;color:var(--gf-tx2)}${E} .cm18-est b{display:block;font-size:17px;font-family:var(--gf-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums}${E} .cm18-est small{display:block;font-size:12px;color:var(--gf-tx2);line-height:1.4}
${E} .cm18-ligs{list-style:none;margin:0;padding:0 12px 4px;display:grid;gap:8px}${E} .cm18-lig{border-top:1px solid var(--gf-bd);padding:8px 0 0;min-width:0}${E} .cm18-lig p{margin:6px 0;font-size:14px;line-height:1.5}
${E} .cm18-lig-t{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}${E} .cm18-lig-t small{color:var(--gf-tx2);font-size:12px}${E} .cm18-peq{font-weight:700;color:var(--gf-tx)}
${E} .cm18-num{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:6px;margin-top:6px}${E} .cm18-num span{border:1px solid var(--gf-bd);border-radius:10px;padding:6px 8px;background:var(--gf-l1)}${E} .cm18-num small{display:block;font-size:12px;color:var(--gf-tx2)}${E} .cm18-num b{font-variant-numeric:tabular-nums;font-size:14px}
${E} .cm18-lados{padding:6px 12px}${E} .cm18-lados small{font-size:12px;color:var(--gf-tx2)}${E} .cm18-lados ul{margin:4px 0 0;padding-left:18px;font-size:14px;line-height:1.5}
${E} .cm18-caps{display:flex;flex-wrap:wrap;gap:8px;padding:4px 12px 12px}${E} .cm18-ent{min-height:40px;padding:0 12px;border:1px solid var(--gf-bd);border-radius:10px;background:var(--gf-l1);color:var(--gf-tx);font-size:13px;cursor:pointer;text-align:left}
${E} .cm18-ent:focus-visible,${E} .cm18-peca>summary:focus-visible{outline:2px solid var(--gf-ac);outline-offset:2px}
.cm18-modal{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 16px) 12px calc(env(safe-area-inset-bottom,0px) + 16px)}
.cm18-modal-box{width:min(860px,100%);max-height:100%;overflow:auto;border:1px solid var(--gf-bd);border-radius:16px;background:var(--gf-bg);color:var(--gf-tx);outline:none}
.cm18-modal-top{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;background:var(--gf-l1);border-bottom:1px solid var(--gf-bd)}
.cm18-fecha{min-height:40px;padding:0 14px;border-radius:999px;border:0;background:var(--gf-ac);color:var(--gf-ac-ink);font-weight:700;cursor:pointer}.cm18-modal-corpo{padding:8px 14px 16px}`;
  function css() { const d = w.document; if (!d?.head || d.getElementById('cm1818')) return; const s = d.createElement('style'); s.id = 'cm1818'; s.textContent = ESTILO; d.head.appendChild(s); }

  return Object.freeze({ VERSAO, CAPITULOS, LIGACOES, PECAS, AMOSTRA_MIN, porMes, escada, variacoes, anual, retornoAno, retornosSaz, ligar, frase, medir, estado, carregar, html, abrirCapitulo, fechar, _st: ST });
});
