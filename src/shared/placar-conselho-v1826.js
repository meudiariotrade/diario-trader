/* v1826 — Placar do Conselho da Áurea (DiarioPlacarConselho): a nota de acerto de cada conselheiro.
 * Pedido do dono (31/12/2026): conferir depois se a leitura acertou, para saber qual conselheiro vale mais.
 * Mesmo desenho do Placar do Jornal (v1816): o aparelho guarda cada leitura uma vez e confere uma vez; nada é refeito.
 * Regras (só aqui):
 *  - v1833: vale a previsão por empresa ("acima" ou "abaixo" do Ibovespa); sem ela, a postura do parecer. "Sem vantagem" e neutra não contam.
 *    Entra com o preço do app no dia, o que o conselheiro disse que provaria o erro e o prazo.
 *  - Confere depois de 20 e de 60 pregões: retorno da ação contra o Ibovespa no mesmo período, pelo fechamento
 *    do último pregão até o dia da leitura (velas diárias de /v1/candles). Favorável acerta se a ação ganhou do Ibovespa;
 *    contrária acerta se perdeu. Empate exato não conta.
 *  - "Acima do acaso" só com 20 leituras conferidas e t ≥ 2 contra 50%; antes disso a tela diz que a amostra é pequena.
 *  - A mesma leitura (conselheiro + empresa + dia) entra uma vez só. Mudou regra, suba REGRAS_VERSAO (o placar recomeça).
 * Rede: só quando a aba do Conselho abre e há leitura vencida; um pedido de velas por empresa e um do Ibovespa. Sem timer. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioPlacarConselho = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const REGRAS_VERSAO = 1837, HORIZONTES = Object.freeze([20, 60]), AMOSTRA_MIN = 20, T_MIN = 2, LIMITE = 600;
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const NOMES = Object.freeze({ graham: 'Graham', munger: 'Munger', helmer: 'Helmer', markowitz: 'Markowitz', schwartz: 'Schwartz', dalio: 'Dalio', livermore: 'Livermore', dow: 'Dow' });
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const somaDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const hojeBr = (ms = Date.now()) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);

  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (w.syncOwner && w.syncOwner()) || 'anon'; } catch { return 'anon'; } }
  const chave = (u) => 'diario-placar-conselho-v1826:' + (u || dono());
  function ler(u) { try { const v = JSON.parse(w.localStorage?.getItem(chave(u)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  function salvar(l, u) { try { w.localStorage?.setItem(chave(u), JSON.stringify(l.slice(-LIMITE))); return true; } catch { return false; } }

  /** Leituras de uma rodada → registros novos. Puro. resultado: {pareceres:[{id,postura,ativos}]}; precos: {TICKER: preço do app}. */
  function leituras(resultado, precos, dia = hojeBr()) {
    const out = [];
    for (const p of Array.isArray(resultado?.pareceres) ? resultado.pareceres : []) {
      if (!NOMES[p?.id]) continue;
      const prev = new Map((Array.isArray(p.previsoes) ? p.previsoes : []).map((x) => [x?.ticker, x]));
      for (const tk of [...new Set([...prev.keys(), ...(Array.isArray(p.ativos) ? p.ativos : [])])]) {
        const x = prev.get(tk), postura = x ? { acima_do_ibov: 'favoravel', abaixo_do_ibov: 'desfavoravel' }[x.espera] : p.postura;
        if (!['favoravel', 'desfavoravel'].includes(postura)) continue;
        const preco = Number(precos?.[tk]);
        if (!/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(tk) || !(preco > 0)) continue;
        out.push({ k: p.id + '|' + tk + '|' + dia, lente: p.id, ticker: tk, dia, preco, postura, regras: REGRAS_VERSAO, ...(x ? { prazo: x.prazo_pregoes, invalida: String(x.invalida || '').slice(0, 160) } : {}), conf: {} });
      }
    }
    return out;
  }
  /** Guarda as leituras de uma rodada (sem repetir conselheiro + empresa + dia). */
  function registrar(resultado, precos, dia) {
    const novos = leituras(resultado, precos, dia);
    if (!novos.length) return 0;
    const l = ler(), ks = new Set(l.map((x) => x.k));
    const add = novos.filter((x) => !ks.has(x.k));
    if (add.length) salvar([...l, ...add]);
    return add.length;
  }

  function velas(rows) {
    const out = [];
    for (const x of Array.isArray(rows) ? rows : []) {
      const a = Array.isArray(x) ? x : [x?.t, x?.o, x?.h, x?.l, x?.c];
      let t = +a[0]; const c = +a[4];
      if (!fin(t) || !fin(c) || c <= 0) continue;
      if (t < 1e12) t *= 1000;
      out.push({ d: new Date(t).toISOString().slice(0, 10), c });
    }
    out.sort((a, b) => a.d.localeCompare(b.d));
    return out.filter((b, i) => i === 0 || b.d !== out[i - 1].d);
  }
  /** Confere um registro num horizonte. null = ainda não dá (faltam pregões ou falta vela). Puro. */
  function conferir(reg, h, velasAtivo, velasIbov) {
    const C = velas(velasAtivo), I = velas(velasIbov);
    const i0 = C.findIndex((b) => b.d > reg.dia);
    if (i0 < 1 || C.length < i0 + h) return null;
    const base = C[i0 - 1], fim = C[i0 + h - 1];
    if ((Date.parse(C[i0].d) - Date.parse(reg.dia)) / 864e5 > 6) return null; // buraco nos dados
    const ib0 = [...I].reverse().find((b) => b.d <= base.d), ib1 = [...I].reverse().find((b) => b.d <= fim.d);
    if (!ib0 || !ib1 || ib1.d < somaDias(fim.d, -4)) return null;
    const ret = fim.c / base.c - 1, retI = ib1.c / ib0.c - 1, exc = ret - retI;
    if (exc === 0) return { h, de: base.d, ate: fim.d, ret: r4(ret), ret_ibov: r4(retI), excesso: 0, acerto: null };
    return { h, de: base.d, ate: fim.d, ret: r4(ret), ret_ibov: r4(retI), excesso: r4(exc), acerto: reg.postura === 'favoravel' ? exc > 0 : exc < 0 };
  }
  /** Registros que já podem ter conferência (pregões passados, com folga para feriados). Puro. */
  function vencidos(l, agora = Date.now()) {
    return l.filter((x) => x.regras === REGRAS_VERSAO && HORIZONTES.some((h) => !x.conf?.[h] && Date.parse(x.dia) + Math.ceil(h * 1.4 + 3) * 864e5 < agora));
  }
  /** Aplica as velas aos vencidos; conferência gravada nunca é refeita. Puro: devolve a lista nova. */
  function conferirNovos(l, porAtivo, ibov) {
    return l.map((x) => {
      if (x.regras !== REGRAS_VERSAO) return x;
      let conf = x.conf || {};
      for (const h of HORIZONTES) {
        if (conf[h]) continue;
        const r = conferir(x, h, porAtivo[x.ticker], ibov);
        if (r) conf = { ...conf, [h]: r };
      }
      return conf === x.conf ? x : { ...x, conf };
    });
  }

  const tAcaso = (k, n) => (n > 0 ? (k - n / 2) / Math.sqrt(n / 4) : null);
  function rotulo(k, n) {
    const t = tAcaso(k, n), tt = t == null ? 't —' : 't ' + t.toFixed(1).replace('.', ',');
    if (n < AMOSTRA_MIN) return { nivel: 'pequena', texto: 'Amostra pequena (' + n + ' de ' + AMOSTRA_MIN + ' leituras conferidas): ainda não dá para separar do acaso.' };
    if (t >= T_MIN) return { nivel: 'acima', texto: 'Acima do acaso: ' + tt + ' contra 50%, em ' + n + ' leituras.' };
    if (t <= -T_MIN) return { nivel: 'abaixo', texto: 'Abaixo do acaso: ' + tt + ' contra 50%, em ' + n + ' leituras.' };
    return { nivel: 'acaso', texto: 'Não dá para separar do acaso: ' + tt + ' contra 50%, em ' + n + ' leituras.' };
  }
  /** Placar por conselheiro num horizonte. Puro. */
  function placar(l, h = 20) {
    const out = {};
    for (const x of l) {
      if (x.regras !== REGRAS_VERSAO || !NOMES[x.lente]) continue;
      const o = (out[x.lente] ||= { lente: x.lente, nome: NOMES[x.lente], leituras: 0, conferidas: 0, acertos: 0, excessoMedio: null, _e: [] });
      o.leituras++;
      const c = x.conf?.[h];
      if (c && c.acerto != null) { o.conferidas++; if (c.acerto) o.acertos++; o._e.push(x.postura === 'favoravel' ? c.excesso : -c.excesso); }
    }
    return Object.values(out).map(({ _e, ...o }) => ({ ...o, excessoMedio: _e.length ? r4(_e.reduce((a, b) => a + b, 0) / _e.length) : null, taxa: o.conferidas ? r4(o.acertos / o.conferidas) : null, rotulo: rotulo(o.acertos, o.conferidas) }))
      .sort((a, b) => (b.conferidas - a.conferidas) || (b.leituras - a.leituras));
  }

  /** v1840: quem já tem 20 leituras conferidas; o servidor dá mais peso a quem está acima do acaso e menos a quem está abaixo. */
  function historico(l = ler()) { return placar(l, 20).filter((x) => x.conferidas >= AMOSTRA_MIN).map((x) => ({ id: x.lente, conferidas: x.conferidas, acertos: x.acertos })); }

  let emVoo = null, ultimaTentativa = 0;
  /** Busca velas só do que venceu e grava as conferências. Uma vez por abertura (no máximo a cada 10 min). */
  async function atualizar(opts = {}) {
    if (emVoo) return emVoo;
    if (!opts.forcar && Date.now() - ultimaTentativa < 10 * 60e3) return 0;
    ultimaTentativa = Date.now();
    const fetcher = opts.fetch || w.fetch?.bind(w);
    const l = ler(), vc = vencidos(l);
    if (!fetcher || !vc.length) return 0;
    emVoo = (async () => {
      const de = somaDias(vc.map((x) => x.dia).sort()[0], -10), ate = hojeBr();
      const pega = async (tk) => { try { const r = await fetcher(PUB + '/v1/candles?ativo=' + encodeURIComponent(tk) + '&de=' + de + '&ate=' + ate, { credentials: 'omit' }); const j = r.ok ? await r.json() : null; return Array.isArray(j?.candles) ? j.candles : []; } catch { return []; } };
      const tks = [...new Set(vc.map((x) => x.ticker))].slice(0, 12);
      const [ibov, ...rows] = await Promise.all([pega('IBOV'), ...tks.map(pega)]);
      const por = Object.fromEntries(tks.map((t, i) => [t, rows[i]]));
      const nova = conferirNovos(ler(), por, ibov);
      const antes = JSON.stringify(ler());
      if (JSON.stringify(nova) !== antes) salvar(nova);
      return nova.filter((x, i) => x !== l[i]).length;
    })();
    try { return await emVoo; } finally { emVoo = null; }
  }

  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (v) => (v == null ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1).replace('.', ',') + '%');
  /** Bloco da aba Conselho. Puro sobre a lista guardada. */
  function html(l = ler()) {
    const p20 = placar(l, 20), p60 = Object.fromEntries(placar(l, 60).map((x) => [x.lente, x]));
    if (!p20.length) return '<div class="pc1826" style="padding:10px 12px;border-radius:10px;border:1px solid var(--gf-bd,rgba(255,255,255,.12));font-size:12px"><b>Placar do Conselho</b><p style="margin:4px 0 0">Ainda sem leituras guardadas. Cada rodada guarda a postura de cada conselheiro e o app confere depois de 20 e 60 pregões contra o Ibovespa.</p></div>';
    const linhas = p20.map((x) => { const y = p60[x.lente]; return '<tr><td><b>' + E(x.nome) + '</b></td><td data-l="Leituras">' + x.leituras + '</td><td data-l="20 pregões">' + (x.conferidas ? x.acertos + ' de ' + x.conferidas + '<br><small>' + pct(x.excessoMedio) + ' vs Ibov</small>' : 'aguardando') + '</td><td data-l="60 pregões">' + (y?.conferidas ? y.acertos + ' de ' + y.conferidas + '<br><small>' + pct(y.excessoMedio) + ' vs Ibov</small>' : 'aguardando') + '</td><td data-l="Leitura" style="font-size:11px">' + E(x.rotulo.texto) + '</td></tr>'; }).join('');
    return '<div class="pc1826" style="padding:10px 12px;border-radius:10px;border:1px solid var(--gf-bd,rgba(255,255,255,.12))"><div style="font-weight:700;font-size:13px;margin-bottom:6px">Placar do Conselho</div>'
      + '<div style="overflow-x:auto"><table class="inv-t" style="width:100%;font-size:12px;font-variant-numeric:tabular-nums"><thead><tr><th>Conselheiro</th><th>Leituras</th><th>20 pregões</th><th>60 pregões</th><th>Leitura</th></tr></thead><tbody>' + linhas + '</tbody></table></div>'
      + '<p style="margin:6px 0 0;font-size:11px;opacity:.8">Acerto: postura favorável com a ação acima do Ibovespa, ou contrária com a ação abaixo, no período. Com 20 leituras conferidas, quem acerta acima do acaso pesa mais na síntese da Áurea, e quem fica abaixo pesa menos. Guardado só neste aparelho. Postura não é recomendação de compra ou venda.</p></div>';
  }

  return Object.freeze({ REGRAS_VERSAO, HORIZONTES, AMOSTRA_MIN, leituras, registrar, conferir, vencidos, conferirNovos, placar, rotulo, atualizar, html, ler, historico });
});
