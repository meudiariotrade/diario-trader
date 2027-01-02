/* v1767 — A Áurea e todo o Conselho leem a mesma ficha que o app mostra.
 * Antes, cada conselheiro lia o arquivo público da coleta (preço e números da última coleta, setor em inglês, Bazin
 * rotulado como 6% quando a conta do app usa o juro real + 1,5). Agora, para cada ativo da pergunta:
 *  - foto(tk): a mesma linha da ficha e dos Rankings (DiarioAnalisesPlus, certificada por DiarioDados.certificarLinha),
 *    com o preço único (DiarioDados.px), o catálogo de indicadores (DiarioCatalogo), o preço justo do motor único
 *    (precoJustoAtivo) e os últimos documentos da empresa na CVM. Nenhuma conta nova nasce aqui.
 *  - texto(foto): o bloco que vai para a IA, com fonte e data, dizendo que estes números valem acima de qualquer outro.
 *  - servidor(foto): os mesmos números, compactos, para o servidor trocar os do arquivo público (aplicarFichaAppV1767).
 *  - guardar/ultimo/comparar: o último relatório de cada ativo fica NO APARELHO (só números e o veredito, nunca a
 *    pergunta nem o texto da IA), para responder "o que mudou desde o último relatório" com conta do app.
 * Código calcula, IA interpreta (CLAUDE.md §9). */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioAureaFicha = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const VERSAO = 1767, CHAVE = 'diario-aurea-relatorios-v1767', MAX_ATIVOS = 60;
  const num = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x));
  const r2 = (v) => (num(v) == null ? null : Math.round(Number(v) * 100) / 100);
  const nf = (v, c = 2) => (num(v) == null ? 'N/D' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
  const ehBR = (tk) => /^[A-Z]{4}\d{1,2}$/.test(String(tk || ''));
  const ehUS = (tk) => /^[A-Z]{1,5}(?:\.[A-Z])?$/.test(String(tk || '')) && !ehBR(tk);
  const SETOR_PT = { Finance: 'Financeiro', 'Energy Minerals': 'Petróleo e gás', 'Non-Energy Minerals': 'Mineração e siderurgia', Utilities: 'Energia e saneamento', 'Retail Trade': 'Varejo', 'Consumer Non-Durables': 'Consumo básico', 'Consumer Durables': 'Bens duráveis', 'Consumer Services': 'Serviços ao consumidor', 'Process Industries': 'Indústria de base', 'Producer Manufacturing': 'Bens de capital', Transportation: 'Transporte e logística', 'Technology Services': 'Tecnologia', 'Electronic Technology': 'Tecnologia (hardware)', 'Health Services': 'Saúde', 'Health Technology': 'Saúde (farma)', Communications: 'Telecom', 'Industrial Services': 'Serviços industriais', 'Commercial Services': 'Serviços', 'Distribution Services': 'Distribuição', Miscellaneous: 'Outros', Government: 'Governo' };
  const setorPT = (s) => SETOR_PT[s] || s || '';
  /* Os números que entram na comparação entre relatórios (chaves do catálogo). */
  const CHAVES = ['pl', 'pvp', 'ev_ebitda', 'roe', 'roic', 'margem_bruta', 'margem_ebitda', 'margem_liquida', 'div_liq_ebitda', 'fcf_yield', 'dy', 'dyPago', 'payout', 'cresc_receita_12m', 'cresc_lucro_12m', 'lpa', 'vpa', 'f_score'];
  /* Nome no servidor (graham-fundamentos-v1014.mjs) de cada chave do catálogo. */
  const SERV = { pl: 'pl', pvp: 'pvp', ev_ebitda: 'ev_ebitda', roe: 'roe', roic: 'roic', margem_ebitda: 'margem_ebitda', margem_liquida: 'margem_liquida', div_liq_ebitda: 'div_liq_ebitda', fcf_yield: 'fcf_yield', dy: 'dividend_yield', payout: 'payout_implicito', cresc_receita_12m: 'revenue_growth_yoy', cresc_lucro_12m: 'eps_growth_yoy', lpa: 'lpa', vpa: 'vpa' };

  function tempo(p, ms, valor = null) { return Promise.race([Promise.resolve(p).catch(() => valor), new Promise((ok) => setTimeout(() => ok(valor), ms))]); }

  /* v1839: bancos, seguradoras, EUA e o efeito medido do dólar e das commodities (src/shared/analista-setores-v1839.js). Um pedido de cada por sessão. */
  let sens = null;
  const lerSens = () => (sens ||= (async () => { try { const r = await w.fetch('./dados-publicos/sensibilidade-ativos.json', { credentials: 'omit' }); if (r.ok) { const j = await r.json(); if (j?.ativos) return j; } } catch {} setTimeout(() => { sens = null; }, 60000); return null; })());
  /* v1844: o P/L e o dividendo das contas de "e se" são os mesmos que a ficha mostra. */
  const daFicha = (itens, k) => num(itens.find((x) => x.k === k)?.v);
  async function contasSetor(t, mk, atual, x, ms) {
    const S = w.DiarioAnalistaSetores; if (!S) return atual; let a = atual;
    try { const [guia, j] = await Promise.all([a ? null : tempo(w.DiarioGuiaSetor?.carregar?.(mk === 'US' ? 'eua' : 'br'), ms), tempo(lerSens(), 5000)]);
      if (!a && guia) a = S.analisar({ ...x, guia: mk === 'US' ? guia.tickers?.[t] : guia.empresas?.[guia.tickers?.[t]] });
      const c = S.cambio(j, t, mk); if (c) a = a ? { ...a, cambio: c } : { v: S.VERSAO, fonte: 'Conta do app', cambio: c }; } catch {}
    return a;
  }

  /** A foto do ativo como a ficha mostra agora. null quando o app não tem o ativo. */
  async function foto(tk, o = {}) {
    const t = String(tk || '').trim().toUpperCase(); if (!t) return null;
    const AP = w.DiarioAnalisesPlus, C = w.DiarioCatalogo, D = w.DiarioDados; if (!AP || !C) return null;
    const ms = o.timeoutMs || 7000;
    if (ehBR(t)) {
      if (!AP.rowsMap?.()?.get?.(t)) await tempo(Promise.all([D?.carregarFiscal?.(), AP.garantirDados?.()]), ms); // a mesma carga da ficha; já carregada, não pede nada
      if (!w.DiarioCvmReleases?.itens) await tempo(AP.carregarCvmReleases?.(), 3000);
      try { AP.avaliarAtivo?.(t); } catch {} // aplica o preço único e refaz P/L, P/VP, DY, valor de mercado e EV/EBITDA, como a ficha
      const r = AP.rowsMap?.()?.get?.(t); if (!r) return null;
      const pj = AP.precoJustoAtivo?.(t) || null, catalogo = C.ficha(r);
      const itens = catalogo.flatMap((g) => g.itens.filter((x) => x.v != null).map((x) => ({ k: x.k, grupo: g.nome, nome: x.nome, v: r2(x.v), texto: x.texto, u: x.u })));
      const pares = (AP.paresAtivo?.(t) || []).filter((p) => p.ticker !== t);
      const amostra = {};
      for (const k of CHAVES) { const v = pares.map((p) => num(C.valor(p, k))).filter((x) => x != null && (!['pl', 'pvp', 'ev_ebitda'].includes(k) || x > 0)).sort((a, b) => a - b); if (v.length >= 3) amostra[k] = { mediana: r2(v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2), n: v.length }; }
      const rel = (w.DiarioCvmReleases?.itens?.[t]?.releases || []).slice(0, 3).map((x) => ({ data: String(x.data || '').slice(0, 10), titulo: String(x.titulo || '').slice(0, 160) })).filter((x) => x.titulo);
      const F = r.raw?.fiscal || null;
      /* v1833: contas de analista (origem do lucro, o que o preço embute, quanto muda se errar), dos trimestres da CVM. */
      let analista = null;
      try { const A = w.DiarioAnalistaContas, FCs = w.DiarioFichasCompletas; if (A && FCs) { await tempo(FCs.carregar?.('br'), ms); analista = A.analisar({ tri: FCs.empresaBr?.(t)?.tri, cap: num(r.cap), fcfYield: num(r.raw?.fcf_yield), ke: num(r.valDin?.keNominalPct), inflacao: num(D?.macro?.focus12m?.()?.v), roe: num(r.raw?.roe), banco: !!r.isBanco || /segur|previd/i.test(String(r.segmento || '')) }); } } catch { analista = null; }
      analista = await contasSetor(t, 'BR', analista, { tri: w.DiarioFichasCompletas?.empresaBr?.(t)?.tri, cap: num(r.cap), ke: num(r.valDin?.keNominalPct), inflacao: num(D?.macro?.focus12m?.()?.v), roe: num(r.raw?.roe) }, ms);
      analista = w.DiarioAnalistaContas?.comHipoteses?.(analista, { cap: num(r.cap), pl: daFicha(itens, 'pl'), dy: daFicha(itens, 'dividend_yield') }) || analista;
      return {
        v: VERSAO, ticker: t, mercado: 'BR', moeda: 'BRL', empresa: r.empresa || '', setor: setorPT(r.setor), segmento: r.segmento || '',
        preco: r2(r.preco), cap: r2(r.cap), precoFonte: r.precoFonte || 'Screener', precoEm: r.precoEm || null,
        balanco: F?.ate || null, coleta: String(r.raw?.fundamentais_em || '').slice(0, 10) || null,
        nota: num(r.nota) != null ? Math.round(r.nota * 25) : null, banco: !!r.isBanco, analista,
        itens, amostra, nPares: pares.length, documentos: rel,
        precoJusto: pj ? { justo: r2(pj.justo), graham: r2(pj.graham), bazin: r2(pj.bazin), gordon: r2(pj.gordon), pvpJustificado: r2(pj.precoJustoPB), margem: r2(pj.margemSeguranca), upside: r2(pj.upside), metodo: pj.metodo || null, yieldBazin: r2(r.valDin?.yieldBazinPct), ke: r2(r.valDin?.keNominalPct), motivo: pj.motivoIndisponivel || null } : null,
        colhido: new Date().toISOString(),
      };
    }
    if (ehUS(t) && AP.linhaUS) {
      const r = await tempo(AP.linhaUS(t), ms); if (!r) return null;
      let px = null; try { px = D?.px?.(t, 'US', r.preco_referencia) || null; } catch {}
      const base = px && px !== num(r.preco_referencia) && D?.reprecificar ? (() => { const c = { ...r }; try { D.reprecificar(c, px); c.preco_referencia = px; } catch {} return c; })() : r;
      const itens = C.ficha(base).flatMap((g) => g.itens.filter((x) => x.v != null).map((x) => ({ k: x.k, grupo: g.nome, nome: x.nome, v: r2(x.v), texto: x.texto, u: x.u })));
      const s12 = D?._cache?.sec12?.empresas?.[t] || null, jur = num(D?.macro?.us10y?.()?.v), P = w.DiarioPrecoJustoEUA?.PREMISSAS, pxU = num(base.preco_referencia), ac = num(s12?.acoes);
      const contasUS = await contasSetor(t, 'US', null, { us: true, sec: s12, tri: s12?.tri, cap: num(base.valor_mercado) ?? num(base.market_cap) ?? (pxU > 0 && ac > 0 ? pxU * ac : null), ke: jur != null && P ? jur + P.premio : null, inflacao: w.DiarioAnalistaSetores?.META_FED, roe: num(base.roe) }, ms);
      const analista = w.DiarioAnalistaContas?.comHipoteses?.(contasUS, { cap: num(base.valor_mercado) ?? num(base.market_cap) ?? (pxU > 0 && ac > 0 ? pxU * ac : null), pl: daFicha(itens, 'pl'), dy: daFicha(itens, 'dividend_yield') }) || contasUS;
      return { v: VERSAO, ticker: t, mercado: 'US', analista, moeda: 'USD', empresa: r.empresa || '', setor: r.setor || '', segmento: '', preco: r2(num(base.preco_referencia)), precoFonte: px ? 'Preço único do app' : 'Rankings EUA', precoEm: null, balanco: r.fiscal?.ate || null, coleta: String(r.fundamentais_em || '').slice(0, 10) || null, nota: num(r.score_quant_us ?? r.score_total), banco: false, itens, amostra: {}, nPares: 0, documentos: [], precoJusto: num(r.preco_justo) ? { justo: r2(r.preco_justo) } : null, colhido: new Date().toISOString() };
    }
    return null;
  }

  const valorDe = (f, k) => f?.itens?.find((x) => x.k === k)?.v ?? null;

  /** Bloco para a IA. */
  function texto(f, cmp, o = {}) {
    if (!f) return '';
    const m = f.moeda === 'USD' ? 'US$ ' : 'R$ ', dt = (s) => (s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4) : 'N/D');
    const L = ['[FICHA DO APP · ' + f.ticker + (f.empresa ? ' (' + f.empresa + ')' : '') + ' · ' + (f.setor || 'setor N/D') + (f.segmento ? ' / ' + f.segmento : '') + ' · consultada agora, ' + f.colhido.slice(0, 16).replace('T', ' ') + ' UTC]',
      'Estes números são os mesmos da ficha, dos Rankings, do PDF e do Terminal. Use SOMENTE estes para preço, indicadores e preço justo; se outro bloco trouxer número diferente para o mesmo indicador, vale este.',
      'Preço único: ' + m + nf(f.preco) + ' (' + f.precoFonte + (f.precoEm ? ', ' + String(f.precoEm).slice(0, 16).replace('T', ' ') : '') + '). Balanço mais recente: 12 meses até ' + dt(f.balanco) + '.' + (f.nota != null ? ' Nota do app: ' + f.nota + ' de 100.' : '')];
    const grupos = {};
    for (const x of f.itens) (grupos[x.grupo] ||= []).push(x.nome + ' ' + x.texto + (f.amostra?.[x.k] ? ' (mediana de ' + f.amostra[x.k].n + ' empresas do mesmo segmento: ' + nf(f.amostra[x.k].mediana) + ')' : ''));
    if (!o.curto) for (const [g, l] of Object.entries(grupos)) L.push(g + ': ' + l.join('; ') + '.');
    else L.push('Os indicadores desta ficha estão no perfil do ativo (fonte_app_v1767), com os mesmos números.'); // Graham já recebe os números no perfil: sem repetir, a IA não passa do tempo
    const pj = f.precoJusto;
    if (pj) {
      const met = [];
      if (pj.graham != null) met.push('Graham ' + m + nf(pj.graham));
      if (pj.bazin != null) met.push('Bazin ' + m + nf(pj.bazin) + (pj.yieldBazin != null ? ' (dividendo de 12 meses ÷ rendimento mínimo de ' + nf(pj.yieldBazin) + '%, o maior entre 6% e o juro real + 1,5)' : ''));
      if (pj.gordon != null) met.push('Gordon ' + m + nf(pj.gordon) + (pj.ke != null ? ' (custo do capital ' + nf(pj.ke) + '%)' : ''));
      if (pj.pvpJustificado != null) met.push('P/VP justificado ' + m + nf(pj.pvpJustificado));
      if (pj.justo != null) L.push('Preço justo do app: ' + m + nf(pj.justo) + (pj.metodo ? ' (' + pj.metodo + ')' : '') + (pj.margem != null ? '; margem de segurança ' + nf(pj.margem) + '%' : '') + (pj.upside != null ? '; potencial ' + nf(pj.upside) + '%' : '') + '. Métodos: ' + met.join('; ') + '. Não recalcule nem troque o rendimento do Bazin.');
      else if (pj.motivo) L.push('Preço justo do app: indisponível (' + pj.motivo + ').');
    }
    if (f.documentos?.length) L.push('Últimos documentos da empresa na CVM: ' + f.documentos.map((d) => dt(d.data) + ' ' + d.titulo).join(' | ') + '.');
    if (f.analista && w.DiarioAnalistaContas) L.push(w.DiarioAnalistaContas.texto(f.analista, f.ticker));
    if (cmp) L.push(cmp.base ? textoBase(cmp, f) : textoComparacao(cmp, f));
    return L.join('\n');
  }

  /** Os mesmos números, compactos, para o servidor. */
  function servidor(f) {
    if (!f) return null;
    const ind = {};
    for (const [k, s] of Object.entries(SERV)) { const v = valorDe(f, k); if (v != null) ind[s] = v; }
    if (f.preco != null) ind.preco_referencia = f.preco;
    if (f.cap != null && f.mercado === 'BR') ind.valor_mercado_brl = f.cap;
    const dyp = valorDe(f, 'dyPago'); if (dyp != null) ind.dividendo_pago = dyp;
    return { ticker: f.ticker, mercado: f.mercado, setor: f.setor || '', balanco: f.balanco || null, nota: f.nota, indicadores: ind, amostra: Object.fromEntries(Object.entries(f.amostra || {}).flatMap(([k, a]) => (SERV[k] ? [[SERV[k], a]] : []))), preco_justo: f.precoJusto ? { justo: f.precoJusto.justo, graham: f.precoJusto.graham, bazin: f.precoJusto.bazin, gordon: f.precoJusto.gordon, yield_bazin_pct: f.precoJusto.yieldBazin, margem_pct: f.precoJusto.margem } : null, ...(f.analista && w.DiarioAnalistaContas ? { analista: w.DiarioAnalistaContas.frases(f.analista) } : {}), colhido_em: f.colhido };
  }

  /* ---------- último relatório (no aparelho; só números e o veredito) ---------- */
  const ler = () => { try { const j = JSON.parse(w.localStorage?.getItem(CHAVE) || 'null'); return j && j.v === VERSAO && j.ativos ? j : { v: VERSAO, ativos: {} }; } catch { return { v: VERSAO, ativos: {} }; } };
  function retrato(f, resposta, por) {
    const ind = {}; for (const k of CHAVES) { const v = valorDe(f, k); if (v != null) ind[k] = v; }
    const vd = resposta?.veredito && typeof resposta.veredito === 'object' ? resposta.veredito.decisao : null;
    return { em: new Date().toISOString(), por: String(por || 'aurea').slice(0, 20), veredito: ['favoravel', 'desfavoravel', 'aguardar', 'inconclusivo'].includes(vd) ? vd : null, preco: f.preco, nota: f.nota, balanco: f.balanco, justo: f.precoJusto?.justo ?? null, ind };
  }
  function guardar(f, resposta, por, dono = '') {
    if (!f || !w.localStorage) return false;
    try {
      const j = ler(), k = String(dono || '') + '|' + f.ticker, a = j.ativos[k] || [];
      a.unshift(retrato(f, resposta, por)); j.ativos[k] = a.slice(0, 2);
      const ks = Object.keys(j.ativos).sort((x, y) => String(j.ativos[y][0]?.em).localeCompare(String(j.ativos[x][0]?.em)));
      for (const x of ks.slice(MAX_ATIVOS)) delete j.ativos[x];
      w.localStorage.setItem(CHAVE, JSON.stringify(j)); return true;
    } catch { return false; }
  }
  /** Último relatório guardado do ativo, antes da pergunta de agora. */
  function ultimo(tk, dono = '') { const j = ler(), a = j.ativos[String(dono || '') + '|' + String(tk || '').toUpperCase()]; return a?.[0] || null; }

  /** v1840: ativos com relatório guardado, do mais novo ao mais velho. */
  function guardados(dono = '') { const pre = String(dono || '') + '|', j = ler(); return Object.keys(j.ativos).filter((k) => k.startsWith(pre) && j.ativos[k]?.[0]).map((k) => ({ ticker: k.slice(pre.length), em: j.ativos[k][0].em })).sort((a, b) => String(b.em).localeCompare(String(a.em))); }

  const NOMES = { preco: 'Preço', nota: 'Nota do app', justo: 'Preço justo do app', pl: 'P/L', pvp: 'P/VP', ev_ebitda: 'EV/EBITDA', roe: 'ROE', roic: 'ROIC', margem_bruta: 'Margem bruta', margem_ebitda: 'Margem EBITDA', margem_liquida: 'Margem líquida', div_liq_ebitda: 'Dívida líquida ÷ EBITDA', fcf_yield: 'Caixa livre ÷ valor de mercado', dy: 'Dividendo anunciado', dyPago: 'Dividendo pago', payout: 'Payout', cresc_receita_12m: 'Receita em 12 meses', cresc_lucro_12m: 'Lucro em 12 meses', lpa: 'Lucro por ação', vpa: 'Patrimônio por ação', f_score: 'F-Score' };
  const PCT = new Set(['roe', 'roic', 'margem_bruta', 'margem_ebitda', 'margem_liquida', 'fcf_yield', 'dy', 'dyPago', 'payout', 'cresc_receita_12m', 'cresc_lucro_12m']);
  const VEREDITO = { favoravel: 'Favorável', desfavoravel: 'Desfavorável', aguardar: 'Aguardar', inconclusivo: 'Inconclusivo' };
  /** O que mudou entre o relatório guardado e a ficha de agora. Só conta do app. */
  function comparar(ant, f) {
    if (!ant || !f) return null;
    const agora = retrato(f, null, ''), itens = [];
    const add = (k, a, b) => {
      a = num(a); b = num(b); if (a == null && b == null) return;
      if (a != null && b != null) { const d = b - a, rel = a !== 0 ? Math.abs(d / a) : Math.abs(d); if (Math.abs(d) < (PCT.has(k) ? 0.05 : 0.005) || rel < 0.002) return; itens.push({ k, nome: NOMES[k] || k, antes: a, agora: b, dif: r2(d), pct: a !== 0 && !PCT.has(k) ? r2((d / Math.abs(a)) * 100) : null, u: PCT.has(k) ? '%' : k === 'preco' || k === 'justo' || k === 'lpa' || k === 'vpa' ? 'r' : k === 'nota' || k === 'f_score' ? 'n' : 'x' }); }
      else itens.push({ k, nome: NOMES[k] || k, antes: a, agora: b, dif: null, pct: null, u: PCT.has(k) ? '%' : 'x', so: a == null ? 'novo' : 'saiu' });
    };
    add('preco', ant.preco, agora.preco); add('nota', ant.nota, agora.nota); add('justo', ant.justo, agora.justo);
    for (const k of CHAVES) add(k, ant.ind?.[k], agora.ind[k]);
    const dias = Math.max(0, Math.round((Date.parse(agora.em) - Date.parse(ant.em)) / 864e5));
    return { desde: ant.em, dias, por: ant.por, vereditoAntes: ant.veredito, balancoAntes: ant.balanco, balancoAgora: agora.balanco, balancoNovo: !!(ant.balanco && agora.balanco && ant.balanco !== agora.balanco), itens, iguais: !itens.length };
  }
  const fmtU = (u, v, m) => (v == null ? '—' : u === '%' ? nf(v, 2) + '%' : u === 'r' ? m + nf(v, 2) : u === 'n' ? nf(v, 0) : nf(v, 2) + 'x');
  function textoComparacao(c, f) {
    const m = f?.moeda === 'USD' ? 'US$ ' : 'R$ ', dt = (s) => String(s || '').slice(8, 10) + '/' + String(s || '').slice(5, 7) + '/' + String(s || '').slice(0, 4);
    if (!c) return '';
    const L = ['[O QUE MUDOU DESDE O ÚLTIMO RELATÓRIO · ' + dt(c.desde) + ' (' + c.dias + ' dias) · conta do app, não recalcule]'];
    if (c.vereditoAntes) L.push('Veredito daquele relatório: ' + VEREDITO[c.vereditoAntes] + '.');
    L.push(c.balancoNovo ? 'Saiu balanço novo: antes 12 meses até ' + dt(c.balancoAntes) + ', agora até ' + dt(c.balancoAgora) + '.' : 'Mesmo balanço daquele relatório (12 meses até ' + dt(c.balancoAgora || c.balancoAntes) + ').');
    if (c.iguais) L.push('Nenhum número da ficha mudou.');
    else L.push(c.itens.map((x) => x.nome + ': ' + fmtU(x.u, x.antes, m) + ' → ' + fmtU(x.u, x.agora, m) + (x.pct != null ? ' (' + (x.pct > 0 ? '+' : '') + nf(x.pct, 1) + '%)' : x.dif != null && x.u === '%' ? ' (' + (x.dif > 0 ? '+' : '') + nf(x.dif, 2) + ' p.p.)' : '')).join('; ') + '.');
    L.push('Explique o que essas mudanças significam e se o veredito muda. Não invente mudança que não está nesta lista.');
    return L.join('\n');
  }
  /* v1773: sem relatório guardado neste aparelho, compara com o que o app já tem: o trimestre anterior, o mesmo trimestre do ano passado e o preço de antes. */
  async function historico(tk, o = {}) {
    const t = String(tk || '').toUpperCase(); if (!ehBR(t)) return null;
    const ms = o.timeoutMs || 6000, FCs = w.DiarioFichasCompletas, H = w.DiarioHistoricoFundamentos;
    const [, px] = await Promise.all([tempo(FCs?.carregar?.('br'), ms), tempo(H?.precos?.(t, 'BR'), ms)]);
    const T = FCs?.empresaBr?.(t)?.tri || [];
    const tri = (x) => (x && x.t ? { t: x.t, rec: num(x.rec), luc: num(x.luc), ebit: num(x.ebit), div: num(x.div), cx: num(x.cx), pl: num(x.pl) } : null);
    const meses = (px?.meses || []).filter((x) => Array.isArray(x) && num(x[0]) != null && num(x[1]) > 0).map((x) => ({ data: new Date(x[0] * 1000).toISOString().slice(0, 10), preco: r2(x[1]) }));
    return { ticker: t, atual: tri(T[0]), anterior: tri(T[1]), anoAntes: tri(T[4]), meses };
  }
  /** O fechamento do mês da data (o histórico mensal marca cada mês pelo dia 1; vale o último ponto daquele mês). */
  const precoAte = (meses, data) => { const mes = String(data || '').slice(0, 7); let p = null; for (const x of meses || []) if (x.data.slice(0, 7) === mes) p = x; if (!p) return null; const d = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).toISOString().slice(0, 10); return { data: d, preco: p.preco }; };
  function compararBase(h, f) {
    if (!h || !f || !h.atual) return null;
    const bi = (v) => (num(v) == null ? null : r2(v / 1e9)), ml = (q) => (q?.rec > 0 && q?.luc != null ? r2((q.luc / q.rec) * 100) : null);
    const linhas = (q0, q1) => {
      if (!q0 || !q1) return [];
      const L = [['Receita do trimestre', bi(q1.rec), bi(q0.rec), 'b'], ['Lucro do trimestre', bi(q1.luc), bi(q0.luc), 'b'], ['EBIT do trimestre', bi(q1.ebit), bi(q0.ebit), 'b'], ['Margem líquida do trimestre', ml(q1), ml(q0), '%'], ['Dívida bruta', bi(q1.div), bi(q0.div), 'b'], ['Caixa', bi(q1.cx), bi(q0.cx), 'b'], ['Patrimônio', bi(q1.pl), bi(q0.pl), 'b']];
      return L.filter((x) => x[1] != null && x[2] != null).map(([nome, antes, agora, u]) => ({ nome, antes, agora, u, dif: r2(agora - antes), pct: u !== '%' && antes !== 0 ? r2(((agora - antes) / Math.abs(antes)) * 100) : null }));
    };
    const hoje = f.colhido ? String(f.colhido).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const mesPassado = (() => { const d = new Date(hoje + 'T12:00:00Z'); d.setUTCDate(0); return d.toISOString().slice(0, 10); })();
    const pTri = precoAte(h.meses, h.atual.t), pMes = precoAte(h.meses, mesPassado);
    const precos = [pTri && { rotulo: 'Fim do trimestre do balanço', ...pTri }, pMes && pMes.data !== pTri?.data && { rotulo: 'Fim do mês passado', ...pMes }].filter(Boolean).map((x) => ({ ...x, agora: f.preco, pct: f.preco && x.preco ? r2((f.preco / x.preco - 1) * 100) : null }));
    return { base: true, tri: h.atual.t, triAnterior: h.anterior?.t || null, triAnoAntes: h.anoAntes?.t || null, contraAnterior: linhas(h.atual, h.anterior), contraAno: linhas(h.atual, h.anoAntes), precos };
  }
  const fmtB = (u, v, m) => (v == null ? '—' : u === 'b' ? m + nf(v, 1) + ' bi' : u === '%' ? nf(v, 2) + '%' : m + nf(v, 2));
  function textoBase(c, f) {
    if (!c?.base) return '';
    const m = f?.moeda === 'USD' ? 'US$ ' : 'R$ ', dt = (s) => String(s || '').slice(8, 10) + '/' + String(s || '').slice(5, 7) + '/' + String(s || '').slice(0, 4);
    const lin = (L) => L.map((x) => x.nome + ' ' + fmtB(x.u, x.antes, m) + ' → ' + fmtB(x.u, x.agora, m) + (x.pct != null ? ' (' + (x.pct > 0 ? '+' : '') + nf(x.pct, 1) + '%)' : x.u === '%' ? ' (' + (x.dif > 0 ? '+' : '') + nf(x.dif, 2) + ' p.p.)' : '')).join('; ');
    const L = ['[SEM RELATÓRIO ANTERIOR NESTE APARELHO · ' + f.ticker + ' · comparação do app com o que já existe, não recalcule]',
      'Não responda "inconclusivo" por falta de relatório: faça a análise completa com a ficha de hoje e use esta comparação. Diga em uma linha que a partir desta resposta passa a haver relatório guardado para comparar.'];
    if (c.contraAnterior.length) L.push('Trimestre até ' + dt(c.tri) + ' contra o trimestre até ' + dt(c.triAnterior) + ': ' + lin(c.contraAnterior) + '.');
    if (c.contraAno.length) L.push('Mesmo trimestre do ano anterior (até ' + dt(c.triAnoAntes) + '): ' + lin(c.contraAno) + '.');
    if (c.precos.length) L.push('Preço de fechamento, sem ajuste por dividendos: ' + c.precos.map((p) => p.rotulo.toLowerCase() + ' (' + dt(p.data) + ') ' + m + nf(p.preco) + ' → agora ' + m + nf(p.agora) + (p.pct != null ? ' (' + (p.pct > 0 ? '+' : '') + nf(p.pct, 1) + '%)' : '')).join('; ') + '.');
    return L.join('\n');
  }
  /** A pergunta pede comparação com o relatório anterior? */
  function pedeComparacao(q) {
    const n = String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /\b(o que|oque|que)\s+(mudou|muda|mudaram|ha de novo|tem de novo)\b|\bmudou\b|\bmudanc\w*\b|\b(em relacao|comparad\w*|frente)\s+ao\s+(seu\s+|teu\s+|meu\s+|o\s+)?(ultimo|anterior)\b|\bdesde\s+o\s+(seu\s+|ultimo|relatorio)\b|\bultimo\s+relatorio\b|\brelatorio\s+anterior\b/.test(n) || /\b(diferenc\w*|compar\w*|evoluiu|evolucao)\b[^.?!]*\b(anterior|ultimo|passad\w*|antes)\b/.test(n); // v1773: \"qual a diferença do relatório anterior para o atual\"
  }

  return Object.freeze({ VERSAO, CHAVE, CHAVES, SERV, setorPT, foto, texto, servidor, guardar, ultimo, guardados, comparar, textoComparacao, pedeComparacao, historico, compararBase, textoBase, _retrato: retrato });
});
