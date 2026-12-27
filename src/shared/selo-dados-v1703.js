/* v1703 — Selo dos dados na tela: de onde vem cada número da ação, com a conta e o link do balanço.
 * Verde = balanço oficial conferido · âmbar = oficial, mas algum número está em conferência · cinza = sem balanço oficial de 12 meses.
 * A cor nunca vai sozinha: o selo tem sempre a palavra. Tocar abre a lista completa. Usa as provas do Fiscal, não calcula nada. */
(function (w) {
  'use strict';
  if (w.DiarioSeloDados) return;
  const d = w.document, E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), br = (x) => (x ? String(x).slice(0, 10).split('-').reverse().join('/') : ''), nf = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const PCT = new Set(['roe', 'roic', 'margem_liquida', 'margem_ebitda', 'fcf_yield', 'dividend_yield', 'dividendo_pago', 'payout', 'cresc_receita', 'cresc_lucro', 'fcf_margin']), MOEDA = new Set(['lpa', 'vpa', 'graham', 'bazin']);
  /** Situação de uma linha dos Rankings. */
  function situacao(row, us) { const f = row?.fiscal; if (!f || !f.ate || (us && !f.of)) return { k: 'cinza', t: 'Fonte secundária' }; return f.fora > 0 ? { k: 'ambar', t: f.fora + ' em conferência', ate: f.ate } : { k: 'verde', t: 'Balanço conferido', ate: f.ate }; }
  function chip(row, us, curto = false) {
    const tk = String(row?.ticker || '').toUpperCase(); if (!tk || !w.DiarioFiscal) return ''; const s = situacao(row, us); estilo();
    return '<button type="button" class="sd-chip sd-' + s.k + (curto ? ' sd-c' : '') + '" data-sd="' + E(tk) + '" data-sd-us="' + (us ? 1 : 0) + '" aria-label="' + E(s.t + (s.ate ? ', ' + br(s.ate) : '') + '. Ver a origem dos números de ' + tk) + '"><i aria-hidden="true"></i>' + (curto ? E(s.k === 'verde' ? 'Conferido' : s.k === 'ambar' ? 'Parcial' : 'Secundária') : E(s.t) + (s.ate ? ' · ' + br(s.ate) : '')) + '</button>';
  }
  function estilo() {
    if (!d || d.getElementById('sd1703')) return; const s = d.createElement('style'); s.id = 'sd1703';
    s.textContent = '.sd-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--gf-bd);background:var(--gf-l2);color:var(--gf-tx);border-radius:99px;padding:4px 10px;font:600 12.5px/1.3 inherit;font-family:inherit;cursor:pointer;position:relative;white-space:nowrap}.sd-chip::after{content:"";position:absolute;inset:-8px -2px}.sd-chip i{width:9px;height:9px;border-radius:50%;flex:none}.sd-chip:focus-visible,.sd-x:focus-visible{outline:2px solid var(--gf-ac);outline-offset:2px}.sd-verde i{background:#22a565}.sd-ambar i{background:var(--gf-amb-sd,#d99a1c);border-radius:2px}.sd-cinza i{background:transparent;box-shadow:inset 0 0 0 2px var(--gf-mut)}.sd-c{padding:2px 8px;font-size:12px}'
      + '.sd-dlg{border:1px solid var(--gf-bd);background:var(--gf-l1);color:var(--gf-tx);border-radius:16px;padding:0;width:min(640px,calc(100vw - 24px));max-height:min(84vh,760px);overflow:hidden}.sd-dlg::backdrop{background:rgba(0,0,0,.6)}.sd-in{display:grid;grid-template-rows:auto minmax(0,1fr);max-height:inherit}.sd-h{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:14px 16px;border-bottom:1px solid var(--gf-bd)}.sd-h h2{margin:0;font-size:17px}.sd-x{min-width:44px;min-height:44px;border:0;background:transparent;color:var(--gf-tx);font-size:22px;cursor:pointer;border-radius:10px}.sd-s{overflow:auto;padding:12px 16px calc(16px + env(safe-area-inset-bottom));font-variant-numeric:tabular-nums}.sd-s p{margin:0 0 10px;line-height:1.5;color:var(--gf-tx2)}.sd-s a{color:var(--gf-tx);text-underline-offset:3px}.sd-s ul{list-style:none;margin:0;padding:0}.sd-s li{padding:10px 0;border-top:1px solid var(--gf-bd);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px}.sd-s li small{grid-column:1/-1;color:var(--gf-tx2);line-height:1.45;font-size:12.5px}.sd-s li b:last-of-type{font-family:var(--gf-mono,inherit);text-align:right}';
    d.head.appendChild(s);
  }
  const NIVEL = { completo: 'Oficial, com documento e conta em cada parcela', oficial: 'Oficial, com cotação ou parcela sem protocolo', secundario: 'Fonte secundária (TradingView)' };
  const LINK = (a) => { const F = a.entrada?.ficha; if (!F?.doc) return ''; return a.mk === 'US' ? 'https://www.sec.gov/Archives/edgar/data/' + Number(F.cik || 0) + '/' + F.doc.replace(/-/g, '') + '/' : 'https://www.rad.cvm.gov.br/ENETCONSULTA/frmDownloadDocumento.aspx?CodigoInstituicao=1&NumeroSequencialDocumento=' + encodeURIComponent(F.doc); };
  /** Corpo da lista, a partir da foto do certificado. */
  function corpo(foto) {
    const F = w.DiarioFiscal, a = foto?.ativos?.[0]; if (!a) return '<p>Este ativo não tem balanço de empresa para conferir.</p>';
    const cur = a.mk === 'US' ? 'US$ ' : 'R$ ', fi = a.entrada?.ficha, cf = fi?.cf || {}, I = Object.entries(a.indicadores), val = (k, v) => (MOEDA.has(k) ? cur + nf(v) : nf(v) + (PCT.has(k) ? '%' : 'x')), link = LINK(a), org = a.mk === 'US' ? 'SEC' : 'CVM', ig = Object.values(cf).filter((v) => v === 'igual' || v === 'confirma').length, tot = Object.keys(cf).length;
    const linha = ([k, x]) => { const n = x.st === 'ok' ? F.nivel(a, k) : null; return '<li><b>' + E(F.NOMES[k] || k) + '</b><b>' + (x.v == null ? E((F.ROTULO[x.st] || 'sem dado').replace(/^./, (c) => c.toUpperCase())) : E(val(k, x.v))) + '</b><small>' + (x.st === 'ok' ? E(NIVEL[n] || '') + (F.FORMULAS[k] ? '. Conta: ' + E(F.FORMULAS[k]) : '') : E(x.motivo || '')) + '</small></li>'; };
    return '<p>' + (fi ? 'Resultado de 12 meses até <b>' + br(a.balanco) + '</b> e saldos dessa data, pelo ' + E(a.documento || 'balanço') + ' entregue à ' + org + '.' + (link ? ' <a href="' + E(link) + '" target="_blank" rel="noopener">Abrir o documento</a>.' : '') : '<b>Sem balanço oficial de 12 meses.</b> Os números abaixo vêm do TradingView e só passaram por contas entre si.') + (a.preco > 0 ? ' Cotação usada: ' + cur + nf(a.preco) + '.' : '') + '</p>'
      + (tot ? '<p>Terceira fonte (Yahoo): ' + ig + ' de ' + tot + (tot === 1 ? ' conta confere.' : ' contas conferem.') + '</p>' : '') + (fi?.ret ? '<p><b>Mudança brusca retida:</b> a leitura nova veio diferente sem documento novo. Vale a anterior até confirmar.</p>' : '')
      + '<ul>' + [...I.filter(([, x]) => x.st === 'conf'), ...I.filter(([, x]) => x.st === 'ok'), ...I.filter(([, x]) => x.st !== 'ok' && x.st !== 'conf')].map(linha).join('') + '</ul><p style="margin-top:12px">Conta conferida não diz se a empresa é boa nem se o preço está bom.</p>';
  }
  async function abrir(tk, volta) {
    if (!d) return; estilo(); d.getElementById('sd-dlg')?.remove(); const g = d.createElement('dialog'); g.id = 'sd-dlg'; g.className = 'sd-dlg'; g.setAttribute('aria-labelledby', 'sd-t');
    g.innerHTML = '<div class="sd-in"><header class="sd-h"><h2 id="sd-t">Origem dos números · ' + E(tk) + '</h2><button type="button" class="sd-x" aria-label="Fechar">×</button></header><div class="sd-s" tabindex="0"><p aria-busy="true">Buscando o balanço…</p></div></div>';
    d.body.appendChild(g); g.addEventListener('close', () => { g.remove(); try { (volta?.isConnected ? volta : d.querySelector('[data-sd="' + CSS.escape(tk) + '"]'))?.focus(); } catch { /* sem foco */ } }); g.addEventListener('click', (e) => { if (e.target === g || e.target.closest('.sd-x')) g.close(); }); g.showModal();
    let h; try { h = corpo(await w.DiarioCertificadoPDF.fotografar([tk])); } catch { h = '<p>Não consegui buscar o balanço agora. Tente de novo em instantes.</p>'; } const s = g.querySelector('.sd-s'); if (s) s.innerHTML = h;
  }
  if (d) d.addEventListener('click', (e) => { const b = e.target?.closest?.('[data-sd]'); if (!b) return; e.preventDefault(); e.stopPropagation(); void abrir(b.dataset.sd, b); }, true);
  w.DiarioSeloDados = Object.freeze({ situacao, chip, corpo, abrir });
})(window);
