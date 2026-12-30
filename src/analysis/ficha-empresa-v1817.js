/* v1817 — Aba Empresa da ficha (Rankings/Research e Mesa de fichas): "Sobre a empresa" completo e linha do tempo.
 * Pedido do dono (30/12/2026): "na ficha adiciona também falando sobre a empresa. Algo mais completo".
 * Sobre: cada campo diz de onde veio (CVM FCA/FRE, B3, Wikipédia, Wikidata, notas do balanço). Campo sem fonte aparece "Conferir",
 * nunca estimado (§9). Linha do tempo: fatos relevantes e comunicados da CVM (arquivo diário fatos-cvm-br.json + os 7 dias do
 * /v1/cvm-docs), eventos já guardados nas fichas e manchetes do /v1/noticias que citam a empresa (código ou nome, sem homônimo)
 * ou o setor. Rede só pelo fetch do app (DiarioNuvem): um pedido de cada quando a aba abre, guardado na memória, sem timer.
 * Nenhum número de empresa é calculado aqui: tudo sai dos arquivos públicos já coletados. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioFichaEmpresa = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev', CONFERIR = 'Conferir', MEMO = 5 * 60e3;
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x));
  const nf = (v, c = 0) => (num(v) == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
  const grande = (v) => { v = num(v); if (v == null) return '—'; const a = Math.abs(v); return a >= 1e9 ? nf(v / 1e9, 2) + ' bi' : a >= 1e6 ? nf(v / 1e6, 1) + ' mi' : nf(v, 0); };
  const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const baixo = (s) => sem(s).toLowerCase();
  const dt = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '');
  const https = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ''));
  const raizDe = (tk) => (String(tk || '').toUpperCase().match(/^([A-Z][A-Z0-9]{3})\d{1,2}$/) || [])[1] || '';

  /* =============== Sobre a empresa =============== */
  const F = { fca: 'CVM · Formulário Cadastral (FCA)', fre: 'CVM · Formulário de Referência (FRE)', b3: 'B3 · classificação setorial', wiki: 'Wikipédia em português (CC BY-SA 4.0)', wd: 'Wikidata (CC0)', seg: 'Notas explicativas do balanço anual, via TradingView', reg: 'Regulamento do segmento da B3 (piso; o estatuto pode dar mais)' };
  const taPadrao = (nivel, tk) => { const cl = (/(\d+)$/.exec(tk) || [])[1]; if (/Novo Mercado|Nível 2|Bovespa Mais/.test(nivel || '')) return '100%'; if (cl === '3') return '80% (lei)'; return cl === '11' ? null : 'sem garantia na lei'; };
  /** Campos do Sobre, cada um com valor e fonte; sem valor = "Conferir". f: {cad, sobre, seg, receita, tagAlong, motivoWiki}. Puro. */
  function campos(tk, f = {}) {
    const c = f.cad || {}, s = f.sobre || {}, R = [], ta = f.tagAlong || taPadrao, ano = (x) => (x ? ' ' + x : '');
    const add = (id, rot, v, fonte, extra = {}) => R.push({ id, rot, v: v == null || v === '' ? null : v, fonte: v == null || v === '' ? null : fonte, obrig: extra.obrig !== false, ...extra });
    /* o que faz: Wikipédia; sem ela, a descrição do FCA; sem as duas, a descrição curta do Wikidata */
    const ativ = String(c.ativ || '').trim();
    if (s.resumo) add('oque', 'O que a empresa faz', s.resumo, F.wiki, { link: /^https:\/\/pt\.wikipedia\.org\//.test(s.link || '') ? s.link : null, texto: true });
    else if (ativ) add('oque', 'O que a empresa faz', ativ, F.fca + ' · descrição da atividade', { texto: true, nota: f.motivoWiki ? 'Sem o texto da Wikipédia: ' + f.motivoWiki + '.' : '' });
    else if (s.desc) add('oque', 'O que a empresa faz', s.desc, F.wd, { texto: true });
    else add('oque', 'O que a empresa faz', null, null, { texto: true, nota: f.motivoWiki ? 'Sem o texto da Wikipédia: ' + f.motivoWiki + '. A CVM também não trouxe a descrição.' : '' });
    if (s.resumo && ativ && baixo(ativ).length > 20) R[R.length - 1].ativ = ativ; /* a descrição oficial vai junto, embaixo */
    const seg = String(f.seg || '').split(' / ').filter(Boolean);
    add('setor', 'Setor e segmento', seg.length ? seg.join(' › ') : null, F.b3);
    if (c.setor) add('setor_cvm', 'Setor declarado à CVM', c.setor, F.fca, { obrig: false });
    add('sede', 'Sede', c.sede || s.sede || null, c.sede ? F.fca : F.wd);
    add('fund', 'Fundação', c.fund ? c.fund.slice(0, 4) : null, F.fca + ' · data de constituição');
    const site = /^https?:\/\//i.test(c.site || '') ? c.site : c.site ? 'https://' + c.site : null;
    add('site', 'Site', site ? site.replace(/^https?:\/\//i, '').replace(/\/$/, '') : null, F.fca, { link: site });
    const P = Array.isArray(c.don) ? c.don : [], ctl = P.filter((d) => d.c);
    add('controle', 'Controle', c.ctl || ctl.length ? [c.ctl ? c.ctl.replace(' Holding', ' (holding)') : '', ctl.length ? ctl.map((d) => d.n + ' (' + nf(d.t, 2) + '%)').join('; ') : P.length ? 'nenhum acionista marcado como controlador no FRE' : ''].filter(Boolean).join(' · ') : null, c.ctl && P.length ? 'CVM · FCA e FRE' : c.ctl ? F.fca : F.fre);
    add('donos', 'Principais acionistas', P.length ? P.slice(0, 3).map((d) => d.n + ' ' + nf(d.t, 2) + '%').join('; ') : null, F.fre);
    add('nivel', 'Segmento de listagem', c.nivel || null, F.fca);
    const t = c.nivel ? ta(c.nivel, tk) : null; add('tag', 'Tag along mínimo', t, F.reg);
    if (c.b3) add('b3', 'Na bolsa desde', c.b3.slice(0, 4), F.fca, { obrig: false });
    add('func', 'Funcionários', num(c.func) != null ? nf(c.func, 0) + (c.func_ano ? ' (' + c.func_ano + ')' : '') : null, F.fre + ano(c.func_ano));
    const A = c.acoes || {}, X = f.extra || {}, mesAnoX = (d) => (/^\d{4}-\d{2}/.test(String(d || '')) ? ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(String(d).slice(5, 7)) - 1] + '/' + String(d).slice(2, 4) : '');
    /* v1819: sem o capital social do FRE, a mesma quantidade (ITR) e o mesmo free float (FRE) da Auditoria & Perfil desta aba. */
    if (num(A.t)) add('acoes', 'Quantidade de ações', grande(A.t) + (num(A.on) && num(A.pn) ? ' (ON ' + grande(A.on) + ' · PN ' + grande(A.pn) + ')' : ''), F.fre + ' · capital social');
    else add('acoes', 'Quantidade de ações', num(X.acoes) ? grande(X.acoes) : null, 'CVM · ITR' + (mesAnoX(X.acoesData) ? ' ' + mesAnoX(X.acoesData) : ''));
    if (num(c.ff) != null) add('ff', 'Free float', nf(c.ff, 1) + '%' + (num(c.circ) ? ' · ' + grande(c.circ) + ' ações' : ''), F.fre + ' · ações em circulação');
    else add('ff', 'Free float', num(X.ff) != null ? nf(X.ff, 1) + '%' : null, F.fre);
    if (num(c.pf) != null) add('pf', 'Investidores pessoa física', nf(c.pf, 0), F.fre, { obrig: false });
    const adm = Array.isArray(c.adm) && c.adm.length ? c.adm.map((x) => x.c + ': ' + x.n).join('; ') : null;
    add('adm', 'Executivos', adm || (s.ceo?.length ? 'Presidente: ' + s.ceo.join(', ') : null), adm ? F.fre : F.wd);
    if (s.fund?.length) add('fundadores', 'Fundadores', s.fund.join(', '), F.wd, { obrig: false });
    const neg = f.receita?.n?.[0], reg = f.receita?.r?.[0];
    const fatias = (h) => { const L = (h?.[1] || []).filter((x) => x[1] > 0), tot = L.reduce((a, x) => a + x[1], 0); return L.length >= 2 && tot > 0 ? L.slice(0, 4).map((x) => x[0] + ' ' + nf((x[1] / tot) * 100, 0) + '%').join('; ') : null; };
    if (fatias(neg)) add('negocios', 'De onde vem a receita (' + neg[0] + ')', fatias(neg), F.seg, { obrig: false });
    if (fatias(reg)) add('regiao', 'Receita por região (' + reg[0] + ')', fatias(reg), F.seg, { obrig: false });
    if (Array.isArray(c.tks) && c.tks.length) add('tks', 'Códigos', c.tks.join(', '), F.fca, { obrig: false });
    return R;
  }
  /** Quantos campos obrigatórios têm fonte. Puro. */
  function completude(L) { const ob = (L || []).filter((x) => x.obrig), com = ob.filter((x) => x.v != null); return { com: com.length, total: ob.length, completo: ob.length > 0 && com.length === ob.length, faltam: ob.filter((x) => x.v == null).map((x) => x.rot) }; }
  const valorHtml = (x) => (x.v == null ? '<b class="fe-conf" title="Nenhuma fonte aberta trouxe este dado">' + CONFERIR + '</b>' : '<b>' + (x.link && /^https?:\/\/[^\s"'<>]+$/i.test(x.link) ? '<a class="ap-link" href="' + E(x.link) + '" target="_blank" rel="noopener">' + E(x.v) + ' ↗</a>' : E(x.v)) + '</b>') + '<small class="fe-src">' + (x.fonte ? E(x.fonte) : 'sem fonte') + '</small>';
  function htmlSobre(tk, f = {}) {
    const L = campos(tk, f), q = completude(L), o = L[0], resto = L.slice(1);
    const texto = o.v == null ? '<p class="fe-oque"><b class="fe-conf">' + CONFERIR + '</b> <span class="ap-mut">Nenhuma fonte aberta descreveu a atividade.' + (o.nota ? ' ' + E(o.nota) : '') + '</span></p>'
      : '<p class="fic-sobre fe-oque">' + E(o.v) + '</p><p class="ap-mut fe-src-l">Fonte: ' + E(o.fonte) + (o.link && https(o.link) ? ' · <a class="ap-link" href="' + E(o.link) + '" target="_blank" rel="noopener">Ler na Wikipédia ↗</a>' : '') + (o.nota ? ' · ' + E(o.nota) : '') + '</p>' + (o.ativ ? '<p class="ap-mut fe-ativ"><b>Atividade declarada à CVM:</b> ' + E(o.ativ) + '</p>' : '');
    return '<section class="ap-card fc-card fic-card fe-sobre" data-fic-sec="sobre"><h3>Sobre a empresa <small>' + q.com + ' de ' + q.total + ' com fonte</small></h3>' + texto +
      '<div class="ap-kv fe-kv">' + resto.map((x) => '<div class="' + (x.v == null ? 'fe-falta' : '') + '"><span>' + E(x.rot) + '</span>' + valorHtml(x) + '</div>').join('') + '</div>' +
      (q.faltam.length ? '<p class="ap-mut fe-nota">"Conferir" = nenhuma fonte aberta trouxe o dado; nada foi estimado. Falta: ' + E(q.faltam.join(', ')) + '.</p>' : '') + '</section>';
  }

  /* =============== Notícias: casar pelo código e pelo nome, sem homônimo =============== */
  /** Marcas pela raiz do código (como a imprensa escreve). */
  const MARCAS = { PETR: 'Petrobras', VALE: 'Vale', ITUB: 'Itaú Unibanco', BBAS: 'Banco do Brasil', BBDC: 'Bradesco', SANB: 'Santander Brasil', BPAC: 'BTG Pactual', WEGE: 'WEG', PRIO: 'PRIO', ABEV: 'Ambev', MGLU: 'Magazine Luiza', SUZB: 'Suzano', GGBR: 'Gerdau', GOAU: 'Gerdau', CSNA: 'CSN', USIM: 'Usiminas', EMBR: 'Embraer', RENT: 'Localiza', ELET: 'Eletrobras', AXIA: 'Axia', EQTL: 'Equatorial', SBSP: 'Sabesp', CMIG: 'Cemig', CPLE: 'Copel', RADL: 'Raia Drogasil', RAIL: 'Rumo', JBSS: 'JBS', BRFS: 'BRF', MBRF: 'MBRF', BEEF: 'Minerva', KLBN: 'Klabin', VIVT: 'Vivo', TIMS: 'TIM', LREN: 'Lojas Renner', HAPV: 'Hapvida', RDOR: "Rede D'Or", CYRE: 'Cyrela', MRVE: 'MRV', AZUL: 'Azul', GOLL: 'Gol', CSAN: 'Cosan', UGPA: 'Ultrapar', VBBR: 'Vibra', BBSE: 'BB Seguridade', CXSE: 'Caixa Seguridade', TOTS: 'Totvs', NTCO: 'Natura', ASAI: 'Assaí', CRFB: 'Carrefour Brasil', HYPE: 'Hypera', SLCE: 'SLC Agrícola', CMIN: 'CSN Mineração', BRAP: 'Bradespar', ENEV: 'Eneva', RECV: 'PetroRecôncavo', ALOS: 'Allos', IRBR: 'IRB', B3SA: 'B3', ITSA: 'Itaúsa', ENGI: 'Energisa', NEOE: 'Neoenergia', EGIE: 'Engie Brasil', TAEE: 'Taesa', CPFE: 'CPFL', SAPR: 'Sanepar', CSMG: 'Copasa', BRKM: 'Braskem', RAIZ: 'Raízen', MULT: 'Multiplan', IGTI: 'Iguatemi', CIEL: 'Cielo', COGN: 'Cogna', YDUQ: 'Yduqs', MOTV: 'Motiva', ECOR: 'Ecorodovias', MOVI: 'Movida', VAMO: 'Vamos', SMFT: 'Smart Fit', CVCB: 'CVC', PETZ: 'Petz', ARZZ: 'Arezzo', AZZA: 'Azzas', SOMA: 'Grupo Soma', VIVA: 'Vivara', GRND: 'Grendene', ALPA: 'Alpargatas', MRFG: 'Marfrig', SMTO: 'São Martinho', CAML: 'Camil', MDIA: 'M. Dias Branco', FLRY: 'Fleury', ODPV: 'Odontoprev', QUAL: 'Qualicorp', PSSA: 'Porto Seguro', SULA: 'SulAmérica', BRSR: 'Banrisul', ABCB: 'ABC Brasil', DXCO: 'Dexco', RANI: 'Irani', POMO: 'Marcopolo', RAPT: 'Randon', TUPY: 'Tupy', LWSA: 'Locaweb', POSI: 'Positivo', INTB: 'Intelbras', DIRR: 'Direcional', TEND: 'Tenda', EZTC: 'EZTec', EVEN: 'Even', CURY: 'Cury', JHSF: 'JHSF', LIGT: 'Light', ALUP: 'Alupar', AURE: 'Auren', CMGS: 'Comgás', PCAR: 'GPA', AMER: 'Americanas', BHIA: 'Casas Bahia', GMAT: 'Grupo Mateus', PGMN: 'Pague Menos', PNVL: 'Panvel', ONCO: 'Oncoclínicas', MATD: 'Mater Dei', SIMH: 'Simpar', JSLG: 'JSL', HBSA: 'Hidrovias do Brasil', STBP: 'Santos Brasil', PORT: 'Wilson Sons', TASA: 'Taurus', OIBR: 'Oi', TELB: 'Telebras' };
  /** Nomes que também são palavras, lugares ou pessoas: só valem com maiúscula, fora do uso comum e, no começo do título, seguidos de algo que não seja artigo ou preposição. */
  const AMBIGUO = new Set(['vale', 'vivo', 'oi', 'gol', 'azul', 'rumo', 'vamos', 'vibra', 'motiva', 'tenda', 'positivo', 'inter', 'unidas', 'movida', 'direcional', 'equatorial', 'light', 'mills', 'even', 'porto', 'caixa', 'americanas', 'desktop', 'minerva', 'santos', 'suzano', 'soma', 'natura', 'marisa', 'mateus', 'localiza', 'iguatemi', 'brava', 'compass', 'stone', 'cielo', 'fleury', 'guararapes', 'taurus', 'marcopolo', 'mitre', 'raia', 'track', 'anima', 'log', 'kora', 'blau', 'irani', 'aura', 'allied', 'alpha', 'tupy', 'cury', 'axia', 'engie', 'smart', 'grupo soma', 'assai', 'petz', 'b3', 'tim']);
  const FUNCAO = /^(a|o|as|os|ao|aos|a[sà]|de|do|da|dos|das|em|no|na|nos|nas|e|que|para|pra|por|com|mais|menos|tudo|pena|se|um|uma|ja|nao|sim|como|quando|the|of|and|to|in|is|it|for)$/i;
  /** Usos comuns que nunca são a empresa (sem acento). */
  const COMUM = { vale: /\bvale[- ](a pena|o (que|quanto)|tudo|mais|menos|refei\w*|alimenta\w*|transporte|gas|presente|cultura|pedagio|night|ouro|investir|comprar|lembrar|destacar|notar|ressaltar|dizer|apostar|ficar|do (silicio|paraiba|ribeira|jequitinhonha|sao francisco|itajai|aco|taquari|loire|rift|sol)|europeu)\b/i, vivo: /\bao vivo\b|\bvivo (ou morto|de|em)\b|\bmais vivo\b|\bvivos\b/i, gol: /\bgols?\b (de|do|da|contra|no|na)|\bgol (de|do|da|contra)/i, azul: /\bazul (e|ou|claro|escuro|marinho)|\bo azul\b|\bonda azul|\bblue\b/i, rumo: /\brumo (a|ao|à|aos|às|de|do|da)\b/i, vamos: /\bvamos (a|ao|à|ver|falar|lá|la)\b/i, porto: /\bporto (alegre|velho|de|do|da|rico|seguro)\b|\bno porto\b|\bdo porto\b/i, santos: /\bsantos (futebol|fc|x |\d)|\bdos santos\b|\btodos os santos\b/i, suzano: /\bem suzano\b|\bde suzano\b|\bsuzano \(sp\)/i, light: /\blight (rail|truck|version|sweet|blue)\b/i, stone: /\bstone (age|ward)|\brolling stone/i, inter: /\binter (de|do|milao|miami)\b|\binternacional\b/i, even: /\beven (if|though|more|as|so|the)\b/i, oi: /^oi[,!]|\boi,/i };
  const ACRONIMO = /^[A-Z0-9]{2,5}$/;
  const limpaNome = (n) => String(n || '').replace(/\b(S\.?\/?A\.?|SA|S\/A|Cia\.?|Companhia|Participa[cç][oõ]es|Holding|Ltda\.?|Inc\.?|Group|Pfd.*|Unit.*|Non-Cum.*|Registered.*|ON|PN)\b/gi, ' ').replace(/[,.-]+\s*$/g, '').replace(/\s+/g, ' ').trim();
  /** Termos de busca de uma empresa: códigos, marca pela raiz e nome limpo. Puro. */
  function alvo(tk, nome, tks) {
    const r = raizDe(tk), nomes = [], ver = new Set();
    const pon = (t) => { const s = String(t || '').trim(), k = baixo(s); if (!s || ver.has(k)) return; if (!ACRONIMO.test(s) && sem(s).replace(/[^A-Za-z]/g, '').length < 3) return; ver.add(k); nomes.push({ t: s, amb: AMBIGUO.has(k), sigla: ACRONIMO.test(s) }); };
    pon(MARCAS[r]); const n = limpaNome(nome); if (n && (n.split(' ').length > 1 || n.length >= 5 || ACRONIMO.test(n))) pon(n);
    return { tk: String(tk || '').toUpperCase(), raiz: r, tks: [...new Set([String(tk || '').toUpperCase(), ...(tks || [])])].filter(Boolean), nomes };
  }
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const borda = (s) => '(^|[^\\p{L}\\p{N}])(' + s + ')(?![\\p{L}\\p{N}])';
  /** O título cita a empresa? Código exato (VALE3) ou marca; homônimo comum não conta. Puro. */
  function cita(titulo, a) {
    const t0 = String(titulo || ''); if (!t0 || !a) return null; const t = sem(t0);
    if (a.raiz && new RegExp('(^|[^A-Z0-9])' + a.raiz + '(3|4|5|6|7|8|11|31|32|33|34|35)(?![A-Z0-9])').test(t)) return 'codigo';
    for (const n of a.nomes) {
      const nt = sem(n.t);
      if (n.sigla) { if (new RegExp('(^|[^A-Za-z0-9])' + reEsc(nt) + '(?![A-Za-z0-9])', n.amb || nt.length < 3 ? '' : 'i').test(t)) return 'nome'; continue; }
      if (!n.amb) { if (new RegExp(borda(reEsc(baixo(nt))), 'u').test(baixo(t))) return 'nome'; continue; }
      const re = new RegExp(borda(reEsc(nt)), 'gu'); let m; const comum = COMUM[baixo(nt)];
      if (comum && comum.test(t) && !new RegExp('\\b' + reEsc(nt) + '\\s*\\(', 'u').test(t)) { /* uso comum no título: só passa com o código */ continue; }
      while ((m = re.exec(t))) {
        const ini = m.index + m[1].length, antes = t.slice(0, ini).trim(), depois = t.slice(ini + nt.length).trim().split(/\s+/)[0] || '';
        const comeco = !antes || /[:\-–—|]$/.test(antes);
        if (comeco && FUNCAO.test(depois.replace(/[^\p{L}]/gu, ''))) continue;
        return 'nome';
      }
    }
    return null;
  }

  /* =============== Setor =============== */
  /** Palavras do setor pelo subsetor da B3 (sem acento, minúsculas). Subsetor genérico (Outros, Diversos, Serviços) fica sem lista. */
  const SETOR = [
    [/intermediarios financeiros/, /\bbancos?\b|bancari|spread bancario|credito (bancario|consignado)|inadimplencia|febraban/],
    [/energia eletrica/, /energia eletrica|aneel|setor eletrico|hidreletric|transmissao de energia|distribuidoras? de energia|tarifas? de (luz|energia)|bandeira tarifaria|apagao|usinas? eolic/],
    [/construcao civil/, /construtoras?|incorporadoras?|minha casa,? minha vida|\bmcmv\b|lancamentos imobiliarios|mercado imobiliario|credito imobiliario/],
    [/telecomunicacoes/, /\btelecom|operadoras? de (telefonia|celular)|anatel|\b5g\b|banda larga/],
    [/alimentos processados/, /frigorific|carne bovina|carne de frango|proteina animal|gripe aviaria|exportacoes? de carne/],
    [/mineracao/, /minerio de ferro|mineradoras?|mineracao|pelotas de minerio|\bniquel\b/],
    [/^comercio$/, /varejistas?|\bvarejo\b|vendas no varejo|black friday|comercio eletronico|e-commerce/],
    [/^transporte$/, /ferrovi|concessoes? de (rodovias|aeroportos|ferrovias)|companhias? aereas?|\baviacao\b|querosene de aviacao|transporte de cargas|\bfrete\b/],
    [/exploracao de imoveis/, /shoppings?|lajes corporativas|galpoes logisticos|fundos imobiliarios/],
    [/previdencia e seguros/, /seguradoras?|\bsusep\b|resseguro|previdencia privada|sinistralidade/],
    [/quimicos/, /petroquimic|fertilizantes?|resinas?|polietileno|\bpvc\b|industria quimica/],
    [/programas e servicos/, /empresas? de (software|tecnologia)|setor de tecnologia|\bsoftware\b/],
    [/comercio e distribuicao/, /farmacias?|drogarias?|supermercados?|atacarejo|distribuidoras? de combustiveis|postos de combustiveis/],
    [/petroleo/, /petroleo|\bbrent\b|\bwti\b|\bopep|petroleiras?|pre-sal|combustiveis|gasolina|\bdiesel\b|\banp\b|gas natural/],
    [/maquinas e equipamentos/, /maquinas e equipamentos|bens de capital|\babimaq\b/],
    [/serv\.?med|hospit|diagnostico/, /hospita|planos? de saude|\bans\b|operadoras? de saude|medicina diagnostica/],
    [/agropecuaria/, /\bsafra\b|\bsoja\b|\bmilho\b|agronegocio|\bconab\b|\bgraos\b|cana-de-acucar/],
    [/bebidas/, /cervej|bebidas/],
    [/viagens e lazer/, /turismo|agencias? de viagens|academias?/],
    [/material de transporte|automoveis/, /montadoras?|autopecas|anfavea|caminhoes|onibus|veiculos/],
    [/tecidos|vestuario|calcados/, /vestuario|calcados|varejo de moda|\btextil/],
    [/agua e saneamento/, /saneamento|agua e esgoto/],
    [/utilidades domesticas/, /eletrodomesticos|moveis planejados|utilidades domesticas/],
    [/siderurgia e metalurgia/, /siderurg|\baco\b|vergalhao|laminados|aluminio/],
    [/madeira e papel/, /celulose|papel e celulose|\bmadeira\b/],
    [/hoteis e restaurantes/, /restaurantes?|fast.?food|\bhoteis\b/],
    [/^gas$/, /gas natural|gas canalizado|distribuidoras? de gas/],
    [/uso pessoal|limpeza/, /cosmeticos|higiene pessoal|\bbeleza\b/],
    [/computadores e equipamentos/, /semicondutores|\bchips?\b|eletronicos/],
    [/embalagens/, /embalagens/],
    [/servicos financeiros diversos/, /meios de pagamento|maquininhas|adquirentes|cartoes de credito/],
    [/medicamentos/, /farmaceutic|medicamentos|\banvisa\b/],
  ];
  /** Regra do setor da ação a partir do segmento da B3 ("Materiais Básicos / Mineração / Minerais Metálicos"). Puro. */
  function setorDe(seg) { const p = String(seg || '').split(' / '), sub = baixo(p[1] || '').replace(/\.\s*/g, '. ').trim(); if (!sub) return null; const x = SETOR.find(([k]) => k.test(sub)); return x ? { nome: p[1], re: x[1] } : null; }
  /** Notícia do setor: palavra do setor ou um par do mesmo subsetor citado. Puro. */
  function doSetor(titulo, setor, pares) {
    for (const p of pares || []) if (cita(titulo, p)) return p.nomes[0]?.t || p.tk;
    return setor?.re?.test(baixo(titulo)) ? setor.nome : null;
  }

  /* =============== Linha do tempo =============== */
  const NOME_CAT = { F: 'Fato relevante', C: 'Comunicado' };
  const linkLongo = (c) => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(c || '')); if (m) return 'https://www.rad.cvm.gov.br/ENET/frmDownloadDocumento.aspx?Tela=ext&descTipo=IPE&CodigoInstituicao=1&numProtocolo=' + m[1] + '&numSequencia=' + m[2] + '&numVersao=' + m[3]; return /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(String(c || '')) ? String(c) : ''; };
  const protocolo = (u) => { const s = String(u || ''); const m = /numProtocolo=(\d+)|NumeroProtocoloEntrega=(\d+)|^(\d+)\.\d+\.\d+$/.exec(s); return m ? m[1] || m[2] || m[3] : ''; };
  const oficial = (u) => /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(String(u || ''));
  /** Junta CVM (arquivo diário, 7 dias ao vivo e eventos das fichas) e notícias; mais novo primeiro, sem repetir o mesmo documento. Puro. */
  function juntar({ fatos, vivos, ev, noticias, alvo: a, setor, pares } = {}) {
    const out = [], prot = new Map(), chave = new Set();
    const cvm = (d, tag, titulo, link, de, sub) => {
      const l = linkLongo(link) || (oficial(link) ? link : ''), p = protocolo(l), ja = p && prot.get(p);
      if (ja) { if (sub && !ja.tag.includes(sub)) ja.tag += ' · ' + sub; return; }
      const k = String(d).slice(0, 10) + '|' + baixo(titulo).slice(0, 60); if (!p && chave.has(k)) return; chave.add(k);
      const x = { d: String(d), grupo: 'cvm', tag: sub && !NOME_CAT[tag] && tag === sub ? sub : tag, titulo: String(titulo || tag).replace(/\s*\|\|\s*/g, ' · '), link: l, fonte: de }; if (p) prot.set(p, x); out.push(x);
    };
    for (const x of vivos || []) cvm(x.entrega || '', /fato/i.test(x.categoria) ? NOME_CAT.F : NOME_CAT.C, x.assunto || x.tipo || x.categoria, x.link, 'CVM · RAD (últimos 7 dias)');
    for (const [d, k, ass, l] of fatos || []) cvm(d, NOME_CAT[k] || 'Documento', ass, l, 'CVM · IPE');
    for (const x of ev || []) cvm(x.d, x.tipo || x.cat || 'Evento', x.txt || x.cat, x.link, 'CVM · IPE (' + (x.cat || 'documento') + ')', x.tipo);
    const vistas = new Set();
    for (const n of noticias || []) {
      const t = n.t || n.titulo, l = n.l || n.url; if (!t || !https(l)) continue; const k = baixo(t).slice(0, 80); if (vistas.has(k)) continue;
      const tit = [t, n.tOrig].filter(Boolean).join(' · '), emp = cita(t, a) || (n.tOrig ? cita(n.tOrig, a) : null);
      if (emp) { vistas.add(k); out.push({ d: String(n.d || ''), grupo: 'noticia', tag: 'Notícia', titulo: t, link: l, fonte: n.fonte || 'jornal', por: emp }); continue; }
      const s = doSetor(tit, setor, pares); if (s) { vistas.add(k); out.push({ d: String(n.d || ''), grupo: 'setor', tag: 'Setor', titulo: t, link: l, fonte: n.fonte || 'jornal', por: s }); }
    }
    return out.sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : 0));
  }

  /* ---------- rede: um pedido de cada quando a aba abre, guardado 5 min na memória; sem timer ---------- */
  const NOT = { em: 0, itens: null, erro: '', voo: null }, CVM = new Map(); let fila = null, avisa = () => {};
  function noticias() {
    if (NOT.voo || (NOT.itens && Date.now() - NOT.em < MEMO) || (NOT.erro && Date.now() - NOT.em < MEMO) || typeof w.fetch !== 'function') return;
    NOT.voo = w.fetch(PUB + '/v1/noticias', { credentials: 'omit', headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : Promise.reject(Error('HTTP ' + r.status)))).then((j) => { NOT.itens = Array.isArray(j?.itens) ? j.itens : []; NOT.erro = ''; NOT.atualizado = j?.atualizadoEm || ''; })
      .catch(() => { NOT.erro = 'Notícias indisponíveis agora'; }).finally(() => { NOT.em = Date.now(); NOT.voo = null; avisa('fe-noticias'); });
  }
  /** Raízes pedidas no mesmo desenho viram um pedido só ao /v1/cvm-docs (aceita até 40). */
  function cvmVivo(raiz) {
    if (!raiz || typeof w.fetch !== 'function') return; const x = CVM.get(raiz); if (x && (x.voo || Date.now() - x.em < MEMO * 3)) return;
    CVM.set(raiz, { em: Date.now(), voo: true, itens: x?.itens || null });
    if (!fila) { fila = new Set(); (w.queueMicrotask || ((f) => Promise.resolve().then(f)))(despacha); } fila.add(raiz);
  }
  function despacha() {
    const rs = [...(fila || [])].sort(); fila = null; if (!rs.length) return;
    w.fetch(PUB + '/v1/cvm-docs?r=' + encodeURIComponent(rs.join(',')), { credentials: 'omit', headers: { Accept: 'application/json' } }).then((r) => r.json().catch(() => null).then((j) => (r.ok && Array.isArray(j?.itens) ? j : Promise.reject(Error(j?.error || 'HTTP ' + r.status)))))
      .then((j) => { for (const r of rs) CVM.set(r, { em: Date.now(), itens: j.itens.filter((d) => d.raiz === r), consultado: j.consultadoEm }); })
      .catch(() => { for (const r of rs) CVM.set(r, { em: Date.now(), itens: CVM.get(r)?.itens || null, erro: 'CVM ao vivo indisponível' }); })
      .finally(() => avisa('fe-cvm'));
  }

  const S = { filtro: 'tudo' };
  const GRUPOS = [['tudo', 'Tudo'], ['cvm', 'CVM'], ['noticia', 'Notícias'], ['setor', 'Setor']];
  const quando = (d) => { const t = Date.parse(d); if (!Number.isFinite(t)) return dt(d); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return dt(d); return new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ''); };
  /** ctx: {fatos, ev, seg, nome, tks, pares, carregando}. Dispara os dois pedidos (uma vez) e desenha o que já chegou. */
  function htmlLinhaTempo(tk, ctx = {}) {
    const raiz = raizDe(tk); noticias(); cvmVivo(raiz);
    const a = alvo(tk, ctx.nome, ctx.tks), setor = setorDe(ctx.seg), viva = CVM.get(raiz) || {};
    const L = juntar({ fatos: ctx.fatos, vivos: viva.itens, ev: ctx.ev, noticias: NOT.itens, alvo: a, setor, pares: ctx.pares });
    const n = { tudo: L.length }; for (const x of L) n[x.grupo] = (n[x.grupo] || 0) + 1;
    const f = GRUPOS.some((g) => g[0] === S.filtro) ? S.filtro : 'tudo', V = f === 'tudo' ? L : L.filter((x) => x.grupo === f);
    const linha = (x) => '<li class="fe-it fe-' + x.grupo + '"><time datetime="' + E(x.d) + '">' + E(quando(x.d)) + '</time><span class="fe-tag">' + E(x.tag) + '</span><div class="fe-tx">' + (https(x.link) ? '<a class="ap-link" href="' + E(x.link) + '" target="_blank" rel="noopener noreferrer">' + E(x.titulo) + ' ↗</a>' : E(x.titulo)) + '<small>' + E(x.fonte) + (x.grupo === 'cvm' && oficial(x.link) ? ' · documento oficial' : '') + (x.grupo === 'setor' && x.por ? ' · cita ' + E(x.por) : '') + '</small></div></li>';
    const status = [ctx.carregando ? 'Carregando o arquivo da CVM…' : ctx.fatos ? '' : 'Arquivo de 12 meses da CVM ainda não gerado: aparecem os eventos das fichas e os últimos 7 dias.', viva.voo ? 'Buscando os últimos 7 dias na CVM…' : viva.erro ? viva.erro + '; ficou o arquivo diário.' : '', NOT.voo ? 'Buscando notícias…' : NOT.erro ? NOT.erro + '.' : NOT.itens ? 'Notícias: ' + NOT.itens.length + ' manchetes das últimas 24 h do app conferidas.' : ''].filter(Boolean);
    const chips = '<div class="fic-op fe-filtro" role="group" aria-label="Filtrar a linha do tempo">' + GRUPOS.map(([k, t]) => '<button type="button" class="ap-chip' + (f === k ? ' on' : '') + '" aria-pressed="' + (f === k) + '" data-fe-filtro="' + k + '">' + t + ' <small>' + (n[k] || 0) + '</small></button>').join('') + '</div>';
    const lista = V.length ? '<ol class="fe-tempo">' + V.slice(0, 30).map(linha).join('') + '</ol>' + (V.length > 30 ? '<details class="fic-det"><summary>Ver mais ' + (V.length - 30) + '</summary><ol class="fe-tempo">' + V.slice(30, 120).map(linha).join('') + '</ol></details>' : '')
      : '<p class="ap-mut">' + (f === 'setor' && !setor && !ctx.pares?.length ? 'Sem lista de palavras para este setor da B3; só entram notícias que citam um par do mesmo segmento.' : 'Nada nesta seleção ainda.') + '</p>';
    return '<section class="ap-card fc-card fic-card fe-linha" data-fic-sec="tempo"><h3>Linha do tempo</h3><p class="ap-mut">Fatos relevantes e comunicados da CVM (12 meses, com o documento oficial) e manchetes que citam ' + E(a.nomes[0]?.t || tk) + ' ou o código' + (setor ? ', mais as do setor (' + E(setor.nome) + ')' : '') + '. Notícia é o que o jornal publicou; não é confirmação.</p>' + chips + lista +
      (status.length ? '<p class="ap-mut fe-st" role="status">' + E(status.join(' ')) + '</p>' : '') + '<p class="ap-mut fc-fonte">Fonte: CVM (IPE e RAD) · jornais das Notícias do app. Casamento pelo código (' + E(raiz ? raiz + '3/4/11…' : tk) + ') e pelo nome, sem homônimo.</p></section>';
  }

  if (w?.document?.addEventListener) w.document.addEventListener('click', (ev) => { const b = ev.target?.closest?.('[data-fe-filtro]'); if (!b) return; S.filtro = b.dataset.feFiltro; avisa('fe-filtro'); });
  return Object.freeze({
    versao: 1817, CONFERIR, campos, completude, htmlSobre, alvo, cita, setorDe, doSetor, juntar, linkLongo, protocolo, htmlLinhaTempo, MARCAS,
    /** O ficha-completa avisa como repintar (o mesmo aviso dos arquivos). */
    quando: (f) => { avisa = typeof f === 'function' ? f : () => {}; },
    _estado: { NOT, CVM, S },
  });
});
