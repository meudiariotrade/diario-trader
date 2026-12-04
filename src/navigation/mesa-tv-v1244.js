/* v1244 — Mesa de notícias + TV de Mercado no Início.
 * - Lê /v1/mesa e /v1/agenda da Cloudflare (cache de borda de 60 s). Nada no Supabase.
 * - Sem polling: busca ao entrar no Início ou em Mercado › Notícias, no máximo a cada 2 min, e só com a aba visível.
 * - Nota de importância calculada no servidor por regras visíveis; a IA só escreve resumo e "por que importa".
 * - TV: no PC abre tocando sem som; no celular mostra o card AO VIVO e toca ao tocar. Ao sair do Início o vídeo é desmontado.
 */
(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioMesaTV) return;
  const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const g = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch { return fb; } };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hora = x => { const d = new Date(x); return Number.isFinite(+d) ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : ''; };
  const celular = () => !!root.matchMedia?.('(max-width: 860px)').matches;
  const CANAIS = [
    { id: 'bmc', nome: 'BM&C News', lingua: 'Português', canal: 'UCoja0MNI4SIvXqJR3szbSfw', link: 'https://www.youtube.com/c/BMCNEWStv/live' },
    { id: 'bloomberg', nome: 'Bloomberg TV', lingua: 'Inglês', canal: 'UCIALMKvObZNtJ6AmdCLP7Lg', link: 'https://www.youtube.com/@markets/live' },
    { id: 'times', nome: 'Times Brasil | CNBC', lingua: 'Português', canal: '', link: 'https://www.youtube.com/@otimesbrasil/live' },
    { id: 'link', nome: '🔗 Colar link', lingua: 'YouTube no app', canal: '', link: '' },
  ];
  function extrairYoutubeId(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
      const h = u.hostname.replace(/^www\./i, '').toLowerCase();
      if (h === 'youtu.be') { const id = u.pathname.split('/').filter(Boolean)[0] || ''; return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : ''; }
      if (h.endsWith('youtube.com')) {
        const v = u.searchParams.get('v');
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
        const parts = u.pathname.split('/').filter(Boolean);
        if (['live', 'embed', 'shorts'].includes(parts[0]) && /^[A-Za-z0-9_-]{11}$/.test(parts[1] || '')) return parts[1];
      }
    } catch {}
    return '';
  }
  const st = { mesa: null, agenda: null, em: 0, carregando: null, tocando: false, canal: 'bmc', corte: 60, aberto: '', customUrl: '', customId: '', linkErr: '' };
  try {
    const c = JSON.parse(localStorage.getItem('diario-mesa-v1244') || '{}');
    if (CANAIS.some(x => x.id === c.canal)) st.canal = c.canal;
    if (c.corte >= 40 && c.corte <= 90) st.corte = c.corte;
    if (typeof c.customUrl === 'string') { st.customUrl = c.customUrl.slice(0, 300); st.customId = extrairYoutubeId(st.customUrl); }
  } catch {}
  const salva = () => { try { localStorage.setItem('diario-mesa-v1244', JSON.stringify({ canal: st.canal, corte: st.corte, customUrl: st.customUrl })); } catch {} };

  async function carrega(forca) {
    if (doc.hidden || root.DIARIO_DEMO) return;
    // Com dados: no máximo a cada 2 min. Depois de falha: espera 1 min (nunca repete em laço).
    if (!forca && Date.now() - st.em < (st.mesa ? 120000 : 60000)) return;
    if (st.carregando) return st.carregando;
    st.em = Date.now();
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 12000);
    st.carregando = (async () => {
      try {
        const [m, a] = await Promise.all([
          fetch(BASE + '/v1/mesa', { credentials: 'omit', signal: ac.signal }).then(r => r.ok ? r.json() : null).catch(() => null),
          fetch(BASE + '/v1/agenda', { credentials: 'omit', signal: ac.signal }).then(r => r.ok ? r.json() : null).catch(() => null),
        ]);
        if (m && Array.isArray(m.itens)) st.mesa = m;
        if (a && Array.isArray(a.eventos)) st.agenda = a;
        st.em = Date.now();
      } finally { clearTimeout(t); st.carregando = null; pinta(); }
    })();
    return st.carregando;
  }

  /* ---------- números do dado (código calcula) ---------- */
  const num = s => { const m = /^([+-]?\d+(?:[.,]\d+)?)\s*([KMB%]?)/i.exec(String(s ?? '').replace(/\./g, m2 => m2).trim()); if (!m) return null; const v = Number(m[1].replace(',', '.')); return Number.isFinite(v) ? v : null; };
  function surpresa(ev) {
    const a = num(ev.atual), p = num(ev.proj);
    if (a == null || p == null) return null;
    const dif = a - p;
    return { dif, txt: (dif > 0 ? '+' : '') + dif.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' vs. projeção' };
  }
  function agendaAgora(agora = Date.now()) {
    const ev = st.agenda?.eventos || [];
    const prox = ev.filter(e => (e.imp | 0) >= 2 && Date.parse(e.em) - agora <= 30 * 60000 && agora - Date.parse(e.em) <= 45 * 60000)
      .sort((x, y) => Date.parse(x.em) - Date.parse(y.em));
    return prox.slice(0, 3);
  }
  function dadosHoje(agora = Date.now()) {
    const ev = st.agenda?.eventos || [];
    return ev.filter(e => (e.imp | 0) >= 2 && e.atual != null && e.atual !== '' && agora - Date.parse(e.em) <= 18 * 3600000 && Date.parse(e.em) <= agora)
      .sort((x, y) => Date.parse(y.em) - Date.parse(x.em)).slice(0, 4);
  }

  /* v1247: contexto ao vivo da Agenda (/v1/agenda) e Mesa (/v1/mesa) para a Áurea / Schwartz / Dalio. */
  async function contextoAoVivo(signal) {
    if (root.DIARIO_DEMO) return '';
    try {
      const fresco = st.mesa && st.agenda && (Date.now() - st.em < 120000);
      if (!fresco) {
        const ac = new AbortController();
        const tm = setTimeout(() => ac.abort(), 4500);
        const sig = signal && typeof AbortSignal?.any === 'function' ? AbortSignal.any([signal, ac.signal]) : ac.signal;
        try {
          const [m, a] = await Promise.all([
            fetch(BASE + '/v1/mesa', { credentials: 'omit', signal: sig }).then(r => r.ok ? r.json() : null).catch(() => null),
            fetch(BASE + '/v1/agenda', { credentials: 'omit', signal: sig }).then(r => r.ok ? r.json() : null).catch(() => null),
          ]);
          if (m && Array.isArray(m.itens)) st.mesa = m;
          if (a && Array.isArray(a.eventos)) st.agenda = a;
          st.em = Date.now();
        } finally { clearTimeout(tm); }
      }
      const agora = Date.now();
      const dtBr = new Date(agora).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const evs = (st.agenda?.eventos || []).filter(e => (e.imp | 0) >= 2 && Math.abs(agora - Date.parse(e.em)) <= 36 * 3600000);
      const divulgados = evs.filter(e => e.atual != null && String(e.atual).trim() !== '' && Date.parse(e.em) <= agora)
        .sort((x, y) => Date.parse(y.em) - Date.parse(x.em)).slice(0, 10);
      const proximos = evs.filter(e => (e.atual == null || String(e.atual).trim() === '') && Date.parse(e.em) >= agora - 30 * 60000)
        .sort((x, y) => Date.parse(x.em) - Date.parse(y.em)).slice(0, 5);
      const noticias = (st.mesa?.itens || []).filter(it => (it.nota | 0) >= 45).slice(0, 6);
      if (!divulgados.length && !proximos.length && !noticias.length) return '';
      const linhas = [`[DADOS AO VIVO DO APP (${dtBr} BRT) — Agenda Econômica (/v1/agenda) e Mesa de Notícias (/v1/mesa) da Cloudflare. Use os valores já divulgados abaixo como fatos reais publicados hoje; NÃO diga que não tem acesso à internet se o dado estiver listado aqui.]`];
      if (divulgados.length) {
        linhas.push('Indicadores já divulgados: ' + divulgados.map(e => {
          const s = surpresa(e);
          return `${e.p || ''} ${e.t} (${hora(e.em)}): Atual=${e.atual}` + (e.proj ? ` | Proj=${e.proj}` : '') + (e.ant ? ` | Ant=${e.ant}` : '') + (s ? ` [${s.txt}]` : '');
        }).join(' ; '));
      }
      if (proximos.length) {
        linhas.push('Próximos na agenda: ' + proximos.map(e => `${hora(e.em)} ${e.p || ''} ${e.t}` + (e.proj ? ` (proj. ${e.proj})` : '')).join(' ; '));
      }
      if (noticias.length) {
        linhas.push('Manchetes da Mesa hoje: ' + noticias.map(it => {
          const t = it.ia?.titulo_pt || it.titulo;
          const res = it.ia?.resumo ? ' — ' + String(it.ia.resumo).slice(0, 140) : '';
          const reac = it.reacao?.texto ? ' [' + String(it.reacao.texto).slice(0, 90) + ']' : '';
          return `(${it.nota}) ${t}${res}${reac}`;
        }).join(' | '));
      }
      return linhas.join('\n').slice(0, 2200);
    } catch { return ''; }
  }

  /* ---------- cards ---------- */
  const corNota = n => (n >= 75 ? 'r' : n >= 60 ? 'am' : 'mut');
  function card(it, aberto) {
    const t = it.ia?.titulo_pt || it.titulo, ativos = (it.ativos || []).slice(0, 5);
    const fontes = (it.fontes || []).filter(f => /^https:\/\//.test(f.url || '')).slice(0, 4);
    return `<article class="mtv-card${aberto ? ' on' : ''}" data-mtv-item="${esc(it.id)}">
<button type="button" class="mtv-cab" data-mtv-abre="${esc(it.id)}" aria-expanded="${aberto ? 'true' : 'false'}">
<span class="mtv-nota ${corNota(it.nota)}" title="Nota de importância (0–100) calculada por regras">${it.nota}</span>
<span class="mtv-tit">${it.aoVivo ? '<b class="mtv-vivo">AO VIVO</b> ' : ''}${esc(t)}</span>
<span class="mtv-hora">${esc(hora(it.ultima))}${it.nFontes > 1 ? ' · ' + it.nFontes + ' fontes' : ''}</span></button>
${aberto ? `<div class="mtv-corpo">
${it.ia?.resumo ? `<p><b>O que aconteceu.</b> ${esc(it.ia.resumo)}</p>` : `<p class="mut">${esc(it.titulo)}</p>`}
${it.ia?.porque ? `<p><b>Por que importa.</b> ${esc(it.ia.porque)}</p>` : ''}
${it.ia?.acompanhar ? `<p><b>Acompanhar.</b> ${esc(it.ia.acompanhar)}</p>` : ''}
${it.reacao ? `<p class="mtv-reacao"><b>Reação medida.</b> ${esc(it.reacao.texto || '')}</p>` : ''}
${ativos.length ? `<div class="mtv-chips">${ativos.map(a => `<span class="chip">${esc(a)}</span>`).join('')}</div>` : ''}
<p class="sm mut"><b>Por que essa nota:</b> ${esc((it.motivos || []).join(' · ') || 'sem sinais fortes')}.${it.ia?.resumo ? ' Texto escrito por IA a partir das fontes; confira nos links.' : ''}</p>
<div class="mtv-fontes">${fontes.map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.nome || 'Fonte')}</a>`).join('')}</div>
</div>` : ''}</article>`;
  }
  /* E4: linha do tempo do dia — dados da agenda e notícias com nota alta, com a reação medida pelo servidor. */
  const pc = x => (x == null ? '' : (x > 0 ? '+' : '') + x.toFixed(2).replace('.', ',') + '%');
  function linhaDoTempo(agora = Date.now()) {
    const hoje = new Date(agora).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), doDia = x => new Date(x).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) === hoje;
    const L = [];
    for (const e of st.agenda?.eventos || []) if ((e.imp | 0) >= 2 && doDia(e.em) && Date.parse(e.em) <= agora) L.push({ t: Date.parse(e.em), tipo: 'dado', txt: e.p + ' · ' + e.t + (e.atual ? ' ' + e.atual + (e.proj ? ' (proj. ' + e.proj + ')' : '') : '') });
    for (const it of st.mesa?.itens || []) if (it.nota >= st.corte && doDia(it.primeira || it.ultima)) L.push({ t: Date.parse(it.primeira || it.ultima), tipo: 'notícia', txt: it.ia?.titulo_pt || it.titulo, r: it.reacao });
    L.sort((a, b) => a.t - b.t);
    if (!L.length) return '';
    return `<div class="mtv-linha"><b>Linha do tempo de hoje</b><ol>${L.slice(-8).map(x => `<li><span class="mtv-hora">${esc(hora(x.t))}</span> <span class="mtv-tipo">${esc(x.tipo)}</span> ${esc(x.txt)}${x.r?.ativos ? ' ' + Object.entries(x.r.ativos).map(([k, v]) => `<span class="chip ${v.r15 > 0 ? 'g' : v.r15 < 0 ? 'r' : ''}" title="variação em 15 min; percentil ${v.percentil ?? '—'} dos últimos 5 pregões">${k === 'ibov' ? 'IBOV' : 'Dólar'} ${esc(pc(v.r15))}</span>`).join(' ') + (x.r.forte ? ' <b class="mtv-forte">reação forte</b>' : '') : ''}</li>`).join('')}</ol><p class="sm mut">Reação = variação em 15 min depois do horário, comparada com os últimos 5 pregões. Mesma janela não prova causa.</p></div>`;
  }
  function blocoMesa(limite, titulo) {
    const itens = (st.mesa?.itens || []).slice(0, limite);
    if (!st.mesa) return `<section class="card mtv-mesa" id="mtv-mesa"><b>${esc(titulo)}</b><p class="sm mut">Carregando a mesa de notícias…</p></section>`;
    const dados = dadosHoje();
    return `<section class="card mtv-mesa" id="mtv-mesa"><div class="mtv-topo"><b>${esc(titulo)}</b><span class="sm mut">atualizada ${esc(hora(st.mesa.atualizadoEm))} · aviso no celular a partir da nota ${st.corte}</span></div>
${dados.length ? `<div class="mtv-dados">${dados.map(e => { const s = surpresa(e); return `<div class="mtv-dado"><span class="mtv-pais">${esc(e.p)}</span> <b>${esc(e.t)}</b> <span class="num">${esc(e.atual)}</span>${e.proj ? ` <span class="sm mut">proj. ${esc(e.proj)}</span>` : ''}${e.ant ? ` <span class="sm mut">ant. ${esc(e.ant)}</span>` : ''}${s ? ` <span class="chip ${s.dif > 0 ? 'g' : s.dif < 0 ? 'r' : ''}">${esc(s.txt)}</span>` : ''} <span class="sm mut">${esc(hora(e.em))}</span></div>`; }).join('')}</div>` : ''}
${itens.length ? itens.map(it => card(it, st.aberto === it.id)).join('') : '<p class="sm mut">Nenhuma notícia com nota relevante agora.</p>'}
${linhaDoTempo()}
</section>`;
  }

  /* ---------- TV ---------- */
  function urlCanal(c) {
    if (c.id === 'link') return st.customId ? 'https://www.youtube.com/embed/' + encodeURIComponent(st.customId) + '?autoplay=1&mute=1&playsinline=1&rel=0' : '';
    return c.canal ? 'https://www.youtube.com/embed/live_stream?channel=' + encodeURIComponent(c.canal) + '&autoplay=1&mute=1&playsinline=1&rel=0' : '';
  }
  function blocoTV() {
    const c = CANAIS.find(x => x.id === st.canal) || CANAIS[0], agora = agendaAgora();
    const vivo = (st.mesa?.itens || []).find(x => x.aoVivo && Date.now() - Date.parse(x.ultima) < 3 * 3600000);
    const faixa = (st.mesa?.itens || []).filter(x => x.nota >= 50).slice(0, 6).map(x => esc(x.ia?.titulo_pt || x.titulo)).join('   •   ');
    const tocar = st.tocando || !celular();
    const src = urlCanal(c);
    const linkBar = (c.id === 'link' || !src)
      ? `<form class="mtv-linkbar" data-mtv-linkform="1"><input type="url" name="yt" value="${esc(st.customUrl)}" placeholder="Cole o link da live no YouTube para abrir aqui no app…" autocomplete="off" spellcheck="false"><button type="submit">▶ Abrir no app</button></form>${st.linkErr ? `<p class="sm r" style="margin:4px 0 0">${esc(st.linkErr)}</p>` : ''}`
      : '';
    return `<section class="card mtv-tv" id="mtv-tv" aria-label="TV de Mercado ao vivo">
<div class="mtv-tvtopo"><b class="mtv-vivo">AO VIVO</b> <b>TV de Mercado</b><div class="mtv-canais" role="tablist">${CANAIS.map(x => `<button type="button" role="tab" data-mtv-canal="${x.id}" aria-selected="${x.id === c.id}"${x.id === c.id ? ' class="on"' : ''}>${esc(x.nome)}</button>`).join('')}</div></div>
${agora.length ? `<div class="mtv-noar"><b>Agora/próximo:</b> ${agora.map(e => `${esc(hora(e.em))} ${esc(e.p)} · ${esc(e.t)}`).join(' · ')}</div>` : ''}
${vivo ? `<div class="mtv-noar"><b>Fala/coletiva:</b> ${esc(vivo.ia?.titulo_pt || vivo.titulo)}</div>` : ''}
${linkBar}
<div class="mtv-tela">${src ? (tocar ? `<iframe src="${esc(src)}" title="${esc(c.nome)} ao vivo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>` : `<button type="button" class="mtv-play" data-mtv-play="1">▶ Assistir ${esc(c.nome)} <span>(${esc(c.lingua)} · toca aqui no app)</span></button>`) : `<div class="mtv-play"><span>Cole o link da transmissão ao vivo acima para assistir direto aqui no app.</span></div>`}</div>
${faixa ? `<div class="mtv-faixa" aria-label="Manchetes"><div>${faixa}</div></div>` : ''}
<p class="sm mut mtv-aviso">Player embutido no app. Se o canal oficial estiver fora do ar, use <b>🔗 Colar link</b> para abrir qualquer live do YouTube aqui dentro.</p></section>`;
  }

  /* ---------- montagem ---------- */
  const tabAtual = () => g(() => tab, '');
  function pinta() {
    const app = doc.querySelector('#app:not(.v503-fantasma)') || doc.getElementById('app'); if (!app) return;
    if (tabAtual() === 'home') {
      const split = app.querySelector('.v829-home > .v829-split');
      const host = split ? split.parentElement : app.querySelector('.dt395-native-home');
      if (!host) return;
      let wrap = doc.getElementById('mtv-inicio');
      if (!wrap) { wrap = doc.createElement('div'); wrap.id = 'mtv-inicio'; wrap.className = 'mtv-inicio'; }
      if (split) { if (wrap.nextElementSibling !== split) split.before(wrap); }
      else if (wrap.parentElement !== host) host.prepend(wrap);
      if (!wrap.querySelector(':scope > .mtv-tvslot')) wrap.innerHTML = '<div class="mtv-tvslot"></div><div class="mtv-mesaslot"></div>';
      const tv = blocoTV(), tela = (/<div class="mtv-tela">([\s\S]*?)<\/div>\n/.exec(tv) || [])[1] || '';
      const slotTv = wrap.querySelector('.mtv-tvslot');
      // O player só é recriado quando muda o canal ou o "tocar"; manchetes e agenda atualizam sem reiniciar o vídeo.
      if (slotTv.dataset.tela !== tela) { slotTv.dataset.tela = tela; slotTv.dataset.h = tv; slotTv.innerHTML = tv; }
      else if (slotTv.dataset.h !== tv) {
        slotTv.dataset.h = tv; const tmp = doc.createElement('div'); tmp.innerHTML = tv;
        const velho = slotTv.querySelector('.mtv-tela'), novo = tmp.querySelector('.mtv-tela');
        if (velho && novo) novo.replaceWith(velho);
        const inpVelho = slotTv.querySelector('.mtv-linkbar input'), inpNovo = tmp.querySelector('.mtv-linkbar input');
        if (inpVelho && inpNovo && doc.activeElement === inpVelho) inpNovo.value = inpVelho.value;
        slotTv.replaceChildren(...tmp.childNodes);
      }
      const slotMesa = wrap.querySelector('.mtv-mesaslot'), mesa = blocoMesa(4, 'Mais importantes agora');
      if (slotMesa.dataset.h !== mesa) { slotMesa.dataset.h = mesa; slotMesa.innerHTML = mesa; }
      carrega(false);
    } else doc.getElementById('mtv-inicio')?.remove();
    if (tabAtual() === 'mercado' && g(() => MKT.tab, '') === 'nt') {
      const alvo = app.querySelector('#dt968-nt-head') || app.querySelector('.m406-content-host'); if (!alvo) return;
      let box = doc.getElementById('mtv-nt');
      if (!box) { box = doc.createElement('div'); box.id = 'mtv-nt'; }
      if (!box.isConnected || box.parentElement !== alvo.parentElement) alvo.after(box);
      const html = blocoMesa(15, 'Mesa de notícias · mais importantes');
      if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
      carrega(false);
    } else doc.getElementById('mtv-nt')?.remove();
  }
  doc.addEventListener('submit', e => {
    const fm = e.target.closest?.('[data-mtv-linkform]');
    if (!fm) return;
    e.preventDefault();
    const raw = String(fm.querySelector('input[name="yt"]')?.value || '').trim();
    const vid = extrairYoutubeId(raw);
    if (!vid) { st.linkErr = 'Link inválido — cole uma URL do YouTube (ex.: youtube.com/watch?v=... ou youtube.com/live/...).'; pinta(); return; }
    st.linkErr = ''; st.customUrl = raw; st.customId = vid; st.canal = 'link'; st.tocando = true;
    salva(); pinta();
  });
  doc.addEventListener('click', e => {
    const ab = e.target.closest?.('[data-mtv-abre]');
    if (ab) { e.preventDefault(); st.aberto = st.aberto === ab.dataset.mtvAbre ? '' : ab.dataset.mtvAbre; pinta(); return; }
    const ca = e.target.closest?.('[data-mtv-canal]');
    if (ca) { e.preventDefault(); st.canal = ca.dataset.mtvCanal; st.linkErr = ''; salva(); pinta(); return; }
    if (e.target.closest?.('[data-mtv-play]')) { e.preventDefault(); st.tocando = true; pinta(); }
  });
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden && (tabAtual() === 'home' || tabAtual() === 'mercado')) carrega(false); });
  // §10.4: decora a tela de forma síncrona nos ganchos de render do app (sem atrasos nem quadros adiados).
  const aoRender = () => { if (tabAtual() !== 'home') st.tocando = false; pinta(); };
  root.TraderUI?.onRender?.('mesa-tv-v1244', aoRender);
  doc.addEventListener('diario:render', aoRender);
  root.addEventListener?.('diario:render', aoRender);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', aoRender, { once: true }); else aoRender();

  root.DiarioMesaTV = Object.freeze({ VERSION: 'v1247', pinta, contextoAoVivo, extrairYoutubeId, estado: () => ({ itens: st.mesa?.itens?.length || 0, canal: st.canal, corte: st.corte, customId: st.customId }), _surpresa: surpresa, _card: card, CANAIS });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
