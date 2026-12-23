/* v1697: Research › Rankings › BDRs e REITs. Lê dados-publicos/bdr-reit.json (um pedido por sessão, sem polling).
 * A conta (pontuar) é pura: nota 0–100 por posição (percentil) dentro do grupo. */
(function (w) {
  'use strict';
  const COBERTURA_MINIMA = 70; // % do peso com dado informado
  const pos = (v) => v > 0, naoNeg = (v) => v >= 0;
  const CRITERIOS = {
    bdr: [
      { k: 'roe', n: 'ROE', peso: 25, maior: true, vale: (v) => v > 0 && v <= 150},
      { k: 'pl', n: 'P/L', peso: 20, maior: false, vale: pos },
      { k: 'pvp', n: 'P/VP', peso: 15, maior: false, vale: pos },
      { k: 'perf1a', n: 'Desempenho 1 ano', peso: 15, maior: true, vale: pos },
      { k: 'volume', n: 'Volume por dia', peso: 15, maior: true, vale: pos },
      { k: 'dy', n: 'Dividendos (DY)', peso: 10, maior: true, vale: pos },
    ],
    reit: [
      { k: 'pfco', n: 'Preço ÷ caixa operacional', peso: 25, maior: false, vale: pos },
      { k: 'dy', n: 'Dividendos (DY)', peso: 20, maior: true, vale: pos },
      { k: 'divPl', n: 'Dívida ÷ patrimônio', peso: 20, maior: false, vale: naoNeg },
      { k: 'pvp', n: 'P/VP', peso: 15, maior: false, vale: pos },
      { k: 'perf1a', n: 'Desempenho 1 ano', peso: 10, maior: true, vale: pos },
      { k: 'volume', n: 'Volume por dia', peso: 10, maior: true, vale: pos },
    ],
  };
  /* Classificação do app (a fonte não separa subsetor). Fora desta lista: "Conferir". */
  const SUBSETORES = {
    'Galpões': 'PLD REXR FR EGP STAG TRNO COLD LINE ILPT LXP',
    'Residencial': 'AVB EQR ESS MAA UDR CPT INVH AMH SUI ELS IRT NXRT CSR UMH',
    'Shoppings e varejo': 'SPG O REG FRT KIM BRX NNN ADC EPRT MAC SKT KRG AKR PECO IVT CURB NTST FCPT GTY UE',
    'Escritórios': 'BXP VNO SLG KRC CUZ HIW DEI PDM JBGS HPP ESRT CDP',
    'Saúde': 'WELL VTR DOC OHI SBRA NHI CTRE MPW HR LTC AHR',
    'Data centers': 'EQIX DLR',
    'Torres e antenas': 'AMT CCI SBAC',
    'Autoarmazenagem': 'PSA EXR CUBE NSA SMA',
    'Hotéis': 'HST RHP APLE PK SHO DRH PEB XHR RLJ INN',
    'Lazer e jogos': 'VICI GLPI EPR',
    'Florestas e terras': 'WY RYN PCH LAND FPI',
    'Diversificado': 'WPC BNL GNL AAT ALEX',
    'Especializado': 'IRM LAMR OUT SAFE IIPR CXW EQPT',
    'Hipotecas': 'NLY AGNC STWD BXMT RITM ABR ARI DX MFA PMT TWO CIM KREF LADR ORC ARR EFC FBRT TRTX RC NYMT IVR HASI',
  };
  const SUB = new Map(Object.entries(SUBSETORES).flatMap(([n, l]) => l.split(' ').map((t) => [t, n])));
  const subsetor = (tk) => SUB.get(String(tk || '').toUpperCase()) || 'Conferir';
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  /* Devolve cópias com nota (null sem cobertura), cobertura e a explicação por critério.
   * Ausente ou fora da regra (negativo) vale 0 ponto. REIT de hipoteca compara só com hipoteca. */
  function pontuar(linhas, tipo) {
    const crit = CRITERIOS[tipo];
    const nHip = tipo === 'reit' ? linhas.filter((r) => subsetor(r.tk) === 'Hipotecas').length : 0;
    const grupoDe = (r) => (tipo !== 'reit' ? 'BDRs' : nHip >= 8 && subsetor(r.tk) === 'Hipotecas' ? 'REITs de hipoteca' : nHip >= 8 ? 'REITs de imóveis' : 'REITs');
    const grupos = new Map();
    for (const r of linhas) { const g = grupoDe(r); if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(r); }
    const ordem = new Map();
    for (const [g, l] of grupos) for (const c of crit) ordem.set(g + c.k, l.map((r) => num(r[c.k])).filter((v) => v !== null && c.vale(v)));
    return linhas.map((r) => {
      const grupo = grupoDe(r);
      let soma = 0, coberto = 0, total = 0;
      const partes = crit.map((c) => {
        const v = num(r[c.k]), todos = ordem.get(grupo + c.k);
        total += c.peso;
        if (v !== null) coberto += c.peso;
        let p = 0;
        if (v !== null && c.vale(v)) {
          let piores = 0, iguais = -1;
          for (const x of todos) { if (x === v) iguais++; else if (c.maior ? x < v : x > v) piores++; }
          p = todos.length > 1 ? ((piores + iguais / 2) / (todos.length - 1)) * 100 : 50;
        }
        soma += p * c.peso;
        return { k: c.k, n: c.n, peso: c.peso, valor: v, percentil: Math.round(p), situacao: v === null ? 'sem dado' : c.vale(v) ? 'ok' : 'não pontua' };
      });
      const cobertura = Math.round((coberto / total) * 100);
      return { ...r, grupo, nGrupo: grupos.get(grupo).length, cobertura, nota: cobertura >= COBERTURA_MINIMA ? Math.round(soma / total) : null, partes, ...(tipo === 'reit' ? { sub: subsetor(r.tk) } : {}) };
    });
  }

  /* Ordem: ausente sempre no fim; em múltiplos (menor é melhor), zero ou negativo também. */
  const MENOR = ['pl', 'pvp', 'pfco', 'divPl'];
  function ordenar(linhas, k) {
    const menor = MENOR.includes(k);
    const val = (r) => { const v = num(r[k]); return v === null || (menor && (k === 'divPl' ? v < 0 : v <= 0)) ? null : v; };
    return [...linhas].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === null || y === null) return x === y ? String(a.tk).localeCompare(String(b.tk)) : x === null ? 1 : -1;
      return (menor ? x - y : y - x) || String(a.tk).localeCompare(String(b.tk));
    });
  }
  const filtrar = (linhas, q) => {
    const t = String(q || '').trim().toUpperCase();
    return t ? linhas.filter((r) => `${r.tk} ${r.empresa} ${r.origem || ''} ${r.sub || ''}`.toUpperCase().includes(t)) : linhas;
  };

  /* ---------- tela ---------- */
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (v, c = 2) => (num(v) === null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
  const pct = (v, c = 1) => (num(v) === null ? '—' : fmt(v, c) + '%');
  const sinal = (v) => (num(v) === null ? '—' : (v > 0 ? '+' : '') + fmt(v, 1) + '%');
  const curto = (v) => {
    if (num(v) === null) return '—';
    for (const [d, s] of [[1e12, ' tri'], [1e9, ' bi'], [1e6, ' mi'], [1e3, ' mil']]) if (Math.abs(v) >= d) return fmt(v / d, 1) + s;
    return fmt(v, 0);
  };
  const cor = (v) => (v > 0 ? 'ap-g' : v < 0 ? 'ap-r' : '');
  const COLS = {
    bdr: [['nota', 'Nota'], ['preco', 'Preço'], ['var', 'Dia'], ['pl', 'P/L'], ['pvp', 'P/VP'], ['roe', 'ROE'], ['dy', 'DY'], ['perf1a', '1 ano'], ['volume', 'Volume/dia'], ['valorMercado', 'Valor de mercado']],
    reit: [['nota', 'Nota'], ['preco', 'Preço'], ['var', 'Dia'], ['pfco', 'P/Caixa op.'], ['pvp', 'P/VP'], ['dy', 'DY'], ['divPl', 'Dív./PL'], ['perf1a', '1 ano'], ['volume', 'Volume/dia'], ['valorMercado', 'Valor de mercado']],
  };
  const est = { dados: null, carregando: false, erro: '', tipo: 'bdr', q: '', sort: { bdr: 'nota', reit: 'nota' }, max: 50, aberto: '', cache: {} };

  function celula(r, k, tipo) {
    const m = tipo === 'reit' ? 'US$ ' : 'R$ ';
    if (k === 'nota') return r.nota === null ? '<span class="rbr-mut">sem nota</span>' : '<b>' + r.nota + '</b>';
    if (k === 'preco') return r.preco === null ? '—' : m + fmt(r.preco);
    if (k === 'var' || k === 'perf1a') return '<span class="' + cor(r[k]) + '">' + sinal(r[k]) + '</span>';
    if (k === 'roe' || k === 'dy') return pct(r[k]) + (k === 'dy' && r.dy > 15 ? ' <small class="rbr-mut">conferir</small>' : '');
    if (k === 'volume') return r.volume === null ? '—' : m + curto(r.volume);
    if (k === 'valorMercado') return r.valorMercado == null ? '—' : (r.moedaValor || 'US$') + ' ' + curto(r.valorMercado);
    return fmt(r[k]);
  }
  const lista = (tipo) => est.cache[tipo] || (est.cache[tipo] = pontuar(est.dados?.[tipo] || [], tipo));

  function detalhe(r) {
    return '<p>Grupo: ' + E(r.grupo) + ' (' + r.nGrupo + ' ativos). Dado informado em ' + r.cobertura + '% do peso' + (r.nota === null ? '; a nota exige ' + COBERTURA_MINIMA + '%.' : '.') + '</p><ul>' +
      r.partes.map((p) => '<li><b>' + E(p.n) + '</b> (peso ' + p.peso + '): ' + (p.valor === null ? 'sem dado, 0 ponto' : (p.k === 'volume' ? curto(p.valor) : fmt(p.valor)) + (p.situacao === 'ok' ? ' · melhor que ' + p.percentil + '% do grupo' : ' · não pontua')) + '</li>').join('') + '</ul>';
  }

  function corpoLista() {
    const tipo = est.tipo, todos = filtrar(ordenar(lista(tipo), est.sort[tipo]), est.q), vis = todos.slice(0, est.max), cols = COLS[tipo];
    const th = ([k, n]) => k === 'var' ? '<th class="ap-n">' + n + '</th>' : '<th class="ap-n" aria-sort="' + (est.sort[tipo] === k ? (MENOR.includes(k) ? 'ascending' : 'descending') : 'none') + '"><button type="button" data-rbr-sort="' + k + '">' + n + '</button></th>';
    return '<p class="rbr-mut">' + vis.length + ' de ' + todos.length + ' ativos. Toque no código para ver a conta da nota.</p>' +
      '<div class="rbr-scroll" tabindex="0" role="region" aria-label="Tabela de ' + (tipo === 'bdr' ? 'BDRs' : 'REITs') + '"><table class="rbr-t"><thead><tr><th scope="col">Ativo</th>' + cols.map(th).join('') + '</tr></thead><tbody>' +
      (vis.length ? vis.map((r) => '<tr><th scope="row"><button type="button" data-rbr-abre="' + E(r.tk) + '" aria-expanded="' + (est.aberto === r.tk) + '">' + E(r.tk) + '</button><small>' + E(r.empresa) + '</small><small>' + E(tipo === 'bdr' ? 'Origem: ' + (r.origem || '—') : r.sub) + '</small></th>' + cols.map(([k]) => '<td class="ap-n">' + celula(r, k, tipo) + '</td>').join('') + '</tr>' +
        (est.aberto === r.tk ? '<tr class="rbr-det"><td colspan="' + (cols.length + 1) + '"><div>' + detalhe(r) + '</div></td></tr>' : '')).join('') : '<tr><td colspan="' + (cols.length + 1) + '">Nenhum ativo com essa busca.</td></tr>') +
      '</tbody></table></div>' + (todos.length > vis.length ? '<button type="button" class="btn s rbr-mais" data-rbr-mais>Mostrar mais 50</button>' : '');
  }

  function corpo() {
    const tipo = est.tipo;
    if (est.carregando) return '<section class="ap-card ap-vazio"><p class="rbr-mut">Carregando ' + (tipo === 'bdr' ? 'BDRs' : 'REITs') + '…</p></section>';
    if (!est.dados?.[tipo]?.length) return '<section class="ap-card ap-vazio"><p>' + E(est.erro || 'Base ainda não coletada.') + '</p><button type="button" class="btn s rbr-mais" data-rbr-recarrega>Tentar de novo</button></section>';
    const liq = est.dados.liquidez_minima?.[tipo], quando = new Date(est.dados.atualizado_em);
    const aviso = tipo === 'bdr'
      ? 'BDR é um recibo de ação estrangeira: há taxa sobre os dividendos (cobrada pelo emissor do recibo) e imposto na origem, e o preço em reais muda também com o câmbio.'
      : 'REIT é negociado em dólar: os dividendos pagam imposto na fonte nos EUA (em geral 30% para quem mora no Brasil; confira com a corretora), e o câmbio muda o resultado em reais.';
    return '<p class="rbr-aviso">' + aviso + ' Não é recomendação.</p>' +
      '<p class="rbr-mut">Fonte: ' + E(est.dados.fonte || 'TradingView Scanner') + ' · coletado em ' + (Number.isFinite(quando.getTime()) ? quando.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : 'Conferir') +
      (liq ? ' · só entra quem negocia ao menos ' + (tipo === 'bdr' ? 'R$ ' : 'US$ ') + curto(liq) + ' por dia (média de 30 dias)' : '') + '.</p>' +
      '<details class="rbr-crit"><summary>Como a nota é calculada</summary><p>De 0 a 100: posição do ativo dentro do grupo em cada critério, pesada. Sem dado ou negativo vale 0 ponto. Com menos de ' + COBERTURA_MINIMA + '% do peso informado, fica sem nota.' +
      (tipo === 'reit' ? ' A fonte não traz FFO: usamos preço ÷ fluxo de caixa operacional (12 meses). O subsetor é classificação do app; hipotecas são comparadas só entre si.' : ' Os múltiplos e o valor de mercado são os da ação de origem, achada pelo nome da empresa; sem par, aparece “—”. BDR de ETF (final 39) não entra.') +
      '</p><ul>' + CRITERIOS[tipo].map((c) => '<li>' + c.n + ': peso ' + c.peso + ' (' + (c.maior ? 'maior' : 'menor') + ' é melhor)</li>').join('') + '</ul></details>' +
      '<div class="rbr-barra"><input type="search" data-rbr-q value="' + E(est.q) + '" placeholder="Buscar ativo" aria-label="Buscar código ou empresa"><select data-rbr-ord aria-label="Ordenar por">' +
      COLS[tipo].filter(([k]) => k !== 'var').map(([k, n]) => '<option value="' + k + '"' + (est.sort[tipo] === k ? ' selected' : '') + '>Ordenar: ' + n + '</option>').join('') + '</select></div><div data-rbr-lista>' + corpoLista() + '</div>';
  }

  function css() {
    const d = w.document;
    if (d.getElementById('rbr-css')) return;
    const s = d.createElement('style'); s.id = 'rbr-css';
    s.textContent = '#ap-root .ap-seg.ap-seg-vis{display:flex;flex-wrap:wrap;flex:0 1 auto;min-width:0;max-width:100%;height:auto}#ap-root .ap-seg-vis button{min-height:40px;flex:1 0 auto}@media (max-width:640px){#ap-root .ap-seg-vis button{flex:1 1 30%}}' +
      '.rbr{min-width:0;color:var(--gf-tx)}.rbr p{margin:0 0 8px;font-size:13px;line-height:1.45}.rbr-mut{color:var(--gf-tx2);font-size:12px}.rbr-aviso{border:1px solid var(--gf-bd);border-radius:12px;padding:10px 12px;background:var(--gf-l1)}' +
      '.rbr-crit{margin-bottom:8px;font-size:13px}.rbr-crit summary{min-height:40px;line-height:40px;cursor:pointer}.rbr ul{margin:0 0 8px;padding-left:18px;font-size:13px}' +
      '.rbr-barra{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}.rbr-barra input,.rbr-barra select{min-height:44px;height:44px!important;margin:0;font-size:16px;flex:1 1 160px;min-width:0;background:var(--gf-l1);color:var(--gf-tx);border:1px solid var(--gf-bd);border-radius:10px;padding:0 10px}' +
      '.rbr-scroll{overflow-x:auto;max-width:100%;border:1px solid var(--gf-bd);border-radius:16px;background:var(--gf-l1);touch-action:pan-x pan-y}.rbr-t{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}' +
      '.rbr-t th,.rbr-t td{padding:6px 8px;border-bottom:1px solid var(--gf-bd);white-space:nowrap;text-align:right;vertical-align:top}.rbr-t thead th{vertical-align:middle}.rbr-t tr>th:first-child{position:sticky;left:0;z-index:1;text-align:left;background:var(--gf-l1);width:128px;max-width:128px}' +
      '.rbr-t th small{display:block;font-weight:400;color:var(--gf-tx2);overflow:hidden;text-overflow:ellipsis;max-width:112px}.rbr-t tbody th button{text-align:left;justify-content:flex-start}.rbr-t button{min-height:40px;min-width:40px;background:none;border:0;color:var(--gf-tx);font:inherit;font-weight:700;padding:0;cursor:pointer}' +
      '#ap-root .rbr .rbr-t button,#an-root #ap-root .rbr .rbr-t tbody button,#an-root #ap-root .rbr .rbr-t thead button{background:transparent!important;border:0!important;box-shadow:none!important;color:var(--gf-tx)!important;text-transform:none}.rbr .rbr-t th small{text-transform:none;letter-spacing:0;font-size:11px;line-height:1.3}.rbr .rbr-t th[aria-sort=ascending] button::after{content:" ▴"}.rbr .rbr-t th[aria-sort=descending] button::after{content:" ▾"}.rbr .rbr-t th::after{content:none!important}.rbr-det td{text-align:left;white-space:normal}.rbr-det div{position:sticky;left:8px;width:min(520px,calc(100vw - 72px))}.rbr .rbr-mais{min-height:40px;margin-top:8px}.rbr :focus-visible{outline:2px solid var(--gf-ac);outline-offset:1px}';
    d.head.appendChild(s);
  }

  const host = () => w.document.querySelector('[data-rbr]');
  function pinta() { const h = host(); if (h) h.innerHTML = corpo(); }
  function pintaLista() { const l = host()?.querySelector('[data-rbr-lista]'); if (l) { const x = l.querySelector('.rbr-scroll')?.scrollLeft || 0; l.innerHTML = corpoLista(); const s = l.querySelector('.rbr-scroll'); if (s) s.scrollLeft = x; } }

  function carregar() {
    if (est.carregando) return Promise.resolve();
    est.carregando = true; est.erro = '';
    return w.fetch('./dados-publicos/bdr-reit.json', { cache: 'no-cache', credentials: 'omit' })
      .then((r) => { if (!r.ok) throw new Error(r.status === 404 ? 'Base ainda não coletada.' : 'Falha ao ler a base (HTTP ' + r.status + ').'); return r.json(); })
      .then((j) => { est.dados = j; est.cache = {}; })
      .catch((e) => { est.erro = e instanceof SyntaxError || e instanceof TypeError ? 'Falha ao ler a base.' : e.message; })
      .finally(() => { est.carregando = false; pinta(); });
  }

  /* Chamado pelo desenho de analises-plus: só devolve HTML. A carga começa uma vez. */
  function view(tipo) {
    if (tipo !== est.tipo) { est.tipo = tipo; est.q = ''; est.max = 50; est.aberto = ''; }
    css();
    if (!est.dados && !est.carregando && !est.erro) { carregar(); }
    return '<div class="rbr" data-rbr="' + tipo + '">' + corpo() + '</div>';
  }

  if (w.document) {
    const d = w.document;
    d.addEventListener('click', (ev) => {
      const t = ev.target.closest?.('[data-rbr] button');
      if (!t) return;
      const ds = t.dataset;
      if ('rbrSort' in ds) { est.sort[est.tipo] = ds.rbrSort; pintaLista(); const s = host()?.querySelector('[data-rbr-ord]'); if (s) s.value = ds.rbrSort; host()?.querySelector('[data-rbr-sort="' + ds.rbrSort + '"]')?.focus({ preventScroll: true }); }
      else if ('rbrAbre' in ds) { est.aberto = est.aberto === ds.rbrAbre ? '' : ds.rbrAbre; pintaLista(); host()?.querySelector('[data-rbr-abre="' + ds.rbrAbre + '"]')?.focus({ preventScroll: true }); }
      else if ('rbrMais' in ds) { est.max += 50; pintaLista(); }
      else if ('rbrRecarrega' in ds) { carregar(); pinta(); }
    });
    d.addEventListener('input', (ev) => { if (ev.target.matches?.('[data-rbr-q]')) { est.q = ev.target.value; est.max = 50; pintaLista(); } });
    d.addEventListener('change', (ev) => { if (ev.target.matches?.('[data-rbr-ord]')) { est.sort[est.tipo] = ev.target.value; pintaLista(); } });
  }

  const api = { view, pontuar, ordenar, filtrar, subsetor, CRITERIOS, COBERTURA_MINIMA };
  w.DiarioRankBdrReit = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
