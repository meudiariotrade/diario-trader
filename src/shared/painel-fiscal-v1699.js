/* v1699 — Painel do Fiscal dos Dados, no topo da Central de Saúde dos Dados (Conselho).
 * Mostra se os números estão CERTOS (não só se existem): taxas de juros, ronda das ações, provas que falharam,
 * consulta por ativo e a fórmula de cada indicador. Lê o arquivo da ronda diária; não faz pedido por ativo. */
(function (w) {
  'use strict';
  if (w.DiarioPainelFiscal) return;
  const ui = { tk: '', aba: 'taxas', carregando: false, tentou: false, erro: '' };
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = (v, d = 2) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const dia = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : 'sem data');
  const hora = (t) => { const d = new Date(t || ''); return Number.isFinite(+d) ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às') : 'sem data'; };
  const SIT = { conferida: ['✓', 'conferida', 'ok'], vencida: ['!', 'vencida', 'at'], divergente: ['!', 'fontes divergem', 'at'], fora_da_faixa: ['×', 'fora do possível', 'no'], ausente: ['×', 'fonte sem resposta', 'no'], ok: ['✓', 'conferido', 'ok'], na: ['–', 'não se aplica', 'mu'], conf: ['×', 'em conferência', 'no'], cob: ['!', 'faltam dados', 'at'], unica: ['!', 'uma fonte só', 'at'] };
  const selo = (st) => { const s = SIT[st] || ['', st, 'mu']; return '<span class="pf99-s ' + s[2] + '"><i aria-hidden="true">' + s[0] + '</i>' + E(s[1]) + '</span>'; };
  const CSS = '.pf99{margin:2px 0 14px;color:var(--gf-tx,inherit);font-size:13px;line-height:1.45}.pf99 *{box-sizing:border-box}.pf99-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:0 0 12px}.pf99-k>div{background:var(--gf-l2,transparent);border:1px solid var(--gf-bd,rgba(128,128,128,.25));border-radius:12px;padding:10px 12px}.pf99-k b{display:block;font:600 20px/1.2 var(--gf-mono,monospace);font-variant-numeric:tabular-nums}.pf99-k span{font-size:12px;color:var(--gf-tx2,inherit)}.pf99-abas{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}.pf99-abas button{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--gf-bd,rgba(128,128,128,.25));background:transparent;color:inherit;font:inherit;cursor:pointer}.pf99-abas button[aria-selected=true]{background:var(--gf-ac,#111);color:var(--gf-ac-ink,#fff);border-color:transparent;font-weight:600}.pf99-l{list-style:none;margin:0;padding:0;border:1px solid var(--gf-bd,rgba(128,128,128,.25));border-radius:12px;overflow:hidden}.pf99-l>li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:10px 12px;border-top:1px solid var(--gf-bd,rgba(128,128,128,.18))}.pf99-l>li:first-child{border-top:0}.pf99-l b{font-weight:600}.pf99-l .v{font-family:var(--gf-mono,monospace);font-variant-numeric:tabular-nums;text-align:right;font-weight:600}.pf99-l small{color:var(--gf-tx2,inherit);font-size:12px}.pf99-l small.d{text-align:right}.pf99-l .m{grid-column:1/-1}.pf99-s{white-space:nowrap}.pf99-s i{font-style:normal;font-weight:700;margin-right:4px}.pf99-s.ok i{color:var(--gf-up,#16a34a)}.pf99-s.no i{color:var(--gf-dn,#dc2626)}.pf99-s.at i{color:var(--gf-amb-tx,#b45309)}.pf99-f{display:flex;gap:8px;margin:0 0 10px;align-items:end}.pf99-f label{flex:1;margin:0;font-size:12px;color:var(--gf-tx2,inherit)}.pf99-f input{display:block;width:100%;min-height:44px;margin:4px 0 0!important;padding:0 12px;border-radius:10px;border:1px solid var(--gf-bd,rgba(128,128,128,.3));background:var(--gf-l2,transparent);color:inherit;font-size:16px}.pf99-f button{margin:0;min-height:44px;padding:0 18px;border:0;border-radius:10px;background:var(--gf-ac,#111);color:var(--gf-ac-ink,#fff);font:inherit;font-weight:600;cursor:pointer}.pf99-n{margin:8px 0 0;font-size:12px;color:var(--gf-tx2,inherit)}';
  const D = () => w.DiarioDados, F = () => w.DiarioFiscal;
  const linha = (a, v, b, c, m) => '<li><b>' + a + '</b><span class="v">' + v + '</span><small>' + b + '</small><small class="d">' + c + '</small>' + (m ? '<small class="m">' + m + '</small>' : '') + '</li>';
  function abaTaxas() {
    const T = Object.values(D()?.macro?.taxas?.() || {}); if (!T.length) return '<p>Lendo as taxas…</p>';
    return '<ul class="pf99-l">' + T.map((t) => linha(E(t.nome), t.v == null ? '—' : (t.un === 'R$' ? 'R$ ' : '') + N(t.v, t.un === 'R$' ? 4 : t.id === 'fed' ? 3 : 2) + (t.un === 'R$' ? '' : '%'), E(t.fonte || t.serie) + ' · ' + E(dia(t.data)), selo(t.st), E(t.motivo || ''))).join('') + '</ul><p class="pf99-n">Cada taxa tem uma entrada só, com fonte, faixa possível, prazo e uma segunda conta. Fonte que falha fica sem valor: o app não usa mais número fixo no lugar.</p>';
  }
  function abaAtivo() {
    const f = D()?.fiscal?.(), form = '<form class="pf99-f" data-pf99-form><label>Código da ação<input name="tk" value="' + E(ui.tk) + '" placeholder="PETR4" autocomplete="off" autocapitalize="characters" maxlength="7"></label><button type="submit">Conferir</button></form>';
    if (!ui.tk) return form + '<p class="pf99-n">Digite o código para ver cada número, de onde veio e por que algum ficou de fora.</p>';
    const x = f?.br?.[ui.tk]; if (!x) return form + '<p>' + E(ui.tk) + ' não tem ficha na ronda. A ronda cobre as ações da B3 que estão nos Rankings.</p>';
    const raw = w.DiarioAnalisesPlus?.avaliarAtivo?.(ui.tk)?.raw || null, px = D()?.px?.(ui.tk, 'BR', raw?.preco_referencia); if (!(px > 0)) return form + '<p>Sem cotação de ' + E(ui.tk) + ' agora. Abra os Rankings e volte aqui.</p>';
    const R = F().provar(x, px, raw ? F().segundaFonte(raw) : {}), falhas = R.provas.filter((p) => p.ok === false), pct = new Set(['roe', 'roic', 'margem_liquida', 'margem_ebitda', 'fcf_yield', 'dividend_yield', 'dividendo_pago', 'payout', 'cresc_receita', 'cresc_lucro']);
    return form + '<p><b>' + E(ui.tk) + '</b> a R$ ' + N(px) + ' · balanço de ' + E(dia(x.ate)) + ' (' + E(x.form || '') + ') · ' + R.provas.filter((p) => p.ok).length + ' provas certas, ' + falhas.length + ' com aviso ou falha</p>' +
      '<ul class="pf99-l">' + Object.entries(R.I).map(([k, i]) => linha(E(F().NOMES[k] || k), i.v == null ? '—' : N(i.v) + (pct.has(k) ? '%' : ''), E(F().FORMULAS[k] || ''), selo(i.st), E(i.motivo || ''))).join('') + '</ul>' +
      (falhas.length ? '<h4 style="margin:14px 0 6px">Avisos e falhas</h4><ul class="pf99-l">' + falhas.map((p) => linha(E(p.nome), '', E(p.grupo), selo(p.grave ? 'conf' : 'unica').replace('uma fonte só', 'aviso'), E(p.detalhe))).join('') + '</ul>' : '');
  }
  function abaProvas() {
    const f = D()?.fiscal?.(); if (!f?.resumo) return '<p>A ronda ainda não carregou.</p>';
    const por = {}; for (const x of f.falhas || []) (por[x.id] = por[x.id] || []).push(x.tk);
    return '<ul class="pf99-l">' + Object.entries(f.resumo.provas).map(([id, p]) => { const l = [...new Set(por[id] || [])]; return linha(E(p.nome), p.falha ? String(p.falha) : '0', E(p.ok) + ' ativos passaram' + (p.nt ? ' · ' + p.nt + ' sem dado para testar' : ''), p.falha ? 'com falha' : 'nenhuma falha', l.length ? E(l.slice(0, 24).join(', ') + (l.length > 24 ? ' e mais ' + (l.length - 24) : '')) : ''); }).join('') + '</ul>';
  }
  function carregar() {
    if (ui.carregando || ui.tentou) return; ui.carregando = true; ui.tentou = true;
    Promise.all([D()?.carregarFiscal?.(), D()?.carregar?.()]).then(([f]) => { ui.erro = f ? '' : 'O arquivo da ronda não respondeu. Os números mostrados são da última leitura.'; }).catch(() => { ui.erro = 'O arquivo da ronda não respondeu.'; }).finally(() => { ui.carregando = false; pinta(); });
  }
  function html() {
    carregar();
    const f = D()?.fiscal?.(), T = Object.values(D()?.macro?.taxas?.() || {}), tOk = T.filter((t) => t.st === 'conferida').length, R = f?.resumo, velha = f && Date.now() - Date.parse(f.gerado_em) > 4 * 864e5;
    const abas = [['taxas', 'Taxas'], ['ativo', 'Consultar ação'], ['provas', 'Provas']];
    return '<section class="pf99" data-pf99 aria-label="Fiscal dos Dados"><style>' + CSS + '</style>' +
      '<div class="pf99-k"><div><b>' + (T.length ? tOk + ' de ' + T.length : '…') + '</b><span>taxas conferidas</span></div><div><b>' + (R ? R.com_ficha + ' de ' + R.br : '…') + '</b><span>ações com balanço oficial</span></div><div><b>' + (R ? N(R.indicadores.ok, 0) : '…') + '</b><span>números conferidos</span></div><div><b>' + (R ? N(R.indicadores.conf, 0) : '…') + '</b><span>retirados por falhar</span></div></div>' +
      (velha ? '<p role="status"><b>A ronda está atrasada:</b> a última foi em ' + E(hora(f.gerado_em)) + '.</p>' : '') + (ui.erro ? '<p role="status">' + E(ui.erro) + '</p>' : '') +
      '<div class="pf99-abas" role="tablist" aria-label="Fiscal dos Dados">' + abas.map(([k, n]) => '<button type="button" role="tab" aria-selected="' + (ui.aba === k) + '" data-pf99-aba="' + k + '">' + n + '</button>').join('') + '</div>' +
      '<div role="tabpanel">' + (ui.aba === 'taxas' ? abaTaxas() : ui.aba === 'ativo' ? abaAtivo() : abaProvas()) + '</div>' +
      (f ? '<p class="pf99-n">Última ronda em ' + E(hora(f.gerado_em)) + ' · fórmulas ' + E(f.formulas) + ' · a ronda roda duas vezes por dia útil.</p>' : '') + '</section>';
  }
  function pinta() { const el = w.document?.querySelector('[data-pf99]'); if (el && !(el.contains(w.document.activeElement) && w.document.activeElement.matches('input'))) el.outerHTML = html(); }
  const d = w.document;
  d?.addEventListener('click', (e) => { const b = e.target?.closest?.('[data-pf99-aba]'); if (!b) return; ui.aba = b.dataset.pf99Aba; pinta(); d.querySelector('[data-pf99-aba="' + ui.aba + '"]')?.focus({ preventScroll: true }); });
  d?.addEventListener('submit', (e) => { const f = e.target?.closest?.('[data-pf99-form]'); if (!f) return; e.preventDefault(); ui.tk = String(new FormData(f).get('tk') || '').trim().toUpperCase().replace(/\.SA$/, ''); d.activeElement?.blur?.(); pinta(); });
  w.addEventListener?.('diario:dados', () => pinta());
  w.DiarioPainelFiscal = Object.freeze({ html, pinta });
})(window);
