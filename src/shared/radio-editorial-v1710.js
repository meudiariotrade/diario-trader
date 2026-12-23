/* v1710 — Editor da Rádio do Pregão. Usado pelo app e pelo Worker; não busca nada.
 * O código separa quatro coisas e a IA só narra: FATO (preço), DADO (indicador contra a projeção), LEITURA (o que a conta permite dizer) e OPINIÃO (não entra).
 * ligacoes(): compara o que já foi medido (petróleo × Petrobras, dólar aqui × lá fora). Nunca diz a causa.
 * revisar(): aponta texto com cara de planilha ou frase vazia, para o Worker pedir outra versão. */
(function (root) {
  'use strict';
  const fin = (v) => v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));
  const pct = (v) => Math.abs(Number(v)).toFixed(Math.abs(v) >= 1 ? 1 : 2).replace('.', ',') + '%';
  const movimento = (v, passado) => (Math.abs(v) < 0.1 ? (passado ? 'ficou estável' : 'fica estável') : (v > 0 ? (passado ? 'subiu ' : 'sobe ') : passado ? 'caiu ' : 'cai ') + pct(v));

  /** Nome certo do indicador em português. "CPI" do Brasil é IPCA; "YoY" é em 12 meses, não "no ano". */
  function nomeDado(t, pais) {
    let s = String(t || '').trim(); if (!s) return '';
    const pib = /\b(pib|gdp)\b/i.test(s), per = /\b(yoy|y\/y|anual)\b/i.test(s) ? ' em 12 meses' : /\b(mom|m\/m|mensal)\b/i.test(s) ? ' no mês' : /\b(qoq|q\/q|tri\/tri)\b/i.test(s) ? (pais === 'US' && pib ? ' no trimestre, em ritmo anual' : ' no trimestre') : '';
    if (pais === 'BR') {
      if (/ipca\s*-?\s*15|((mid[- ]?month|pr[ée]via).*(cpi|ipca|infla)|(cpi|ipca|infla).*(mid[- ]?month|pr[ée]via))/i.test(s)) return 'IPCA-15' + per;
      if (/\b(cpi|ipca)\b/i.test(s) && !/focus|n[uú]cleo|core/i.test(s)) return 'IPCA' + per;
    }
    for (const [rx, r] of [[/\bDurable Goods Orders\b/gi, 'Encomendas de bens duráveis'], [/\bIndustrial Production\b/gi, 'Produção industrial'], [/\bPersonal Spending\b/gi, 'Gastos das famílias'], [/\bPersonal Income\b/gi, 'Renda das famílias'], [/\bPending Home Sales\b/gi, 'Vendas pendentes de imóveis'], [/\bContinuing Jobless Claims\b/gi, 'Pedidos contínuos de auxílio-desemprego'], [/\bInflation Rate\b/gi, 'Inflação ao consumidor'], [/\b(?:Price Index|Growth Rate)\b/gi, ''], [/\b(?:Final|Fin)\b/g, 'final'], [/\b(?:yoy|y\/y|mom|m\/m|qoq|q\/q|anual|mensal|tri\/tri)\b/gi, ''], [/\bPCE\s*\(inflação Fed\)/gi, 'PCE'], [/\s*ao consumidor\s*\(CPI\)|\s*\(CPI\)/g, ' ao consumidor']]) s = s.replace(rx, r);
    return s.replace(/\s{2,}/g, ' ').trim() + per;
  }
  const TIPOS = [
    ['inflacao', /ipca|\bcpi\b|\bpce\b|infla|igp|\bppi\b/i, { acima: 'inflação mais alta que a esperada costuma pesar contra corte de juros', abaixo: 'inflação mais baixa que a esperada costuma dar mais espaço para os juros caírem' }],
    ['desemprego', /unemployment rate|desemprego(?!.*(pedid|aux))/i, { acima: 'desemprego maior que o esperado sugere economia mais fraca', abaixo: 'desemprego menor que o esperado sugere mercado de trabalho firme' }],
    ['pedidos', /jobless|aux[ií]lio|seguro-desemprego/i, { acima: 'mais pedidos que o esperado sugerem trabalho mais fraco', abaixo: 'menos pedidos que o esperado sugerem trabalho firme' }],
    ['atividade', /payroll|\bpib\b|\bgdp\b|varejo|retail|\bpmi\b|\bism\b|produ[çc][ãa]o|dur[áa]veis|durable|confian[çc]a|confidence|vendas|sales|housing/i, { acima: 'atividade mais forte que a esperada tende a tirar a pressa por corte de juros', abaixo: 'atividade mais fraca que a esperada reforça a conversa sobre desaceleração' }]
  ];
  const numero = (v) => { const m = String(v ?? '').replace(/\./g, (c, i, t) => (/,/.test(t) ? '' : c)).replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
  const valor = (v, e) => { const x = String(v).trim(), u = String(e.un || e.escala || ''); return (/^-?\d+\.\d+$/.test(x) ? x.replace('.', ',') : x) + (/\d$/.test(x) ? u : ''); };
  /** Indicadores que já saíram, com a comparação feita em conta. Diferença mínima é "praticamente em linha", não surpresa. */
  function surpresas(eventos, max = 4) {
    const out = [];
    for (const e of Array.isArray(eventos) ? eventos : []) {
      const a = numero(e?.atual), p = numero(e?.proj); if (a == null) continue;
      const nome = nomeDado(e.t, e.p), d = p == null ? null : a - p, folga = p == null ? 0 : Math.max(0.0101, Math.abs(p) * 0.02);
      const comp = d == null ? 'sem projeção publicada' : d === 0 ? 'em linha com a projeção' : Math.abs(d) <= folga ? 'praticamente em linha com a projeção' : d > 0 ? 'acima da projeção' : 'abaixo da projeção';
      const tipo = TIPOS.find((x) => x[1].test(nome + ' ' + (e.t || '')));
      const leitura = d == null || !tipo ? '' : /linha/.test(comp) ? 'sozinho, não muda o quadro' : tipo[2][d > 0 ? 'acima' : 'abaixo'];
      out.push({ dado: nome, pais: e.p === 'BR' ? 'Brasil' : e.p === 'US' ? 'Estados Unidos' : String(e.p || ''), hora: String(e.hora || ''), resultado: valor(e.atual, e), projecao: p == null ? '' : valor(e.proj, e), anterior: e.ant == null ? '' : valor(e.ant, e), comparacao: comp, leitura });
      if (out.length >= max) break;
    }
    return out;
  }
  /** Ligações entre ativos medidas agora. q(nome) → variação do dia em % ou null (fechado, atrasado ou sem dado). */
  function ligacoes(q, { max = 4, passado = false } = {}) {
    const mov = (x) => movimento(x, passado);
    const v = (k) => { try { const x = q(k); return fin(x) ? Number(x) : null; } catch { return null; } }, L = [], add = (peso, fato, leitura) => L.push({ peso, fato, leitura });
    const par = (nome, cod, acoes, corte) => {
      const m = v(cod); if (m == null || Math.abs(m) < corte) return;
      const a = acoes.map(([n, k]) => [n, v(k)]).filter((x) => x[1] != null); if (!a.length) return;
      const contra = a.filter((x) => Math.abs(x[1]) >= 0.2 && Math.sign(x[1]) !== Math.sign(m)), junto = a.filter((x) => Math.abs(x[1]) >= 0.2 && Math.sign(x[1]) === Math.sign(m));
      add(Math.abs(m) + (contra.length ? 2 : 0), `o ${nome} ${mov(m)}; ${a.map(([n, x]) => n + ' ' + mov(x)).join(' e ')}`, contra.length && !junto.length ? 'as ações do setor aqui andam na contramão' : junto.length && !contra.length ? 'o movimento chega às ações do setor aqui' : contra.length ? 'as ações do setor se dividem' : 'as ações do setor quase não reagem');
    };
    par('petróleo', 'BRENT', [['Petrobras', 'PETR4'], ['Prio', 'PRIO3']], 1); par('minério de ferro', 'MINERIO', [['Vale', 'VALE3'], ['CSN', 'CSNA3']], 0.8);
    const dol = v('USDBRL'), dxy = v('DXY'); if (dol != null && dxy != null && Math.max(Math.abs(dol), Math.abs(dxy)) >= 0.15 && Math.min(Math.abs(dol), Math.abs(dxy)) >= 0.05) add(1.6 + Math.abs(dol - dxy), `o dólar ${mov(dxy)} contra as principais moedas e ${mov(dol)} contra o real`, Math.sign(dol) !== Math.sign(dxy) ? (dol < 0 ? 'o real se sai melhor que as principais moedas hoje' : 'o real se sai pior que as principais moedas hoje') : 'o câmbio aqui acompanha o exterior');
    const ib = v('IBOV'), sp = v('SPX'); if (ib != null && sp != null && Math.max(Math.abs(ib), Math.abs(sp)) >= 0.2) add(1 + Math.abs(ib - sp), `o Ibovespa ${mov(ib)} e o S&P quinhentos ${mov(sp)}`, Math.sign(ib) !== Math.sign(sp) && Math.min(Math.abs(ib), Math.abs(sp)) >= 0.1 ? 'a bolsa brasileira se descola de Nova York' : Math.abs(ib - sp) >= 0.7 ? 'mesma direção, com ritmo bem diferente' : 'a bolsa brasileira acompanha Nova York');
    const bt = v('BTC'), nq = v('NASDAQ'); if (bt != null && nq != null && Math.abs(bt) >= 2) add(1 + Math.abs(bt) / 3, `o Bitcoin ${mov(bt)} e a Nasdaq ${mov(nq)}`, Math.abs(nq) < 0.1 ? 'o movimento é das criptomoedas, sem confirmação nas ações de tecnologia' : Math.sign(bt) === Math.sign(nq) ? (bt > 0 ? 'os dois lados mais arriscados sobem juntos' : 'os dois lados mais arriscados caem juntos') : 'criptomoedas e tecnologia andam em direções opostas');
    return L.sort((a, b) => b.peso - a.peso).slice(0, max).map(({ fato, leitura }) => ({ fato, leitura }));
  }

  /** Conserta o que soa mal no ouvido, venha da IA ou do roteiro do aparelho. */
  function limparFala(t) {
    return String(t || '').replace(/,?\s+o que (?:gerou|provocou|causou) /gi, '; no mesmo dia, houve ')
      .replace(/([ií]ndice d[óo]lar)\s*,\s*(?:ou\s+)?(?:o\s+)?(?:[ií]ndice d[óo]lar\s*)?(?:D\s?X\s?Y\s*)?,(?=\s)/gi, '$1').replace(/([ií]ndice d[óo]lar)\s*\(?\s*D\s?X\s?Y\b(?:\s*\))?/gi, '$1')
      .replace(/\b(S&P(?:\s+(?:500|quinhentos))?|Nasdaq|Dow Jones|Ibovespa)\s+à vista\b/gi, '$1').replace(/\bpetr[óo]leo Brent e (?:o )?petr[óo]leo W\s?T\s?I\b/gi, 'petróleo Brent e o W T I')
      .replace(/\b(?:no|do) acumulado (?:anual|do ano|em doze meses|em 12 meses)\b/gi, 'em doze meses').replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim();
  }
  const VAZIAS = [
    [/lateraliza[çc][ãa]o( e consolida[çc][ãa]o)?|ambiente de consolida[çc][ãa]o/i, 'troque "lateralização e consolidação" pelo que os preços mostram'],
    [/humor misto|sentimento misto|cen[áa]rio misto/i, 'troque "humor misto" por quem sobe e quem cai'],
    [/(aten[çc][ãa]o|cautela) redobrada|manter a cautela|mantendo a cautela|com cautela/i, 'tire o conselho genérico de cautela'],
    [/aus[êe]ncia de (novos )?gatilhos|novos gatilhos macroecon/i, 'tire "ausência de gatilhos"; diga o próximo evento com horário'],
    [/como (diz|dizia|ensina|lembra) [A-ZÁÉÍÓÚ]|lembrando que, como/i, 'tire a citação de autor'],
    [/pares emergentes|moedas emergentes/i, 'o índice dólar mede moedas fortes, não emergentes; diga "principais moedas"'],
    [/[íi]ndices? [^.]{0,25}[àa] vista no [úu]ltimo fechamento|[úu]ltima leitura oficial|avan[çc]o consolidado/i, 'tire a etiqueta técnica; diga "fechou em alta" ou "fechou em baixa"'],
    [/investidores (ponderam|avaliam|digerem)|busca por ajustes|cen[áa]rio que se confirmou/i, 'tire a frase sobre o que investidores pensam; os dados não mostram isso'],
    [/vale (notar|lembrar|ressaltar|destacar)/i, 'tire "vale notar"; diga direto']
  ];
  /* v1711: "impulsionado pelo apetite ao risco", "pesando sobre o setor": é causa, mesmo sem a palavra "porque". */
  const RX_CAUSA = '(?:impulsionad|puxad|pressionad|sustentad|embalad|favorecid|prejudicad|motivad|provocad)[oa]s? (?:por|pel[oa]s?)\\b|(?:pesando|pressionando|impulsionando|derrubando|puxando|favorecendo|prejudicando)\\b|(?:graças a|por conta d|em meio a|na esteira d|em reação a|refletindo|reflexo d|devido a|por causa d|em razão d)';
  const semAcento = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const COMUNS = new Set('sobre mercado mercados setor setores ativos ativo risco apetite nova york sessao exterior acoes bolsa bolsas brasil americana americano'.split(' '));
  /** A causa só vale se vier de uma notícia ou análise recebida: precisa ter uma palavra própria em comum com ela. */
  const temFonte = (trecho, fontes) => { const f = ' ' + semAcento(fontes).replace(/[^a-z0-9]+/g, ' ') + ' '; return semAcento(trecho).replace(/[^a-z0-9]+/g, ' ').split(' ').slice(1).some((x) => x.length > 4 && !COMUNS.has(x) && f.includes(' ' + x + ' ')); };
  /** Tira da frase a causa que os dados não mostram. O fato fica. */
  function cortarCausa(t, fontes) {
    const abre = (x) => x.replace(/^[\s,;]+/, '').replace(/^[a-zà-ú]/, (l) => l.toUpperCase());
    return String(t || '').split(/(?<=[.!?])\s+/).map((frase) => {
      // v1712: causa que ABRE a frase ("Em meio a esse movimento, ...") sai com a vírgula dela; antes ficava ". ," no meio do texto.
      const ini = new RegExp('^(?:' + RX_CAUSA + ')[^,.;:!?]*,\\s*', 'i').exec(frase); let f = ini && !temFonte(' ' + ini[0], fontes) ? abre(frase.slice(ini[0].length)) : frase;
      f = f.replace(new RegExp('(?<=\\S)(?<![,;:]?\\s(?:e|mas|que|se|é|está|segue|foi))(?:,|;)?\\s+(?:e\\s+)?(?:' + RX_CAUSA + ')[^,.;:!?]*(,\\s+onde\\b)?', 'gi'), (m, onde) => (temFonte(m, fontes) ? m : onde ? ', enquanto' : ''));
      f = f.replace(/^((?:O|A|Os|As) [^,]{2,30}), (?=(?:cai|sobe|recua|avança|opera|segue|fica)\b)/, '$1 ');
      return f.replace(/\s+([.,;])/g, '$1').replace(/,\s*([.;,])/g, '$1').replace(/\b(e|mas|que), /g, '$1 ');
    }).filter((f) => /[a-zà-ú]{3}/i.test(f)).join(' ');
  }
  const UNI = 'zero uma duas três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' '), DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta'];
  const ext = (n, masc) => { const u = (k) => (masc && k === 1 ? 'um' : masc && k === 2 ? 'dois' : UNI[k]); return n < 20 ? u(n) : DEZ[Math.floor(n / 10)] + (n % 10 ? ' e ' + u(n % 10) : ''); };
  /** "15:54" → "São quinze horas e cinquenta e quatro minutos". A IA inventava "quatro menos seis da tarde". */
  function horaFalada(h) { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); if (!m || +m[1] > 23 || +m[2] > 59) return ''; const H = +m[1], M = +m[2]; return (H === 1 ? 'É ' : 'São ') + ext(H) + (H === 1 || H === 0 ? ' hora' : ' horas') + (M ? ' e ' + ext(M, true) + (M === 1 ? ' minuto' : ' minutos') : ''); }
  const acertarHora = (t, h) => { const f = horaFalada(h); return f ? String(t || '').replace(/\b(?:agora\s+)?(?:s[ãa]o|é)\s+[^.!?,;]{2,70}?(?=,?\s+(?:em|no hor[áa]rio de) Bras[íi]lia)/i, f) : String(t || ''); };
  /* v1713: data, dado do dia e próximo pregão não dependem da memória da IA. */
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'], MESES = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
  const dataSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), semana = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay(), diaSP = (ms) => semana(dataSP(ms));
  const porExtenso = (iso) => DIAS[semana(iso)] + ', ' + (+iso.slice(8) === 1 ? 'primeiro' : ext(+iso.slice(8), true)) + ' de ' + MESES[+iso.slice(5, 7) - 1];
  /** "sessão desta terça-feira" numa quarta vira "desta quarta-feira". Só mexe em quem fala de hoje. */
  const acertarDia = (t, ms) => String(t || '').replace(/\b(d?n?est[ea]|hoje,|hoje é)\s+(segunda|terça|quarta|quinta|sexta|sábado|domingo)(-feira)?(?![a-zà-ú])/gi, (m, a) => { const d = DIAS[diaSP(ms)], masc = /sábado|domingo/.test(d); return (/est[ea]$/i.test(a) ? a.slice(0, -1) + (masc ? 'e' : 'a') : a) + ' ' + d; });
  /** Calendário de hoje em frases prontas. ctx = DiarioSessoes.context(ms). */
  function calendario(ctx, ms) {
    const hoje = dataSP(ms), am = dataSP(ms + 864e5), prox = String(ctx?.b3?.nextDate || ''), ok = /^\d{4}-\d{2}-\d{2}$/.test(prox) && prox > hoje, util = ![0, 6].includes(semana(am));
    let us = null; try { us = root.DiarioSessoes?.context(Date.parse(am + 'T15:30:00Z')).us; } catch {}
    const eua = us?.date === am && us.open ? (us.early ? ' Nova York terá sessão reduzida.' : ' Nova York terá sessão normal.') : ' Nova York também não terá sessão.';
    return { hoje: porExtenso(hoje), proximo: ok ? porExtenso(prox) : '', aviso: ok && prox > am && util ? 'Amanhã não tem pregão na B3; o próximo é ' + porExtenso(prox) + '.' + eua : '' };
  }
  const chaveDado = (n) => (/IPCA|PCE|PIB|payroll|desemprego|varejo|inflação|Copom|juros|bens duráveis|confiança/i.exec(String(n || '')) || [String(n || '').split(' ')[0]])[0].toLowerCase();
  const faltaDado = (t, surpresas) => { const x = String(t || '').toLowerCase().replace(/p\s+c\s+e/g, 'pce'); return (surpresas || []).length > 0 && !surpresas.some((s) => x.includes(chaveDado(s.dado))); };
  /** Põe antes da despedida o que não pode faltar: os dados do dia e o aviso de que a B3 não abre amanhã. */
  function completar(t, { surpresas = [], aviso = '' } = {}) {
    const f = String(t || '').trim().split(/(?<=[.!?])\s+/), mais = []; if (faltaDado(t, surpresas)) mais.push(...surpresas.slice(0, 2).map((s) => linhaSurpresa(s)));
    if (aviso && !/B3 (?:não abre|fecha|estará fechada|não tem pregão)|(?:sem|não tem|não haverá) pregão|próximo pregão/i.test(t)) mais.push(aviso);
    if (!mais.length) return String(t || ''); let i = f.length; while (i > 1 && /^(boa (noite|tarde)|bom |até |você ouviu|bons negócios)/i.test(f[i - 1])) i--;
    f.splice(i, 0, ...mais); return f.join(' ');
  }
  const SEGURO = /\b(porque|por causa d|devido a|em raz[ãa]o d|motivad[oa]s? por|provocad[oa]s? por|reflexo d|refletindo)\b/i;
  /** problemas: frases curtas em português, prontas para o pedido de reescrita. */
  function revisar(texto, { formato = 'boletim', fontes = '', surpresas = [], agora = null } = {}) {
    const t = String(texto || ''), fr = t.split(/(?<=[.!?])\s+/).filter(Boolean), pr = [], nums = (s) => (s.match(/por cento|vírgula(?![^.]{0,24}por cento)|\d+[.,]?\d*\s*%/gi) || []).length;
    const total = nums(t), lim = formato === 'programa' ? 15 : 10; if (total > lim) pr.push(`são ${total} números; fique com no máximo ${lim} e corte os menos importantes`);
    const cheias = fr.filter((f) => nums(f) > 2).length; if (cheias) pr.push(`${cheias} frase(s) com mais de dois números; divida e explique`);
    for (const [rx, m] of VAZIAS) if (rx.test(t)) pr.push(m);
    if (/\bC\s?P\s?I\b/.test(t) && fr.some((f) => /C\s?P\s?I/.test(f) && /brasil/i.test(f))) pr.push('a inflação do Brasil é IPCA ou IPCA quinze, nunca C P I');
    const causa = new RegExp('(?:' + RX_CAUSA + ')[^,.;:!?]*', 'gi');
    for (const f of fr) if ((SEGURO.test(f) || (f.match(causa) || []).some((x) => !temFonte(x, fontes))) && !/\b(pode|podem|tende|costuma|sugere|segundo|de acordo|não (se sabe|há)|sem confirma)/i.test(f)) { pr.push('há causa afirmada sem prova nos dados ("' + f.slice(0, 70) + '"); diga só o fato ou marque como possibilidade'); break; }
    if (faltaDado(t, surpresas)) pr.push('faltou o radar macro: conte ' + surpresas.slice(0, 2).map((s) => s.dado).join(' e ') + ', que saíram hoje');
    if (agora && acertarDia(t, agora) !== t) pr.push('o dia da semana está errado: hoje é ' + DIAS[diaSP(agora)]);
    return { ok: !pr.length, problemas: pr, numeros: total };
  }
  /** Linhas prontas para o roteiro feito no aparelho, quando a IA não responde. */
  const maiusc = (x) => x[0].toUpperCase() + x.slice(1);
  const linhaLigacao = (l) => l.fato.split('; ').map((x) => maiusc(x) + '.').join(' ') + ' ' + maiusc(l.leitura) + '.';
  const linhaSurpresa = (s) => `${s.pais === 'Brasil' ? 'No Brasil' : 'Nos Estados Unidos'}${s.hora ? ', às ' + s.hora : ''}, saiu ${s.dado}: ${s.resultado}, ${s.comparacao}${s.projecao && !/linha|sem proj/.test(s.comparacao) ? ' de ' + s.projecao : ''}.${s.leitura ? ' ' + s.leitura[0].toUpperCase() + s.leitura.slice(1) + '.' : ''}`;

  const REGRAS = 'REDAÇÃO PARA O OUVIDO (v1710, OBRIGATÓRIO): '
    + 'Você é jornalista, não leitor de cotações. Todo número precisa responder "e daí?" na mesma frase ou na seguinte; número sem consequência fica de fora. No máximo dois números por frase e dez no boletim inteiro (quinze no programa completo). Arredonde: "quase três e meio por cento" é melhor que "três vírgula quarenta e oito". '
    + 'Frases curtas, voz ativa, ordem direta. Fale "S&P quinhentos", "Nasdaq", "dólar" e "índice dólar", sem "à vista" e sem soletrar siglas à toa; explique a sigla uma vez ("o P C E, a inflação que o Federal Reserve acompanha"). '
    + 'QUATRO NATUREZAS, sempre distinguíveis para quem ouve: FATO (o preço ou a notícia), DADO (indicador com resultado e projeção; use a "comparacao" que veio pronta), LEITURA (só as que vieram em "ligacoes" e "surpresas", ditas como leitura: "a leitura é", "isso costuma", "por enquanto") e OPINIÃO (não dê). '
    + 'CAUSA: nunca diga por que um ativo se moveu se o motivo não estiver em "noticias" ou em "analisesSchwartz". Quando for relevante e não houver motivo, diga em poucas palavras que os dados não mostram a causa. "Impulsionado por", "pressionado por", "pesando sobre" e "em meio a" também são causa. Não generalize para o setor o que só uma ação mostra. '
    + 'PROIBIDO: "lateralização", "consolidação", "humor misto", "cautela redobrada", "ausência de gatilhos", "vale notar", citação de autor, lição de moral e conselho genérico. ';
  const BLOCOS = 'CINCO BLOCOS, EM FLUXO CONTÍNUO (não anuncie os nomes): '
    + '1) ABERTURA: hora e a história mais importante do momento em uma frase, escolhida por você entre o maior movimento, o dado mais relevante ou a notícia de maior peso. Depois, o sentimento predominante, dito com quem sobe e quem cai. '
    + '2) BRASIL E EXTERIOR: Ibovespa, dólar e Nova York contados pela relação entre eles (use "ligacoes"). Não liste os três índices americanos com número; cite um e resuma os outros. '
    + '3) RADAR MACRO: os indicadores que saíram, com o que era esperado, o que veio e o que isso costuma significar para juros e bolsa (use "surpresas"). Se veio em linha, diga que sozinho não muda o quadro. '
    + '4) DESTAQUES: no máximo dois, entre empresas, commodities, cripto e notícias, cada um com o efeito já visível em outro ativo. '
    + '5) FECHAMENTO: o que acompanhar a seguir, com horário, e o que confirmaria ou desmentiria a leitura do dia. Termine com uma despedida curta. ';
  root.DiarioRadioEditorial = Object.freeze({ version: 1710, nomeDado, surpresas, ligacoes, limparFala, acertarDia, calendario, completar, cortarCausa, horaFalada, acertarHora, revisar, linhaLigacao, linhaSurpresa, REGRAS, BLOCOS });
})(typeof window !== 'undefined' ? window : globalThis);
