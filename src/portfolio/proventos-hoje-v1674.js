/* v1674 — Aviso de proventos no dia do pagamento, para os ativos da Carteira.
 * Ao abrir o app (e a cada hora com ele aberto), cruza as posições de S.cart.lanc na data com de cada provento
 * com os proventos da B3 (fichas-completas-br.json). Se algum paga hoje, mostra um aviso no app e, com a
 * permissão de notificação dada, uma notificação do sistema. Uma vez por provento por dia (localStorage).
 * Sem Supabase e sem servidor: depende do app ser aberto no dia.
 */
(function (w) {
  'use strict';
  if (!w || !w.document || w.DiarioProventosHoje) return;
  const CHAVE = 'diario-proventos-avisados-v1674';
  const hojeBr = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const num = (x) => { const n = Number(String(x ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const brl = (v) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /** Quantidade de cada ativo na data (compras − vendas com data ≤ dia). */
  function posicaoEm(lanc, tk, dia) {
    let q = 0;
    for (const l of lanc || []) {
      if (!l || String(l.tk || '').toUpperCase() !== tk || !l.d || l.d > dia) continue;
      if (l.tp === 'C') q += num(l.q);
      else if (l.tp === 'V') q -= num(l.q);
    }
    return q;
  }
  function lancamentos() {
    try { const S0 = typeof S !== 'undefined' ? S : w.S; return (S0 && S0.cart && Array.isArray(S0.cart.lanc)) ? S0.cart.lanc : []; } catch { return []; }
  }
  /** Proventos que pagam hoje para quem tinha o ativo na data com. Função pura para teste. */
  function devidos(lanc, proventosDe, dia) {
    const tks = [...new Set((lanc || []).filter((l) => l && l.mk !== 'US' && /^[A-Z]{4}\d{1,2}$/.test(String(l.tk || '').toUpperCase())).map((l) => String(l.tk).toUpperCase()))];
    const out = [];
    for (const tk of tks) {
      const lista = (proventosDe(tk) || []).filter((p) => p && p.pag === dia && p.com);
      for (const p of lista) {
        const q = posicaoEm(lanc, tk, p.com);
        if (q > 0) out.push({ tk, tipo: p.tipo || 'Provento', v: num(p.v), q, total: q * num(p.v), com: p.com, id: tk + '|' + p.tipo + '|' + p.com + '|' + p.pag + '|' + p.v });
      }
    }
    return out;
  }
  function jaAvisados(dia) {
    try { const j = JSON.parse(localStorage.getItem(CHAVE) || '{}'); return j.dia === dia ? new Set(j.ids || []) : new Set(); } catch { return new Set(); }
  }
  function marcar(dia, ids) {
    try { localStorage.setItem(CHAVE, JSON.stringify({ dia, ids: [...ids] })); } catch { /* sem armazenamento */ }
  }
  async function notificar(titulo, corpo) {
    try { if (typeof w.toast === 'function') w.toast(titulo + ' — ' + corpo); } catch { /* sem toast */ }
    try {
      if (!('Notification' in w) || Notification.permission !== 'granted') return;
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg && reg.showNotification) await reg.showNotification(titulo, { body: corpo, tag: 'proventos-' + hojeBr(), icon: 'icon-192.png', badge: 'icon-192.png', data: { go: 'carteira' } });
      else new Notification(titulo, { body: corpo });
    } catch { /* notificação opcional */ }
  }
  let rodando = false;
  async function verificar() {
    if (rodando || w.DIARIO_DEMO || w.document.hidden) return;
    const F = w.DiarioFichasCompletas;
    const lanc = lancamentos();
    if (!F || !lanc.length) return;
    rodando = true;
    try {
      await F.carregar('br');
      const dia = hojeBr();
      const lista = devidos(lanc, (tk) => F.proventosBr(tk), dia);
      const vistos = jaAvisados(dia);
      const novos = lista.filter((x) => !vistos.has(x.id));
      if (!novos.length) return;
      const total = novos.reduce((s, x) => s + x.total, 0);
      const porAtivo = [...new Set(novos.map((x) => x.tk))].map((tk) => {
        const xs = novos.filter((x) => x.tk === tk);
        return tk + ' ' + xs.map((x) => x.tipo + ' ' + brl(x.total)).join(' + ');
      });
      await notificar('Proventos caem hoje', porAtivo.join(' · ') + (novos.length > 1 ? ' · total ' + brl(total) : '') + ' (bruto; JCP tem 17,5% de IR na fonte)');
      novos.forEach((x) => vistos.add(x.id));
      marcar(dia, vistos);
    } catch { /* tenta de novo no próximo ciclo */ } finally { rodando = false; }
  }
  w.DiarioProventosHoje = Object.freeze({ verificar, devidos, posicaoEm, lancamentos, versao: 1674 });
  setTimeout(verificar, 6000);
  setInterval(verificar, 3600e3);
  w.document.addEventListener('visibilitychange', () => { if (!w.document.hidden) setTimeout(verificar, 1500); });
})(typeof window !== 'undefined' ? window : null);
