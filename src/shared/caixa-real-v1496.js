/* v1496 — Caixa real normalizado, cenários com TIR real e debate da tese na ficha do ativo.
 * 1) Ponte do FCO reportado até a geração de caixa real sem crescimento e o caixa real normalizado, linha a linha.
 *    Linhas que o balanço anual da CVM permite vêm preenchidas (fonte "dado" ou "calculado"); as específicas de cada
 *    empresa (compra e venda de frota, swaps, PDD, créditos tributários parados) ficam para você preencher. Nada inventado.
 * 2) Cenários com geração real por ano, probabilidade e choques pontuais; TIR real de cada um pelo valor de mercado,
 *    TIR esperada (fluxo ponderado pelas probabilidades), preço justo na TIR exigida e com margem, ao lado da NTN-B.
 * 3) Debate com os conselheiros que já existem: Graham defende, Munger é o cético, Helmer, Schwartz e Dalio são
 *    consultados e a Áurea julga. Os ajustes da juíza só entram quando você toca em "Aplicar".
 * Tudo fica no aparelho (localStorage por conta). Nada vai para o Supabase. Sem timers e sem polling. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCaixaReal = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function (w) {
  'use strict';
  const VERSAO = 1496;
  const BASE = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
  const FOCUS_URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/focus-ipca.json', './dados-publicos/focus-ipca.json'];
  const K = 'diario-caixa-real-v1496';
  /* v1501: taxas reais da NTN-B por vencimento, geradas em dias úteis pelo GitHub Actions (Tesouro Transparente). */
  const NTNB_URLS = ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/ntnb-tesouro.json', './dados-publicos/ntnb-tesouro.json'];
  const K_TESES = 'diario-teses-v873';
  const NTNB_ANOS_PADRAO = 10, NTNB_VELHO_DU = 5;
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
  const fmt = (v, c = 0) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const pct = (v, c = 1) => (fin(v) ? fmt(v, c) + '%' : '—');
  const sn = (v, c = 0) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), c) : '—');
  const r2 = (v) => Math.round(v * 100) / 100;

  /* ---------------- ponte ---------------- */
  /* sinal: '-' a linha sempre reduz o caixa, '+' sempre soma, '±' entra como você digitar. */
  const LINHAS = Object.freeze([
    { key: 'fco', rotulo: 'FCO reportado', sinal: '±' },
    { key: 'capexFora', rotulo: '(−) Capex fora do ativo principal', sinal: '-' },
    { key: 'swaps', rotulo: '(−) Swaps e custo de captação fora do FCO', sinal: '-' },
    { key: 'compraVenda', rotulo: '(+) Compra − venda do ativo principal dentro do FCO', sinal: '±' },
    { key: 'deprec', rotulo: '(−) Depreciação do ativo principal', sinal: '-' },
    { key: 'repor', rotulo: '(−) Custo de repor o ativo já depreciado (imobilizado médio × IPCA)', sinal: '-' },
    { key: 'giroDev', rotulo: '(+) Capital de giro devolvido', sinal: '±' },
    { key: 'giroIpca', rotulo: '(−) Variação do capital de giro (capital de giro × IPCA)', sinal: '-' },
    { key: 'jurosIpca', rotulo: '(+) Parcela dos juros nominais que é só IPCA (dívida líquida × IPCA)', sinal: '+' },
    { key: 'pdd', rotulo: '(−) PDD recorrente que não vira caixa', sinal: '-' },
    { key: 'creditos', rotulo: '(−) Créditos tributários parados (PIS/Cofins e outros)', sinal: '-' },
    { key: 'outros', rotulo: '(−) Outros ajustes recorrentes', sinal: '-' },
  ]);
  const KEYS = LINHAS.map((l) => l.key);
  const ATE_SEM_CRESC = ['fco', 'capexFora', 'swaps', 'compraVenda', 'deprec', 'repor', 'giroDev', 'giroIpca'];
  const NORMALIZA = ['pdd', 'creditos', 'outros'];
  const linhaDe = (k) => LINHAS.find((l) => l.key === k);
  function sinalizar(key, v) {
    if (!fin(v)) return null;
    const s = linhaDe(key)?.sinal;
    return s === '-' ? -Math.abs(v) : s === '+' ? Math.abs(v) : v;
  }
  function numBR(s) {
    if (fin(s)) return s;
    let t = String(s ?? '').trim().replace(/[−–]/g, '-').replace(/\s|R\$|%/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if ((t.match(/\./g) || []).length > 1 || /^[-+]?\d{1,3}\.\d{3}$/.test(t)) t = t.replace(/\./g, ''); // 1.100 é mil e cem
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  /* Valores automáticos do último exercício anual da CVM (reais → R$ milhões). ipca em % a.a. */
  function autoPonte(anos, ipca) {
    const out = { exercicio: null, valores: {}, ref: {} };
    const ys = Object.keys(anos || {}).filter((y) => fin(anos[y]?.fco)).map(Number).sort((a, b) => a - b);
    if (!ys.length) return out;
    const Y = ys[ys.length - 1], a = anos[Y] || {}, b = anos[Y - 1] || {};
    const M = (x) => (fin(x) ? x / 1e6 : null);
    const med = (k) => (fin(a[k]) && fin(b[k]) ? (a[k] + b[k]) / 2 : fin(a[k]) ? a[k] : null);
    const ip = fin(ipca) ? ipca / 100 : null;
    out.exercicio = Y;
    const V = out.valores;
    V.fco = { valor: M(a.fco), fonte: 'dado', nota: `DFC 6.01 do exercício ${Y} (CVM).` };
    V.capexFora = { valor: null, fonte: 'voce', nota: fin(a.capex) ? `No DFC 6.02 a aquisição de imobilizado e intangível foi R$ ${fmt(M(a.capex))} mi. Preencha só a parte que não é o ativo principal; se o ativo principal é comprado aí, deixe zero.` : 'Preencha se houver capex que não é o ativo principal.' };
    V.swaps = { valor: null, fonte: 'voce', nota: 'Swaps e custos de captação pagos fora do FCO, se houver.' };
    V.compraVenda = { valor: null, fonte: 'voce', nota: 'Locadoras e empresas que compram o ativo principal dentro do FCO: compra menos venda desse ativo.' };
    V.deprec = { valor: fin(a.da) ? -M(a.da) : null, fonte: fin(a.da) ? 'dado' : 'voce', nota: fin(a.da) ? `Depreciação, amortização e exaustão do DFC 6.01.01 (${Y}). Se só parte é do ativo principal, ajuste.` : 'Depreciação do ativo principal.' };
    const im = med('imob');
    V.repor = { valor: fin(im) && ip != null ? -M(im) * ip : null, fonte: fin(im) && ip != null ? 'calculado' : 'voce', nota: fin(im) ? `Imobilizado médio de R$ ${fmt(M(im))} mi (BPA 1.02.03) × IPCA.` : 'Imobilizado médio × IPCA.' };
    V.giroDev = { valor: fin(a.vgiro) ? -M(a.vgiro) : null, fonte: fin(a.vgiro) ? 'dado' : 'voce', nota: fin(a.vgiro) ? `Variação de ativos e passivos dentro do FCO (DFC 6.01.02, ${Y}), com o sinal trocado. Se a compra do ativo principal está nessa conta, desconte-a aqui.` : 'Capital de giro que o crescimento consumiu e que volta sem crescimento.' };
    const giro = (fin(a.receb) || fin(a.estoq)) ? ['receb', 'estoq'].reduce((s, k) => s + (med(k) || 0), 0) - (med('forn') || 0) : null;
    V.giroIpca = { valor: fin(giro) && ip != null ? -Math.max(0, M(giro)) * ip : null, fonte: fin(giro) && ip != null ? 'calculado' : 'voce', nota: fin(giro) ? `Capital de giro médio de R$ ${fmt(M(giro))} mi (contas a receber + estoques − fornecedores) × IPCA.` : 'Capital de giro × IPCA.' };
    const dl = fin(a.div) ? (fin(b.div) ? (a.div - (a.cx || 0) + b.div - (b.cx || 0)) / 2 : a.div - (a.cx || 0)) : null;
    V.jurosIpca = { valor: fin(dl) && ip != null ? Math.max(0, M(dl)) * ip : null, fonte: fin(dl) && ip != null ? 'calculado' : 'voce', nota: fin(dl) ? `Dívida líquida média de R$ ${fmt(M(dl))} mi (empréstimos − caixa) × IPCA.` : 'Dívida líquida × IPCA.' };
    V.pdd = { valor: null, fonte: 'voce', nota: 'Perda com clientes que entra no resultado todo ano e não volta como caixa.' };
    V.creditos = { valor: null, fonte: 'voce', nota: 'Créditos de PIS/Cofins e outros que a empresa acumula e não consegue usar.' };
    V.outros = { valor: null, fonte: 'voce', nota: 'Qualquer outro ajuste recorrente que não vira caixa.' };
    out.ref = { capex: M(a.capex), dividaLiquida: fin(a.div) ? M(a.div - (a.cx || 0)) : null, acoes: fin(a.acoes) ? a.acoes : null };
    return out;
  }
  /* Suas edições (ou um ajuste aplicado do debate) por cima do automático. */
  function combinar(auto, ed) {
    const V = {};
    for (const l of LINHAS) {
      const base = auto?.valores?.[l.key] || { valor: null, fonte: 'voce', nota: '' };
      const e = ed?.[l.key];
      V[l.key] = e && (e.valor === null || fin(e.valor))
        ? { valor: e.valor, fonte: e.fonte === 'debate' ? 'debate' : 'voce', nota: base.nota, porque: e.porque || '', auto: base.valor }
        : { ...base, auto: base.valor };
    }
    return V;
  }
  function calcularPonte(V) {
    const itens = LINHAS.map((l) => ({ key: l.key, linha: l.rotulo, valor: fin(V?.[l.key]?.valor) ? sinalizar(l.key, V[l.key].valor) : null, fonte: V?.[l.key]?.fonte || 'voce' }));
    const soma = (ks) => itens.filter((i) => ks.includes(i.key)).reduce((s, i) => s + (i.valor || 0), 0);
    const semCrescimento = soma(ATE_SEM_CRESC);
    const real = semCrescimento + soma(['jurosIpca']);
    const normalizado = real + soma(NORMALIZA);
    return { itens, semCrescimento: r2(semCrescimento), real: r2(real), normalizado: r2(normalizado), vazias: itens.filter((i) => i.valor == null).map((i) => i.key) };
  }

  /* ---------------- cenários, TIR e preço justo ---------------- */
  function lerChoques(s) {
    if (Array.isArray(s)) return s.filter((x) => Number.isInteger(x?.ano) && fin(x?.valor));
    return String(s || '').split(/[;\n]+/).flatMap((p) => {
      const m = p.match(/(\d{4})\s*[:=]\s*([−\-+]?[\d.,]+)/);
      if (!m) return [];
      const v = numBR(m[2]);
      return fin(v) ? [{ ano: Number(m[1]), valor: v }] : [];
    });
  }
  const textoChoques = (cs) => (cs || []).map((c) => `${c.ano}: ${fmt(c.valor)}`).join('; ');
  /* Fluxo real ao acionista: geração do cenário todo ano (perpetuidade sem crescimento), mais os choques pontuais
   * no ano em que acontecem. anoBase é o ano corrente: um choque em anoBase+1 cai no ano 1. */
  function fluxo(c, anoBase) {
    const ch = lerChoques(c?.choques).filter((x) => x.ano > anoBase);
    const H = Math.max(1, ...ch.map((x) => x.ano - anoBase));
    const anual = Array.from({ length: H }, () => c.geracao);
    for (const x of ch) anual[x.ano - anoBase - 1] += x.valor;
    return { anual, terminal: c.geracao };
  }
  function vp(fl, r) {
    let s = 0;
    for (let t = 0; t < fl.anual.length; t++) s += fl.anual[t] / Math.pow(1 + r, t + 1);
    return s + fl.terminal / r / Math.pow(1 + r, fl.anual.length);
  }
  /* TIR real em % a.a.: taxa que iguala o valor presente do fluxo ao valor de mercado. */
  function tir(fl, vm) {
    if (!fin(vm) || vm <= 0 || !fl || !fin(fl.terminal) || fl.terminal <= 0) return null;
    let lo = 0.0001, hi = 5;
    if (vp(fl, lo) < vm) return null;
    if (vp(fl, hi) > vm) return null;
    for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (vp(fl, m) > vm) lo = m; else hi = m; }
    return r2(((lo + hi) / 2) * 100);
  }
  function ponderado(cens, anoBase) {
    const ok = (cens || []).filter((c) => fin(c.geracao) && fin(c.prob) && c.prob > 0);
    const tot = ok.reduce((s, c) => s + c.prob, 0);
    if (!ok.length || tot <= 0) return null;
    const fls = ok.map((c) => ({ p: c.prob / tot, f: fluxo(c, anoBase) }));
    const H = Math.max(...fls.map((x) => x.f.anual.length));
    const anual = Array.from({ length: H }, (_, t) => fls.reduce((s, x) => s + x.p * (x.f.anual[t] ?? x.f.terminal), 0));
    return { anual, terminal: fls.reduce((s, x) => s + x.p * x.f.terminal, 0), somaProb: tot, geracaoMedia: r2(ok.reduce((s, c) => s + c.prob * c.geracao, 0) / tot) };
  }
  /* Valor do patrimônio (R$ mi) e preço por ação que entregam a TIR exigida k (% a.a. real). */
  function precoJusto(fl, k, acoes) {
    if (!fl || !fin(k) || k <= 0 || !fin(fl.terminal) || fl.terminal <= 0) return null;
    const v = vp(fl, k / 100);
    if (!fin(v) || v <= 0) return null;
    return { valor: r2(v), preco: fin(acoes) && acoes > 0 ? r2((v * 1e6) / acoes) : null };
  }
  function resultado(est) {
    const { cenarios = [], par = {}, anoBase } = est;
    const vm = fin(par.valorMercado) ? par.valorMercado : fin(par.preco) && fin(par.acoes) ? (par.preco * par.acoes) / 1e6 : null;
    const cens = cenarios.map((c) => ({ ...c, tir: fin(c.geracao) ? tir(fluxo(c, anoBase), vm) : null }));
    const pd = ponderado(cenarios, anoBase);
    const esperada = pd ? tir(pd, vm) : null;
    const k = par.tirExigida, mg = fin(par.margem) ? par.margem : 2;
    return {
      valorMercado: fin(vm) ? r2(vm) : null, cenarios: cens, somaProb: pd?.somaProb ?? 0, geracaoMedia: pd?.geracaoMedia ?? null, tirEsperada: esperada,
      premioNtnb: fin(esperada) && fin(par.ntnb) ? r2(esperada - par.ntnb) : null,
      justo: pd && fin(k) ? precoJusto(pd, k, par.acoes) : null,
      justoMargem: pd && fin(k) ? precoJusto(pd, k + mg, par.acoes) : null, margem: mg,
    };
  }

  /* ---------------- guarda local (por conta) ---------------- */
  function uid() { try { /* eslint-disable-next-line no-undef */ const s = (typeof SESS !== 'undefined' && SESS) || w.SESS; return String(s?.uid || s?.user?.id || 'local'); } catch { return 'local'; } }
  function token() { try { /* eslint-disable-next-line no-undef */ const s = (typeof SESS !== 'undefined' && SESS) || w.SESS; return String(s?.at || s?.access_token || ''); } catch { return ''; } }
  const chave = () => K + ':' + uid();
  function lerTudo() { try { const j = JSON.parse(w.localStorage?.getItem(chave()) || '{}'); return j && j.t ? j : { v: 1, t: {} }; } catch { return { v: 1, t: {} }; } }
  function ler(tk) { return lerTudo().t[tk] || { ed: {}, par: {}, cen: null, deb: [] }; }
  function gravar(tk, d) {
    try {
      const all = lerTudo(); d.em = new Date().toISOString(); d.deb = (d.deb || []).slice(0, 12); all.t[tk] = d;
      const ks = Object.keys(all.t).sort((a, b) => String(all.t[b].em).localeCompare(String(all.t[a].em)));
      for (const x of ks.slice(30)) delete all.t[x];
      w.localStorage?.setItem(chave(), JSON.stringify(all));
      return true;
    } catch { return false; }
  }

  /* ---------------- dados (Cloudflare e arquivo público) ---------------- */
  const memo = new Map();
  async function historico(tk, signal) {
    if (memo.has('h:' + tk)) return memo.get('h:' + tk);
    const r = await fetch(BASE + '/v1/cvm-historico?ticker=' + encodeURIComponent(tk), { signal, credentials: 'omit' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw Error(j.error || 'HTTP ' + r.status);
    memo.set('h:' + tk, j); return j;
  }
  async function ipcaFocus(ano, signal) {
    if (memo.has('ipca:' + ano)) return memo.get('ipca:' + ano);
    for (const u of FOCUS_URLS) {
      try {
        const r = await fetch(u, { signal, credentials: 'omit' }); if (!r.ok) continue;
        const j = await r.json(); const s = j?.series?.[String(ano)];
        const ult = Array.isArray(s) && s.length ? s[s.length - 1] : null;
        if (ult && fin(ult.v)) { const out = { valor: ult.v, data: ult.d, fonte: `Focus (BCB): IPCA esperado para ${ano}` }; memo.set('ipca:' + ano, out); return out; }
      } catch (e) { if (signal?.aborted) throw e; }
    }
    const mf = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal;
    const v = Number(mf?.brasil?.ipca_12m?.valor);
    return Number.isFinite(v) && v > 0 ? { valor: v, data: mf.brasil.ipca_12m.data || '', fonte: 'IPCA acumulado em 12 meses' } : null;
  }
  function ntnbApp() {
    const mf = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal;
    const v = Number(mf?.brasil?.ntnb_real?.valor);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  /* ---------------- NTN-B do Tesouro (v1501) ---------------- */
  async function ntnbTesouro(signal) {
    if (memo.has('ntnb')) return memo.get('ntnb');
    for (const u of NTNB_URLS) {
      try {
        const r = await fetch(u, { signal, credentials: 'omit' }); if (!r.ok) continue;
        const j = await r.json();
        if (j && /^\d{4}-\d{2}-\d{2}$/.test(String(j.dataBase)) && Array.isArray(j.titulos) && j.titulos.length) { memo.set('ntnb', j); return j; }
      } catch (e) { if (signal?.aborted) throw e; }
    }
    return null;
  }
  /* Horizonte escrito na tese ("12 meses", "3 anos", "até 2030", "5a") em anos; null se não der para ler. */
  function horizonteAnos(txt, hoje) {
    const t = String(txt ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t.trim()) return null;
    const ano0 = (hoje instanceof Date ? hoje : new Date()).getFullYear();
    let m = t.match(/\b(20\d{2})\b/); if (m && +m[1] > ano0) return +m[1] - ano0;
    m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:anos?|a)\b/); if (m) { const v = Number(m[1].replace(',', '.')); if (v > 0) return v; }
    m = t.match(/(\d+)\s*(?:mes(?:es)?|m)\b/); if (m && +m[1] > 0) return +m[1] / 12;
    return null;
  }
  /* Tese do ativo guardada no aparelho (Research › Teses): a ativa mais recente. */
  function teseDe(tk) {
    try {
      const l = JSON.parse(w.localStorage?.getItem(K_TESES) || '[]');
      const minhas = (Array.isArray(l) ? l : []).filter((x) => String(x?.tk || '').toUpperCase() === String(tk).toUpperCase());
      const ativas = minhas.filter((x) => !x.status || x.status === 'ativa');
      return (ativas.length ? ativas : []).sort((a, b) => String(b.atualizada || '').localeCompare(String(a.atualizada || '')))[0] || null;
    } catch { return null; }
  }
  const somaAnos = (iso, anos) => { const d = new Date(iso + 'T12:00:00Z'); return new Date(d.getTime() + anos * 365.25 * 864e5); };
  /* Vencimento mais perto do horizonte (a partir da data do dado). Empate: a NTN-B com juros semestrais. */
  function escolherNtnb(dado, anos) {
    const base = String(dado?.dataBase || '');
    const lista = (dado?.titulos || []).filter((t) => t && /^\d{4}-\d{2}-\d{2}$/.test(String(t.vencimento)) && t.vencimento > base && (fin(t.taxaCompra) || fin(t.taxaVenda)));
    if (!base || !lista.length) return null;
    const pedido = fin(anos) && anos > 0, h = pedido ? anos : NTNB_ANOS_PADRAO, alvo = somaAnos(base, h).getTime();
    const dist = (t) => Math.abs(new Date(t.vencimento + 'T12:00:00Z').getTime() - alvo);
    const melhor = lista.slice().sort((a, b) => dist(a) - dist(b) || (a.codigo === 'NTN-B' ? -1 : 0) - (b.codigo === 'NTN-B' ? -1 : 0))[0];
    const compra = fin(melhor.taxaCompra);
    return {
      taxa: compra ? melhor.taxaCompra : melhor.taxaVenda, tipoTaxa: compra ? 'compra' : 'venda',
      titulo: melhor.titulo || 'Tesouro IPCA+', codigo: melhor.codigo || 'NTN-B', vencimento: melhor.vencimento,
      dataBase: base, anosAlvo: h, peloHorizonte: pedido, fonte: dado.fonte || 'Tesouro Transparente',
    };
  }
  const isoDia = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  function hojeSP(agora) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora); } catch { return isoDia(agora); }
  }
  /* Dias úteis da B3 depois da data do dado até hoje (calendário do app quando houver; senão, seg. a sex.). */
  function diasUteisDesde(iso, agora, ehUtil) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return null;
    const fim = hojeSP(agora instanceof Date ? agora : new Date(agora ?? Date.now()));
    const util = ehUtil || ((dia) => {
      try { const v = w.DiarioSessoes?.tradingDay?.('B3', dia); if (v === true || v === false) return v; } catch {}
      const g = new Date(dia + 'T12:00:00Z').getUTCDay(); return g !== 0 && g !== 6;
    });
    let n = 0, d = new Date(iso + 'T12:00:00Z');
    for (let i = 0; i < 400; i++) { d = new Date(d.getTime() + 864e5); const s = isoDia(d); if (s > fim) break; if (util(s)) n++; }
    return n;
  }
  /* Taxa usada: a que você digitou vence; senão a do Tesouro; senão a que o app já tinha (Termômetro fiscal). */
  function ntnbParametro(digitada, dado, anos, agora) {
    const auto = escolherNtnb(dado, anos);
    if (auto) { auto.diasUteis = diasUteisDesde(auto.dataBase, agora); auto.velho = fin(auto.diasUteis) && auto.diasUteis > NTNB_VELHO_DU; }
    if (fin(digitada)) return { valor: digitada, fonte: 'digitado', auto };
    if (auto && fin(auto.taxa)) return { valor: auto.taxa, fonte: 'tesouro', auto };
    const app = ntnbApp();
    return fin(app) ? { valor: app, fonte: 'app', auto: null } : { valor: null, fonte: '', auto: null };
  }
  /* v1498: o preço segue a mesma ordem do app (Profit primeiro). Com a bolsa fechada a barra pode não ter o
   * ativo; aí vale o Preço único (rota de cotações do Cloudflare, que dá o último fechamento). */
  /* v1652: preço único primeiro (DiarioPreco, o mesmo de todas as telas); antes dele só o Profit vivo da ponte
   * (≤ 3 min, a mesma janela do preço único). TRM.melhorPx fica de reserva (futuros, moedas). */
  function precoAgora(tk) {
    try { const pf = w.TRM?.profitDe?.(tk); if (pf && pf.px > 0 && Date.now() - (pf.up || 0) < 18e4) return { px: +pf.px, fonte: 'Profit' }; } catch {}
    try { const q = w.DiarioPreco?.get?.(tk); if (q && q.px > 0) return { px: q.px, fonte: q.fonte || q.src || '' }; } catch {}
    try { const q = w.TRM?.melhorPx?.(tk); if (q && q.px > 0) return { px: q.px, fonte: q.fonte || '' }; } catch {}
    return null;
  }
  /* Sem preço na hora, pede uma leitura ao Preço único; espera no máximo o balanço chegar (sem timer). */
  async function precoBuscado(tk, ate) {
    const ja = precoAgora(tk); if (ja || !w.DiarioPreco?.buscar) return ja;
    try { await Promise.race([w.DiarioPreco.buscar(Date.now(), true), ate]); } catch {}
    return precoAgora(tk);
  }

  /* Monta o estado completo de um ativo: dados, suas edições e os resultados. */
  async function carregar(tk, signal) {
    const anoBase = new Date().getFullYear();
    const hp = historico(tk, signal);
    const ntp = ntnbTesouro(signal).catch(() => null); // v1501: em paralelo com o balanço
    const [h, ip] = await Promise.all([hp, ipcaFocus(anoBase + 1, signal).catch(() => null), precoBuscado(tk, hp.catch(() => null))]);
    return montarEstado(tk, h, ip, anoBase, await ntp);
  }
  function montarEstado(tk, h, ip, anoBase, nt) {
    const d = ler(tk), par0 = d.par || {};
    const ipca = fin(par0.ipca) ? par0.ipca : ip?.valor ?? null;
    const auto = autoPonte(h?.anos, ipca);
    const V = combinar(auto, d.ed);
    const ponte = calcularPonte(V);
    const q = precoAgora(tk);
    const tese = teseDe(tk), hz = horizonteAnos(tese?.horizonte);
    const nb = ntnbParametro(fin(par0.ntnb) ? par0.ntnb : null, nt === undefined ? memo.get('ntnb') || null : nt, hz);
    const par = {
      ipca, ipcaFonte: fin(par0.ipca) ? 'você' : ip?.fonte || '',
      ntnb: nb.valor, ntnbFonte: nb.fonte, ntnbAuto: nb.auto, ntnbHorizonte: tese?.horizonte && fin(hz) ? String(tese.horizonte).slice(0, 40) : '', tirExigida: fin(par0.tirExigida) ? par0.tirExigida : null, margem: fin(par0.margem) ? par0.margem : 2,
      preco: fin(par0.preco) ? par0.preco : q?.px ?? null, precoFonte: fin(par0.preco) ? 'você' : q?.fonte || '',
      acoes: fin(par0.acoes) ? par0.acoes : auto.ref.acoes, valorMercado: fin(par0.valorMercado) ? par0.valorMercado : null,
    };
    const cenarios = Array.isArray(d.cen) && d.cen.length ? d.cen : [{ nome: 'Base', geracao: ponte.normalizado, prob: 100, choques: [], nota: 'Caixa real normalizado da ponte.', auto: true }];
    if (cenarios.length === 1 && cenarios[0].auto) cenarios[0].geracao = ponte.normalizado;
    const est = { tk, nome: h?.nome || '', setor: h?.setor || '', anoBase, exercicio: auto.exercicio, V, ponte, par, cenarios, ref: auto.ref, deb: d.deb || [] };
    est.res = resultado(est);
    return est;
  }

  /* ---------------- debate ---------------- */
  function pedidoDebate(est, mensagem) {
    const ultimo = est.deb[0];
    const historico = ultimo ? [...(ultimo.mensagem ? [{ quem: 'voce', texto: ultimo.mensagem }] : []), { quem: 'juiza', texto: ultimo.resultado?.juiza?.conclusao || '' }] : [];
    return {
      tk: est.tk, empresa: est.nome, setor: est.setor, anoBase: est.anoBase,
      ponte: { itens: est.ponte.itens, semCrescimento: est.ponte.semCrescimento, real: est.ponte.real, normalizado: est.ponte.normalizado, exercicio: est.exercicio ? 'DFP ' + est.exercicio : '' },
      parametros: { ipca: est.par.ipca, ntnb: est.par.ntnb, tirExigida: est.par.tirExigida, margem: est.par.margem, valorMercado: est.res.valorMercado, preco: est.par.preco, acoes: est.par.acoes, dividaLiquida: est.ref.dividaLiquida },
      cenarios: est.res.cenarios.map((c) => ({ nome: c.nome, geracao: c.geracao, prob: c.prob, tir: c.tir, nota: c.nota || '', choques: lerChoques(c.choques) })),
      tirEsperada: est.res.tirEsperada, historico, mensagem: String(mensagem || '').trim().slice(0, 900),
    };
  }
  async function debater(est, mensagem, signal) {
    const tk = token();
    if (!tk) throw Error('Entre na sua conta para rodar o debate do Conselho.');
    const r = await fetch(BASE + '/v1/caixa-debate', { method: 'POST', credentials: 'omit', signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(pedidoDebate(est, mensagem)) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw Error(j.erro || 'O Conselho não respondeu agora (HTTP ' + r.status + ').');
    const d = ler(est.tk);
    d.deb = [{ em: new Date().toISOString(), mensagem: String(mensagem || '').trim().slice(0, 900), resultado: j.resultado, modelo: j.modelo || '', fallback: !!j.fallback_deterministico, aplicados: [], cenariosAplicados: false }, ...(d.deb || [])];
    gravar(est.tk, d);
    return d.deb[0];
  }
  /* Aplica um ajuste da juíza: vira a linha com fonte "debate" e o porquê fica gravado no histórico. */
  function aplicarAjuste(tk, i, j) {
    const d = ler(tk), deb = d.deb?.[i], a = deb?.resultado?.juiza?.ajustes?.[j];
    if (!a || !KEYS.includes(a.linha) || !fin(a.valor)) return false;
    d.ed = d.ed || {};
    d.ed[a.linha] = { valor: a.valor, fonte: 'debate', porque: a.porque || '', em: new Date().toISOString() };
    deb.aplicados = [...new Set([...(deb.aplicados || []), j])];
    return gravar(tk, d);
  }
  function aplicarCenarios(tk, i) {
    const d = ler(tk), deb = d.deb?.[i], cs = deb?.resultado?.juiza?.cenarios;
    if (!Array.isArray(cs) || !cs.length) return false;
    d.cen = cs.map((c) => ({ nome: c.nome, geracao: c.geracao, prob: c.prob, choques: lerChoques(c.choques), nota: c.nota || '', origem: 'debate' }));
    deb.cenariosAplicados = true;
    return gravar(tk, d);
  }

  /* ---------------- tela ---------------- */
  let cssOk = false, ctrl = null;
  function css() {
    const d = w.document; if (cssOk || !d?.head || !d.createElement) return; cssOk = true;
    const s = d.createElement('style');
    s.textContent = `
.cxr-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(5,7,12,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center}
.cxr{width:min(820px,100%);max-height:92vh;overflow:auto;overflow-x:clip;background:#0B0E15;border:1px solid #1E232E;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));color:#E2E8F0;font-variant-numeric:tabular-nums;font-size:14px}
@media(min-width:860px){.cxr-ov{align-items:center}.cxr{border-radius:16px}}
.cxr h2{font-size:18px;margin:0}.cxr h3{font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#94A3B8;margin:18px 0 8px}
.cxr-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
.cxr-btn{min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;font-size:13px;cursor:pointer}.cxr-btn.cxr-pri{border-color:#93C5FD;color:#93C5FD}.cxr-btn[disabled]{opacity:.5;cursor:default}
.cxr-l{display:grid;grid-template-columns:minmax(0,1fr) 116px;gap:4px 8px;align-items:center;padding:6px 0;border-bottom:1px solid #1E232E}
.cxr-l label{font-size:13px;color:#CBD5E1;min-width:0}.cxr-l small{grid-column:1/-1;color:#64748B;font-size:12px;line-height:1.4}
.cxr input,.cxr textarea{min-height:40px;border-radius:10px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;padding:0 10px;font-size:16px;font-variant-numeric:tabular-nums;width:100%;box-sizing:border-box}
.cxr textarea{padding:8px 10px;min-height:72px;resize:vertical}.cxr input[data-cxr-l]{text-align:right}
.cxr-tot{display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid #334155;font-weight:600}.cxr-tot b{color:#F8FAFC}
.cxr-tag{display:inline-block;font-size:11px;padding:0 6px;border-radius:6px;border:1px solid #1E232E;color:#94A3B8;margin-left:6px;vertical-align:middle;font-weight:500}
.cxr-tag-dado{color:#93C5FD;border-color:#1E3A8A}.cxr-tag-calculado{color:#C4B5FD;border-color:#4C1D95}.cxr-tag-debate{color:#FDE68A;border-color:#78350F}.cxr-tag-ia{color:#FCA5A5;border-color:#7F1D1D}
.cxr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.cxr-kv{border:1px solid #1E232E;border-radius:12px;padding:8px 10px;background:#0F1420}.cxr-kv span{display:block;font-size:12px;color:#94A3B8}.cxr-kv b{font-size:16px}
.cxr-cen{border:1px solid #1E232E;border-radius:12px;padding:10px;margin:8px 0;background:#0F1420}.cxr-cen .cxr-grid{grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}
.cxr-cen label{font-size:12px;color:#94A3B8;display:block}.cxr-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.cxr-m{color:#94A3B8}.cxr-s{font-size:12px;color:#64748B;line-height:1.45}.cxr-g{color:#86EFAC}.cxr-r{color:#FCA5A5}
.cxr-fala{border-left:3px solid #1E3A8A;padding:6px 10px;margin:8px 0;background:#0F1420;border-radius:6px}.cxr-fala.cxr-cet{border-color:#7F1D1D}.cxr-fala.cxr-jz{border-color:#78350F}
.cxr-fala b{display:block;font-size:13px;margin-bottom:2px}.cxr-fala ul{margin:4px 0 0 16px;padding:0}
.cxr-aj{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #1E232E}
.cxr-det{border-top:1px solid #1E232E}.cxr-det>summary{min-height:40px;display:flex;align-items:center;cursor:pointer;list-style:none;gap:8px}.cxr-det>summary::-webkit-details-marker{display:none}
.cxr-msg{color:#FDE68A;font-size:13px;min-height:18px}.cxr-velho{display:block;color:#FDE68A;font-size:12px;line-height:1.4;margin-top:2px}
.cxr-emb .fa-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:6px 12px}.cxr-emb .fa-kv{display:flex;justify-content:space-between;gap:8px;min-width:0;font-size:13px}
.cxr-emb .fa-kv b{color:inherit;text-align:right;white-space:nowrap}.cxr-emb .fa-kv span,.cxr-emb .fa-mut{color:inherit;opacity:.72}`;
    d.head.appendChild(s);
  }
  const tag = (f) => `<span class="cxr-tag cxr-tag-${esc(f)}">${esc({ dado: 'dado', calculado: 'calculado', voce: 'você', debate: 'debate', digitado: 'digitado' }[f] || f)}</span>`;
  const dataBR = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');
  const anoDe = (iso) => String(iso || '').slice(0, 4);
  /* v1501: de onde veio a NTN-B usada (Tesouro, digitada ou a do app), com o aviso de dado velho. */
  function ntnbAviso(a) {
    return a?.velho ? `<span class="cxr-velho" role="note">Dado velho: ${esc(dataBR(a.dataBase))}, há ${a.diasUteis} dias úteis. Confira a taxa de hoje no Tesouro.</span>` : '';
  }
  function ntnbNotaHtml(p) {
    const a = p.ntnbAuto;
    const desc = a ? `${esc(a.titulo)} ${esc(anoDe(a.vencimento))} (venc. ${esc(dataBR(a.vencimento))}), taxa de ${a.tipoTaxa}, dado de ${esc(dataBR(a.dataBase))} · Tesouro Transparente. ${a.peloHorizonte ? `Vencimento mais perto do horizonte da tese (${esc(p.ntnbHorizonte)}).` : 'Vencimento de cerca de 10 anos (sem horizonte na tese).'}` : '';
    if (p.ntnbFonte === 'digitado') return `${tag('digitado')} Vale a taxa que você digitou.${a && fin(a.taxa) ? ` No Tesouro: ${pct(a.taxa, 2)} (${esc(a.codigo)} ${esc(anoDe(a.vencimento))}, ${esc(dataBR(a.dataBase))}). <button type="button" class="cxr-btn" data-cxr-ntnb-auto="1" style="min-height:28px;padding:0 8px;font-size:12px">usar a do Tesouro</button>` : ''}`;
    if (p.ntnbFonte === 'tesouro') return `${tag('dado')} ${desc} ${ntnbAviso(a)}`;
    if (p.ntnbFonte === 'app') return `${tag('dado')} Taxa do Termômetro fiscal do app; o arquivo do Tesouro não chegou agora.`;
    return 'Digite a taxa real da NTN-B longa: o arquivo do Tesouro não chegou agora.';
  }
  const ntnbCurto = (p) => (p.ntnbFonte === 'tesouro' && p.ntnbAuto ? ` (venc. ${esc(anoDe(p.ntnbAuto.vencimento))})` : p.ntnbFonte === 'digitado' ? ' (digitado)' : '');
  const inp = (attr, v, lbl, ph = '') => `<input type="text" inputmode="decimal" ${attr} value="${fin(v) ? esc(fmt(v, Math.abs(v) < 100 && v % 1 ? 2 : 0)) : ''}" aria-label="${esc(lbl)}" placeholder="${esc(ph)}" autocomplete="off">`;

  function htmlFicha(tk, o) {
    css();
    const intro = `<p class="fa-mut" style="margin:0 0 8px">Do FCO reportado ao caixa real sem crescimento, cenários com TIR real e o debate do Conselho (Graham defende, Munger questiona, Áurea julga).</p>`;
    if (o?.aberto) return intro + `<div data-cxr-ficha="${esc(tk)}" data-cxr-aberto="1"><p class="fa-mut">Lendo o balanço anual…</p></div>`;
    return intro + `<div data-cxr-ficha="${esc(tk)}"><p class="fa-mut">Lendo o balanço anual…</p></div>
      <button type="button" class="cxr-btn cxr-pri" data-cxr-abrir="${esc(tk)}" style="min-height:40px;padding:6px 12px;border-radius:10px">Abrir ponte, cenários e debate</button>`;
  }
  function resumoHtml(est) {
    const r = est.res, ult = est.deb[0];
    return `<div class="fa-grid">
      <div class="fa-kv"><span>Caixa real normalizado</span><b>R$ ${fmt(est.ponte.normalizado)} mi/ano</b></div>
      <div class="fa-kv"><span>TIR real esperada</span><b>${pct(r.tirEsperada)}</b></div>
      <div class="fa-kv"><span>NTN-B real${ntnbCurto(est.par)}</span><b>${pct(est.par.ntnb, 2)}</b></div>
      ${fin(r.premioNtnb) ? `<div class="fa-kv"><span>Prêmio sobre a NTN-B</span><b>${sn(r.premioNtnb, 1)} p.p.</b></div>` : ''}
      ${r.justo?.preco ? `<div class="fa-kv"><span>Preço justo (${pct(est.par.tirExigida)})</span><b>${fmt(r.justo.preco, 2)}</b></div>` : ''}
    </div>${est.par.ntnbAuto?.velho && est.par.ntnbFonte === 'tesouro' ? `<p class="fa-mut" style="margin:6px 0">${ntnbAviso(est.par.ntnbAuto)}</p>` : ''}${est.ponte.vazias.length ? `<p class="fa-mut" style="margin:6px 0">${est.ponte.vazias.length} linha${est.ponte.vazias.length > 1 ? 's' : ''} da ponte para você preencher.</p>` : ''}${ult ? `<p class="fa-mut" style="margin:6px 0">Último debate (${esc(String(ult.em).slice(0, 10).split('-').reverse().join('/'))}): ${esc(String(ult.resultado?.juiza?.conclusao || '').slice(0, 180))}</p>` : ''}`;
  }
  async function pintarFicha(tk, body, sig) {
    const box = body?.querySelector?.('[data-fa-sec="caixareal"] [data-cxr-ficha]'); if (!box) return;
    return pintarCaixa(box, tk, sig);
  }
  /* v1497: a mesma seção no detalhe do ativo em Research › Rankings. data-cxr-init faz a tela
     de Rankings manter o resumo já pintado quando só a cotação muda. */
  function hidratar(root) {
    const boxes = root?.querySelectorAll?.('[data-fa-sec="caixareal"] [data-cxr-ficha]:not([data-cxr-init])') || [];
    for (const box of boxes) {
      const tk = box.getAttribute('data-cxr-ficha'); if (!tk) continue;
      box.setAttribute('data-cxr-init', '1');
      if (box.getAttribute('data-cxr-aberto')) montarAberto(box, tk); else pintarCaixa(box, tk).catch(() => {});
    }
  }
  async function pintarCaixa(box, tk, sig) {
    try {
      const est = await carregar(tk, sig);
      if (sig?.aborted) return;
      box.innerHTML = est.exercicio ? resumoHtml(est) : '<p class="fa-mut">Sem FCO no balanço anual da CVM para montar a ponte.</p>';
    } catch (e) {
      if (sig?.aborted) return;
      box.innerHTML = `<p class="fa-mut">${/Sem hist/.test(String(e?.message)) ? 'Sem balanço da CVM para ' + esc(tk) + ': a ponte vale para companhias abertas brasileiras.' : 'Balanço anual indisponível agora.'}</p>`;
    }
  }

  function ponteHtml(est) {
    const rows = LINHAS.map((l) => {
      const v = est.V[l.key];
      const tot = l.key === 'jurosIpca' ? `<div class="cxr-tot"><span>(=) Geração de caixa sem crescimento</span><b data-cxr-tot="semCrescimento">${sn(est.ponte.semCrescimento)}</b></div>` : l.key === 'pdd' ? `<div class="cxr-tot"><span>(=) Geração de caixa real sem crescimento</span><b data-cxr-tot="real">${sn(est.ponte.real)}</b></div>` : '';
      const nota = [v.nota, v.porque ? 'Ajuste do debate: ' + v.porque : ''].filter(Boolean).join(' ');
      const volta = (v.fonte === 'voce' || v.fonte === 'debate') && fin(v.auto) ? ` <button type="button" class="cxr-btn" data-cxr-volta="${l.key}" aria-label="Voltar ao valor do balanço" style="min-height:28px;padding:0 8px;font-size:12px">voltar ao balanço</button>` : '';
      return tot + `<div class="cxr-l"><label for="cxr-${l.key}">${esc(l.rotulo)}${tag(v.fonte)}</label>${inp(`id="cxr-${l.key}" data-cxr-l="${l.key}"`, fin(v.valor) ? sinalizar(l.key, v.valor) : null, l.rotulo, 'preencher')}<small>${esc(nota)}${volta}</small></div>`;
    }).join('');
    return rows + `<div class="cxr-tot"><span>(=) Caixa real normalizado</span><b data-cxr-tot="normalizado">${sn(est.ponte.normalizado)}</b></div>`;
  }
  function parHtml(est) {
    const p = est.par, r = est.res;
    const campo = (k, v, lbl, nota) => `<div><label class="cxr-s" for="cxr-p-${k}">${esc(lbl)}</label>${inp(`id="cxr-p-${k}" data-cxr-p="${k}"`, v, lbl)}<small class="cxr-s">${esc(nota || '')}</small></div>`;
    return `<div class="cxr-grid">
      ${campo('ipca', p.ipca, 'IPCA (% a.a.)', p.ipcaFonte)}
      <div><label class="cxr-s" for="cxr-p-ntnb">NTN-B real (% a.a.)</label>${inp('id="cxr-p-ntnb" data-cxr-p="ntnb"', p.ntnb, 'NTN-B real (% a.a.)', 'digite a taxa')}<small class="cxr-s" data-cxr-ntnb-info>${ntnbNotaHtml(p)}</small></div>
      ${campo('tirExigida', p.tirExigida, 'TIR real exigida (% a.a.)', 'Para o preço justo.')}
      ${campo('margem', p.margem, 'Margem de segurança (p.p.)', '')}
      ${campo('preco', p.preco, 'Preço da ação (R$)', p.precoFonte)}
      ${campo('acoes', p.acoes, 'Ações em circulação', est.exercicio ? 'CVM, ' + est.exercicio : '')}
    </div><p class="cxr-s">Valor de mercado: <b data-cxr-vm>R$ ${fmt(r.valorMercado)} mi</b>.</p>`;
  }
  function cenHtml(est) {
    return est.res.cenarios.map((c, i) => `<div class="cxr-cen" data-cxr-cen="${i}">
      <div class="cxr-grid">
        <div><label for="cxr-c${i}-nome">Cenário</label><input type="text" id="cxr-c${i}-nome" data-cxr-c="${i}" data-cxr-k="nome" value="${esc(c.nome)}" autocomplete="off"></div>
        <div><label for="cxr-c${i}-g">Geração real/ano (R$ mi)</label>${inp(`id="cxr-c${i}-g" data-cxr-c="${i}" data-cxr-k="geracao"`, c.geracao, 'Geração real por ano')}</div>
        <div><label for="cxr-c${i}-p">Probabilidade (%)</label>${inp(`id="cxr-c${i}-p" data-cxr-c="${i}" data-cxr-k="prob"`, c.prob, 'Probabilidade')}</div>
        <div><label>TIR real</label><b data-cxr-cen-tir="${i}" style="display:block;min-height:40px;line-height:40px">${pct(c.tir)}</b></div>
      </div>
      <label for="cxr-c${i}-ch" style="margin-top:6px">Choques pontuais (ano: R$ mi; separe com ;)</label><input type="text" id="cxr-c${i}-ch" data-cxr-c="${i}" data-cxr-k="choques" value="${esc(textoChoques(lerChoques(c.choques)))}" placeholder="2027: -1.100; 2028: -1.100" autocomplete="off">
      <label for="cxr-c${i}-n" style="margin-top:6px">Premissa</label><input type="text" id="cxr-c${i}-n" data-cxr-c="${i}" data-cxr-k="nota" value="${esc(c.nota || '')}" autocomplete="off">
      <div class="cxr-acts">${c.origem === 'debate' ? tag('debate') : ''}<button type="button" class="cxr-btn" data-cxr-cen-del="${i}">Tirar cenário</button></div>
    </div>`).join('') + `<div class="cxr-acts"><button type="button" class="cxr-btn" data-cxr-cen-add="1">Adicionar cenário</button></div>`;
  }
  function resHtml(est) {
    const r = est.res, p = est.par;
    const aviso = r.somaProb && Math.abs(r.somaProb - 100) > 0.5 ? `<p class="cxr-msg">As probabilidades somam ${fmt(r.somaProb, 1)}%: a TIR esperada usa os pesos proporcionais.</p>` : '';
    return `${aviso}<div class="cxr-grid">
      <div class="cxr-kv"><span>Geração média ponderada</span><b>R$ ${fmt(r.geracaoMedia)} mi</b></div>
      <div class="cxr-kv"><span>TIR real esperada</span><b>${pct(r.tirEsperada)}</b></div>
      <div class="cxr-kv"><span>NTN-B real${ntnbCurto(p)}</span><b>${pct(p.ntnb, 2)}</b>${p.ntnbFonte === 'tesouro' && p.ntnbAuto?.velho ? '<span class="cxr-velho">dado velho</span>' : ''}</div>
      <div class="cxr-kv"><span>Prêmio sobre a NTN-B</span><b class="${fin(r.premioNtnb) ? (r.premioNtnb >= 0 ? 'cxr-g' : 'cxr-r') : ''}">${fin(r.premioNtnb) ? sn(r.premioNtnb, 1) + ' p.p.' : '—'}</b></div>
      <div class="cxr-kv"><span>Preço justo na TIR exigida</span><b>${r.justo?.preco ? 'R$ ' + fmt(r.justo.preco, 2) : '—'}</b></div>
      <div class="cxr-kv"><span>Com ${fmt(r.margem, 1)} p.p. de margem</span><b>${r.justoMargem?.preco ? 'R$ ' + fmt(r.justoMargem.preco, 2) : '—'}</b></div>
    </div>
    <p class="cxr-s">TIR esperada é a TIR do fluxo médio ponderado pelas probabilidades (não a média das TIRs). Cada cenário é uma perpetuidade real sem crescimento a partir da geração anual, com os choques no ano indicado. ${fin(p.tirExigida) ? '' : 'Defina a TIR real exigida para ver o preço justo. '}Sem cenário de cauda: rolagem da dívida assumida. Não é recomendação de investimento.</p>`;
  }
  function debHtml(est) {
    const lista = est.deb.map((d, i) => {
      const R = d.resultado || {}, J = R.juiza || {};
      const fala = (o, cls, papel) => o ? `<div class="cxr-fala ${cls}"><b>${esc(papel)}: ${esc(o.especialista || '')}</b>${esc(o.texto || '')}${(o.pontos || []).length ? `<ul>${o.pontos.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : '';
      const ajustes = (J.ajustes || []).map((a, j) => {
        const feito = (d.aplicados || []).includes(j);
        return `<div class="cxr-aj"><span>${esc(linhaDe(a.linha)?.rotulo || a.linha)}: <b>${sn(sinalizar(a.linha, a.valor))}</b><br><span class="cxr-s">${esc(a.porque || '')}</span></span>${feito ? '<span class="cxr-tag cxr-tag-debate">aplicado</span>' : `<button type="button" class="cxr-btn" data-cxr-aj="${i}:${j}">Aplicar</button>`}</div>`;
      }).join('');
      const cens = (J.cenarios || []).length ? `<div class="cxr-s" style="margin-top:6px">Cenários propostos: ${J.cenarios.map((c) => `${esc(c.nome)} R$ ${fmt(c.geracao)} mi (${fmt(c.prob, 0)}%)`).join('; ')}.</div><div class="cxr-acts">${d.cenariosAplicados ? '<span class="cxr-tag cxr-tag-debate">cenários aplicados</span>' : `<button type="button" class="cxr-btn" data-cxr-cens="${i}">Usar estes cenários</button>`}</div>` : '';
      return `<details class="cxr-det"${i === 0 ? ' open' : ''}><summary>${esc(String(d.em).slice(0, 16).replace('T', ' ').split(' ')[0].split('-').reverse().join('/'))} ${d.fallback ? '<span class="cxr-tag">sem IA</span>' : '<span class="cxr-tag cxr-tag-ia">INTERPRETAÇÃO DA IA</span>'}${d.mensagem ? ' · você: ' + esc(d.mensagem.slice(0, 60)) : ''}</summary>
        ${fala(R.defensor, '', 'Defensor')}${fala(R.cetico, 'cxr-cet', 'Cético')}
        ${(R.consultas || []).map((c) => `<div class="cxr-fala"><b>Consulta: ${esc(c.especialista)}</b>${esc(c.texto)}</div>`).join('')}
        ${R.resposta_a_voce ? `<div class="cxr-fala cxr-jz"><b>Resposta a você</b>${esc(R.resposta_a_voce)}</div>` : ''}
        <div class="cxr-fala cxr-jz"><b>Juíza: ${esc(J.especialista || 'Áurea')}</b>${esc(J.conclusao || '')}${(J.o_que_mudou || []).length ? `<ul>${J.o_que_mudou.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${(J.perguntas || []).length ? `<div class="cxr-s" style="margin-top:4px">${J.perguntas.map(esc).join(' ')}</div>` : ''}</div>
        ${ajustes}${cens}
      </details>`;
    }).join('');
    return `<label class="cxr-s" for="cxr-msg">Entre no debate (opcional): sua objeção ou pergunta para o Conselho</label>
      <textarea id="cxr-msg" data-cxr-msgin maxlength="900" placeholder="Ex.: a PDD de 150 por ano já está no FCO?"></textarea>
      <div class="cxr-acts"><button type="button" class="cxr-btn cxr-pri" data-cxr-debater="1">${est.deb.length ? 'Nova rodada do debate' : 'Rodar o debate'}</button></div>
      <p class="cxr-msg" data-cxr-aviso role="status"></p>
      ${lista || '<p class="cxr-s">Nenhum debate ainda. Graham defende a tese com a ponte, Munger procura o que conta duas vezes e a Áurea decide o que muda.</p>'}`;
  }
  function corpoHtml(est) {
    return `<h3>Ponte até o caixa real sem crescimento</h3><div data-cxr-ponte>${ponteHtml(est)}</div>
      <h3>Premissas</h3><div data-cxr-par>${parHtml(est)}</div>
      <h3>Cenários</h3><div data-cxr-cens-box>${cenHtml(est)}</div>
      <h3>TIR real e preço justo</h3><div data-cxr-res>${resHtml(est)}</div>
      <h3>Debate da tese</h3><div data-cxr-deb>${debHtml(est)}</div>
      <p class="cxr-s">Fonte: DFP anual da CVM (FCO, D&A, imobilizado, giro e dívida), Focus do BCB (IPCA), Tesouro Transparente (taxa da NTN-B) e o que você digitou. Linhas marcadas "você" e "debate" são premissas, não dados oficiais.</p>`;
  }
  function folhaHtml(est) {
    return `<div class="cxr" role="dialog" aria-modal="true" aria-labelledby="cxr-tit">
      <div class="cxr-top"><div><h2 id="cxr-tit">${esc(est.tk)} · caixa real e TIR</h2><div class="cxr-s">${esc(est.nome)}${est.exercicio ? ' · balanço anual ' + est.exercicio + ' (CVM), em R$ milhões' : ''}</div></div><button type="button" class="cxr-btn" data-cxr-fechar="1" aria-label="Fechar">Fechar</button></div>
      ${corpoHtml(est)}
    </div>`;
  }
  /* v1500: a ponte, os cenários e o debate abertos direto na sub-aba Caixa real, sem a tela por cima. */
  function abertoHtml(est) {
    return `<div class="cxr cxr-in"><div class="cxr-s">${esc(est.nome)}${est.exercicio ? ' · balanço anual ' + est.exercicio + ' (CVM), em R$ milhões' : ''}</div>${corpoHtml(est)}</div>`;
  }
  async function montarAberto(box, tk) {
    box._cxrCtrl?.abort();
    const c = new AbortController(); box._cxrCtrl = c;
    try {
      const est = await carregar(tk, c.signal);
      if (c.signal.aborted) return;
      if (!est.exercicio) { box._cxr = null; box.innerHTML = '<p class="fa-mut">Sem FCO no balanço anual da CVM para montar a ponte.</p>'; return; }
      box._cxr = est; box.innerHTML = abertoHtml(est);
    } catch (e) {
      if (c.signal.aborted) return;
      box._cxr = null;
      box.innerHTML = `<p class="fa-mut">${/Sem hist/.test(String(e?.message)) ? 'Sem balanço da CVM para ' + esc(tk) + ': a ponte vale para companhias abertas brasileiras.' : 'Balanço anual indisponível agora.'}</p>`;
    }
  }
  /* A tela em que o campo está: a folha por cima (.cxr-ov) ou a sub-aba aberta ([data-cxr-aberto]). */
  const raizDe = (el) => { const r = el?.closest?.('.cxr-ov,[data-cxr-aberto]'); return r && r._cxr ? r : null; };
  const sinalDe = (r) => (r?.classList?.contains('cxr-ov') ? ctrl?.signal : r?._cxrCtrl?.signal);

  function fechar() {
    const ov = w.document?.querySelector?.('.cxr-ov'), tinha = !!ov?._cxr; ctrl?.abort(); ctrl = null; ov?.remove();
    /* o resumo da ficha e dos Rankings passa a mostrar o que foi editado ou aplicado do debate */
    if (tinha) w.document?.querySelectorAll?.('[data-cxr-ficha]').forEach((b) => { const tk = b.getAttribute('data-cxr-ficha'); if (b.getAttribute('data-cxr-aberto')) montarAberto(b, tk); else pintarCaixa(b, tk).catch(() => {}); });
  }
  async function abrir(tk) {
    css(); fechar();
    const d = w.document; ctrl = new AbortController(); const sig = ctrl.signal;
    const ov = d.createElement('div'); ov.className = 'cxr-ov';
    ov.innerHTML = `<div class="cxr" role="dialog" aria-modal="true" aria-label="${esc(tk)} caixa real"><div class="cxr-top"><h2>${esc(tk)} · caixa real e TIR</h2><button type="button" class="cxr-btn" data-cxr-fechar="1" aria-label="Fechar">Fechar</button></div><p class="cxr-m">Lendo o balanço anual da CVM…</p></div>`;
    ov.addEventListener('click', (e) => { if (e.target === ov) fechar(); });
    d.body.appendChild(ov);
    try {
      ov._cxr = await carregar(tk, sig);
      if (sig.aborted) return;
      ov.innerHTML = folhaHtml(ov._cxr);
      ov.querySelector('[data-cxr-fechar]')?.focus?.();
    } catch (e) {
      if (sig.aborted) return;
      ov.querySelector('.cxr-m').textContent = /Sem hist/.test(String(e?.message)) ? `Sem balanço da CVM para ${tk}: a ponte vale para companhias abertas brasileiras.` : 'Balanço anual indisponível agora. Tente de novo em instantes.';
    }
  }
  /* Recalcula; sem "cheio" só troca os totais e resultados, e o foco fica no campo em que você está. */
  function refazer(r, cheio) {
    const est0 = r?._cxr; if (!est0) return;
    const h = memo.get('h:' + est0.tk), ip = memo.get('ipca:' + (est0.anoBase + 1)) || null;
    const est = r._cxr = montarEstado(est0.tk, h, ip, est0.anoBase);
    if (cheio) {
      if (r.classList.contains('cxr-ov')) {
        const box = r.querySelector('.cxr'), top = box?.scrollTop || 0;
        r.innerHTML = folhaHtml(est);
        const nb = r.querySelector('.cxr'); if (nb) nb.scrollTop = top;
      } else r.innerHTML = abertoHtml(est);
      return;
    }
    for (const k of ['semCrescimento', 'real', 'normalizado']) { const el = r.querySelector(`[data-cxr-tot="${k}"]`); if (el) el.textContent = sn(est.ponte[k]); }
    est.res.cenarios.forEach((c, i) => { const el = r.querySelector(`[data-cxr-cen-tir="${i}"]`); if (el) el.textContent = pct(c.tir); });
    const vm = r.querySelector('[data-cxr-vm]'); if (vm) vm.textContent = 'R$ ' + fmt(est.res.valorMercado) + ' mi';
    const ni = r.querySelector('[data-cxr-ntnb-info]'); if (ni) ni.innerHTML = ntnbNotaHtml(est.par);
    const nv = r.querySelector('[data-cxr-p="ntnb"]'); if (nv && (w.document?.activeElement !== nv || est.par.ntnbFonte !== 'digitado')) nv.value = fin(est.par.ntnb) ? fmt(est.par.ntnb, 2) : '';
    const res = r.querySelector('[data-cxr-res]'); if (res) res.innerHTML = resHtml(est);
  }
  function aviso(r, t) { const el = r?.querySelector?.('[data-cxr-aviso]'); if (el) el.textContent = t; }

  function aoMudar(el) {
    const r = raizDe(el); if (!r) return;
    const est = r._cxr, tk = est.tk, d = ler(tk);
    if (el.dataset.cxrL) {
      const k = el.dataset.cxrL, v = String(el.value).trim() === '' ? null : numBR(el.value);
      if (String(el.value).trim() !== '' && v == null) { aviso(r, 'Número inválido em ' + (linhaDe(k)?.rotulo || k) + '.'); return; }
      d.ed = d.ed || {}; d.ed[k] = { valor: v == null ? null : sinalizar(k, v), fonte: 'voce' };
      gravar(tk, d); refazer(r, false);
      const tg = el.closest('.cxr-l')?.querySelector('.cxr-tag'); if (tg) { tg.className = 'cxr-tag cxr-tag-voce'; tg.textContent = 'você'; }
      if (v != null) el.value = fmt(sinalizar(k, v), Math.abs(v) < 100 && v % 1 ? 2 : 0);
    } else if (el.dataset.cxrP) {
      const k = el.dataset.cxrP, v = String(el.value).trim() === '' ? null : numBR(el.value);
      d.par = d.par || {}; if (v == null) delete d.par[k]; else d.par[k] = v;
      gravar(tk, d); refazer(r, k === 'ipca');
    } else if (el.dataset.cxrC != null) {
      const i = Number(el.dataset.cxrC), k = el.dataset.cxrK;
      const cens = (Array.isArray(d.cen) && d.cen.length ? d.cen : est.cenarios.map((c) => ({ ...c }))).map((c) => ({ ...c, auto: false }));
      if (!cens[i]) return;
      if (k === 'nome' || k === 'nota') cens[i][k] = String(el.value).slice(0, k === 'nome' ? 40 : 200);
      else if (k === 'choques') cens[i].choques = lerChoques(el.value);
      else { const v = numBR(el.value); if (v == null) { aviso(r, 'Número inválido no cenário.'); return; } cens[i][k] = v; }
      d.cen = cens; gravar(tk, d); refazer(r, false);
    }
  }
  async function rodarDebate(btn) {
    const r = raizDe(btn); if (!r) return;
    const msg = r.querySelector('[data-cxr-msgin]')?.value || '', sig = sinalDe(r);
    btn.disabled = true; aviso(r, 'O Conselho está debatendo a ponte…');
    try { await debater(r._cxr, msg, sig); if (!r.isConnected) return; refazer(r, true); r.querySelector('[data-cxr-debater]')?.focus?.(); }
    catch (e) { if (!sig?.aborted) { aviso(r, String(e?.message || e)); btn.disabled = false; } }
  }

  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => {
      const el = e.target?.closest?.('[data-cxr-abrir],[data-cxr-fechar],[data-cxr-volta],[data-cxr-ntnb-auto],[data-cxr-cen-add],[data-cxr-cen-del],[data-cxr-debater],[data-cxr-aj],[data-cxr-cens]');
      if (!el) return;
      if (el.dataset.cxrAbrir) { e.preventDefault(); abrir(el.dataset.cxrAbrir); return; }
      if (el.dataset.cxrFechar) { fechar(); return; }
      const r = raizDe(el); if (!r) return;
      const est = r._cxr, tk = est.tk, d = ler(tk);
      if (el.dataset.cxrVolta) { if (d.ed) delete d.ed[el.dataset.cxrVolta]; gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrNtnbAuto) { if (d.par) delete d.par.ntnb; gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrCenAdd) { const c = (Array.isArray(d.cen) && d.cen.length ? d.cen : est.cenarios.map((x) => ({ ...x, auto: false }))); c.push({ nome: 'Cenário ' + (c.length + 1), geracao: est.ponte.normalizado, prob: 0, choques: [], nota: '' }); d.cen = c.slice(0, 8); gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrCenDel != null) { const c = (Array.isArray(d.cen) && d.cen.length ? d.cen : est.cenarios.map((x) => ({ ...x, auto: false }))); c.splice(Number(el.dataset.cxrCenDel), 1); d.cen = c.length ? c : null; gravar(tk, d); refazer(r, true); }
      else if (el.dataset.cxrDebater) rodarDebate(el);
      else if (el.dataset.cxrAj) { const [i, j] = el.dataset.cxrAj.split(':').map(Number); if (aplicarAjuste(tk, i, j)) refazer(r, true); }
      else if (el.dataset.cxrCens != null) { if (aplicarCenarios(tk, Number(el.dataset.cxrCens))) refazer(r, true); }
    });
    w.document.addEventListener('change', (e) => { const el = e.target?.closest?.('.cxr [data-cxr-l],.cxr [data-cxr-p],.cxr [data-cxr-c]'); if (el) aoMudar(el); });
    w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && w.document.querySelector('.cxr-ov')) { e.stopPropagation(); fechar(); } }, true); // v1498: Esc fecha só esta tela, não a ficha por baixo
  }

  return Object.freeze({ VERSAO, LINHAS, KEYS, numBR, horizonteAnos, escolherNtnb, diasUteisDesde, ntnbParametro, ntnbNotaHtml, teseDe, sinalizar, autoPonte, combinar, calcularPonte, lerChoques, textoChoques, fluxo, tir, ponderado, precoJusto, resultado, montarEstado, pedidoDebate, aplicarAjuste, aplicarCenarios, ler, gravar, htmlFicha, pintarFicha, hidratar, folhaHtml, abertoHtml, resumoHtml, abrir, fechar, carregar });
});
