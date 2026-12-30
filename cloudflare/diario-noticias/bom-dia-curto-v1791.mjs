/**
 * v1791 — Bom Dia Mercado curto para o Telegram: uma mensagem só, que dá para encaminhar.
 *
 * O briefing (gerarBriefingEditorialBomDia) continua o mesmo e segue alimentando a Rádio. Aqui só muda o texto enviado:
 * sai a prosa genérica (Leitura, Confirmação, Consistência, Conclusão), que se repetia todo dia; ficam os números,
 * as manchetes e a agenda. Cotação de ontem não é chamada de pré-mercado; taxa (Treasury) vai em pontos-base.
 */
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const lista = (v) => (Array.isArray(v) ? v : []);
const fin = (v) => v != null && v !== '' && Number.isFinite(Number(v));
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const corta = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const horaSp = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const diaBr = (dia) => DIAS[new Date(dia + 'T12:00:00Z').getUTCDay()] + ' ' + dia.slice(8, 10) + '/' + dia.slice(5, 7);
const dataBr = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) : '');
export const LIMITE_BOM_DIA_CURTO = 3900;

/** Cotação compacta. Taxa (Treasury) mostra a variação em pontos-base, não em %. */
export function cotaCurta(c, nome = null) {
  if (!c || !(Number(c.px) > 0)) return '';
  const px = Number(c.px), d1 = fin(c.d1) ? Number(c.d1) : null;
  let v = '';
  if (d1 != null) {
    if (c.tipo === 'taxa' || c.key === 'us10y') { const ant = px / (1 + d1 / 100), pb = (px - ant) * 100; v = ` (${sinal(pb, 0)} pb)`; }
    else v = ` (${sinal(d1)}%)`;
  }
  const velho = c.key !== 'ewz' && (c.defasado || c.fechado || c.sessaoCentral === 'LAST_CLOSE') ? ' <i>(fech.)</i>' : '';
  return `${esc(nome || c.nome)} <code>${c.pre || ''}${nBr(px, c.casas ?? 2)}${c.suf || ''}</code>${v}${velho}`;
}
/** Está negociando agora? Fechamento de ontem não entra como "agora". */
const deAgora = (c) => c && !c.fechado && !c.usandoUltimoFechamento && c.sessaoCentral !== 'LAST_CLOSE' && c.sessaoCentral !== 'UNAVAILABLE';
const nomeCurto = (n) => String(n || '').replace(/\s*\([A-Z.]+\)\s*$/, '');

function sentimentoLinha(s) {
  if (!s || s.erro) return '';
  const p = [['b3', 'B3'], ['eua', 'EUA'], ['cripto', 'Cripto']].filter(([k]) => fin(s[k]?.valor))
    .map(([k, n]) => `${n} <b>${nBr(s[k].valor, 0)}</b> (${esc(String(s[k].rotulo || '').toLowerCase())})`);
  return p.length ? p.join(' · ') : '';
}
function ibovOntem(c, dia) {
  if (!c || !c.calc || !(String(c.dia || '') < dia) || !fin(c.calc.pts)) return '';
  const k = c.calc, um = (x) => x ? `${esc(x.tk || x.s || '')} ${sinal(Number(x.pts), 0)}` : '';
  const pos = lista(k.pos)[0], neg = lista(k.neg)[0];
  return `Ibovespa em ${esc(dataBr(c.dia))}: <code>${sinal(Number(k.pts), 0)} pts</code> (${sinal(Number(k.var))}%)${pos ? ` · mais somou ${um(pos)}` : ''}${neg ? ` · mais tirou ${um(neg)}` : ''}`;
}

/** Monta o Bom Dia curto (HTML do Telegram). b = gerarBriefingEditorialBomDia(...); ctx = contexto editorial (opcional). */
export function formatarBomDiaCurtoHtml(b, dia, agora = Date.now(), ctx = null) {
  if (!b) return '';
  const cot = Object.fromEntries(lista(b.mercados?.cotacoes).map((c) => [c.key, c]));
  const L = [`☀️ <b>Bom Dia Mercado</b> · ${esc(diaBr(dia))}`];
  const noticias = lista(b.noticias).filter((n) => n && n.titulo);
  const man = noticias[0];
  if (man) L.push('', `<b>${esc(corta(man.titulo, 140))}</b>`);
  if (b.agenda?.superquarta) L.push('⚠️ <b>Superquarta</b>: Fed e Copom decidem os juros hoje.');

  // Exterior: só o que está negociando agora (futuros, dólar global, juro americano, commodities).
  const ext = [];
  const fut = [['es', 'S&P futuro'], ['nq', 'Nasdaq futuro']].map(([k, n]) => cotaCurta(cot[k], n)).filter(Boolean);
  if (fut.length) ext.push(fut.join(' · '));
  const fx = [['dxy', 'DXY'], ['us10y', 'Treasury 10a']].map(([k, n]) => cotaCurta(cot[k], n)).filter(Boolean);
  if (fx.length) ext.push(fx.join(' · '));
  const cmd = [['brent', 'Brent'], ['minerio', 'Minério'], ['ouro', 'Ouro']].map(([k, n]) => cotaCurta(cot[k], n)).filter(Boolean);
  if (cmd.length) ext.push(cmd.join(' · '));
  if (ext.length) L.push('', '<b>🌎 Exterior</b>', ...ext.map((x) => '• ' + x));

  // Brasil: futuros, dólar, EWZ (pré-mercado só quando é mesmo pré-mercado), juros e fluxo.
  const br = [];
  const bf = [['win', 'WIN'], ['wdo', 'WDO'], ['usdbrl', 'Dólar']].map(([k, n]) => cotaCurta(cot[k], n)).filter(Boolean);
  if (bf.length) br.push(bf.join(' · '));
  const ewz = cot.ewz;
  if (ewz && Number(ewz.px) > 0) {
    const rot = ewz.ehPreMercado ? 'EWZ no pré-mercado' : ewz.sessao === 'reg' ? 'EWZ' : ewz.sessao === 'post' ? 'EWZ no after' : 'EWZ (último fechamento)';
    br.push(cotaCurta(ewz, rot));
  }
  const jf = b.jurosFluxo || {};
  if (fin(jf.selic)) br.push(`Selic <code>${nBr(jf.selic, 2)}%</code>${fin(jf.ipca12) ? ` · IPCA 12m <code>${nBr(jf.ipca12, 2)}%</code>` : ''}${fin(jf.juroReal) ? ` · juro real <code>${nBr(jf.juroReal, 2)}%</code>` : ''}`);
  if (jf.diResumo) br.push(esc(corta(String(jf.diResumo).replace(/\s*\(taxa de mercado, não previsão\)\.?/, ''), 160)));
  if (jf.fluxoResumo) br.push(esc(corta(jf.fluxoResumo, 160)));
  const ib = ibovOntem(ctx?.ibov, dia);
  if (ib) br.push(ib);
  if (br.length) L.push('', '<b>🇧🇷 Brasil</b>', ...br.map((x) => '• ' + x));

  // ADRs: só as que estão no pré-mercado e andaram. Fechamento de ontem não é chamado de pré-mercado.
  const adrs = lista(b.mercados?.adrs).filter((a) => a && a.ehPreMercado && fin(a.d1) && Math.abs(Number(a.d1)) >= 0.05 && a.s !== 'EWZ')
    .sort((a, c) => Math.abs(c.d1) - Math.abs(a.d1)).slice(0, 6);
  if (adrs.length) L.push('', '<b>🏦 ADRs no pré-mercado</b>', '• ' + adrs.map((a) => `${esc(nomeCurto(a.nome))} ${sinal(Number(a.d1))}%`).join(' · '));

  // Manchetes: títulos, sem a frase-padrão de cada tema.
  const vistos = new Set(man ? [man.titulo] : []);
  const outras = noticias.filter((n) => !vistos.has(n.titulo) && vistos.add(n.titulo)).slice(0, 5);
  if (outras.length) L.push('', '<b>📰 Manchetes</b>', ...outras.map((n) => '• ' + esc(corta(n.titulo, 130))));

  // Agenda: hora, país e indicador, com expectativa e anterior quando a fonte traz.
  const ev = lista(b.agenda?.eventos).slice(0, 6).map((e) => {
    const nums = [e.expectativa ? `esp. ${e.expectativa}` : '', e.anterior ? `ant. ${e.anterior}` : ''].filter(Boolean).join(' · ');
    return `• <code>${esc(e.hora || '--:--')}</code> ${e.bandeira || ''} ${esc(corta(e.nome, 70))}${e.bancoCentral ? ' <b>[Destaque]</b>' : ''}${nums ? ` (${esc(nums)})` : ''}`.replace(/\s+/g, ' ');
  });
  L.push('', '<b>🗓️ Agenda de hoje</b>', ...(ev.length ? ev : ['• Sem indicador de alto impacto no Brasil e nos EUA.']));

  const sent = sentimentoLinha(ctx?.sentimento);
  if (sent) L.push('', `<b>🌡️ Medo e Ganância</b>: ${sent}`);

  L.push('', `<i>Cotações com atraso (TradingView), às ${esc(horaSp(agora))} de Brasília. Informativo, sem recomendação de compra ou venda.</i>`);
  let html = L.join('\n');
  // Uma mensagem só: se passar, corta manchetes e agenda do fim para o começo.
  while (html.length > LIMITE_BOM_DIA_CURTO && L.length > 6) {
    const i = L.findLastIndex((x, j) => j > 2 && x.startsWith('• ') && !x.includes('<code>'));
    if (i < 0) break;
    L.splice(i, 1); html = L.join('\n');
  }
  return html;
}

/* ============================================================================
 * v1815 — Bom Dia escrito a partir da pauta única (pauta-v1815.mjs): os mesmos números, nomes e estados que o app
 * mostra no Jornal, na Rádio, no Pulso e nas Notícias. O texto segue o do v1791; a manchete diz em quantos jornais saiu
 * e o fechamento de outro dia leva a hora.
 * ============================================================================ */
const fatoPorId = (p) => new Map(lista(p?.fatos).map((f) => [f.id, f]));
/** Um fato com preço no formato do Telegram. Fechamento leva "(fech.)" e, se for de outro dia, a hora. */
export function fatoCurto(f, nome = null, { marcaFech = true } = {}) {
  if (!f || !(Number(f.valor) > 0)) return '';
  let v = '';
  if (fin(f.variacao)) v = f.unidade === 'pb' ? ` (${sinal(Number(f.variacao), 0)} pb)` : ` (${sinal(Number(f.variacao))}%)`;
  const fech = marcaFech && f.estado === 'fechado' ? ` <i>(fech.${f.ref ? ' ' + esc(f.ref) : ''})</i>` : '';
  return `${esc(nome || f.nome)} <code>${f.pre || ''}${nBr(f.valor, f.casas ?? 2)}${f.suf || ''}</code>${v}${fech}`;
}
const rotuloEwz = (f) => (f.estado === 'pre' ? 'EWZ no pré-mercado' : f.estado === 'agora' ? (f.sessao === 'post' ? 'EWZ no after' : f.sessao === 'overnight' ? 'EWZ no overnight' : 'EWZ') : `EWZ (último fechamento${f.ref ? ' ' + f.ref : ''})`);
const jornaisTxt = (m) => (Number(m?.jornais) >= 2 ? ` <i>(${m.jornais} jornais)</i>` : '');

/** Bom Dia curto (HTML do Telegram) a partir da pauta. Retorna '' com menos de 3 cotações. */
export function formatarBomDiaPautaHtml(p, dia, agora = Date.now()) {
  if (!p || !Array.isArray(p.fatos)) return '';
  const F = fatoPorId(p);
  const cotas = ['es', 'nq', 'spx', 'ixic', 'ewz', 'win', 'usdbrl', 'wdo', 'dxy', 'us10y', 'brent', 'minerio', 'ouro'].filter((k) => F.has(k));
  if (cotas.length < 3) return '';
  const L = [`☀️ <b>Bom Dia Mercado</b> · ${esc(diaBr(dia))}`];
  const man = lista(p.manchetes).filter((n) => n && n.titulo);
  if (man[0]) L.push('', `<b>${esc(corta(man[0].titulo, 140))}</b>${jornaisTxt(man[0])}`);
  if (p.superquarta) L.push('⚠️ <b>Superquarta</b>: Fed e Copom decidem os juros hoje.');

  const linha = (pares) => pares.map(([k, n]) => fatoCurto(F.get(k), n)).filter(Boolean).join(' · ');
  const ext = [linha([['es'], ['nq']]), linha([['dxy'], ['us10y']]), linha([['brent'], ['minerio'], ['ouro']])].filter(Boolean);
  if (ext.length) L.push('', '<b>🌎 Exterior</b>', ...ext.map((x) => '• ' + x));

  const br = [];
  const bf = linha([['win'], ['wdo'], ['usdbrl']]);
  if (bf) br.push(bf);
  const ewz = F.get('ewz');
  if (ewz && Number(ewz.valor) > 0) br.push(fatoCurto(ewz, rotuloEwz(ewz), { marcaFech: false }));
  const s = F.get('selic'), i = F.get('ipca12'), jr = F.get('juroReal');
  if (s) br.push(`Selic <code>${nBr(s.valor, 2)}%</code>${i ? ` · IPCA 12m <code>${nBr(i.valor, 2)}%</code>` : ''}${jr ? ` · juro real <code>${nBr(jr.valor, 2)}%</code>` : ''}`);
  const cp = F.get('copom');
  if (cp?.texto) br.push(esc(corta(cp.texto, 160)));
  const fl = F.get('fluxo-estrangeiro');
  if (fl) br.push(esc(corta(`Estrangeiro na B3 (ref. ${fl.ref}): ${fl.valor >= 0 ? 'entrada' : 'saída'} de R$ ${nBr(Math.abs(fl.valor), 2)} bi${fin(fl.mes) ? ` · acumulado no mês: ${fl.mes >= 0 ? '+' : '−'}R$ ${nBr(Math.abs(fl.mes), 2)} bi` : ''}.`, 160)));
  const ib = F.get('ibov-ontem');
  if (ib) {
    const um = (x) => (x ? `${esc(x.tk)} ${sinal(Number(x.pts), 0)}` : '');
    br.push(`Ibovespa em ${esc(ib.ref)}: <code>${sinal(Number(ib.valor), 0)} pts</code> (${sinal(Number(ib.variacao))}%)${ib.mais ? ` · mais somou ${um(ib.mais)}` : ''}${ib.menos ? ` · mais tirou ${um(ib.menos)}` : ''}`);
  }
  if (br.length) L.push('', '<b>🇧🇷 Brasil</b>', ...br.map((x) => '• ' + x));

  // ADRs: só as que negociam no pré-mercado e andaram (fechamento de ontem não entra).
  const adrs = lista(p.fatos).filter((f) => f.area === 'adr' && f.estado === 'pre' && fin(f.variacao) && Math.abs(Number(f.variacao)) >= 0.05)
    .sort((a, c) => Math.abs(c.variacao) - Math.abs(a.variacao)).slice(0, 6);
  if (adrs.length) L.push('', '<b>🏦 ADRs no pré-mercado</b>', '• ' + adrs.map((a) => `${esc(nomeCurto(a.nome))} ${sinal(Number(a.variacao))}%`).join(' · '));

  const outras = man.slice(1, 6);
  if (outras.length) L.push('', '<b>📰 Manchetes</b>', ...outras.map((n) => '• ' + esc(corta(n.titulo, 130)) + jornaisTxt(n)));

  const ev = lista(p.fatos).filter((f) => f.area === 'agenda').slice(0, 6).map((e) => {
    const nums = [e.valor != null ? `saiu ${e.valor}` : '', e.esperado ? `esp. ${e.esperado}` : '', e.anterior ? `ant. ${e.anterior}` : ''].filter(Boolean).join(' · ');
    const h = Date.parse(e.hora || '');
    return `• <code>${esc(Number.isFinite(h) ? horaSp(h) : '--:--')}</code> ${e.bandeira || ''} ${esc(corta(e.nome, 70))}${e.destaque ? ' <b>[Destaque]</b>' : ''}${nums ? ` (${esc(nums)})` : ''}`.replace(/\s+/g, ' ');
  });
  L.push('', '<b>🗓️ Agenda de hoje</b>', ...(ev.length ? ev : ['• Sem indicador de alto impacto no Brasil e nos EUA.']));

  const sent = sentimentoLinha(p.sentimento ? { b3: p.sentimento.b3, eua: p.sentimento.eua, cripto: p.sentimento.cripto } : null);
  if (sent) L.push('', `<b>🌡️ Medo e Ganância</b>: ${sent}`);

  L.push('', `<i>Cotações com atraso (TradingView), às ${esc(horaSp(agora))} de Brasília. Pauta única do app (v${esc(p.versao || '')}): os mesmos números do Jornal, da Rádio e das Notícias. Informativo, sem recomendação de compra ou venda.</i>`);
  let html = L.join('\n');
  while (html.length > LIMITE_BOM_DIA_CURTO && L.length > 6) {
    const k = L.findLastIndex((x, j) => j > 2 && x.startsWith('• ') && !x.includes('<code>'));
    if (k < 0) break;
    L.splice(k, 1); html = L.join('\n');
  }
  return html;
}
