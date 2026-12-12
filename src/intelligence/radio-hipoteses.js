/* v1492 — Registro das hipóteses da Rádio do Pregão (Fase 4 do Projeto Master).
 * Cada hipótese falada numa edição (Abertura, Boletim, Plantão, Fechamento) fica registrada com:
 *   id, edição e horário, ativo, hipótese, condição que confirma, condição que invalida, prazo e preço de referência.
 * Regras:
 * - a hipótese nunca é editada nem apagada; cada conferência é um registro novo (livro só de acréscimo, com hash encadeado);
 * - conferência só com preço de horário POSTERIOR ao registro e até o prazo (sem olhar o futuro, sem usar preço velho);
 * - condição precisa ser medível (direção + variação em %); texto vago não entra;
 * - sem preço para conferir no prazo: "sem dados" (não conta como acerto nem como erro);
 * - placar só mostra taxa com amostra mínima.
 * Guarda só no aparelho, separado por usuário (sem rede, sem KV, sem Supabase).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioRadioHipoteses) root.DiarioRadioHipoteses = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1492;
  const MAX = 400;
  const AMOSTRA_MIN = 10;
  const EDICOES = Object.freeze({ abertura: 'Abertura', boletim: 'Boletim', plantao: 'Plantão', fechamento: 'Fechamento' });
  const STATUS = Object.freeze({ aberto: 'Em aberto', confirmado: 'Confirmada', parcialmente_confirmado: 'Parcialmente confirmada', invalidado: 'Invalidada', sem_dados: 'Sem dados para conferir' });
  // Nomes dos ativos como a Rádio recebe (Pulso) e os códigos que o resto do app usa.
  const APELIDO = Object.freeze({ IBOVESPA: 'IBOV', '^BVSP': 'IBOV', 'USD/BRL': 'USD/BRL', USDBRL: 'USD/BRL', DOLAR: 'USD/BRL', 'DÓLAR': 'USD/BRL', 'S&P 500': 'S&P 500', SPX: 'S&P 500', 'S&P QUINHENTOS': 'S&P 500', NASDAQ: 'Nasdaq Composite', 'NASDAQ COMPOSITE': 'Nasdaq Composite', DOW: 'Dow', 'DOW JONES': 'Dow', BITCOIN: 'BTC', ETHEREUM: 'ETH', PETROLEO: 'Brent', 'PETRÓLEO': 'Brent' });
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const txt = (s, n = 200) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const corpo = (r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'h').sort(([a], [b]) => a.localeCompare(b))));
  function dono() { try { return (typeof w.syncOwner === 'function' && w.syncOwner()) || w.SESS?.uid || 'local'; } catch { return 'local'; } }
  const chaveLS = (u) => 'radio-hipoteses-v1492:' + (u || dono());

  function ativo(x) {
    const s = txt(x, 30);
    if (!s) return null;
    const u = s.toUpperCase();
    return APELIDO[u] || (/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(u) ? u : s);
  }
  function ler(u) { try { const v = JSON.parse(w.localStorage?.getItem(chaveLS(u)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  let gravou = true;
  function gravar(L, u) { gravou = false; try { if (!w.localStorage) return false; w.localStorage.setItem(chaveLS(u), JSON.stringify(L)); gravou = true; return true; } catch { return false; } }
  function anexar(rec, u) {
    const L = ler(u), ant = L[L.length - 1];
    const r = { ...rec, seq: (ant?.seq || 0) + 1, prev: ant?.h || '0' };
    r.h = hash(corpo(r));
    L.push(r);
    // Teto: sai a hipótese mais antiga JÁ ENCERRADA com as conferências dela; o selo guarda as contagens e o hash de onde a corrente segue.
    if (L.length > MAX) {
      const sel = L[0]?.tipo === 'selo' ? L.shift() : null;
      const enc = new Set(L.filter((x) => x.tipo === 'conferencia' && x.status !== 'aberto').map((x) => x.ref));
      const idx = L.findIndex((x) => x.tipo === 'hipotese' && enc.has(x.id));
      if (idx >= 0) {
        const id = L[idx].id, sai = L.filter((x) => x.id === id || x.ref === id);
        const resto = L.filter((x) => x.id !== id && x.ref !== id);
        const cont = { ...(sel?.contagens || {}) };
        for (const x of sai) if (x.tipo === 'conferencia' && x.status !== 'aberto') { const k = (x.edicao || '-') + '|' + x.status; cont[k] = (cont[k] || 0) + 1; }
        const selo = { tipo: 'selo', seq: 0, contagens: cont, ate: Math.max(sel?.ate || 0, ...sai.map((x) => x.seq)), prev: '0', saiu: [...(sel?.saiu || []), ...sai.map((x) => x.h)].slice(-MAX) };
        selo.h = hash(corpo(selo));
        L.length = 0; L.push(selo, ...resto);
      } else if (sel) L.unshift(sel);
    }
    gravar(L, u);
    return r;
  }
  /** Confere a corrente. Registros que saíram para o selo ficam listados por hash, então a corrente pode "pular" só para eles. */
  function verificar(u) {
    const L = ler(u), saiu = new Set(L[0]?.tipo === 'selo' ? L[0].saiu || [] : []);
    for (let i = 0; i < L.length; i++) {
      const r = L[i];
      if (hash(corpo(r)) !== r.h) return { ok: false, quebra: r.seq, motivo: 'registro alterado' };
      if (i > 0 && L[i - 1].tipo !== 'selo' && r.prev !== L[i - 1].h && !saiu.has(r.prev)) return { ok: false, quebra: r.seq, motivo: 'ordem alterada' };
    }
    return { ok: true, registros: L.length };
  }

  /** Condição medível: {direcao:'alta'|'queda', pct:0,1..20}. */
  function condicao(c) {
    if (!c || typeof c !== 'object') return null;
    const d = String(c.direcao || '').toLowerCase();
    const pct = +String(c.pct ?? c.limiarPct ?? '').replace(',', '.');
    if (!['alta', 'queda'].includes(d) || !fin(pct) || pct < 0.1 || pct > 20) return null;
    return { direcao: d, pct: Math.round(pct * 100) / 100 };
  }
  function prazoDe(h, edicao, agora) {
    const t = Date.parse(h?.ate || '');
    if (Number.isFinite(t) && t > agora && t - agora <= 3 * 864e5) return t;
    // padrão: fim do pregão de hoje (18h de Brasília = 21h UTC); depois disso, o mesmo horário do dia seguinte
    const d = new Date(agora - 3 * 36e5), base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 21, 0, 0);
    return base > agora ? base : base + 864e5;
  }

  /**
   * Registra as hipóteses de uma edição. hips: [{ativo, hipotese, confirma:{direcao,pct}, invalida:{direcao,pct}, ate?}]
   * meta: {edicao, programaNome, hora:'HH:MM', origem:'ia'|'local', precos:{ATIVO:{px, at}}, agora}
   * Só entra hipótese com ativo que tem preço de referência na hora do registro.
   */
  function registrar(hips, meta = {}) {
    const agora = meta.agora || Date.now(), u = meta.dono || dono();
    const edicao = EDICOES[meta.edicao] ? meta.edicao : 'boletim';
    const precos = meta.precos || {}, out = [], recusadas = [];
    const L = ler(u);
    for (const h of (Array.isArray(hips) ? hips : []).slice(0, 4)) {
      const at = ativo(h?.ativo), conf = condicao(h?.confirma), inv = condicao(h?.invalida), frase = txt(h?.hipotese, 220);
      const ref = at && precos[at];
      const refT = ref ? (fin(ref.at) ? ref.at : Date.parse(ref.at || '')) : NaN;
      if (!at || !frase || frase.length < 12 || !conf || !inv) { recusadas.push({ ativo: at, motivo: 'hipótese ou condição não medível' }); continue; }
      if (conf.direcao === inv.direcao) { recusadas.push({ ativo: at, motivo: 'confirmação e invalidação na mesma direção' }); continue; }
      if (!ref || !(ref.px > 0) || !(refT <= agora)) { recusadas.push({ ativo: at, motivo: 'sem preço de referência' }); continue; }
      const dia = new Date(agora - 3 * 36e5).toISOString().slice(0, 10);
      // mesma hipótese (ativo + direção) da mesma edição no mesmo dia: não duplica
      if (L.some((x) => x.tipo === 'hipotese' && x.dia === dia && x.edicao === edicao && x.ativo === at && x.confirma.direcao === conf.direcao)) continue;
      const rec = anexar({
        tipo: 'hipotese', id: 'rh_' + hash(at + edicao + agora + frase), versao: VERSAO, dia, edicao, programa: txt(meta.programaNome || EDICOES[edicao], 40), hora: txt(meta.hora, 5),
        ativo: at, hipotese: frase, confirma: conf, invalida: inv, prazo: prazoDe(h, edicao, agora),
        referencia: { px: ref.px, em: refT, fonte: txt(ref.fonte || 'Pulso do app', 60) }, origem: meta.origem === 'local' ? 'local' : 'ia', em: agora,
      }, u);
      L.push(rec);
      out.push(rec);
    }
    return { registradas: out, recusadas };
  }

  function estadoDe(L) {
    const st = new Map();
    for (const x of L) if (x.tipo === 'conferencia') st.set(x.ref, x);
    return st;
  }
  /** Hipóteses com o status mais recente. filtro: {dia, edicao, ativo, abertas} */
  function lista(f = {}, u) {
    const L = ler(u), st = estadoDe(L);
    return L.filter((x) => x.tipo === 'hipotese')
      .filter((x) => (!f.dia || x.dia === f.dia) && (!f.edicao || x.edicao === f.edicao) && (!f.ativo || x.ativo === ativo(f.ativo)))
      .map((x) => { const c = st.get(x.id); return { ...x, status: c?.status || 'aberto', conferida: c || null }; })
      .filter((x) => !f.abertas || x.status === 'aberto')
      .sort((a, b) => b.em - a.em);
  }

  /**
   * Confere as hipóteses em aberto com preços novos. precos: {ATIVO:{px, at}}.
   * Confirmada: andou o combinado na direção da confirmação. Invalidada: andou o combinado na direção contrária.
   * No prazo, sem nenhuma das duas: mesma direção da confirmação = parcialmente; direção contrária ou parado = invalidada.
   */
  function conferir(precos = {}, o = {}) {
    const agora = o.agora || Date.now(), u = o.dono || dono();
    const novas = [];
    for (const h of lista({ abertas: true }, u)) {
      const p = precos[h.ativo];
      const t = p ? (fin(p.at) ? p.at : Date.parse(p.at || '')) : NaN;
      const valido = p && p.px > 0 && fin(t) && t > h.referencia.em && t <= Math.min(agora, h.prazo + 15 * 6e4);
      let status = null, ret = null;
      if (valido) {
        ret = (p.px / h.referencia.px - 1) * 100;
        const sinal = (d) => (d === 'alta' ? ret : -ret);
        if (sinal(h.confirma.direcao) >= h.confirma.pct) status = 'confirmado';
        else if (sinal(h.invalida.direcao) >= h.invalida.pct) status = 'invalidado';
        else if (t >= h.prazo - 15 * 6e4) status = sinal(h.confirma.direcao) > 0 ? 'parcialmente_confirmado' : 'invalidado';
      } else if (agora > h.prazo + 864e5) status = 'sem_dados';
      if (status) novas.push(anexar({ tipo: 'conferencia', ref: h.id, edicao: h.edicao, ativo: h.ativo, status, retornoPct: fin(ret) ? Math.round(ret * 100) / 100 : null, preco: valido ? p.px : null, precoEm: valido ? t : null, em: agora }, u));
    }
    return { conferidas: novas.length, novas };
  }

  /** Placar por edição e geral. Taxa só com amostra mínima de hipóteses decididas. */
  function placar(u) {
    const L = ler(u), st = estadoDe(L), g = new Map();
    const add = (k, s, n = 1) => { const x = g.get(k) || { chave: k, confirmado: 0, parcialmente_confirmado: 0, invalidado: 0, sem_dados: 0, aberto: 0 }; x[s] = (x[s] || 0) + n; g.set(k, x); };
    // v1501: contagens que vieram do selo da área comum do aparelho (antes do login) também entram.
    for (const x of L) if ((x.tipo === 'selo' && x === L[0]) || x.tipo === 'contagens_migradas') for (const [k, v] of Object.entries(x.contagens || {})) { const [ed, s] = k.split('|'); add(ed, s, v); add('geral', s, v); }
    for (const h of L.filter((x) => x.tipo === 'hipotese')) { const s = st.get(h.id)?.status || 'aberto'; add(h.edicao, s); add('geral', s); }
    return [...g.values()].map((x) => {
      const n = x.confirmado + x.parcialmente_confirmado + x.invalidado;
      return { ...x, nome: x.chave === 'geral' ? 'Todas as edições' : EDICOES[x.chave] || x.chave, decididas: n, taxa: n >= AMOSTRA_MIN ? Math.round(((x.confirmado + x.parcialmente_confirmado / 2) / n) * 1000) / 10 : null, aviso: n < AMOSTRA_MIN ? `Amostra pequena: ${n} de ${AMOSTRA_MIN} hipóteses conferidas.` : null };
    }).sort((a, b) => (a.chave === 'geral' ? -1 : b.chave === 'geral' ? 1 : b.decididas - a.decididas));
  }

  /** Memória editorial: o que as edições anteriores de hoje disseram e como estão agora (para a próxima edição citar). */
  function memoriaDoDia(dia, u) {
    const d = dia || new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
    return lista({ dia: d }, u).reverse().map((h) => ({ edicao: EDICOES[h.edicao], hora: h.hora, ativo: h.ativo, hipotese: h.hipotese, status: STATUS[h.status], retornoPct: h.conferida?.retornoPct ?? null }));
  }

  /** v1501: hipóteses registradas antes do login (área comum 'local') vão uma vez para a conta que entrou.
   * Sem duplicar (hash de origem e id) e sem perder (a área comum só é apagada depois que a conta gravou tudo). */
  function migrarDeLocal(uid) {
    if (!uid || uid === 'local') return { ok: false, motivo: 'sem_conta' };
    const origem = ler('local');
    if (!origem.length) return { ok: true, movidos: 0, ignorados: 0 };
    const destino = ler(uid);
    const jaH = new Set(destino.map((x) => x.migrado?.h).filter(Boolean));
    const chaveDe = (x) => (x.tipo === 'hipotese' ? 'h:' + x.id : x.tipo === 'conferencia' ? 'c:' + x.ref + ':' + x.em : null);
    const jaK = new Set(destino.map(chaveDe).filter(Boolean));
    let movidos = 0, ignorados = 0;
    for (const x of origem) {
      const k = chaveDe(x);
      if (jaH.has(x.h) || (k && jaK.has(k))) { ignorados++; continue; }
      const { seq, prev, h, ...corpoOrig } = x;
      // o selo da área comum vira um registro de contagens (o selo da conta é sempre o primeiro da lista)
      const rec = x.tipo === 'selo' ? { tipo: 'contagens_migradas', contagens: x.contagens || {} } : corpoOrig;
      anexar({ ...rec, migrado: { de: 'local', seq: seq ?? null, h: h || null, em: Date.now() } }, uid);
      if (!gravou) return { ok: false, motivo: 'sem_espaco', movidos, ignorados };
      jaH.add(x.h); if (k) jaK.add(k); movidos++;
    }
    try { w.localStorage?.removeItem(chaveLS('local')); } catch {}
    return { ok: true, movidos, ignorados };
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pct = (x) => (fin(x) ? (x > 0 ? '+' : '') + String(x.toFixed(2)).replace('.', ',') + '%' : '');
  /** Bloco para a tela da Rádio: hipóteses de hoje e o placar. */
  function html(o = {}) {
    const hoje = lista({ dia: o.dia || new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10) }, o.dono);
    const pl = placar(o.dono).find((x) => x.chave === 'geral');
    if (!hoje.length && !pl) return '';
    const li = hoje.slice(0, 8).map((h) => `<li style="padding:6px 0;border-bottom:1px solid rgba(148,163,184,.18);overflow-wrap:anywhere"><b>${esc(h.programa)} ${esc(h.hora)}</b> · ${esc(h.ativo)}: ${esc(h.hipotese)}<small style="display:block;opacity:.85">Confirma com ${esc(h.confirma.direcao)} de ${esc(String(h.confirma.pct).replace('.', ','))}%; invalida com ${esc(h.invalida.direcao)} de ${esc(String(h.invalida.pct).replace('.', ','))}%. <span class="rh-st rh-${esc(h.status)}">${esc(STATUS[h.status])}${h.conferida?.retornoPct != null ? ' (' + esc(pct(h.conferida.retornoPct)) + ')' : ''}</span></small></li>`).join('');
    const pv = pl ? `<p class="mut sm">Placar da Rádio: ${pl.confirmado} confirmadas, ${pl.parcialmente_confirmado} parciais, ${pl.invalidado} invalidadas, ${pl.sem_dados} sem dados, ${pl.aberto} em aberto. ${pl.taxa != null ? 'Taxa de acerto ' + String(pl.taxa).replace('.', ',') + '%.' : esc(pl.aviso || '')}</p>` : '';
    return `<details class="rh1492" style="margin:8px 0 0"><summary style="cursor:pointer;min-height:40px;line-height:40px">Hipóteses da Rádio (${hoje.length} hoje)</summary>${li ? `<ul style="list-style:none;margin:0;padding:0">${li}</ul>` : '<p class="mut sm">Nenhuma hipótese registrada hoje.</p>'}${pv}<p class="mut sm">Conferidas com preço posterior ao registro. Acerto mostra coincidência, não prova que a análise causou o movimento.</p></details>`;
  }

  return Object.freeze({ VERSAO, EDICOES, STATUS, AMOSTRA_MIN, ativo, condicao, registrar, conferir, lista, placar, memoriaDoDia, verificar, html, migrarDeLocal, _limpar: (u) => { try { w.localStorage?.removeItem(chaveLS(u || dono())); } catch {} } });
});
