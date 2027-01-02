/* v1838 — A Áurea responde sobre os trades do dono e confere o risco antes da entrada.
 * Tudo é calculado no aparelho: nenhum trade vai para a IA, para o servidor ou para cache.
 * Duas regras: (1) diferença entre grupos só vira conclusão com 20 operações e t ≥ 2 (t ≥ 3 quando muitos grupos são
 * comparados de uma vez); antes disso a resposta diz que é amostra pequena. (2) a checagem de risco compara a entrada com o
 * plano gravado no app; ela nunca diz se o trade vai dar certo. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioMeusTrades = api; })(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const MIN = 20, SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const PONTO = { WIN: 0.2, IND: 1, WDO: 10, DOL: 50, BIT: 0.01 }, LOTE_ACAO = 1;
  const nrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const soma = (a) => a.reduce((s, x) => s + x, 0), media = (a) => (a.length ? soma(a) / a.length : null);
  const din = (v) => (v < 0 ? '-' : '') + 'R$\u00a0' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cin = (v) => (Math.abs(v) < 0.005 ? 'R$ 0,00' : (v > 0 ? '+' : '') + din(v)), num = (v, c = 2) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: c });
  const pct = (v) => Math.round(v * 100) + '%', ops = (n) => n + (n === 1 ? ' operação' : ' operações');
  const dBr = (d) => String(d).slice(0, 10).split('-').reverse().join('/');
  const somaDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

  /* ---------- entender a pergunta ---------- */
  /** "130.500" é milhar; "41.80" é decimal; com vírgula, o ponto é milhar. */
  function numero(t) {
    const s = String(t).trim();
    if (s.includes(',')) return +s.replace(/\./g, '').replace(',', '.');
    return /^\d{1,3}(\.\d{3})+$/.test(s) ? +s.replace(/\./g, '') : +s;
  }
  const NUM = '(\\d[\\d.]*(?:,\\d+)?)';
  function ativoDe(q) {
    const U = String(q || '').toUpperCase(), n = nrm(q);
    const f = U.match(/\b(WIN|WDO|IND|DOL|BIT)(?:FUT|[FGHJKMNQUVXZ]\d{1,2})?\b/); if (f && (f[1] !== 'IND' || /\bIND[A-Z]?\d|INDFUT/.test(U))) return f[1];
    if (/\bmini[- ]?indice\b/.test(n)) return 'WIN'; if (/\bmini[- ]?dolar\b/.test(n)) return 'WDO';
    const a = U.match(/\b([A-Z]{4}\d{1,2}|[A-Z]{5}\d{2,4}(?:W\d)?)\b/); return a ? a[1] : null;
  }
  function periodo(n, hoje) {
    const ano = +hoje.slice(0, 4), mes = +hoje.slice(5, 7), dd = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate(), P = (x) => String(x).padStart(2, '0');
    const doMes = (a, m, nome) => ({ de: `${a}-${P(m)}-01`, ate: `${a}-${P(m)}-${dd(a, m)}`, nome });
    if (/\bhoje\b/.test(n)) return { de: hoje, ate: hoje, nome: 'hoje' };
    if (/\bontem\b/.test(n)) { const o = somaDias(hoje, -1); return { de: o, ate: o, nome: 'ontem' }; }
    const seg = somaDias(hoje, -((new Date(hoje + 'T12:00:00Z').getUTCDay() + 6) % 7));
    if (/\bsemana passada\b/.test(n)) return { de: somaDias(seg, -7), ate: somaDias(seg, -1), nome: 'na semana passada' };
    if (/\b(esta|essa|nesta|nessa|dessa|desta) semana\b/.test(n)) return { de: seg, ate: hoje, nome: 'nesta semana' };
    if (/\bmes passado\b/.test(n)) return mes === 1 ? doMes(ano - 1, 12, 'no mês passado') : doMes(ano, mes - 1, 'no mês passado');
    if (/\b(este|esse|neste|nesse|desse|deste) mes\b/.test(n)) return { de: hoje.slice(0, 8) + '01', ate: hoje, nome: 'neste mês' };
    if (/\bano passado\b/.test(n)) return { de: `${ano - 1}-01-01`, ate: `${ano - 1}-12-31`, nome: 'no ano passado' };
    if (/\b(este|esse|neste|nesse|desse|deste) ano\b/.test(n)) return { de: `${ano}-01-01`, ate: hoje, nome: 'neste ano' };
    const u = n.match(/\bultim[oa]s (\d{1,3}) (dias|semanas|meses)\b/); if (u) { const k = +u[1] * (u[2] === 'dias' ? 1 : u[2] === 'semanas' ? 7 : 30); return { de: somaDias(hoje, 1 - k), ate: hoje, nome: `nos últimos ${u[1]} ${u[2]}` }; }
    const i = MESES.findIndex((m) => new RegExp('\\b(em|de|no mes de) ' + m + '\\b').test(n)); if (i >= 0) { const a = n.match(/\b(20\d\d)\b/), y = a ? +a[1] : i + 1 > mes ? ano - 1 : ano; return doMes(y, i + 1, `em ${MESES[i] === 'marco' ? 'março' : MESES[i]} de ${y}`); }
    return null;
  }
  const RE_EU = /\b(eu|meus?|minhas?|meu|minha|me (custou|custa|da|deu|dao|faz|fez)|perco|ganho|perdi|ganhei|opero|operei|estou (perdendo|ganhando)|tirei|afastei|respeitei|respeito)\b/;
  const RE_ALHEIO = /\b(carteira|dividendos?|salario|imposto|darf|tese|acoes que tenho|livros?|biblioteca)\b/;
  const TEMAS = [
    ['stop', /\bstops?\b/], ['hora', /\b(que horas?|qual hora|horarios?|hora do dia|de manha|a tarde)\b/], ['dia', /\b(dias? da semana|qual dia|que dia|segunda-feira|sexta-feira)\b/],
    ['setup', /\b(setups?|estrategias?|operacional)\b/], ['erro', /\b(erros?|errando|errei)\b/], ['ativo', /\b(ativos?|papel|papeis|contratos?)\b/], ['lado', /\b(comprad[oa]|vendid[oa]|compra ou (na )?venda|comprando ou vendendo|lado)\b/],
    ['seguida', /\b(depois d[eo] (um |uma )?(stop|perda|loss)|revanche|em seguida|logo depois)\b/], ['ritmo', /\b(quant[oa]s (trades|operacoes) por dia|opero demais|overtrading|muitos trades)\b/],
    ['geral', /\b(trades?|operacoes|resultado|desempenho|taxa de acerto|acerto medio|onde (eu )?(perco|ganho|estou perdendo)|(perco|perdi|ganho) dinheiro|quanto (eu )?(ganhei|perdi))\b/],
  ];
  const RE_RISCO = /\b(cabe no (meu )?(plano|risco)|dentro do (meu )?(plano|risco)|fora do (meu )?plano|confer\w* (o )?risco|chec\w* (o |de )?risco|posso (entrar|operar|comprar|vender|fazer)|vou (entrar|comprar|vender)|quero (entrar|comprar|vender)|risco (desta|dessa|da) (entrada|operacao))\b/;
  function plano(q) {
    const t = ' ' + String(q || '').replace(/R\$\s*/gi, '').replace(/\s+/g, ' ') + ' ', n = nrm(t), at = ativoDe(q);
    const pega = (re) => { const m = n.match(re); return m ? numero(m[1].replace(/[.,]+$/, '')) : null; };
    const pts = pega(new RegExp(`stop\\w*(?: loss)?(?: de| em| a| com| curto de)*:? ${NUM} ?(?:pontos?|pts?)\\b`));
    const lado = /\b(vender|venda|vendid\w+|vendo|short)\b/.test(n) ? 'V' : /\b(comprar|compra|comprad\w+|compro|long)\b/.test(n) ? 'C' : null;
    // o que sobra de número, tirando stop, alvo, quantidade e o código do ativo, é a entrada
    const resto = n.replace(new RegExp(`(?:stop|alvo)\\w*(?: loss)?(?: de| em| no| na| a| nos| com| curto)*:? ${NUM}(?: ?(?:pontos?|pts?)\\b)?`, 'g'), ' ').replace(new RegExp(`${NUM} ?(?:contratos?|acoes|minis?|opcoes|lotes?|minutos?|trades?)\\b`, 'g'), ' ').replace(/\b[a-z]{3,5}\d{1,4}(?:w\d)?\b|\b[a-z]{3}[a-z]\d{2}\b/g, ' ');
    const me = resto.match(new RegExp(`(?:^|\\s)${NUM}`)), entrada = me ? numero(me[1].replace(/[.,]+$/, '')) : null;
    return { at, lado, entrada, pontos: pts, stop: pts == null ? pega(new RegExp(`stop\\w*(?: loss)?(?: de| em| no| na| a| nos)*:? ${NUM}`)) : null, alvo: pega(new RegExp(`alvo(?: de| em| no| na)*:? ${NUM}(?! ?(?:pontos?|pts))`)), qtd: pega(new RegExp(`${NUM} ?(?:contratos?|acoes|minis?|opcoes)\\b`)) };
  }
  /* v1841: o plano por contrato, escrito em português ("meu plano: R$ 150 por contrato no dia, 3 entradas, 4 contratos…"). */
  const EX_PLANO = 'Meu plano: R$ 150 de perda por contrato no dia, no máximo 3 entradas, 4 contratos, 2 com stop largo, stop largo acima de 300 pontos no WIN e 10 pontos no WDO, sem aumentar com o trade aberto';
  function lerPlano(q) {
    const n = nrm(q).replace(/r\$\s*/g, ''); if (!/\bmeu plano\b/.test(n)) return null; const o = {}, v = (m) => (m ? numero(m[1].replace(/[.,]+$/, '')) : null), poe = (k, x) => { if (x != null && x > 0) o[k] = x; };
    poe('pctr', v(n.match(new RegExp(`${NUM}(?: reais)?(?: de)?(?: perda| stop| loss| prejuizo)?(?: no dia| diari[ao]| por dia)? por contrato`))));
    poe('maxTr', v(n.match(/(?:\d+ ?(?:-|a|ou) ?)?(\d+) ?(?:entradas|trades|operacoes)\b/)));
    const so = (a) => { const w = n.match(new RegExp(`${NUM} ?pontos? (?:no|do|para o) (?:mini ?)?(?:${a})`)); return v(w); }, largo = /stop largo[^.;]{0,30}?(?:acima|mais|maior|a partir)/.test(n);
    if (largo) { poe('slWIN', so('win|indice')); poe('slWDO', so('wdo|dolar')); if (!o.slWIN && !o.slWDO) poe('slWIN', v(n.match(new RegExp(`stop largo[^.;]{0,30}?(?:acima|mais|maior|a partir)(?: de| que| do que)* ${NUM} ?pontos?`)))); }
    const RQ = new RegExp(`${NUM}(?: ?contratos?)?,? (?:com|quando|se|em dia de|nos dias de)(?: o)? stop(?: esta| estiver| for)? largo`), qs = n.match(RQ); poe('qs', v(qs));
    poe('qn', v((qs ? n.replace(qs[0], ' ') : n).match(new RegExp(`${NUM} ?contratos?\\b`))));
    if (/\b(sem|nao) (aumentar|aumento)\b/.test(n)) o.semAum = 1;
    return Object.keys(o).length ? o : null;
  }
  const frasesPlano = (p) => [p.pctr && `Perda do dia: até ${din(p.pctr)} por contrato.`, p.maxTr && `No máximo ${num(p.maxTr)} entradas no dia.`, p.qn && `${num(p.qn)} ${p.qn === 1 ? 'contrato' : 'contratos'} no dia normal.`, p.qs && `${num(p.qs)} ${p.qs === 1 ? 'contrato' : 'contratos'} com stop largo.`, p.slWIN && `No WIN, stop largo é acima de ${num(p.slWIN)} pontos.`, p.slWDO && `No WDO, stop largo é acima de ${num(p.slWDO)} pontos.`, p.semAum && 'Não aumentar contratos com o trade aberto.'].filter(Boolean);
  const faltaPlano = (p) => [!p.pctr && 'a perda do dia por contrato', !p.qn && 'quantos contratos no dia normal', p.qs && !p.slWIN && !p.slWDO && 'a partir de quantos pontos o stop é largo', (p.slWIN || p.slWDO) && !p.qs && 'quantos contratos com stop largo'].filter(Boolean);
  function responderPlano(it, F) {
    const dep = it.grava ? F.gravarPlano(it.grava) || [] : [], p = F.meuPlano(), L = frasesPlano(p), falta = faltaPlano(p), ex = ['Edite também em Rotina › Ferramentas, no cartão Mentor, em Regras da trava.'];
    if (!L.length) return RESP('Seu plano', 'alta', 'Você ainda não gravou o seu plano.', 'Escreva aqui, com os seus números: "' + EX_PLANO + '".', { explicacao: ex });
    return RESP('Seu plano', 'alta', it.grava ? (dep.length === Object.keys(it.grava).length ? 'O dia está travado: a mudança afrouxa o plano e só vale amanhã.' : 'Plano gravado. Confira se entendi certo:') : 'O seu plano gravado:', it.grava && dep.length && dep.length < Object.keys(it.grava).length ? 'O que afrouxa o plano só vale amanhã, porque o dia está travado.' : 'A checagem de risco usa estas regras no WIN e no WDO.', { fatos: L, o_que_observar: falta.length ? ['Falta dizer ' + falta.join(' e ') + '.'] : [], explicacao: ex });
  }
  /** null = a pergunta não é sobre os trades do dono; segue o caminho normal da Áurea. */
  function interpretar(q, hoje) {
    const n = nrm(q); if (n.length < 5 || n.length > 400 || /https?:/.test(n) || /^\s*@|\[/.test(n)) return null; // com dado colado (@trade, @hoje), a conversa segue com a Áurea
    /* v1843: a semana inteira e a opção aberta têm leitura própria */
    if (/\bminha(s)? semana\b|\b(revis\w+|resum\w+) (d?[ae] )?(minha )?semana\b|\bsemana de trades?\b/.test(n) && !/\b(planej\w+|organiz\w+|mercado|ibovespa|agenda)\b/.test(n)) return { tipo: 'semana', passada: /\b(passada|anterior|retrasada)\b/.test(n) };
    if (/\b(opc(ao|oes)|call|put|calls|puts|trava|estrutura)\b|\b[a-z]{5}\d{2,3}(w\d)?\b/.test(n) && /\babert[ao]s?\b|\bminhas? (opc|call|put|trava|estrutura)|\bminhas? [a-z]{5}\d/.test(n) && !/\b(perdi|ganhei|ganho|perco|encerr\w+|fech\w+|diferenca|o que e|interesse)\b/.test(n) && (RE_EU.test(n) || /\babert/.test(n)) && !/\bopc(ao|oes) aberta?s? (d[aeo]|n[ao]) (b3|mercado|petr|vale)/.test(n)) return { tipo: 'opcao', cod: (String(q).toUpperCase().match(/\b[A-Z]{5}\d{2,3}(?:W\d)?\b/) || [])[0] || null, at: (String(q).toUpperCase().match(/\b[A-Z]{4}(?:3|4|5|6|11)\b/) || [])[0] || null };
    const g = lerPlano(q), p = plano(q);
    if (g && p.stop == null && p.pontos == null && !RE_RISCO.test(n)) return { tipo: 'plano', grava: g };
    if (/^(qual( e)?( o)? |mostr\w+( o)? |ver( o)? |como (esta|ficou)( o)? |o )?meu plano\b( gravado| de risco| por contrato)?[ ?.!]*$/.test(n)) return { tipo: 'plano' };
    if (RE_RISCO.test(n) || (p.stop ?? p.pontos) != null && p.entrada != null && p.qtd != null) {
      if (/\bposso operar\b/.test(n) && p.entrada == null && p.stop == null) return { tipo: 'risco', plano: p, soDia: true };
      if (p.stop != null || p.pontos != null || /\b((no|do) (meu )?(plano|risco)|(confer|chec)\w* (o |de )?risco|risco (desta|dessa|da) (entrada|operacao))\b/.test(n)) return { tipo: 'risco', plano: p };
      return null; // "posso comprar PETR4?" é pergunta de análise, não de risco
    }
    if (!RE_EU.test(n) || RE_ALHEIO.test(n) || /\bultimo trade\b/.test(n)) return null;
    const seguida = TEMAS[7][1].test(n) ? 'seguida' : null, tema = seguida || (TEMAS.find(([, re]) => re.test(n)) || [])[0]; if (!tema) return null;
    if (tema === 'stop' && !/\b(cust\w+|tir\w+|afast\w+|respeit\w+|fur\w+|mex\w+|sem stop|perdi|perco|quant[oa]s)\b/.test(n)) return null;
    if (['ativo', 'setup', 'geral'].includes(tema) && !/\b(perco|ganho|perdi|ganhei|perdendo|ganhando|da|deu|dao|melhor(es)?|pior(es)?|trades?|operacoes|resultado|desempenho|acerto|custa|custou|funciona\w*|rende\w*)\b/.test(n)) return null;
    const at = ativoDe(q), mod = /\bday ?trade\b/.test(n) ? 'D' : /\bswing\b/.test(n) ? 'S' : /\bopcoes\b/.test(n) ? 'O' : /\b(forex|exness)\b/.test(n) ? 'F' : null;
    return { tipo: 'trades', tema, at, mod, per: periodo(n, hoje || new Date().toISOString().slice(0, 10)) };
  }

  /* ---------- contas ---------- */
  function grupo(k, L) {
    const v = L.map((x) => x.pl), m = media(v), dp = v.length > 1 ? Math.sqrt(soma(v.map((x) => (x - m) ** 2)) / (v.length - 1)) : 0;
    return { k, n: v.length, total: soma(v), media: m, acerto: v.filter((x) => x > 0).length / v.length, t: v.length > 1 && dp > 0 ? m / (dp / Math.sqrt(v.length)) : 0 };
  }
  function agrupar(L, chave) { const M = new Map(); for (const x of L) { const k = chave(x); if (k == null || k === '') continue; M.has(k) ? M.get(k).push(x) : M.set(k, [x]); } return [...M].map(([k, l]) => grupo(k, l)); }
  const firme = (g, quantos) => g.n >= MIN && Math.abs(g.t) >= (quantos > 3 ? 3 : 2);
  const linha = (g) => `${g.k}: ${cin(g.total)} em ${ops(g.n)}, acerto de ${pct(g.acerto)}, média de ${cin(g.media)}`;

  /** Comparação entre grupos (hora, dia, setup, ativo, lado, erro). */
  function comparar(L, chave, r) {
    const G = agrupar(L, chave).sort((a, b) => a.total - b.total); if (!G.length) return null;
    const pior = G[0], melhor = G.at(-1), neg = pior.total < 0, quer = r.quer;
    const foco = quer === 'ganho' ? melhor : quer === 'perda' ? pior : neg ? pior : melhor, dir = [];
    if (foco === pior && !neg) dir.push(`Nenhum ${r.nome} está no prejuízo. O mais fraco é ${linha(pior)}.`);
    else if (foco === melhor && melhor.total <= 0) dir.push(`Nenhum ${r.nome} está no lucro. O menos ruim é ${linha(melhor)}.`);
    else dir.push(`${foco === pior ? r.perde : r.ganha} ${linha(foco)}.`);
    if (G.length > 1) { const o = foco === pior ? melhor : pior; dir.push(`Na outra ponta, ${linha(o)}.`); }
    const ok = firme(foco, G.length);
    return { G, foco, firme: ok, direta: dir.join('\n'), leitura: ok
      ? `Com ${ops(foco.n)}, a diferença é grande demais para ser só sorte. Vale agir sobre ela.`
      : foco.n < MIN ? `Amostra pequena: ${foco.n === 1 ? 'é só 1 operação' : 'são ' + ops(foco.n)} neste grupo, e o app só trata como padrão a partir de ${MIN}. Por enquanto é pista, não regra.`
        : `São ${ops(foco.n)}, mas os resultados variam muito de uma para outra. Ainda pode ser sorte ou azar.` };
  }
  const RESP = (titulo, conf, direta, resumo, extra = {}) => ({ titulo, confianca: conf, resposta_direta: direta, resumo, explicacao: [], fatos: [], o_que_observar: [], lacunas: [], ...extra, meus_trades_v1838: 1 });
  const minutos = (a, b) => (Date.parse(String(b).slice(0, 16) + ':00Z') - Date.parse(String(a).slice(0, 16) + ':00Z')) / 6e4;

  /** L: [{dt, dtx, at, tipo, side, setup, err, pl (reais, com custos), risco}]. fiscal: registros do fiscal do stop, na mesma ordem. */
  function responderTrades(it, L0, F) {
    const filtro = (x) => (!it.per || (x.d >= it.per.de && x.d <= it.per.ate)) && (!it.at || x.at === it.at || x.ativo === it.at) && (!it.mod || x.tipo === it.mod);
    const L = L0.filter(filtro), onde = [it.at, it.mod && { D: 'day trade', S: 'swing trade', O: 'opções', F: 'Forex' }[it.mod]].filter(Boolean).join(', '), quando = it.per ? it.per.nome : 'em todo o diário';
    const rodape = L.length ? [`Conta feita no aparelho com ${ops(L.length)} ${L.length === 1 ? 'encerrada' : 'encerradas'} ${quando}${onde ? ' (' + onde + ')' : ''}, de ${dBr(L.reduce((a, x) => (x.d < a ? x.d : a), '9999'))} a ${dBr(L.reduce((a, x) => (x.d > a ? x.d : a), '0'))}, já com os custos registrados. Nenhum trade foi enviado para a IA.`] : [];
    if (!L.length) return RESP('Seus trades', 'alta', `Não há operação encerrada ${quando}${onde ? ' em ' + onde : ''}.`, L0.length ? `O diário tem ${ops(L0.length)} no total. Troque o período ou o ativo da pergunta.` : 'O diário ainda não tem operação encerrada. Importe o Histórico de Ordens do Profit ou registre uma operação.');
    const conf = (ok, n) => (ok ? 'alta' : n >= MIN ? 'média' : 'baixa'), faz = (tit, c, obs) => RESP(tit, conf(c.firme, c.foco.n), c.direta, c.leitura, { fatos: c.G.slice().sort((a, b) => b.total - a.total).slice(0, 12).map(linha), o_que_observar: obs && c.firme ? [obs] : [], explicacao: rodape });
    if (it.tema === 'stop') {
      const f = F.filter(filtro).map((x) => root.DiarioFiscalStop.ler(x.reg)).filter(Boolean), r = root.DiarioFiscalStop.resumo(f);
      const direta = r.sabidos ? (r.dif < 0 ? `Não respeitar o stop custou ${din(-r.dif)} ${quando}.` : `Não respeitar o stop não custou dinheiro ${quando}: o resultado ficou ${din(r.dif)} acima do combinado.`) : r.ruins ? `O stop foi mexido em ${ops(r.ruins)} ${quando}, mas não dá para saber quanto custou.` : r.sem === r.n ? `Não dá para medir: nenhuma operação ${quando} tem stop registrado na entrada.` : `Você respeitou o stop em todas as operações com stop registrado${it.per ? ' ' + quando : ''}.`;
      return RESP('Seu stop', r.sem > r.n / 2 ? 'baixa' : r.n >= MIN ? 'alta' : 'média', direta, root.DiarioFiscalStop.frase(r, din), {
        fatos: [`${r.ruins} de ${ops(r.n)} com stop afastado, retirado ou perda maior que ele.`, r.sabidos ? `Como você fechou: ${cin(r.real)}. Se o stop valesse: ${cin(r.se)}.` : null, r.pior && r.pior.dif < 0 ? `A mais cara: ${r.pior.at} em ${dBr(r.pior.d)}, ${din(-r.pior.dif)} além do combinado.` : null, r.sem ? `${ops(r.sem)} sem stop registrado.` : null].filter(Boolean),
        explicacao: rodape, o_que_observar: r.sem ? ['Registre o stop já na entrada: sem ele, o app não consegue medir o que passou do combinado.'] : [] });
    }
    if (it.tema === 'hora') {
      const H = L.filter((x) => x.tipo !== 'S' && /T\d\d:\d\d/.test(x.dt || '')); if (!H.length) return RESP('Seu melhor e seu pior horário', 'baixa', 'As operações deste período não têm hora registrada.', 'Sem a hora da entrada, não há como comparar.', { explicacao: rodape });
      const c = comparar(H, (x) => 'das ' + x.dt.slice(11, 13) + 'h às ' + String((+x.dt.slice(11, 13) + 1) % 24).padStart(2, '0') + 'h', { nome: 'horário', perde: 'Você mais perde', ganha: 'Você mais ganha', quer: it.quer });
      return faz('Seus horários', c, c.foco.total < 0 ? 'Um teste simples: fique fora desse horário por 20 pregões e compare.' : 'Concentre as entradas no horário que paga e veja se o resultado se mantém.');
    }
    if (it.tema === 'dia') return faz('Seus dias da semana', comparar(L, (x) => SEM[new Date(x.d + 'T12:00:00Z').getUTCDay()], { nome: 'dia da semana', perde: 'Seu pior dia é', ganha: 'Seu melhor dia é', quer: it.quer }));
    if (it.tema === 'setup') {
      const C = L.filter((x) => x.setup), c = comparar(C, (x) => x.setup, { nome: 'setup', perde: 'O setup que mais custa é', ganha: 'O setup que mais paga é', quer: it.quer || 'ganho' });
      if (!c) return RESP('Seus setups', 'baixa', 'Nenhuma operação deste período tem o setup marcado.', 'Marque o setup ao registrar: é o que permite saber qual deles paga.', { explicacao: rodape });
      const r = faz('Seus setups', c); if (C.length < L.length) r.explicacao.push(`${ops(L.length - C.length)} sem setup marcado ${L.length - C.length === 1 ? 'ficou' : 'ficaram'} de fora.`); return r;
    }
    if (it.tema === 'ativo') return faz('Seus ativos', comparar(L, (x) => x.at, { nome: 'ativo', perde: 'O ativo que mais custa é', ganha: 'O ativo que mais paga é', quer: it.quer }));
    if (it.tema === 'lado') return faz('Compra e venda', comparar(L, (x) => (x.side === 'V' ? 'na venda' : 'na compra'), { nome: 'lado', perde: 'Você perde mais', ganha: 'Você ganha mais', quer: it.quer }));
    if (it.tema === 'erro') {
      const E = L.filter((x) => x.err && x.err !== 'Nenhum'); if (!E.length) return RESP('Seus erros', 'baixa', `Nenhum erro marcado ${quando}.`, 'O app só enxerga erro que você marca ao fechar a operação.', { explicacao: rodape });
      const c = comparar(E, (x) => x.err, { nome: 'erro', perde: 'O erro que mais custa é', ganha: 'O erro menos caro é', quer: 'perda' }), s = L.filter((x) => !x.err || x.err === 'Nenhum'), r = faz('Seus erros', c);
      r.fatos.push(`Com erro marcado: ${cin(soma(E.map((x) => x.pl)))} em ${ops(E.length)}. Sem erro: ${cin(soma(s.map((x) => x.pl)))} em ${ops(s.length)}.`); return r;
    }
    if (it.tema === 'seguida') {
      const ruins = L.filter((x) => x.pl < 0 && x.dtx), dep = L.filter((x) => x.dt && ruins.some((p) => { if (p === x) return false; const m = minutos(p.dtx, x.dt); return m >= 0 && m <= 15; })), o = L.filter((x) => !dep.includes(x));
      if (!dep.length) return RESP('Depois de um stop', L.length >= MIN ? 'alta' : 'baixa', `Você não abriu operação nos 15 minutos depois de uma perda ${quando}.`, 'Esperar depois do stop é o que o seu plano pede.', { explicacao: rodape });
      const a = grupo('até 15 minutos depois de uma perda', dep), b = o.length ? grupo('nas outras', o) : null;
      return RESP('Depois de um stop', conf(firme(a, 2), a.n), `Nas operações abertas ${linha(a)}.${b ? `\nNas outras, ${linha(b).replace('nas outras: ', '')}.` : ''}`, a.n < MIN ? `Amostra pequena: ${ops(a.n)}. É pista, não regra.` : b && a.media < b.media ? 'Entrar logo depois do stop rende menos do que esperar.' : 'Até aqui, entrar logo depois do stop não piorou o resultado.', { explicacao: rodape });
    }
    if (it.tema === 'ritmo') {
      const D = agrupar(L, (x) => x.d), m = new Map(D.map((g) => [g.k, g.n])), c = comparar(L, (x) => (m.get(x.d) <= 3 ? 'dias com até 3 operações' : 'dias com 4 operações ou mais'), { nome: 'tipo de dia', perde: 'Você mais perde em', ganha: 'Você mais ganha em', quer: it.quer }), r = faz('Seu ritmo', c);
      r.fatos.push(`Média de ${num(L.length / D.length, 1)} operações por dia operado, em ${D.length} ${D.length === 1 ? 'dia' : 'dias'}.`); return r;
    }
    const g = grupo('total', L), G = L.filter((x) => x.pl > 0).map((x) => x.pl), P = L.filter((x) => x.pl < 0).map((x) => x.pl), gm = media(G), pm = media(P), rz = gm && pm ? gm / -pm : null, corte = rz ? 1 / (1 + rz) : null, ok = firme(g, 1);
    const fatos = [gm ? `Ganho médio de ${din(gm)}.` : null, pm ? `Perda média de ${din(-pm)}.` : null, rz ? `O ganho médio é ${num(rz)} vezes a perda média. Com essa relação, o acerto precisa passar de ${pct(corte)}; o seu está em ${pct(g.acerto)}.` : null];
    for (const [f, tt] of [[(x) => (x.tipo !== 'S' && /T\d\d:/.test(x.dt || '') ? x.dt.slice(11, 13) + 'h' : null), 'Horário'], [(x) => x.at, 'Ativo'], [(x) => x.setup || null, 'Setup']]) { const Z = agrupar(L, f).sort((a, b) => a.total - b.total); if (Z.length > 1 && Z[0].total < 0) fatos.push(`${tt} que mais custa: ${linha(Z[0])}.`); }
    return RESP('Seus trades', conf(ok, L.length), `${Math.abs(g.total) < 0.005 ? 'Você ficou no zero a zero:' : g.total > 0 ? 'Você ganhou' : 'Você perdeu'} ${din(Math.abs(g.total))} ${quando}${onde ? ' em ' + onde : ''}, com ${ops(g.n)} e acerto de ${pct(g.acerto)}.`, L.length < MIN ? `Amostra pequena: ${ops(L.length)}. O resultado existe, mas ainda não diz se o método funciona.` : ok ? (g.total > 0 ? 'Resultado consistente para o tamanho da amostra.' : 'A perda é consistente: não é só uma fase ruim. Reveja o método antes de aumentar a mão.') : 'Ainda não dá para separar método de sorte neste resultado.', { fatos: fatos.filter(Boolean), explicacao: rodape });
  }

  /** R: {cap, pct, risco, lim, perda, aberto, semStop, ntr, nd, motivos[], pausaMin, noticia:{t,min}|null, agendaOk, brl}. */
  function responderRisco(it, R) {
    const p = it.plano, dia = [], fora = [], ok = [], sem = [];
    for (const m of R.motivos || []) fora.push('O seu plano manda parar hoje: ' + m + '.');
    if (R.pausaMin > 0) fora.push(`Você está na pausa depois do stop. ${R.pausaMin === 1 ? 'Falta 1 minuto' : 'Faltam ' + R.pausaMin + ' minutos'}.`);
    if (R.semStop) fora.push(`Há ${R.semStop === 1 ? 'uma posição aberta' : R.semStop + ' posições abertas'} sem stop registrado.`);
    if (!(R.motivos || []).some((m) => /trades no dia/.test(m))) ok.push(`Entradas do dia: esta seria a ${R.ntr + 1}ª de ${R.nd}.`);
    /* v1841: com o plano por contrato gravado, ele vale para WIN e WDO no lugar do risco por porcentagem do capital. */
    const K = R.plano || {}, mini = p.at === 'WIN' || p.at === 'WDO', porC = mini && K.pctr > 0;
    if (porC) R = { ...R, risco: 0, lim: R.limDono ? R.lim : 0 };
    const livre = R.lim > 0 ? R.lim - R.perda - R.aberto : null;
    if (R.noticia) fora.push(`Notícia forte ${R.noticia.min >= 0 ? 'em ' + Math.round(R.noticia.min) + ' minutos' : 'há ' + Math.round(-R.noticia.min) + ' minutos'}: ${R.noticia.t}.`); else if (R.agendaOk) ok.push('Sem notícia forte do Brasil ou dos EUA na próxima meia hora.'); else sem.push('A agenda ainda não carregou: confira se há notícia forte por perto.');
    const fim = (direta, resumo, conf = 'alta', obs = []) => RESP('Checagem de risco' + (p.at ? ' · ' + p.at : ''), conf, direta, resumo, { fatos: fora.concat(ok), o_que_observar: sem.concat(obs), explicacao: ['A checagem compara a entrada com o seu plano. Ela não diz se o trade vai dar certo.', 'Conta feita no aparelho; nada foi enviado para a IA.'], risco_v1838: { fora: fora.length } });
    if (it.soDia) { if (livre != null) ok.push(`Limite de perda do dia: ${din(R.lim)}. Ainda livre: ${din(Math.max(0, livre))}.`); return fim(fora.length ? 'Pelo seu plano, não opere agora.' : 'Pelo seu plano, hoje está liberado.', fora.length ? fora[0] : 'Nenhum limite do dia foi atingido.'); }
    const pv = p.at ? PONTO[p.at] ?? (/^[A-Z]{4}\d{1,2}$|^[A-Z]{5}\d/.test(p.at) ? LOTE_ACAO : null) : null, fut = p.at && PONTO[p.at] != null, un = fut ? 'contrato' : p.at && /^[A-Z]{5}/.test(p.at) ? 'opção' : 'ação', uns = { contrato: 'contratos', 'opção': 'opções', 'ação': 'ações' }[un];
    const lado = p.lado || (p.entrada != null && p.stop != null ? (p.stop < p.entrada ? 'C' : 'V') : null), dist = p.pontos != null ? p.pontos : p.entrada != null && p.stop != null ? Math.abs(p.entrada - p.stop) : null, falta = [];
    if (!p.at) falta.push('o ativo'); if (p.entrada == null && p.pontos == null) falta.push('o preço de entrada'); if (dist == null && (p.stop == null)) falta.push('o stop'); if (p.qtd == null) falta.push('quantos contratos ou ações');
    if (falta.length) { const f = falta.length > 1 ? falta.slice(0, -1).join(', ') + ' e ' + falta.at(-1) : falta[0]; return fim(`Para conferir, falta ${f}.`, 'Escreva assim: "vou comprar WIN a 130.500, stop 130.300, 2 contratos".', 'baixa'); }
    if (pv == null) return fim('Não sei o valor do ponto deste ativo.', 'A checagem vale para WIN, WDO, índice e dólar cheios, Bitcoin da B3, ações e opções da B3. No Forex, use a calculadora de lote.', 'baixa');
    if (p.entrada != null && p.stop != null && p.lado && (p.lado === 'C') !== (p.stop < p.entrada)) { fora.unshift(`O stop está do lado errado: na ${p.lado === 'C' ? 'compra, ele fica abaixo' : 'venda, ele fica acima'} da entrada.`); return fim('Fora do seu plano.', fora[0]); }
    if (!(dist > 0)) { fora.unshift('O stop está no mesmo preço da entrada.'); return fim('Fora do seu plano.', fora[0]); }
    const r1 = dist * pv, risco = r1 * p.qtd, sl = mini ? K['sl' + p.at] || 0 : 0, larg = sl > 0 && dist > sl, qmax = mini ? (larg && K.qs > 0 ? K.qs : K.qn || 0) : 0, sobraC = porC ? Math.max(0, K.pctr - (K.perdaCtr || 0)) : null, passouC = porC && r1 > sobraC * 1.0001;
    const cabe = passouC ? 0 : Math.min(qmax || Infinity, Math.floor(Math.min(R.risco > 0 ? R.risco : Infinity, livre != null ? Math.max(0, livre) : Infinity) / r1 + 1e-9));
    const conta = `Risco desta entrada: ${din(risco)} (${num(dist)} ${fut ? 'pontos' : 'de distância'} × ${din(pv)} × ${num(p.qtd)} ${p.qtd === 1 ? un : uns}).`, n0 = fora.length;
    if (R.risco > 0) (risco > R.risco * 1.0001 ? fora : ok).push(`Por operação, o seu plano aceita perder ${din(R.risco)} (${num(R.pct)}% de ${din(R.cap)}).`); else if (!porC && !(mini && qmax)) sem.push(mini ? 'Você ainda não gravou o seu plano. Escreva aqui: "' + EX_PLANO + '".' : 'O app não sabe quanto você aceita perder por operação neste ativo.');
    if (porC) (passouC ? fora : ok).push(`Por contrato, o plano aceita perder ${din(K.pctr)} no dia${K.perdaCtr > 0 ? '; já foram ' + din(K.perdaCtr) : ''}. Esta entrada arrisca ${din(r1)} por contrato.`);
    if (qmax) (p.qtd > qmax ? fora : ok).push(larg && K.qs > 0 ? `O stop é largo (${num(dist)} pontos; o limite é ${num(sl)}): com ele, o plano é de ${num(qmax)} ${qmax === 1 ? 'contrato' : 'contratos'}.` : `O plano é de até ${num(qmax)} ${qmax === 1 ? 'contrato' : 'contratos'}.`);
    if (mini && K.semAum && (K.abertos || []).includes(p.at)) fora.push(`Você já tem ${p.at} aberto, e o plano diz para não aumentar contratos com o trade aberto.`);
    if (livre != null) (risco > livre * 1.0001 ? fora : ok).push(`No dia, o limite é ${din(R.lim)}; já usou ${din(R.perda)}${R.aberto > 0 ? ` e tem ${din(R.aberto)} em risco aberto` : ''}. Livre: ${din(Math.max(0, livre))}.`);
    ok.unshift(conta); const tamanho = fora.length > n0, obs = [];
    if (p.alvo != null && p.entrada != null) { const g = (p.alvo - p.entrada) * (lado === 'V' ? -1 : 1); if (g > 0) ok.push(`Até o alvo, o ganho possível é ${num(g / dist)} vezes o risco.`); else fora.push('O alvo está do lado errado da entrada.'); }
    if (tamanho && Number.isFinite(cabe)) obs.push(cabe >= 1 ? `Com este stop, cabem ${cabe === 1 ? '1 ' + un : num(cabe) + ' ' + uns}.` : passouC && sobraC > 0 ? `O stop máximo que cabe agora é de ${num(Math.floor(sobraC / pv * 2 + 1e-9) / 2)} pontos. Se o gráfico pede mais que isso, o trade não é para hoje.` : passouC ? 'O limite do dia por contrato acabou. Pare por hoje.' : 'Com este stop, nem 1 ' + un + ' cabe. Só um stop mais curto, se o gráfico permitir.');
    return fim(fora.length ? 'Fora do seu plano.' : sem.length && !(R.risco > 0) && !porC && !qmax ? 'Falta gravar o seu plano para responder.' : 'Dentro do seu plano.', fora.length ? fora[0] + (obs[0] ? ' ' + obs[0] : '') : conta, R.risco > 0 || porC ? 'alta' : qmax ? 'média' : 'baixa', obs);
  }
  function quer(q) { const n = nrm(q), p = /\b(perco|perdi|perdendo|prejuizo|pior(es)?|custa\w*|custou)\b/.test(n), g = /\b(ganho|ganhei|ganhando|lucro|melhor(es)?|da dinheiro|paga|rende)\b/.test(n); return p === g ? null : p ? 'perda' : 'ganho'; }
  /** fontes: {hoje, trades(), fiscal(), risco(plano)}. Devolve a resposta no formato da Áurea ou null. */
  function responder(q, fontes) {
    const it = interpretar(q, fontes.hoje); if (!it) return null;
    if (it.tipo === 'plano') return responderPlano(it, fontes);
    if (it.tipo === 'semana') return root.DiarioRevisaoSemana ? root.DiarioRevisaoSemana.responder(it, fontes) : null;
    if (it.tipo === 'opcao') return root.DiarioOpcaoAberta ? root.DiarioOpcaoAberta.responder(it, fontes.opcoes()) : null;
    if (it.tipo === 'risco') return responderRisco(it, fontes.risco(it.plano));
    it.quer = quer(q); return responderTrades(it, fontes.trades(), it.tema === 'stop' ? fontes.fiscal() : []);
  }
  return Object.freeze({ MIN, numero, ativoDe, periodo, plano, lerPlano, EX_PLANO, interpretar, grupo, comparar, responderTrades, responderRisco, responder, quer, util: Object.freeze({ soma, media, din, cin, num, pct, ops, dBr, somaDias, agrupar, linha, minutos, RESP, frasesPlano }) });
});
