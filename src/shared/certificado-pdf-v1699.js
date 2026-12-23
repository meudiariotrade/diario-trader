/* v1699 — Certificado dos dados nos PDFs. Todo PDF com número de empresa termina com esta página: código da foto,
 * datas, fontes, quantos indicadores passaram e o que ficou de fora, com o motivo. Uma página só, um desenho só.
 * PDF novo com fundamento chama fotografar() e anexar(); tests/v1699-certificado-pdf.test.cjs trava quem esquecer. */
(function (w) {
  'use strict';
  if (w.DiarioCertificadoPDF) return;
  const CAMPOS_US = ['market_cap_usd', 'pl', 'pvp', 'roe', 'roic', 'margem_liquida', 'price_sales', 'fcf_yield', 'fcf_margin', 'ev_ebitda', 'ev_fcf', 'dividend_yield', 'peg_ratio', 'net_debt_ebitda', 'payout_implicito', 'preco_referencia', 'data_competencia_balanco', 'documento_balanco_tipo'];
  const FS = () => w.DiarioFiscal || null, n = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  /** Linha americana como veio da coleta, só com o que as provas usam. */
  function linhaUS(row) { if (!row || !FS()) return null; const b = FS().desfazer(row), o = {}; for (const k of CAMPOS_US) o[k] = /data_|tipo/.test(k) ? (b[k] ? String(b[k]).slice(0, 10) : null) : n(b[k]); return o; }
  const ehBR = (t) => /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t);
  /** Foto congelada de uma lista de ativos, com o preço que o relatório imprime (precos: {ticker: {px, em, fonte}}). */
  async function fotografar(tickers, precos = {}) {
    const F = FS(), D = w.DiarioDados, AP = w.DiarioAnalisesPlus; if (!F || !D) return null;
    const temUS = (tickers || []).some((t) => !ehBR(String(t || '').toUpperCase().replace(/\.SA$/, ''))); await Promise.all([D.carregarFiscal?.().catch(() => null), temUS ? D.carregarFiscalUS?.().catch(() => null) : null, D.carregar?.().catch(() => null)]);
    const tks = [...new Set((tickers || []).map((t) => String(t || '').toUpperCase().replace(/\.SA$/, '')).filter(Boolean))].slice(0, 80), A = [];
    for (const tk of tks) {
      const br = ehBR(tk), mk = br ? 'BR' : 'US'; if (br && /11$/.test(tk) && !D.fichaFiscal(tk)) continue; // FII e ETF não têm balanço de empresa
      let q = precos[tk] || null, us = null, raw = null;
      if (!q) { const p = D.preco?.(tk, mk); if (p?.px > 0) q = { px: p.px, em: p.at, fonte: p.fonte }; }
      if (br) { try { raw = AP?.rowsMap?.()?.get?.(tk)?.raw || AP?.avaliarAtivo?.(tk)?.raw || null; } catch { /* sem Rankings */ } } else { try { us = await AP?.linhaUS?.(tk); } catch { /* sem base americana */ } if (!us) continue; }
      const px = n(q?.px) ?? n(raw?.preco_referencia) ?? n(us?.preco_referencia);
      A.push({ tk, mk, preco: px, preco_em: q?.em || raw?.updated_at || us?.updated_at || null, preco_fonte: q?.fonte || null, ficha: F.limparFicha(br ? D.fichaFiscal(tk) : D.fichaFiscalUS?.(tk)), tv: br && raw ? F.segundaFonte(raw) : {}, row: us ? linhaUS(us) : null });
    }
    return A.length ? F.certificar(A, { taxas: D.macro?.taxas?.() || null }) : null;
  }
  /** Só preço e série (PDF técnico): sem balanço, sem indicador. */
  function fotoTecnica(itens) { const F = FS(); return F ? { tecnico: true, id: 'TC-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + F.codigo(itens), em: new Date().toISOString(), itens } : null; }
  const hora = (t) => { const d = new Date(t); return t && Number.isFinite(+d) ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : 'sem hora'; };
  /** Desenha a página do certificado no fim do documento. Devolve true quando desenhou. rodape:false = quem chama numera. */
  function anexar(doc, P, fonts, foto, o = {}) {
    const F = FS(), Kit = w.DiarioPDFKit; if (!F || !Kit?.criar || !foto) return false;
    const ini = doc.getPageCount(), K = Kit.criar(doc, P, { sans: fonts.sans, bold: fonts.bold || fonts.sans, serif: fonts.serif || fonts.bold || fonts.sans }, { kicker: 'CERTIFICADO DOS DADOS', ...(o.rodapeTexto ? { rodape: o.rodapeTexto } : {}) });
    if (foto.tecnico) {
      K.pagina('Origem dos dados', 'De onde saíram os preços deste estudo técnico');
      K.kv([['Código', foto.id], ['Gerado em', hora(foto.em)], ...foto.itens.slice(0, 24).map((x) => [x.tk, [x.preco > 0 ? 'último preço ' + String(Number(x.preco).toFixed(2)).replace('.', ',') : '', x.candles ? x.candles + ' candles' : '', x.ultimo ? 'último de ' + x.ultimo : '', x.fonte || ''].filter(Boolean).join(' · ')])]);
      K.destaque('O que isto garante', 'Preço e volume vêm da série indicada. Estudo técnico não usa balanço; por isso não há indicador de empresa para conferir aqui.');
    } else {
      const T = F.textoCertificado(foto);
      K.pagina(T.titulo, 'O que foi conferido na conta e até onde vai a origem de cada número');
      K.tabela(['Item', 'Conferência'], T.linhas, { larg: [1.1, 3] });
      const conf = T.excluidos.filter((x) => x.st !== 'na'), na = T.excluidos.filter((x) => x.st === 'na');
      if (conf.length) { K.secao('Fora do relatório e do veredito'); const g = new Map(); for (const x of conf) { const k = [x.tk, x.rotulo, x.motivo].join('|'); g.set(k, [...(g.get(k) || []), x.nome]); } K.tabela(['Ativo', 'Indicador', 'Situação', 'Motivo'], [...g].slice(0, 40).map(([k, l]) => { const [tk, st, m] = k.split('|'); return [tk, l.join(', '), st, m]; }), { size: 7.6, larg: [0.8, 1.5, 1.2, 3.6] }); }
      if (na.length) { const g = new Map(); for (const x of na) { const k = x.tk + '|' + x.motivo; g.set(k, [...(g.get(k) || []), x.nome]); } K.secao('Não se aplica'); K.lista([...g].slice(0, 30).map(([k, l]) => { const [tk, m] = k.split('|'); return tk + ': ' + l.join(', ') + '. ' + m + '.'; })); }
      if (T.avisos.length) { K.secao('Avisos'); K.lista(T.avisos.slice(0, 16)); }
      K.destaque('O que o selo garante', T.nota);
    }
    if (o.rodape !== false) K.rodapes(ini);
    try { doc.setKeywords([foto.id, foto.formulas || 'técnico']); } catch { /* opcional */ }
    return true;
  }
  /** Mínimo para o PDF sair. Lança erro com frase pronta para a tela. */
  function exigir(foto) { if (!foto || foto.tecnico) return; const m = FS()?.minimo?.(foto); if (m && !m.ok) throw Error('PDF não gerado para não sair com dado duvidoso. ' + m.falta.join('; ') + '.'); }
  w.DiarioCertificadoPDF = Object.freeze({ fotografar, fotoTecnica, anexar, exigir, linhaUS });
})(window);
