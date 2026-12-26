/* v1707 — Relógio do ciclo (Mercado › Tempo): condições financeiras × lucro das empresas, EUA e Brasil.
 * Dados prontos em dados-publicos/relogio-ciclo.json (scripts/atualizar-relogio-ciclo.mjs). As contas moram aqui e servem ao robô, à tela e aos testes.
 * Cada mês usa só o que já se sabia: o lucro entra com 3 meses de atraso (prazo do balanço). É alarme de risco, não sinal de compra ou venda. */
(function (root, fab) {
  const api = fab(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioRelogio = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const FASES = {
    fs: { n: 'Frouxo, lucro subindo', c: 'Dinheiro fácil e lucro crescendo.' },
    as: { n: 'Apertado, lucro subindo', c: 'O lucro cresce, mas o dinheiro ficou caro.' },
    ac: { n: 'Apertado, lucro caindo', c: 'Fase de estresse: dinheiro caro e lucro menor.' },
    fc: { n: 'Frouxo, lucro caindo', c: 'O dinheiro já aliviou, o lucro ainda não.' }
  };
  const fase = (x, y) => (!fin(x) || !fin(y) ? null : (x >= 0 ? 'f' : 'a') + (y >= 0 ? 's' : 'c'));
  const soma = (ym, k) => { const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + k; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
  const med = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const dp = (a) => { const m = med(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
  /** Quanto o último valor está acima ou abaixo da média da janela, em desvios. Sinal trocado: positivo = mais frouxo. */
  function folga(jan) { if (jan.length < 12 || jan.some((v) => !fin(v))) return null; const s = dp(jan); return s > 0 ? -(jan[jan.length - 1] - med(jan)) / s : null; }
  /** 12 meses seguintes a partir do fechamento do mês: variação e maior queda abaixo daquele preço. Mês sem 12 meses completos fica fora. */
  function seguinte(diario, ym) {
    const ate = soma(ym, 12), ult = diario[diario.length - 1]?.[0].slice(0, 7); if (!ult || ult <= ate) return null;
    let i = -1, f = -1; for (let k = 0; k < diario.length; k++) { const m = diario[k][0].slice(0, 7); if (m <= ym) i = k; if (m <= ate) f = k; else break; }
    if (i < 0 || diario[i][0].slice(0, 7) !== ym) return null; let mn = 0; for (let k = i; k <= f; k++) mn = Math.min(mn, diario[k][1] / diario[i][1] - 1);
    return { r: (diario[f][1] / diario[i][1] - 1) * 100, q: mn * 100 };
  }
  /** pontos: [{ m, x, y, r?, q? }] → média por fase, com meses e episódios (vezes em que a fase começou). */
  function porFase(pts) {
    const o = {}, t = { n: 0, r: 0, q: 0 }; let ant = null;
    for (const p of pts) { const f = fase(p.x, p.y); if (!f || !fin(p.q)) { ant = null; continue; } const a = (o[f] = o[f] || { n: 0, ep: 0, r: 0, q: 0 }); a.n++; a.r += p.r; a.q += p.q; if (f !== ant) a.ep++; ant = f; t.n++; t.r += p.r; t.q += p.q; }
    for (const a of [...Object.values(o), t]) if (a.n) { a.r /= a.n; a.q /= a.n; }
    /* "Separou" só quando a fase de estresse teve a pior queda média e passou da média geral em 3 pontos ou mais. */
    const pior = Object.entries(o).sort((a, b) => a[1].q - b[1].q)[0];
    return { fases: o, todos: t, separa: !!pior && pior[0] === 'ac' && t.q - pior[1].q >= 3 };
  }
  /** Meses mais parecidos com hoje: distância nas duas medidas, um por ano, a pelo menos 24 meses de hoje. */
  function parecidos(pts, q = 6) {
    const h = pts[pts.length - 1], lim = soma(h.m, -24), base = pts.filter((p) => fin(p.x) && fin(p.y)), cy = (v) => Math.max(-60, Math.min(60, v)), sx = dp(base.map((p) => p.x)), sy = dp(base.map((p) => cy(p.y))), anos = new Set();
    return base.filter((p) => p.m <= lim && fin(p.r)).map((p) => ({ ...p, d: Math.hypot((p.x - h.x) / sx, (cy(p.y) - cy(h.y)) / sy) })).sort((a, b) => a.d - b.d).filter((p) => { const a = p.m.slice(0, 4); if (anos.has(a)) return false; anos.add(a); return true; }).slice(0, q).sort((a, b) => a.m.localeCompare(b.m));
  }

  /* ---------- tela ---------- */
  const api30 = { pintor: null }; // v1730: no Terminal, quem redesenha é a janela dele
  const d = w.document, ST = { pais: 'eua', i: -1, tm: 0, dados: null, voo: null, volta: 0, erro: false };
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mes = (m) => MES[+m.slice(5) - 1] + '/' + m.slice(2, 4);
  const nb = (v, c = 1) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—'), pc = (v, c = 1) => (fin(v) ? (v > 0 ? '+' : '') + nb(v, c) + '%' : '—');
  const W = 640, H = 460, M = 66, X = (x) => M + ((Math.max(-3.5, Math.min(3.5, x)) + 3.5) / 7) * (W - M - 14), Y = (y) => 14 + ((60 - Math.max(-60, Math.min(60, y))) / 120) * (H - 56);
  const caminho = (p, a, b) => { let s = ''; for (let i = Math.max(0, a); i <= b; i++) s += (s ? 'L' : 'M') + X(p[i].x).toFixed(1) + ' ' + Y(p[i].y).toFixed(1); return s; };
  const CSS = `.rc{display:grid;gap:16px;min-width:0}.rc>*,.rc-duo>*{min-width:0}.rc-duo{display:grid;gap:16px;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)}.rc section{background:var(--gf-l1);border:1px solid var(--gf-bd);border-radius:var(--tm-raio,16px);padding:16px;color:var(--gf-tx)}.rc.rc.rc h3{font-size:16px!important;margin:0 0 4px!important;padding:0;color:var(--gf-tx)}.rc p{margin:0 0 8px;color:var(--gf-tx2);font-size:14px;line-height:1.5}.rc small{color:var(--gf-mut);font-size:12px;line-height:1.5}.rc-seg{display:inline-flex;gap:4px;background:var(--gf-l2);border-radius:var(--tm-raio,999px);padding:4px}.rc .rc-seg button,.rc .rc-play{min-height:40px;border-radius:var(--tm-raio,999px)!important;border:0!important;padding:0 18px!important;font-weight:600;font-size:14px!important;background:transparent!important;color:var(--gf-tx)!important;cursor:pointer;box-shadow:none!important}.rc .rc-seg button[aria-pressed=true],.rc .rc-play{background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important}.rc svg text{fill:var(--gf-tx2);font-size:14px}.rc svg .q{font-weight:700;fill:var(--gf-tx)}.rc-ctl{display:flex;gap:12px;align-items:center;margin-top:10px}.rc-ctl input{flex:1;min-width:0;height:40px;accent-color:var(--gf-ac)}.rc-mes{font:700 22px/1.1 var(--gf-mono);min-width:86px;text-align:right;font-variant-numeric:tabular-nums}.rc-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.rc-kpi div{background:var(--gf-l2);border-radius:var(--tm-raio,12px);padding:10px 12px}.rc-kpi b{display:block;font:700 20px/1.3 var(--gf-mono);font-variant-numeric:tabular-nums}.rc-fase{font-size:22px;font-weight:700;line-height:1.25;margin:2px 0 4px}.rc-b{display:grid;grid-template-columns:minmax(0,170px) minmax(0,1fr) 64px;gap:10px;align-items:center;font-size:14px;padding:7px 0;border-top:1px solid var(--gf-bd)}.rc-b i{display:block;height:14px;border-radius:var(--tm-raio,4px);background:var(--gf-mut)}.rc-b.rc-hoje i{background:var(--gf-ac)}.rc-b.rc-hoje b{color:var(--gf-tx)}.rc-b span:last-child{text-align:right;font-family:var(--gf-mono);font-variant-numeric:tabular-nums}.rc.rc.rc table{width:100%;min-width:0!important;border-collapse:collapse;font-size:14px}.rc.rc.rc th{font-size:12px!important;color:var(--gf-mut)!important;background:none!important;text-transform:none!important;letter-spacing:0!important;font-weight:600;text-align:right!important;padding:6px 4px!important;white-space:normal!important;position:static!important}.rc.rc.rc td{background:none!important;box-shadow:none!important;text-align:right;padding:8px 4px!important;white-space:nowrap;border-top:1px solid var(--gf-bd);font-family:var(--gf-mono);font-variant-numeric:tabular-nums}.rc.rc.rc th:first-child,.rc.rc.rc td:first-child{text-align:left!important}.rc-vivo{display:flex;flex-wrap:wrap;gap:8px}.rc-vivo span{background:var(--gf-l2);border-radius:var(--tm-raio,12px);padding:8px 12px;font-size:13px;color:var(--gf-tx2)}.rc-vivo b{font-family:var(--gf-mono);color:var(--gf-tx);font-variant-numeric:tabular-nums;margin-left:6px}.rc-aviso{background:var(--gf-l2);border-radius:var(--tm-raio,12px);padding:12px;margin-top:14px}.rc-aviso p{margin:0}.rc button:focus-visible,.rc input:focus-visible{outline:2px solid var(--gf-ac);outline-offset:2px}@media(max-width:900px){.rc-duo{grid-template-columns:minmax(0,1fr)}}@media(max-width:520px){.rc svg text{font-size:23px}.rc-b{grid-template-columns:minmax(0,120px) minmax(0,1fr) 58px}}`;
  function carregar() {
    if (ST.dados || ST.voo || Date.now() < ST.volta) return; // falhou: só tenta de novo depois de 20 s
    ST.erro = false;
    ST.voo = w.fetch('dados-publicos/relogio-ciclo.json').then((r) => { if (!r.ok) throw Error('HTTP'); return r.json(); }).then((j) => { ST.dados = j; }, () => { ST.erro = true; ST.volta = Date.now() + 20000; }).then(() => { ST.voo = null; repinta(); });
  }
  const P = () => ST.dados?.[ST.pais], atual = (p) => (ST.i < 0 || ST.i >= p.pontos.length ? p.pontos.length - 1 : ST.i);
  function relogio(p) {
    const n = p.pontos, i = atual(p), u = n[i], cx = X(0), cy = Y(0), v = [-40, -20, 0, 20, 40];
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Relógio do ciclo, ${mes(u.m)}: ${FASES[fase(u.x, u.y)].n}" data-gp-off style="width:100%;display:block">
      <rect x="${M}" y="14" width="${W - M - 14}" height="${H - 56}" rx="8" fill="var(--gf-l2)"/><rect x="${M}" y="${cy}" width="${cx - M}" height="${Y(-60) - cy}" fill="var(--gf-perda,#ef4444)" opacity=".1"/>
      ${v.map((q) => `<text x="${M - 6}" y="${Y(q) + 5}" text-anchor="end">${nb(q, 0)}%</text>`).join('')}<line x1="${M}" x2="${W - 14}" y1="${cy}" y2="${cy}" stroke="var(--gf-mut)"/><line x1="${cx}" x2="${cx}" y1="14" y2="${Y(-60)}" stroke="var(--gf-mut)"/>
      <path d="${caminho(n, 0, n.length - 1)}" fill="none" stroke="var(--gf-mut)" stroke-width="1" opacity=".38"/>
      <path data-rc-rastro d="${caminho(n, i - 24, i)}" fill="none" stroke="var(--gf-ac)" stroke-width="2.6" stroke-linejoin="round"/><circle data-rc-ponto cx="${X(u.x)}" cy="${Y(u.y)}" r="7" fill="var(--gf-ac)" stroke="var(--gf-l1)" stroke-width="2"/>
      <text class="q" x="${M + 10}" y="36">Apertado, lucro sobe</text><text class="q" x="${W - 24}" y="36" text-anchor="end">Frouxo, lucro sobe</text><text class="q" x="${M + 10}" y="${Y(-60) - 12}">Apertado, lucro cai</text><text class="q" x="${W - 24}" y="${Y(-60) - 12}" text-anchor="end">Frouxo, lucro cai</text>
      <text x="${cx}" y="${H - 12}" text-anchor="middle">← dinheiro mais caro · mais fácil →</text></svg>`;
  }
  /* v1708: preço único do app (DiarioMarketData e DiarioPreco; Treasury pelo registro de taxas). TRM.melhorPx não conhece índice, juro nem câmbio. */
  function precoVivo(k) {
    if (k === 'US10Y') { try { const r = ((typeof CQ !== 'undefined' ? CQ : w.CQ)?.d?.jur?.itens || []).find((x) => x.s === 'TVC:US10Y'); if (r?.px > 0) return { px: +r.px }; } catch {} const t = w.DiarioDados?.macro?.us10y?.(); return t?.v > 0 ? { px: t.v } : null; }
    if (/^DI1/.test(k)) { // v1710: a lista de juros de Cotações traz o contrato como DI1F28 ou DI1F2028
      try { const L = (typeof CQ !== 'undefined' ? CQ : w.CQ)?.d?.jur?.itens || [], longo = k.slice(0, 4) + '20' + k.slice(4), r = L.find((x) => [x.c, x.s].some((v) => { const t = String(v || '').toUpperCase().split(':').pop(); return t === k || t === longo; })); if (r?.px > 0) return { px: +r.px }; } catch {}
    }
    for (const f of [w.DiarioMarketData, w.DiarioPreco]) { try { const q = f?.get?.(k); if (q?.px > 0) return { px: +q.px, d1: [q.d1, q.var, q.chg].find((v) => v != null && v !== '' && Number.isFinite(+v)) }; } catch {} }
    return null;
  }
  /* v1710: abrindo direto no relógio, os juros ainda não tinham sido pedidos por nenhuma tela. Uma vez por abertura, pelos leitores que o app já tem. */
  let pediuJuros = false;
  function pedirJuros() {
    if (pediuJuros || w.DIARIO_DEMO) return; pediuJuros = true;
    const v = []; try { v.push(w.DiarioDados?.carregar?.()); } catch {} try { if (typeof cqCarrega === 'function') v.push(cqCarrega('jur', false)); } catch {}
    Promise.allSettled(v).then(repinta);
  }
  function vivo() {
    pedirJuros();
    const L = ST.pais === 'eua' ? [['S&P 500', '^GSPC', 0], ['VIX', '^VIX', 2], ['Juro de 10 anos', 'US10Y', 2, '%'], ['Dólar (DXY)', 'DX-Y.NYB', 2]] : [['Ibovespa', '^BVSP', 0], ['Dólar', 'BRL=X', 3], ['DI jan/28', 'DI1F28', 2, '%'], ['DI jan/31', 'DI1F31', 2, '%']];
    return L.map(([n, k, c, u]) => { const q = precoVivo(k), v = q && !u && q.d1 != null ? +q.d1 : null; return q ? `<span>${n}<b>${nb(q.px, c)}${u || ''}</b>${v != null ? `<b class="${v >= 0 ? 'g' : 'r'}">${pc(v, 2)}</b>` : ''}</span>` : ''; }).join('');
  }
  function muda(p) {
    const u = p.pontos[p.pontos.length - 1], f = fase(u.x, u.y), a = [];
    a.push(u.y >= 0 ? `o lucro de 12 meses passar a cair (hoje ${pc(u.y)})` : `o lucro de 12 meses voltar a crescer (hoje ${pc(u.y)})`);
    a.push(`o índice de condições ${u.x < 0 ? 'cair abaixo' : 'subir acima'} de ${nb(p.vira, 2)} (hoje ${nb(p.nivel, 2)})`);
    return `<p><b style="color:var(--gf-tx)">Muda de fase se:</b> ${a.join(', ou se ')}.${f === 'as' ? ' O alarme é o lucro cair com o dinheiro ainda apertado.' : ''}</p>`;
  }
  const corSeg = (on) => `border-radius:var(--tm-raio,999px)!important;background:var(${on ? '--gf-ac' : '--gf-l2'})!important;color:var(${on ? '--gf-ac-ink' : '--gf-tx'})!important`;
  function html() {
    carregar(); const p = P();
    if (!p) return `<style>${CSS}</style><div class="rc"><section><p>${ST.erro ? 'Não consegui abrir o relógio. Confira a internet e toque em Atualizar.' : 'Carregando o relógio do ciclo…'}</p></section></div>`;
    const br = ST.pais === 'br', n = p.pontos, u = n[n.length - 1], i = atual(p), F = p.teste, f = fase(u.x, u.y), mx = Math.min(...Object.values(F.fases).map((x) => x.q)), v = vivo(), ini = n.find((x) => fin(x.q)), fim = [...n].reverse().find((x) => fin(x.q));
    return `<style>${CSS}</style><div class="rc" data-rc-raiz data-noclaro>
      <div><div class="rc-seg" role="group" aria-label="País"><button type="button" data-rc-pais="eua" aria-pressed="${!br}" style="${corSeg(!br)}">Estados Unidos</button><button type="button" data-rc-pais="br" aria-pressed="${br}" style="${corSeg(br)}">Brasil</button></div></div>
      <div class="rc-duo"><section><h3>Relógio do ciclo · ${br ? 'Brasil' : 'Estados Unidos'}</h3><p>Lucro das empresas em 12 meses (altura) e condições financeiras (lado), mês a mês desde ${n[0].m.slice(0, 4)}.</p>${relogio(p)}
        <div class="rc-ctl"><button type="button" class="rc-play" style="background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;border-radius:var(--tm-raio,999px)!important" data-rc-play aria-label="Tocar a linha do tempo">${ST.tm ? 'Pausar' : 'Tocar'}</button><input type="range" min="0" max="${n.length - 1}" value="${i}" data-rc-barra aria-label="Mês do relógio" aria-valuetext="${mes(n[i].m)}"><span class="rc-mes" data-rc-mes>${mes(n[i].m)}</span></div>
        <small data-rc-leg>${legenda(n[i])}</small></section>
      <section><small>FASE DE HOJE · ${mes(u.m)}</small><div class="rc-fase">${FASES[f].n}</div><p>${FASES[f].c}</p>
        <div class="rc-kpi"><div><small>Lucro em 12 meses</small><b>${pc(u.y)}</b><small>até ${p.lucroAte}</small></div><div><small>Condições financeiras</small><b>${nb(u.x, 2)}</b><small>${u.x < 0 ? 'mais apertadas' : 'mais frouxas'} que a média de 12 meses</small></div></div>
        ${muda(p)}${br && fin(p.semPV) ? `<p>Sem Petrobras e Vale, o lucro ${p.semPV >= 0 ? 'sobe' : 'cai'} ${nb(Math.abs(p.semPV))}%.</p>` : ''}<div data-rc-agora${v ? '' : ' hidden'}><small>AGORA NO MERCADO</small><div class="rc-vivo" data-rc-vivo style="margin-top:6px">${v}</div></div><div class="rc-aviso"><h3>${F.separa ? 'Serve como alarme de risco' : 'Aqui o relógio só mostra a posição'}</h3><p>${F.separa ? `No histórico, a fase de estresse teve quedas maiores: ${nb(F.fases.ac.q)}% na média, contra ${nb(F.todos.q)}% de todos os meses. Ele não separa bem quanto a bolsa rende (${pc(F.fases.ac.r)} no estresse, ${pc(F.todos.r)} na média), só o tamanho do tombo.` : `Desde ${ini.m.slice(0, 4)}, a fase de estresse não teve as maiores quedas${F.fases.ac ? ` (${nb(F.fases.ac.q)}%, contra ${nb(F.todos.q)}% de todos os meses)` : ''}. Não use como alarme: são poucos ciclos para concluir.`}</p></div></section></div>
      <div class="rc-duo"><section><h3>Queda no caminho, por fase</h3><p>Maior queda ${br ? 'do Ibovespa' : 'do S&P 500'} nos 12 meses seguintes, na média. De ${mes(ini.m)} a ${mes(fim.m)}.</p>
        ${['fs', 'as', 'ac', 'fc'].map((k) => { const x = F.fases[k]; return x ? `<div class="rc-b${k === f ? ' rc-hoje' : ''}"><span><b>${FASES[k].n}</b><br><small>${x.n} meses, ${x.ep} ${x.ep === 1 ? 'vez' : 'vezes'}${k === f ? ' · fase de hoje' : ''}</small></span><i style="width:${Math.max(3, (x.q / mx) * 100)}%"></i><span>${nb(x.q)}%</span></div>` : ''; }).join('')}
        <div class="rc-b"><span>Todos os meses</span><i style="width:${(F.todos.q / mx) * 100}%;opacity:.5"></i><span>${nb(F.todos.q)}%</span></div></section>
      <section><h3>Meses parecidos com hoje</h3><p>O que a bolsa fez nos 12 meses seguintes. São ${p.parecidos.length} casos: mostra a dispersão, não uma previsão.</p><table><thead><tr><th scope="col">Mês</th><th scope="col">Lucro</th><th scope="col">Bolsa depois</th><th scope="col">Maior queda</th></tr></thead><tbody>${p.parecidos.map((x) => `<tr><td>${mes(x.m)}</td><td>${pc(x.y, 0)}</td><td class="${x.r >= 0 ? 'g' : 'r'}">${pc(x.r)}</td><td>${nb(x.q)}%</td></tr>`).join('')}</tbody></table></section></div>
      <section><h3>Como é feito</h3>
        <small>${p.metodo} Os meses se sobrepõem, então o número de vezes vale mais que o de meses. Não é recomendação de compra ou venda. Atualizado em ${new Date(ST.dados.gerado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Ideia do relógio: Raphael Figueredo; contas próprias com dados públicos.</small></section></div>`;
  }
  const legenda = (u) => `${FASES[fase(u.x, u.y)].n}. Lucro ${pc(u.y)}, condições ${nb(u.x, 2)}.${fin(u.r) ? ` Nos 12 meses seguintes a bolsa fez ${pc(u.r)}, com queda máxima de ${nb(u.q)}%.` : ''}`;
  function repinta() { try { if (api30.pintor) api30.pintor(); else w.DiarioExtremos?.repinta?.(); } catch {} }
  /** Move o ponto sem redesenhar a tela. */
  function mover(i) {
    const p = P(), r = d.querySelector('[data-rc-raiz]'); if (!p || !r) return parar(); ST.i = i; const u = p.pontos[i], q = (s) => r.querySelector(s);
    q('[data-rc-rastro]').setAttribute('d', caminho(p.pontos, i - 24, i)); const c = q('[data-rc-ponto]'); c.setAttribute('cx', X(u.x)); c.setAttribute('cy', Y(u.y)); q('[data-rc-mes]').textContent = mes(u.m); q('[data-rc-leg]').textContent = legenda(u);
    const b = q('[data-rc-barra]'); b.value = i; b.setAttribute('aria-valuetext', mes(u.m));
  }
  function parar() { clearInterval(ST.tm); ST.tm = 0; const b = d.querySelector('[data-rc-play]'); if (b) { b.textContent = 'Tocar'; b.setAttribute('aria-label', 'Tocar a linha do tempo'); } }
  function tocar() {
    const n = P().pontos.length; if (ST.tm) return parar(); if (ST.i < 0 || ST.i >= n - 1) mover(0);
    ST.tm = setInterval(() => { if (!d.querySelector('[data-rc-raiz]') || d.hidden) return parar(); const i = ST.i + 1; mover(i); if (i >= n - 1) { ST.i = -1; parar(); } }, 90); const b = d.querySelector('[data-rc-play]'); b.textContent = 'Pausar'; b.setAttribute('aria-label', 'Pausar a linha do tempo');
  }
  if (d?.addEventListener) {
    d.addEventListener('click', (e) => { const b = e.target.closest?.('[data-rc-pais],[data-rc-play]'); if (!b) return; if (b.dataset.rcPais) { parar(); ST.pais = b.dataset.rcPais; ST.i = -1; repinta(); d.querySelector(`[data-rc-pais="${ST.pais}"]`)?.focus({ preventScroll: true }); } else tocar(); });
    d.addEventListener('input', (e) => { if (!e.target.matches?.('[data-rc-barra]')) return; parar(); mover(+e.target.value); });
    /* Preço ao vivo só com a tela aberta; lê o que o app já tem na memória, sem pedido novo. */
    setInterval(() => { const v = d.hidden ? null : d.querySelector('[data-rc-vivo]'); if (!v) return; const h = vivo(); if (h && h !== v.__h) { v.__h = h; v.innerHTML = h; v.parentNode.hidden = false; } }, 5000);
  }
  return { VERSAO: 1707, FASES, fase, folga, seguinte, porFase, parecidos, soma, html, vivo, pintarCom: (f) => { api30.pintor = f; }, _st: ST };
});
