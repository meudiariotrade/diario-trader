/* v1686 — Leitor dos cursos completos: texto, gráficos em SVG, exemplos, exercícios e provas.
 * O conteúdo mora em cursos/<id>/*.md e vira src/studies/cursos/<id>.json (scripts/gerar-cursos.cjs).
 * O arquivo só é baixado quando a pessoa abre o curso; depois fica guardado para ler sem internet. */
;(function (w, factory) {
  const api = factory(w); if (typeof module === 'object' && module.exports) module.exports = api; else w.DiarioCursos = api;
})(typeof window === 'undefined' ? globalThis : window, function (w) {
  'use strict';
  /* id do curso → arquivos, trilhas da Academy que ele cobre e capítulos na ordem de leitura (os mesmos ids das aulas). */
  const CURSOS = {
    tecnica: { nome: 'Análise técnica', arq: './src/studies/cursos/tecnica.json', pdf: './src/studies/cursos/analise-tecnica.pdf', sub: 'da leitura de tendência ao plano de operação', mods: ['Estrutura do preço', 'Níveis, falhas e médias', 'Tendência, retração e alvo', 'Volume, força e ondas'],
      trilhas: ['tecnica'],
      caps: 'tecnica-dow tecnica-pivos tecnica-impulso tecnica-polaridade tecnica-falso tecnica-medias tecnica-alinhamento tecnica-retracao tecnica-projecao tecnica-obv tecnica-rsi tecnica-elliott'.split(' ') },
    fundamentos: { nome: 'Fundamentalista e Valuation', arq: './src/studies/cursos/fundamentos.json', pdf: './src/studies/cursos/fundamentalista-valuation.pdf', sub: 'do balanço ao preço justo', mods: ['Balanço, caixa e retorno', 'Giro, dívida e qualidade', 'Valor e métodos', 'Setores, cenários e caso completo'],
      trilhas: ['fundamentos', 'valuation'],
      caps: 'fundamentos-balanco fundamentos-caixa fundamentos-margem fundamentos-giro fundamentos-divida fundamentos-qualidade fundamentos-valuation valuation-dcf valuation-multiplos valuation-bancos-reits valuation-sensibilidade fundamentos-caso'.split(' ') },
    price_action: { nome: 'Price Action', arq: './src/studies/cursos/price_action.json', pdf: './src/studies/cursos/price-action.pdf', sub: 'da leitura do candle ao plano do dia', mods: ['Contexto e candles', 'Tendência e pullback', 'Rompimento, lateral e canais', 'Reversão, pregão e plano'],
      trilhas: ['price_action'],
      caps: 'price_action-estrutura price_action-candles price_action-sinal price_action-tendencias price_action-pullback price_action-contagem price_action-rompimentos price_action-lateral price_action-canais price_action-reversoes price_action-intradia price_action-plano'.split(' ') },
    wyckoff: { nome: 'Wyckoff e fluxo institucional', arq: './src/studies/cursos/wyckoff.json', pdf: './src/studies/cursos/wyckoff.pdf', sub: 'da oferta e demanda à entrada', mods: ['Ciclos, leis e volume', 'Acumulação e spring', 'Reacumulação, distribuição e redistribuição', 'Alvo e plano'],
      trilhas: ['wyckoff'],
      caps: 'wyckoff-mercado wyckoff-leis wyckoff-volume wyckoff-acumulacao wyckoff-spring-upthrust wyckoff-reacumulacao wyckoff-distribuicao wyckoff-redistribuicao wyckoff-causa-efeito wyckoff-plano'.split(' ') },
    risco: { nome: 'Gestão de risco e psicologia', arq: './src/studies/cursos/risco.json', pdf: './src/studies/cursos/gestao-de-risco.pdf', sub: 'do stop à disciplina de todo dia', mods: ['Stop, tamanho e retorno', 'Expectativa, sequências e queda', 'Carteira, pressa e perseguição', 'Vieses, diário e plano'],
      trilhas: ['risco', 'psicologia'],
      caps: 'risco-stop risco-tamanho risco-retorno risco-expectativa risco-sequencias risco-drawdown risco-carteira psicologia-fomo psicologia-tilt psicologia-vies psicologia-diario risco-plano'.split(' ') },
    opcoes: { nome: 'Opções', arq: './src/studies/cursos/opcoes.json', pdf: './src/studies/cursos/opcoes.pdf', sub: 'do prêmio às estratégias com risco definido', mods: ['Direitos, resultado e prêmio', 'Volatilidade, modelo e gregas', 'Cobertas, travas e volatilidade', 'Proteção, rolagem e regras'],
      trilhas: ['opcoes'],
      caps: 'opcoes-call-put opcoes-payoff opcoes-premio opcoes-vol opcoes-modelo opcoes-gregas opcoes-coberta opcoes-travas opcoes-volatilidade opcoes-protecao opcoes-rolagem opcoes-b3'.split(' ') },
    quant: { nome: 'Análise quantitativa', arq: './src/studies/cursos/quant.json', pdf: './src/studies/cursos/analise-quantitativa.pdf', sub: 'da estatística ao teste honesto de uma estratégia', mods: ['Probabilidade e retornos', 'Inferência, teste e custos', 'Vieses, correlação e sistemas', 'Validação e aprovação'],
      trilhas: ['quant'],
      caps: 'quant-prob quant-retornos quant-inferencia quant-backtest quant-custos quant-vieses quant-correlacao quant-sistemas quant-walkforward quant-monte-carlo'.split(' ') },
    investimentos: { nome: 'Investimentos e intermercados', arq: './src/studies/cursos/investimentos.json', pdf: './src/studies/cursos/investimentos.pdf', sub: 'dos juros à carteira completa', mods: ['Juros e renda fixa', 'Crédito, FIIs e ETFs', 'Juros, dólar e commodities', 'Exterior, carteira e plano'],
      trilhas: ['investimentos', 'intermercados'],
      caps: 'investimentos-juros investimentos-renda-fixa investimentos-tesouro investimentos-credito investimentos-fiis investimentos-etfs intermercados-juros intermercados-dolar intermercados-commodities intermercados-adrs investimentos-rebalancear investimentos-plano'.split(' ') },
    mercado: { nome: 'Mercado e futuros', arq: './src/studies/cursos/mercado.json', pdf: './src/studies/cursos/mercado-e-futuros.pdf', sub: 'do livro de ofertas ao ajuste diário', mods: ['Quem é quem, livro e ordens', 'Preço e futuros', 'Índice, dólar e juros', 'Proteção e pregão'],
      trilhas: ['mercado'],
      caps: 'mercado-ativos mercado-livro mercado-ordens mercado-formacao mercado-futuros mercado-indice mercado-dolar mercado-di mercado-hedge mercado-pregao'.split(' ') },
    universidade_commodities: { nome: 'Commodities', arq: './src/studies/cursos/universidade_commodities.json', pdf: './src/studies/cursos/commodities.pdf', sub: 'da lavoura e do poço ao contrato futuro', mods: ['Mercado, milho e boi', 'Soja, café e petróleo', 'Curva, basis e clima', 'Fluxo, risco e conversões'],
      trilhas: ['universidade_commodities'],
      caps: 'universidade_commodities-visao-geral universidade_commodities-milho universidade_commodities-boi universidade_commodities-soja universidade_commodities-cafe universidade_commodities-petroleo universidade_commodities-curva-futuros universidade_commodities-basis-sazonalidade universidade_commodities-clima-safra universidade_commodities-posicionamento universidade_commodities-gestao-risco-futuros universidade_commodities-glossario-erros'.split(' ') },
    candles: { nome: 'Candles na prática', arq: './src/studies/cursos/candles.json', pdf: './src/studies/cursos/candles.pdf', sub: 'do desenho do candle à decisão com risco definido', mods: ['Leitura do candle', 'Padrões de alta e de baixa', 'Continuação e indecisão', 'Confirmação, teste e plano'],
      trilhas: ['candles'],
      caps: 'candles-anatomia candles-contexto candles-fundo candles-topo candles-tres-candles candles-continuacao candles-indecisao candles-confirmacao candles-estatistica candles-plano'.split(' ') },
    vpa: { nome: 'Volume e preço (VPA)', arq: './src/studies/cursos/vpa.json', pdf: './src/studies/cursos/volume-e-preco.pdf', sub: 'o esforço do volume contra o resultado do preço', mods: ['Por que o volume importa', 'Validação e anomalia', 'Clímax, zonas e tendência', 'Volume por preço e plano'],
      trilhas: ['vpa'],
      caps: 'vpa-porque vpa-medida vpa-validacao vpa-anomalia vpa-sequencias vpa-climax vpa-zonas vpa-tendencia vpa-por-preco vpa-plano'.split(' ') },
    derivativos: { nome: 'Derivativos e proteção', arq: './src/studies/cursos/derivativos.json', pdf: './src/studies/cursos/derivativos.pdf', sub: 'do contrato a termo à política de proteção', mods: ['Mercado, termo e futuros', 'Swaps e juros', 'Opções e estruturas', 'Proteção e risco'],
      trilhas: ['derivativos'],
      caps: 'derivativos-mercado derivativos-termo derivativos-futuros derivativos-curva derivativos-swaps derivativos-swap-cambial derivativos-opcoes derivativos-estruturados derivativos-hedge derivativos-risco'.split(' ') },
    crises: { nome: 'Bolhas, pânicos e crises', arq: './src/studies/cursos/crises.json', pdf: './src/studies/cursos/bolhas-e-crises.pdf', sub: 'quatro séculos de crises e o que elas repetem', mods: ['A anatomia da crise', 'Crédito, euforia e fraude', 'Contágio e socorro', 'Brasil, sinais e carteira'],
      trilhas: ['crises'],
      caps: 'crises-anatomia crises-manias crises-credito crises-euforia crises-fraudes crises-contagio crises-socorro crises-lehman crises-brasil crises-sinais'.split(' ') },
    setups: { nome: 'Zonas, setups e rotina', arq: './src/studies/cursos/setups.json', pdf: './src/studies/cursos/zonas-e-setups.pdf', sub: 'gráfico limpo, poucas regras e um roteiro diário', mods: ['Gráfico limpo e zonas', 'Setups nas zonas', 'Abertura, médias e saída', 'Teste, rotina e sistema'],
      trilhas: ['setups'],
      caps: 'setups-limpo setups-zonas setups-reteste setups-reversao setups-rejeicao setups-abertura setups-media200 setups-saidas setups-teste setups-rotina'.split(' ') },
    evidencia: { nome: 'Indicadores e evidência', arq: './src/studies/cursos/evidencia.json', pdf: './src/studies/cursos/indicadores-e-evidencia.pdf', sub: 'usar o indicador e provar que ele ajuda', mods: ['Osciladores além do 70 e 30', 'Ciclos, projeções e divergências', 'Regra objetiva e estatística', 'Mineração, validação e uso'],
      trilhas: ['evidencia'],
      caps: 'evidencia-faixas evidencia-periodo evidencia-divergencia evidencia-projecoes evidencia-objetiva evidencia-ilusao evidencia-hipotese evidencia-mineracao evidencia-validacao evidencia-uso'.split(' ') },
    economia: { nome: 'Economia', arq: './src/studies/cursos/economia.json', pdf: './src/studies/cursos/economia.pdf', sub: 'do preço do pão ao preço do dólar', mods: ['Escolhas e preços', 'Empresas, trabalho e renda do país', 'Dinheiro, juros e câmbio', 'Ciclos, escolas e leitura do mercado'],
      trilhas: ['economia'],
      caps: 'economia-escolhas economia-oferta-demanda economia-controles economia-empresas economia-trabalho economia-pib economia-moeda economia-juros economia-cambio economia-keynes economia-austriacos economia-ciclo'.split(' ') }
  }, MINIMO = 70, CACHE = 'diario-cursos-v1686';
  const DA_TRILHA = {}, DO_CAP = {}; for (const [c, o] of Object.entries(CURSOS)) { o.trilhas.forEach((t) => { DA_TRILHA[t] = c; }); o.caps.forEach((x) => { DO_CAP[x] = c; }); }
  const fimMod = (n, j) => Math.round((n / 4) * (j + 1)), modDe = (c, i) => [0, 1, 2, 3].find((j) => i < fimMod(c.caps.length, j));
  const BT = 'style="background:var(--gf-ac,#f3f2ee)!important;color:var(--gf-ac-ink,#17181b)!important;-webkit-text-fill-color:var(--gf-ac-ink,#17181b)!important"';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rico = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const dec = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });

  /* ---------- gráfico ---------- */
  const media = (c, n) => c.map((_, i) => (i < n - 1 ? null : c.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));
  function rsi(c, n = 14) { let g = 0, l = 0; return c.map((x, i) => { if (!i) return null; const d = x - c[i - 1], u = Math.max(d, 0), q = Math.max(-d, 0); if (i <= n) { g += u / n; l += q / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + q) / n; } return i < n ? null : l ? 100 - 100 / (1 + g / l) : 100; }); }
  const obv = (k) => { let s = 0; return k.map((x, i) => { if (i) s += Math.sign(x[4] - k[i - 1][4]) * x[5]; return s; }); };
  /** g = { t, k:[[rótulo,a,m,n,f,v]], m, n, z, mm:{período:[...]}, rsi:[...], obv:[...] } */
  function svg(g) {
    if (g.tipo) return conta(g);
    const W = 640, H = 300, R = 104, T = 26, B = 28, painel = g.rsi || g.obv, HP = painel ? 90 : 0, k = g.k, niveis = g.n || [], zonas = g.z || [];
    const vals = k.flatMap((x) => [x[2], x[3]]).concat(niveis.map((n) => n[0]), zonas.flat()); let mn = Math.min(...vals), mx = Math.max(...vals); const f0 = mx - mn || 1; mn -= f0 * 0.07; mx += f0 * 0.09;
    const pw = (W - R) / k.length, x = (i) => pw * (i + 0.5), y = (p) => T + (H - T - B) * (1 - (p - mn) / (mx - mn)), cw = Math.max(1.6, Math.min(9, pw * 0.66)), n1 = (v) => v.toFixed(1);
    let o = '';
    for (const [a, b] of zonas) o += `<rect class="cg-z" x="0" y="${n1(y(b))}" width="${W - R}" height="${n1(y(a) - y(b))}"/>`;
    const ys = niveis.map((n, i) => [y(n[0]), i]).sort((a, b) => a[0] - b[0]); for (let i = 1; i < ys.length; i++) if (ys[i][0] - ys[i - 1][0] < 13) ys[i][0] = ys[i - 1][0] + 13;
    const ty = {}; ys.forEach(([v, i]) => { ty[i] = v; });
    niveis.forEach(([p, t], i) => { o += `<line class="cg-n" x1="0" x2="${W - R}" y1="${n1(y(p))}" y2="${n1(y(p))}"/>`; const ps = quebra(t, 11); ps.forEach((s, j) => { o += `<text class="cg-nt" x="${W - R + 5}" y="${n1(ty[i] + 4 + j * 16)}">${esc(s)}</text>`; }); });
    k.forEach((c, i) => { const s = c[4] >= c[1], a = y(Math.max(c[1], c[4])), h = Math.max(1, Math.abs(y(c[1]) - y(c[4]))); o += `<g class="${s ? 'cg-a' : 'cg-b'}"><line x1="${n1(x(i))}" x2="${n1(x(i))}" y1="${n1(y(c[2]))}" y2="${n1(y(c[3]))}"/><rect x="${n1(x(i) - cw / 2)}" y="${n1(a)}" width="${n1(cw)}" height="${n1(h)}"/></g>`; });
    Object.entries(g.mm || {}).forEach(([p, v], j) => { o += `<path class="cg-m cg-m${j}" d="${linha(v, x, y)}"/>`; });
    for (const [i, p, t, cima] of g.m || []) { const px = x(i), py = y(p), larg = t.length * 6.4, ax = Math.max(larg / 2 + 2, Math.min(W - R - larg / 2 - 2, px)); o += `<circle class="cg-p" cx="${n1(px)}" cy="${n1(py)}" r="3"/><text class="cg-t" x="${n1(ax)}" y="${n1(cima ? py - 9 : py + 18)}" text-anchor="middle">${esc(t)}</text>`; }
    const passo = Math.ceil(k.length / (k[0][0].length > 5 ? 4 : 5)); if (k[0][0]) for (let i = Math.floor(passo / 2); i < k.length; i += passo) o += `<text class="cg-x" x="${n1(x(i))}" y="${H - 6}" text-anchor="middle">${esc(k[i][0])}</text>`;
    if (painel) {
      const v = g.rsi || g.obv, ok = v.filter((z) => z !== null), a = g.rsi ? 0 : Math.min(...ok), b = g.rsi ? 100 : Math.max(...ok), yy = (q) => H + 14 + (HP - 22) * (1 - (q - a) / (b - a || 1));
      o += `<line class="cg-e" x1="0" x2="${W}" y1="${H + 2}" y2="${H + 2}"/>`; if (g.rsi) for (const q of [30, 70]) o += `<line class="cg-n" x1="0" x2="${W - R}" y1="${n1(yy(q))}" y2="${n1(yy(q))}"/><text class="cg-nt" x="${W - R + 5}" y="${n1(yy(q) + 4)}">${q}</text>`;
      o += `<path class="cg-m cg-m0" d="${linha(v, x, yy)}"/><text class="cg-nt" x="${W - R + 5}" y="${g.rsi ? n1(yy(50) + 4) : n1(H + 46)}">${g.rsi ? 'RSI 14' : 'OBV'}</text>`;
    }
    const leg = Object.keys(g.mm || {}).map((p, j) => `<span><i class="cg-l${j}"></i>Média de ${p}</span>`).join('');
    return `<figure class="cg"><svg viewBox="0 0 ${W} ${H + HP}" role="img" data-gp-off="1" aria-label="${esc(g.t + '. ' + (g.m || []).map((q) => q[2]).join(', '))}">${o}</svg>${leg ? `<div class="cg-leg">${leg}</div>` : ''}<figcaption>${esc(g.t)}. <span>${g.real ? 'Pregões reais, B3 (COTAHIST), sem ajuste de proventos.' : 'Desenho didático, não é um ativo real.'}</span></figcaption></figure>`;
  }
  /** Gráfico de números: { tipo:'linhas'|'barras', x:[rótulos], s:[[nome,[valores]]], n:[[valor,texto]], m:[[i,valor,texto,acima]], un, fonte } */
  function conta(g) {
    const W = 640, H = 300, E = 84, R = g.n?.length ? 104 : 14, T = 38, B = 30, k = g.x.length, barra = g.tipo === 'barras', todos = g.s.flatMap((q) => q[1]).filter((v) => v !== null), nv = (g.n || []).map((q) => q[0]);
    let mn = Math.min(...todos, ...nv), mx = Math.max(...todos, ...nv); if (barra || g.zero) { mn = Math.min(0, mn); mx = Math.max(0, mx); } const am = mx - mn || 1, bruto = am / 4, p10 = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 2.5, 5, 10].map((q) => q * p10).find((q) => q >= bruto);
    mn = Math.floor(mn / passo + 1e-9) * passo; mx = Math.ceil(mx / passo - 1e-9) * passo; if (g.m?.length) mx += am * 0.06;
    const pw = (W - E - R) / k, x = (i) => (barra ? E + pw * (i + 0.5) : E + ((W - E - R) * i) / Math.max(1, k - 1)), y = (v) => T + (H - T - B) * (1 - (v - mn) / (mx - mn)), n1 = (v) => v.toFixed(1), casas = passo < 0.1 ? 2 : passo < 1 ? 1 : passo % 1 ? 1 : 0, num = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
    let o = ''; for (let v = mn; v <= mx + passo * 0.01; v += passo) { const z = Math.abs(v) < passo * 0.01; o += `<line class="${z ? 'cg-zero' : 'cg-e'}" x1="${E}" x2="${W - R}" y1="${n1(y(v))}" y2="${n1(y(v))}"/><text class="cg-x" x="${E - 6}" y="${n1(y(v) + 4)}" text-anchor="end">${num(z ? 0 : v)}</text>`; }
    if (g.un) o += `<text class="cg-x" x="0" y="17">${esc(g.un)}</text>`;
    g.s.forEach(([, v], j) => { if (barra) { const lb = Math.min(34, (pw * 0.72) / g.s.length); v.forEach((q, i) => { if (q === null) return; const a = y(Math.max(0, q)), h = Math.max(1, Math.abs(y(q) - y(0))); o += `<rect class="cg-f${j}" x="${n1(x(i) - (lb * g.s.length) / 2 + lb * j + 1)}" y="${n1(a)}" width="${n1(lb - 2)}" height="${n1(h)}" rx="2"/>`; }); } else o += `<path class="cg-m cg-m${j}" d="${linha(v, x, y)}"/>`; });
    const ys = (g.n || []).map(([v, t]) => [y(v), t]).sort((a, b) => a[0] - b[0]); let ant = -99; ys.forEach(([py, t]) => { const ty = Math.max(py, ant + 13); o += `<line class="cg-n" x1="${E}" x2="${W - R}" y1="${n1(py)}" y2="${n1(py)}"/>`; quebra(t, 11).forEach((q, j) => { o += `<text class="cg-nt" x="${W - R + 5}" y="${n1(ty + 4 + j * 16)}">${esc(q)}</text>`; ant = ty + j * 16; }); });
    for (const [i, v, t, cima] of g.m || []) { const px = x(i), l = t.length * 6.4, ax = Math.max(E + l / 2, Math.min(W - R - l / 2 - 2, px)); o += `<circle class="cg-p" cx="${n1(px)}" cy="${n1(y(v))}" r="3"/><text class="cg-t" x="${n1(ax)}" y="${n1(cima ? y(v) - 9 : y(v) + 18)}" text-anchor="middle">${esc(t)}</text>`; }
    const cabe = Math.max(2, Math.floor((W - E - R) / (Math.max(...g.x.map((q) => String(q).length)) * 10.6 + 14))), salto = Math.ceil(k / cabe); g.x.forEach((q, i) => { if (i % salto) return; const u = !barra && i === 0 ? 'start' : !barra && i === k - 1 ? 'end' : 'middle'; o += `<text class="cg-x" x="${n1(x(i))}" y="${H - 6}" text-anchor="${u}">${esc(q)}</text>`; });
    const leg = g.s.length > 1 ? '<div class="cg-leg">' + g.s.map(([q], j) => `<span><i class="cg-l${j}"></i>${esc(q)}</span>`).join('') + '</div>' : '';
    return `<figure class="cg"><svg viewBox="0 0 ${W} ${H}" role="img" data-gp-off="1" aria-label="${esc(g.t)}">${o}</svg>${leg}<figcaption>${esc(g.t)}. <span>${g.nota ? esc(g.nota) + '.' : g.fonte ? 'Dados reais: ' + esc(g.fonte) + '.' : 'Números do exemplo, não são dados reais.'}</span></figcaption></figure>`;
  }
  const linha = (v, x, y) => { let d = '', on = false; v.forEach((q, i) => { if (q === null) { on = false; return; } d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(q).toFixed(1); on = true; }); return d; };
  function quebra(t, n) { const o = ['']; for (const p of String(t).split(' ')) { if ((o.at(-1) + ' ' + p).trim().length > n && o.at(-1)) o.push(p); else o[o.length - 1] = (o.at(-1) + ' ' + p).trim(); } return o; }

  /* ---------- texto ---------- */
  function bloco(b, c) {
    if (b.p) return '<p>' + rico(b.p) + '</p>';
    if (b.ul) return '<ul>' + b.ul.map((i) => '<li>' + rico(i) + '</li>').join('') + '</ul>';
    if (b.ol) return '<ol>' + b.ol.map((i) => '<li>' + rico(i) + '</li>').join('') + '</ol>';
    if (b.f) return '<div class="cap-formula">' + b.f.map(esc).join('<br>') + '</div>';
    if (b.av) return '<p class="cg-av">' + rico(b.av) + '</p>';
    if (b.h) return '<h4>' + rico(b.h) + '</h4>';
    if (b.r) return '<p class="cap-res">' + rico(b.r) + '</p>';
    if (b.g) return c.graficos[b.g] ? svg(c.graficos[b.g]) : '';
    if (b.tb) return '<div class="cap-tab" role="table" style="--cols:' + b.tb[0].length + '">' + b.tb.map((l, i) => '<div class="cap-tr' + (i ? '' : ' cap-th') + '" role="row">' + l.map((v) => '<span role="' + (i ? 'cell' : 'columnheader') + '">' + rico(v) + '</span>').join('') + '</div>').join('') + '</div>';
    if (b.q) return '<details><summary>' + rico(b.q) + '</summary><p>' + rico(b.a) + '</p></details>';
    return '';
  }
  function capitulo(curso, id) {
    const c = dados[curso], a = c?.capitulos.find((q) => q.id === id); if (!a) return '';
    return corpoCap(a, c, curso, id);
  }
  /** v1806: capítulo que não pertence a um curso (aula automática de geopolítica), com o mesmo desenho e sem prova. */
  const avulso = (a) => (a && Array.isArray(a.secoes) ? corpoCap({ obj: [], pre: '', horas: '', paginas: 1, ...a }, { graficos: {}, provas: [] }, '', String(a.id || 'avulso')) : '');
  function corpoCap(a, c, curso, id) {
    css();
    return '<div class="cap1667 cg-cap" data-capitulo="' + esc(id) + '"><p class="cu-meta">' + a.paginas + ' páginas · ' + esc(a.horas) + ' de estudo</p><details class="cu-idx"><summary>' + IC.lista + 'Neste capítulo</summary><ol>' + a.secoes.map((q, k) => '<li><button type="button" data-curso-sec="' + k + '">' + esc(q.t.replace(/^\d+\. /, '')) + '</button></li>').join('') + (a.card && w.DiarioCardsCurso ? '<li><button type="button" data-curso-sec="mapa">Mapa mental e cards</button></li>' : '') + '</ol></details><div class="cap-box"><h4>Ao terminar, você vai saber</h4><ul>' + a.obj.map((o) => '<li>' + rico(o) + '</li>').join('') + '</ul><h4>Antes deste capítulo</h4><p>' + rico(a.pre) + '</p></div>' +
      a.secoes.map((s, k) => '<section data-sec="' + k + '"><h3 tabindex="-1">' + esc(s.t) + '</h3>' + s.b.map((b) => bloco(b, c)).join('') + '</section>').join('') + (a.card && w.DiarioCardsCurso ? w.DiarioCardsCurso.secao(id) : '') + (curso ? provas(curso, a.n) : '') + '</div>';
  }
  /* v1692: conteúdo do mapa mental e dos cards. As aulas por setor não são curso: têm um arquivo só com os cards. */
  const SETORES = './src/studies/cursos/setores.json'; let setores = null;
  function paraCard(id) {
    const c = tem(id), a = c ? dados[c]?.capitulos.find((q) => q.id === id) : setores?.[id]; if (!a?.card) return null;
    return c ? { cap: { titulo: a.titulo, n: a.n, card: a.card, curso: CURSOS[c].nome }, graf: dados[c].graficos[a.card.graf] } : { cap: { ...a, curso: 'Análise por setor' }, graf: null };
  }
  function secaoSetor(id) {
    if (!w.DiarioCardsCurso) return ''; if (!setores) w.fetch(SETORES + '?v=' + encodeURIComponent(w.APP_VERSION || '1692')).then((r) => r.ok ? r.json() : null).then((j) => { if (j) { setores = j; w.DiarioCardsCurso.monta(); } }).catch(() => {});
    return w.DiarioCardsCurso.secao(id);
  }

  /* ---------- provas ---------- */
  const chave = (dono) => 'diario-cursos-v1686:' + encodeURIComponent(String(dono || 'local'));
  function notas(dono) { try { return JSON.parse(w.localStorage.getItem(chave(dono)) || '{}') || {}; } catch { return {}; } }
  function gravar(dono, curso, prova, nota) { const n = notas(dono), c = (n[curso] = n[curso] || {}); c[prova] = Math.max(nota, c[prova] || 0); try { w.localStorage.setItem(chave(dono), JSON.stringify(n)); } catch {} return c[prova]; }
  const corrigir = (p, resp) => { const certas = p.q.filter((q, i) => resp[i] === q.c).length; return { certas, total: p.q.length, nota: Math.round((certas / p.q.length) * 100), passou: Math.round((certas / p.q.length) * 100) >= MINIMO }; };
  const dono = () => (typeof SESS !== 'undefined' && SESS?.uid ? String(SESS.uid) : 'local'); // eslint-disable-line no-undef
  function provas(curso, n) {
    const c = dados[curso], mod = c.provas.filter((p) => p.apos === n), nt = notas(dono())[curso] || {}; if (!mod.length) return '';
    return mod.map((p) => { const falta = p.id === 'final' ? c.provas.filter((q) => q.id !== 'final' && !((nt[q.id] || 0) >= MINIMO)).length : 0;
      return '<section class="cg-prova" data-prova="' + p.id + '" data-curso="' + curso + '"><h3>' + esc(p.t) + '</h3><p>' + esc(p.sub) + '. ' + p.q.length + ' questões, aprovação com ' + MINIMO + '%.' + (nt[p.id] !== undefined ? ' Sua melhor nota: <b>' + nt[p.id] + '%</b>.' : '') + '</p>' + (falta ? '<p class="cg-av">Falta passar em ' + falta + (falta === 1 ? ' prova de módulo' : ' provas de módulo') + ' para liberar a prova final.</p>' : '<button type="button" class="cg-bt" ' + BT + ' data-prova-abrir="1">' + (nt[p.id] !== undefined ? 'Refazer a prova' : 'Fazer a prova') + '</button>') + '</section>'; }).join('');
  }
  function abrirProva(sec) {
    const p = dados[sec.dataset.curso].provas.find((q) => q.id === sec.dataset.prova);
    sec.innerHTML = '<h3 tabindex="-1">' + esc(p.t) + '</h3><form>' + p.q.map((q, i) => '<fieldset><legend>' + (i + 1) + '. ' + rico(q.q) + '</legend>' + q.o.map((o, j) => '<label><input type="radio" name="q' + i + '" value="' + j + '"><span>' + rico(o) + '</span></label>').join('') + '<div class="cg-rs" hidden></div></fieldset>').join('') + '<p class="cg-msg" role="status"></p><button type="submit" class="cg-bt" ' + BT + '>Corrigir</button></form>';
    sec.querySelector('h3').focus();
  }
  function enviarProva(form) {
    const sec = form.closest('[data-prova]'), cur = sec.dataset.curso, p = dados[cur].provas.find((q) => q.id === sec.dataset.prova), resp = p.q.map((_, i) => { const e = form.querySelector('input[name=q' + i + ']:checked'); return e ? +e.value : null; }), vazias = resp.filter((r) => r === null).length, msg = form.querySelector('.cg-msg');
    if (vazias) { msg.textContent = 'Faltam ' + vazias + (vazias === 1 ? ' questão.' : ' questões.'); form.querySelectorAll('fieldset')[resp.indexOf(null)].scrollIntoView({ block: 'center' }); return; }
    const r = corrigir(p, resp); gravar(dono(), cur, p.id, r.nota);
    form.querySelectorAll('fieldset').forEach((f, i) => { const q = p.q[i], ok = resp[i] === q.c, d = f.querySelector('.cg-rs'); f.classList.add(ok ? 'ok' : 'nao'); d.hidden = false; d.innerHTML = '<b>' + (ok ? 'Certa.' : 'Errada. Resposta: ' + rico(q.o[q.c]) + '.') + '</b> ' + rico(q.e); f.querySelectorAll('input').forEach((x) => { x.disabled = true; }); });
    msg.innerHTML = '<b>' + r.certas + ' de ' + r.total + ' (' + r.nota + '%).</b> ' + (r.passou ? (p.id === 'final' ? 'Curso concluído. Parabéns!' : 'Aprovado neste módulo.') : 'Ainda não deu. Releia as respostas e refaça.');
    const b = form.querySelector('button[type=submit]'); b.type = 'button'; b.dataset.provaAbrir = '1'; b.textContent = 'Refazer a prova'; msg.scrollIntoView({ block: 'center' });
  }

  /* ---------- carga ---------- */
  const dados = {}, voo = {};
  function carregar(curso) {
    if (dados[curso]) return Promise.resolve(dados[curso]); if (voo[curso]) return voo[curso];
    const u = CURSOS[curso].arq + '?v=' + encodeURIComponent(w.APP_VERSION || '1686');
    return (voo[curso] = (async () => {
      let r = null; const cx = w.caches ? await w.caches.open(CACHE).catch(() => null) : null;
      try { r = await w.fetch(u); if (r.ok && cx) await cx.put(CURSOS[curso].arq, r.clone()).catch(() => {}); } catch {}
      if (!r?.ok && cx) r = await cx.match(CURSOS[curso].arq).catch(() => null);
      if (!r?.ok) throw new Error('sem curso');
      return (dados[curso] = await r.json());
    })().finally(() => { delete voo[curso]; }));
  }
  const tem = (id) => DO_CAP[id] || null, daTrilha = (t) => DA_TRILHA[t] || null;
  /** HTML do capítulo. Ainda não baixou: devolve o aviso e troca sozinho quando chegar. */
  function html(id) {
    const c = tem(id); if (!c) return ''; if (dados[c]) return capitulo(c, id); css(); pedir(c, id);
    return '<div class="cap1667" data-curso-espera="' + esc(id) + '" aria-busy="true"><section><p>Abrindo o capítulo…</p></section></div>';
  }
  function pedir(c, id) {
    const troca = (h) => w.document?.querySelectorAll('[data-curso-espera="' + id + '"]').forEach((e) => { e.outerHTML = h; });
    carregar(c).then(() => troca(capitulo(c, id)), () => troca('<div class="cap1667" data-curso-espera="' + esc(id) + '"><section><p>Não consegui abrir o capítulo. Confira a internet e tente de novo.</p><button type="button" class="cg-bt" ' + BT + ' data-curso-tentar="' + esc(id) + '">Tentar de novo</button></section></div>'));
  }
  /* ---------- telas do curso (v1689): índice por módulo e capítulo ---------- */
  const CHU = () => 'diario-cursos-ult:' + encodeURIComponent(dono());
  const ultimos = () => { try { return JSON.parse(w.localStorage.getItem(CHU()) || '{}') || {}; } catch { return {}; } };
  const lembrar = (c, id) => { try { const u = ultimos(); if (u[c] !== id) { u[c] = id; w.localStorage.setItem(CHU(), JSON.stringify(u)); } } catch {} };
  const SVG = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = { volta: SVG('<path d="M15 5l-7 7 7 7"/>'), ok: SVG('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), lista: SVG('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'), prova: SVG('<path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="16" rx="3"/>') };
  const barra = (f, t) => '<div class="cu-barra" role="img" aria-label="' + f + ' de ' + t + ' capítulos concluídos"><i style="width:' + Math.round((f / t) * 100) + '%"></i></div>';
  /** Índice: módulos com os capítulos e as provas. */
  function indice(trilha, feitas = {}, aula = () => null) {
    const id = daTrilha(trilha), c = CURSOS[id]; if (!c) return ''; css(); setTimeout(() => prepararPdf(id), 0);
    const n = notas(dono())[id] || {}, t = c.caps.length, f = c.caps.filter((k) => feitas[k]).length, u = ultimos()[id], prox = u && c.caps.includes(u) && !feitas[u] ? u : c.caps.find((k) => !feitas[k]) || c.caps[0], pn = c.caps.indexOf(prox) + 1, nome = (k) => aula(k)?.titulo || k;
    const nota = (p) => (n[p] >= MINIMO ? '<em class="cu-ok">' + IC.ok + n[p] + '%</em>' : n[p] !== undefined ? '<em>' + n[p] + '%, refazer</em>' : '<em>Fazer</em>');
    const prova = (p, i, titulo) => '<li><button type="button" class="cu-linha cu-pv" data-ac-aula="' + c.caps[i - 1] + '" data-curso-prova="' + p + '"><span class="cu-n">' + IC.prova + '</span><span class="cu-t"><b>' + titulo + '</b></span>' + nota(p) + '</button></li>';
    return '<div class="cu"><button type="button" class="cu-volta" data-dt397-view="aul">' + IC.volta + 'Todos os cursos</button><header class="cu-topo"><h2>' + esc(c.nome) + '</h2><p>Curso completo, ' + esc(c.sub) + '.</p>' + barra(f, t) + '<p class="cu-meta">' + f + ' de ' + t + ' capítulos concluídos' + (n.final >= MINIMO ? ' · prova final ' + n.final + '%' : '') + '</p><div class="cu-acoes"><button type="button" class="cu-ir" data-ac-aula="' + prox + '">' + (f || u ? 'Continuar' : 'Começar') + ' no capítulo ' + pn + '</button><a class="cu-pdf" href="' + c.pdf + '" target="_blank" rel="noopener" data-curso-pdf="' + id + '">Abrir em PDF</a></div></header>' +
      c.mods.map((m, j) => { const i0 = j ? fimMod(t, j - 1) : 0, i1 = fimMod(t, j); return '<section class="cu-mod"><h3><small>Módulo ' + (j + 1) + '</small>' + esc(m) + '</h3><ol>' + c.caps.slice(i0, i1).map((k, q) => { const i = i0 + q + 1, ok = !!feitas[k]; return '<li><button type="button" class="cu-linha' + (ok ? ' ok' : '') + (k === prox ? ' aqui' : '') + '" data-ac-aula="' + k + '"' + (k === prox ? ' aria-current="step"' : '') + '><span class="cu-n">' + (ok ? IC.ok : i) + '</span><span class="cu-t"><small>Capítulo ' + i + '</small><b>' + esc(nome(k)) + '</b></span><em>' + (ok ? 'Concluído' : k === prox ? (f || u ? 'Você está aqui' : 'Comece aqui') : '') + '</em></button></li>'; }).join('') + prova('m' + (j + 1), i1, 'Prova do módulo ' + (j + 1)) + '</ol></section>'; }).join('') +
      '<section class="cu-mod"><h3><small>Para concluir</small>Prova final</h3><ol>' + prova('final', t, 'Prova final do curso') + '</ol></section></div>';
  }
  /** Capítulo aberto: onde estou, o texto, e para onde ir. */
  function tela(aid, feitas = {}, aula = () => null, ferramentas = '') {
    const id = tem(aid), c = CURSOS[id]; if (!c) return ''; css(); lembrar(id, aid);
    const i = c.caps.indexOf(aid), t = c.caps.length, j = modDe(c, i), ok = !!feitas[aid], nome = (k) => aula(k)?.titulo || k, ant = c.caps[i - 1], pro = c.caps[i + 1];
    return '<div class="cu cu-cap" data-curso-cap="' + aid + '"><button type="button" class="cu-volta" data-ac-voltar="1">' + IC.volta + 'Índice do curso</button><header class="cu-topo"><p class="cu-onde">' + esc(c.nome) + ' · Módulo ' + (j + 1) + ': ' + esc(c.mods[j]) + '</p><p class="cu-num">Capítulo ' + (i + 1) + ' <span>de ' + t + '</span></p><h2>' + esc(nome(aid)) + '</h2><div class="cu-passos" aria-hidden="true">' + c.caps.map((k, q) => '<i class="' + (q === i ? 'aqui' : feitas[k] ? 'ok' : '') + '"></i>').join('') + '</div></header>' +
      (w.DiarioVideoaula?.convites(aid) || '') + html(aid) + '<div class="cu-fim"><button type="button" class="cu-ir' + (ok ? ' feito' : '') + '" data-ac-concluir="' + aid + '">' + (ok ? 'Capítulo concluído. Desmarcar' : 'Marcar como concluído') + '</button><div class="cu-nav">' + (ant ? '<button type="button" data-ac-aula="' + ant + '"><small>Capítulo ' + i + '</small><b>' + esc(nome(ant)) + '</b></button>' : '') + (pro ? '<button type="button" class="pro" data-ac-aula="' + pro + '"><small>Próximo · Capítulo ' + (i + 2) + '</small><b>' + esc(nome(pro)) + '</b></button>' : '<button type="button" class="pro" data-ac-voltar="1"><small>Fim dos capítulos</small><b>Voltar ao índice</b></button>') + '</div></div>' +
      (ferramentas ? '<details class="cu-ferr"><summary>Tirar dúvida com a Áurea ou gerar material</summary>' + ferramentas + '</details>' : '') + '</div>';
  }
  /** Troca de tela dentro do curso: começa do alto; com prova, desce até ela. */
  function noTopo(prova) {
    const r = w.document?.querySelector('.cu-raiz'); if (!r) return; r.style.scrollMarginTop = '96px'; r.scrollIntoView({ block: 'start' });
    if (!prova) return; const id = r.querySelector('[data-curso-cap]')?.dataset.cursoCap; if (id) carregar(tem(id)).then(() => setTimeout(() => { const p = w.document.querySelector('.cu-raiz [data-prova="' + prova + '"]'); if (p) { p.style.scrollMarginTop = '96px'; p.scrollIntoView({ block: 'start' }); } }, 60), () => {});
  }
  /* v1690: no app instalado (iPhone), abrir o PDF dentro do app prendia a pessoa numa tela sem saída.
     Lá o PDF vai para a folha de compartilhar do aparelho (abrir no Livros, salvar em Arquivos); no navegador, abre numa aba nova. */
  const PDF = {};
  const instalado = () => { try { return !!(w.navigator?.standalone || w.matchMedia?.('(display-mode: standalone)').matches); } catch { return false; } };
  const nomePdf = (c) => (c.pdf.split('/').pop() || 'curso.pdf');
  function prepararPdf(id) {
    const c = CURSOS[id]; if (!c || !instalado() || PDF[id] || typeof w.fetch !== 'function') return PDF[id];
    PDF[id] = w.fetch(c.pdf).then((r) => { if (!r.ok || /text\/html/i.test(r.headers.get('content-type') || '')) throw Error('pdf'); return r.blob(); }).then((b) => new w.File([b], nomePdf(c), { type: 'application/pdf' })).catch((e) => { delete PDF[id]; throw e; });
    PDF[id].catch(() => {});
    return PDF[id];
  }
  async function abrirPdf(id, botao) {
    const c = CURSOS[id]; if (!c) return;
    const aviso = (t) => { const p = botao.closest('.cu-acoes'); if (!p) return; let n = p.querySelector('.cu-pdf-aviso'); if (!n) { n = w.document.createElement('p'); n.className = 'cu-pdf-aviso cu-meta'; n.setAttribute('role', 'status'); p.appendChild(n); } n.textContent = t; };
    try {
      const f = await prepararPdf(id);
      if (f && w.navigator.canShare?.({ files: [f] })) { await w.navigator.share({ files: [f], title: c.nome }); return; }
      throw Error('sem compartilhar');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      aviso('Não consegui abrir o PDF aqui. Toque em Abrir em PDF de novo; se continuar, abra o app pelo navegador.');
    }
  }
  function css() {
    if (!w.document || w.document.getElementById('cg1686')) return; const s = w.document.createElement('style'); s.id = 'cg1686'; s.textContent = ESTILO; w.document.head.appendChild(s); w.DiarioAcademiaCapitulos?.css?.();
  }
  const ESTILO = `.cg{margin:14px 0 18px;min-width:0}.cg svg{display:block;width:100%;height:auto}.cg figcaption{font-size:13px;line-height:1.45;margin-top:6px;color:var(--gf-tx,#f3f2ee)}.cg figcaption span{color:var(--gf-tx2,#b8b8b4)}
.cg-a line,.cg-b line{stroke-width:1.2}.cg-a line{stroke:#10b981}.cg-a rect{fill:#10b981}.cg-b line{stroke:#ef4444}.cg-b rect{fill:#ef4444}.cg-n{stroke:var(--gf-tx2,#b8b8b4);stroke-dasharray:4 4;stroke-width:1}.cg-e{stroke:var(--gf-bd,#34363c)}.cg-z{fill:var(--gf-tx2,#b8b8b4);opacity:.16}
.cg text{font-family:inherit;font-variant-numeric:tabular-nums}.cg-t{font-size:12.5px;font-weight:700;fill:var(--gf-tx,#f3f2ee);paint-order:stroke;stroke:var(--gf-l1,#24262b);stroke-width:3.5px;stroke-linejoin:round}.cg-nt,.cg-x{font-size:11.5px;fill:var(--gf-tx2,#b8b8b4)}.cg-p{fill:var(--gf-ac,#f3f2ee)}@media(max-width:600px){.cg-t{font-size:17px}.cg-nt{font-size:17px}.cg-x{font-size:19px}}
.cg-m{fill:none;stroke-width:2}.cg-m0{stroke:#3b82f6}.cg-m1{stroke:#a855f7}.cg-m2{stroke:#8d8f94}.cg-f0{fill:#3b82f6}.cg-f1{fill:#a855f7}.cg-f2{fill:#8d8f94}.cg-zero{stroke:var(--gf-tx2,#b8b8b4);stroke-width:1.2}.cg-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;margin-top:4px;color:var(--gf-tx,#f3f2ee)}.cg-leg i{display:inline-block;width:16px;height:3px;border-radius:2px;margin-right:6px;vertical-align:middle}.cg-l0{background:#3b82f6}.cg-l1{background:#a855f7}.cg-l2{background:#8d8f94}
.cap1667.cg-cap{--de-panel:var(--gf-l1);--de-line:var(--gf-bd);--de-text:var(--gf-tx);--de-title:var(--gf-tx)}.cap1667.cg-cap section>h3{font-size:18px!important;line-height:1.35!important}.cap1667.cg-cap h4{font-size:15.5px!important}.cap1667 .cg-av{border:1px solid var(--gf-bd,#34363c);background:var(--gf-l2,#2b2d33);border-radius:12px;padding:12px 14px}.cap1667.cg-cap p,.cap1667.cg-cap li{max-width:72ch}.cap1667 .cap-tab b{font-weight:700}
html:root:root body #app#app .cg-bt.cg-bt,.cg-bt{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border:0;border-radius:10px;background:var(--gf-ac,#f3f2ee)!important;color:var(--gf-ac-ink,#17181b)!important;-webkit-text-fill-color:var(--gf-ac-ink,#17181b)!important;font-weight:700;text-decoration:none;cursor:pointer}
.cg-prova fieldset{border:1px solid var(--gf-bd,#34363c);border-radius:12px;padding:12px 14px;margin:0 0 12px;min-width:0}.cg-prova legend{font-weight:700;padding:0 4px;line-height:1.45}.cg-prova label{display:flex!important;flex-direction:row!important;margin:0!important;font-size:15px!important;gap:10px;align-items:center;min-height:44px;line-height:1.4;cursor:pointer}#app .cg-prova input[type=radio]{appearance:auto!important;-webkit-appearance:radio!important;width:20px!important;height:20px!important;min-width:20px!important;min-height:20px!important;flex:none!important;margin:0!important;padding:0!important;accent-color:var(--gf-ac,#f3f2ee)}.cg-prova label span{flex:1;min-width:0}#app .cg-faixa h2{margin:0!important;padding:0!important;font-size:22px!important;letter-spacing:0!important;line-height:1.2!important}.cg-rs{margin-top:8px;padding-top:8px;border-top:1px solid var(--gf-bd,#34363c);line-height:1.5}.cg-prova .ok{border-color:#10b981}.cg-prova .nao{border-color:#ef4444}
html:root:root:root body #app#app .dt397-native-mount:has(.cu-raiz),html:root:root:root body #app#app #dt393-workspace#dt393-workspace:has(.cu-raiz),html:root:root:root body #app#app .cu-raiz,html:root:root:root body #app#app .cu-raiz .ca-corpo,html:root:root:root body #app#app .dt397-native-mount:has(.cu-raiz) .dt393-native{border:0!important;background:none!important;padding:0!important;box-shadow:none!important}
.cu{display:grid;gap:20px;max-width:820px;margin:0 auto;color:var(--gf-tx,#f3f2ee);min-width:0;font-size:16px;line-height:1.5}html:root:root:root body #app#app .cu-raiz .cu :is(h2,h3,p,ol,li,b,small,span,em,header,section){letter-spacing:0!important;text-transform:none!important}html:root:root:root body #app#app .cu-raiz .cu :is(header,section.cu-mod,.cu-mod ol,.cu-mod li,.cu-idx ol,.cu-idx li){border:0!important;background:none!important;padding:0!important;margin:0!important;box-shadow:none!important;list-style:none}
html:root:root:root body #app#app .cu-raiz .cu button,html:root:root:root body #app#app .cu-raiz .cu a.cu-pdf{font-size:16px!important;font-weight:600!important;line-height:1.35!important;font-family:inherit!important;min-height:44px!important;white-space:normal!important;letter-spacing:0!important;box-shadow:none!important;text-align:left;cursor:pointer}
html:root:root:root body #app#app .cu-raiz .cu .cu-volta{justify-self:start;display:inline-flex!important;align-items:center;gap:6px;padding:0 14px 0 8px!important;border:0!important;border-radius:10px!important;background:none!important;color:var(--gf-tx2,#b8b8b4)!important;-webkit-text-fill-color:currentColor!important;margin:0 0 -8px -8px!important}
html:root:root:root body #app#app .cu-raiz .cu .cu-topo{display:grid;gap:10px;justify-items:start}html:root:root:root body #app#app .cu-raiz .cu .cu-topo h2{margin:0!important;font-size:28px!important;font-weight:750!important;line-height:1.18!important;color:var(--gf-tx)!important;padding:0!important}html:root:root:root body #app#app .cu-raiz .cu .cu-topo p{margin:0!important;color:var(--gf-tx2,#b8b8b4)!important;font-size:16px!important}
html:root:root:root body #app#app .cu-raiz .cu .cu-num{font-size:18px!important;font-weight:700!important;color:var(--gf-tx)!important;font-variant-numeric:tabular-nums}html:root:root:root body #app#app .cu-raiz .cu .cu-num span{font-weight:500;color:var(--gf-tx2)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-onde{font-size:15px!important}
html:root:root:root body #app#app .cu-raiz .cu .cu-meta{font-size:15px!important;color:var(--gf-tx2)!important;margin:0!important}
.cu-barra{width:100%;height:8px;border-radius:4px;background:var(--gf-l3,#34363c);overflow:hidden}.cu-barra i{display:block;height:100%;border-radius:4px;background:#10b981}
.cu-passos{display:flex;gap:4px;width:100%}.cu-passos i{flex:1;height:6px;border-radius:3px;background:var(--gf-l3,#34363c)}html:root:root:root body #app#app .cu-raiz .cu .cu-passos i.ok{background:#10b981!important}html:root:root:root body #app#app .cu-raiz .cu .cu-passos i.aqui{background:var(--gf-tx)!important}
html:root:root:root body #app#app .cu-raiz .cu .cu-acoes{display:flex;flex-wrap:wrap;gap:10px;width:100%}html:root:root:root body #app#app .cu-raiz .cu .cu-ir{display:inline-flex!important;align-items:center;justify-content:center;padding:0 20px!important;min-height:48px!important;border:0!important;border-radius:10px!important;background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;-webkit-text-fill-color:var(--gf-ac-ink)!important}html:root:root:root body #app#app .cu-raiz .cu a.cu-pdf{display:inline-flex!important;align-items:center;min-height:48px!important;padding:0 18px!important;border:1px solid var(--gf-bd)!important;border-radius:10px!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;text-decoration:none!important;background:none!important}
html:root:root:root body #app#app .cu-raiz .cu .cu-mod{display:grid;gap:10px;margin-top:8px!important}html:root:root:root body #app#app .cu-raiz .cu .cu-mod h3{margin:0!important;padding:0!important;border:0!important;font-size:20px!important;line-height:1.25!important;font-weight:700!important;color:var(--gf-tx)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-mod h3 small{display:block;font-size:14px!important;font-weight:600;color:var(--gf-tx2)!important;margin-bottom:2px}
html:root:root:root body #app#app .cu-raiz .cu .cu-mod ol{display:block;border:1px solid var(--gf-bd)!important;border-radius:16px;background:var(--gf-l1)!important;overflow:hidden}html:root:root:root body #app#app .cu-raiz .cu .cu-mod li+li{border-top:1px solid var(--gf-bd)!important}
html:root:root:root body #app#app .cu-raiz .cu .cu-linha{display:grid!important;grid-template-columns:40px minmax(0,1fr) auto;gap:14px;align-items:center;width:100%!important;min-height:68px!important;padding:12px 16px!important;border:0!important;border-radius:0!important;background:none!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important}html:root:root:root body #app#app .cu-raiz .cu .cu-linha.aqui{background:var(--gf-l2)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-linha:focus-visible{outline:2px solid var(--gf-ac)!important;outline-offset:-3px}
html:root:root:root body #app#app .cu-raiz .cu .cu-n{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;border:1px solid var(--gf-bd);font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--gf-tx)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-linha.ok .cu-n{background:#047857;border-color:#047857;color:#fff!important}html:root:root:root body #app#app .cu-raiz .cu .cu-linha.aqui .cu-n{background:var(--gf-ac)!important;border-color:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;-webkit-text-fill-color:var(--gf-ac-ink)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-pv .cu-n{border:0;color:var(--gf-tx2)!important}
html:root:root:root body #app#app .cu-raiz .cu .cu-linha em:empty{display:none}html:root:root:root body #app#app .cu-raiz .cu .cu-t{display:block;min-width:0}html:root:root:root body #app#app .cu-raiz .cu .cu-t small{display:block;font-size:14px!important;color:var(--gf-tx2)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-t b{display:block;font-size:17px!important;line-height:1.3;font-weight:650;color:var(--gf-tx)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-linha em{font-style:normal;font-size:14px;font-weight:600;color:var(--gf-tx2)!important;display:inline-flex;gap:4px;align-items:center;text-align:right}
html:root:root:root body #app#app .cu-raiz .cu .cg-cap{display:grid;gap:18px;min-width:0}html:root:root:root body #app#app .cu-raiz .cu .cu-idx,html:root:root:root body #app#app .cu-raiz .cu .cu-ferr{border:1px solid var(--gf-bd)!important;border-radius:12px!important;background:var(--gf-l1)!important;padding:0!important;margin:0!important}html:root:root:root body #app#app .cu-raiz .cu :is(.cu-idx,.cu-ferr)>summary{display:flex!important;align-items:center;gap:8px;min-height:48px;padding:0 16px!important;font-size:16px!important;font-weight:600;color:var(--gf-tx)!important;cursor:pointer;list-style:none}html:root:root:root body #app#app .cu-raiz .cu .cu-idx li+li{border-top:1px solid var(--gf-bd)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-idx ol{border-top:1px solid var(--gf-bd)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-idx button{width:100%!important;padding:10px 16px!important;border:0!important;border-radius:0!important;background:none!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;font-weight:500!important}html:root:root:root body #app#app .cu-raiz .cu .cu-ferr[open]{padding-bottom:14px!important}html:root:root:root body #app#app .cu-raiz .cu .cu-ferr>:not(summary){margin:0 14px 12px!important}.cg-cap h3{scroll-margin-top:96px;outline:none}
html:root:root:root body #app#app .cu-raiz .cu .cu-ferr .ca-chips{flex-wrap:wrap!important;overflow:visible!important}html:root:root:root body #app#app .cu-raiz .cu .cg-cap section details>summary{min-height:44px!important;display:flex!important;align-items:center}html:root:root:root body #app#app .cu-raiz .cu .cu-fim{display:grid;gap:14px;margin-top:4px}html:root:root:root body #app#app .cu-raiz .cu .cu-fim .cu-ir{width:100%!important}html:root:root:root body #app#app .cu-raiz .cu .cu-fim .cu-ir.feito{background:none!important;border:1px solid var(--gf-bd)!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important}html:root:root:root body #app#app .cu-raiz .cu .cu-nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}html:root:root:root body #app#app .cu-raiz .cu .cu-nav button{display:block!important;padding:12px 16px!important;border:1px solid var(--gf-bd)!important;border-radius:12px!important;background:var(--gf-l1)!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important}html:root:root:root body #app#app .cu-raiz .cu .cu-nav .pro{grid-column:2;text-align:right}html:root:root:root body #app#app .cu-raiz .cu .cu-nav small{display:block;font-size:14px!important;color:var(--gf-tx2)!important}html:root:root:root body #app#app .cu-raiz .cu .cu-nav b{font-size:16px!important;color:var(--gf-tx)!important}
@media(max-width:600px){html:root:root:root body #app#app .cu-raiz .cu .cu-topo h2{font-size:25px!important}html:root:root:root body #app#app .cu-raiz .cu .cu-linha{grid-template-columns:36px minmax(0,1fr);gap:12px;padding:12px!important}html:root:root:root body #app#app .cu-raiz .cu .cu-linha em{grid-column:2;margin-top:-8px}html:root:root:root body #app#app .cu-raiz .cu .cu-n{width:36px;height:36px}html:root:root:root body #app#app .cu-raiz .cu .cu-acoes>*{flex:1 1 100%!important;width:100%!important;justify-content:center}}
`;
  if (w.document) {
    w.document.addEventListener('click', (e) => { const p = e.target.closest?.('[data-curso-pdf]'); if (!p || !instalado()) return; e.preventDefault(); abrirPdf(p.dataset.cursoPdf, p); });
    w.document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-prova-abrir],[data-curso-tentar],[data-curso-sec]'); if (!b) return; if (b.dataset.cursoSec) { const h = b.closest('.cg-cap')?.querySelector(b.dataset.cursoSec === 'mapa' ? '.cm-sec h3' : '[data-sec="' + b.dataset.cursoSec + '"] h3'); if (h) { b.closest('details').open = false; h.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); } return; } if (b.dataset.cursoTentar) { const id = b.dataset.cursoTentar; pedir(tem(id), id); return; } e.preventDefault(); abrirProva(b.closest('[data-prova]')); });
    w.document.addEventListener('submit', (e) => { if (e.target.closest?.('[data-prova]')) { e.preventDefault(); enviarProva(e.target); } });
  }
  return Object.freeze({ tem, daTrilha, paraCard, secaoSetor, html, indice, tela, noTopo, fimMod, carregar, svg, bloco, corrigir, notas, gravar, capitulo, avulso, media, rsi, obv, dados, ESTILO, MINIMO, CURSOS, dec });
});
