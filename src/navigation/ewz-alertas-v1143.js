/* v1143 — Atividade incomum nas opções do EWZ (Cboe pública, atraso de 15 min).
 * Regras objetivas e visíveis (nada de "volume alto" sem número):
 *  1. Volume acima do open interest: vol >= 2× OI, vol >= 500 contratos e prêmio >= US$ 250 mil (abertura provável).
 *  2. Bloco grande de prêmio: uma série com prêmio negociado >= US$ 1 milhão no dia.
 *  3. Virada put/call: razão put/call do volume do dia >= 1,5× ou <= 0,67× a razão do open interest
 *     (posição já existente), com pelo menos 5.000 contratos negociados no dia.
 * Só lê o que o Fluxo EWZ já baixou da Cloudflare (FLW.d). Nenhuma consulta nova, nada no Supabase, sem polling (só um reposicionamento único 0,8 s depois de cada render).
 * Aviso no celular: uma vez por sinal por dia, só com o app aberto e o alerta "EWZ" ligado (NP.on.ewz).
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioEwzAlertas) return;
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const R = { volOi: 2, volMin: 500, premVolOi: 250e3, bloco: 1e6, pcFator: 1.5, pcVolMin: 5000 };
  const n = x => (Number.isFinite(+x) ? +x : null);
  const us = v => 'US$ ' + (Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil');
  const f2 = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dm = v => String(v || '').slice(8, 10) + '/' + String(v || '').slice(5, 7);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const serie = x => `${x.t === 'C' ? 'CALL' : 'PUT'} ${f2(+x.k)} (${dm(x.venc)})`;
  const ladoTxt = l => (l === 'C' ? 'provável compra' : l === 'V' ? 'provável venda' : 'no meio do spread');

  /* Função pura: recebe a resposta de /v1/ewz e devolve os sinais. */
  function avalia(d) {
    if (!d || d.status === 'sem_feed_opcoes' || !(n(d.spot) > 0)) return [];
    const out = [], vistos = new Set();
    const lista = [...(Array.isArray(d.top) ? d.top : []), ...(Array.isArray(d.boletas) ? d.boletas : [])];
    for (const x of lista) {
      const vol = n(x.vol), oi = n(x.oi), pr = n(x.premio);
      if (!x.s || vistos.has(x.s) || vol == null || pr == null) continue;
      if (oi != null && vol >= R.volMin && vol >= R.volOi * Math.max(oi, 1) && pr >= R.premVolOi) {
        vistos.add(x.s);
        out.push({ k: 'voi:' + x.s, tipo: 'Volume acima do OI', forca: vol / Math.max(oi, 1), txt: `${serie(x)}: ${vol.toLocaleString('pt-BR')} contratos contra OI de ${oi.toLocaleString('pt-BR')} (${f2(vol / Math.max(oi, 1))}×), prêmio ${us(pr)}, ${ladoTxt(x.lado)}` });
      }
    }
    for (const x of lista) {
      const pr = n(x.premio);
      if (!x.s || vistos.has(x.s) || pr == null || pr < R.bloco) continue;
      vistos.add(x.s);
      out.push({ k: 'blk:' + x.s, tipo: 'Bloco de prêmio', forca: pr / R.bloco, txt: `${serie(x)}: prêmio ${us(pr)} no dia, ${ladoTxt(x.lado)}${n(x.vol) != null ? ' · ' + (+x.vol).toLocaleString('pt-BR') + ' contratos' : ''}` });
    }
    const pcV = n(d.pcVol), pcO = n(d.pcOi), volT = (n(d.volC) || 0) + (n(d.volP) || 0);
    if (pcV != null && pcO > 0 && volT >= R.pcVolMin) {
      const fator = pcV / pcO;
      if (fator >= R.pcFator || fator <= 1 / R.pcFator)
        out.push({ k: 'pc:' + (fator > 1 ? 'put' : 'call'), tipo: 'Virada put/call', forca: fator > 1 ? fator : 1 / fator, txt: `Put/call do volume ${f2(pcV)} contra ${f2(pcO)} do open interest (${f2(fator)}×): o dia está ${fator > 1 ? 'mais defensivo (puts)' : 'mais comprado em calls'} que a posição existente · ${volT.toLocaleString('pt-BR')} contratos` });
    }
    return out.sort((a, b) => b.forca - a.forca).slice(0, 6);
  }

  const atrasoTxt = d => (d && d.atraso_min ? 'atrasado ' + d.atraso_min + ' min · Cboe' : 'Cboe');
  const regrasTxt = `Regras: volume ≥ ${R.volOi}× OI (mín. ${R.volMin} contratos e ${us(R.premVolOi)}), bloco ≥ ${us(R.bloco)} por série, put/call do dia ≥ ${f2(R.pcFator)}× ou ≤ ${f2(1 / R.pcFator)}× a do OI (mín. ${R.pcVolMin.toLocaleString('pt-BR')} contratos). Frequência não é garantia de direção.`;

  function cartao(d) {
    const s = avalia(d);
    if (!d || d.status === 'sem_feed_opcoes') return '';
    const quando = d.gerado ? new Date(d.gerado).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    const corpo = s.length
      ? s.map(x => `<li><b>${esc(x.tipo)}</b> · ${esc(x.txt)}</li>`).join('')
      : '<li class="mut">Nenhuma série passou dos limites abaixo agora.</li>';
    return `<div class="card ewz143" id="ewz143"><div class="top"><b>Atividade incomum nas opções</b><span class="chip ewz143-atraso">${esc(atrasoTxt(d))}${quando ? ' · ' + quando : ''}</span></div><ul class="ewz143-l">${corpo}</ul><div class="sm mut">${esc(regrasTxt)}</div></div>`;
  }

  function resumo(d) {
    const s = avalia(d);
    if (!s.length) return '';
    return `<div style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><span style="width:22px;text-align:center">🐋</span><div style="flex:1"><span class="sm mut">Opções do EWZ (${esc(atrasoTxt(d))})</span><div style="font-weight:600">${esc(s[0].tipo + ': ' + s[0].txt)}${s.length > 1 ? ' <span class="mut sm">+' + (s.length - 1) + ' sinal(is) no Fluxo EWZ</span>' : ''}</div></div></div>`;
  }

  function avisa(d) {
    if (!g(() => NP.on.ewz, false) || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const s = avalia(d); if (!s.length) return;
    const dia = String(d.ny?.dia || new Date().toISOString().slice(0, 10)), chave = 'diario-ewz143-' + dia;
    let ja = []; try { ja = JSON.parse(localStorage.getItem(chave) || '[]'); } catch {}
    const novos = s.filter(x => !ja.includes(x.k)); if (!novos.length) return;
    try { localStorage.setItem(chave, JSON.stringify([...ja, ...novos.map(x => x.k)].slice(-60))); } catch {}
    const corpo = novos.slice(0, 3).map(x => x.txt).join(' · ').slice(0, 230);
    const titulo = '🐋 EWZ: ' + novos[0].tipo.toLowerCase() + ' (' + atrasoTxt(d) + ')';
    g(() => navigator.serviceWorker.ready.then(r => r.showNotification(titulo, { body: corpo, tag: 'ewz143-' + dia, data: { go: 'mercado', r: 'ewz' } })).catch(() => null), null);
  }

  // Liga nos pontos que já existem (sem novas consultas).
  try {
    if (typeof flwHtml === 'function') {
      const antes = flwHtml;
      flwHtml = function () {
        const h = antes.apply(this, arguments);
        const c = g(() => cartao(FLW.d), '');
        return c ? h.replace('<div id="flwbox">', '<div id="flwbox">' + c) : h;
      };
    }
  } catch {}
  try {
    if (typeof flwCarrega === 'function') {
      const antes = flwCarrega;
      flwCarrega = async function () {
        const r = await antes.apply(this, arguments);
        g(() => avisa(FLW.d), null);
        return r;
      };
    }
  } catch {}
  try {
    if (typeof apHtml === 'function') {
      const antes = apHtml;
      apHtml = function () {
        const h = antes.apply(this, arguments);
        const d = g(() => (flwFresco() ? FLW.d : null), null), r = d ? resumo(d) : '';
        return r ? h.replace(/(<div class="card" id="apc"><div class="top">[\s\S]*?<\/div>)/, '$1' + r) : h;
      };
    }
  } catch {}

  /* Atalho em Mercado › Cotações (logo depois do radar): abre o Fluxo EWZ e resume os sinais já carregados. */
  function atalho() {
    if (g(() => tab, '') !== 'mercado' || g(() => MKT.tab, '') !== 'cq') return;
    const radar = doc.getElementById('m406-radar-details'), monitor = doc.querySelector('#app section.market-monitor'); if (!radar && !monitor) return;
    const d = g(() => (flwFresco() ? FLW.d : null), null), s = d ? avalia(d) : [];
    const txt = s.length ? s[0].tipo + ': ' + s[0].txt + (s.length > 1 ? ' · +' + (s.length - 1) : '') : 'Net premium, boletas, open interest, volatilidade e alertas de atividade incomum · Cboe, atrasado 15 min';
    let el = doc.getElementById('ewz143-atalho');
    if (!el) {
      el = doc.createElement('button'); el.type = 'button'; el.id = 'ewz143-atalho'; el.className = 'ewz143-atalho';
      el.dataset.navroute = 'mercado:fl';
      el.addEventListener('click', e => { e.preventDefault(); if (root.DIARIO_NAV?.navigate) root.DIARIO_NAV.navigate('mercado:fl'); else { try { MKT.tab = 'fl'; } catch {} g(() => irPara('mercado')); } scrollTo(0, 0); });
    }
    const h = `<span class="ewz143-at-t">🐋 Fluxo de opções do EWZ${s.length ? ' <b class="chip am">' + s.length + (s.length > 1 ? ' sinais' : ' sinal') + '</b>' : ''}</span><span class="ewz143-at-s">${esc(txt)}</span>`;
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
    if (radar) { if (radar.nextElementSibling !== el) radar.after(el); } else if (monitor.previousElementSibling !== el) monitor.before(el);
  }
  /* Research › Opções: a aba ativa fica visível na barra rolável do celular. */
  function abaOpcoes() {
    if (g(() => tab, '') !== 'opgrade') return;
    doc.querySelectorAll('[data-dt393-route="analises"]').forEach(x => { x.classList.add('on'); x.setAttribute('aria-current', 'page'); });
    const b = doc.querySelector('[data-an-sub="opcoes"]'), bar = b?.parentElement;
    if (b && bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2);
  }
  root.TraderUI?.onRender?.('ewz-alertas-v1143', () => { g(atalho, null); g(abaOpcoes, null); setTimeout(() => { g(atalho, null); g(abaOpcoes, null); }, 800); }); // uma repetição curta: o radar de Cotações é montado logo depois do render

  root.DiarioEwzAlertas = Object.freeze({ VERSION: 'v1143', REGRAS: R, avalia, cartao, resumo });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
