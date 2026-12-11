/* v1042/v1063 — chamadas às Edge Functions vão para os Workers da Cloudflare, sem reserva no Supabase.
 * diario-trader (/v1/fn/<nome>): terminal, mesa-macro, sazonal-extras, finnhub-token, analise, resumo,
 * revista-ia, conhecimento-ia, aulas, mesa, logos, series, screener, conta.
 * diario-radar (/v1/fn/<nome>): notificar, aulas-voz, aulas-visuais, check-morning-status.
 * O pedido segue igual (método, corpo e o login do usuário, que o Worker valida no Supabase Auth).
 * v1063: a pedido do dono do app, nada volta para o Supabase se o Worker falhar — o erro aparece na tela.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof window.fetch !== 'function' || window.DiarioFuncoesCloudflare) return;
  var HOST = 'vdzwydizostutukppcsj.supabase.co';
  var TRADER = 'https://diario-trader.lucianosilva43567.workers.dev/v1/fn/';
  var RADAR = 'https://diario-radar.lucianosilva43567.workers.dev/v1/fn/';
  var DESTINO = {};
  ['terminal', 'mesa-macro', 'sazonal-extras', 'finnhub-token', 'analise', 'resumo', 'revista-ia', 'conhecimento-ia',
    'aulas', 'mesa', 'logos', 'series', 'screener', 'conta'].forEach(function (n) { DESTINO[n] = TRADER; });
  ['notificar', 'aulas-voz', 'aulas-visuais', 'check-morning-status'].forEach(function (n) { DESTINO[n] = RADAR; });
  var anterior = window.fetch.bind(window);

  function alvo(input) {
    try {
      var u = new URL(typeof input === 'string' ? input : input && input.url, location.href);
      if (u.hostname !== HOST) return null;
      var m = /^\/functions\/v1\/([a-z0-9-]+)$/.exec(u.pathname);
      return m && Object.prototype.hasOwnProperty.call(DESTINO, m[1]) ? { nome: m[1], busca: u.search } : null;
    } catch (e) { return null; }
  }

  // v1485: o Worker só aceita envios ao Telegram com a sessão do dono; o login segue em todos os botões de envio.
  var TELEGRAM = 'https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/';
  function comSessaoTelegram(input, init) {
    try {
      var url = typeof input === 'string' ? input : input && input.url;
      var metodo = String((init && init.method) || (input instanceof Request && input.method) || 'GET').toUpperCase();
      if (metodo !== 'POST' || typeof url !== 'string' || url.indexOf(TELEGRAM) !== 0 || url.indexOf(TELEGRAM + 'pulso') === 0) return null;
      var at = typeof SESS !== 'undefined' && SESS && SESS.at;
      if (!at) return null;
      var h = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined));
      if (!h.has('Authorization')) h.set('Authorization', 'Bearer ' + at);
      return Object.assign({}, init || {}, { headers: h });
    } catch (e) { return null; }
  }

  window.fetch = function (input, init) {
    var tg = comSessaoTelegram(input, init);
    if (tg) return anterior(input instanceof Request ? new Request(input, tg) : input, input instanceof Request ? undefined : tg);
    var a = alvo(input);
    if (!a) return anterior(input, init);
    var destino = DESTINO[a.nome] + a.nome + a.busca;
    var pedido = input instanceof Request ? new Request(destino, input) : new Request(destino, Object.assign({}, init || {}, { credentials: 'omit' }));
    // v1054: marca a origem da resposta (só no aparelho; não vai para a rede) para o Status do sistema.
    return anterior(pedido).then(function (r) {
      try { var h = new Headers(r.headers); h.set('x-diario-origem', 'cloudflare'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); }
      catch (e) { return r; }
    });
  };
  window.DiarioFuncoesCloudflare = Object.freeze({ migradas: Object.keys(DESTINO), versao: 1485, reservaSupabase: false });
})();
