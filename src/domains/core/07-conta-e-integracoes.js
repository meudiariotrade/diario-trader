function mdoInfoHtml(e, t, a) {
  const o = MDO_INFO[e];
  if (!o) return "";
  const [s, n] = MDO_PESO[o.p] || ["–", "mut"];
  return `<div class="mdo-inf"><div class="sm"><b>O que é:</b> ${esc(o.o)}</div><div class="sm" style="margin-top:4px"><b>Peso no seu mercado:</b> <span class="mdo-peso ${n}">${s}</span> <span class="mut">· mexe com ${esc(o.m)}</span></div>
  <div class="mdo-cen${t > 0 ? " on" : ""}"><b>▲ Se sobe ou vem acima</b><div class="sm">${esc(o.s)}</div></div><div class="mdo-cen${t < 0 ? " on" : ""}"><b>▼ Se cai ou vem abaixo</b><div class="sm">${esc(o.b)}</div></div>
  ${a ? `<div class="sm mut">Agora: ${esc(a)}${t ? " (cenário destacado)" : ""}</div>` : ""}</div>`;
}
const MDO_AB = { k: null },
  MDO = {
    v: (() => {
      try {
        return ls.get("diario-mdo") || null;
      } catch {
        return null;
      }
    })(),
    ts: 0,
    busy: 0,
    err: "",
    errTs: 0,
  };
// Todas as chamadas ao macro exigem login; não deixar reenfileirar 401.
function macroAuthHeaders(config) {
  const h = { "Content-Type": "application/json", apikey: config.key };
  try { if (typeof SESS !== "undefined" && SESS?.at) h.Authorization = "Bearer " + SESS.at; } catch {}
  return h;
}
async function mdoCarrega(e) {
  if (MDO.busy || (!e && ((MDO.v && Date.now() - MDO.ts < 5 * 6e4) || (MDO.errTs && Date.now() - MDO.errTs < 2 * 6e4)))) return;
  ((MDO.busy = 1), (MDO.err = ""), mdoPaint());
  try {
    let o = null;
    if (window.DiarioPublico?.get) {
      try {
        const pub = await window.DiarioPublico.get("/v1/mercado", { ttl: e ? 15e3 : 3e5 });
        if (pub && typeof pub === "object" && (pub.mercados || pub.brasil)) o = pub;
      } catch {}
    }
    if (!o) {
      const t = cfg();
      if (!t) throw new Error("Configure o Supabase na aba Conta.");
      const a = await edgeFetchAutenticado(t.url + "/functions/v1/macro", {
          method: "POST",
          headers: macroAuthHeaders(t),
          body: "{}",
        }),
        j = await a.json();
      if (!a.ok)
        throw new Error(
          a.status === 404
            ? 'Função "macro" não encontrada: publique-a no Supabase.'
            : j.error || "Erro " + a.status,
        );
      o = j;
    }
    ((MDO.v = o), (MDO.ts = Date.now()), (MDO.errTs = 0));
    try {
      ls.set("diario-mdo", o);
    } catch {}
  } catch (a) {
    const cached = window.DiarioPublico?.peek?.("/v1/mercado");
    if (cached && (cached.mercados || cached.brasil)) {
      ((MDO.v = cached), (MDO.ts = Date.now()), (MDO.err = ""), (MDO.errTs = 0));
    } else {
      MDO.err = String(a.message || a);
      MDO.errTs = Date.now();
    }
  }
  ((MDO.busy = 0), mdoPaint());
}
const mdoN = (e, t = 2) =>
    e == null || !isFinite(e)
      ? "–"
      : (+e).toLocaleString("pt-BR", {
          minimumFractionDigits: t,
          maximumFractionDigits: t,
        }),
  mdoPc = (e) => (e == null ? "–" : (e > 0 ? "+" : "") + mdoN(e) + "%");
function cotacaoReferencia(e) {
  if (!e || !e.simboloFonte) return "";
  const t = e.horarioPreco
      ? new Date(e.horarioPreco).toLocaleString("pt-BR", {
          timeZone: "America/Sao_Paulo",
        }) + " BRT"
      : "horário do preço não informado",
    a = /^delayed_streaming_(\d+)$/.exec(e.modoAtualizacao || ""),
    o = a
      ? "atraso informado: " + Math.round(+a[1] / 60) + " min"
      : /^(streaming|realtime)$/.test(e.modoAtualizacao || "")
        ? "tempo real informado pela fonte"
        : "atraso não confirmado";
  return `<details class="quote-reference"><summary>${esc(e.fonte || "Fonte")} · ${esc(e.simboloFonte)}</summary><div>${esc(t)} · ${esc(o)}<br>${esc(e.baseVariacao || "Base da variação não informada")}${e.fechamentoAnterior > 0 ? " · anterior " + esc(e.fechamentoAnterior.toLocaleString("pt-BR", { maximumFractionDigits: 4 })) : ""}<br>Consulta nova não garante negócio novo. Em futuros contínuos, a rolagem pode mudar o contrato de referência.</div></details>`;
}
function mdoTile(e) {
  const t = e.juro ? e.d1bp : e.s==="BZ=F"&&!/^ICEEUR:BRN[FGHJKMNQUVXZ]\d{4}$/.test(e.simboloFonte||"") ? null : e.d1,
    a = Math.min(1, Math.abs(t || 0) / (e.juro ? 10 : 2)),
    o =
      t == null
        ? "transparent"
        : t >= 0
          ? `rgba(34,197,94,${0.1 + a * 0.35})`
          : `rgba(239,68,68,${0.1 + a * 0.35})`,
    s = e.px > 1e3 ? 0 : e.px > 10 ? 2 : e.juro ? 3 : 4,
    n = MDO_INFO[e.s],
    r = n
      ? `<span class="mdo-pp p${n.p}" title="Peso no seu mercado">${"●".repeat(n.p)}</span>`
      : "";
  return `<div class="mdo-t${MDO_AB.k === e.s ? " sel" : ""}" style="background:${o}" data-mdoi="${esc(e.s)}"><div class="sm mdo-n">${r}${esc(e.n)}</div><b>${mdoN(e.px, s)}${e.juro ? "%" : ""}</b><div class="sm">${e.suspeito ? '<span class="am">sem dado confiável</span>' : `<b>${e.juro ? (t > 0 ? "+" : "") + mdoN(t, 1) + " pb" : mdoPc(t)}</b>`} <span class="mut">${e.m1tipo === "mes" ? "mês" : "30d"} ${e.juro ? (e.m1bp > 0 ? "+" : "") + mdoN(e.m1bp, 0) + " pb" : mdoPc(e.m1)}</span></div>${e.ext ? `<div class="sm mdo-ext" title="${esc(e.ext.tipo)} em Nova York">${e.ext.tipo === "pré-mercado" ? "☀️ pré" : e.ext.tipo === "overnight" ? "🌙 24h" : "🌙 pós"} ${mdoN(e.ext.px)} <b class="${e.ext.pct > 0 ? "g" : e.ext.pct < 0 ? "r" : "mut"}">${mdoPc(e.ext.pct)}</b></div>` : ""}${cotacaoReferencia(e)}</div>`;
}
function mdoExt() {
  const e = MDO.v && MDO.v.mercados && MDO.v.mercados.grupos;
  if (!e) return null;
  for (const t of e)
    for (const a of t.itens) if (a.s === "EWZ" && a.ext) return a;
  return null;
}
function mdoPre(e) {
  if (!e) return "";
  const t = mdoExt(),
    a = { positivo: "var(--g)", negativo: "var(--r)", neutro: "#b88c3a" }[
      e.vies
    ],
    o = new Date().getHours(),
    s = new Date().getDay(),
    n = s === 0 && o >= 19,
    r = (s === 6 || s === 0) && !n,
    i = !r && (n || o < 10);
  return `<div class="card mdo-pre" style="border-color:${a}"><div class="top"><b>🌅 Pré-abertura da B3</b><span class="sm mut">${r ? "último pregão (sexta)" : n ? "futuros abertos · prévia de segunda" : i ? "antes das 10h" : "contexto do dia"}${MDO.v && MDO.v.em ? " · atualizado às " + hm(Date.parse(MDO.v.em)) : ""}</span></div>
  ${n || (s === 1 && o < 10) ? '<div class="sm mut" style="margin:2px 0 4px">Os futuros (S&P, Brent) reabrem domingo às 19h e o TradingView entrega com cerca de 15 min de atraso: logo depois da abertura os números ainda podem ser os de sexta.</div>' : ""}<div class="mdo-vies" style="color:${a}">Viés ${esc(e.vies)} <span class="sm mut">(${e.nota > 0 ? "+" : ""}${e.nota})</span></div>
  <div class="mdo-bar"><i style="left:${50 + e.nota / 2}%;background:${a}"></i></div>
  ${t ? `<div class="mdo-ewz"><div><span class="sm mut">${t.ext.tipo === "pré-mercado" ? "☀️ Pré-mercado" : t.ext.tipo === "overnight" ? "🌙 Overnight (24h)" : "🌙 Pós-mercado"} · EWZ (Brasil em NY)</span><div><b>${mdoN(t.ext.px)}</b> <b class="${t.ext.pct > 0 ? "g" : t.ext.pct < 0 ? "r" : "mut"}">${mdoPc(t.ext.pct)}</b></div></div><div class="sm mut" style="text-align:right">fechou ${mdoN(t.ext.fech != null ? t.ext.fech : t.px)}<br>pregão ${mdoPc(t.d1)}</div></div>` : ""}
  ${e.itens.map((l) => `<div class="mdo-pi sm"><span>${esc(l.n)}</span><b class="${l.d1 > 0 ? "g" : l.d1 < 0 ? "r" : "mut"}">${mdoPc(l.d1)}</b><span class="${l.sinal > 0 ? "g" : l.sinal < 0 ? "r" : "mut"}">${esc(l.efeito)}</span></div>`).join("")}
  <div class="sm mut" style="margin-top:6px">Contexto, não sinal: viés positivo não manda comprar na abertura. Use para calibrar a mão e saber de onde pode vir a força ou a pressão do dia.</div></div>`;
}
function mdoSpark(e) {
  const t = (e || []).filter((i) => isFinite(i));
  if (t.length < 2) return "";
  const a = 100,
    o = 24,
    s = Math.min(...t),
    n = Math.max(...t),
    r = (i) => o - 2 - ((i - s) / (n - s || 1)) * (o - 4);
  return `<svg viewBox="0 0 ${a} ${o}" class="mdo-sp" preserveAspectRatio="none"><polyline points="${t.map((i, l) => (l / (t.length - 1)) * a + "," + r(i)).join(" ")}" fill="none" stroke="var(--ac,#709bc2)" stroke-width="1.6"/></svg>`;
}
function mdoBrasil(e) {
  if (!e || !e.ind || !e.ind.length) return "";
  const t = (r) => {
      const i = r.ant != null ? r.v - r.ant : null,
        l = r.un === "índice" ? 1 : 2,
        d = MDO_INFO[r.nome];
      return `<div class="mdo-b${MDO_AB.k === r.nome ? " sel" : ""}" data-mdoi="${esc(r.nome)}"><div class="sm mut">${d ? `<span class="mdo-pp p${d.p}">${"●".repeat(d.p)}</span>` : ""}${esc(r.nome)}</div><b>${mdoN(r.v, l)}${r.un.startsWith("%") ? "%" : ""}</b><span class="sm mut"> ${r.un.startsWith("%") ? r.un.slice(1).trim() : esc(r.un)}</span>
    <div class="sm">${r.mom != null ? `<span class="${r.mom >= 0 ? "g" : "r"}">${mdoPc(r.mom)} no mês</span>${r.yoy != null ? ` · <span class="${r.yoy >= 0 ? "g" : "r"}">${mdoPc(r.yoy)} em 12m</span>` : ""}` : i != null && Math.abs(i) > 1e-9 ? `<span class="mut">antes ${mdoN(r.ant, l)}</span>` : '<span class="mut">estável</span>'}</div>
    ${mdoSpark(r.hist)}<div class="sm mut">${esc(r.d)}</div></div>`;
    },
    a = e.focus || [],
    o = [...new Set(a.map((r) => r.ano))].sort(),
    s = {
      IPCA: "IPCA (%)",
      "PIB Total": "PIB (%)",
      Câmbio: "Dólar (R$)",
      Selic: "Selic (%)",
    },
    n = (r) =>
      r
        ? `${mdoN(r.v)}${r.ant != null && Math.abs(r.v - r.ant) > 1e-9 ? ` <span class="sm ${r.v > r.ant ? "r" : "g"}">${r.v > r.ant ? "▲" : "▼"}</span>` : ""}`
        : "–";
  return `<div class="card"><div class="top"><b>🇧🇷 Brasil em números</b><span class="sm mut">Banco Central</span></div><div class="mdo-bg">${e.ind.map(t).join("")}</div>${(() => {
    const r = e.ind.find((l) => l.nome === MDO_AB.k);
    if (!r) return "";
    const i = r.mom != null ? r.mom : r.ant != null ? r.v - r.ant : 0;
    return mdoInfoHtml(
      r.nome,
      i > 1e-9 ? 1 : i < -1e-9 ? -1 : 0,
      r.mom != null
        ? `${mdoPc(r.mom)} no mês`
        : r.ant != null && Math.abs(r.v - r.ant) > 1e-9
          ? `${mdoN(r.ant)} → ${mdoN(r.v)}`
          : "estável na última leitura",
    );
  })()}
  ${
    a.length
      ? `<h3 style="margin-top:12px">Projeções do mercado (Focus)</h3><table class="mdo-f"><tr><th></th>${o.map((r) => `<th>${r}</th>`).join("")}</tr>${Object.keys(
          s,
        )
          .filter((r) => a.some((i) => i.ind === r))
          .map(
            (r) =>
              `<tr data-mdoi="Focus:${r}" class="${MDO_AB.k === "Focus:" + r ? "sel" : ""}"><td>${s[r]} <span class="sm mut">ⓘ</span></td>${o.map((i) => `<td>${n(a.find((l) => l.ind === r && l.ano === i))}</td>`).join("")}</tr>`,
          )
          .join("")}</table>${(() => {
          if (!String(MDO_AB.k || "").startsWith("Focus:")) return "";
          const r = MDO_AB.k.slice(6),
            i = a.filter((d) => d.ind === r).sort((d, c) => d.ano - c.ano)[0];
          if (!i) return "";
          const l = i.ant != null ? i.v - i.ant : 0;
          return mdoInfoHtml(
            MDO_AB.k,
            l > 1e-9 ? 1 : l < -1e-9 ? -1 : 0,
            i.ant != null
              ? `${i.ano}: ${mdoN(i.ant)} → ${mdoN(i.v)} em ~4 semanas`
              : "",
          );
        })()}<div class="sm mut">Toque numa linha para ver o que significa. ▲▼ = mudança na mediana em ~4 semanas. Projeção de inflação subindo pressiona juros futuros (DI) e pesa na bolsa.</div>`
      : ""
  }</div>`;
}
function vMundo(e) {
  const t = MDO.v || {},
    a = t.mercados,
    o = t.brasil;
  return `<div class="card"><div class="top"><b>Mundo</b><button class="btn s" data-mdo="rf">${MDO.busy ? "…" : "↻ Atualizar"}</button></div>${e || ""}<div class="sm mut">Panorama no estilo do Trading Economics: o que move a B3 antes da abertura, os mercados do mundo e a economia brasileira.</div>${MDO.err ? `<div class="sm r" style="margin-top:6px">${esc(MDO.err)}</div>` : ""}</div>
  ${a ? mdoPre(a.pre) : ""}
  ${
    a
      ? `<div class="card"><div class="top"><b>🗺️ Mapa do mercado</b><span class="sm mut">${a.em ? "às " + hm(Date.parse(a.em)) : ""}</span></div>${a.grupos
          .map((s) => {
            const n = s.itens.find((i) => i.s === MDO_AB.k),
              r = n ? (n.juro ? n.d1bp : n.d1) : null;
            return `<h3 style="margin-top:10px">${esc(s.g)}</h3><div class="mdo-grid">${s.itens.map(mdoTile).join("")}</div>${n ? mdoInfoHtml(n.s, r > 0 ? 1 : r < 0 ? -1 : 0, `${n.n} ${n.juro ? (r > 0 ? "+" : "") + mdoN(r, 1) + " pb" : mdoPc(r)} no dia`) : ""}`;
          })
          .join(
            "",
          )}<div class="sm mut" style="margin-top:8px">Toque em qualquer quadro para ver o que é, o peso no seu mercado e o que acontece se subir ou cair. <b>mês</b> = variação desde o fechamento do mês passado; <b>30d</b> = últimos 30 dias. Atualiza a cada minuto com a aba aberta. ● ● ● = peso alto, ● ● = médio, ● = baixo. ${a.fontes && a.fontes.suspeitos && a.fontes.suspeitos.length ? `Sem variação confiável hoje: ${esc(a.fontes.suspeitos.join(", "))}. ` : ""}Juros em pontos-base (pb).</div></div>`
      : MDO.busy
        ? '<div class="card sm mut">Carregando…</div>'
        : ""
  }
  ${mdoBrasil(o)}`;
}
function mdoPaint() {
  tab !== "mercado" || MKT.tab !== "mu" || render();
}
{
  const e = vMercado;
  vMercado = function () {
    return MKT.tab !== "mu"
      ? e.apply(this, arguments)
      : (setTimeout(() => mdoCarrega(), 0), vMundo(""));
  };
}
(document.addEventListener("click", (e) => {
  if (e.target.closest('[data-mdo="rf"]')) {
    mdoCarrega(!0);
    return;
  }
  const t = e.target.closest("[data-mdoi]");
  if (t && tab === "mercado" && MKT.tab === "mu") {
    MDO_AB.k = MDO_AB.k === t.dataset.mdoi ? null : t.dataset.mdoi;
    const a = window.scrollY;
    (render(), window.scrollTo(0, a));
  }
}),
  (function () {
    const e = TraderStyles.slot("legacy-020");
    ((e.textContent = TraderStyles.css("legacy-020")), TraderStyles.mount(e));
  })());
function nyAbreBR(e) {
  try {
    const t = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        timeZoneName: "shortOffset",
      }).formatToParts(new Date((e || loc().slice(0, 10)) + "T15:00:00Z")),
      a = /GMT([+-]\d+)/.exec(
        (t.find((n) => n.type === "timeZoneName") || {}).value || "",
      ),
      o = a ? +a[1] : -5,
      s = 570 + (-3 - o) * 60;
    return (
      String(Math.floor(s / 60)).padStart(2, "0") +
      ":" +
      String(s % 60).padStart(2, "0")
    );
  } catch {
    return "10:30";
  }
}
function nyMudanca() {
  const e = loc().slice(0, 10),
    t = nyAbreBR(e);
  for (let a = 1; a <= 40; a++) {
    const o = diasMais(e, a),
      s = nyAbreBR(o);
    if (s !== t) return { d: o, b: s };
  }
  return null;
}
function alAbHtml(e) {
  NP.mk = Array.isArray(NP.mk) ? NP.mk : ["b3", "ny", "tk"];
  const t = nyMudanca(),
    a = [
      ["b3", "🇧🇷 B3 10:00"],
      ["ny", `🇺🇸 Nova York ${nyAbreBR()}`],
      ["tk", "🇯🇵 Tóquio 21:00"],
    ];
  return `${e("ab", "🔔 Abertura dos mercados")}<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0">${a.map(([o, s]) => `<button class="btn${NP.mk.includes(o) ? "" : " s"}" data-alm="${o}">${s}</button>`).join("")}</div>
  <div class="sm mut" style="margin-bottom:8px">Horário de Brasília. Nova York abre às 9h30 de lá e o app acompanha o horário de verão americano sozinho${t ? `: a partir de ${t.d.slice(8, 10)}/${t.d.slice(5, 7)} passa para <b>${t.b}</b>` : ""}. Sem aviso em fim de semana e feriado da bolsa. Em dia de turno, o aviso lembra que é para não operar.</div>
  ${e("trv", "🔒 Lembrete de 15 em 15 min quando o dia travar")}<div class="sm mut" style="margin-bottom:8px">Do momento em que bater a regra do dia até as 22h. Se entrar trade depois da trava, chega um alerta em até 5 minutos.</div>
  ${e("tr", "🎯 Stop e alvo dos trades abertos")}<div class="sm mut" style="margin-bottom:8px">Confere a cada 5 minutos no pregão, com o preço do Profit ou, sem ele, a cotação pública (WIN e WDO só com o Profit ligado). Avisa uma vez por nível. Não substitui a ordem de stop na corretora.</div>
  ${e("ana", "🔖 Análises salvas da Áurea")}<div class="sm mut" style="margin-bottom:8px">Depois do pregão, avisa quando uma análise salva aciona, chega a um alvo ou bate no stop, e como ela está um mês depois.</div>
  ${e("stp", "🛑 Fiscal do stop (Exness)")}<div class="sm mut" style="margin-bottom:8px">Avisa em até 5 minutos se você afastar ou tirar o stop, ou se a posição ficar 2 minutos sem stop. Precisa da ponte da Exness ligada no PC, onde a mesma mensagem aparece na hora.</div>
  ${e("avi", "✈️ Aviões militares e tensão no mundo")}<div class="sm mut" style="margin-bottom:8px">Avisa quando aparece avião militar novo em volta de Cuba, quando um de ataque, vigilância ou reabastecimento sai da Flórida para o sul e quando outra região passa do normal. Também avisa salto nas apostas de ataque, aviso novo de espaço aéreo e dois ou mais sinais juntos na mesma região. Das 23h às 7h, só o que for forte.</div>
  ${e("pt", "🔌 Ponte do Profit parada no pregão")}<div class="sm mut" style="margin-bottom:8px">Avisa se a ponte estava enviando e ficou 10 minutos sem mandar cotação. Em dia de turno, não avisa.</div>`;
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-alm]");
  if (!t) return;
  const a = t.dataset.alm;
  ((NP.mk = Array.isArray(NP.mk) ? NP.mk : ["b3", "ny", "tk"]),
    (NP.mk = NP.mk.includes(a)
      ? NP.mk.filter((o) => o !== a)
      : NP.mk.concat(a)));
  try {
    alSave();
  } catch {}
  alPaint();
});
function trAbertos() {
  return S.trades
    .filter((e) => isOpen(e) && lvKey(e))
    .map((e) => ({
      id: String(e.id),
      a: lvKey(e),
      sd: e.side === "V" ? "V" : "C",
      st: +e.stop > 0 ? +e.stop : null,
      al: [e.target, e.target2, e.target3].map(Number).filter((t) => t > 0),
    }))
    .filter((e) => e.st || e.al.length)
    .slice(0, 40);
}
{
  const e = npComTurno;
  npComTurno = function () {
    const t = e();
    try {
      t.abertos = trAbertos();
    } catch {}
    return t;
  };
}
(document.addEventListener("click", (e) => {
  e.target.closest(
    '[data-a="savetrade"],[data-qkok],[data-a="del"],[data-a="qclose"]',
  ) &&
    (clearTimeout(trAbertos._t),
    (trAbertos._t = setTimeout(() => turnoPushSync(!1), 5e3)));
}),
  (function () {
    const e = window.fetch.bind(window);
    window.fetch = async function (s, n) {
      try {
        const i = typeof s == "string" ? s : (s && s.url) || "";
        if (SESS && /\/functions\/v1\//.test(i)) {
          n = n || {};
          const l = new Headers(n.headers || {}),
            d = l.get("Authorization") || "",
            c = (cfg() || {}).key || "";
          if (!d || d === "Bearer " + c) {
            try {
              await tok();
            } catch {}
            SESS && l.set("Authorization", "Bearer " + SESS.at);
          }
          n = { ...n, headers: l };
        }
      } catch {}
      const r = Date.now();
      try {
        return await e(s, n);
      } catch (i) {
        if (
          !i ||
          i.name === "AbortError" ||
          !o(s, n) ||
          !(
            document.visibilityState !== "visible" ||
            t.hid >= r - 1e3 ||
            Date.now() - t.vis < 6e3
          )
        )
          throw i;
        return (
          await a(),
          await new Promise((l) => setTimeout(l, 1500)),
          e(s, n)
        );
      }
    };
    const t = { hid: 0, vis: 0 };
    document.addEventListener("visibilitychange", () => {
      document.visibilityState === "visible"
        ? (t.vis = Date.now())
        : (t.hid = Date.now());
    });
    const a = () =>
      document.visibilityState === "visible"
        ? Promise.resolve()
        : new Promise((s) => {
            const n = () => {
              document.visibilityState === "visible" &&
                (document.removeEventListener("visibilitychange", n), s());
            };
            document.addEventListener("visibilitychange", n);
          });
    function o(s, n) {
      if (typeof s != "string") return !1;
      n = n || {};
      const r = String(n.method || "GET").toUpperCase();
      if (
        /\/auth\/v1\//.test(s) ||
        /\/functions\/v1\/(analise|conta|resumo)/.test(s)
      )
        return !1;
      if (r === "GET" || r === "HEAD") return !0;
      if (n.body && typeof n.body != "string") return !1;
      if (/\/functions\/v1\//.test(s)) return !0;
      if (/\/rest\/v1\//.test(s)) {
        if (r === "PATCH" || r === "DELETE") return !0;
        const i = new Headers(n.headers || {});
        return /merge-duplicates/.test(i.get("Prefer") || "");
      }
      return !1;
    }
    try {
      window.top !== window.self &&
        (window.top.location = window.location.href);
    } catch {
      document.documentElement.innerHTML = "";
    }
  })());
const TERMOS_VER = "2026-10-17",
  TERMOS_CONTATO = "lucianosilva435@hotmail.com.br";
function vTermos() {
  const e = (t, a) =>
    `<h2>${t}</h2><div class="card sm" style="line-height:1.55">${a}</div>`;
  return `<h1>Termos de uso e privacidade</h1><p class="sm mut">Versão de ${fmtD(TERMOS_VER)}. Escrito em linguagem simples, de acordo com a LGPD (Lei 13.709/2018).</p>
${e("1. O que é o app", "O Diário de Trader é um diário pessoal para registrar e estudar as suas operações. <b>Não é recomendação de investimento</b>: análises, radar, sinais e textos da IA são estudo e podem errar. As decisões e os resultados são seus. Para usar é preciso ter 18 anos ou mais.")}
${e("2. Que dados ficam guardados", '<ul style="margin:4px 0 0 18px;padding:0"><li><b>Conta:</b> e-mail e senha (a senha fica criptografada pelo Supabase; ninguém consegue ler).</li><li><b>O que você registra:</b> trades, fotos, dias, anotações, regras, configurações e, se usar, resumos de livros e a ponte do Profit (cotações e operações).</li><li><b>Notificações:</b> o endereço de notificação do seu aparelho e as preferências (horários, trava do dia, stop e alvos dos trades abertos).</li></ul>')}
${e("3. Para que são usados", "Só para o app funcionar para você: sincronizar entre aparelhos, calcular estatísticas, mandar as notificações que você ligou e gerar análises quando você pede. Seus dados <b>não são vendidos</b> nem usados para publicidade.")}
${e("4. Quem ajuda a processar", '<ul style="margin:4px 0 0 18px;padding:0"><li><b>Supabase:</b> banco de dados, login e arquivos (os servidores podem ficar fora do Brasil).</li><li><b>Google Gemini:</b> recebe só o que você manda analisar (foto do gráfico, estatísticas, livro).</li><li><b>Serviço de e-mail:</b> confirmação de cadastro e troca de senha.</li><li><b>Apple e Google:</b> entregam as notificações no aparelho.</li><li><b>Cotações públicas</b> (Yahoo, TradingView, Banco Central, CNN): recebem só o código do ativo, nenhum dado seu.</li></ul>')}
${e("5. Segurança", "Cada conta só consegue ver e alterar os próprios dados (regras de acesso no banco). As conexões são criptografadas. Proteja o seu aparelho com senha ou Face ID: o app guarda uma cópia dos seus dados nele para funcionar sem internet.")}
${e("6. Por quanto tempo", "Enquanto a sua conta existir. Cópias automáticas do diário ficam por até 30 dias. PDFs de livros são apagados depois que o resumo fica pronto.")}
${e("7. Seus direitos", "Você pode, a qualquer momento: <b>ver e baixar</b> os seus dados (Painel → backup), <b>corrigir</b> (no próprio app) e <b>excluir a conta e todos os dados</b> (Conta → Excluir minha conta). Excluir a conta também retira o seu consentimento." + (TERMOS_CONTATO ? ` Dúvidas: <b>${esc(TERMOS_CONTATO)}</b>.` : ""))}
${e("8. Mudanças", "Se estes termos mudarem, o app avisa e mostra a nova versão.")}
<button class="btn s" style="margin-top:12px" data-a="gotab" data-id="${SESS ? "home" : "conta"}">‹ Voltar</button>`;
}
{
  const e = vConta;
  vConta = function () {
    let t = e();
    const a =
      '<button class="btn s" style="margin-top:12px;width:100%" data-a="gotab" data-id="termos">📄 Termos de uso e privacidade</button>';
    return !window.CLOUD_OK || !cfg() || RECOV
      ? t
      : SESS
        ? t +
          `${a}<h2>Zona de perigo</h2><div class="card"><b>Excluir minha conta</b><div class="sm mut" style="margin:4px 0 10px">Apaga para sempre a sua conta e todos os seus dados, aqui e na nuvem.</div><button class="btn d" data-cx="excluir">Excluir minha conta</button></div>`
        : (AM === "up"
            ? (t = t.replace(
                '<button class="btn" style="margin-top:10px;width:100%" data-a="auth">',
                `<label class="ck" style="margin-top:12px;align-items:flex-start"><input type="checkbox" data-termo${SY.termo ? " checked" : ""}><span class="sm">Tenho 18 anos ou mais e li e aceito os <b>Termos de uso e a Política de privacidade</b> (botão abaixo).</span></label><button class="btn" style="margin-top:10px;width:100%" data-a="auth">`,
              ))
            : (t = t.replace(
                '<div class="r sm" style="margin-top:8px">',
                '<button class="btn s" style="margin-top:8px;width:100%" data-cx="esqueci">Esqueci minha senha</button><div class="r sm" style="margin-top:8px">',
              )),
          SY.reenv &&
            (t = t.replace(
              /(<div class="r sm" style="margin-top:8px">[^<]*<\/div>)/,
              '$1<button class="btn s" style="margin-top:8px;width:100%" data-cx="reenviar">Reenviar e-mail de confirmação</button>',
            )),
          t + a);
  };
}
{
  const e = doAuth;
  doAuth = async function (t) {
    (await e(t),
      !SESS &&
        /Confirme seu e-mail|demorou|Conta criada/.test(SY.msg || "") &&
        ((SY.reenv = SY.reenv || SY.email), render()));
  };
}
document.addEventListener("change", (e) => {
  const t = e.target.closest("[data-termo]");
  t && (SY.termo = t.checked);
});
function delHtml() {
  return `<div class="ov" id="delc"><div class="sh"><div class="top"><h2 style="margin:0">Excluir minha conta</h2><button class="x" data-cx="delx">✕</button></div>
<p>Isto apaga <b>para sempre</b> a sua conta e tudo o que é seu: trades, fotos, dias, regras, resumos de livros, radar, cotações da ponte e notificações. <b>Não dá para desfazer.</b></p>
<p class="sm mut">Quer guardar uma cópia antes? Faça o backup completo no Painel.</p>
<label>Sua senha<input id="dsenha" type="password" autocomplete="current-password"></label>
<label>Digite EXCLUIR para confirmar<input id="dconf" autocapitalize="characters" autocomplete="off"></label>
<button class="btn d" data-cx="delgo" style="width:100%;margin-top:12px">Excluir minha conta e os meus dados</button><div class="r sm" id="dmsg" style="margin-top:8px"></div></div></div>`;
}
async function limpaAparelho() {
  const e = syncOwner();
  (window.AULAS?.limparConta && (await window.AULAS.limparConta(e)),
    assertSyncOwner(e),
    (SESS = null),
    (S = {
      trades: [],
      days: {},
      rules: [],
      seed: 1,
      mt: 0,
      ax: { onb: Date.now(), turno: { on: 0, letra: "A", dias: {} } },
    }));
  try {
    Object.keys(localStorage)
      .filter(
        (t) =>
          /^diario-/.test(t) && !["diario-cfg", "diario-theme"].includes(t),
      )
      .forEach((t) => APP_STORAGE.removeItem(t));
  } catch {}
  try {
    db && db.close && db.close();
  } catch {}
  await new Promise((t) => {
    try {
      const a = indexedDB.deleteDatabase("diario-trader");
      a.onsuccess = a.onerror = a.onblocked = () => t();
    } catch {
      t();
    }
  });
}
const CX = {
  async esqueci() {
    const e = (($("#ce") || {}).value || "").trim();
    if (((SY.email = e), !/.+@.+\..+/.test(e))) {
      ((SY.msg =
        "Digite o seu e-mail acima e toque de novo em Esqueci minha senha."),
        render());
      return;
    }
    ((SY.msg = "Enviando…"), render());
    try {
      (await rq(
        "/auth/v1/recover?redirect_to=" +
          encodeURIComponent(location.origin + location.pathname),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: e }),
        },
        !1,
      ),
        (SY.msg =
          "Se existir uma conta com esse e-mail, enviamos um link para criar uma senha nova. Veja também o spam."));
    } catch (t) {
      SY.msg = em(t);
    }
    render();
  },
  async reenviar() {
    const e = SY.reenv || (($("#ce") || {}).value || "").trim();
    if (e) {
      ((SY.msg = "Reenviando…"), render());
      try {
        (await rq(
          "/auth/v1/resend",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "signup", email: e }),
          },
          !1,
        ),
          (SY.msg =
            "Enviamos de novo o e-mail de confirmação para " +
            e +
            ". Veja também o spam."));
      } catch (t) {
        SY.msg = em(t);
      }
      render();
    }
  },
  excluir() {
    (document.getElementById("delc")?.remove(),
      document.body.insertAdjacentHTML("beforeend", delHtml()));
  },
  delx() {
    document.getElementById("delc")?.remove();
  },
  async delgo(e) {
    const t = (n) => {
        const r = $("#dmsg");
        r && (r.textContent = n);
      },
      a = $("#dsenha").value,
      o = $("#dconf").value.trim().toUpperCase(),
      s = cfg();
    if (o !== "EXCLUIR") {
      t("Digite EXCLUIR para confirmar.");
      return;
    }
    if (!a) {
      t("Digite a sua senha.");
      return;
    }
    ((e.disabled = !0), t("Excluindo a conta e os dados…"));
    try {
      const n = await rq("/functions/v1/conta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            acao: "excluir",
            senha: a,
            confirma: "EXCLUIR",
          }),
        }),
        r = await n.json().catch(() => ({}));
      if (!n.ok || !r.ok) throw new Error(r.error || "Erro " + n.status);
      (await limpaAparelho(),
        document.getElementById("delc")?.remove(),
        (SY.msg = "Sua conta e os seus dados foram excluídos."),
        irPara("conta"),
        setTimeout(() => {
          try {
            location.reload();
          } catch {}
        }, 2500));
    } catch (n) {
      ((e.disabled = !1), t(em(n)));
    }
  },
  turnoon() {
    (turnoSet((e) => {
      e.on = 1;
    }),
      render());
  },
};
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-cx]");
  !t || !CX[t.dataset.cx] || (e.preventDefault(), CX[t.dataset.cx](t));
});
function contaNova() {
  const e = S.ax || {};
  return (
    !e.onb &&
    !e.turno &&
    !S.trades.length &&
    !Object.keys(S.days || {}).length &&
    !(S.ops || []).length &&
    (!SESS || !!S.lastSyncAt)
  );
}
function onbHtml() {
  const e = (t, a, o, s) =>
    `<label class="ck"><input type="radio" name="onb-${t}" value="${a}" data-onb="${t}"${s ? " checked" : ""}><span>${o}</span></label>`;
  return `<div class="ov" id="onb"><div class="sh"><h2 style="margin:0 0 4px">👋 Bem-vindo ao Diário de Trader</h2><p class="sm mut">Quatro números para o app calcular o seu risco e travar o dia quando você passar do limite. Dá para mudar depois.</p>
<div class="g2"><label>Capital para operar (R$)<input type="text" inputmode="decimal" data-onb="cap" placeholder="10000"></label><label>Risco por trade (%)<input type="text" inputmode="decimal" data-onb="pct" value="1"></label></div>
<div class="g2"><label>Perda máxima no dia (R$)<input type="text" inputmode="decimal" data-onb="pd" placeholder="200"></label><label>Máximo de trades no dia<input type="text" inputmode="numeric" data-onb="nt" value="3"></label></div>
<div class="sm" style="margin-top:10px"><b>Você trabalha em escala de turno?</b> O app avisa para não operar nos dias de trabalho.</div>${e("turno", "n", "Não", 1)}${e("turno", "s", "Sim, quero cadastrar a minha escala")}
<div class="sm" style="margin-top:10px"><b>Está fazendo teste em mesa proprietária?</b></div>${e("mesa", "n", "Não", 1)}${e("mesa", "s", "Sim, quero acompanhar as regras da mesa")}
<button class="btn" data-onbx="ok" style="width:100%;margin-top:14px">Começar</button><button class="btn s" data-onbx="pular" style="width:100%;margin-top:8px">Pular por enquanto</button></div></div>`;
}
function onbSalva(e) {
  const t = (r) => {
      const i =
        document.querySelector(`[data-onb="${r}"]:checked`) ||
        document.querySelector(`input[data-onb="${r}"]:not([type="radio"])`);
      return i ? i.value : "";
    },
    a = (r) => +String(t(r)).replace(",", ".") || 0,
    o = S.ax ?? (S.ax = {}),
    s = !e && t("turno") === "s",
    n = !e && t("mesa") === "s";
  (e ||
    (a("cap") > 0 && (o["ct.cap"] = a("cap")),
    a("pct") > 0 && (o["ct.pct"] = Math.min(a("pct"), 10)),
    a("nt") > 0 && (o["ct.nd"] = Math.round(a("nt"))),
    (o.trava = {
      ...(o.trava || {}),
      ...(a("pd") > 0 ? { perdaDia: a("pd") } : {}),
      ...(a("nt") > 0 ? { maxTr: Math.round(a("nt")) } : {}),
    })),
    (o.turno = { on: s ? 1 : 0, letra: "A", dias: {}, niv: { ...TNV0 } }),
    (o.onb = Date.now()),
    save(),
    document.getElementById("onb")?.remove(),
    irPara(n ? "mesa" : "home"),
    scrollTo(0, 0),
    s &&
      window.toast &&
      toast(
        'Cadastre a sua escala no cartão "Escala de turno" do Início.',
        6e3,
      ));
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-onbx]");
  t && onbSalva(t.dataset.onbx === "pular");
});
{
  const e = render;
  function mostraOnbSeLivre() {
    try {
      if (document.getElementById("capa") || (window.DiarioCapa && window.DiarioCapa.aberta)) return;
      contaNova() &&
        !["conta", "termos"].includes(tab) &&
        !document.getElementById("onb") &&
        document.body.insertAdjacentHTML("beforeend", onbHtml());
    } catch {}
  }
  window.addEventListener("diario:capa-aberta", mostraOnbSeLivre);
  render = function () {
    e.apply(this, arguments);
    mostraOnbSeLivre();
  };
}
{
  const e = turnoCard;
  turnoCard = function () {
    const t = turnoGet();
    return !t.on && !Object.keys(t.dias || {}).length
      ? '<div class="card sm" style="display:flex;align-items:center;gap:8px"><span style="flex:1">🕐 Trabalha em escala de turno? O app avisa para não operar nos dias de trabalho.</span><button class="btn s" data-cx="turnoon">Ativar</button></div>'
      : e();
  };
}
function mesaSemana(e) {
  const t = mesaCalc(e),
    [a, o] = rng("w0"),
    s = t.ks.filter((i) => i >= a && i <= o),
    n = sum(s.map((i) => t.dias[i])),
    r = [...s].sort((i, l) => t.dias[l] - t.dias[i]);
  return {
    M: t,
    a,
    b: o,
    ks: s,
    sem: n,
    melhor: r[0] || null,
    pior: r.length > 1 ? r[r.length - 1] : null,
    falta: t.meta > 0 ? Math.max(0, t.meta - t.lucroEf) : null,
  };
}
function mesaSemHtml(e) {
  const t = mesaSemana(e),
    a = (n) => mFmt(e, n),
    o = t.M,
    s = (n) => `${dsem(n)} ${fmtD(n).slice(0, 5)}`;
  return `<div class="card"><div class="top"><b>📅 Semana na mesa</b><span class="sm mut">${fmtD(t.a).slice(0, 5)} a ${fmtD(t.b).slice(0, 5)}</span></div>
  <div class="kv" style="margin-top:8px">${[
    ["Resultado da semana", a(t.sem), cls(t.sem), t.ks.length + " pregão(ões)"],
    [
      "Falta para a meta",
      t.falta == null ? "–" : t.falta <= 0 ? "Batida ✅" : a(t.falta),
      t.falta === 0 ? "g" : "",
      o.meta > 0 ? "meta " + a(o.meta) : "sem meta",
    ],
    [
      "Folga até a perda máxima",
      o.margem == null ? "–" : a(o.margem),
      o.margem != null && o.pt && o.margem < o.pt * 0.3 ? "r" : "",
      o.pt ? "limite " + a(o.pt) : "sem limite",
    ],
    [
      "Melhor e pior dia",
      t.melhor
        ? `${a(o.dias[t.melhor])}${t.pior ? " / " + a(o.dias[t.pior]) : ""}`
        : "–",
      "",
      t.melhor
        ? s(t.melhor) + (t.pior ? " / " + s(t.pior) : "")
        : "sem operações",
    ],
  ]
    .map(
      ([n, r, i, l]) =>
        `<div class="card" style="margin:0;padding:10px"><span class="sm mut">${n}</span><div><b class="${i}" style="font-size:16px">${r}</b></div><div class="sm mut">${l}</div></div>`,
    )
    .join("")}</div></div>`;
}
{
  const e = vMesa;
  vMesa = function () {
    const t = e(),
      a = mesaCfg();
    if (!a) return t;
    try {
      return t.replace(
        /(<div class="kv" style="margin-top:10px">)/,
        mesaSemHtml(a) + "$1",
      );
    } catch {
      return t;
    }
  };
}
{
  const e = semPush;
  semPush = function () {
    const t = e();
    try {
      const a = mesaCfg();
      if (a && !a._antigo && t) {
        const o = mesaSemana(a),
          s = (r) => mFmt(a, r),
          n =
            `Mesa: ${s(o.sem)} na semana` +
            (o.falta != null
              ? o.falta <= 0
                ? ", meta batida"
                : `, faltam ${s(o.falta)} para a meta`
              : "") +
            (o.M.margem != null ? `, folga ${s(o.M.margem)}` : "") +
            ". ";
        ((t.corpo = n + t.corpo),
          t.corpo.length > 240 && (t.corpo = t.corpo.slice(0, 237) + "…"));
      }
    } catch {}
    return t;
  };
}
((function () {
  const e = TraderStyles.slot("legacy-021");
  ((e.textContent = TraderStyles.css("legacy-021")), TraderStyles.mount(e));
})(),
  Object.values(MESA_PRESETS).forEach((e) => {
    e.fonte = "mesa";
  }));
const MT = { ed: null },
  mtLista = () =>
    (S.mesaTr || []).filter((e) => !((S.del || {})[e.id] >= (e.u || 0)));
{
  const e = mesaItens;
  mesaItens = function (t) {
    if (!t || t.fonte !== "mesa") return e(t);
    let a = mtLista().map((o) => ({
      d: mesaDia(o.dt, +t.pregao || 0, t.cme),
      t: o.dt,
      v: +o.v || 0,
      q:
        o.q === "" || o.q == null
          ? null
          : t.moeda === "USD"
            ? mesaQtd(o.a, +o.q)
            : +o.q,
      a: o.a,
      id: o.id,
    }));
    return (
      t.inicio && (a = a.filter((o) => o.d >= t.inicio)),
      a.sort((o, s) => o.t.localeCompare(s.t))
    );
  };
}
function mesaCandidatos(e) {
  if (!e || e.fonte === "mesa" || e.fonte === "fx") return [];
  const t = String(e.ativos || "")
      .toUpperCase()
      .split(/[\s,;]+/)
      .filter(Boolean),
    a = (o) =>
      !t.length ||
      t.some((s) =>
        String(o || "")
          .toUpperCase()
          .startsWith(s),
      );
  return S.trades
    .map((o) => ({ t: o, c: calc(o) }))
    .filter(
      ({ t: o, c: s }) =>
        s.pl != null &&
        moedaT(o) === (e.fonte === "usd" ? "USD" : "BRL") &&
        a(o.ativo) &&
        (!e.inicio ||
          mesaDia(o.dtx || o.dt, +e.pregao || 0, e.cme) >= e.inicio),
    );
}
function mesaMigraHtml(e) {
  if (e.fonte === "mesa")
    return S.mesaUndo && Date.now() - S.mesaUndo.em < 7 * 864e5
      ? `<div class="card sm">Você moveu ${S.mesaUndo.trades.length} trade(s) do seu diário para a mesa. <button class="btn s" data-mtx="desfaz" style="margin-left:6px">Desfazer</button></div>`
      : "";
  const t = mesaCandidatos(e),
    a = (s) => mFmt(e, s),
    o = e.fonte === "usd" || !!String(e.ativos || "").trim();
  return `<div class="card" style="border-color:var(--am)"><b>⚠️ A mesa está misturada com a sua conta</b><div class="sm" style="margin:6px 0">Hoje os resultados desta mesa saem do seu diário pessoal e entram nas suas estatísticas, no Meu dia e no IR. Separe: as operações da mesa passam a ser lançadas aqui e saem do seu diário.</div>
  ${
    t.length
      ? `<div class="sm mut">Marque o que é da mesa (${t.length} encontrado(s) desde o início do teste):</div><div style="max-height:220px;overflow:auto;margin:6px 0">${t.map(({ t: s, c: n }) => `<label class="ck sm" style="margin:4px 0"><input type="checkbox" data-mtmov="${esc(s.id)}"${o ? " checked" : ""}><span>${fmtD(String(s.dtx || s.dt).slice(0, 10)).slice(0, 5)} · ${esc(s.ativo)} · ${esc(s.qty || "")} · <b class="${cls(n.pl)}">${a(n.pl)}</b></span></label>`).join("")}</div>
  <button class="btn" data-mtx="move" style="width:100%">Mover os marcados para a mesa e separar</button>`
      : ""
  }
  <button class="btn s" data-mtx="separa" style="width:100%;margin-top:8px">${t.length ? "Separar sem mover nada" : "Separar: lançar as operações da mesa aqui"}</button></div>`;
}
function mtLimite(e, t, a) {
  const o = e.moeda === "USD" ? mesaQtd(t, +a) : +a;
  return {
    n: o,
    lim: +e.contratos || 0,
    passa: +e.contratos > 0 && o > +e.contratos,
  };
}
function mesaOpsHtml(e) {
  if (e.fonte !== "mesa") return "";
  const t = MT.ed ? mtLista().find((i) => i.id === MT.ed) : null,
    a = (i) => mFmt(e, i),
    o = e.moeda === "USD" ? "US$" : "R$",
    s = loc().slice(0, 16),
    n = [...mtLista()]
      .sort((i, l) => String(l.dt).localeCompare(String(i.dt)))
      .slice(0, 30),
    r = (i) => esc(t ? (t[i] ?? "") : "");
  return `<h2>Operações da mesa</h2><div class="card"><div class="sm mut" style="margin-bottom:6px">Ficam só aqui: não entram nas estatísticas, no Meu dia, no calendário nem no IR da sua conta.</div>
  <div class="g2"><label>Data e hora da saída<input type="datetime-local" data-mt="dt" value="${t ? esc(t.dt) : s}"></label><label>Ativo<input data-mt="a" value="${r("a")}" placeholder="${e.moeda === "USD" ? "MES, MNQ, ES" : "WIN, WDO"}" autocapitalize="characters" autocomplete="off"></label></div>
  <div class="g3"><label>Lado<select data-mt="sd"><option value="C"${t && t.sd === "V" ? "" : " selected"}>Compra</option><option value="V"${t && t.sd === "V" ? " selected" : ""}>Venda</option></select></label><label>Contratos<input data-mt="q" inputmode="numeric" value="${r("q")}"></label><label>Resultado (${o})<input data-mt="v" inputmode="decimal" value="${r("v")}" placeholder="-150 ou 320"></label></div>
  <div class="g2"><label>Entrada (opcional)<input data-mt="pe" inputmode="decimal" value="${r("pe")}"></label><label>Saída (opcional)<input data-mt="ps" inputmode="decimal" value="${r("ps")}"></label></div>
  <label>Nota (opcional)<input data-mt="nota" value="${r("nota")}" autocomplete="off"></label>
  <div class="sm" id="mtav" style="margin-top:6px"></div>
  <button class="btn" data-mtx="salvar" style="width:100%;margin-top:8px">${t ? "Salvar alteração" : "Salvar operação"}</button>${t ? '<button class="btn s" data-mtx="cancela" style="width:100%;margin-top:6px">Cancelar edição</button>' : ""}</div>
  ${n.length ? `<div class="card">${n.map((i) => `<div class="top" style="padding:6px 0;border-bottom:1px solid var(--bd)"><div class="sm"><b>${esc(i.a)}</b> ${i.sd === "V" ? "venda" : "compra"}${i.q ? ` · ${esc(i.q)} contr.` : ""}<div class="mut">${dsem(String(i.dt).slice(0, 10))} ${fmtD(String(i.dt).slice(0, 10)).slice(0, 5)} ${String(i.dt).slice(11, 16)}${i.nota ? " · " + esc(i.nota) : ""}</div></div><div style="text-align:right"><b class="${cls(+i.v)}">${a(+i.v)}</b><div><button class="btn s" data-mtx="edita" data-id="${esc(i.id)}" style="padding:2px 8px;font-size:12px">Editar</button> <button class="btn s d" data-mtx="apaga" data-id="${esc(i.id)}" style="padding:2px 8px;font-size:12px">Apagar</button></div></div></div>`).join("")}</div>` : ""}`;
}
{
  const e = vMesa;
  vMesa = function () {
    let t = e();
    const a = mesaCfg();
    if (!a) return t;
    try {
      ((t = t.replace(
        "<h1>Mesa proprietária</h1>",
        "<h1>Mesa proprietária</h1>" + mesaMigraHtml(a),
      )),
        (t = t.replace(
          "<h2>Regras da mesa</h2>",
          mesaOpsHtml(a) + "<h2>Regras da mesa</h2>",
        )),
        a.fonte === "mesa" &&
          (t = t.replace(
            "Nenhuma operação desta mesa ainda. Confira a data de início e de onde vêm os trades nas regras abaixo.",
            'Nenhuma operação da mesa ainda: lance a primeira em "Operações da mesa", logo abaixo.',
          )));
    } catch {}
    return t;
  };
}
function mtAviso() {
  const e = mesaCfg(),
    t = document.getElementById("mtav");
  if (!e || !t) return;
  const a = ($('[data-mt="a"]') || {}).value || "",
    o = ($('[data-mt="q"]') || {}).value || "";
  if (!(+o > 0)) {
    t.textContent = "";
    return;
  }
  const s = mtLimite(e, a, o),
    n =
      e.moeda === "USD" && s.n !== +o
        ? ` = ${String(+s.n.toFixed(2)).replace(".", ",")} mini(s)`
        : "";
  t.innerHTML = s.lim
    ? s.passa
      ? `<span class="r">🛑 ${esc(o)} contrato(s)${n}: passa do limite da mesa (${s.lim}).</span>`
      : `<span class="g">✓ ${esc(o)} contrato(s)${n}: dentro do limite (${s.lim}).</span>`
    : "";
}
(document.addEventListener("input", (e) => {
  e.target.closest('[data-mt="a"],[data-mt="q"]') && mtAviso();
}),
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-mtx]");
    if (!t) return;
    const a = mesaCfg();
    if (!a) return;
    const o = t.dataset.mtx,
      s = () => {
        (save(), render());
      };
    if (o === "separa") ((a.fonte = "mesa"), mesaSalva(a), s());
    else if (o === "move") {
      const n = [...document.querySelectorAll("[data-mtmov]:checked")].map(
        (l) => l.dataset.mtmov,
      );
      if (!n.length) {
        alert(
          'Marque pelo menos um trade, ou toque em "Separar sem mover nada".',
        );
        return;
      }
      if (
        !confirm(
          `Mover ${n.length} trade(s) do seu diário para a mesa? Eles saem das suas estatísticas.`,
        )
      )
        return;
      const r = S.trades.filter((l) => n.includes(l.id)),
        i = Date.now();
      ((S.mesaTr = S.mesaTr || []),
        r.forEach((l) => {
          (S.mesaTr.push({
            id: "m" + l.id,
            dt: String(l.dtx || l.dt).slice(0, 16),
            a: l.ativo,
            sd: l.side === "V" ? "V" : "C",
            q: l.qty || "",
            v: +calc(l).pl || 0,
            pe: l.entry || "",
            ps: l.exit || "",
            nota: l.nota || "",
            u: i,
          }),
            ((S.del ?? (S.del = {}))[l.id] = i));
        }),
        (S.trades = S.trades.filter((l) => !n.includes(l.id))),
        (S.mesaUndo = { em: i, trades: r, ids: r.map((l) => "m" + l.id) }),
        (a.fonte = "mesa"),
        mesaSalva(a),
        s(),
        window.toast && toast(`${r.length} trade(s) movido(s) para a mesa.`));
    } else if (o === "desfaz") {
      const n = S.mesaUndo;
      if (!n || !confirm("Devolver esses trades para o seu diário?")) return;
      const r = Date.now();
      (n.trades.forEach((i) => {
        (delete (S.del || {})[i.id], S.trades.push({ ...i, u: r }));
      }),
        (S.mesaTr = (S.mesaTr || []).filter((i) => !n.ids.includes(i.id))),
        n.ids.forEach((i) => {
          (S.del ?? (S.del = {}))[i] = r;
        }),
        delete S.mesaUndo,
        s());
    } else if (o === "salvar") {
      const n = (m) => (($(`[data-mt="${m}"]`) || {}).value || "").trim(),
        r = (m) =>
          m === "" ? "" : +String(m).replace(/\./g, "").replace(",", "."),
        i = n("dt"),
        l = n("a").toUpperCase().slice(0, 14),
        d = n("q"),
        c = r(n("v"));
      if (!i || !l || c === "" || !isFinite(c)) {
        alert("Preencha a data, o ativo e o resultado.");
        return;
      }
      const p = mtLimite(a, l, d);
      if (
        p.passa &&
        !confirm(
          `Isso passa do limite da mesa (${p.lim} contrato(s)${a.moeda === "USD" ? " em minis" : ""}). Na conta da mesa isso pode reprovar o teste. Salvar mesmo assim?`,
        )
      )
        return;
      const u = {
        id: MT.ed || "m" + uid(),
        dt: i.slice(0, 16),
        a: l,
        sd: n("sd") === "V" ? "V" : "C",
        q: d.replace(/\D/g, ""),
        v: c,
        pe: n("pe"),
        ps: n("ps"),
        nota: n("nota").slice(0, 200),
        u: Date.now(),
      };
      ((S.mesaTr = (S.mesaTr || []).filter((m) => m.id !== u.id)),
        S.mesaTr.push(u),
        (MT.ed = null),
        s(),
        window.toast && toast("Operação da mesa salva."));
    } else if (o === "edita")
      ((MT.ed = t.dataset.id),
        render(),
        document
          .querySelector('[data-mt="a"]')
          ?.scrollIntoView({ block: "center" }),
        mtAviso());
    else if (o === "cancela") ((MT.ed = null), render());
    else if (o === "apaga") {
      if (!confirm("Apagar esta operação da mesa?")) return;
      const n = t.dataset.id;
      ((S.mesaTr = (S.mesaTr || []).filter((r) => r.id !== n)),
        ((S.del ?? (S.del = {}))[n] = Date.now()),
        MT.ed === n && (MT.ed = null),
        s());
    }
  }));
{
  const e = semPush;
  semPush = function () {
    const t = e();
    return (
      t && t.corpo && (t.corpo = t.corpo.replace("Brasil: ", "Bolsa: ")),
      t
    );
  };
}
const FN_VERSAO = "v90",
  /* v1054: cotações, notícias, ADRs, juros, candles e sentimento já rodam na Cloudflare. */
  FN_LISTA = [
    ["screener", "Faixa de preços do topo e Screener"],
    ["notificar", "Notificações"],
    ["macro", "Mundo"],
    ["radar", "Radar"],
    ["analise", "Análise com IA"],
    ["resumo", "Resumo de livros"],
    ["conta", "Excluir conta"],
  ],
  SYS = { busy: 0, res: null, em: 0 };
var sysTesta;
const sysProblemas = () => (SYS.res || []).filter((e) => e.st !== "ok");
function vStatus() {
  const e = cfg(),
    t = SYS.res,
    a = { ok: "✅", velha: "⚠️", nao: "❌", sem: "❌" },
    o = t && t.every((s) => s.st === "sem");
  return `<h1>Status do sistema</h1><p class="sm mut">Testa cada função do Supabase que o app usa e diz o que fazer quando alguma falha. Não mostra nem envia dados seus.</p>
  <div class="card sm"><div>App: <b>${APP_VER}</b> · conferência de versões por serviço</div><div style="margin-top:4px">Endereço do app (para o ALLOWED_ORIGINS): <b style="user-select:all">${esc(location.origin)}</b></div></div>
  <button class="btn" data-sys="testa" style="width:100%" ${SYS.busy ? "disabled" : ""}>${SYS.busy ? "Testando…" : "🩺 Testar agora"}</button>
  ${o ? `<div class="warn" style="margin-top:10px">Nenhuma função respondeu. Quase sempre é o secret <b>ALLOWED_ORIGINS</b> com um endereço diferente de <b>${esc(location.origin)}</b>: apague o secret ou coloque exatamente esse endereço. Se não for isso, confira a internet.</div>` : ""}
  ${
    t
      ? `<div class="card" style="margin-top:10px">${t.map((s) => `<div style="padding:7px 0;border-bottom:1px solid var(--bd)"><div><b>${a[s.st]} ${esc(s.f)}</b> <span class="sm mut">· ${esc(s.l)}</span></div><div class="sm ${s.st === "ok" ? "mut" : s.st === "velha" ? "am" : "r"}">${esc(s.msg)}</div></div>`).join("")}</div>
  <div class="sm mut">Testado às ${hm(SYS.em)}. ${sysProblemas().length ? sysProblemas().length + " função(ões) precisam de atenção." : "Tudo certo."}</div>`
      : ""
  }
  <button class="btn s" style="margin-top:12px" data-a="gotab" data-id="conta">‹ Voltar</button>`;
}
document.addEventListener("click", (e) => {
  e.target.closest('[data-sys="testa"]') && sysTesta();
});
{
  const e = vConta;
  vConta = function () {
    let t = e();
    if (!window.CLOUD_OK || !cfg() || RECOV) return t;
    /* v1054 (Etapa 2): sem teste automático das ~14 Edge Functions ao abrir a Conta.
       Eram chamadas ao Supabase a cada 6 h por aparelho (6 delas davam 404).
       O teste continua no botão "Status do sistema". */
    const a = sysProblemas().length,
      o = `<button class="btn s" style="margin-top:8px;width:100%" data-a="gotab" data-id="status">🩺 Status do sistema${a ? ` · <span class="am">${a} com problema</span>` : ""}</button>`;
    return t.replace(
      '<button class="btn s" style="margin-top:12px;width:100%" data-a="gotab" data-id="termos">',
      o +
        '<button class="btn s" style="margin-top:8px;width:100%" data-a="gotab" data-id="termos">',
    );
  };
}
var LST = { n: 60 };
CX.maisTr = () => {
  LST.n += 100;
  const e = scrollY;
  (render(), scrollTo(0, e));
};
{
  const e = () => {
    LST.n = 60;
  };
  document.addEventListener(
    "click",
    (t) => {
      t.target.closest('[data-a="gotab"],[data-tab],[data-a="lt"]') && e();
    },
    !0,
  );
}
{
  const e = numN,
    t = new Map();
  numN = function (a) {
    if (typeof a != "string") return e(a);
    let o = t.get(a);
    return (
      o === void 0 && ((o = e(a)), t.size > 2e4 && t.clear(), t.set(a, o)),
      o
    );
  };
}
{
  const e = moedaAtv,
    t = new Map();
  moedaAtv = function (a) {
    const o = a == null ? "" : String(a);
    let s = t.get(o);
    return (
      s === void 0 && ((s = e(a)), t.size > 5e3 && t.clear(), t.set(o, s)),
      s
    );
  };
}
{
  const e = mtDias,
    t = new Map();
  mtDias = function (a) {
    const o =
      a +
      "|" +
      S.mt +
      "|" +
      loc().slice(0, 10) +
      "|" +
      S.trades.length +
      "|" +
      (S.ops || []).length;
    if (t.has(o)) return t.get(o);
    const s = e(a);
    return (t.size > 20 && t.clear(), t.set(o, s), s);
  };
}
try {
  if (
    "serviceWorker" in navigator &&
    navigator.serviceWorker.addEventListener
  ) {
    const e = navigator.serviceWorker,
      t = !!e.controller;
    (e.addEventListener("controllerchange", () => {
      if (t) {
        if (
          document.querySelector(".ov") ||
          ((document.getElementById("sh") || {}).innerHTML || "").trim()
        ) {
          window.toast &&
            toast(
              "Nova versão do app pronta: feche e abra para atualizar.",
              6e3,
            );
          return;
        }
        try {
          if (sessionStorage.getItem("sw-rl")) return;
          sessionStorage.setItem("sw-rl", "1");
        } catch {}
        location.reload();
      }
    }),
      document.addEventListener("visibilitychange", () => {
        !document.hidden &&
          e.getRegistration &&
          e
            .getRegistration()
            .then((a) => a && a.update())
            .catch(() => {});
      }));
  }
} catch {}
const LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="lgbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e1f22"/><stop offset="1" stop-color="#0a0b0c"/></linearGradient><linearGradient id="lgln" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ac8439"/><stop offset="1" stop-color="#d4b57d"/></linearGradient></defs><rect width="512" height="512" rx="112" fill="url(#lgbg)"/><path d="M150 110 H250 C350 110 404 172 404 256 C404 340 350 402 250 402 H150 Z" fill="none" stroke="#efeeeb" stroke-width="30" stroke-linejoin="round"/><path d="M190 330 L240 276 L278 300 L352 200" fill="none" stroke="url(#lgln)" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/><path d="M318 196 L362 188 L356 232" fill="none" stroke="#d4b57d" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/></svg>';
if (
  ((function () {
    const e = TraderStyles.slot("legacy-022");
    ((e.id = "visual-v2"),
      (e.textContent = TraderStyles.css("legacy-022")),
      TraderStyles.mount(e));
  })(),
  new MutationObserver(() => {
    const e = document.querySelector("#mdr2 .hd > b, #mdr .mhd > b");
    e &&
      (e.outerHTML = `<div class="mlogo">${LOGO_SVG}<div><b>Diário de Trader</b><small>disciplina é o seu edge</small></div></div>`);
  }).observe(document.body, { childList: !0 }),
  HUB_M.splice(0, HUB_M.length, ...HUB_M.filter((e) => e[0] !== "mercado:cot")),
  MKT.tab === "cot")
) {
  MKT.tab = "mu";
  try {
    ls.set("diario-mkt-tab", "mu");
  } catch {}
}
{
  const e = vMercado;
  vMercado = function () {
    return (
      MKT.tab === "cot" &&
        ((MKT.tab = "mu"),
        setTimeout(() => {
          (irPara("juros"));
        }, 0)),
      e()
    );
  };
}
function jrExtraHtml() {
  const e = JR.data && JR.data.cot;
  if (!e) return "";
  const t = [
    [
      "fef2",
      "Minério · 2º vencimento",
      "curva do minério (o 1º está em Mundo)",
    ],
    [
      "ust2",
      "Treasury 2 anos",
      "juro curto dos EUA (o de 10 anos está em Mundo)",
    ],
    ["ust30", "Treasury 30 anos", "juro longo dos EUA"],
  ].filter(([o]) => e[o]);
  if (!t.length) return "";
  const a = ([o, s, n]) => {
    const r = e[o],
      i = o.startsWith("ust"),
      l = i ? r.cha : r.chp;
    return `<tr style="border-top:1px solid var(--bd)"><td style="padding:8px 2px"><a href="${j2tv(r.s)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none">${s}<div class="mut" style="font-size:11px">${esc(n)}</div></a></td><td style="text-align:right"><b>${jrN(r.close, i ? 3 : 2)}${i ? "%" : ""}</b></td><td style="text-align:right" class="${cls(l)}">${i ? j2pb(l == null ? null : l * 100) : l == null ? "–" : (l > 0 ? "+" : "") + jrN(l) + "%"}</td></tr>`;
  };
  return `<div class="card" style="margin-top:8px"><b>Complementos de mercado</b><div class="sm mut" style="margin:2px 0 4px">Petróleo, minério do mês, Treasury de 10 anos e dólar global ficam na aba Mundo.</div><table class="sm" style="width:100%;border-collapse:collapse">${t.map(a).join("")}</table><div class="sm mut" style="margin-top:6px">TradingView, ~15 min de atraso.</div></div>`;
}
{
  const e = vJuros;
  vJuros = function () {
    const t = e(),
      a = '<details class="card" data-jrs="sel"',
      o = t.indexOf(a);
    return o < 0
      ? t + jrExtraHtml()
      : t.slice(0, o) + jrExtraHtml() + t.slice(o);
  };
}
// Timer limitado à aba Mercado > Mundo (v756).
let MDO_AUTO_INTERVAL = null;
async function mdoAutoTick() {
  try {
    if (
      document.hidden ||
      tab !== "mercado" ||
      MKT.tab !== "mu" ||
      MDO.busy ||
      (MDO.ts && Date.now() - MDO.ts < 55e3) ||
      (MDO.errTs && Date.now() - MDO.errTs < 2 * 6e4)
    )
      return;
    const e = cfg();
    if (!e) return;
    const t = await edgeFetchAutenticado(e.url + "/functions/v1/macro", {
      method: "POST",
      headers: macroAuthHeaders(e),
      body: "{}",
    });
    if (!t.ok) { MDO.errTs = Date.now(); return; }
    const a = await t.json();
    if (!a || !a.mercados) return;
    ((MDO.v = a), (MDO.ts = Date.now()), (MDO.errTs = 0));
    try {
      ls.set("diario-mdo", a);
    } catch {}
    const o = scrollY;
    (mdoPaint(), scrollTo(0, o));
  } catch {}
}
function mdoAutoCiclo() {
  const ativo = typeof tab !== "undefined" && tab === "mercado" && MKT.tab === "mu";
  if (ativo && MDO_AUTO_INTERVAL === null) MDO_AUTO_INTERVAL = setInterval(mdoAutoTick,15e3);
  else if (!ativo && MDO_AUTO_INTERVAL !== null) {
    clearInterval(MDO_AUTO_INTERVAL); MDO_AUTO_INTERVAL = null;
  }
}

{
  const e = anxCall;
  anxCall = async function (t, opt) {
    const a = Date.now();
    let o = !1;
    const s = () => {
      document.visibilityState !== "visible" && (o = !0);
    };
    document.addEventListener("visibilitychange", s);
    try {
      return await e(t, opt);
    } catch (n) {
      const r = String((n && n.message) || n);
      throw o &&
        /Failed to fetch|NetworkError|Load failed|conex|network/i.test(r)
        ? new Error(
            'A tela apagou (ou o app saiu da frente) durante a análise e o iPhone cortou a conexão. Deixe o app aberto até terminar, sem bloquear a tela (pode levar até 2 minutos), e toque em "Atualizar relatório" de novo.',
          )
        : /^Erro 54\d|^Erro 50[234]/.test(r)
          ? new Error(
              "O servidor cortou a análise por tempo (" +
                r.replace(/^Erro /, "erro ") +
                '): a IA demorou mais que o limite do Supabase. Tente de novo em instantes. Se repetir, publique a função "analise" mais nova, que avisa antes de estourar o tempo.',
            )
          : /Failed to fetch|NetworkError|Load failed/i.test(r) &&
              Date.now() - a > 2e4
            ? new Error(
                "A conexão caiu no meio da análise (ela leva até 2 minutos). Deixe a tela acesa e tente de novo.",
              )
            : n;
    } finally {
      document.removeEventListener("visibilitychange", s);
    }
  };
}
{
  const e = anxBadge;
  anxBadge = function (t, ...a) {
    try {
      if (t && !t.dia) {
        const o = t.gerado || (t.j && t.j.gerado) || t.ts,
          s = o ? new Date(o) : null;
        if (s && !isNaN(s)) {
          const n = new Date(s.getTime() - s.getTimezoneOffset() * 6e4)
            .toISOString()
            .slice(0, 10);
          t = { ...t, dia: n };
        }
      }
    } catch {}
    return e(t, ...a);
  };
}
const OL_REGRAS = [
    {
      id: "obv",
      t: "OBV está permitindo (confirma a direção)",
      auto: "obv",
      ob: !0,
    },
    {
      id: "tend",
      t: "A favor da tendência (média 20 acima da 50 na compra, abaixo na venda)",
      auto: "tend",
    },
    { id: "mm", t: "Preço do lado certo da média de 20", auto: "mm" },
    {
      id: "vol",
      t: "Volume do último candle acima da média de 20",
      auto: "vol",
    },
    {
      id: "rr",
      t: "Risco/retorno de pelo menos 1:2 no alvo 1",
      auto: "rr",
      ob: !0,
    },
    { id: "nivel", t: "Entrada em suporte/resistência, pivô ou Fibonacci" },
    { id: "agenda", t: "Sem notícia forte na agenda até a entrada" },
    { id: "risco", t: "O stop cabe no meu risco por trade" },
  ],
  OL = { ed: null, arq: !1, au: {}, auMsg: "", busy: !1, px: {}, pxTs: 0 },
  olRegras = () => (Array.isArray(S.olR) && S.olR.length ? S.olR : OL_REGRAS),
  olLista = () =>
    (S.olho || []).filter((e) => !((S.del || {})[e.id] >= (e.u || 0))),
  olN = (e) => {
    if (e == null || e === "") return null;
    const t = String(e).trim(),
      a = +(/,/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t);
    return isFinite(a) ? a : null;
  },
  olF = (e) =>
    e == null
      ? "—"
      : Math.abs(e) >= 1e3
        ? e.toLocaleString("pt-BR", { maximumFractionDigits: 2 })
        : e.toLocaleString("pt-BR", {
            minimumFractionDigits: 2,
            maximumFractionDigits: Math.abs(e) < 10 ? 4 : 2,
          });
function olCalc(e, t) {
  const a = (e || []).filter((u) => Array.isArray(u) && u.length >= 5),
    o = a.length,
    s = a.map((u) => +u[4]),
    n = a.map((u) => +(u[5] || 0)),
    r = (u, m, f = u.length - 1) =>
      f + 1 < m
        ? null
        : u.slice(f + 1 - m, f + 1).reduce((x, v) => x + v, 0) / m,
    i = { n: o, obv: null, mm: null, tend: null, vol: null, txt: {} },
    l = t !== "V";
  if (o < 25)
    return ((i.txt.geral = "Poucos candles para calcular (" + o + ")."), i);
  if (n.filter((u) => u > 0).length / o >= 0.8) {
    const u = [0];
    for (let h = 1; h < o; h++)
      u.push(u[h - 1] + (s[h] > s[h - 1] ? n[h] : s[h] < s[h - 1] ? -n[h] : 0));
    const m = r(u, 20),
      f = u[o - 1] - u[o - 6],
      x = u[o - 1] > m && f > 0,
      v = u[o - 1] < m && f < 0;
    ((i.obv = l ? x : v),
      (i.txt.obv =
        (x
          ? "OBV subindo e acima da média de 20"
          : v
            ? "OBV caindo e abaixo da média de 20"
            : "OBV de lado (sem confirmação)") +
        (i.obv
          ? " → permite a " + (l ? "compra" : "venda")
          : " → não permite a " + (l ? "compra" : "venda"))));
    const g = r(n, 20, o - 2);
    ((i.vol = g > 0 ? n[o - 1] > g : null),
      (i.txt.vol =
        g > 0
          ? `Volume ${((n[o - 1] / g) * 100).toFixed(0)}% da média de 20`
          : "Sem volume"));
  } else
    ((i.txt.obv =
      "Sem volume nos candles deste ativo: confira o OBV no gráfico e marque à mão."),
      (i.txt.vol = i.txt.obv));
  const d = r(s, 20),
    c = r(s, 50),
    p = s[o - 1];
  return (
    (i.mm = l ? p > d : p < d),
    (i.txt.mm = `Preço ${olF(p)} ${p > d ? "acima" : "abaixo"} da média 20 (${olF(d)})`),
    c != null
      ? ((i.tend = l ? d > c : d < c),
        (i.txt.tend = `Média 20 (${olF(d)}) ${d > c ? "acima" : "abaixo"} da 50 (${olF(c)})`))
      : (i.txt.tend = "Poucos candles para a média de 50."),
    i
  );
}
function olRR(e) {
  const t = olN(e.e),
    a = olN(e.st);
  if (t == null || a == null || t === a) return [];
  const o = Math.abs(t - a),
    s = e.sd === "V" ? -1 : 1;
  return (e.al || [])
    .map(olN)
    .filter((n) => n != null)
    .map((n) => ({ a: n, rr: ((n - t) * s) / o }));
}
function olVeredito(e) {
  const t = olRegras(),
    a = e.rg || {};
  let o = 0;
  const s = [],
    n = [];
  t.forEach((i) => {
    a[i.id] === !0 ? o++ : (i.ob ? n : s).push(i);
  });
  const r = n.length ? "bloq" : s.length ? "quase" : "ok";
  return { ok: o, n: t.length, st: r, falta: s, bloq: n };
}
function olPreco(e) {
  const t = String(e || "").toUpperCase(),
    a = typeof lvQ == "function" ? lvQ(t) : null;
  if (a) return { px: a.ult, fonte: a.d ? "com atraso" : "Profit" };
  const o = OL.px[t];
  return o && Date.now() - o.up < 3e5
    ? { px: o.ult, fonte: "com atraso" }
    : null;
}
function olStatus(e) {
  const t = olPreco(e.a);
  if (!t) return "";
  const a = olN(e.e),
    o = olN(e.st),
    s = olN((e.al || [])[0]),
    n = e.sd === "V" ? -1 : 1,
    r = t.px;
  let i = "";
  return (
    o != null && (r - o) * n <= 0
      ? (i = '<span class="r">abaixo do stop: setup invalidado</span>'.replace(
          "abaixo",
          n > 0 ? "abaixo" : "acima",
        ))
      : s != null && (r - s) * n >= 0
        ? (i = '<span class="am">já passou do alvo 1</span>')
        : a != null && (r - a) * n >= 0
          ? (i = '<span class="g">na entrada ou além (acionaria)</span>')
          : a != null &&
            (i = `falta ${Math.abs(((a - r) / r) * 100)
              .toFixed(2)
              .replace(".", ",")}% até a entrada`),
    `<div class="sm" style="margin-top:6px">Agora <b>${olF(r)}</b> <span class="mut">(${t.fonte})</span> · ${i}</div>`
  );
}
function olCard(e) {
  const t = olVeredito(e),
    a = olRR(e),
    o = olRegras(),
    s = e.rg || {},
    n =
      t.st === "ok"
        ? '<span class="olb ok">✓ Dentro das regras</span>'
        : t.st === "bloq"
          ? `<span class="olb no">⛔ Bloqueado: ${esc(t.bloq.map((r) => r.t.split(" (")[0]).join(", "))}</span>`
          : `<span class="olb q">⚠ Falta ${t.falta.length}</span>`;
  return `<div class="card olc${e.arq ? " arq" : ""}" data-olid="${esc(e.id)}">
<div class="top"><span><b style="font-size:16px">${esc(e.a)}</b> <span class="olsd ${e.sd === "V" ? "v" : "c"}">${e.sd === "V" ? "Venda" : "Compra"}</span> <span class="sm mut">${esc(fmtD(e.dia))} · ${esc({ "1d": "Diário", "60m": "60 min", "15m": "15 min" }[e.tf] || "Diário")}</span></span>${n}</div>
<div class="olg"><div><small>Entrada</small><b>${olF(olN(e.e))}</b></div><div><small>Stop</small><b class="r">${olF(olN(e.st))}</b></div>${(
    e.al || []
  )
    .map(olN)
    .map((r, i) =>
      r == null
        ? ""
        : `<div><small>Alvo ${i + 1}${
            a.find((l) => l.a === r)
              ? " · 1:" +
                a
                  .find((l) => l.a === r)
                  .rr.toFixed(1)
                  .replace(".", ",")
              : ""
          }</small><b class="g">${olF(r)}</b></div>`,
    )
    .join("")}</div>
${olStatus(e)}
<details class="olr"><summary class="sm">Regras: <b>${t.ok}/${t.n}</b></summary>${o.map((r) => `<div class="sm olri">${s[r.id] === !0 ? '<span class="g">✓</span>' : s[r.id] === !1 ? '<span class="r">✗</span>' : '<span class="mut">·</span>'} ${esc(r.t)}${r.ob ? ' <span class="mut">(obrigatória)</span>' : ""}${e.au && e.au[r.id] ? `<div class="mut" style="margin-left:16px">${esc(e.au[r.id])}</div>` : ""}</div>`).join("")}${e.auEm ? `<div class="sm mut" style="margin-top:4px">Conferido sozinho em ${esc(new Date(e.auEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</div>` : ""}</details>
${e.nota ? `<div class="sm mut" style="margin-top:4px">${esc(e.nota)}</div>` : ""}
<div class="olbt"><button class="btn s" data-ol="edita" data-id="${esc(e.id)}">Editar</button><button class="btn s" data-ol="reconf" data-id="${esc(e.id)}">Conferir de novo</button><button class="btn s" data-ol="arq" data-id="${esc(e.id)}">${e.arq ? "Reativar" : "Arquivar"}</button><button class="x" data-ol="apaga" data-id="${esc(e.id)}" aria-label="Apagar">✕</button></div></div>`;
}
function olForm() {
  const e =
      OL.fForm ||
      (OL.ed && OL.ed !== "novo"
        ? olLista().find((n) => n.id === OL.ed) || {}
        : {}),
    t = olRegras(),
    a = OL.rgForm || e.rg || {},
    o = OL.au || {},
    s = (n, r, i, l, d = "") =>
      `<label>${r}<input data-olf="${n}" value="${esc(i ?? "")}" placeholder="${l || ""}" ${d}></label>`;
  return `<div class="card olform"><b>${OL.ed === "novo" ? "Novo trade de olho" : "Editar trade de olho"}</b>
<div class="g2" style="margin-top:8px">${s("a", "Ativo", e.a, "PETR4, WINZ26…", 'autocapitalize="characters"')}${s("dia", "Dia", e.dia || loc().slice(0, 10), "", 'type="date"')}</div>
<div class="g2"><label>Lado<select data-olf="sd"><option value="C"${e.sd !== "V" ? " selected" : ""}>Compra</option><option value="V"${e.sd === "V" ? " selected" : ""}>Venda</option></select></label><label>Tempo gráfico<select data-olf="tf">${[
    ["1d", "Diário"],
    ["60m", "60 min"],
    ["15m", "15 min"],
  ]
    .map(
      ([n, r]) =>
        `<option value="${n}"${(e.tf || "1d") === n ? " selected" : ""}>${r}</option>`,
    )
    .join("")}</select></label></div>
<div class="g2">${s("e", "Entrada", e.e, "0,00", 'inputmode="decimal"')}${s("st", "Stop", e.st, "0,00", 'inputmode="decimal"')}</div>
<div class="g3">${[0, 1, 2].map((n) => s("al" + n, "Alvo " + (n + 1), (e.al || [])[n], n ? "opcional" : "0,00", 'inputmode="decimal"')).join("")}</div>
<div id="olrr" class="sm mut" style="margin:2px 0 6px"></div>
${s("nota", "Nota", e.nota, "Por que esse trade? (opcional)", 'maxlength="200"')}
<div style="margin-top:10px"><b class="sm">Regras de seleção</b> <button class="btn s" data-ol="auto" style="margin-left:6px">${OL.busy ? "Conferindo…" : "🔎 Conferir automático"}</button></div>
<div class="sm mut" style="margin:4px 0 6px">${esc(OL.auMsg || "O app confere sozinho OBV, médias, volume e risco/retorno pelos candles do Yahoo (com atraso). As outras você marca.")}</div>
${t.map((n) => `<label class="olck"><input type="checkbox" data-olrg="${esc(n.id)}"${a[n.id] === !0 ? " checked" : ""}> <span>${esc(n.t)}${n.ob ? ' <span class="mut">(obrigatória)</span>' : ""}${n.auto ? ' <span class="olauto">auto</span>' : ""}${o[n.id] ? `<small class="mut" style="display:block">${esc(o[n.id])}</small>` : ""}</span></label>`).join("")}
<div class="olbt" style="margin-top:10px"><button class="btn" data-ol="salva">Salvar</button><button class="btn s" data-ol="cancela">Cancelar</button></div></div>`;
}
function olRegrasHtml() {
  const e = olRegras();
  return `<details class="olcfg"><summary class="sm">⚙️ Minhas regras de seleção (${e.length})</summary>
${e.map((t, a) => `<div class="olcr"><span class="sm">${esc(t.t)}${t.auto ? ' <span class="olauto">auto</span>' : ""}</span><label class="sm"><input type="checkbox" data-olob="${esc(t.id)}"${t.ob ? " checked" : ""}> obrigatória</label><button class="x" data-ol="rdel" data-id="${esc(t.id)}" aria-label="Remover regra">✕</button></div>`).join("")}
<div class="g2" style="grid-template-columns:1fr auto;align-items:end;margin-top:8px"><label class="sm">Nova regra<input data-olnova placeholder="Ex.: candle de força no fechamento" maxlength="120"></label><button class="btn s" data-ol="radd">Adicionar</button></div>
<button class="btn s" data-ol="rpadrao" style="margin-top:8px">Voltar às regras padrão</button>
<div class="sm mut" style="margin-top:6px">"Obrigatória": se ela não estiver marcada, o trade aparece como bloqueado. As regras com "auto" o app confere sozinho pelos candles (OBV, médias de 20/50, volume e risco/retorno).</div></details>`;
}
function olHtml() {
  const e = olLista().sort(
      (o, s) =>
        String(s.dia).localeCompare(String(o.dia)) || (s.u || 0) - (o.u || 0),
    ),
    t = e.filter((o) => !o.arq),
    a = e.filter((o) => o.arq);
  return `<div class="card olbox" id="olbox"><div class="top"><span><b>👀 Trades de olho</b> <span class="sm mut">${t.length ? t.length + " ativo(s)" : "ideias que você está acompanhando"}</span></span>${OL.ed ? "" : '<button class="btn s" data-ol="novo">+ Adicionar</button>'}</div>
${OL.ed ? olForm() : ""}
${t.length ? t.map(olCard).join("") : OL.ed ? "" : '<div class="sm mut" style="margin:8px 0">Anote aqui os trades que você achou interessantes: ativo, dia, entrada, stop e alvos. O app confere as suas regras (OBV e outras) e mostra quanto falta para a entrada.</div>'}
${a.length ? `<details class="olarq"><summary class="sm mut">Arquivados (${a.length})</summary>${a.slice(0, 30).map(olCard).join("")}</details>` : ""}
${olRegrasHtml()}
<div class="sm mut" style="margin-top:6px">Estudo, não recomendação. O preço vem da ponte do Profit ou, sem ela, com atraso.</div></div>`;
}
function olPinta() {
  const e = document.getElementById("olbox");
  if (!e) return;
  const t = [...e.querySelectorAll("details")].map((s) => s.open),
    a = scrollY,
    o = document.createElement("div");
  ((o.innerHTML = olHtml()),
    e.replaceWith(o.firstElementChild),
    [...document.getElementById("olbox").querySelectorAll("details")].forEach(
      (s, n) => {
        t[n] && (s.open = !0);
      },
    ),
    scrollTo(0, a),
    olRRForm());
}
function olLeForm() {
  const e = (t) =>
    ((document.querySelector(`[data-olf="${t}"]`) || {}).value || "").trim();
  return {
    a: e("a").toUpperCase().replace(/\s+/g, "").slice(0, 16),
    dia: e("dia"),
    sd: e("sd") === "V" ? "V" : "C",
    tf: e("tf") || "1d",
    e: e("e"),
    st: e("st"),
    al: [e("al0"), e("al1"), e("al2")].filter(Boolean),
    nota: e("nota").slice(0, 200),
  };
}
function olRgForm() {
  const e = {};
  return (
    document.querySelectorAll("[data-olrg]").forEach((t) => {
      e[t.dataset.olrg] = t.checked;
    }),
    e
  );
}
function olRRForm() {
  const e = document.getElementById("olrr");
  if (!e) return;
  const t = olLeForm(),
    a = olRR(t),
    o = olN(t.e),
    s = olN(t.st);
  let n = "";
  (o != null &&
    s != null &&
    (t.sd === "C" && s >= o
      ? (n = '<span class="r">Na compra o stop fica abaixo da entrada.</span>')
      : t.sd === "V" && s <= o
        ? (n = '<span class="r">Na venda o stop fica acima da entrada.</span>')
        : (n =
            `Risco ${olF(Math.abs(o - s))} (${((Math.abs(o - s) / o) * 100).toFixed(2).replace(".", ",")}%)` +
            (a.length
              ? " · " +
                a
                  .map(
                    (l, d) =>
                      `alvo ${d + 1} = 1:${l.rr.toFixed(1).replace(".", ",")}`,
                  )
                  .join(" · ")
              : ""))),
    (e.innerHTML = n));
  const r = a.length ? a[0].rr >= 2 : null,
    i = document.querySelector('[data-olrg="rr"]');
  i && r != null && !i.dataset.mexeu && (i.checked = r);
}
async function olAuto(e) {
  const t = olRR(e),
    a = {},
    o = {};
  t.length &&
    ((o.rr = t[0].rr >= 2),
    (a.rr = `Alvo 1 dá 1:${t[0].rr.toFixed(1).replace(".", ",")}`));
  const s = cfg();
  if (!s || !e.a)
    return {
      rg: o,
      au: a,
      msg: "Preencha o ativo para conferir OBV, médias e volume.",
    };
  const n = await fetch(s.url + "/functions/v1/candles", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: s.key },
      body: JSON.stringify({ ativo: e.a, intervalo: e.tf || "1d" }),
    }),
    r = await n.json().catch(() => ({}));
  if (!n.ok) throw new Error(r.error || "Erro " + n.status);
  const i = olCalc(r.candles || [], e.sd);
  for (const p of ["obv", "tend", "mm", "vol"])
    (i[p] != null && (o[p] = i[p]), i.txt[p] && (a[p] = i.txt[p]));
  const l = olRegras(),
    d = Object.keys(o).filter((p) => l.some((u) => u.id === p || u.auto === p)),
    c = !(r.candles || []).some((p) => +p[5] > 0);
  return {
    rg: o,
    au: a,
    msg:
      `Conferido em ${r.simbolo || e.a} (${{ "1d": "diário", "60m": "60 min", "15m": "15 min" }[e.tf || "1d"]}, ${i.n} candles${r.proxy ? ", usando " + r.simbolo + " como referência" : ""}). ${d.length} regra(s) marcadas sozinhas.` +
      (c
        ? ' Este ativo veio sem volume: OBV e volume você marca à mão. Se a função "candles" não foi atualizada, publique a nova.'
        : "") +
      (i.txt.geral ? " " + i.txt.geral : ""),
  };
}
function olAplica(e, t) {
  const a = olRegras(),
    o = { ...e };
  a.forEach((n) => {
    const r = n.auto || n.id;
    t.rg[r] != null && (o[n.id] = t.rg[r]);
  });
  const s = {};
  return (
    a.forEach((n) => {
      const r = n.auto || n.id;
      t.au[r] && (s[n.id] = t.au[r]);
    }),
    { rg: o, au: s }
  );
}
const olSalvaLista = () => {
  (save(), olPinta());
};
function olPintaAuto() {
  const e = document.getElementById("olbox");
  if (!e || OL.ed) return;
  const t = document.activeElement;
  (t && e.contains(t) && /INPUT|SELECT|TEXTAREA/.test(t.tagName)) ||
    (olPintaAuto._h !== olHtml() && (olPinta(), (olPintaAuto._h = olHtml())));
}
(document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-ol]");
  if (!t) return;
  const a = t.dataset.ol,
    o = t.dataset.id;
  if (a === "novo") {
    ((OL.ed = "novo"),
      (OL.au = {}),
      (OL.rgForm = null),
      (OL.fForm = null),
      (OL.auEm = null),
      (OL.auMsg = ""),
      olPinta(),
      document.querySelector('[data-olf="a"]')?.focus());
    return;
  }
  if (a === "cancela") {
    ((OL.ed = null),
      (OL.rgForm = null),
      (OL.fForm = null),
      (OL.auEm = null),
      olPinta());
    return;
  }
  if (a === "edita") {
    const s = olLista().find((n) => n.id === o);
    ((OL.ed = o),
      (OL.au = { ...((s && s.au) || {}) }),
      (OL.rgForm = null),
      (OL.fForm = null),
      (OL.auEm = null),
      (OL.auMsg = ""),
      olPinta(),
      document.getElementById("olbox")?.scrollIntoView({ block: "start" }));
    return;
  }
  if (a === "auto") {
    if (OL.busy) return;
    const s = olLeForm();
    ((OL.fForm = s),
      (OL.rgForm = olRgForm()),
      (OL.busy = !0),
      (OL.auMsg = "Buscando candles…"),
      olPinta());
    try {
      const n = await olAuto(s),
        r = olAplica(OL.rgForm, n);
      ((OL.rgForm = r.rg), (OL.au = r.au), (OL.auMsg = n.msg));
    } catch (n) {
      OL.auMsg = "Não consegui conferir: " + (n.message || n);
    }
    ((OL.busy = !1), (OL.auEm = Date.now()), olPinta());
    return;
  }
  if (a === "salva") {
    const s = olLeForm(),
      n = olN(s.e),
      r = olN(s.st);
    if (!s.a || !s.dia || n == null || r == null || !s.al.length) {
      alert("Preencha ativo, dia, entrada, stop e pelo menos o alvo 1.");
      return;
    }
    if ((s.sd === "C" && r >= n) || (s.sd === "V" && r <= n)) {
      alert(
        s.sd === "C"
          ? "Na compra o stop precisa ficar abaixo da entrada."
          : "Na venda o stop precisa ficar acima da entrada.",
      );
      return;
    }
    const i = OL.ed !== "novo" ? olLista().find((d) => d.id === OL.ed) : null,
      l = {
        ...(i || {}),
        ...s,
        id: i ? i.id : "ol" + uid(),
        rg: olRgForm(),
        au: OL.au || {},
        auEm: OL.auEm || (i && i.auEm) || null,
        arq: i ? !!i.arq : !1,
        u: Date.now(),
      };
    {
      const d = olRR(l);
      ((l.au = { ...l.au }),
        d.length
          ? (l.au.rr = `Alvo 1 dá 1:${d[0].rr.toFixed(1).replace(".", ",")}`)
          : delete l.au.rr);
    }
    ((S.olho = (S.olho || []).filter((d) => d.id !== l.id)),
      S.olho.push(l),
      (OL.ed = null),
      (OL.rgForm = null),
      (OL.au = {}),
      (OL.fForm = null),
      (OL.auEm = null),
      olSalvaLista(),
      window.toast && toast("Trade de olho salvo."),
      olPrecos(!0));
    return;
  }
  if (a === "reconf") {
    const s = olLista().find((n) => n.id === o);
    if (!s) return;
    ((t.textContent = "Conferindo…"), (t.disabled = !0));
    try {
      const n = await olAuto(s),
        r = olAplica(s.rg || {}, n);
      (Object.assign(s, {
        rg: r.rg,
        au: { ...(s.au || {}), ...r.au },
        auEm: Date.now(),
        u: Date.now(),
      }),
        save(),
        window.toast && toast("Regras conferidas de novo.", 2200));
    } catch (n) {
      alert("Não consegui conferir: " + (n.message || n));
    }
    olPinta();
    return;
  }
  if (a === "arq") {
    const s = olLista().find((n) => n.id === o);
    if (!s) return;
    ((s.arq = !s.arq), (s.u = Date.now()), olSalvaLista());
    return;
  }
  if (a === "apaga") {
    if (!confirm("Apagar este trade de olho?")) return;
    ((S.olho = (S.olho || []).filter((s) => s.id !== o)),
      ((S.del ?? (S.del = {}))[o] = Date.now()),
      OL.ed === o && (OL.ed = null),
      olSalvaLista());
    return;
  }
  if (a === "radd") {
    const s = document.querySelector("[data-olnova]"),
      n = ((s && s.value) || "").trim();
    if (!n) return;
    ((S.olR = [...olRegras(), { id: "r" + uid(), t: n.slice(0, 120) }]),
      (S.olRu = Date.now()),
      olSalvaLista());
    return;
  }
  if (a === "rdel") {
    const s = olRegras();
    if (s.length <= 1) {
      alert("Deixe pelo menos uma regra.");
      return;
    }
    const n = s.find((r) => r.id === o);
    if (!n || !confirm(`Remover a regra "${n.t}"?`)) return;
    ((S.olR = s.filter((r) => r.id !== o)),
      (S.olRu = Date.now()),
      olSalvaLista());
    return;
  }
  if (a === "rpadrao") {
    if (!confirm("Voltar às regras padrão? As regras que você criou somem."))
      return;
    ((S.olR = OL_REGRAS.map((s) => ({ ...s }))),
      (S.olRu = Date.now()),
      olSalvaLista());
    return;
  }
}),
  document.addEventListener("change", (e) => {
    const t = e.target.closest("[data-olob]");
    if (t) {
      ((S.olR = olRegras().map((o) =>
        o.id === t.dataset.olob ? { ...o, ob: t.checked } : o,
      )),
        (S.olRu = Date.now()),
        olSalvaLista());
      return;
    }
    const a = e.target.closest("[data-olrg]");
    (a && (a.dataset.mexeu = "1"),
      e.target.closest('[data-olf="sd"]') && olRRForm());
  }),
  document.addEventListener("input", (e) => {
    e.target.closest("[data-olf]") && olRRForm();
  }));
async function olPrecos(e) {
  if (
    tab !== "live" ||
    document.hidden ||
    !SESS ||
    (!e && Date.now() - OL.pxTs < 6e4)
  )
    return;
  const t = cfg();
  if (!t) return;
  const a = /^(WIN|WDO|IND|DOL|BGI|CCM|ICF|WSP|DI1)/,
    o = [
      ...new Set(
        olLista()
          .filter((s) => !s.arq)
          .map((s) => String(s.a).toUpperCase()),
      ),
    ].filter(
      (s) => !a.test(s) && !(typeof lvQ == "function" && lvQ(s) && !lvQ(s).d),
    );
  if (o.length) {
    OL.pxTs = Date.now();
    try {
      const s = await fetch(t.url + "/functions/v1/precos", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: t.key },
          body: JSON.stringify({
            br: o.filter((r) => /\d/.test(r)),
            us: o.filter((r) => !/\d/.test(r)),
          }),
        }),
        n = await s.json();
      if (!s.ok) return;
      for (const r of [n.br || {}, n.us || {}])
        for (const i in r)
          r[i] > 0 && (OL.px[i.toUpperCase()] = { ult: +r[i], up: Date.now() });
      olPintaAuto();
    } catch {}
  }
}
let olClosedTs1681 = 0;
if ((setInterval(() => {
  if (document.hidden) return;
  const s = window.DiarioSessoes;
  const fechada = s?.session ? (['fechado', 'post'].includes(s.session('B3', Date.now())?.state) && ['fechado', 'post'].includes(s.session('NYSE', Date.now())?.state)) : false;
  if (fechada && Date.now() - olClosedTs1681 < 900000) return;
  if (fechada) olClosedTs1681 = Date.now();
  olPrecos(!1);
}, 15e3), typeof vLive == "function")) {
  const e = vLive;
  vLive = function () {
    return (
      setTimeout(() => {
        (olRRForm(), olPrecos(!1));
      }, 0),
      e
        .apply(this, arguments)
        .replace("<h1>Cotações ao vivo</h1>", "<h1>Ao vivo</h1>" + olHtml())
    );
  };
}
if (typeof lvcPaint == "function") {
  const e = lvcPaint;
  lvcPaint = function () {
    (e.apply(this, arguments), tab === "live" && olPintaAuto());
  };
}
(function () {
  const e = TraderStyles.slot("legacy-023");
  ((e.textContent = TraderStyles.css("legacy-023")), TraderStyles.mount(e));
})();
function jsonTolerante(e) {
  if (typeof e != "string") return null;
  const t = e.replace(/```(?:json)?/gi, ""),
    a = t.indexOf("{");
  if (a < 0) return null;
  const o = t.slice(a),
    s = '"\\/bfnrtu';
  let n = "",
    r = !1,
    i = [],
    l = "";
  const d = (p) => {
    try {
      return JSON.parse(p);
    } catch {
      return;
    }
  };
  for (let p = 0; p < o.length; p++) {
    const u = o[p];
    if (r) {
      if (u === "\\") {
        const m = o[p + 1];
        m !== void 0 && s.includes(m) ? ((n += u + m), p++) : (n += "\\\\");
        continue;
      }
      if (u === '"') {
        ((r = !1), (n += u), (l = '"'));
        continue;
      }
      if (
        u ===
        `
`
      ) {
        n += "\\n";
        continue;
      }
      if (u === "\r") continue;
      if (u === "	") {
        n += "\\t";
        continue;
      }
      n += u;
      continue;
    }
    if (/\s/.test(u)) {
      n += u;
      continue;
    }
    if (
      ((u === '"' || u === "{" || u === "[") &&
        (l === '"' || l === "}" || l === "]" || /[0-9el]/.test(l)) &&
        i.length &&
        (n += ","),
      u === '"')
    ) {
      ((r = !0), (n += u), (l = ""));
      continue;
    }
    if (u === "{" || u === "[") {
      (i.push(u === "{" ? "}" : "]"), (n += u), (l = u));
      continue;
    }
    if (u === "}" || u === "]") {
      if (
        ((n = n.replace(/,\s*$/, "")), i.pop(), (n += u), (l = u), !i.length)
      ) {
        const m = d(n);
        if (m !== void 0) return m;
        break;
      }
      continue;
    }
    ((n += u), (l = u));
  }
  let c = r ? n + '"' : n;
  for (let p = 0; p < 80 && c.length > 1; p++) {
    const u = c.replace(/[\s,:]+$/, ""),
      m = fechamentos(u);
    if (m !== null) {
      const x = d(u + m);
      if (x !== void 0) return x;
    }
    const f = ultimoCorte(c);
    if (f <= 0) break;
    c = c.slice(0, f);
  }
  return null;
}
function fechamentos(e) {
  const t = [];
  let a = !1;
  for (let o = 0; o < e.length; o++) {
    const s = e[o];
    if (a) {
      s === "\\" ? o++ : s === '"' && (a = !1);
      continue;
    }
    s === '"'
      ? (a = !0)
      : s === "{"
        ? t.push("}")
        : s === "["
          ? t.push("]")
          : (s === "}" || s === "]") && t.pop();
  }
  return a ? null : t.reverse().join("");
}
function ultimoCorte(e) {
  let t = !1,
    a = -1;
  for (let o = 0; o < e.length; o++) {
    const s = e[o];
    if (t) {
      s === "\\" ? o++ : s === '"' && (t = !1);
      continue;
    }
    s === '"'
      ? (t = !0)
      : s === ","
        ? (a = o)
        : (s === "{" || s === "[") && (a = o + 1);
  }
  return a >= e.length ? e.length - 1 : a;
}
function anxConserta(e) {
  try {
    const t = e && e.relatorio;
    if (!t || typeof t.texto_bruto != "string") return e;
    const a = jsonTolerante(t.texto_bruto);
    if (!a || typeof a != "object") return e;
    const o = a.relatorio && typeof a.relatorio == "object" ? a.relatorio : a;
    return (
      Object.keys(o).length && (e.relatorio = { ...o, _consertado: 1 }),
      e
    );
  } catch {
    return e;
  }
}
{
  const e = anxTec;
  anxTec = function (t, ...a) {
    return e(anxConserta(t), ...a);
  };
}
{
  const e = anxFun;
  anxFun = function (t, ...a) {
    return e(anxConserta(t), ...a);
  };
}
{
  const e = anxPos;
  anxPos = function (t, ...a) {
    return e(anxConserta(t), ...a);
  };
}
{
  const e = anxImg;
  anxImg = function (t, ...a) {
    return e(anxConserta(t), ...a);
  };
}
{
  const e = anxItem;
  anxItem = function (t, ...a) {
    return e(anxConserta(t), ...a);
  };
}
const IMPX = {
    plat: (() => {
      try {
        return ls.get("diario-imp-plat") || "profit";
      } catch {
        return "profit";
      }
    })(),
    dest: "auto",
    rowDest: {},
  },
  CME_MULT = {
    ES: 50,
    MES: 5,
    NQ: 20,
    MNQ: 2,
    YM: 5,
    MYM: 0.5,
    RTY: 50,
    M2K: 5,
    CL: 1e3,
    MCL: 100,
    QM: 500,
    GC: 100,
    MGC: 10,
    SI: 5e3,
    SIL: 1e3,
    HG: 25e3,
    NG: 1e4,
    ZB: 1e3,
    ZN: 1e3,
    ZF: 1e3,
    ZT: 2e3,
    "6E": 125e3,
    M6E: 12500,
    "6B": 62500,
    "6J": 125e5,
    "6A": 1e5,
  };
function cmeMult(e) {
  const t = String(e || "")
    .toUpperCase()
    .replace(/^[@\/]/, "")
    .replace(/[\s.].*$/, "")
    .match(
      /^(M2K|M6E|MES|MNQ|MYM|MCL|MGC|SIL|6[EBJA]|ES|NQ|YM|RTY|CL|QM|GC|SI|HG|NG|ZB|ZN|ZF|ZT)(?:[FGHJKMNQUVXZ]\d{1,2}|\d{0,2}!?|)$/,
    );
  return t ? CME_MULT[t[1]] : null;
}
const impNum = (e) => {
  let t = String(e ?? "")
    .replace(/R\$|US\$|\$|\s/g, "")
    .replace(/[^\d,.\-]/g, "");
  if (!t || t === "-") return null;
  /,\d{1,8}$/.test(t)
    ? (t = t.replace(/\./g, "").replace(",", "."))
    : /^-?\d{1,3}(\.\d{3})+$/.test(t)
      ? (t = t.replace(/\./g, ""))
      : (t = t.replace(/,/g, ""));
  const a = +t;
  return isFinite(a) ? a : null;
};
function impData(e, t) {
  const a = (String(e || "") + " " + String(t || "")).trim();
  let o = a.match(
    /(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
  );
  if (o) {
    const s = +o[3] < 100 ? 2e3 + +o[3] : +o[3];
    return new Date(
      s,
      +o[2] - 1,
      +o[1],
      +(o[4] || 0),
      +(o[5] || 0),
      +(o[6] || 0),
    );
  }
  return (
    (o = a.match(
      /(\d{4})-(\d{2})-(\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
    )),
    o
      ? new Date(
          +o[1],
          +o[2] - 1,
          +o[3],
          +(o[4] || 0),
          +(o[5] || 0),
          +(o[6] || 0),
        )
      : null
  );
}
const impLado = (e) => {
  const t = String(e || "")
    .trim()
    .toUpperCase();
  return /^(C|COMPRA|BUY|B|COMPRADO|LONG|C\/)/.test(t)
    ? "C"
    : /^(V|VENDA|SELL|S|VENDIDO|SHORT)/.test(t)
      ? "V"
      : null;
};
function impGenerico(e) {
  const t = e
    .replace(/\r/g, "")
    .split(
      `
`,
    )
    .filter((A) => A.trim());
  if (t.length < 2) throw new Error("Arquivo vazio.");
  const a = [";", ",", "	"]
      .map((A) => [
        A,
        t.slice(0, 15).reduce((C, I) => C + I.split(A).length, 0),
      ])
      .sort((A, C) => C[1] - A[1])[0][0],
    o = (A) => {
      const C = [];
      let I = "",
        J = !1;
      for (const se of A) {
        if (se === '"') {
          J = !J;
          continue;
        }
        se === a && !J ? (C.push(I.trim()), (I = "")) : (I += se);
      }
      return (C.push(I.trim()), C);
    },
    s = (A) =>
      String(A || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    n = {
      ativo:
        /^(ativo|simbolo|papel|ticker|instrumento|contrato|ativo\/contrato|symbol|codigo|asset)$/,
      lado: /^(lado|c\/v|natureza|operacao|side|direcao|sentido|compra\/venda|tipo de operacao)$/,
      qtd: /(qtd|quantidade|qtde|lotes?|contratos|quantity|volume)/,
      preco: /(preco medio|preco exec|preco|price|avg)/,
      data: /^(data|data\/hora|data e hora|hora|horario|dt|criacao|criado em|executad[ao] em|abertura|time|date|datetime)/,
      hora: /^(hora|horario|time)$/,
      status: /(status|estado|situacao)/,
      entrada: /(preco (de )?entrada|entrada|preco abertura|open price|entry)/,
      saida: /(preco (de )?saida|saida|preco fechamento|close price|exit)/,
      res: /(resultado|p&l|pnl|lucro|ganho|profit)/,
      dt1: /(fechamento|saida em|data saida|data de saida|close time|encerramento)/,
    };
  let r = -1,
    i = [];
  for (let A = 0; A < Math.min(40, t.length); A++) {
    const C = o(t[A]).map(s);
    if (
      ["ativo", "lado", "qtd", "preco", "data"].filter((I) =>
        C.some((J) => n[I].test(J)),
      ).length >= 3 &&
      C.some((I) => n.ativo.test(I))
    ) {
      ((r = A), (i = C));
      break;
    }
  }
  if (r < 0)
    throw new Error(
      "Não reconheci as colunas desse arquivo. Ele precisa ter pelo menos ativo, lado (compra/venda), quantidade, preço e data. Me mande um exemplo do arquivo para ajustar.",
    );
  const l = (A, C = []) =>
      i.findIndex((I, J) => n[A].test(I) && !C.includes(J)),
    d = l("ativo"),
    c = l("lado"),
    p =
      i.findIndex((A) => /exec/.test(A) && n.qtd.test(A)) >= 0
        ? i.findIndex((A) => /exec/.test(A) && n.qtd.test(A))
        : l("qtd"),
    u = l("status"),
    m = l("res"),
    f = i.findIndex(
      (A) =>
        n.entrada.test(A) &&
        /preco|price|entrada|entry/.test(A) &&
        !/data|hora|time/.test(A),
    ),
    x = i.findIndex(
      (A) =>
        n.saida.test(A) &&
        /preco|price|saida|exit/.test(A) &&
        !/data|hora|time/.test(A),
    ),
    v =
      i.findIndex((A) => /preco medio|avg/.test(A)) >= 0
        ? i.findIndex((A) => /preco medio|avg/.test(A))
        : i.findIndex((A) => /preco exec/.test(A)) >= 0
          ? i.findIndex((A) => /preco exec/.test(A))
          : l("preco"),
    g = l("data"),
    h = i.findIndex((A, C) => n.hora.test(A) && C !== g),
    b = l("dt1", [g]),
    y = t
      .slice(r + 1)
      .map(o)
      .filter((A) => A.length >= Math.max(d, p) + 1 && A[d]);
  if (f >= 0 && x >= 0 && f !== x) {
    const A = [];
    if (
      (y.forEach((C) => {
        const I = String(C[d]).toUpperCase().trim(),
          J = impLado(C[c]),
          se = impNum(C[p]),
          Ie = impNum(C[f]),
          Pe = impNum(C[x]),
          Me = impData(C[g], h >= 0 ? C[h] : ""),
          ue = b >= 0 ? impData(C[b]) : Me;
        !I ||
          !J ||
          !(se > 0) ||
          Ie == null ||
          !Me ||
          A.push({
            a: I,
            side: J,
            t0: Me,
            t1: ue || Me,
            op: [[Ie, Math.abs(se)]],
            cl: Pe != null ? [[Pe, Math.abs(se)]] : [],
            open: Pe == null ? 1 : 0,
            res: m >= 0 ? impNum(C[m]) : null,
          });
      }),
      !A.length)
    )
      throw new Error(
        "Reconheci as colunas, mas nenhuma operação completa (ativo, lado, quantidade, entrada e data).",
      );
    return { orders: [], trs: A };
  }
  const j = (A) =>
      u < 0 ||
      (/exec|preench|fill|total|conclu|negoci|trade/i.test(String(A || "")) &&
        !/cancel|rejeit|parcialmente cancel/i.test(String(A || ""))),
    k = [];
  if (
    (y.forEach((A) => {
      if (!j(u >= 0 ? A[u] : "")) return;
      const C = String(A[d]).toUpperCase().trim(),
        I = impLado(A[c]),
        J = impNum(A[p]),
        se = impNum(A[v]),
        Ie = impData(A[g], h >= 0 ? A[h] : "");
      !C ||
        !I ||
        !(J > 0) ||
        se == null ||
        !Ie ||
        k.push({
          a: C,
          lado: I,
          st: "Executada",
          cr: Ie,
          stop: null,
          tipo: "",
          fills: [[Ie, se, Math.abs(J)]],
        });
    }),
    !k.length)
  )
    throw new Error(
      "Reconheci as colunas, mas nenhuma ordem executada com ativo, lado, quantidade, preço e data.",
    );
  return { orders: k, trs: impTrips(k) };
}
{
  const e = impLoad;
  impLoad = function (t) {
    IMPX.rowDest = {};
    let a = null;
    try {
      (e(t), (a = !0));
    } catch (s) {
      a = s;
    }
    if (a === !0) {
      ((IM.fonte =
        IMPX.plat === "blackarrow" ||
        (/CME|COMEX|NYMEX|CBOT/.test(t.slice(0, 3e3)) && IMPX.plat !== "profit")
          ? "BlackArrow"
          : "Profit"),
        impRefresh());
      return;
    }
    const o = impGenerico(t);
    if (!o.trs.length)
      throw new Error("Não encontrei operações nesse arquivo.");
    ((IM = {
      orders: o.orders,
      trs: o.trs,
      cfg: impDefaults(o.orders, o.trs),
      off: new Set(),
      fonte: IMPX.plat === "blackarrow" ? "BlackArrow" : (IMPX.plat, "CSV"),
    }),
      impRefresh());
  };
}
{
  const e = impBuild;
  impBuild = function () {
    const t = e();
    return (
      t.forEach((a, o) => {
        const s = IM.trs[o] || {},
          n = cmeMult(a.t.ativo);
        (n &&
          ((a.t.pv = n),
          (a.cme = 1),
          a.t.exit !== "" &&
            (a.pl =
              (a.t.exit - a.t.entry) *
                (a.t.side === "C" ? 1 : -1) *
                a.t.qty *
                n -
              (a.t.cost || 0))),
          s.res != null && isFinite(s.res) && ((a.pl = s.res), (a.resArq = 1)),
          IM.fonte &&
            IM.fonte !== "Profit" &&
            ((a.t.setup = "Importado da " + IM.fonte),
            (a.t.nota = a.t.nota.replace(
              "Custos não vêm no relatório.",
              "Importado de " + IM.fonte + ".",
            ))));
      }),
      t
    );
  };
}
{
  const e = impRefresh;
  impRefresh = function () {
    e();
    const t = new Set((S.mesaTr || []).map((a) => a.id));
    IM.rows.forEach((a) => {
      t.has("m" + a.t.id) && IM.dup.add(a.t.id);
    });
  };
}
const IMP_DEST = [
    ["auto", "Automático (como o app detecta)"],
    ["D", "Day trade"],
    ["S", "Swing trade"],
    ["O", "Opções"],
    ["mesa", "Mesa proprietária"],
  ],
  impDestDe = (e) => IMPX.rowDest[e.id] || IMPX.dest;
{
  const e = vImport;
  vImport = function () {
    const t = e(),
      a = `<div class="card" style="margin:8px 0"><div class="g2"><label>Plataforma<select data-imppl><option value="profit"${IMPX.plat === "profit" ? " selected" : ""}>Profit (histórico de ordens)</option><option value="blackarrow"${IMPX.plat === "blackarrow" ? " selected" : ""}>BlackArrow</option><option value="outra"${IMPX.plat === "outra" ? " selected" : ""}>Outra (CSV com colunas)</option></select></label>
<label>Mandar para<select data-impds>${IMP_DEST.map(([o, s]) => `<option value="${o}"${IMPX.dest === o ? " selected" : ""}>${s}</option>`).join("")}</select></label></div>
<div class="sm mut" style="margin-top:6px">${IMPX.plat === "profit" ? "No Profit: histórico de ordens → exportar CSV." : "Na BlackArrow (ou outra plataforma): exporte o histórico de ordens ou de operações em CSV. O app reconhece as colunas pelo nome (ativo, lado, quantidade, preço, data; ou entrada, saída e resultado). Futuros da CME (ES, MES, NQ, MNQ, CL, GC…) usam o multiplicador em dólar."} Você pode mudar o destino de cada operação na lista.</div></div>`;
    return t
      .replace('<label class="btn s"', a + '<label class="btn s"')
      .replace(
        "📂 Escolher arquivo CSV",
        "📂 Escolher arquivo CSV" +
          (IMPX.plat === "profit"
            ? " do Profit"
            : IMPX.plat === "blackarrow"
              ? " da BlackArrow"
              : ""),
      );
  };
}
{
  const e = impPrev;
  impPrev = function () {
    let t = e();
    return (
      !IM ||
        !IM.rows ||
        (IM.rows.forEach((a) => {
          const o = a.t;
          if (IM.dup.has(o.id)) return;
          const s = impDestDe(o),
            n = `data-a="imptog" data-id="${o.id}"`,
            r = t.indexOf(n);
          if (r < 0) return;
          const i = t.indexOf("</div></div>", r);
          if (i < 0) return;
          const l = `<div class="sm" style="margin-top:4px"><select data-impdr="${o.id}" style="padding:4px 6px;font-size:13px;width:auto">${IMP_DEST.map(([d, c]) => `<option value="${d}"${s === d ? " selected" : ""}>${d === "auto" ? "Automático: " + (o.tipo === "D" ? "Day trade" : o.tipo === "O" ? "Opção" : "Swing") : c}</option>`).join("")}</select>${a.cme ? ' <span class="am">CME · US$</span>' : ""}${a.resArq ? ' <span class="mut">resultado do arquivo</span>' : ""}${s === "mesa" && o.exit === "" ? ' <span class="r">aberta: não vai para a mesa</span>' : ""}</div>`;
          t = t.slice(0, i) + l + t.slice(i);
        }),
        IM.rows.forEach((a) => {
          if (!a.cme || a.pl == null) return;
          const o = t.indexOf(`data-id="${a.t.id}"`);
          if (o < 0) return;
          const s = t.indexOf('<div class="rt ', o);
          if (s < 0) return;
          const n = t.indexOf(">", s) + 1,
            r = t.indexOf("</div>", n);
          t =
            t.slice(0, n) +
            "US$ " +
            (+a.pl).toLocaleString("pt-BR", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }) +
            t.slice(r);
        })),
      t
    );
  };
}
(document.addEventListener(
  "click",
  (e) => {
    e.target.closest("[data-impdr]") && e.stopPropagation();
  },
  !0,
),
  document.addEventListener("change", (e) => {
    const t = e.target.closest("[data-imppl]");
    if (t) {
      IMPX.plat = t.value;
      try {
        ls.set("diario-imp-plat", t.value);
      } catch {}
      render();
      return;
    }
    const a = e.target.closest("[data-impds]");
    if (a) {
      ((IMPX.dest = a.value), (IMPX.rowDest = {}), render());
      return;
    }
    const o = e.target.closest("[data-impdr]");
    o && ((IMPX.rowDest[o.dataset.impdr] = o.value), render());
  }),
  document.addEventListener(
    "click",
    (e) => {
      if (!e.target.closest('[data-a="impgo"]') || !IM || !IM.rows) return;
      (e.stopPropagation(), e.preventDefault());
      const t = IM.rows.filter(
        (l) => !IM.dup.has(l.t.id) && !IM.off.has(l.t.id),
      );
      let a = 0,
        o = 0,
        s = 0,
        n = 0;
      const r = { D: 0, S: 0, O: 0 };
      (t.forEach((l) => {
        const d = impDestDe(l.t);
        if (d === "mesa") {
          if (l.t.exit === "" || l.pl == null) {
            n++;
            return;
          }
          ((S.mesaTr = S.mesaTr || []),
            S.mesaTr.push({
              id: "m" + l.t.id,
              dt: String(l.t.dt).slice(0, 16),
              a: l.t.ativo,
              sd: l.t.side,
              q: String(l.t.qty),
              v: +(+l.pl).toFixed(2),
              pe: l.t.entry,
              ps: l.t.exit,
              nota: "Importado " + (IM.fonte ? "da " + IM.fonte : "do arquivo"),
              u: Date.now(),
            }),
            s++);
          return;
        }
        const c = d === "auto" ? l.t.tipo : d;
        if (IM.upd.has(l.t.id)) {
          const u = S.trades.find((m) => m.id === l.t.id);
          u &&
            ((u.exit = l.t.exit), (u.dtx = l.t.dtx), (u.u = Date.now()), o++);
          return;
        }
        const p = { ...l.t, tipo: c, u: Date.now() };
        (c === "O" && l.t.tipo !== "O" && (p.estr = p.estr || "Outra"),
          S.trades.push(p),
          a++,
          (r[c] = (r[c] || 0) + 1));
      }),
        save());
      const i = [
        r.D ? r.D + " day trade" : "",
        r.S ? r.S + " swing" : "",
        r.O ? r.O + " opções" : "",
        s ? s + " na mesa proprietária" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      ((IM = {
        msg:
          "✅ " +
          (a + s) +
          " operação(ões) importada(s)" +
          (i ? " (" + i + ")" : "") +
          (o ? " e " + o + " aberta(s) encerrada(s)" : "") +
          (n
            ? ". " +
              n +
              " aberta(s) não foram para a mesa (a mesa só recebe operações fechadas)."
            : "."),
      }),
        render());
    },
    !0,
  ),
  document.addEventListener(
    "change",
    async (e) => {
      const t = e.target;
      if (t.id !== "impf" || !t.files || !t.files[0]) return;
      e.stopPropagation();
      const a = await t.files[0].arrayBuffer();
      let o;
      try {
        o = new TextDecoder("utf-8", { fatal: !0 }).decode(a);
      } catch {
        o = new TextDecoder("windows-1252").decode(a);
      }
      try {
        impLoad(o.replace(/^\ufeff/, ""));
      } catch (s) {
        IM = { err: s.message || "Não consegui ler o arquivo." };
      }
      ((t.value = ""), render());
    },
    !0,
  ));
const AG = { v: {}, ts: {}, busy: 0, err: "", sem: 0, rot: 0 };
try {
  const e = ls.get("diario-agenda");
  e && e.v && (AG.v = e.v);
} catch {}
// v608: bandeiras SVG nítidas e circulares (CDN de bandeiras do TradingView) no lugar dos emojis.
const AG_FL = Object.fromEntries(
    ["BR", "US", "CN", "EU", "DE", "GB", "JP", "CA"].map((p) => [
      p,
      `<img class="ag-flag" src="https://s3-symbol-logo.tradingview.com/country/${p}.svg" alt="${p}" width="16" height="16" loading="lazy" decoding="async" referrerpolicy="no-referrer">`,
    ]),
  ),
  AG_NM = {
    BR: "Brasil",
    US: "EUA",
    CN: "China",
    EU: "Zona do Euro",
    DE: "Alemanha",
    GB: "Reino Unido",
    JP: "Japão",
    CA: "Canadá",
  },
  AG_DS = [
    "DOMINGO",
    "SEGUNDA",
    "TERÇA",
    "QUARTA",
    "QUINTA",
    "SEXTA",
    "SÁBADO",
  ],
  agDia = (e) =>
    new Date(e).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
  agHora = (e) =>
    new Date(e).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    });
async function agCarrega(e) {
  const t = AG.sem;
  if (
    AG.busy ||
    (!e && AG.v[t] && Date.now() - (AG.ts[t] || 0) < 10 * 6e4) ||
    (!e && AG.err && Date.now() - (AG.errTs || 0) < 2 * 6e4)
  )
    return;
  /* v811: agenda vem do snapshot público da Cloudflare; Supabase só como reserva. */
  if (window.DiarioPublico && !window.DIARIO_DEMO && (t === 0 || t === 1)) {
    AG.busy = 1;
    try {
      const v = await window.DiarioPublico.get("/v1/agenda?semana=" + t, { ttl: 15 * 6e4 });
      if (v && Array.isArray(v.eventos) && v.eventos.length) {
        ((AG.v[t] = v), (AG.ts[t] = Date.now()), (AG.err = ""));
        try { ls.set("diario-agenda", { v: AG.v }); } catch {}
        AG.busy = 0; agPaint(); return;
      }
    } catch {} finally { AG.busy = 0; }
  }
  const a = cfg();
  if (!a) {
    ((AG.err = "Configure o Supabase na aba Conta."), agPaint());
    return;
  }
  ((AG.busy = 1), (AG.err = ""), agPaint());
  try {
    const o = await edgeFetchAutenticado(a.url + "/functions/v1/macro", {
        method: "POST",
        headers: macroAuthHeaders(a),
        body: JSON.stringify({ modo: "agenda", semana: t }),
      }),
      s = await o.json().catch(() => ({}));
    if (!o.ok)
      throw new Error(
        o.status === 404
          ? 'Função "macro" não encontrada: publique-a no Supabase.'
          : s.error || "Erro " + o.status,
      );
    if (!Array.isArray(s.eventos))
      throw new Error(
        'Para ver a semana inteira, publique a nova versão da função "macro" no Supabase. Enquanto isso, segue o quadro do TradingView.',
      );
    ((AG.v[t] = s), (AG.ts[t] = Date.now()));
    try {
      ls.set("diario-agenda", { v: AG.v });
    } catch {}
  } catch (o) {
    ((AG.err = String(o.message || o)), (AG.errTs = Date.now()));
  }
  ((AG.busy = 0), agPaint());
}
function agPaint() {
  if (tab !== "mercado" || MKT.tab !== "ag") return;
  const e = window.scrollY;
  (render(), window.scrollTo(0, e));
}
/* v1805: valor "Atual" da agenda só aparece depois do horário do evento. */
function agAtualV1805(e, agora = Date.now()) {
  if (!e || e.atual == null || e.atual === "") return "";
  const t = Date.parse(e.em);
  return Number.isFinite(t) && t > agora ? "" : e.atual;
}
function agFiltra(e) {
  const t = String(MKT.ct || ""),
    a = t.split(",").length > 3,
    o = a ? null : new Set(t.toUpperCase().split(",")),
    s = new Set(
      String(MKT.im || "0,1")
        .split(",")
        .map(Number),
    );
  let n = 0;
  return {
    out: e.filter((r) =>
      (o && !o.has(r.p)) || !s.has(r.imp)
        ? !1
        : r.rotina && !AG.rot
          ? (n++, !1)
          : !0,
    ),
    rot: n,
  };
}
const agImp = (e) =>
  `<span class="ag-imp i${e + 2}" title="${["baixa", "média", "alta"][e + 1]} importância">${"<i></i>".repeat(3)}</span>`;
function agHtml() {
  const e = AG.v[AG.sem];
  if (!e)
    return AG.busy
      ? '<div class="sm mut" style="padding:12px 0">Carregando a agenda…</div>'
      : "";
  const { out: t, rot: a } = agFiltra(e.eventos || []),
    o = Date.now(),
    s = agDia(new Date().toISOString()),
    n = t.find((p) => Date.parse(p.em) > o - 5 * 6e4),
    r = {};
  t.forEach((p) => {
    (r[agDia(p.em)] = r[agDia(p.em)] || []).push(p);
  });
  /* v1271: seus ativos ligados a cada evento (por tema) e balanços previstos da carteira na semana. */
  const AA = window.DiarioAgendaAtivos,
    agMeus = AA ? AA.meus() : [],
    agB = {};
  if (AA && (e.eventos || []).length) {
    const ds = (e.eventos || []).map((p) => agDia(p.em)).sort();
    AA.balancos(ds[0], ds[ds.length - 1], agMeus).forEach((b) => {
      (agB[b.data] = agB[b.data] || []).push(b.tk);
      r[b.data] = r[b.data] || [];
    });
  }
  const agBal = (p) =>
    (agB[p] || []).length
      ? `<div class="ag-ev ag-bal"><div class="ag-h">BAL.</div><div class="ag-fl"></div><div class="ag-tx"><div><b>Balanço previsto:</b> ${agB[p].map((tk) => `<button type="button" class="ag-afb" data-fa-abrir="${esc(tk)}">${esc(tk)}</button>`).join(" ")}</div><div class="ag-n sm mut">Seus ativos · data do consenso público, pode mudar.</div></div></div>`
      : "";
  const i = [];
  t.filter((p) => p.imp === 1).forEach((p) => {
    const u =
      p.p + p.t.replace(/ (mensal|anual|tri\/tri|pr\xe9via|final)$/, "");
    i.some((m) => m.k === u) || i.push({ k: u, e: p });
  });
  const l = Object.keys(r).sort(),
    d = (p) => {
      /* v1805: "Atual" só depois do horário do evento (o EIA de 12h30 saiu com o anterior às 10h30). */
      const atualV = agAtualV1805(p, o);
      const u =
          (Date.parse(p.em) < o - 3e5 && !atualV) || Date.parse(p.em) < o - 3e5
            ? " pas"
            : "",
        m = [
          atualV
            ? `<span><span class="mut">Atual</span> <b>${esc(atualV)}</b></span>`
            : "",
          p.proj
            ? `<span><span class="mut">Proj.</span> ${esc(p.proj)}</span>`
            : "",
          p.ant
            ? `<span><span class="mut">Ant.</span> ${esc(p.ant)}</span>`
            : "",
        ]
          .filter(Boolean)
          .join("");
      const af = AA ? AA.afetaMeus(p, agMeus) : [],
        afH = af.length
          ? `<div class="ag-af sm"><span class="mut">Seus ativos:</span> ${af.map((tk) => `<button type="button" class="ag-afb" data-fa-abrir="${esc(tk)}">${esc(tk)}</button>`).join(" ")}</div>`
          : "";
      const reading=window.DiarioInterpretacao?.calendarSurprise({...p,atual:atualV||undefined},e.em);
      const surprise=reading?`<div class="sm mut">Surpresa: ${reading.delta.toLocaleString('pt-BR',{maximumFractionDigits:4})} ${esc(reading.unit)} (${esc(reading.direction)} do consenso). ${esc(reading.note)}</div>`:'';
      return `<div class="ag-ev${u}${n && p === n ? " prox" : ""}${af.length ? " meu" : ""}"><div class="ag-h">${agHora(p.em)}</div><div class="ag-fl">${AG_FL[p.p] || ""}</div><div class="ag-tx"><div><b>${esc(AG_NM[p.p] || p.p)}:</b> ${esc(p.t)}${p.per ? ` <span class="mut">(${esc(p.per)})</span>` : ""} ${agImp(p.imp)}${n && p === n ? ' <span class="ag-tag">próximo</span>' : ""}</div>${m ? `<div class="ag-n sm">${m}</div>` : ""}${surprise}${afH}</div></div>`;
    },
    c = (p) => {
      const u = new Date(p + "T12:00:00-03:00"),
        m = u.getUTCDay(),
        f = m === 0;
      if (p < s && AG.sem === 0) {
        const x = r[p].length;
        return `<details class="ag-dia ag-pas" data-agd="${p}"${(AG.ab || {})[p] ? " open" : ""}><summary class="ag-dh" style="cursor:pointer;list-style:none;opacity:.6"><b>${p.slice(8, 10)}/${p.slice(5, 7)}</b> <span>${f ? "DOMINGO" : AG_DS[m]}</span> <span class="mut sm">· ${x} evento(s) · já passou</span> <span class="mut" style="float:right">${(AG.ab || {})[p] ? "▾" : "▸"}</span></summary>${agBal(p)}${r[p].map(d).join("")}</details>`;
      }
      return `<div class="ag-dia${p === s ? " hoje" : ""}"><div class="ag-dh">${f ? '<span>ANTES DA SEMANA</span> <span class="mut">domingo ' + p.slice(8, 10) + "/" + p.slice(5, 7) + "</span>" : `<b>${p.slice(8, 10)}/${p.slice(5, 7)}</b> <span>${AG_DS[m]}</span>`}${p === s ? ' <span class="ag-tag">hoje</span>' : ""}</div>${agBal(p)}${r[p].map(d).join("")}</div>`;
    };
  return `${
    i.length
      ? `<div class="ag-dest"><div class="sm mut">Destaques da semana</div><div>${i
          .slice(0, 10)
          .map(
            ({ e: p }) =>
              `<span class="ag-chip">${AG_FL[p.p] || ""} ${esc(p.t.replace(/ (mensal|anual|tri\/tri)$/, ""))} <span class="mut">${AG_DS[new Date(agDia(p.em) + "T12:00:00-03:00").getUTCDay()].slice(0, 3).toLowerCase()}</span></span>`,
          )
          .join("")}</div></div>`
      : ""
  }
  ${l.length ? l.map(c).join("") : '<div class="sm mut" style="padding:12px 0">Nenhum evento com esses filtros nesta semana.</div>'}
  <div class="sm mut" style="margin-top:8px">Horários de Brasília. ${t.length} evento(s)${a ? ` · ${a} de rotina escondido(s) (leilões de títulos, inspeções de grãos, estoques semanais) <button class="btn s" data-ag="rot" style="padding:2px 8px">mostrar</button>` : AG.rot ? ' <button class="btn s" data-ag="rot" style="padding:2px 8px">esconder rotina</button>' : ""}. Fonte: calendário econômico do TradingView${e.em ? ", às " + hm(Date.parse(e.em)) : ""}; o Focus de segunda (8h25) o app acrescenta quando não vem. ${agImp(1)} alta · ${agImp(0)} média · ${agImp(-1)} baixa.</div>`;
}
function vAgenda(e) {
  const t = AG.v[AG.sem],
    a = AG.err && !t;
  return `<div class="card"><div class="top"><b>Agenda econômica</b><button class="btn s" data-ag="rf">${AG.busy ? "…" : "↻ Atualizar"}</button></div>${e}
  ${mkRow(["Esta semana", "Próxima semana"].map((o, s) => `<button class="btn${AG.sem === s ? "" : " s"}" data-ag="sem" data-v="${s}">${o}</button>`).join(""))}
  <div class="sm mut">País</div>${mkRow(MK_CT.map(([o, s]) => mkBtn("ct", o, s, MKT.ct === o)).join(""))}<div class="sm mut">Importância</div>${mkRow(MK_IM.map(([o, s]) => mkBtn("im", o, s, MKT.im === o)).join(""))}
  ${AG.err ? `<div class="sm ${a ? "am" : "r"}" style="margin:6px 0">${esc(AG.err)}</div>` : ""}
  ${a ? '<div id="mkcal" style="min-height:560px"></div><div class="sm mut" style="margin-top:6px">Quadro do TradingView (mostra só parte dos eventos).</div>' : `<div id="agbox">${agHtml()}</div>`}</div>`;
}
{
  const e = vMercado;
  vMercado = function () {
    if (MKT.tab !== "ag") return e.apply(this, arguments);
    const t = MKT.tab,
      a =
        '<div class="seg mk-seg" style="margin:10px 0">' +
        mkBtn("tab", "ag", "Agenda", t === "ag") +
        mkBtn("tab", "nt", "Notícias", t === "nt") +
        mkBtn("tab", "cot", "Cotações", t === "cot") +
        mkBtn("tab", "se", "Sentimento", t === "se") +
        mkBtn("tab", "al", "Alertas", t === "al") +
        "</div>";
    return vAgenda(a);
  };
}
{
  const e = mkCal;
  mkCal = function () {
    (document.getElementById("mkcal") && e(), setTimeout(() => agCarrega(), 0));
  };
}
(document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-ag]");
  if (!t) return;
  const a = t.dataset.ag;
  a === "rf"
    ? agCarrega(!0)
    : a === "sem"
      ? ((AG.sem = +t.dataset.v || 0), (AG.err = ""), agCarrega(!0))
      : a === "rot" && ((AG.rot = AG.rot ? 0 : 1), agPaint());
}),
  (function () {
    const e = TraderStyles.slot("legacy-024");
    ((e.textContent = TraderStyles.css("legacy-024")), TraderStyles.mount(e));
  })());
const SET = {
    v: (() => {
      try {
        return ls.get("diario-setores") || null;
      } catch {
        return null;
      }
    })(),
    ts: 0,
    busy: 0,
    err: "",
    reg: (() => {
      try {
        return ls.get("diario-setores-reg") || "us";
      } catch {
        return "us";
      }
    })(),
  },
  SET_P = [
    ["d", "Hoje"],
    ["w", "5 dias"],
    ["m", "1 mês"],
    ["t", "3 meses"],
  ];
async function setCarrega(e) {
  if (SET.busy || (!e && (SET.v || SET.err) && Date.now() - SET.ts < 3 * 6e4))
    return;
  const t = cfg();
  if (t) {
    ((SET.busy = 1), (SET.err = ""), setPaint());
    try {
      const a = await edgeFetchAutenticado(t.url + "/functions/v1/macro", {
          method: "POST",
          headers: macroAuthHeaders(t),
          body: JSON.stringify({ modo: "setores" }),
        }),
        o = await a.json().catch(() => ({}));
      if (!a.ok) throw new Error(o.error || "Erro " + a.status);
      if (!("us" in o) && !("br" in o))
        throw new Error(
          'Para ver os setores, publique a nova versão da função "macro" no Supabase.',
        );
      ((SET.v = o), (SET.ts = Date.now()));
      try {
        ls.set("diario-setores", o);
      } catch {}
    } catch (a) {
      ((SET.err = String(a.message || a)), (SET.ts = Date.now()));
    }
    ((SET.busy = 0), setPaint());
  }
}
function setPaint() {
  if (tab !== "mercado" || MKT.tab !== "mu") return;
  const e = window.scrollY;
  (render(), window.scrollTo(0, e));
}
function setPainel(e, t, a, o) {
  const s = e.filter((i) => i[t] != null).sort((i, l) => l[t] - i[t]);
  if (!s.length) return "";
  const n = Math.max(...s.map((i) => Math.abs(i[t])), 0.5) * 1.05,
    r = (i) => {
      const l = (Math.abs(i[t]) / n) * 50,
        d = i[t] >= 0;
      return `<div class="set-r"><span class="set-n">${esc(i.n)}</span><span class="set-b"><i class="set-z"></i><i class="set-bar ${d ? "g" : "r"}" style="left:${d ? 50 : 50 - l}%;width:${Math.max(l, 0.6)}%"></i></span><b class="set-v ${d ? "g" : "r"}">${(i[t] > 0 ? "+" : "") + mdoN(i[t])}%</b></div>`;
    };
  return `<div class="set-p"><div class="set-h"><b>${a}</b>${o && o[t] != null ? `<span class="sm mut">${esc(o.n)} <b class="${o[t] >= 0 ? "g" : "r"}">${(o[t] > 0 ? "+" : "") + mdoN(o[t])}%</b></span>` : ""}</div>${s.map(r).join("")}</div>`;
}
function setHtml() {
  const e = SET.v,
    t = e && e[SET.reg],
    a = `<div style="display:flex;gap:6px;margin:8px 0">${[
      ["us", "🇺🇸 EUA (S&P 500)"],
      ["br", "🇧🇷 Brasil (B3)"],
    ]
      .map(
        ([s, n]) =>
          `<button class="btn${SET.reg === s ? "" : " s"}" data-set="reg" data-v="${s}">${n}</button>`,
      )
      .join("")}</div>`;
  let o = "";
  return (
    t && t.setores && t.setores.length
      ? (o = `<div class="set-g">${SET_P.map(([s, n]) => setPainel(t.setores, s, n, t.ref)).join("")}</div>
    ${t.destaques && t.destaques.length ? `<div class="set-d"><b>Destaques</b>${t.destaques.map((s, n) => `<div class="sm"><span class="set-num">${n + 1}</span>${esc(s.txt)}</div>`).join("")}</div>` : ""}`)
      : e && !t
        ? (o =
            '<div class="sm mut">O TradingView não mandou esses setores agora. Toque em ↻ para tentar de novo.</div>')
        : SET.busy && (o = '<div class="sm mut">Carregando os setores…</div>'),
    `<div class="card"><div class="top"><b>📊 Setores · ranking por período</b><button class="btn s" data-set="rf">${SET.busy ? "…" : "↻"}</button></div>${a}
  ${SET.err ? `<div class="sm am" style="margin:4px 0">${esc(SET.err)}</div>` : ""}${o}
  <div class="sm mut" style="margin-top:8px">Do melhor para o pior em cada período. ${SET.reg === "us" ? "EUA: ETFs setoriais do S&P 500 (XLK, XLE, XLF…)." : "Brasil: índices setoriais da B3 (IFNC, IMAT, IEEX…). Petróleo não tem índice próprio: está dentro de Materiais básicos e do Ibovespa."} Fonte: TradingView${e && e.em ? ", às " + hm(Date.parse(e.em)) : ""}, com atraso.</div></div>`
  );
}
{
  const e = vMundo;
  vMundo = function (t) {
    setTimeout(() => setCarrega(), 0);
    const a = e.apply(this, arguments),
      o = a.indexOf('<div class="card"><div class="top"><b>🗺️');
    return o >= 0 ? a.slice(0, o) + setHtml() + a.slice(o) : a + setHtml();
  };
}
(document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-set]");
  if (t)
    if (t.dataset.set === "rf") setCarrega(!0);
    else {
      SET.reg = t.dataset.v;
      try {
        ls.set("diario-setores-reg", SET.reg);
      } catch {}
      setPaint();
    }
}),
  (function () {
    const e = TraderStyles.slot("legacy-025");
    ((e.textContent = TraderStyles.css("legacy-025")), TraderStyles.mount(e));
  })());
async function rpAbrir(e, t, a) {
  const o = document.getElementById("pdfov");
  if ((o && o.remove(), !TraderStyles.find("pdfcss2"))) {
    const i = TraderStyles.slot("legacy-026");
    ((i.id = "pdfcss2"),
      (i.textContent = TraderStyles.css("legacy-026")),
      TraderStyles.mount(i));
  }
  const s = (PDFB = {
      tt: e,
      busy: 1,
      blob: null,
      msg: "Montando o PDF…",
      name: t,
    }),
    n = document.createElement("div");
  ((n.id = "pdfov"),
    (n.innerHTML =
      '<div class="pvbar" id="pdfbar"></div><div id="pdfst"></div><div id="pdfprev"></div>'));
  const r = async () => {
    ((s.busy = 1), (s.msg = "Montando o PDF…"), pdfBar());
    try {
      const i = await a();
      if (PDFB !== s) return;
      ((s.blob = new Blob([i], { type: "application/pdf" })),
        (s.busy = 0),
        (s.msg =
          'PDF pronto. Toque em "Salvar / compartilhar" para mandar pelo WhatsApp, e-mail ou salvar em Arquivos.'),
        pdfBar(),
        rpPrevia(i));
    } catch (i) {
      if ((console.error(i), PDFB !== s)) return;
      ((s.busy = 0),
        (s.msg = "Não consegui gerar o PDF: " + (i.message || i)),
        pdfBar());
    }
  };
  (n.addEventListener("click", (i) => {
    const l = i.target.closest("[data-pv]");
    if (!l) return;
    const d = l.dataset.pv;
    d === "x" ? pdfClose() : d === "s" ? pdfShare() : d === "g" && r();
  }),
    document.body.appendChild(n),
    (document.body.style.overflow = "hidden"),
    (history.state && history.state.pdf) || history.pushState({ pdf: 1 }, ""),
    pdfBar(),
    r());
}
const rpAgora = () =>
  new Date().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function rpRodapeDados(e, t) {
  const a = e.doc.getPages(),
    o = a.length;
  a.forEach((s, n) => {
    ((e.pg = s),
      e.ln(e.M, e.H - 40, e.W - e.M, e.H - 40, { c: e.C.bd, w: 0.7 }),
      e.t(t, e.M, e.H - 32, { s: 6.8, c: e.C.mut, w: e.CW - 70 }),
      e.t(`Página ${n + 1} de ${o}`, e.W - e.M, e.H - 32, {
        s: 7.2,
        f: "b",
        c: e.C.mut,
        al: "r",
      }));
  });
}
async function rpSetores(e) {
  const t = await rpLib(),
    a = "Gerado em " + rpAgora(),
    o = await rpNovo(t, {
      titulo: "Setores · ranking por período",
      cabecalho: "Setores · ranking por período",
      tipo: "Desempenho por setor",
      data: a,
    });
  rpCapa(o, {
    tipo: "Desempenho por setor",
    titulo: "Setores: EUA e Brasil",
    sub: "Do melhor para o pior em cada período: hoje, 5 dias, 1 mês e 3 meses",
    data: a,
  });
  const s = [
    ["d", "Hoje"],
    ["w", "5 dias"],
    ["m", "1 mês"],
    ["t", "3 meses"],
  ];
  for (const [n, r, i] of [
    [
      "us",
      "EUA · setores do S&P 500",
      "ETFs setoriais do S&P 500 (XLK, XLE, XLF e outros).",
    ],
    [
      "br",
      "Brasil · índices setoriais da B3",
      "IFNC, IMAT, IEEX, UTIL, ICON, IMOB, INDX, IFIX, SMLL e IDIV. Petróleo não tem índice próprio: está em Materiais básicos e no Ibovespa.",
    ],
  ]) {
    const l = e && e[n];
    if (!(!l || !l.setores || !l.setores.length)) {
      (n === "br" && o.y > o.TOP + 40 && o.add(),
        o.h2(r, i, 300),
        l.destaques &&
          l.destaques.length &&
          o.caixa(
            "Destaques",
            l.destaques.map((d) => ({ b: d.txt })),
            { barra: o.C.ac },
          ));
      for (const [d, c] of s) {
        const p = l.setores
          .filter((u) => u[d] != null)
          .sort((u, m) => m[d] - u[d]);
        p.length &&
          (o.need(40 + p.length * 22),
          o.h3(
            c +
              (l.ref && l.ref[d] != null
                ? `  ·  ${l.ref.n} ${(l.ref[d] > 0 ? "+" : "") + rpNum(l.ref[d], 2)}%`
                : ""),
          ),
          rpBarras(o, {
            itens: p.map((u) => ({
              l: u.n,
              v: u[d],
              c: u[d] >= 0 ? o.C.g : o.C.r,
              txt: (u[d] > 0 ? "+" : "") + rpNum(u[d], 2) + "%",
            })),
            un: "%",
            lw: 150,
          }));
      }
    }
  }
  return (
    rpRodapeDados(
      o,
      'Dados do TradingView, com atraso. "5 dias" = variação da semana. Material informativo, não é recomendação de investimento.',
    ),
    await o.doc.save()
  );
}
document.addEventListener("click", (e) => {
  e.target.closest('[data-set="pdf"]') &&
    SET.v &&
    rpAbrir(
      "Setores · ranking por período",
      "setores-" + loc().slice(0, 10) + ".pdf",
      () => rpSetores(SET.v),
    );
});
{
  const e = setHtml;
  setHtml = function () {
    const t = e();
    return SET.v
      ? t.replace(
          '<button class="btn s" data-set="rf">',
          '<button class="btn s" data-set="pdf" style="margin-right:6px">📄 PDF</button><button class="btn s" data-set="rf">',
        )
      : t;
  };
}
// v1004 — Áurea: conversa efêmera; nunca guardar prompts, imagens ou pareceres no armazenamento do app.
// v1767: exceção única, em DiarioAureaFicha — o retrato do último relatório por ativo (só números e o veredito), para comparar.
const ECO = {
    l: [],
    busy: 0,
    err: "",
    rascunho: "",
    geracao: 0,
    controller: null,
    owner: syncOwner(),
  },
  ECO_SUG = [
    "O que o próximo Copom pode fazer com os juros futuros (DI)?",
    "Explique o payroll e o efeito no dólar e no WDO",
    "Por que o minério de Dalian importa para a VALE3?",
    "O que significa curva de juros inclinando?",
  ];
function ecoSalva() {
  try { ls.del("diario-eco"); } catch {}
}
ecoSalva();
function ecoLimpa() {
  ECO.geracao++;
  ECO.controller?.abort();
  ECO.controller = null;
  ECO.l = [];
  ECO.busy = 0;
  ECO.err = "";
  ECO.rascunho = "";
  ECO.rota = null;
  ECO.owner = syncOwner();
  ecoSalva();
}
/* v883 — Áurea: IA principal do app. Ela lê a pergunta, escolhe o especialista do Conselho
   (Schwartz, Graham, Livermore, Munger, Markowitz ou Dow) e responde com a ótica certa.
   Tudo no aparelho: a função "analise" (modo economista) e o Cérebro continuam os mesmos. */
const AUREA = {
  nome: "Áurea",
  papel: "Estrategista-chefe · preside O Conselho",
  membros: {
    schwartz: { nome: "Schwartz", papel: "Macro & Notícias", lente: "" },
    graham: {
      nome: "Graham",
      papel: "Fundamentalista",
      lente:
        "análise fundamentalista no estilo de Benjamin Graham: qualidade do balanço, lucro, rentabilidade, endividamento, dividendos, valuation e margem de segurança. Diga claramente quando não houver dado confirmado e cite datas e fontes.",
    },
    livermore: {
      nome: "Livermore",
      papel: "Técnico · Opções",
      lente:
        "análise técnica bilateral (compradora, vendedora e neutra) no estilo de Jesse Livermore: leia tendência primária e secundária, médias móveis, suportes/resistências, retração e projeção de Fibonacci, polaridade, pullback, volume e OBV (antecipação, confirmação e divergência na alta e na baixa, sem tratar OBV isolado como prova de fluxo institucional). Apresente gatilhos, alvos e invalidações em ambos os sentidos. Aplique Fear-Setting somente se o usuário pedir explicitamente.",
    },
    munger: {
      nome: "Munger",
      papel: "Crítico de Teses",
      lente:
        "advogado do diabo no estilo de Charlie Munger: inverta a tese, exponha vieses, premissas vulneráveis, riscos materiais e o evento ou nível que invalida a operação. Aplique Fear-Setting somente se o usuário pedir explicitamente.",
    },
    markowitz: {
      nome: "Markowitz",
      papel: "Carteira",
      lente:
        "gestão de carteira no estilo de Harry Markowitz: diversificação, correlação, concentração por setor e por ativo, e relação entre risco e retorno.",
    },
    dow: {
      nome: "Dow",
      papel: "Estudos",
      lente:
        "mentor de estudos: explique o conceito de forma didática, com exemplo claramente hipotético, armadilhas comuns e como o tema costuma cair na prova CNPI.",
    },
    dalio: {
      nome: "Dalio",
      papel: "Geopolítica, Macro/Micro & Dívida",
      lente:
        "análise de geopolítica, macroeconomia estrutural, microeconomia e ciclos de dívida pública no estilo de Ray Dalio (Big Debt Crises / Ordem Mundial em Transformação), 100% técnica e SEM VIÉS POLÍTICO OU PARTIDÁRIO. Nunca julgue governos por ideologia; analise apenas mecânica econômica e números frios: trajetória da Dívida/PIB (Brasil, EUA, Europa, Japão, China), resultado primário vs nominal, juro real (r) vs crescimento do PIB (g), custo de rolagem, prêmio de risco (DI longo, Treasuries 10Y/30Y, CDS), geopolítica (EUA x China, tarifas, energia, cadeias globais) e microeconomia (como juros, câmbio e crédito comprimem ou expandem margens por setor: bancos, varejo, exportadoras, elétricas e FIIs). Aplique sempre o protocolo Dois Lados da Moeda: 1) Fatos numéricos verificáveis, 2) Cenário de estresse/risco, 3) Fator mitigador/construtivo e 4) Qual ativo ou taxa de mercado confirma qual cenário está vencendo.",
    },
    helmer: {
      nome: "Helmer",
      papel: "7 Powers · Estratégia & Fosso",
      lente:
        "estratégia competitiva de longo prazo baseada no framework 7 Powers de Hamilton Helmer (The Foundations of Business Strategy). Nunca diga genericamente que uma empresa 'tem fosso'; avalie objetivamente os 7 Poderes — 1) Economias de Escala (Scale Economies), 2) Efeito de Rede (Network Economies), 3) Contraposicionamento (Counter-Positioning), 4) Custos de Troca (Switching Costs), 5) Marca (Branding), 6) Recurso Exclusivo (Cornered Resource) e 7) Poder de Processo (Process Power). Para cada poder que existir de fato (classifique como Presente, Parcial ou Ausente), exija e explique os dois pilares obrigatórios de Helmer: (a) BENEFÍCIO (poder de preço ou custo unitário menor que melhora margens/ROIC) e (b) BARREIRA (o que impede racionalmente os concorrentes de copiar). Conclua sempre com: 1) Mapa resumido dos 7 Poderes, 2) Estágio do negócio (Originação, Decolagem ou Estabilidade), 3) Principal ameaça de erosão do fosso em 3–5 anos e 4) Qual indicador operacional/financeiro (margem bruta, ROIC, churn, market share) comprova se o poder está fortalecendo ou enfraquecendo. Não recomende compra nem venda.",
    },
  },
};
// v1016 — simulação local de renda fixa, sem persistência e sem taxas presumidas como ofertas.
function aureaRendaFixaTemaV1016(texto){
 const n=String(texto||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 return /\b(lca|lci|cdb|rdb|cri|cra|debentur\w*|tesouro (?:selic|ipca|prefixado|direto)|renda fixa|treasur(?:y|ies)|t[- ]?(?:bill|note|bond)s?|tips|corporate bonds?|money market|certificate of deposit|caixa remunerado|dinheiro parado|grana parada|reserva de emergencia|letra financeira)\b/.test(n);
}
function aureaRendaFixaLocalV1016(texto,now=Date.now()){
 const text=String(texto||""),n=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(),num=s=>{if(!s)return null;const v=Number(s.replace(",", "."));return Number.isFinite(v)?v:null;};
 const products=[["LCA",/\blca\b/],["LCI",/\blci\b/],["CDB",/\bcdb\b/],["RDB",/\brdb\b/],["Tesouro Selic",/\btesouro selic\b/],["Tesouro IPCA+",/\btesouro ipca/],["Tesouro Prefixado",/\btesouro prefixado\b/],["CRI",/\bcri\b/],["CRA",/\bcra\b/],["Debênture",/\bdebentur\w*/],["TIPS",/\btips\b/],["Treasury",/\btreasur(?:y|ies)\b|\bt[- ]?(?:bill|note|bond)s?\b/],["Corporate bond",/\bcorporate bonds?\b/],["Money market",/\bmoney market\b/],["CD EUA",/\bcertificate of deposit\b/]];
 const found=products.filter(p=>p[1].test(n)).map(p=>p[0]),produto=found.length===1?found[0]:null,us=["Treasury","TIPS","Corporate bond","Money market","CD EUA"].includes(produto),moeda=us?"USD":"BRL";
 const missing=[],notes=["Simulação ilustrativa com capitalização anual equivalente; não é oferta nem promessa de retorno.","Tributação e regras consideradas apenas para cenário de pessoa física residente no Brasil, sujeitas a mudança e à confirmação na contratação."];
 if(found.length>1)missing.push("Mais de um produto: enviar uma proposta por vez para simulação comparável; parecer qualitativo pode comparar.");
 if(!produto)missing.push("Produto específico (ex.: LCA, CDB, Treasury).");
 const iso=n.match(/\b(?:venc(?:imento)?\s*[:=]?\s*)?(\d{4}-\d{2}-\d{2})\b/),br=n.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
 const rawDate=iso?iso[1]:br?br[3]+"-"+br[2]+"-"+br[1]:null;
 const expiry=rawDate?Date.parse(rawDate+"T00:00:00Z"):NaN;
 const today=new Date(now).toISOString().slice(0,10),day0=Date.parse(today+"T00:00:00Z");
 const days=Number.isFinite(expiry)&&new Date(expiry).toISOString().slice(0,10)===rawDate&&expiry>day0?Math.round((expiry-day0)/86400000):null;
 if(!days)missing.push("Data exata de vencimento (DD/MM/AAAA); somente o ano não basta.");
 const y=days===null?null:days/365.25;
 const cdi=n.match(/\b(\d{1,3}(?:[,.]\d{1,4})?)\s*%\s*(?:d[oe]\s+)?cdi\b/),ipca=n.match(/\bipca\s*\+\s*(\d{1,2}(?:[,.]\d{1,4})?)\s*%/),prefix=n.match(/\b(?:prefixad[oa]\s*(?:de|:|=)?\s*|taxa\s*[:=]\s*|yield\s+efetivo\s*[:=]\s*)(\d{1,2}(?:[,.]\d{1,4})?)\s*%/);
 const aa=n.match(/\b(\d{1,2}(?:[,.]\d{1,4})?)\s*%\s*(?:a\.?\s*a\.?|ao ano)\b/);
 const index=cdi?"CDI":ipca?"IPCA":prefix||aa?"PREFIXADO":null,rate=num(cdi?.[1]||ipca?.[1]||prefix?.[1]||aa?.[1]);
 if(!index||rate===null||rate<=0||rate>(index==="CDI"?250:60))missing.push("Taxa contratada explícita (ex.: 95% do CDI, IPCA + 6%, taxa: 12% a.a.).");
 const cdiBase=num(n.match(/\bcdi\s+(?:medio|cenario)\s*[:=]\s*(\d{1,2}(?:[,.]\d{1,4})?)\s*%/)?.[1]);
 const inflation=num(n.match(/\b(?:inflacao|ipca)\s+(?:media|medio|cenario)\s*[:=]\s*(\d{1,2}(?:[,.]\d{1,4})?)\s*%/)?.[1]);
 if(index==="CDI"&&(cdiBase===null||cdiBase>50))missing.push("CDI médio anual hipotético para o prazo (ex.: CDI cenário: 10%).");
 if(index==="IPCA"&&(inflation===null||inflation>50))missing.push("Inflação anual hipotética para o prazo (ex.: inflação cenário: 4%).");
 const amountField=n.match(/\b(?:aporte|valor|principal)\s*[:=]\s*(?:(r\$|us\$|\$)\s*)?([^\s;]+)/);
 const amountRaw=amountField?.[2]?.replace(/;$/,""),moneyNum=s=>{
  if(!s)return null;
  if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s))return Number(s.replace(/\./g,"").replace(",","."));
  if(/^\d+(?:[,.]\d{1,2})?$/.test(s))return Number(s.replace(",","."));
  return null;
 };
 const amount=moneyNum(amountRaw),amountOk=!amountField||(Number.isFinite(amount)&&amount>0&&amount<=1e9&&!(us&&amountField[1]==="r$")&&!(!us&&["us$","$"].includes(amountField[1])));
 const principal=amountOk&&amount!==null?amount:100;
 if(!amountField)notes.push("Sem aporte explícito: resultados por 100 unidades monetárias, não saldo pessoal.");
 if(!amountOk)missing.push("Aporte inválido ou em moeda incompatível; informe o valor completo e a moeda (ex.: aporte: R$ 10.000,00).");
 if(!/\b(?:emissor|banco|instituicao)\s*[:=]\s*\S/.test(n)&&!["Tesouro Selic","Tesouro IPCA+","Tesouro Prefixado","Treasury","TIPS"].includes(produto))missing.push("Emissor e conglomerado, rating e risco de crédito.");
 if(!/\b(?:liquidez|carencia|resgate)\s*[:=]\s*\S/.test(n))missing.push("Liquidez, carência e condição de resgate antecipado.");
 if(!/\b(?:objetivo|uso|finalidade)\s*[:=]\s*\S/.test(n))missing.push("Finalidade do dinheiro e data em que poderá precisar dele.");
 notes.push("Taxas/custos não deduzidos nesta simulação, mesmo se mencionados; confirmar custódia, spread, IOF e corretagem quando aplicáveis.");
 const isExempt=["LCA","LCI","CRI","CRA"].includes(produto),taxable=["CDB","RDB","Tesouro Prefixado","Tesouro Selic","Tesouro IPCA+"].includes(produto);
 const ir=days===null?null:days<=180?.225:days<=360?.20:days<=720?.175:.15;
 const fgc=["LCA","LCI","CDB","RDB"].includes(produto);
 if(fgc)notes.push("FGC potencial: até R$ 250 mil por CPF e conglomerado, incluindo principal e rendimentos, teto agregado de R$ 1 milhão em quatro anos; verificar emissor elegível e exposição total, não presumir cobertura.");
 if(us)notes.push("EUA: analisar yield até vencimento versus cupom, preço, duration, risco de crédito, reinvestimento e câmbio. Treasuries não têm FGC; CD elegível pode ter FDIC, sob regras próprias. IR brasileiro sobre aplicações no exterior depende da realização, câmbio e compensações; não presumir retorno líquido em BRL.");
 let calc=null;
 // Só calcula produto de pagamento único no vencimento; títulos públicos com cupom e debêntures ficam condicionais.
 const explicitTerminal=/\b(?:sem cupons?|pagamento unico|juros no vencimento|zero coupon|zero-coupon)\b/.test(n);
 const single=produto&&(["LCA","LCI","CDB","RDB"].includes(produto)&&!/\b(?:cupom|cupons|pagamento mensal|juros mensais)\b/.test(n)||explicitTerminal);
 const compatible=produto==="Tesouro Selic"?false:produto==="Tesouro IPCA+"?index==="IPCA":produto==="Tesouro Prefixado"?index==="PREFIXADO":produto==="TIPS"?false:us?index==="PREFIXADO"&&/\byield efetivo\b/.test(n):true;
 const baseOk=index==="CDI"?cdiBase!==null&&cdiBase<=50:index==="IPCA"?inflation!==null&&inflation<=50:index==="PREFIXADO";
 if(amountOk&&single&&compatible&&days&&days>=30&&baseOk&&rate!==null&&rate>0&&rate<=(index==="CDI"?250:60)){
  const annual=index==="CDI"?Math.pow(1+((Math.pow(1+cdiBase/100,1/252)-1)*rate/100),252)-1:index==="IPCA"?(1+inflation/100)*(1+rate/100)-1:rate/100;
  const gross=principal*Math.pow(1+annual,y),gain=gross-principal,aliq=isExempt?0:taxable?ir:null;
  const net=aliq===null?null:principal+gain*(1-aliq),netRate=net===null?null:Math.pow(net/principal,1/y)-1;
  const equivalent=isExempt?Math.pow(1+(gross/principal-1)/(1-ir),1/y)-1:null;
  calc={principal,moeda,dias:days,anos:y,taxa_bruta_aa:annual*100,valor_bruto:gross,ir_pct:aliq===null?null:aliq*100,valor_liquido:net,taxa_liquida_aa:netRate===null?null:netRate*100,retorno_real_aa:netRate!==null&&inflation!==null&&inflation<=50?((1+netRate)/(1+inflation/100)-1)*100:null,cdb_equivalente_aa:equivalent===null?null:equivalent*100};
  if(index==="CDI")notes.push("CDI constante por cenário, composição diária em base 252 aproximada; dias úteis efetivos e trajetória real não foram fornecidos.");
  if(isExempt)notes.push("CDB equivalente: taxa prefixada bruta anual de mesmo prazo para igualar valor final líquido, não percentual do CDI.");
 }else if(produto&&!single)missing.push("Fluxos e cupons, preço de compra e reinvestimento; simulação de pagamento único não aplicável.");
 if(days&&days<30)missing.push("Prazo inferior a 30 dias: verificar IOF e condições; cálculo líquido omitido.");
 return {produto,moeda,mercado:us?"US":"BR",vencimento:days?rawDate:null,indexador:index,taxa:rate,calculo:calc,fgc_potencial:fgc,missing:[...new Set(missing)],notas:notes};
}
// fim v1016

// v1017 — cálculo local de estruturas de risco definido. Sem cadeia inventada.
function aureaTemaOpcoesV1017(texto){
 const n=String(texto||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 return /\b(trava de (?:alta|baixa)|opcoes (?:sobre|de (?:acoes|compra|venda)|financeiras)|mercado de opcoes|call|put|straddle|strangle|iron condor|condor|borboleta|spread vertical|gregas|strike|volatilidade implicita|lancamento coberto|put protetora|collar)\b/.test(n)||/\bopcoes\b/.test(n)&&/\b(petr4|vale3|ativo|acao|acoes|estrategia|vencimento|premio|hedge)\b/.test(n);
}
function aureaOpcoesLocalV1017(texto,now=Date.now()){
 const n=String(texto||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(),missing=[],notas=["Simulação de payoff no vencimento com dados digitados, não cotação executável.","Premissas: mesmo ativo, moeda, vencimento, multiplicador e quantidade nas duas pernas; liquidação simultânea. Antes do vencimento o resultado depende de volatilidade, tempo, liquidez e exercício.","Sem cadeia confirmada, não indicar contratos reais nem estimar gregas, chance de lucro ou preços."];
 const direction=/\btrava de alta\b/.test(n)?"alta":/\btrava de baixa\b/.test(n)?"baixa":null;
 const matches=[...n.matchAll(/\b(compra|comprar|compro|venda|vender|vendo)\s+(call|put)\s+strike\s*[:=]?\s*(\d+(?:[,.]\d+)?)\s+premio\s*[:=]?\s*(\d+(?:[,.]\d+)?)\b/g)];
 const num=s=>Number(String(s).replace(",",".")),legs=matches.map(m=>({lado:/^compr/.test(m[1])?"compra":"venda",tipo:m[2].toUpperCase(),strike:num(m[3]),premio:num(m[4])}));
 const market=/\b(?:eua|usd|us\$|nasdaq|nyse)\b/.test(n)?"US":/\b(?:brasil|b3|brl|r\$|[a-z]{4}(?:3|4|5|6|11))\b/.test(n)?"BR":null,moeda=market==="BR"?"BRL":market==="US"?"USD":null;
 const m=n.match(/\bvenc(?:imento)?\s*[:=]?\s*(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/),raw=m?.[1],iso=raw?.includes("/")?raw.split("/").reverse().join("-"):raw;
 const dt=iso?Date.parse(iso+"T00:00:00Z"):NaN,validDate=Number.isFinite(dt)&&new Date(dt).toISOString().slice(0,10)===iso&&dt>=Date.parse(new Date(now).toISOString().slice(0,10)+"T00:00:00Z");
 const quantity=num(n.match(/\b(?:quantidade|contratos)\s*[:=]\s*(\d+)\b/)?.[1]),mult=num(n.match(/\bmultiplicador\s*[:=]\s*(\d+)\b/)?.[1]),cost=num(n.match(/\b(?:custos totais|custos)\s*[:=]\s*(\d+(?:[,.]\d+)?)/)?.[1]),budget=num(n.match(/\b(?:risco maximo|limite de risco)\s*[:=]\s*(\d+(?:[,.]\d+)?)/)?.[1]);
 const allTickers=[...new Set([...(String(texto||"").match(/\b[A-Za-z]{4}(?:3|4|5|6|11)\b/g)||[]),...Array.from(String(texto||"").matchAll(/\b(?:ticker|NASDAQ|NYSE)\s*:\s*([A-Za-z]{1,5}(?:\.[A-Za-z])?)\b/gi),m=>m[1])].map(x=>x.toUpperCase()))];
 const ticker=allTickers.length===1?allTickers[0]:null;
 const dates=[...new Set(Array.from(n.matchAll(/\b(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/g),x=>x[1].includes("/")?x[1].split("/").reverse().join("-"):x[1]))];
 if(allTickers.length>1||dates.length>1)missing.push("Mais de um ativo ou vencimento: não combinar pernas de bases diferentes.");
 if(!ticker)missing.push("Ticker do ativo-objeto.");
 if(!validDate)missing.push("Vencimento exato comum às duas pernas.");
 if(!moeda)missing.push("Mercado e moeda (B3/BRL ou EUA/USD).");
 if(legs.length!==2)missing.push("Duas pernas explícitas: compra call strike 30 prêmio 2; venda call strike 35 prêmio 1 (formato ilustrativo).");
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1e6)missing.push("Quantidade de contratos por perna.");
 if(!Number.isSafeInteger(mult)||mult<1||mult>1e5)missing.push("Multiplicador confirmado do contrato (não presumir B3/EUA).");
 if(!Number.isFinite(cost)||cost<0)missing.push("Custos totais da estrutura (informar 0 apenas para cenário sem custos).");
 if(!Number.isFinite(budget)||budget<=0)missing.push("Limite de risco autorizado, na moeda da operação.");
 let calc=null;
 if(legs.length===2&&validDate&&dates.length===1&&ticker&&moeda&&legs.every(l=>Number.isFinite(l.strike)&&l.strike>0&&Number.isFinite(l.premio)&&l.premio>=0&&l.premio<1e7)&&legs[0].tipo===legs[1].tipo&&legs[0].lado!==legs[1].lado&&legs[0].strike!==legs[1].strike){
  const buy=legs.find(l=>l.lado==="compra"),sell=legs.find(l=>l.lado==="venda"),low=Math.min(buy.strike,sell.strike),high=Math.max(buy.strike,sell.strike),width=high-low,net=buy.premio-sell.premio;
  const bull=buy.strike<sell.strike;
  const dir=bull?"alta":"baixa",debit=bull&&buy.tipo==="CALL"||!bull&&buy.tipo==="PUT";
  const premium=debit?net:-net;
  if(direction&&direction!==dir)missing.push("Direção declarada incompatível com as pernas.");
  else if(!(premium>0&&premium<width))missing.push("Prêmio líquido incompatível com a largura e o tipo de trava; conferir bid/ask e preços executáveis.");
  else{
   const loss=debit?premium:width-premium,gain=debit?width-premium:premium;
   const units=Number.isSafeInteger(quantity)&&quantity>0&&quantity<=1e6&&Number.isSafeInteger(mult)&&mult>0&&mult<=1e5?quantity*mult:null;
   const totalCost=Number.isFinite(cost)&&cost>=0?cost:null;
   const perCost=units&&totalCost!==null?totalCost/units:null;
   const be=bull?low+(debit?premium:width-premium):high-(debit?premium:width-premium);
   const maxLoss=units&&totalCost!==null?loss*units+totalCost:null,maxGain=units&&totalCost!==null?gain*units-totalCost:null;
   calc={direcao:dir,tipo:buy.tipo,fluxo:debit?"débito":"crédito",largura:width,premio_liquido:premium,ganho_unitario:gain,perda_unitaria:loss,breakeven_sem_custos:be,breakeven_com_custos:perCost!==null&&perCost<gain?be+(bull?perCost:-perCost):null,unidades:units,ganho_maximo:maxGain,perda_maxima:maxLoss,retorno_risco:maxGain!==null&&maxGain>0&&maxLoss>0?maxGain/maxLoss:null,dentro_limite:maxLoss!==null&&Number.isFinite(budget)&&budget>0?maxLoss<=budget:null};
   if(maxGain!==null&&maxGain<=0)missing.push("Custos eliminam o ganho máximo; não há payoff positivo nesta simulação.");
  }
 }else if(legs.length===2)missing.push("Trava vertical exige uma compra e uma venda do mesmo tipo, strikes distintos e mesma data/ativo; validar pernas.");
 return {ticker,mercado:market,moeda,vencimento:validDate?iso:null,legs,calculo:calc,missing:[...new Set(missing)],notas};
}
// v1017 — adaptador estrito da grade já carregada. Nunca consulta rede, nunca envia a grade inteira.
function aureaGradeCandidatasV1017(q,rows,now=Date.now()){
 const n=String(q||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(),tickers=(()=>{const d=[...new Set((n.match(/\b[a-z]{4}(?:3|4|5|6|7|8|11)\b/g)||[]).map(x=>x.toUpperCase()))];return d.length?d:aureaTickersV1048(q);})();
 const alta=/\b(trava de alta|cenario de alta|tese de alta)\b/.test(n),baixa=/\b(trava de baixa|cenario de baixa|tese de baixa)\b/.test(n),direction=alta&&!baixa?"alta":baixa&&!alta?"baixa":null;
 const target=Number((n.match(/\b(?:alvo|preco alvo)\s*[:=]\s*(\d+(?:[,.]\d+)?)/)?.[1]||"").replace(",","."));
 const reqDate=n.match(/\bvenc(?:imento)?\s*[:=]?\s*(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/)?.[1],date=reqDate?.includes("/")?reqDate.split("/").reverse().join("-"):reqDate;
 const result={ticker:tickers.length===1?tickers[0]:null,direcao:direction,alvo:target>0?target:null,updated_at:null,spot:null,candidatas:[],lacuna:""};
 if(!result.ticker){result.lacuna="Informe um único ticker B3 da Grade ao Vivo.";return result;}
 const row=(Array.isArray(rows)?rows:[]).find(r=>r?.ativo===result.ticker),ts=Date.parse(row?.updated_at||"");
 if(!row||!Number.isFinite(ts)||ts>now||now-ts>120000||!(Number.isFinite(+row.spot)&&+row.spot>0)){result.lacuna="Grade do ativo ausente ou antiga (limite de 2 minutos para estudo). Abra Grade ao Vivo e atualize pela ponte; nenhum preço foi presumido.";return result;}
 result.updated_at=new Date(ts).toISOString();result.spot=+row.spot;
 const today=new Date(now).toISOString().slice(0,10);
 const validDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(Date.parse(x+"T00:00:00Z")).toISOString().slice(0,10)===x&&x>today;
 const num=x=>typeof x==="number"&&Number.isFinite(x);
 const series=(Array.isArray(row.series)?row.series:[]).filter(r=>r&&/^[A-Z]{4}[A-Z]\d{1,5}[A-Z0-9]?$/.test(String(r.c||""))&&r.c.slice(0,4)===result.ticker.slice(0,4)&&["C","P"].includes(r.t)&&validDate(r.v)&&(!date||r.v===date)&&num(r.k)&&r.k>0&&(r.ke===false||r.ke===0)&&num(r.b)&&num(r.a)&&r.b>0&&r.a>=r.b&&(r.a-r.b)/((r.a+r.b)/2)<=0.25).slice(0,400);
 const make=(buy,sell,dir)=>{
  if(buy.c===sell.c||buy.v!==sell.v||buy.t!==sell.t||buy.k===sell.k)return null;
  const text="trava de "+dir+" "+result.ticker+" B3 vencimento: "+buy.v+" compra "+(buy.t==="C"?"call":"put")+" strike "+buy.k+" premio "+buy.a+" venda "+(sell.t==="C"?"call":"put")+" strike "+sell.k+" premio "+sell.b;
  const c=aureaOpcoesLocalV1017(text,now).calculo;if(!c)return null;
  const pnl=spot=>Math.max(0,buy.t==="C"?spot-buy.k:buy.k-spot)-Math.max(0,sell.t==="C"?spot-sell.k:sell.k-spot)-buy.a+sell.b;
  const legs=[{codigo:buy.c,lado:"C",tipo:buy.t,strike:buy.k,premio:buy.a,bid:buy.b,ask:buy.a,iv:typeof opgIVp==="function"?opgIVp(buy.ivp):null},{codigo:sell.c,lado:"V",tipo:sell.t,strike:sell.k,premio:sell.b,bid:sell.b,ask:sell.a,iv:typeof opgIVp==="function"?opgIVp(sell.ivp):null}];
  return {direcao:dir,tipo:buy.t,fluxo:c.fluxo,vencimento:buy.v,legs,perda_unitaria:c.perda_unitaria,ganho_unitario:c.ganho_unitario,premio_liquido:c.premio_liquido,breakeven:c.breakeven_sem_custos,alvo:result.alvo,payoff_alvo:result.alvo?pnl(result.alvo):null,payoff_spot:pnl(result.spot),spread_relativo:(buy.a-buy.b)/((buy.a+buy.b)/2)+(sell.a-sell.b)/((sell.a+sell.b)/2)};
 };
 const dirs=direction?[direction]:["alta","baixa"],groups=new Map(),candidates=[];
 for(const r of series){const k=r.v+"|"+r.t;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 for(const arr of groups.values()){
  arr.sort((a,b)=>Math.abs(a.k-result.spot)-Math.abs(b.k-result.spot));const limited=arr.slice(0,24);
  for(const dir of dirs)for(const buy of limited)for(const sell of limited){
   if(dir==="alta"?buy.k>=sell.k:buy.k<=sell.k)continue;
   if(Math.abs(buy.k-result.spot)/result.spot>0.15||Math.abs(sell.k-result.spot)/result.spot>0.25)continue;
   const c=make(buy,sell,dir);if(c)candidates.push(c);
  }
 }
 for(const dir of dirs)for(const type of ["C","P"]){
  const list=candidates.filter(c=>c.direcao===dir&&c.tipo===type).sort((a,b)=>result.alvo?b.payoff_alvo/b.perda_unitaria-a.payoff_alvo/a.perda_unitaria||a.spread_relativo-b.spread_relativo:a.spread_relativo-b.spread_relativo||Math.abs(a.breakeven-result.spot)-Math.abs(b.breakeven-result.spot));
  if(list[0])result.candidatas.push(list[0]);
 }
 result.lacuna=result.candidatas.length?"Preços indicativos de coleta, não confirmação de execução. Sem multiplicador, custos, lote e exercício confirmados; valores por unidade, sem recomendação.":"Nenhuma combinação com duas ofertas válidas, strike explicitamente não estimado e vencimento confirmado; sem substituir por último negócio.";
 return result;
}
function aureaGradeAtualV1017(q,now=Date.now()){
 try{if(typeof OPG!=="undefined"&&typeof SESS!=="undefined"&&SESS&&OPG.owner===String(SESS.uid))return aureaGradeCandidatasV1017(q,OPG.rows,now);}catch{}
 return aureaGradeCandidatasV1017(q,[],now);
}
function aureaAbrirGradeV1017(ticker){
 if(!/^[A-Z]{4}(?:3|4|5|6|7|8|11)$/.test(String(ticker||"")))return;
 if(typeof OPG!=="undefined"){OPG.a=ticker;OPG.m="";}
 if(typeof GXV!=="undefined")GXV.vw="grade";
 if(typeof irPara==="function")irPara("opgrade");
}
function aureaAbrirSimuladorV1017(q,c,quantity,now=Date.now()){
 if(!Number.isSafeInteger(quantity)||quantity<=0||quantity>1e6||!c||typeof showSheet!=="function")return false;
 const grade=aureaGradeAtualV1017(q,now),fresh=grade.candidatas.find(x=>x.vencimento===c.vencimento&&x.legs.every((l,i)=>l.codigo===c.legs[i]?.codigo&&l.premio===c.legs[i]?.premio&&l.strike===c.legs[i]?.strike));
 if(!fresh)return false;
 const legs=fresh.legs.map((l,i)=>({id:"l"+Date.now().toString(36)+i,tp:l.tipo,lado:l.lado,k:l.strike,venc:fresh.vencimento,pr:l.premio,q:quantity,...(l.iv?{iv:l.iv*100}:{})}));
 AUTO=0;isNew=1;QM=0;T={id:Date.now().toString(36),tipo:"O",dt:loc().slice(0,16),ativo:fresh.legs[0].codigo,sub:grade.ticker,side:fresh.fluxo==="crédito"?"V":"C",ot:fresh.tipo,strike:String(legs[0].k),venc:fresh.vencimento,spot:String(grade.spot),entry:String(fresh.premio_liquido),stop:"",target:"",exit:"",qty:String(quantity),pv:"1",rules:"",err:"Nenhum",estr:"Trava de "+fresh.direcao,legs,aureaSimulacao:true};orig={};showSheet();return true;
}

// fim v1017

// v1048 — apelidos de ativos da B3 ("petr", "petrobras", "put de vale") viram ticker.
const AUREA_APELIDOS_V1048=Object.freeze({petr:"PETR4",petrobras:"PETR4",petro:"PETR4",vale:"VALE3",itub:"ITUB4",itau:"ITUB4",bbdc:"BBDC4",bradesco:"BBDC4",bbas:"BBAS3","banco do brasil":"BBAS3",abev:"ABEV3",ambev:"ABEV3",wege:"WEGE3",weg:"WEGE3",prio:"PRIO3",prio3:"PRIO3",petrorio:"PRIO3",mglu:"MGLU3",magalu:"MGLU3",b3sa:"B3SA3",suzb:"SUZB3",suzano:"SUZB3",ggbr:"GGBR4",gerdau:"GGBR4",goau:"GOAU4",csna:"CSNA3",usim:"USIM5",usiminas:"USIM5",elet:"ELET3",eletrobras:"ELET3",rent:"RENT3",localiza:"RENT3",lren:"LREN3",embj:"EMBJ3",embraer:"EMBJ3",bova:"BOVA11",cmig:"CMIG4",cemig:"CMIG4",sbsp:"SBSP3",sabesp:"SBSP3",rail:"RAIL3",rumo:"RAIL3",rdor:"RDOR3",hapv:"HAPV3",cogn:"COGN3",azul:"AZUL4",gol:"GOLL4",brkm:"BRKM5",braskem:"BRKM5",csan:"CSAN3",cosan:"CSAN3",vbbr:"VBBR3",vibra:"VBBR3",bpac:"BPAC11",btg:"BPAC11",sanb:"SANB11",santander:"SANB11",radl:"RADL3",raia:"RADL3",jbss:"JBSS3",jbs:"JBSS3",beef:"BEEF3",minerva:"BEEF3",mrfg:"MRFG3",brfs:"BRFS3",ntco:"NTCO3",natura:"NTCO3",taee:"TAEE11",taesa:"TAEE11",egie:"EGIE3",engie:"EGIE3",klbn:"KLBN11",klabin:"KLBN11",cple:"CPLE6",copel:"CPLE6",petz:"PETZ3",viva:"VIVA3",cyre:"CYRE3",cyrela:"CYRE3",mrve:"MRVE3",mrv:"MRVE3",tots:"TOTS3",totvs:"TOTS3",hype:"HYPE3",flry:"FLRY3",fleury:"FLRY3",enev:"ENEV3",eneva:"ENEV3",recv:"RECV3",brap:"BRAP4",cpfe:"CPFE3",sapr:"SAPR11",sanepar:"SAPR11",bbse:"BBSE3",irbr:"IRBR3",yduq:"YDUQ3",ccro:"MOTV3",motiva:"MOTV3",asai:"ASAI3",assai:"ASAI3",crfb:"CRFB3",carrefour:"CRFB3"});
function aureaTickersV1048(texto){
 const t=String(texto||""),n=t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const diretos=(t.match(/\b[a-zA-Z]{4}(?:3|4|5|6|7|8|11)\b/g)||[]).map(x=>x.toUpperCase());
 if(diretos.length)return [...new Set(diretos)];
 const achados=[];
 for(const [k,v] of Object.entries(AUREA_APELIDOS_V1048)){
  const rx=k==="vale"?/\b(?:de|da|na|em|sobre|put|puts|call|calls|opcao|opcoes|acao|acoes|papel|comprar|vender|compra|venda)\s+(?:a\s+|as\s+)?vale\b(?!\s+(?:a\s+pena|o\s+risco|mais|menos))/:k==="gol"||k==="rent"||k==="viva"||k==="azul"||k==="raia"||k==="recv"||k==="hype"||k==="rail"?new RegExp("\\b(?:de|da|na|em|sobre|put|call|opcoes|acao|acoes|papel)\\s+(?:a\\s+)?"+k+"\\b"):new RegExp("\\b"+k.replace(/ /g,"\\s+")+"\\b");
  if(rx.test(n)&&!achados.includes(v))achados.push(v);
 }
 return achados.slice(0,4);
}
// v1048 — dossiê técnico calculado no aparelho a partir do histórico diário (sem cálculo no servidor).
function aureaDossieCalcV1048(ticker,rows,fonte=""){
 // v1531: indicadores vêm do motor central (DiarioIndicadoresCentrais); sem ele, mantém o cálculo local (IFR de Wilder).
 const IC=(typeof globalThis!=="undefined"&&globalThis.DiarioIndicadoresCentrais)||(typeof window!=="undefined"&&window.DiarioIndicadoresCentrais)||null;
 const todas=(Array.isArray(rows)?rows:[]).filter(r=>Array.isArray(r)&&[r[0],r[2],r[3],r[4]].every(Number.isFinite)&&r[4]>0).map(r=>({t:r[0]*1000,date:new Date(r[0]*1000).toISOString().slice(0,10),o:r[1],h:r[2],l:r[3],c:r[4],v:Number.isFinite(r[5])?r[5]:0}));
 let pk=null,vel=null;
 try{if(IC&&todas.length){vel=IC.velas(rows,{ativo:ticker,timeframe:"1d",fonte:fonte||"histórico diário do app"});pk=IC.pacote(vel,{ativo:ticker,timeframe:"1d",fonte:fonte||"histórico diário do app"});}}catch(_){pk=null;vel=null;}
 // Candle do dia ainda aberto não entra em IFR, médias, ATR, RVOL nem OBV: tudo é "até o último candle FECHADO".
 const parcial=!!(pk&&pk.parcial&&todas.length>1),bars=parcial?todas.slice(0,-1):todas;
 if(bars.length<30)return null;
 const n=bars.length,last=bars[n-1],c=bars.map(b=>b.c),r2=x=>Math.round(x*100)/100;
 const sma=(k,i=n-1)=>i+1<k?null:c.slice(i-k+1,i+1).reduce((a,b)=>a+b,0)/k;
 const medias=[20,50,200].map(k=>{const a=sma(k),b=sma(k,n-6);return a===null?null:{n:k,valor:r2(a),inclinacao:b===null?"indefinida":a>b*1.002?"subindo":a<b*.998?"caindo":"lateral",preco_acima:last.c>a};}).filter(Boolean);
 // IFR de Wilder (média inicial simples dos 14 primeiros ganhos/perdas e suavização depois). Antes era a média simples
 // só dos 14 últimos deltas (Cutler), que diverge do IFR de plataformas/gráficos (ex.: 33,1 contra 41,68).
 let ifrV=pk&&pk.ifr&&Number.isFinite(pk.ifr.valor)?pk.ifr.valor:null;
 if(ifrV===null){let ag=0,al=0;for(let i=1;i<=14;i++){const d=c[i]-c[i-1];ag+=Math.max(d,0);al+=Math.max(-d,0);}ag/=14;al/=14;for(let i=15;i<n;i++){const d=c[i]-c[i-1];ag=(ag*13+Math.max(d,0))/14;al=(al*13+Math.max(-d,0))/14;}ifrV=ag===0&&al===0?50:al===0?100:100-100/(1+ag/al);}
 const ifr=r2(ifrV);
 let atr,atrMetodo="Wilder";
 if(pk&&pk.atr&&Number.isFinite(pk.atr.valor))atr=pk.atr.valor;
 else{let tr=0;for(let i=n-14;i<n;i++)tr+=Math.max(bars[i].h-bars[i].l,Math.abs(bars[i].h-c[i-1]),Math.abs(bars[i].l-c[i-1]));atr=tr/14;atrMetodo="média simples dos 14 últimos TR";}
 // RVOL e OBV: mesma série fechada. RVOL = volume da última barra fechada ÷ média das 20 barras anteriores.
 let rvolO=null,obvO=null,obvSerie=null;
 if(IC&&pk){try{const r=IC.rvol(bars.map(b=>({...b})),{});if(r&&Number.isFinite(r.valor))rvolO={valor:r2(r.valor),numerador:r.numerador,denominador:r2(r.denominador),janela:r.janela,data:r.data_referencia};const o=IC.obv(bars.map(b=>({...b})));if(o&&Array.isArray(o.serie)&&o.serie.length===n){obvSerie=o.serie;obvO={ultimo:o.ultimo,inicio:o.inicio};}}catch(_){}}
 if(!rvolO&&n>=21){const den=bars.slice(-21,-1).reduce((a,b)=>a+b.v,0)/20;if(den>0)rvolO={valor:r2(last.v/den),numerador:last.v,denominador:r2(den),janela:{de:bars[n-21].date,ate:bars[n-2].date,n:20},data:last.date};}
 const ret=[];for(let i=n-20;i<n;i++)ret.push(Math.log(c[i]/c[i-1]));
 const mr=ret.reduce((a,b)=>a+b,0)/ret.length,vol=Math.sqrt(ret.reduce((a,b)=>a+(b-mr)**2,0)/(ret.length-1))*Math.sqrt(252)*100;
 const ano=bars.slice(-252),max52=Math.max(...ano.map(b=>b.h)),min52=Math.min(...ano.map(b=>b.l));
 const varp=k=>n>k?r2((last.c/c[n-1-k]-1)*100):null;
 // v1051: pivôs da estrutura (zigue-zague) nos últimos ~160 pregões, com leitura do OBV.
 const zz=aureaZigZagV1051(bars.slice(-160),obvSerie?obvSerie.slice(-160):null);
 const swing=zz.map(p=>({tipo:p.tipo,preco:Number(p.preco),data:p.data,formacao:p.estado==="potencial",obv:p.obv_txt}));
 const topos=swing.filter(p=>p.tipo==="topo"),fundos=swing.filter(p=>p.tipo==="fundo");
 const seq=(a)=>a.length<2?"indefinida":a[a.length-1].preco>a[a.length-2].preco?"ascendente":"descendente";
 // v1050: níveis a menos de 1 ATR um do outro são a mesma zona; fica o mais extremo da zona.
 const zonas=(l,cresc)=>{const o=[];for(const v of l.sort((a,b)=>cresc?a-b:b-a)){const u=o[o.length-1];if(u!==undefined&&Math.abs(v-u)<atr){if(cresc?v>u:v<u)o[o.length-1]=v;}else o.push(v);}return o;};
 const res=zonas([...new Set(topos.map(p=>r2(p.preco)).filter(x=>x>last.c))],true).slice(0,3);
 const sup=zonas([...new Set(fundos.map(p=>r2(p.preco)).filter(x=>x<last.c))],false).slice(0,3);
 if(!res.length&&max52>last.c)res.push(r2(max52));if(!sup.length&&min52<last.c)sup.push(r2(min52));
 const m200=medias.find(m=>m.n===200),m50=medias.find(m=>m.n===50),m20=medias.find(m=>m.n===20);
 const primaria=m200?(last.c>m200.valor&&m200.inclinacao!=="caindo"?"alta":last.c<m200.valor&&m200.inclinacao!=="subindo"?"baixa":"indefinida"):"indefinida";
 const secundaria=m20&&m50?(last.c>m20.valor&&m20.valor>m50.valor?"alta":last.c<m20.valor&&m20.valor<m50.valor?"baixa":"lateral"):"indefinida";
 const ultimoPreco=parcial?todas[todas.length-1]:null;
 const fibo=pk&&pk.fibonacci?pk.fibonacci:null;
 return {ticker,fonte,timeframe:"1d",consultado_em:pk?pk.atualizado_em:new Date().toISOString(),candle_parcial:parcial,ultimo_preco_parcial:ultimoPreco?{data:ultimoPreco.date,preco:r2(ultimoPreco.c)}:null,metodo_ifr:"Wilder 14",metodo_atr:atrMetodo,rvol:rvolO,obv:obvO,fibonacci:fibo,pacote_v1531:pk,data:new Date(last.t).toISOString().slice(0,10),fechamento:r2(last.c),var_dia:varp(1),var_1m:varp(21),var_3m:varp(63),var_12m:varp(252),medias,ifr14:ifr,atr14:r2(atr),atr_pct:r2(atr/last.c*100),vol_hist_20d_aa:r2(vol),max_52s:r2(max52),min_52s:r2(min52),dist_max_52s_pct:r2((last.c/max52-1)*100),tendencia_primaria:primaria,tendencia_secundaria:secundaria,seq_topos:seq(topos),seq_fundos:seq(fundos),ultimos_pivos:swing.slice(-6).map(p=>({...p,preco:r2(p.preco)})),resistencias:res,suportes:sup,obv_leitura:(()=>{const t=[...zz].reverse().find(p=>p.tipo==="topo"&&!p.obv_rompimento&&Number(p.preco)>last.c),f=[...zz].reverse().find(p=>p.tipo==="fundo"&&Number(p.preco)<last.c);const out=[];if(t)out.push("Topo "+String(t.preco).replace(".",",")+" ("+t.data+"): "+t.obv_txt);if(f)out.push("Fundo "+String(f.preco).replace(".",",")+" ("+f.data+"): "+f.obv_txt);return out;})()};
}
async function aureaDossieV1048(ticker,signal){
 const T=window.TRM,tk=String(ticker||"").trim().toUpperCase();
 const ehBr=/^[A-Z]{4}\d{1,2}$/.test(tk),ehUs=/^[A-Z]{1,5}(?:\.[A-Z])?$/.test(tk);
 if(!T?.trCandles||(!ehBr&&!ehUs))return null;
 try{
  const v=await Promise.race([T.trCandles(tk,"1d"),new Promise(r=>setTimeout(()=>r(null),12000)),new Promise(r=>signal?.addEventListener("abort",()=>r(null),{once:true}))]);
  if(signal?.aborted)return null;
  const d=aureaDossieCalcV1048(tk,v?.candles,"");
  if(d){d._moeda=ehBr?"R$":"US$";if(Array.isArray(v?.candles)&&v.candles.length>=30)d._candles=v.candles;}
  return d;
 }catch{return null;}
}
/* v1845: a leitura técnica do app (leitura-tecnica-v1845.js) sobre os mesmos candles do dossiê; com a ficha, diz se gráfico e fundamentos concordam. */
function aureaTecnicaV1845(d,fotos){
  const LT=window.DiarioLeituraTecnica;if(!LT||!d?._candles)return null;
  try{const l=LT.ler(d.ticker,d._candles,{moeda:d._moeda});return l?{l,j:LT.juntar(l,LT.daFicha((fotos||[]).find(f=>f?.ticker===d.ticker)))}:null;}catch(x){console.error(x);return null;}
}
/** O cartão aparece quando a pergunta é sobre a ação, não sobre um número só do balanço. */
function aureaPedeTecnicaV1845(q,rota){return ["livermore","conselho"].includes(rota?.id)||/\b(analis\w*|leitura|tecnic\w*|grafico|tendencia|pivo|suporte|resistencia|entrada|stop|alvo|comprar|vender|vale a pena|momento|o que acha|como esta|cara|barata)\b/.test(String(q||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""));}
function aureaDossieTextoV1048(d){
 if(!d)return "";
 const f=x=>x==null?"N/D":String(x).replace(".",","),mo=d._moeda||(/^[A-Z]{4}\d{1,2}$/.test(d.ticker||"")?"R$":"US$");
 return "[DOSSIÊ TÉCNICO · "+d.ticker+" · diário · fechamento de "+d.data+"] Fechamento "+mo+" "+f(d.fechamento)+" ("+f(d.var_dia)+"% no dia; 1 mês "+f(d.var_1m)+"%; 3 meses "+f(d.var_3m)+"%; 12 meses "+f(d.var_12m)+"%). Médias simples: "+d.medias.map(m=>"MM"+m.n+" "+f(m.valor)+" ("+m.inclinacao+", preço "+(m.preco_acima?"acima":"abaixo")+")").join("; ")+". IFR14 "+f(d.ifr14)+" (IFR de Wilder, 14 períodos, diário, até o candle fechado de "+d.data+"). ATR14 "+mo+" "+f(d.atr14)+" ("+f(d.atr_pct)+"% do preço; "+(d.metodo_atr||"Wilder")+"). "+(d.rvol?"RVOL "+f(d.rvol.valor)+" (volume de "+d.rvol.data+" = "+Math.round(d.rvol.numerador)+" ÷ média das "+d.rvol.janela.n+" barras anteriores de "+d.rvol.janela.de+" a "+d.rvol.janela.ate+" = "+Math.round(d.rvol.denominador)+"). ":"")+(d.obv?"OBV "+Math.round(d.obv.ultimo)+" (acumulado desde "+d.obv.inicio+", mesma série dos pivôs; valor relativo, não comparável com o do Profit). ":"")+"Volatilidade histórica 20d anualizada "+f(d.vol_hist_20d_aa)+"%. Máx/mín 52 semanas "+f(d.max_52s)+" / "+f(d.min_52s)+" (preço "+f(d.dist_max_52s_pct)+"% do topo). Tendência primária "+d.tendencia_primaria+", secundária "+d.tendencia_secundaria+"; topos "+d.seq_topos+", fundos "+d.seq_fundos+". Pivôs da estrutura (reversões de pelo menos 2 ATR ou 5%): "+d.ultimos_pivos.map(p=>p.tipo+" "+f(p.preco)+" em "+p.data+(p.formacao?" (em formação)":"")).join("; ")+(d.obv_leitura?.length?". OBV × pivôs: "+d.obv_leitura.join(" | "):"")+". Resistências acima: "+(d.resistencias.map(f).join(", ")||"nenhuma")+". Suportes abaixo: "+(d.suportes.map(f).join(", ")||"nenhum")+". "+(()=>{const IC=(typeof globalThis!=="undefined"&&globalThis.DiarioIndicadoresCentrais)||(typeof window!=="undefined"&&window.DiarioIndicadoresCentrais)||null;return d.fibonacci&&IC&&IC.fibonacciTexto?IC.fibonacciTexto(d.fibonacci)+" ":"";})()+"Fonte dos candles: "+(d.fonte||"histórico diário do app")+", timeframe "+(d.timeframe||"diário")+", consultado em "+(d.consultado_em||"N/D")+(d.candle_parcial&&d.ultimo_preco_parcial?". CANDLE DO DIA PARCIAL: o pregão de "+d.ultimo_preco_parcial.data+" ainda não fechou (último preço "+mo+" "+f(d.ultimo_preco_parcial.preco)+"); IFR, médias, ATR, RVOL e OBV usam só candles fechados, e RVOL de candle parcial não é comparável":"")+". Assinatura da série "+(d.pacote_v1531&&d.pacote_v1531.assinatura||"N/D")+". Use estes números como fatos; não invente outros.";
}
function aureaRota(texto) {
  const t = String(texto || ""),
    n = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
    tickers = [
      ...new Set(
        [...(t.match(/\b[a-zA-Z]{4}(?:3|4|5|6|7|8|11B?)\b/g) || []),...Array.from(t.matchAll(/\b(?:ticker|NASDAQ|NYSE|AMEX)\s*:\s*([A-Za-z]{1,5}(?:\.[A-Za-z])?)\b/gi),x=>x[1])].map((x) => x.toUpperCase()),
      ),
    ].slice(0, 4),
    forcado = n.match(/^\s*@(schwartz|graham|livermore|munger|markowitz|dow|dalio|helmer)\b/) || n.match(/^\s*(schwartz|graham|livermore|munger|markowitz|dalio|helmer)\b(?:\s*[:,–-]|\s+)/);
  const usStandalone=t.trim().match(/^(?:@graham\s+)?\$?([A-Z]{1,5}(?:\.[A-Z])?)$/),usTagged=Array.from(t.matchAll(/(?:^|\s)\$([A-Z]{1,5}(?:\.[A-Z])?)\b/g),x=>x[1]);
  const blocked=new Set(["BR","EUA","US","USD","BRL","ROE","ROIC","FCF","DCF","PEG","CET","DY","ETF","FII","PIB","FED","SELIC","IBOV","BCB","CVM","SEC","ITR","DFP","DRE","BPA","BPP","LPA","VPA","DPA","ATR","OBV","RSI","IFR","CDI","IPCA","IGPM","WIN","WDO","DI","DXY","CPI","PCE","PMI","FOMC","CNPI","B3","PDF","CSV","JSON","HTML","API","IA","OK","SIM","NAO","COM","SEM","POR","QUE","MAS","PARA","UMA","DOS","DAS"]);
  /* v1534: Reconhece tickers dos EUA em frases naturais e nomes de empresas BR/EUA. */
  const US_TICKERS_V1534=new Set(["AAPL","MSFT","NVDA","AMZN","GOOGL","GOOG","TSLA","BRK.B","BRK.A","JPM","UNH","JNJ","XOM","CVX","AVGO","LLY","COST","WMT","HD","PG","KO","PEP","NFLX","AMD","INTC","QCOM","ORCL","CRM","ADBE","PLTR","MELI","NU","PBR","SPY","QQQ","IVV","VOO","TLT","GLD","IAU","SCHD","IBIT","EWZ","BAC","WFC","GS","MS","BLK","V","MA","PYPL","DIS","NKE","MCD","SBUX","BA","CAT","GE","IBM","CSCO","TXN","AMAT","LRCX","MU","ASML","TSM","ARM","SNOW","UBER","ABNB","SPOT","SHOP","COIN","MSTR","PANW","CRWD","NOW","INTU","ISRG","TMO","ABBV","MRK","PFE","PM","O","VNQ","SGOV"]);
  const EMPRESAS_V1534=[
    [/\bpetrobras\b/i,"PETR4"],[/\bitau(?:\s+unibanco)?\b/i,"ITUB4"],[/\bbradesco\b/i,"BBDC4"],[/\bbanco\s+do\s+brasil\b/i,"BBAS3"],
    [/\bsantander(?:\s+brasil)?\b/i,"SANB11"],[/\bbtg(?:\s+pactual)?\b/i,"BPAC11"],[/\bitausa\b/i,"ITSA4"],[/\bvale\b/i,"VALE3"],
    [/\bweg\b/i,"WEGE3"],[/\bambev\b/i,"ABEV3"],[/\beletrobras\b/i,"ELET3"],[/\b(?:prio|petrorio)\b/i,"PRIO3"],
    [/\bazul\b/i,"AZUL4"],[/\bcvc\b/i,"CVCB3"],[/\bembraer\b/i,"EMBR3"],[/\bsuzano\b/i,"SUZB3"],[/\bklabin\b/i,"KLBN11"],
    [/\bgerdau\b/i,"GGBR4"],[/\bcsn\b/i,"CSNA3"],[/\bbb\s+seguridade\b/i,"BBSE3"],[/\bcaixa\s+seguridade\b/i,"CXSE3"],
    [/\bporto\s+seguro\b/i,"PSSA3"],[/\bsabesp\b/i,"SBSP3"],[/\btaesa\b/i,"TAEE11"],[/\bcemig\b/i,"CMIG4"],
    [/\bcopel\b/i,"CPLE6"],[/\bengie\b/i,"EGIE3"],[/\bequatorial\b/i,"EQTL3"],[/\blocaliza\b/i,"RENT3"],
    [/\b(?:magazine\s+luiza|magalu)\b/i,"MGLU3"],[/\braia\s+drogasil\b/i,"RADL3"],[/\b(?:nubank|nu\s+holdings)\b/i,"NU"],
    [/\b(?:mercado\s+livre|mercadolibre)\b/i,"MELI"],[/\bapple\b/i,"AAPL"],[/\bmicrosoft\b/i,"MSFT"],[/\bnvidia\b/i,"NVDA"],
    [/\bamazon\b/i,"AMZN"],[/\b(?:google|alphabet)\b/i,"GOOGL"],[/\bmeta\s+platforms\b/i,"META"],[/\btesla\b/i,"TSLA"],
    [/\bberkshire(?:\s+hathaway)?\b/i,"BRK.B"],[/\bnetflix\b/i,"NFLX"],[/\bcoca[-\s]?cola\b/i,"KO"],[/\bjp\s*morgan\b/i,"JPM"],
    [/\bdisney\b/i,"DIS"],[/\bpalantir\b/i,"PLTR"],[/\bbroadcom\b/i,"AVGO"],[/\beli\s+lilly\b/i,"LLY"]
  ];
  const usInline=[];
  for(const m of t.matchAll(/\b([A-Z]{2,5}(?:\.[A-Z])?)\b/g)){
    const sym=m[1];
    if(sym==="META"){if(!/\b(?:selic|inflacao|ipca|fiscal|primario|orcamento)\b/i.test(n))usInline.push("META");}
    else if(US_TICKERS_V1534.has(sym))usInline.push(sym);
  }
  const byNameHits=[];
  for(const [rx,tk] of EMPRESAS_V1534){const mm=rx.exec(n);if(mm)byNameHits.push([mm.index,tk]);}
  const byName=byNameHits.sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  for(const x of [...usTagged,...(usStandalone?[usStandalone[1]]:[]),...usInline,...byName])if(!blocked.has(x)&&!tickers.includes(x)&&tickers.length<4)tickers.push(x);
  if(!tickers.length)for(const x of aureaTickersV1048(t))tickers.push(x);
  const opcoes=typeof aureaTemaOpcoesV1017==="function"&&aureaTemaOpcoesV1017(t);
  const educational=/\b(o que e|como funciona|explique o conceito|me ensina)\b/.test(n);
  if(educational&&!forcado&&!tickers.length)return {id:"dow",tickers,motivo:"conceito para estudar"};
  if(opcoes&&(!forcado||["livermore","markowitz","munger"].includes(forcado[1])))return {id:forcado?forcado[1]:"livermore",tickers,motivo:"análise técnica e estratégias com opções",tema:"opcoes"};
  if (forcado) return { id: forcado[1], tickers, motivo: "escolhido por você",...((["markowitz","schwartz","munger"].includes(forcado[1])&&typeof aureaRendaFixaTemaV1016==="function"&&aureaRendaFixaTemaV1016(t))?{tema:"renda_fixa"}:(!tickers.length&&["schwartz","dalio","livermore"].includes(forcado[1])&&/\b(commodit\w*|brent|wti|petroleo|ouro|gold|prata|cobre|minerio|dalian|soja|milho|trigo|cafe|acucar|algodao|boi gordo|boi vivo|gas natural)\b/.test(n))?{tema:"commodities"}:{}) };
  if((typeof aureaRendaFixaTemaV1016==="function"&&aureaRendaFixaTemaV1016(t))&&!/\b(o que e|como funciona|explique o conceito)\b/.test(n))return {id:"markowitz",tickers:[],motivo:"renda fixa e gestão de caixa",tema:"renda_fixa"};
  const commodity=/\b(commodit\w*|brent|wti|petroleo|ouro|gold|xauusd|prata|silver|cobre|copper|minerio|dalian|soja|milho|trigo|cafe|acucar|algodao|boi gordo|boi vivo|gas natural)\b/.test(n);
  if(commodity&&!tickers.some(x=>/^[A-Z]{4}\d/.test(x))&&!/\b(o que e|como funciona|explique o conceito)\b/.test(n)){
    const id=/\b(grafico|tecnic\w*|pivo\w*|suporte|resistencia|rompimento)\b/.test(n)?"livermore":/\b(geopolitic\w*|ciclo estrutural|china|guerra|protecao patrimonial)\b/.test(n)?"dalio":"schwartz";
    return {id,tickers,motivo:"commodities",tema:"commodities"};
  }
  const conta = (rx) => (n.match(rx) || []).length,
    pontos = {
      schwartz: conta(
        /\b(juros?|selic|copom|fed|fomc|inflacao|ipca|cpi|payroll|pib|cambio|dolar|wdo|curva|di1?|bancos? centra\w*|noticia|recessao|petroleo|minerio)\b/g,
      ) + (/https?:\/\//.test(t) ? 3 : 0),
      dalio: conta(
        /\b(dalio|geopolitic\w*|divida publica|divida\/?pib|divida bruta|divida liquida|deficit|superavit|arcabouco|fiscal|primario|microeconomia|produtividade|ordem mundial|ciclos? de divida|reservas? internacionais?|treasur\w*|tarifa\w*|guerra|china|europa|japao|efeito domino|cadeias? globais?|sancoes?)\b/g,
      ),
      helmer: conta(
        /\b(helmer|7 ?powers?|sete poderes|fosso|moat|vantagem competitiva|vantagens competitivas|efeito de rede|network econom\w*|economias? de escala|scale econom\w*|contraposicionamento|counter-?positioning|custos? de troca|switching costs?|poder de marca|branding|recurso exclusivo|cornered resource|poder de processo|process power|barreira de entrada|barreiras? competitivas?|poder de preco|pricing power|concorrencia)\b/g,
      ),
      graham: conta(
        /\b(valuation|preco (justo|teto)|dividend\w*|proventos?|balanco|lucro|receita|p\/?l|p\/?vp|roe|roic|ebitda|divida|alavancag\w*|fundament\w*|vale a pena|barat[oa]|car[oa]|margem de seguranca|dossie|graham|bazin|dcf|resultado trimestral|crescimento|cresceram|crescem|empresas?|companhias?|rentave(?:l|is))\b/g,
      ),
      livermore: conta(
        /\b(tecnic\w*|grafico|suporte|resistencia|tendencia|media movel|mm ?\d+|rsi|ifr|rompimento|rompeu|candle\w*|fibonacci|fibo|stop|entrada|alvo|price action|topo|fundo|pivo\w*|volume|livermore|elliott)\b/g,
      ),
      munger: conta(
        /\b(minha tese|tese|advogado do diabo|riscos? ocultos?|furos?|vies|vieses|estou certo|estou errado|o que pode dar errado|munger|contra-?argumento|fear-?setting|pior cenario|custo da inacao|negacao otimista|medo de)\b/g,
      ),
      markowitz: conta(
        /\b(minha carteira|carteira|portfolio|rebalance\w*|alocacao|aloco|diversifica\w*|concentra\w*|correlac\w*|aporte|markowitz|peso dos? ativos?)\b/g,
      ),
      dow: conta(
        /\b(o que e|o que significa|explique o conceito|conceito|como funciona|cnpi|prova|simulado|estudar|estudo|livro|teoria de dow|aprender|definicao|me ensina|didatic\w*)\b/g,
      ),
    };
  if (tickers.length) {
    pontos.dow = Math.max(0, pontos.dow - 1);
  }
  let id = "schwartz",
    max = 0;
  for (const [k, v] of Object.entries(pontos)) if (v > max) ((max = v), (id = k));
  if (tickers.length && max === 0) id = "graham";
  else if (tickers.length && id === "schwartz" && pontos.schwartz < 2) id = "graham";
  const motivo = max
    ? "a pergunta fala de " +
      {
        schwartz: "macro, juros ou notícias",
        dalio: "geopolítica, dívida pública ou microeconomia",
        helmer: "vantagem competitiva e fosso (7 Powers)",
        graham: "fundamentos e valuation",
        livermore: "gráfico e análise técnica",
        munger: "uma tese a ser testada",
        markowitz: "carteira e alocação",
        dow: "um conceito para estudar",
      }[id]
    : tickers.length
      ? "a pergunta cita " + tickers.join(", ")
      : "pergunta geral de mercado";
  return { id, tickers, motivo };
}
/* v1534: Fonte única do texto do método (inclui protocolo EUA de recompras líquidas e identidade dos 8 especialistas) = DiarioConselhoCatalogo (conselho-catalogo-v1520.js). */
const AUREA_METODO_V1007 = new Proxy({}, {
  get(_, k) { return (typeof window !== "undefined" && window.DiarioConselhoCatalogo?.getMetodo?.(k)) || ""; },
  ownKeys() { return Object.keys((typeof window !== "undefined" && window.DiarioConselhoCatalogo?.METODOS) || {}); },
  getOwnPropertyDescriptor(_, k) {
    const v = (typeof window !== "undefined" && window.DiarioConselhoCatalogo?.METODOS)?.[k];
    return v !== undefined ? { enumerable: true, configurable: true, value: v } : undefined;
  }
});
const AUREA_QUALIDADE_V1007 = "Atue como investigadora antes de concluir: toda análise relevante deve responder a EVIDÊNCIA (dado/documento/balanço com fonte e data), TRANSMISSÃO (mecanismo econômico/financeiro real) e PRECIFICAÇÃO (o que já está no preço vs espaço para surpresa). Diferencie explicitamente Fato confirmado, Expectativa de mercado, Interpretação da Áurea e Hipótese ainda não comprovada; nunca invente números nem trate hipóteses como fatos. Compare resultado/guidance/indicador vs consenso para identificar a surpresa (sem consenso confiável, declare que não foi possível medir a surpresa). Ao avaliar transmissão entre mercados (ex.: Big Tech EUA → Nasdaq, DXY, US10Y, emergentes, Ibovespa, WIN, WDO, DI), verifique evidências reais e fatores locais sem confundir correlação com causalidade; sem evidência suficiente de transmissão, diga isso explicitamente. Conteste a própria tese buscando evidências contrárias, explicações alternativas e condição de invalidação, reduzindo o grau de confiança se houver contradição. Para investigações completas, organize de forma adaptável em: (1) Pergunta central, (2) O que aconteceu, (3) Evidências e números com fonte/data, (4) O que o mercado esperava, (5) Onde está a surpresa, (6) Mecanismo de transmissão entre mercados, (7) O que já está precificado, (8) Evidências contrárias e alternativas, (9) Conclusão fundamentada e (10) Grau de confiança (alto/médio/baixo), qualidade das evidências (forte/moderada/limitada), principal evidência favorável, principal risco da tese e o que ainda falta descobrir — omitindo tópicos que não façam sentido em perguntas simples. Não dê ordens de compra ou venda. Se houver DOSSIÊ TÉCNICO, cite os números dele como fatos; não invente outros. Nunca use notação R.";
/* v1534: Filtra histórico do chat para não misturar ativos diferentes entre turnos. */
function aureaFiltrarHistV1534(lista, rotaTickers, opt = {}) {
  const tksAtuais = new Set((Array.isArray(rotaTickers) ? rotaTickers : []).map((x) => String(x || "").trim().toUpperCase()).filter(Boolean));
  return (Array.isArray(lista) ? lista : []).filter((s) => {
    if (s.falhou) return false; // v1806: pergunta sem resposta não vira contexto
    if ((s.privado && !opt.dadosPrivados) || (s.livros && !opt.livros)) return false;
    const tksItem = (Array.isArray(s.tickers) ? s.tickers : []).map((x) => String(x || "").trim().toUpperCase()).filter(Boolean);
    if (tksAtuais.size > 0) return tksItem.some((tk) => tksAtuais.has(tk));
    return tksItem.length === 0;
  });
}
/* v1534: Nunca corta a pergunta do usuário em silêncio — reduz contexto auxiliar primeiro e emite aviso explícito se a pergunta exceder o limite. */
function aureaMontarTextoSeguroV1534(pergunta, dossieTxt = "", extraTxt = "", limiteTotal = 10500) {
  const q = String(pergunta || "");
  const dossie = String(dossieTxt || "");
  const extra = String(extraTxt || "");
  const maxPergunta = Math.max(2000, limiteTotal - 1500);
  let qUsada = q, truncada = false, aviso = "";
  if (q.length > maxPergunta) {
    qUsada = q.slice(0, maxPergunta);
    truncada = true;
    aviso = "Aviso: sua pergunta tinha " + q.length + " caracteres e foi reduzida para " + maxPergunta + " caracteres para caber no limite de envio.";
  }
  const restante = Math.max(0, limiteTotal - qUsada.length - 40);
  const dossieUsado = dossie.slice(0, Math.min(dossie.length, Math.floor(restante * 0.65)));
  const extraUsado = extra.slice(0, Math.max(0, restante - dossieUsado.length));
  const texto = qUsada + (dossieUsado ? "\n" + dossieUsado : "") + (extraUsado ? extraUsado : "");
  return { texto, truncada, aviso };
}
function aureaBlocoMacroV1548(e, rota) {
  let extra = "";
  try {
    if ((rota && ["dalio","schwartz","graham","munger","conselho"].includes(rota.id)) || /\b(juros|selic|fed|treasury|us10y|dxy|valuation|capex|transmiss|win|wdo|di\b|ibov|nasdaq|d[oó]lar|meta)\b/i.test(String(e || ""))) {
      const mf = typeof window.DiarioMacroFiscal === "function" ? window.DiarioMacroFiscal() : window.DiarioMacroFiscal; // v1637: função ou objeto
      if (mf && mf.brasil) {
        const b = mf.brasil, mu = mf.mundo || {}, p = [];
        // v1652: Selic, IPCA 12 m e juro real do módulo central (os mesmos de todas as telas); mf como reserva.
        const M = window.DiarioDados?.macro, cS = M?.selic?.(), cI = M?.ipca12?.(), cR = M?.juroReal?.();
        if (cS) p.push("Selic Meta " + cS.v + "% (" + (cS.data || b.selic_meta?.data || "") + ")");
        else if (b.selic_meta?.valor != null) p.push("Selic Meta " + b.selic_meta.valor + "% (" + b.selic_meta.data + ")");
        if (cI) p.push("IPCA 12m " + cI.v + "%");
        else if (b.ipca_12m?.valor != null) p.push("IPCA 12m " + b.ipca_12m.valor + "%");
        if (cR) p.push("Juro real ex-post " + cR.v + "%");
        else if (b.juro_real_expost != null) p.push("Juro real ex-post " + b.juro_real_expost + "%");
        if (b.divida_bruta_pib?.valor != null) p.push("Dívida Bruta/PIB BR " + b.divida_bruta_pib.valor + "% (" + b.divida_bruta_pib.data + ")");
        if (b.divida_liquida_pib?.valor != null) p.push("Dívida Líquida/PIB BR " + b.divida_liquida_pib.valor + "%");
        if (b.reservas_usd_bi?.valor != null) p.push("Reservas BR US$ " + b.reservas_usd_bi.valor + " bi");
        // v1652: Treasury 10 anos e Fed do módulo central; mf como reserva.
        const cT = M?.us10y?.(), cF = M?.fed?.();
        if (cT) p.push("US Treasury 10Y " + cT.v + "%");
        else if (mu.us_10y?.valor != null) p.push("US Treasury 10Y " + mu.us_10y.valor + "%");
        if (cF) p.push("Fed Funds " + cF.texto);
        if (mu.dxy?.valor != null) p.push("DXY " + mu.dxy.valor);
        if (p.length) extra = "\n[Dados oficiais atualizados BCB/Global para usar na resposta: " + p.join(" · ") + ".]";
      }
    }
  } catch {}
  return extra;
}
function aureaTexto(e, rota) {
  const m = rota && AUREA.membros[rota.id];
  const extra = aureaBlocoMacroV1548(e, rota);
  if (!m) return extra ? extra.slice(1) + "\n\n" + e : e;
  const identidade1534 = (typeof window !== "undefined" && window.DiarioConselhoCatalogo?.getIdentidade?.(rota.id)) || "";
  const metodo1534 = (typeof window !== "undefined" && window.DiarioConselhoCatalogo?.getMetodo?.(rota.id)) || AUREA_METODO_V1007[rota.id] || "";
  return (
    "[A Áurea encaminhou esta pergunta ao especialista " +
    m.nome +
    " (" +
    m.papel +
    ") do Conselho. " + (identidade1534 ? identidade1534 + " " : "Responda sob a ótica de " + m.lente + " ") + metodo1534 + " " + AUREA_QUALIDADE_V1007 +
    "]" +
    extra +
    "\n\n" +
    e
  );
}
/* v1539 (Onda 1): monta contexto auxiliar separado (até 12k chars) para não truncar dossiê/web no limite de 6k de `texto`. */
function aureaMontarContextoV1539(dossieTxt = "", extraTxt = "", limite = 12000) {
  const d = String(dossieTxt || "").trim();
  const x = String(extraTxt || "").trim();
  if (!d && !x) return "";
  const dUsado = d.slice(0, Math.min(d.length, Math.floor(limite * 0.6)));
  const xUsado = x.slice(0, Math.max(0, limite - dUsado.length - 2));
  return [dUsado, xUsado].filter(Boolean).join("\n").slice(0, limite);
}
/* v1539 (Onda 1): coleta referência de preço justo pré-calculada pelo motor (com origem, data e premissas), sem obrigar Graham a reproduzi-la. */
function aureaRefPrecoJustoV1539(tickers) {
  const out = [];
  const tks = Array.isArray(tickers) ? tickers.slice(0, 3) : [];
  const mf = typeof window !== "undefined" && typeof window.DiarioMacroFiscal === "function" ? window.DiarioMacroFiscal() : null;
  // v1652: premissas pelo módulo central (DiarioDados.macro); mf como reserva.
  const M1652 = typeof window !== "undefined" ? window.DiarioDados?.macro : null;
  const prem = {
    selic_pct: M1652?.selic?.()?.v ?? mf?.brasil?.selic_meta?.valor ?? null,
    ipca_pct: M1652?.ipca12?.()?.v ?? mf?.brasil?.ipca_12m?.valor ?? null,
  };
  for (const rawTk of tks) {
    const tk = String(rawTk || "").trim().toUpperCase();
    if (!/^[A-Z]{4}\d{1,2}$/.test(tk)) continue;
    try {
      const av = window.DiarioAnalisesPlus?.avaliarAtivo?.(tk) || null;
      const pj = av?.pj || window.DiarioAnalisesPlus?.precoJustoAtivo?.(tk) || null;
      const px = Number(av?.preco ?? pj?.preco ?? NaN);
      const justo = Number(pj?.justo ?? av?.justo ?? NaN);
      if (!Number.isFinite(justo) && !Number.isFinite(pj?.graham) && !Number.isFinite(pj?.bazin)) continue;
      const SI = window.DiarioScreenersInteligencia;
      const ms = Number.isFinite(justo) && Number.isFinite(px) && px > 0 && SI?.calcMargemSeguranca ? SI.calcMargemSeguranca(justo, px) : (Number.isFinite(pj?.margem) ? pj.margem : null);
      const up = Number.isFinite(justo) && Number.isFinite(px) && px > 0 && SI?.calcUpside ? SI.calcUpside(justo, px) : (Number.isFinite(pj?.upside) ? pj.upside : null);
      out.push({
        ticker: tk,
        preco_referencia: Number.isFinite(px) ? +px.toFixed(2) : null,
        preco_justo_motor: Number.isFinite(justo) ? +justo.toFixed(2) : null,
        margem_seguranca_pct: Number.isFinite(ms) ? +ms.toFixed(2) : null,
        upside_pct: Number.isFinite(up) ? +up.toFixed(2) : null,
        metodos: {
          graham: Number.isFinite(pj?.graham) ? +pj.graham.toFixed(2) : null,
          bazin: Number.isFinite(pj?.bazin) ? +pj.bazin.toFixed(2) : null,
          bazin_rendimento_minimo_pct: (() => { const r = window.DiarioAnalisesPlus?.rowsMap?.()?.get?.(tk); const y = Number(r?.valDin?.yieldBazinPct); return Number.isFinite(y) ? +y.toFixed(2) : null; })(), // v1767: o Bazin do app não usa 6% fixo
          gordon: Number.isFinite(pj?.gordon) ? +pj.gordon.toFixed(2) : null,
          proprio: Number.isFinite(pj?.proprio) ? +pj.proprio.toFixed(2) : null,
          pvp_justo: Number.isFinite(pj?.pvpJusto) ? +pj.pvpJusto.toFixed(2) : null,
          ciclo_ev_ebitda: Number.isFinite(pj?.cicloEvEbitda) ? +pj.cicloEvEbitda.toFixed(2) : null,
        },
        perfil_setorial: String(pj?.perfil || av?.perfil || ""),
        origem: "Motor DiarioScreenersInteligencia.precoJustoAcao (referência calculada pelo app)",
        data_referencia: String(av?.balanco || av?.precoEm || new Date().toISOString().slice(0, 10)),
        premissas_macro: prem,
        nota_independencia: "Referência calculada pelo motor do app. Avalie de forma independente; não é obrigatório reproduzir nem concordar com este valor.",
      });
    } catch {}
  }
  return out;
}
async function aureaCerebro(e, signal) {
  const api = window.DiarioCerebroIA && window.DiarioCerebroIA.api;
  if (!api) return null;
  try {
    const j = await api({
      acao: "gerar",
      modo: "perguntar",
      tema: e.replace(/^\s*@\w+\s*/, "").slice(0, 400),
    }, signal);
    const r = (j && j.resultado) || {};
    if (!r.resposta) return null;
    return {
      titulo: "Dow responde com os seus livros",
      resumo: String(r.resposta),
      explicacao: r.lacuna ? ["Não coberto pela sua biblioteca: " + r.lacuna] : [],
      fatos: Array.isArray(r.citacoes)
        ? r.citacoes.map((c) => (c.obra ? c.obra + ": " : "") + (c.trecho || ""))
        : [],
      fontes: Array.isArray(j.fontes) ? j.fontes : [],
    };
  } catch {
    return null;
  }
}
// v1012 — Conferência de pivôs no dispositivo, sem extrapolar o recorte da imagem.
function aureaDataPivoV1012(value,tf){
  if(typeof value!=="string")return null;
  if(tf==="1d"){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
    const ms=Date.parse(value+"T00:00:00Z");
    return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value?ms:null;
  }
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(value))return null;
  const ms=Date.parse(value);return Number.isFinite(ms)?ms:null;
}
function aureaPrecoPivoV1012(value){
  if(typeof value!=="string"||!/^\d+(?:[.,]\d{1,8})?$/.test(value.trim()))return null;
  const parts=value.trim().split(/[.,]/),n=Number(parts.join("."));
  return Number.isFinite(n)&&n>0?{n,tol:0.5*10**-(parts[1]?.length||0)+1e-10}:null;
}
function aureaConferePivosV1012(g,series){
  const meta=g.referencia_ohlc||{},tf=meta.tf,cut=aureaDataPivoV1012(meta.ate,tf),start=aureaDataPivoV1012(meta.desde,tf);
  const dateKey=t=>tf==="1d"?Date.parse(new Date(t).toISOString().slice(0,10)+"T00:00:00Z"):t;
  const candles=Array.isArray(series)?series.filter(c=>dateKey(c.t)>=start&&dateKey(c.t)<=cut):[];
  const available=Number.isFinite(start)&&Number.isFinite(cut)&&start<cut&&candles.length>=5;
  const extrema=(i,tipo)=>{
    if(i<2||i>candles.length-3)return false;
    const k=tipo==="topo"?"h":"l",v=candles[i][k];
    return [i-2,i-1,i+1,i+2].every(j=>tipo==="topo"?v>candles[j][k]:v<candles[j][k]);
  };
  return (g.pivos||[]).map(p=>{
    const visual={...p,estado_visual:p.estado_visual||p.estado,estado:"potencial",validacao:"visual",verificacao:"Estimativa visual; sem conferência OHLC suficiente."};
    if(!available)return visual;
    const at=aureaDataPivoV1012(p.data,tf),price=aureaPrecoPivoV1012(p.preco);
    if(at===null||!price)return {...visual,verificacao:"Data ou preço exato do pavio não legível."};
    const matches=candles.map((c,i)=>dateKey(c.t)===at?i:-1).filter(i=>i>=0);
    if(matches.length!==1)return {...visual,verificacao:"Candle exato não localizado no recorte disponível."};
    const i=matches[0],k=p.tipo==="topo"?"h":"l",v=candles[i][k];
    if(Math.abs(v-price.n)>price.tol)return {...visual,validacao:"divergente",verificacao:"Preço do pavio diverge do OHLC nominal."};
    if(i<2||i>candles.length-3)return {...visual,validacao:"preco_ohlc",verificacao:"Preço compatível; faltam barras dos dois lados para validar extremo."};
    if(!extrema(i,p.tipo))return {...visual,validacao:"divergente",verificacao:"Preço compatível, mas não é extremo local de duas barras de cada lado."};
    const opposite=p.tipo==="topo"?"fundo":"topo";
    let ref=-1;for(let j=i-3;j>=2;j--){if(extrema(j,opposite)){ref=j;break;}}
    const local={...visual,validacao:"extremo_ohlc",preco_ohlc:v,verificacao:"Extremo local conferido; sem rompimento estrutural confirmado no recorte."};
    if(ref<0)return local;
    const level=candles[ref][opposite==="topo"?"h":"l"];
    // A confirmação exige fechamento além do extremo oposto anterior, antes de superar o próprio pivô.
    for(let j=i+1;j<candles.length;j++){
      const c=candles[j];
      if(p.tipo==="topo"?c.h>=v:c.l<=v)return local;
      if(j>=i+2&&(p.tipo==="topo"?c.c<level:c.c>level)){
        return {...local,estado:"confirmado",validacao:"estrutura_ohlc",nivel_rompido:level,data_rompimento:new Date(c.t).toISOString(),verificacao:"Extremo e rompimento por fechamento conferidos no OHLC do recorte."};
      }
    }
    return local;
  });
}
// v1021 — Coordenadas sugeridas pela IA são apenas candidatas. Verificar pixels no dispositivo.
function aureaCalibrarEixoV1021(g){
 const a=g?.eixos;if(!Array.isArray(a)||a.length!==3)return null;
 if(!a.every(x=>Number.isFinite(x?.y)&&Number.isFinite(x?.preco)&&x.preco>0))return null;
 const [u,m,l]=a;if(!(u.y<m.y&&m.y<l.y&&u.preco>m.preco&&m.preco>l.preco))return null;
 const fit=log=>{const f=x=>log?Math.log(x):x, inv=x=>log?Math.exp(x):x;
  const slope=(f(l.preco)-f(u.preco))/(l.y-u.y);
  const y=p=>u.y+(f(p)-f(u.preco))/slope,preco=y=>inv(f(u.preco)+(y-u.y)*slope);
  return {y,preco,erro:Math.abs(y(m.preco)-m.y),modo:log?"log":"linear"};
 };
 const fits=[fit(false),fit(true)].sort((a,b)=>a.erro-b.erro);
 return fits[0].erro<=.008?fits[0]:null;
}
function aureaPrecoVisualV1021(p){
 const t=String(p||"").trim().replace(/^~\s*/,"");
 if(!/^\d+(?:[.,]\d+)?$/.test(t))return null;
 const n=Number(t.replace(",","."));return Number.isFinite(n)&&n>0?n:null;
}
// Fotos de tela podem manter o pavio legível mesmo quando o eixo está ilegível ou inclinado.
function aureaExtremoPorContrasteV1023(data,w,h,p,limites){
 const {left,right,top,bottom}=limites;
 const px=Math.round(p.x*w),py=Math.round(p.y*h),direcao=p.tipo==="topo"?1:-1;
 const raioX=Math.max(3,Math.round(w*.015)),raioY=Math.max(4,Math.round(h*.024));
 const contraste=(x,y)=>{
  if(x<left+4||x>right-4||y<top||y>bottom)return 0;
  const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
  if(data[i+3]<220||Math.max(r,g,b)-Math.min(r,g,b)>30)return 0;
  let fundo=0;
  for(const offset of [-4,-3,3,4]){
   const j=i+4*offset;
   fundo+=data[j]+data[j+1]+data[j+2];
  }
  return fundo/12-(r+g+b)/3;
 };
 const candidatos=[];
 for(let x=Math.max(left+4,px-raioX);x<=Math.min(right-4,px+raioX);x++){
  for(let y=Math.max(top+2,py-raioY);y<=Math.min(bottom-2,py+raioY);y++){
   if(contraste(x,y)<13||contraste(x,y-direcao)>=13||contraste(x,y-2*direcao)>=13)continue;
   let corpo=0;
   for(let j=1;j<=7;j++)if(contraste(x,y+j*direcao)>=13)corpo++;
   if(corpo<5)continue;
   // Linhas horizontais têm continuidade para os dois lados do ponto.
   if([-2,-1,1,2].filter(dx=>contraste(x+dx,y)>=13).length>=3)continue;
   const score=Math.abs(x-px)/raioX+Math.abs(y-py)/raioY-corpo*.055;
   candidatos.push({x,y,score});
  }
 }
 candidatos.sort((a,b)=>a.score-b.score);
 const melhor=candidatos[0];
 if(!melhor||candidatos.some(c=>c.score<melhor.score+.12&&Math.abs(c.y-melhor.y)>Math.max(4,h*.008)))return null;
 return melhor;
}
function aureaAncorarPivosV1021(g,data,w,h){
 const pts=Array.isArray(g.pivos)?g.pivos:[],r=g.geometria_preco,axis=aureaCalibrarEixoV1021(r);
 const omit=p=>({...p,ancoragem_visual:"nao_conferida"});
 if(!r||r.candles!=="preto_fundo_claro"||!data||!Number.isInteger(w)||!Number.isInteger(h)||w<180||h<180||data.length!==w*h*4)return pts.map(omit);
 if(![r.x0,r.y0,r.x1,r.y1].every(x=>Number.isFinite(x)&&x>=0&&x<=1)||r.x1-r.x0<.25||r.y1-r.y0<.15)return pts.map(omit);
 const left=Math.max(2,Math.ceil(r.x0*w)),right=Math.min(w-3,Math.floor(r.x1*w)),top=Math.max(2,Math.ceil(r.y0*h)),bottom=Math.min(h-3,Math.floor(r.y1*h));
 const dark=(x,y)=>{if(x<left||x>right||y<top||y>bottom)return false;const i=(y*w+x)*4,a=data[i],b=data[i+1],c=data[i+2];return data[i+3]>220&&Math.max(a,b,c)<120&&Math.max(a,b,c)-Math.min(a,b,c)<28;};
 const rx=Math.max(2,Math.round(w*.012)),ry=Math.max(3,Math.round(h*.013)),runMin=Math.max(4,Math.round(w*.007)),used=[];
 const marcar=(p,point,calibrado)=>{
  if(!point||used.some(q=>Math.abs(q.x-point.x)<=2&&Math.abs(q.y-point.y)<=3))return omit(p);
  used.push(point);
  const y=point.y/h;
  return {...p,x:point.x/w,y,ancoragem_visual:calibrado?"pixel_compativel":"pavio_visual",
   ...(calibrado?{preco_eixo_aprox:axis.preco(y)}:{preco:p.validacao==="visual"?"":p.preco})};
 };
 return pts.map(p=>{
  const no=omit(p),price=aureaPrecoVisualV1021(p.preco);
  if(p.validacao==="divergente"||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<=r.x0||p.x>=r.x1||p.y<=r.y0||p.y>=r.y1||!["topo","fundo"].includes(p.tipo))return no;
  const visual=()=>marcar(p,aureaExtremoPorContrasteV1023(data,w,h,p,{left,right,top,bottom}),false);
  if(!axis||!price)return visual();
  const expected=axis.y(price),px=Math.round(p.x*w),py=Math.round(p.y*h),ey=expected*h;
  if(!Number.isFinite(ey)||Math.abs(ey-py)>ry*1.5||ey<top||ey>bottom)return visual();
  const direction=p.tipo==="topo"?1:-1, candidates=[];
  for(let x=Math.max(left+1,px-rx);x<=Math.min(right-1,px+rx);x++){
   for(let y=Math.max(top+2,Math.floor(Math.max(py-ry,ey-ry)));y<=Math.min(bottom-2,Math.ceil(Math.min(py+ry,ey+ry)));y++){
    if(!dark(x,y)||dark(x,y-direction)||dark(x,y-2*direction))continue;
    let length=0;while(length<Math.max(32,Math.round(h*.06))&&dark(x,y+direction*length))length++;
    if(length<runMin)continue;
    let body=false;
    for(let j=1;j<length;j++)if(dark(x-1,y+direction*j)&&dark(x+1,y+direction*j)){body=true;break;}
    if(!body)continue;
    // Rejeitar se há traço do mesmo grupo mais externo do que o ponto.
    if([-1,0,1].some(dx=>dark(x+dx,y-direction)||dark(x+dx,y-2*direction)))continue;
    const score=Math.abs(x-px)/rx+Math.abs(y-py)/ry+Math.abs(y-ey)/ry;
    candidates.push({x,y,score});
   }
  }
  candidates.sort((a,b)=>a.score-b.score);const best=candidates[0];
  if(!best||candidates.some(q=>q.score<best.score+.25&&Math.abs(q.x-best.x)>Math.max(3,Math.round(w*.006))))return no;
  return marcar(p,best,true);
 });
}
// v1044 — encaixe tolerante: procura o pavio real (preto/cinza) perto do ponto sugerido e
// calibra preço↔altura pelos próprios pivôs, para marcar topos/fundos e níveis no lugar certo.
function aureaEncaixarPivosV1044(g,data,w,h){
 const pts=Array.isArray(g.pivos)?g.pivos:[];
 if(!data||!Number.isInteger(w)||!Number.isInteger(h)||w<120||h<120||data.length!==w*h*4)return pts;
 const r=g.geometria_preco,ok=r&&[r.x0,r.y0,r.x1,r.y1].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&r.x1-r.x0>.2&&r.y1-r.y0>.15;
 const cand=pts.filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);
 if(!cand.length)return pts;
 const bx0=ok?r.x0:Math.max(0,Math.min(...cand.map(p=>p.x))-.05),bx1=ok?r.x1:Math.min(1,Math.max(...cand.map(p=>p.x))+.05);
 const by0=ok?r.y0:Math.max(0,Math.min(...cand.map(p=>p.y))-.12),by1=ok?r.y1:Math.min(1,Math.max(...cand.map(p=>p.y))+.12);
 const L=Math.max(1,Math.ceil(bx0*w)),R=Math.min(w-2,Math.floor(bx1*w)),T=Math.max(1,Math.ceil(by0*h)),B=Math.min(h-2,Math.floor(by1*h));
 const dark=(x,y)=>{if(x<L||x>R||y<T||y>B)return false;const i=(y*w+x)*4,a=data[i],b=data[i+1],c=data[i+2];return data[i+3]>200&&Math.max(a,b,c)<115&&Math.max(a,b,c)-Math.min(a,b,c)<30;};
 const rx=Math.max(4,Math.round(w*.03)),ry=Math.max(8,Math.round(h*.09)),run=Math.max(4,Math.round(h*.006));
 const usados=[];
 return pts.map(p=>{
  if(["pixel_compativel","pavio_visual"].includes(p?.ancoragem_visual)||p?.validacao==="divergente"||!["topo","fundo"].includes(p?.tipo)||!cand.includes(p))return p;
  const dir=p.tipo==="topo"?1:-1,px=Math.round(p.x*w),py=Math.round(p.y*h);
  let best=null;
  for(let x=Math.max(L,px-rx);x<=Math.min(R,px+rx);x++){
   // Linhas horizontais (grade, suporte desenhado) não contam como pavio.
   const ys=dir===1?[Math.max(T,py-ry),Math.min(B,py+ry),1]:[Math.min(B,py+ry),Math.max(T,py-ry),-1];
   for(let y=ys[0];dir===1?y<=ys[1]:y>=ys[1];y+=ys[2]){
    if(!dark(x,y))continue;
    let k=0;while(k<run&&dark(x,y+dir*k))k++;
    if(k<run)continue;
    if([-3,-2,2,3].filter(dx=>dark(x+dx,y)).length>=3)continue;
    const melhor=!best||(dir===1?y<best.y:y>best.y)||(y===best.y&&Math.abs(x-px)<Math.abs(best.x-px));
    if(melhor)best={x,y};
    break;
   }
  }
  if(!best||usados.some(q=>Math.abs(q.x-best.x)<=3&&Math.abs(q.y-best.y)<=3))return p;
  usados.push(best);
  return {...p,x:best.x/w,y:best.y/h,ancoragem_visual:"pavio_visual",verificacao:p.verificacao||"Pavio localizado na imagem."};
 });
}
// v1044 — escala preço→y: eixo calibrado; senão, regressão pelos pivôs encaixados (preço lido × altura do pavio).
function aureaEscalaV1044(g){
 const eixo=aureaCalibrarEixoV1021(g?.geometria_preco);
 if(eixo)return p=>eixo.y(p);
 const pares=(g?.pivos||[]).filter(p=>p.ancoragem_visual==="pixel_compativel"||p.ancoragem_visual==="pavio_visual").map(p=>({y:p.y,v:aureaPrecoVisualV1021(p.preco)})).filter(q=>q.v);
 const ajuste=l=>{const n=l.length,mv=l.reduce((a,q)=>a+q.v,0)/n,my=l.reduce((a,q)=>a+q.y,0)/n;let sxy=0,sxx=0;for(const q of l){sxy+=(q.v-mv)*(q.y-my);sxx+=(q.v-mv)**2;}if(!sxx)return null;const b=sxy/sxx,a=my-b*mv;return {a,b,erro:Math.max(...l.map(q=>Math.abs(a+b*q.v-q.y)))};};
 let l=pares,f=l.length>=2?ajuste(l):null;
 while(f&&f.erro>.025&&l.length>3){const pior=l.reduce((m,q)=>Math.abs(f.a+f.b*q.v-q.y)>Math.abs(f.a+f.b*m.v-m.y)?q:m);l=l.filter(q=>q!==pior);f=ajuste(l);}
 if(!f||f.b>=0||f.erro>.04)return null;
 return p=>f.a+f.b*p;
}
function aureaPosicionarNiveisV1044(g){
 const esc=aureaEscalaV1044(g);
 if(!esc||!Array.isArray(g.niveis))return;
 g.niveis=g.niveis.map(n=>{const v=Number(n?.preco),y=v>0?esc(v):NaN;return Number.isFinite(y)&&y>=0&&y<=1?{...n,y}:n;});
}
async function aureaValidarImagemV1021(resposta,imagens,signal){
 const gs=Array.isArray(resposta.graficos)?resposta.graficos:[resposta];
 await Promise.all(gs.map(async (g,i)=>{
  const url=imagens[(g.indice||i+1)-1]?.url;
  g.pivos=(g.pivos||[]).map(p=>({...p,ancoragem_visual:"nao_conferida"}));
  if(!url||signal.aborted){aureaFinalizarRecorteV1047(g);return;}
  try{
   const img=new Image();img.src=url;await img.decode();if(signal.aborted)return;
   const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement("canvas");
   canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
   const x=canvas.getContext("2d",{willReadFrequently:true});x.drawImage(img,0,0,canvas.width,canvas.height);
   const px1044=x.getImageData(0,0,canvas.width,canvas.height).data;
   g.imagem_proporcao_v1050=canvas.height/canvas.width;
   if(g._ohlc1046){
    g.validacao_ohlc={...g.validacao_ohlc,status:"historico_sem_recorte",imagem_correspondida:false};
    g.pivos=[];
    aureaMarcarHistoricoV1046(g,px1044,canvas.width,canvas.height);
    // v1052: se o recorte não casou com o histórico, marca os topos/fundos da leitura visual no pavio real
    // (preço aproximado com "~"), em vez de deixar o gráfico sem nada.
    if(!g.validacao_ohlc?.imagem_correspondida&&g._pivosModelo1052?.length){
     const pv=aureaEncaixarPivosV1044({...g,pivos:g._pivosModelo1052.map(p=>({...p,ancoragem_visual:"nao_conferida"}))},px1044,canvas.width,canvas.height).filter(p=>p.ancoragem_visual==="pavio_visual");
     if(pv.length>=2){g.pivos=pv.map(p=>({...p,validacao:"visual",preco:p.preco?"~"+String(p.preco).replace(/^~\s*/,""):""}));g.validacao_ohlc.visual_fallback=true;}
    }
    aureaFinalizarRecorteV1047(g);
    canvas.width=canvas.height=0;return;
   }
   const projetados=g.pivos.some(p=>p.passo_x>0);
   const originais=g.pivos;
   if(g.geometria_preco)g.pivos=aureaAncorarPivosV1021(g,px1044,canvas.width,canvas.height);
   if(projetados){
    g.pivos=g.pivos.map((p,i)=>{
     const alvo=originais[i];
     if(p.ancoragem_visual==="pixel_compativel"&&Math.abs(p.x-alvo.x)<alvo.passo_x*.48&&Math.abs(p.y-alvo.y)*canvas.height<=4)return p;
     return {...alvo,ancoragem_visual:"nao_conferida"};
    });
   }else g.pivos=aureaEncaixarPivosV1044(g,px1044,canvas.width,canvas.height);
   // Uma estimativa de preço não pode virar rótulo numérico em pavio sem escala conferida.
   g.pivos=g.pivos.map(p=>p.ancoragem_visual==="pavio_visual"&&p.validacao==="visual"?{...p,preco:""}:p);
   aureaPosicionarNiveisV1044(g);
   if(g.validacao_ohlc?.historico_disponivel){g.validacao_ohlc.marcadores_validados=g.pivos.filter(p=>p.ancoragem_visual==="pixel_compativel").length;g.validacao_ohlc.imagem_correspondida=g.validacao_ohlc.marcadores_validados>=2;}
   canvas.width=canvas.height=0;
  }catch{}finally{aureaFinalizarRecorteV1047(g);}
 }));
 return resposta;
}
// v1021 — lista independente de extremos OHLC locais no recorte homologado, sem projetar pixels.
function aureaExtremosHistoricosV1021(g,series){
 const m=g.referencia_ohlc||{},start=aureaDataPivoV1012(m.desde,m.tf),end=aureaDataPivoV1012(m.ate,m.tf);
 if(start===null||end===null||end<=start||!Array.isArray(series))return [];
 const key=t=>m.tf==="1d"?Date.parse(new Date(t).toISOString().slice(0,10)+"T00:00:00Z"):t;
 const rows=series.filter(c=>key(c.t)>=start&&key(c.t)<=end);
 if(rows.length<5||key(rows[0].t)!==start||key(rows[rows.length-1].t)!==end)return [];
 const all=[];
 for(let i=2;i<rows.length-2;i++)for(const tipo of ["topo","fundo"]){
  const k=tipo==="topo"?"h":"l",p=rows[i][k];if(!Number.isFinite(p)||p<=0)continue;
  if([i-2,i-1,i+1,i+2].every(j=>tipo==="topo"?p>rows[j][k]:p<rows[j][k])){
   const data=m.tf==="1d"?new Date(rows[i].t).toISOString().slice(0,10):new Date(rows[i].t).toISOString().replace(/\.\d{3}Z$/,"Z");
   const preco=String(Number(p.toFixed(8)));
   all.push({tipo,estado:"potencial",data,preco,motivo:"Extremo de duas barras de cada lado"});
  }
 }
 return aureaConferePivosV1012({...g,pivos:all},series);
}

// v1021 — confluências calculadas exclusivamente na série fechada e recorte homologado.
function aureaIndicadoresHistoricosV1021(g,series){
 const m=g.referencia_ohlc||{},start=aureaDataPivoV1012(m.desde,m.tf),end=aureaDataPivoV1012(m.ate,m.tf);
 if(start===null||end===null||end<=start||!Array.isArray(series))return null;
 const key=t=>m.tf==="1d"?Date.parse(new Date(t).toISOString().slice(0,10)+"T00:00:00Z"):t;
 const rows=series.filter(c=>key(c.t)<=end),first=rows.findIndex(c=>key(c.t)===start),last=rows.length-1;
 if(first<0||last-first<4||key(rows[last].t)!==end)return null;
 const avg=(n,i)=>i+1<n?null:rows.slice(i-n+1,i+1).reduce((a,c)=>a+c.c,0)/n;
 const medias=[20,50,200].flatMap(n=>{const atual=avg(n,last),anterior=avg(n,last-5);return atual===null?[]:[{n,valor:atual,inclinacao:anterior===null?"indefinida":atual>anterior?"ascendente":atual<anterior?"descendente":"estável"}];});
 let sinais=[];
 if(rows.every(c=>Number.isFinite(c.v)&&c.v>=0)&&rows.some(c=>c.v>0)){
  const obv=[0];for(let i=1;i<rows.length;i++)obv[i]=obv[i-1]+Math.sign(rows[i].c-rows[i-1].c)*rows[i].v;
  const extremos=g.extremos_ohlc||[];
  for(const tipo of ["topo","fundo"]){
   const p=[...extremos].reverse().find(x=>x.tipo===tipo);if(!p)continue;
   const d=aureaDataPivoV1012(p.data,m.tf),i=rows.findIndex(c=>key(c.t)===d);
   if(i<first+2||i+2>last)continue;
   const level=Number(p.preco),isTopo=tipo==="topo",broke=(a,b)=>isTopo?a>b:a<b;
   const obvLevel=(isTopo?Math.max:Math.min)(...obv.slice(i-2,i+3));
   const priceAt=rows.findIndex((c,j)=>j>i+2&&broke(c.c,level));
   const obvAt=obv.findIndex((o,j)=>j>i+2&&broke(o,obvLevel));
   const status=priceAt<0&&obvAt<0?"Sem rompimento":obvAt>=0&&(priceAt<0||obvAt<priceAt)?"OBV antes do preço: possível antecipação":priceAt>=0&&obvAt===priceAt?"Rompimento conjunto: confirmação":priceAt>=0&&obvAt<0?"Preço sem confirmação pelo OBV":"OBV confirmou depois do preço";
   sinais.push({tipo,data:p.data,preco:level,status,data_preco:priceAt<0?null:new Date(rows[priceAt].t).toISOString(),data_obv:obvAt<0?null:new Date(rows[obvAt].t).toISOString()});
  }
 }
 return {medias,sinais,nota:"Médias simples da série nominal; OBV relativo, iniciado na série disponível, com extremos correspondentes na janela de ±2 barras. Não corresponde necessariamente às configurações ou escala do Profit. Rompimentos após a janela de referência; não garantem continuidade."};
}

// v1046 — calcula pivôs mesmo quando não existe data ou escala legível na imagem.
// v1051 — pivôs da ESTRUTURA (zigue-zague), não extremos locais: um topo/fundo só vale quando o preço
// anda pelo menos max(2×ATR, 5%) contra ele. O último extremo entra como "em formação".
// Cada pivô leva o OBV do dia; o rompimento posterior diz se o OBV também rompeu (força) ou não.
function aureaObvV1051(bars){
 // v1531: mesma definição do motor central (OBV desde a primeira barra recebida); a conta local é o fallback.
 const IC=(typeof globalThis!=="undefined"&&globalThis.DiarioIndicadoresCentrais)||(typeof window!=="undefined"&&window.DiarioIndicadoresCentrais)||null;
 if(IC&&Array.isArray(bars)&&bars.length){try{const r=IC.obv(bars.map(b=>({t:b.t,o:b.o,h:b.h,l:b.l,c:b.c,v:Number(b.v)||0,data:b.date||b.data||"",parcial:false})));if(r&&Array.isArray(r.serie)&&r.serie.length===bars.length)return r.serie;}catch(_){}}
 let o=0;return bars.map((b,i)=>{if(i){const v=Number(b.v)||0;if(b.c>bars[i-1].c)o+=v;else if(b.c<bars[i-1].c)o-=v;}return o;});}
function aureaZigZagV1051(bars,obvPre){
 const n=bars.length;if(n<10)return [];
 const tr=bars.map((b,i)=>Math.max(b.h-b.l,i?Math.abs(b.h-bars[i-1].c):0,i?Math.abs(b.l-bars[i-1].c):0));
 const atr=i=>{const a=tr.slice(Math.max(0,i-13),i+1);return a.reduce((x,y)=>x+y,0)/a.length;};
 const th=i=>Math.max(2*atr(i),bars[i].c*.05);
 const out=[];let dir=0,hi={i:0,v:bars[0].h},lo={i:0,v:bars[0].l},ext=null;
 for(let i=1;i<n;i++){
  const b=bars[i];
  if(dir===0){
   if(b.h>hi.v)hi={i,v:b.h};if(b.l<lo.v)lo={i,v:b.l};
   if(hi.i>lo.i&&hi.v-b.l>=th(i)&&hi.i<i){out.push({i:hi.i,tipo:"topo",v:hi.v});dir=-1;ext={i,v:b.l};}
   else if(lo.i>hi.i&&b.h-lo.v>=th(i)&&lo.i<i){out.push({i:lo.i,tipo:"fundo",v:lo.v});dir=1;ext={i,v:b.h};}
   else if(hi.v-lo.v>=th(i)){if(hi.i<lo.i){out.push({i:hi.i,tipo:"topo",v:hi.v});dir=-1;ext={...lo};}else{out.push({i:lo.i,tipo:"fundo",v:lo.v});dir=1;ext={...hi};}}
  }else if(dir===1){
   if(b.h>=ext.v)ext={i,v:b.h};else if(ext.v-b.l>=th(i)){out.push({i:ext.i,tipo:"topo",v:ext.v});dir=-1;ext={i,v:b.l};}
  }else{
   if(b.l<=ext.v)ext={i,v:b.l};else if(b.h-ext.v>=th(i)){out.push({i:ext.i,tipo:"fundo",v:ext.v});dir=1;ext={i,v:b.h};}
  }
 }
 const ultimo=out[out.length-1];
 if(ext&&ultimo&&ext.i>ultimo.i&&Math.abs(ext.v-ultimo.v)>=th(ext.i)*.5)out.push({i:ext.i,tipo:dir===1?"topo":"fundo",v:ext.v,formacao:true});
 const obv=Array.isArray(obvPre)&&obvPre.length===n?obvPre:aureaObvV1051(bars);
 return out.map((p,k)=>{
  const ant=out[k-1],dep=out[k+1],a=atr(p.i);
  const amplitude=Math.max(ant?Math.abs(p.v-ant.v):0,dep?Math.abs(p.v-dep.v):0);
  // Rompimento: primeiro fechamento além do pivô depois dele; OBV confirma se também passou do OBV do pivô.
  let rompe=null;
  for(let j=p.i+1;j<n;j++){if(p.tipo==="topo"?bars[j].c>p.v:bars[j].c<p.v){rompe=j;break;}}
  const obvOk=rompe===null?null:p.tipo==="topo"?obv[rompe]>obv[p.i]:obv[rompe]<obv[p.i];
  const obvAgora=p.tipo==="topo"?obv[n-1]>obv[p.i]:obv[n-1]<obv[p.i];
  const obvTxt=rompe!==null?(obvOk?"rompido em "+(bars[rompe].date||"")+" com o OBV também rompendo o OBV do pivô (força)":"rompido em "+(bars[rompe].date||"")+" sem o OBV romper o OBV do pivô (rompimento fraco)"):(obvAgora?"ainda não rompido, mas o OBV já passou do OBV deste pivô (fluxo antecipa o rompimento)":"ainda não rompido; OBV também não rompeu o OBV deste pivô");
  return {i:p.i,tipo:p.tipo,data:bars[p.i].date,preco:String(Math.round(p.v*100)/100),estado:p.formacao?"potencial":"confirmado",validacao:"extremo_ohlc",amplitude,atr:a,relevancia:a>0?amplitude/a:0,obv:obv[p.i],obv_rompimento:rompe===null?null:obvOk,obv_agora_alem:obvAgora,obv_txt:obvTxt,verificacao:(p.formacao?"Extremo em formação (ainda sem reversão completa). ":"Pivô da estrutura (reversão de pelo menos 2 ATR ou 5%). ")+"OBV: "+obvTxt+"."};
 });
}
function aureaPivosIndependentesV1046(bars){return aureaZigZagV1051(bars).slice(-12);}

function aureaRegistrarHistoricoV1046(g,bars,source,tf,ticker){
 if(bars.length<5)return false;
 Object.defineProperty(g,"_ohlc1046",{value:bars,writable:true,configurable:true,enumerable:false});
 if(!g._pivosModelo1052)Object.defineProperty(g,"_pivosModelo1052",{value:(g.pivos||[]).slice(),writable:true,configurable:true,enumerable:false});
 g.extremos_ohlc=aureaPivosIndependentesV1046(bars).map(({i,...p})=>p);
 g.pivos=[];
 g.validacao_ohlc={status:"historico_sem_recorte",ticker,tf,source,desde:bars[0].date,ate:bars[bars.length-1].date,historico_disponivel:true,pivos_calculados:true,imagem_correspondida:false,marcadores_validados:0,motivo:"Histórico disponível e pivôs calculados; recorte da imagem ainda não identificado. A lista refere-se à série disponível, não necessariamente ao print."};
 return true;
}
// Identificação conservadora de corpos e pavios pretos em fundo claro.
function aureaLerCandlesV1046(g,data,w,h,parcial=false){
 const r=g.geometria_preco;
 if(!r||r.candles!=="preto_fundo_claro"||!data||w<180||h<180||data.length!==w*h*4)return [];
 const L=Math.max(2,Math.ceil(r.x0*w)),R=Math.min(w-3,Math.floor(r.x1*w)),T=Math.max(2,Math.ceil(r.y0*h)),B=Math.min(h-3,Math.floor(r.y1*h));
 if(!(R-L>w*.25&&B-T>h*.15))return [];
 const ink=(x,y)=>{if(x<L||x>R||y<T||y>B)return false;const j=(y*w+x)*4;return data[j+3]>220&&Math.max(data[j],data[j+1],data[j+2])<145&&Math.max(data[j],data[j+1],data[j+2])-Math.min(data[j],data[j+1],data[j+2])<35;};
 const votes=new Map(),maxWidth=Math.min(30,Math.max(5,Math.floor((R-L)/12)));
 for(let y=T;y<=B;y++)for(let x=L;x<=R;){
   if(!ink(x,y)){x++;continue;}
   const a=x;while(x<=R&&ink(x,y))x++;
   const len=x-a;if(len<(parcial?2:3)||len>maxWidth)continue;
   const center=Math.round((a+x-1)/2);
   if(!votes.has(center))votes.set(center,[]);
   votes.get(center).push({y,len});
 }
 const centers=[...votes].filter(([,v])=>v.length>=2).sort((a,b)=>a[0]-b[0]),out=[];
 for(const [x,v] of centers){
  if(centers.some(([xx,vv])=>xx!==x&&Math.abs(xx-x)<=2&&(vv.length>v.length||vv.length===v.length&&xx<x)))continue;
  const ys=v.map(a=>a.y),bodyTop=Math.min(...ys),bodyBottom=Math.max(...ys);
  if(bodyBottom-bodyTop<1||bodyBottom-bodyTop>(B-T)*.5)continue;
  const widths=v.map(a=>a.len).sort((a,b)=>a-b),width=widths[Math.floor(widths.length/2)],side=Math.floor(width/2);let edges=0;
  for(let y=bodyTop;y<=bodyBottom;y++)if((ink(x-side,y)||ink(x-side+1,y))&&(ink(x+side,y)||ink(x+side-1,y)))edges++;
  if(edges<(bodyBottom-bodyTop+1)*.7)continue;
  let hi=bodyTop,lo=bodyBottom;
  while(hi>T&&ink(x,hi-1))hi--;
  while(lo<B&&ink(x,lo+1))lo++;
  if(hi<=T+1||lo>=B-1||lo-hi<3)continue;
  out.push({x,hi,lo,bodyTop,bodyBottom});
 }
 if(parcial)return out;
 if(out.length<10||out.length>180)return [];
 const gaps=out.slice(1).map((p,i)=>p.x-out[i].x).sort((a,b)=>a-b),step=gaps[Math.floor(gaps.length/2)];
 if(step<4||gaps.some(v=>Math.abs(v-step)>Math.max(1.5,step*.18)))return [];
 if(out[0].x-L>step*2||R-out[out.length-1].x>step*2)return [];
 return out;
}
function aureaCorresponderCandlesV1046(bars,pixels,g,w,h){
 if(pixels.length<10||bars.length<pixels.length)return null;
 const axis=aureaCalibrarEixoV1021(g.geometria_preco),anchors=g.geometria_preco?.tempo||[];
 const n=pixels.length,span=Math.max(...pixels.map(p=>p.lo))-Math.min(...pixels.map(p=>p.hi));
 if(span<30)return null;
 const target=pixels.flatMap(p=>[p.hi,p.lo,p.bodyTop,p.bodyBottom]),mean=target.reduce((a,b)=>a+b,0)/target.length;
 const scores=[];
 for(let start=0;start<=bars.length-n;start++){
  const slice=bars.slice(start,start+n);
  if(anchors.some(a=>{const i=slice.findIndex(b=>b.date===a.data||b.date.startsWith(a.data));return i<0||Math.abs(pixels[i].x/w-a.x)>Math.max(.008,(pixels[1].x-pixels[0].x)/w*.48);}))continue;
  for(const mode of axis?[axis.modo]:["linear","log"]){
   const transform=mode==="log"?Math.log:x=>x;
   const rawValues=slice.flatMap(b=>[b.h,b.l,Math.max(b.o,b.c),Math.min(b.o,b.c)]);
   const values=rawValues.map(transform),avg=values.reduce((a,b)=>a+b,0)/values.length;
   let xx=0,xy=0;for(let i=0;i<values.length;i++){xx+=(values[i]-avg)**2;xy+=(values[i]-avg)*(target[i]-mean);}
   const slope=xy/xx;if(!(slope<0))continue;
   const raw=axis?rawValues.map(v=>axis.y(v)*h):values.map(v=>mean+slope*(v-avg));
   const errs=raw.map((v,i)=>Math.abs(v-target[i])),rms=Math.sqrt(errs.reduce((a,v)=>a+v*v,0)/errs.length);
   if(!Number.isFinite(rms))continue;
   scores.push({start,mode,rms,max:Math.max(...errs)});
  }
 }
 scores.sort((a,b)=>a.rms-b.rms);const best=scores[0];
 if(!best||best.rms>Math.max(1.8,span*.012)||best.max>Math.max(4,span*.035))return null;
 if(scores.some(q=>q.start!==best.start&&q.rms<best.rms+Math.max(2,span*.018)))return null;
 return best;
}
// v1047 — grade dos candles independente da área vazia à direita e de candles ocultos.
function aureaGradeVisivelV1047(points){
 if(points.length<10||points.length>220)return null;
 const sorted=[...points].sort((a,b)=>a.x-b.x),span=sorted[sorted.length-1].x-sorted[0].x;
 const candidates=new Set();
 for(let i=1;i<sorted.length;i++)for(let lag=1;lag<=Math.min(i,8);lag++){
  const d=sorted[i].x-sorted[i-lag].x;
  for(let k=lag;k<=lag+3;k++)if(d/k>=3&&d/k<=40)candidates.add(Math.round(d/k*20)/20);
 }
 const fits=[];
 for(const step0 of candidates){
  if(span/step0>220)continue;
  for(const origin of sorted.slice(0,4)){
   let slots=new Map();
   for(const p of sorted){
    const k=Math.round((p.x-origin.x)/step0),err=Math.abs(p.x-origin.x-k*step0);
    if(err>Math.min(1.5,step0*.23))continue;
    const old=slots.get(k);if(!old||old.err>err)slots.set(k,{...p,k,err});
   }
   const a=[...slots.values()].sort((p,q)=>p.k-q.k);
   if(a.length<10||a.length<sorted.length*.72)continue;
   const size=a[a.length-1].k-a[0].k+1;
   if(size>180||a.length/size<.66)continue;
   const mx=a.reduce((s,p)=>s+p.x,0)/a.length,mk=a.reduce((s,p)=>s+p.k,0)/a.length;
   const step=a.reduce((s,p)=>s+(p.k-mk)*(p.x-mx),0)/a.reduce((s,p)=>s+(p.k-mk)**2,0);
   if(!(step>=3&&step<=40))continue;
   const zero=mx-step*mk,err=Math.sqrt(a.reduce((s,p)=>s+(p.x-zero-step*p.k)**2,0)/a.length);
   if(err>Math.min(1.1,step*.16))continue;
   fits.push({step,points:a.map(p=>({...p,slot:p.k-a[0].k})),size,score:a.length-2*(size-a.length)-err});
  }
 }
 fits.sort((a,b)=>b.score-a.score);const best=fits[0];
 if(!best||fits.some(f=>Math.abs(f.step-best.step)>best.step*.08&&f.score>best.score-2))return null;
 return best;
}
function aureaCasarGradeV1047(bars,grid,g,w,h){
 if(!grid||bars.length<grid.size)return null;
 const pixels=grid.points,axis=aureaCalibrarEixoV1021(g.geometria_preco);
 const anchors=(g.geometria_preco?.tempo||[]).filter(a=>a.x*w>=pixels[0].x-grid.step&&a.x*w<=pixels[pixels.length-1].x+grid.step);
 const span=Math.max(...pixels.map(p=>p.lo))-Math.min(...pixels.map(p=>p.hi));
 if(span<25)return null;
 const target=pixels.flatMap(p=>[p.hi,p.lo,p.bodyTop,p.bodyBottom]),mean=target.reduce((s,v)=>s+v,0)/target.length;
 const scores=[];
 for(let start=0;start<=bars.length-grid.size;start++){
  // Rótulos mensais são evidência de mês, não necessariamente do primeiro pregão.
  if(anchors.some(a=>{
   const at=start+Math.round((a.x*w-pixels[0].x)/grid.step);
   if(a.data.length===7)return !bars.slice(Math.max(0,at-3),at+4).some(b=>b.date.startsWith(a.data));
   return !bars.slice(Math.max(0,at-1),at+2).some(b=>b.date===a.data);
  }))continue;
  const raw=pixels.flatMap(p=>{const b=bars[start+p.slot];return [b.h,b.l,Math.max(b.o,b.c),Math.min(b.o,b.c)];});
  for(const mode of axis?[axis.modo]:["linear","log"]){
   const values=raw.map(mode==="log"?Math.log:x=>x),avg=values.reduce((s,v)=>s+v,0)/values.length;
   let xx=0,xy=0;for(let i=0;i<values.length;i++){xx+=(values[i]-avg)**2;xy+=(values[i]-avg)*(target[i]-mean);}
   const slope=xy/xx;if(!(slope<0))continue;
   const predicted=axis?raw.map(v=>axis.y(v)*h):values.map(v=>mean+slope*(v-avg));
   const errors=predicted.map((v,i)=>Math.abs(v-target[i]));
   const rms=Math.sqrt(errors.reduce((s,v)=>s+v*v,0)/errors.length);
   const validSlots=pixels.filter((p,i)=>Math.max(...errors.slice(i*4,i*4+4))<=Math.max(2.5,span*.022)).map(p=>p.slot);
   const good=validSlots.length;
   if(Number.isFinite(rms))scores.push({start,mode,rms,good,validSlots});
  }
 }
 scores.sort((a,b)=>a.rms-b.rms);const best=scores[0];
 if(!best||best.good<pixels.length*.85||best.rms>Math.max(2.5,span*.022))return null;
 if(scores.some(q=>q.start!==best.start&&q.rms<best.rms+Math.max(1.8,span*.015)))return null;
 return best;
}
function aureaNiveisSegurosV1047(g){
 const axis=aureaCalibrarEixoV1021(g.geometria_preco),r=g.geometria_preco||{y0:0,y1:1};
 // v1048: sem eixo calibrado, usa a escala dos pivôs conferidos (preço do OHLC × altura do pavio).
 const esc=axis?(p=>axis.y(p)):typeof g._escala1049==="function"?g._escala1049:aureaEscalaV1044(g);
 // v1048: suporte/resistência precisa coincidir com um extremo real (OHLC ou pivô), não com a régua do eixo.
 const ref=[...(g.extremos_ohlc||[]),...(g.pivos||[])].map(p=>Number(String(p.preco||"").replace(/^~/,"").replace(",","."))).filter(x=>x>0);
 g.niveis=(g.niveis||[]).flatMap(n=>{
  const price=Number(n.preco),y=esc&&price>0?esc(price):NaN;
  if(ref.length>=2&&["suporte","resistencia"].includes(n.tipo)&&!ref.some(x=>Math.abs(x-price)<=x*.015))return [];
  return Number.isFinite(y)&&y>=(r.y0??0)&&y<=(r.y1??1)?[{...n,y}]:[];
 });
}
// v1049 — quando o recorte é conferido, suporte e resistência saem dos topos/fundos reais do histórico,
// e o veredito avisa se citou preço que não é extremo (ex.: número da régua do eixo).
function aureaNiveisHistoricoV1049(g){
 const bars=g._ohlc1046,ult=bars?.[bars.length-1]?.c,ext=(g.extremos_ohlc||[]).map(p=>({tipo:p.tipo,v:Number(p.preco)})).filter(p=>p.v>0);
 if(!(ult>0)||!ext.length)return;
 const esc=g._escala1049||(()=>{const a=aureaCalibrarEixoV1021(g.geometria_preco);return a?(p=>a.y(p)):aureaEscalaV1044(g);})();
 const zona=(l,cresc)=>{const o=[];for(const v of l.sort((a,b)=>cresc?a-b:b-a)){const u=o[o.length-1];if(u!==undefined&&Math.abs(v-u)<=u*.025){if(cresc?v>u:v<u)o[o.length-1]=v;}else o.push(v);}return o;};
 const res=zona([...new Set(ext.filter(p=>p.tipo==="topo"&&p.v>ult).map(p=>p.v))],true).slice(0,2);
 const sup=zona([...new Set(ext.filter(p=>p.tipo==="fundo"&&p.v<ult).map(p=>p.v))],false).slice(0,2);
 const r=g.geometria_preco||{y0:0,y1:1},atuais=g.niveis||[];
 if(esc)for(const [tipo,lista,rot] of [["resistencia",res,"topo do histórico"],["suporte",sup,"fundo do histórico"]])for(const v of lista){
  if(atuais.some(n=>Math.abs(Number(n.preco)-v)<=v*.01))continue;
  const y=esc(v);if(Number.isFinite(y)&&y>=(r.y0??0)&&y<=(r.y1??1))atuais.push({tipo,preco:v,y,rotulo:rot});
 }
 g.niveis=atuais.slice(0,8);
 const vd=g.veredito;
 if(vd){
  const ok=x=>!(x>0)||ext.some(p=>Math.abs(p.v-x)<=p.v*.015)||Math.abs(ult-x)<=ult*.005;
  if(!ok(vd.gatilho_preco)||!ok(vd.invalidacao_preco)){
   const f=x=>Number(x).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
   vd.aviso="Preço citado não coincide com topo/fundo do histórico. Níveis reais: "+(res.length?"resistência R$ "+res.map(f).join(" e "):"sem resistência acima")+" · "+(sup.length?"suporte R$ "+sup.map(f).join(" e "):"sem suporte abaixo")+".";
   if(!ok(vd.gatilho_preco))vd.gatilho_preco=null;if(!ok(vd.invalidacao_preco))vd.invalidacao_preco=null;
  }
 }
}
function aureaFinalizarRecorteV1047(g){
 const v=g.validacao_ohlc;
 if(v?.historico_disponivel){
  v.recorte_homologado=v.status==="conferido"&&v.imagem_correspondida===true;
  if(!v.recorte_homologado){
   g.extremos_ohlc=[];if(!v.visual_fallback)g.pivos=[];g.indicadores_ohlc=null;g.niveis=[];
   v.status="historico_sem_recorte";v.marcadores_validados=0;
   v.motivo=v.visual_fallback?"Histórico encontrado, mas o desenho do print não casou com ele candle a candle. Topos e fundos marcados pela leitura visual no pavio real (preço aproximado ~); os preços exatos estão no Raio-x e na leitura com histórico.":"Histórico OHLC encontrado e calculado, mas o recorte visível ainda não foi homologado. Nenhuma marcação ou extremo de fora do gráfico foi exibido.";
  }else{
   g.extremos_ohlc=(g.extremos_ohlc||[]).filter(p=>p.data>=v.desde&&p.data<=v.ate);
   const r=g.geometria_preco;
   g.pivos=(g.pivos||[]).filter(p=>p.data>=v.desde&&p.data<=v.ate&&p.ancoragem_visual==="pixel_compativel"&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=r?.x0&&p.x<=r?.x1&&p.y>=r?.y0&&p.y<=r?.y1);
   v.marcadores_validados=g.pivos.length;
   aureaNiveisSegurosV1047(g);
   aureaNiveisHistoricoV1049(g);
  }
 }else aureaNiveisSegurosV1047(g);
 delete g._ohlc1046;delete g._escala1049;
}

// v1049 — casamento por envelope: para cada coluna do painel mede o pavio mais alto e o mais baixo
// e procura quantas barras do histórico cabem no recorte (com ou sem o candle de hoje à direita),
// ajustando preço→altura por mínimos quadrados. Não depende de ler corpos nem o eixo.
function aureaEnvelopeV1049(g,data,w,h,bars){
 const r=g.geometria_preco||{x0:0,y0:0,x1:1,y1:1};
 if(!data||data.length!==w*h*4||!Array.isArray(bars)||bars.length<15)return null;
 const ink=(x,y)=>{const j=(y*w+x)*4;return data[j+3]>200&&Math.max(data[j],data[j+1],data[j+2])<140&&Math.max(data[j],data[j+1],data[j+2])-Math.min(data[j],data[j+1],data[j+2])<35;};
 // Limites sugeridos pela IA são só ponto de partida: o painel real é o maior bloco contínuo de tinta
 // (separa cabeçalho, rótulo do preço no eixo, textos do OBV e do volume).
 // v1052: a área sugerida pela IA pode cortar o topo/fundo; o bloco de candles é achado na imagem inteira.
 let L=1,R=w-2,T=1,B=h-2;void r;
 const bloco=(cont,gap)=>{let melhor=null,ini=-1,soma=0,vazio=0;for(let i=0;i<=cont.length;i++){const v=i<cont.length?cont[i]:0;if(v>0){if(ini<0){ini=i;soma=0;}soma+=v;vazio=0;}else if(ini>=0&&++vazio>gap||i===cont.length&&ini>=0){const fim=i-vazio;if(!melhor||soma>melhor.soma)melhor={ini,fim,soma};ini=-1;vazio=0;}}return melhor;};
 const linhas=[];for(let y=T;y<=B;y++){let c=0;for(let x=L;x<=R;x++)if(ink(x,y))c++;linhas.push(c);}
 const by=bloco(linhas,Math.max(6,Math.round(h*.012)));if(!by)return null;B=T+by.fim;T=T+by.ini;
 const colunas=[];for(let x=L;x<=R;x++){let c=0;for(let y=T;y<=B;y++)if(ink(x,y))c++;colunas.push(c);}
 const bx=bloco(colunas,Math.max(8,Math.round(w*.03)));if(!bx)return null;R=L+bx.fim;L=L+bx.ini;
 if(!(R-L>w*.2&&B-T>h*.12))return null;
 const top=new Array(w).fill(-1),bot=new Array(w).fill(-1);
 for(let x=L;x<=R;x++){
  // Ignora traço horizontal isolado (linha de preço/grade): exige continuidade vertical de 2px.
  for(let y=T;y<B;y++)if(ink(x,y)&&ink(x,y+1)){top[x]=y;break;}
  for(let y=B;y>T;y--)if(ink(x,y)&&ink(x,y-1)){bot[x]=y;break;}
 }
 const cols=[];for(let x=L;x<=R;x++)if(top[x]>=0)cols.push(x);
 if(cols.length<20)return null;
 const env=x=>{let t=Infinity,b=-Infinity;for(let d=-1;d<=1;d++){const k=Math.round(x)+d;if(k>=L&&k<=R&&top[k]>=0){t=Math.min(t,top[k]);b=Math.max(b,bot[k]);}}return Number.isFinite(t)?[t,b]:null;};
 const span=Math.max(...cols.map(x=>bot[x]))-Math.min(...cols.map(x=>top[x]));
 if(span<40)return null;
 const fits=[],c0=cols[0],c1=cols[cols.length-1];
 const maxN=Math.min(bars.length+1,Math.floor((c1-c0)/2.2)+1);
 const ajustar=(xl,xr,n,extra,logs)=>{
  const vis=n-extra,first=bars.length-vis;if(first<0)return [];
  const step=(xr-xl)/(n-1),P=[];let faltam=0;
  for(let k=0;k<vis;k++){const e=env(xl+k*step);if(!e){faltam++;continue;}const b=bars[first+k];P.push([b.h,e[0]],[b.l,e[1]]);}
  if(faltam>vis*.15||P.length<20)return [];
  const out=[];
  for(const log of logs){
   const f=log?Math.log:v=>v;
   const reta=Q=>{let mx=0,my=0;for(const [p,y] of Q){mx+=f(p);my+=y;}mx/=Q.length;my/=Q.length;let sxx=0,sxy=0;for(const [p,y] of Q){sxx+=(f(p)-mx)**2;sxy+=(f(p)-mx)*(y-my);}const b=sxy/sxx;return {a:my-b*mx,b};};
   let {a,b}=reta(P);if(!(b<0))continue;
   // v1052: ajuste robusto — descarta até 12% dos pontos mais distantes (pavio fora do lugar, feriado,
   // provento ajustado em uma das fontes) e refaz a reta com o resto.
   const e0=P.map(([p,y])=>Math.abs(a+b*f(p)-y)),corte=[...e0].sort((x,y)=>x-y)[Math.floor(e0.length*.88)];
   const Q=P.filter((_,k)=>e0[k]<=Math.max(corte,2));if(Q.length>=20){const r2=reta(Q);if(r2.b<0){a=r2.a;b=r2.b;}}
   const errs=P.map(([p,y])=>Math.abs(a+b*f(p)-y)),bons=errs.filter(e=>e<=Math.max(3,span*.02));
   const ord=[...errs].sort((x,y)=>x-y),nucleo=ord.slice(0,Math.ceil(ord.length*.88)),rms=Math.sqrt(nucleo.reduce((s,v)=>s+v*v,0)/nucleo.length);
   out.push({n,extra,first,step,a,b,log,rms,xl,boas:bons.length/errs.length});
  }
  return out;
 };
 // 1ª etapa: pontas aproximadas, todas as quantidades de barras. 2ª: as melhores, com as pontas finas
 // (a ponta pode ser a borda do corpo, não o pavio) e escala linear e logarítmica.
 const etapa1=[];
 for(let n=15;n<=maxN;n++)for(const extra of [0,1])for(const [dl,dr] of [[1,1],[3,3]])etapa1.push(...ajustar(c0+dl,c1-dr,n,extra,[false]));
 etapa1.sort((p,q)=>p.rms-q.rms);
 const cand=[];for(const f of etapa1){if(!cand.some(c=>c.n===f.n&&c.extra===f.extra))cand.push(f);if(cand.length===12)break;}
 for(const c of cand)for(let dl=0;dl<=4;dl++)for(let dr=0;dr<=4;dr++)fits.push(...ajustar(c0+dl,c1-dr,c.n,c.extra,[false,true]));
 fits.sort((p,q)=>p.rms-q.rms);let best=fits[0];
 // v1052: provento ajustado só numa das fontes cria um degrau de preço antes da data-ex.
 // Se a reta única não serve, testa uma reta com um degrau (mesma inclinação, deslocamento antes de um pregão).
 const limite=Math.max(2.2,span*.016);
 if(!best||best.rms>limite||best.boas<.8){
  const seg=[];
  for(const c of cand.slice(0,4))for(const dl of [1,3])for(const dr of [1,3]){
   const xl=c0+dl,xr=c1-dr,vis=c.n-c.extra,first=bars.length-vis;if(first<0)continue;
   const step=(xr-xl)/(c.n-1),P=[];
   for(let k=0;k<vis;k++){const e=env(xl+k*step);if(!e)continue;const b=bars[first+k];P.push([b.h,e[0],k],[b.l,e[1],k]);}
   if(P.length<40)continue;
   for(const log of [false,true]){const f=log?Math.log:v=>v;
    for(let kb=8;kb<vis-8;kb+=3){
     // mínimos quadrados com 3 parâmetros: y = a + b·f(p) + d·[k<kb]
     let S=[0,0,0,0,0,0,0,0,0],T=[0,0,0];
     for(const [p,y,k] of P){const v=[1,f(p),k<kb?1:0];for(let i=0;i<3;i++){T[i]+=v[i]*y;for(let j=0;j<3;j++)S[i*3+j]+=v[i]*v[j];}}
     const det=(m)=>m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6]);
     const D=det(S);if(Math.abs(D)<1e-9)continue;
     const sol=[0,1,2].map(i=>{const m=S.slice();for(let r=0;r<3;r++)m[r*3+i]=T[r];return det(m)/D;});
     const [a,b,dd]=sol;if(!(b<0))continue;
     const errs=P.map(([p,y,k])=>Math.abs(a+b*f(p)+(k<kb?dd:0)-y)),ord=[...errs].sort((x,y)=>x-y),nuc=ord.slice(0,Math.ceil(ord.length*.88));
     const rms=Math.sqrt(nuc.reduce((s,v)=>s+v*v,0)/nuc.length),boas=errs.filter(e=>e<=Math.max(3,span*.02)).length/errs.length;
     seg.push({n:c.n,extra:c.extra,first,step,a,b,log,rms,xl,boas,degrau:{kb:first+kb,d:dd}});
    }
   }
  }
  seg.sort((p,q)=>p.rms-q.rms);
  const sb=seg[0];
  if(!sb||sb.rms>limite||sb.boas<.8)return null;
  if(seg.some(q=>Math.abs(q.n-sb.n)>2&&q.rms<sb.rms*1.35))return null;
  best=sb;
 }
 if(fits.some(q=>Math.abs(q.n-best.n)>2&&q.rms<best.rms*1.35))return null;
 const f=best.log?Math.log:v=>v;
 // Com degrau, a escala de preço→altura vale para o trecho depois do degrau (o mais recente, onde estão os níveis atuais).
 return {...best,y:p=>(best.a+best.b*f(p))/h,yi:(p,i)=>(best.a+best.b*f(p)+(best.degrau&&i<best.degrau.kb?best.degrau.d:0))/h,x:i=>(best.xl+(i-best.first)*best.step)/w,env,top,bot};
}
function aureaMarcarHistoricoV1046(g,data,w,h){
 const bars=g._ohlc1046;
 let pixels=aureaLerCandlesV1046(g,data,w,h),match=aureaCorresponderCandlesV1046(bars,pixels,g,w,h);
 let size=pixels.length,bySlot=new Map(pixels.map((p,i)=>[i,p]));
 if(!match){
  const grid=aureaGradeVisivelV1047(aureaLerCandlesV1046(g,data,w,h,true));
  match=aureaCasarGradeV1047(bars,grid,g,w,h);
  if(match){pixels=grid.points;size=grid.size;const verified=new Set(match.validSlots);bySlot=new Map(pixels.filter(p=>verified.has(p.slot)).map(p=>[p.slot,p]));}
 }
 if(!match){
  const ev=aureaEnvelopeV1049(g,data,w,h,bars);
  if(!ev){g.validacao_ohlc.motivo="Histórico e pivôs disponíveis; sequência visual insuficiente, divergente ou ambígua. Nenhum marcador confirmado foi desenhado.";return;}
  const vis=ev.n-ev.extra,slice=bars.slice(ev.first,ev.first+vis),pv=aureaPivosIndependentesV1046(slice);
  g.extremos_ohlc=pv.map(({i,...p})=>p);
  if(g.validacao_ohlc.tf==="1D"){
   const rec={referencia_ohlc:{tf:"1d",desde:slice[0].date,ate:slice[slice.length-1].date},pivos:g.extremos_ohlc};
   g.extremos_ohlc=aureaConferePivosV1012(rec,bars);
   g.indicadores_ohlc=aureaIndicadoresHistoricosV1021({...rec,extremos_ohlc:g.extremos_ohlc},bars);
  }
  g.pivos=pv.flatMap(({i,...p})=>{
   const x=ev.x(ev.first+i),e=ev.env(x*w);if(!e)return [];
   const yPx=p.tipo==="topo"?e[0]:e[1],yFit=ev.yi(Number(p.preco),ev.first+i)*h;
   if(Math.abs(yPx-yFit)>Math.max(4,h*.006))return [];
   return [{...p,...g.extremos_ohlc.find(q=>q.data===p.data&&q.tipo===p.tipo),x,y:yPx/h,ancoragem_visual:"pixel_compativel"}];
  });
  // Escala do próprio ajuste, para desenhar níveis mesmo sem eixo legível.
  g._escala1049=ev.y;
  g.validacao_ohlc={...g.validacao_ohlc,status:"conferido",desde:slice[0].date,ate:slice[slice.length-1].date,imagem_correspondida:g.pivos.length>=2,marcadores_validados:g.pivos.length,motivo:"Recorte identificado pelo contorno dos pavios contra "+vis+" pregões do histórico"+(ev.extra?" (o candle de hoje ainda aberto ficou de fora)":"")+"; topos e fundos com preço do histórico."};
  return;
 }
 const slice=bars.slice(match.start,match.start+size),pivos=aureaPivosIndependentesV1046(slice);
 g.extremos_ohlc=pivos.map(({i,...p})=>p);
 if(g.validacao_ohlc.tf==="1D"){
  const rec={referencia_ohlc:{tf:"1d",desde:slice[0].date,ate:slice[slice.length-1].date},pivos:g.extremos_ohlc};
  g.extremos_ohlc=aureaConferePivosV1012(rec,bars);
  g.indicadores_ohlc=aureaIndicadoresHistoricosV1021({...rec,extremos_ohlc:g.extremos_ohlc},bars);
 }
 const axis=aureaCalibrarEixoV1021(g.geometria_preco);
 g.pivos=pivos.flatMap(({i,...p})=>{
  const px=bySlot.get(i);if(!px)return [];
  const y=(p.tipo==="topo"?px.hi:px.lo)/h;
  if(axis&&Math.abs(axis.y(Number(p.preco))-y)*h>3)return [];
  return [{...p,...g.extremos_ohlc.find(q=>q.data===p.data&&q.tipo===p.tipo),x:px.x/w,y,ancoragem_visual:"pixel_compativel"}];
 });
 g.validacao_ohlc={...g.validacao_ohlc,status:"conferido",desde:slice[0].date,ate:slice[slice.length-1].date,imagem_correspondida:true,marcadores_validados:g.pivos.length,motivo:"Recorte identificado pela sequência de corpos e pavios. Preços da série indicada; sem eixo legível, a escala nominal do print não foi certificada."};
}

// Cruza as marcas de tempo do print com as barras reais do histórico HP.
async function aureaHistoricoTerminal(g,signal){
 const id=g.identificacao_visual,terminal=window.TRM;
 if(!terminal?.trCandles||id?.market!=="BR"||!/^[A-Z]{4}\d{1,2}$/.test(id.ticker)||
    !["cabecalho","marca_dagua","ambos"].includes(id.origem))return false;
 const mensal=/^(1M|mensal|1 mês)$/i.test(id.periodo)&&id.periodo!=="1m";
 if(!mensal&&!/^(1d|d|diário|diario)$/i.test(id.periodo))return false;
 const geom=g.geometria_preco,axis=aureaCalibrarEixoV1021(geom);
 const key="cd|"+id.ticker+"|1d",snapshot=()=>terminal.TR?.dados?.[key]?.v;
 if(!snapshot()?.candles?.length){
  let abort;
  try{
   if(signal.aborted)return false;
   await Promise.race([terminal.trCandles(id.ticker,"1d"),new Promise(resolve=>{
    abort=resolve;signal.addEventListener("abort",resolve,{once:true});
   })]);
  }finally{if(abort)signal.removeEventListener("abort",abort);}
 }
 const payload=snapshot(),rows=payload?.candles;
 if(signal.aborted||!Array.isArray(rows)||rows.length<5)return false;
 const today=new Date().toISOString().slice(0,10),bars=[];
 let previous="";
 for(const row of rows){
  if(!Array.isArray(row))return false;
  const [ts,o,h,l,c,v]=row;
  if(![ts,o,h,l,c].every(Number.isFinite)||ts<=0||ts>1e11||l<=0||l>Math.min(o,c)||h<Math.max(o,c))return false;
  const date=new Date(ts*1000).toISOString().slice(0,10);
  if(date<=previous)return false;
  previous=date;
  if(date>=today)continue;
  // v1052: feriado que o Yahoo devolve como barra parada (sem volume) não existe no gráfico da corretora.
  if(!mensal&&(!v||v<=0)&&h===l)continue;
  const bucket=mensal?date.slice(0,7):date;
  if(mensal&&bucket===today.slice(0,7))continue;
  const last=bars[bars.length-1];
  if(last?.date===bucket){last.h=Math.max(last.h,h);last.l=Math.min(last.l,l);last.c=c;last.v=Number.isFinite(last.v)&&Number.isFinite(v)?last.v+v:null;}
  else bars.push({date:bucket,t:ts*1000,o,h,l,c,v:Number.isFinite(v)?v:null});
 }
 // A primeira agregação pode começar no meio do mês.
 if(mensal)bars.shift();
 if(!aureaRegistrarHistoricoV1046(g,bars,"Terminal HP"+(payload.fonte?" · "+payload.fonte:""),mensal?"1M":"1D",id.ticker))return false;
 if(!axis||!Array.isArray(geom?.tempo)||bars.length<5)return false;
 const anchors=geom.tempo.map(a=>({x:a.x,i:bars.findIndex(b=>mensal?b.date===a.data.slice(0,7):b.date.startsWith(a.data))})).filter(a=>a.i>=0).sort((a,b)=>a.x-b.x);
 if(anchors.length<2)return false;
 const first=anchors[0],last=anchors[anchors.length-1],step=(last.x-first.x)/(last.i-first.i);
 if(!(step>0)||last.i-first.i<4||last.x-first.x<.12||anchors.some((a,j)=>j&&a.i<=anchors[j-1].i||Math.abs(first.x+(a.i-first.i)*step-a.x)>step*.48))return false;
 const pontos=[];
 for(let i=first.i+2;i<=last.i-2;i++){
  const bar=bars[i],x=first.x+(i-first.i)*step;
  for(const tipo of ["topo","fundo"]){
   const top=tipo==="topo",field=top?"h":"l",price=bar[field],y=axis.y(price);
   if(y<=geom.y0||y>=geom.y1)continue;
   const neighbors=[bars[i-2],bars[i-1],bars[i+1],bars[i+2]];
   if(!neighbors.every(b=>top?price>b.h:price<b.l))continue;
   const swing=side=>top?price-Math.min(...side.map(b=>b.l)):Math.max(...side.map(b=>b.h))-price;
   const prominence=Math.min(swing(neighbors.slice(0,2)),swing(neighbors.slice(2)))/price;
   pontos.push({tipo,x,y,data:bar.date,preco:String(price),estado:"potencial",validacao:"extremo_ohlc",verificacao:"Pavio extremo entre duas barras fechadas de cada lado.",prominence,passo_x:step});
  }
 }
 const selected=[];
 for(const p of pontos.sort((a,b)=>b.prominence-a.prominence)){
  if(!selected.some(q=>q.tipo===p.tipo&&Math.abs(q.x-p.x)<Math.max(step*3,.035)))selected.push(p);
  if(selected.length===12)break;
 }
 g.pivos=selected.sort((a,b)=>a.x-b.x);
 g.extremos_ohlc=aureaPivosIndependentesV1046(bars.slice(first.i,last.i+1)).map(({i,...p})=>p);
 // Manter a série privada até a imagem ser conferida; as âncoras isoladas não homologam todo o recorte.
 g.validacao_ohlc={status:"conferido",historico_disponivel:true,pivos_calculados:true,imagem_correspondida:false,marcadores_validados:0,ticker:id.ticker,tf:mensal?"1M":"1D",source:"Terminal HP"+(payload.fonte?" · "+payload.fonte:""),desde:bars[first.i].date,ate:bars[last.i].date,motivo:"Extremos calculados no histórico do Terminal entre as datas identificadas no eixo. A posição de cada marcador é conferida no pavio da imagem."};
 return true;
}

async function aureaValidarHistoricoV1012(resposta,pergunta,signal){
  const graficos=Array.isArray(resposta.graficos)?resposta.graficos:[resposta],cache=new Map();
  const feed=window.DiarioFeedContrato,auditoria=window.DiarioHistoricoQualidade;
  // IBOV é permitido pelo endpoint de candles, mas não pelo ticker genérico de ações.
  const contrato=feed?{...feed,ticker:(t,m)=>m==='BR'&&t==='IBOV'?'IBOV':feed.ticker(t,m)}:null;
  const limite=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
  const explicit=String(pergunta||"").toUpperCase();
  await Promise.all(graficos.map(async g=>{
    if(!Array.isArray(g.pivos))g.pivos=[];
    const ident=g.identificacao_visual;
    const conflito1046=ident?.ticker&&(explicit.match(/\b[A-Z]{4}\d{1,2}\b/g)||[]).some(t=>t!==ident.ticker);
    if(!conflito1046){
      const terminalLimite=AbortSignal.any([limite,AbortSignal.timeout(7500)]);
      try{if(await aureaHistoricoTerminal(g,terminalLimite)||g._ohlc1046)return;}catch{}
    }
    if(!conflito1046&&!limite.aborted&&ident?.market==="BR"&&/^[A-Z]{4}\d{1,2}$/.test(ident.ticker)&&/^(1d|d|diário|diario)$/i.test(ident.periodo)&&["cabecalho","marca_dagua","ambos"].includes(ident.origem)&&contrato&&auditoria&&contrato.ticker(ident.ticker,"BR")===ident.ticker){
      const key="v1046|"+ident.ticker;
      if(!cache.has(key))cache.set(key,(async()=>{
        const url="https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/tecnico-candles?"+new URLSearchParams({market:"BR",ticker:ident.ticker,tf:"1d"});
        const r=await fetch(url,{signal:limite,cache:"force-cache",credentials:"omit",redirect:"error"});
        if(!r.ok)throw Error("HTTP "+r.status);
        const payload=await r.json(),q=auditoria.audit(payload,{ticker:ident.ticker,market:"BR",tf:"1d",contract:contrato});
        const parsed=contrato.series(payload.candles,{tf:"1d"});
        if(!q.valid||!parsed.valid)throw Error("Série não homologada");
        const today=new Date().toISOString().slice(0,10);
        return {source:q.source,bars:parsed.candles.map(c=>({...c,date:new Date(c.t).toISOString().slice(0,10)})).filter(c=>c.date<today)};
      })());
      try{const h=await cache.get(key);if(!limite.aborted&&aureaRegistrarHistoricoV1046(g,h.bars,"Cloudflare · "+h.source,"1D",ident.ticker))return;}catch{}
    }
    if(conflito1046){g.pivos=aureaConferePivosV1012(g,null);g.validacao_ohlc={status:"visual",motivo:"Ativo indicado na pergunta diverge da identificação visual; histórico não consultado."};return;}
    if(!g.pivos.length&&!g.referencia_ohlc){g.validacao_ohlc={status:"visual",motivo:limite.aborted?"Tempo limite da consulta histórica atingido.":"Histórico não disponível ou identificação insuficiente."};return;}
    const m=g.referencia_ohlc||{},tk=m.ticker,market=m.market,tf=m.tf;
    const base={status:"visual",motivo:"Sem identificação compatível, recorte exato ou escala nominal legível; nenhuma confirmação histórica."};
    const id=g.identificacao_visual,periodo=String(id?.periodo||"").toLowerCase().trim();
    const tfVisivel=/^(1d|d|diário|diario)$/.test(periodo)?"1d":/^(1h|60m|60 min)$/.test(periodo)?"1h":/^(15m|15 min)$/.test(periodo)?"15m":null;
    const idVisivel=id?.ticker===tk&&id?.market===market&&tfVisivel===tf&&["marca_dagua","cabecalho","ambos"].includes(id?.origem);
    const conflito=(explicit.match(/\b(?:[A-Z]{4}\d{1,2}|IBOV)\b/g)||[]).some(t=>t!==tk);
    g.pivos=aureaConferePivosV1012(g,null);g.validacao_ohlc=base;
    const desde=aureaDataPivoV1012(m.desde,tf),ate=aureaDataPivoV1012(m.ate,tf);
    if(!contrato||!auditoria||typeof tk!=="string"||!/^[A-Z0-9.]{2,12}$/.test(tk)||contrato.ticker(tk,market)!==tk||!["1d","1h","15m"].includes(tf)||m.base!=="nominal"||desde===null||ate===null||desde>=ate||ate>Date.now()||(!explicit.match(new RegExp("(?:^|[^A-Z0-9.])"+tk.replace(/\./g,"\\.")+"(?:$|[^A-Z0-9.])"))&&(!idVisivel||conflito)))return;
    if(market==="BR"&&tk!=="IBOV"&&!/^[A-Z]{4}\d{1,2}$/.test(tk)||market==="CRYPTO"&&!/^[A-Z0-9]+USDT$/.test(tk))return;
    if(!idVisivel&&!g.pivos.some(p=>aureaDataPivoV1012(p.data,tf)!==null&&aureaPrecoPivoV1012(p.preco)))return;
    const key=market+"|"+tk+"|"+tf;
    if(!cache.has(key))cache.set(key,(async()=>{
      const url="https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/tecnico-candles?"+new URLSearchParams({market,ticker:tk,tf});
      const r=await fetch(url,{signal:limite,cache:"force-cache",credentials:"omit",redirect:"error"});
      if(!r.ok)throw Error("Histórico indisponível");
      const payload=await r.json(),q=auditoria.audit(payload,{ticker:tk,market,tf,contract:contrato});
      if(!q.valid)throw Error("Histórico não homologado");
      const parsed=contrato.series(payload.candles,{tf});
      if(!parsed.valid)throw Error("Série inválida");
      return {candles:parsed.candles,source:q.source,as_of:payload.as_of};
    })());
    try{
      const h=await cache.get(key);
      if(limite.aborted)return;
      g.pivos=aureaConferePivosV1012(g,h.candles).map((p,i)=>({...p,estado_visual:g.pivos[i].estado_visual}));
      g.extremos_ohlc=aureaExtremosHistoricosV1021(g,h.candles);
      g.indicadores_ohlc=aureaIndicadoresHistoricosV1021(g,h.candles);
      g.validacao_ohlc={status:"conferido",ticker:tk,market,tf,desde:m.desde,ate:m.ate,source:h.source,as_of:h.as_of,motivo:"Conferência do preço/data e da estrutura na série nominal. Identificação do gráfico e coordenadas continuam estimativas visuais."};
    }catch{g.validacao_ohlc={status:"visual",motivo:"Histórico indisponível ou não homologado. A análise visual foi preservada."};}
  }));
  return resposta;
}
// fim v1012

// v1013 — Rodadas explícitas, não agentes independentes. Nenhuma chamada em segundo plano.
const AUREA_LENTES_V1013={livermore:"Livermore · Técnico",graham:"Graham · Fundamentalista",munger:"Munger · Crítico de teses",markowitz:"Markowitz · Carteira",schwartz:"Schwartz · Macro e agenda",dalio:"Dalio · Geopolítica e dívida",helmer:"Helmer · Estratégia",dow:"Dow · Estudos"};
function aureaRodadaVisualV1013(r){
  const visoes=Array.isArray(r.visoes)?r.visoes:[];
  return {resumo:String(r.resumo||"Leitura visual inicial").slice(0,1500),pareceres:Object.entries(AUREA_LENTES_V1013).map(([id,escola])=>{
    const v=visoes.find(x=>String(x.escola||"").toLowerCase().startsWith(id)),argumento=String(v?.argumento||"Parecer específico indisponível").slice(0,900);
    const lacuna=!v||/^(Sem fundamentos|Parecer específico não fornecido|Parecer específico indisponível)/i.test(argumento);
    return {id,escola,status:lacuna?"lacuna":"parecer",argumento,base:lacuna?"Dados específicos insuficientes":"Parecer visual da IA; não equivale a evidência independente"};
  })};
}
async function aureaDebateCallV1013(dados,signal,titular){
  if(!SESS)throw Error("Entre na sua conta para consultar o Conselho.");
  await tok();
  if(signal.aborted||syncOwner()!==titular)throw Error("Consulta cancelada.");
  const payload=dados&&typeof dados==="object"&&!dados.modo?{...dados,modo:window.DiarioAureaUI?.modoConselho?.()||"objetivo"}:dados;
  const r=await fetch("https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-debate",{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+SESS.at},body:JSON.stringify(payload)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.resultado)throw Error(j.erro||"Rodada do Conselho indisponível.");
  return j;
}
async function aureaDeliberarV1013(resposta,pergunta,contexto,livros,signal,titular,gradeOpcoes=null){
  const rf=aureaRendaFixaTemaV1016(pergunta)?aureaRendaFixaLocalV1016(pergunta):null;
  const dados={pergunta:String(pergunta).slice(0,6000),contexto_publico:String(contexto||"").slice(0,5000),biblioteca:livros,...(rf?{simulacao_rf:rf}:{}),...(gradeOpcoes?{grade_opcoes:gradeOpcoes}:{})};
  let rodada,modeloInicial;
  if(resposta){rodada=aureaRodadaVisualV1013(resposta);modeloInicial=resposta.modelo||"";}
  else{
    const j=await aureaDebateCallV1013({...dados,fase:"pareceres"},AbortSignal.any([signal,AbortSignal.timeout(38000)]),titular);
    rodada=j.resultado;modeloInicial=j.modelo||"";
    resposta={titulo:"Parecer inicial do Conselho",resumo:rodada.resumo,visoes:rodada.pareceres.filter(p=>p.status!=="lacuna").map(p=>({escola:p.escola,argumento:p.argumento+" — Base: "+p.base})),modelo:modeloInicial,fundamentos_v1014:j.fundamentos_v1014||[],commodities_v1015:j.commodities_v1015||[],renda_fixa_v1016:j.renda_fixa_v1016||null};
  }
  if(signal.aborted||syncOwner()!==titular)return resposta;
  const visual=resposta.tipo_imagem?JSON.stringify({estrutura:resposta.estrutura,validacao_ohlc:resposta.validacao_ohlc,pivos:resposta.pivos,extremos_ohlc:resposta.extremos_ohlc,indicadores_ohlc:resposta.indicadores_ohlc,graficos:resposta.graficos,fatos:resposta.fatos,comparacao:resposta.comparacao}).slice(0,7000):"";
  try{
    const j=await aureaDebateCallV1013({...dados,fase:"debate",rodada,relatorio_visual:visual},AbortSignal.any([signal,AbortSignal.timeout(38000)]),titular);
    return {...resposta,renda_fixa_v1016:j.renda_fixa_v1016||resposta.renda_fixa_v1016,commodities_v1015:j.commodities_v1015?.length?j.commodities_v1015:resposta.commodities_v1015,debate:{...j.resultado,modelo_inicial:modeloInicial,modelo_sintese:j.modelo||"",status:"concluido"}};
  }catch{
    return {...resposta,debate:{status:"parcial",motivo:"A segunda rodada não foi concluída. Os pareceres iniciais foram preservados; não há síntese de debate."}};
  }
}
// fim v1013

async function aureaImagemCall(pergunta, imagem, signal, titular, livros=[],perguntaOriginal=pergunta,debate=false,gradeOpcoes=null) {
  const imagens=Array.isArray(imagem)?imagem:[imagem];
  if(!imagens.length||imagens.length>3)throw new Error("Anexe de 1 a 3 gráficos.");
  const payload=imagens.map(x=>({mime:"image/jpeg",data:x.b64}));
  if (!SESS) throw new Error("Entre na sua conta para analisar imagens.");
  await tok();
  if (signal.aborted || syncOwner() !== titular) throw new Error("Consulta cancelada.");
  const r = await fetch("https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-imagem",{
    method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+SESS.at},
    signal,body:JSON.stringify({pergunta:pergunta.slice(0,6000),...(payload.length===1?{imagem:payload[0]}:{imagens:payload}),biblioteca:livros,pergunta_original:String(perguntaOriginal||pergunta).slice(0,6000),debate:debate===true,...(gradeOpcoes?{grade_opcoes:gradeOpcoes}:{})})
  });
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.resposta){
    const d=Array.isArray(j.diagnostico)?j.diagnostico.filter(x=>typeof x==="string"):[];
    const reasons=[...new Set(d.slice(0,6).map(x=>{
      const p=/^Gemini\b/.test(x)?"Gemini":/^Mistral\b/.test(x)?"Mistral":/^Gemma 4\b/.test(x)?"Gemma 4":null;
      const m=x.match(/HTTP ([45]\d\d)/);
      const reason=m?(m[1]==="429"?"limite do provedor":"HTTP "+m[1]):/tempo excedido/.test(x)?"tempo de resposta":/truncada/.test(x)?"resposta incompleta":/resposta incompatível/.test(x)?"formato inválido":/não configurado/.test(x)?"não configurado":/indisponível|falha de conexão/.test(x)?"indisponível":null;
      return p&&reason?p+": "+reason:null;
    }).filter(Boolean))];
    throw new Error((j.erro||"A leitura de imagem está temporariamente indisponível. Tente novamente.")+(reasons.length?" Motivo: "+reasons.join(", ")+".":""));
  }
  const resposta=await aureaValidarHistoricoV1012({...j.resposta,modelo:j.modelo||""},perguntaOriginal,signal);
  return await aureaValidarImagemV1021(resposta,imagens,signal);
}
/* v1767: a ficha do app (base única) de cada ativo da pergunta: texto para a IA, números para o servidor e a comparação
 * com o último relatório guardado no aparelho (DiarioAureaFicha). Sem o módulo, tudo segue como antes. */
async function aureaFichasV1767(tickers,q,signal){
  const AF=window.DiarioAureaFicha,vazio={fotos:[],cmp:{},texto:"",servidor:[],pede:false};
  if(!AF)return vazio;
  const tks=[...new Set((tickers||[]).map(x=>String(x||"").toUpperCase()).filter(Boolean))].slice(0,3);
  if(!tks.length)return {...vazio,pede:AF.pedeComparacao(q)};
  const fotos=(await Promise.all(tks.map(tk=>AF.foto(tk,{timeoutMs:9000}).catch(()=>null)))).filter(Boolean);
  if(signal?.aborted)return vazio;
  const dono=syncOwner(),cmp={};
  for(const f of fotos){const ant=AF.ultimo(f.ticker,dono);if(ant)cmp[f.ticker]=AF.comparar(ant,f);}
  const pede=AF.pedeComparacao(q);
  /* v1773: sem relatório guardado neste aparelho, a comparação sai do trimestre anterior, do mesmo trimestre do ano passado e do preço de antes. */
  if(pede&&AF.historico)await Promise.all(fotos.filter(f=>!cmp[f.ticker]&&f.mercado!=="US").map(async f=>{const h=await AF.historico(f.ticker,{timeoutMs:6000}).catch(()=>null);const c=AF.compararBase(h,f);if(c)cmp[f.ticker]=c;}));
  if(signal?.aborted)return vazio;
  const semAnterior=pede?fotos.filter(f=>!cmp[f.ticker]).map(f=>"[SEM RELATÓRIO ANTERIOR NESTE APARELHO · "+f.ticker+"] Não responda \"inconclusivo\" por falta de relatório: faça a análise completa com a ficha de hoje e diga em uma linha que a partir desta resposta passa a haver relatório guardado para comparar.").join("\n"):"";
  return {fotos,cmp,pede,servidor:fotos.map(f=>AF.servidor(f)).filter(Boolean),texto:[fotos.map(f=>AF.texto(f,cmp[f.ticker])).join("\n\n"),semAnterior].filter(Boolean).join("\n"),
    /* v1769: para o Graham, que já recebe os números no perfil (ficha_app): só preço, preço justo, documentos e o que mudou. */
    curto:[fotos.map(f=>AF.texto(f,cmp[f.ticker],{curto:true})).join("\n\n"),semAnterior].filter(Boolean).join("\n")};
}
function aureaFinalizarV1767(resposta,F,por){
  const AF=window.DiarioAureaFicha;
  if(!AF||!resposta||typeof resposta!=="object"||!F?.fotos?.length)return resposta;
  resposta.ficha_v1767=F.fotos.map(f=>({ticker:f.ticker,empresa:f.empresa,setor:f.setor,moeda:f.moeda,preco:f.preco,precoFonte:f.precoFonte,balanco:f.balanco,nota:f.nota,precoJusto:f.precoJusto,itens:f.itens,amostra:f.amostra,documentos:f.documentos,colhido:f.colhido}));
  resposta.mudancas_v1767=F.fotos.map(f=>({ticker:f.ticker,moeda:f.moeda,cmp:F.cmp[f.ticker]||null,pedida:!!F.pede})).filter(x=>x.cmp||x.pedida);
  for(const f of F.fotos)AF.guardar(f,resposta,por,syncOwner());
  return resposta;
}
// v1014 — reutiliza valuationBR existente sem alterar fórmula ou score.
// v1767: com a ficha do app, o quadro usa os números e o preço justo dela (mesmo preço, mesmo Bazin, mesmo setor).
function aureaCalcularGrahamV1014(perfis,fotos=[]){
  const median=a=>{const v=a.filter(Number.isFinite).sort((a,b)=>a-b);return v.length>=3?(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2:null;};
  return perfis.slice(0,3).map(p0=>{
    /* v1767: servidor antigo (sem a ficha) → troca aqui os números do quadro pelos da ficha do app. */
    const f0=p0?.market==="BR"&&!p0.fonte_app_v1767?(fotos||[]).find(f=>f?.ticker===String(p0.ticker||"").toUpperCase()):null,ind0=f0?window.DiarioAureaFicha?.servidor?.(f0)?.indicadores:null;
    const p=ind0?{...p0,metricas:{...p0.metricas,...ind0},dados:(p0.dados||[]).filter(d=>!Object.hasOwn(ind0,d.id)).concat(Object.entries(ind0).map(([id,valor])=>({id,valor,data:f0.balanco||null,fonte:"Ficha do app",aplicavel:true,utilizavel:true}))),defasado:false}:p0;
    const comparacao={};
    for(const k of Object.keys(p.metricas||{})){
      const a=(p.pares||[]).map(x=>x.metricas?.[k]).filter(Number.isFinite);
      const m=median(a);if(m!==null)comparacao[k]={mediana:m,n:a.length};
    }
    // v1652: preço do snapshot trocado pelo preço único (DiarioDados.px) e P/L, P/VP e DY refeitos por ele antes do Graham/Bazin.
    const input=(()=>{const i0=p.valuationInput||{},D=window.DiarioDados,tk=String(p.ticker||p.tk||i0.ticker||"").toUpperCase();try{if(p.market!=="BR"||!tk||!D?.px||!(Number(i0.preco_referencia)>0))return i0;const px=D.px(tk,"BR",i0.preco_referencia);if(!(px>0)||px===Number(i0.preco_referencia))return i0;const c={...i0};D.reprecificar?.(c,px);c.preco_referencia=px;return c;}catch{return i0;}})(),api=window.DiarioScreenersInteligencia;
    let valuation=null;
    const ficha1767=p.market==="BR"?(fotos||[]).find(f=>f?.ticker===String(p.ticker||"").toUpperCase())||null:null;
    if(ficha1767?.precoJusto){
      const pj=ficha1767.precoJusto,mg=v=>Number.isFinite(v)&&v>0&&ficha1767.preco>0?(v-ficha1767.preco)/v*100:null;
      const methods=[["graham",pj.graham],["bazin",pj.bazin],["gordon",pj.gordon],["pvp_justificado",pj.pvpJustificado]].flatMap(([id,v])=>Number.isFinite(v)&&v>0?[{id,valor:v,margem:mg(v),inferido:false,...(id==="bazin"&&Number.isFinite(pj.yieldBazin)?{yield:pj.yieldBazin}:{}),...(id==="gordon"&&Number.isFinite(pj.ke)?{ke:pj.ke}:{})}]:[]);
      valuation={preco:ficha1767.preco,methods,justo:pj.justo,margemJusto:pj.margem,metodo:pj.metodo,fonte1767:true,nota:"Mesmo preço justo da ficha e dos Rankings (motor único do app). Não é preço-alvo."};
    }
    else if(p.market==="BR"&&!["banco","seguradora","imobiliario","financeiro_indefinido","software","tecnologia","semicondutores","fii"].includes(p.modelo?.tipo)&&!p.defasado&&p.referencia_indicadores&&Number.isFinite(input.preco_referencia)&&input.preco_referencia>0&&api?.valuationBR){
      const r=api.valuationBR(input);
      const methods=["graham","bazin"].flatMap(id=>Number.isFinite(r.methods?.[id])?[{id,valor:r.methods[id],margem:r.margins[id],inferido:!!r.estimados?.[id],...(id==="bazin"&&r.config?.yieldBazin?{yield:Math.round(r.config.yieldBazin*10000)/100}:{})}]:[]);
      if(methods.length)valuation={preco:input.preco_referencia,methods,nota:"Triagem matemática exploratória; insumos do snapshot não são certificação documental. Não é preço-alvo."};
    }
    const m=p.metricas||{},relative=[],derived=[];
    const positive=k=>Number.isFinite(m[k])&&m[k]>0;
    const allowed=p.modelo?.tipo==="imobiliario"?["price_ffo","price_affo"]:["banco","seguradora","financeiro_indefinido"].includes(p.modelo?.tipo)?["pvp","pl","forward_pe"]:["forward_pe","ev_fcf","peg_ratio","price_sales"];
    if(p.market==="US"&&!p.defasado){
      for(const k of allowed){const c=comparacao[k];if(positive(k)&&c?.n>=3&&c.mediana>0)relative.push({id:k,valor:m[k],mediana:c.mediana,n:c.n,diferenca_pct:(m[k]/c.mediana-1)*100});}
      if(!["banco","seguradora","imobiliario","financeiro_indefinido"].includes(p.modelo?.tipo)){
        if(positive("ev_fcf"))derived.push({id:"fcf_ev",valor:100/m.ev_fcf,formula:"100 ÷ EV/FCF; rendimento sobre EV, não sobre capital próprio"});
        if(positive("forward_pe"))derived.push({id:"earnings_yield_forward",valor:100/m.forward_pe,formula:"100 ÷ Forward P/E; rendimento de lucro projetado"});
        if(Number.isFinite(m.fcf_yield))derived.push({id:"fcf_equity_yield",valor:m.fcf_yield,formula:"FCF yield informado pelo provedor"});
      }
    }
    if(p.classe==="FII"&&!p.defasado&&positive("pvp")){
      derived.push({id:"desconto_vp",valor:(1-m.pvp)*100,formula:"Desconto patrimonial (1 − P/VP) × 100; negativo indica ágio, não margem intrínseca"});
      if(positive("preco_referencia"))derived.push({id:"vp_implicito",valor:m.preco_referencia/m.pvp,formula:"VP por cota implícito (preço ÷ P/VP); BRL, não preço justo"});
      for(const k of ["pvp","dividend_yield","ffo_yield"]){const c=comparacao[k];if(positive(k)&&c?.n>=3&&c.mediana>0)relative.push({id:k,valor:m[k],mediana:c.mediana,n:c.n,diferenca_pct:(m[k]/c.mediana-1)*100});}
    }
    if(ficha1767)for(const [k,a] of Object.entries(window.DiarioAureaFicha?.servidor?.(ficha1767)?.amostra||{}))comparacao[k]=a; // v1767: mesma amostra da ficha
    return {...p,comparacao,valuation,relative,derived,...(ficha1767?{ficha_v1767:ficha1767,setor:ficha1767.setor||p.setor}:{})};
  });
}

// v1435: os conselheiros pesquisam na internet (fontes gratuitas) quando a pergunta depende de fato recente.
function aureaPrecisaWebV1435(q,rota){
  if(rota?.semWeb===true)return false;
  if((rota?.tickers||[]).length)return true;
  return /\b(not[ií]cias?|news|hoje|agora|ontem|nesta\s+semana|recente\w*|[uú]ltim[ao]s?\s+(dias|semanas|not[ií]cias)|caiu|cai|subiu|sobe|disparou|despencou|balan[cç]o|resultado|trimestr\w*|guidance|consenso|surpresa|capex|valuation|fluxo\s+de\s+caixa|fcf|infraestrutura|transmiss\w*|investig\w*|fato\s+relevante|aquisi[cç][aã]o|fus[aã]o|dividendos?|jcp|recompra|copom|selic|fed|fomc|payroll|ipca|cpi|infla\w*|juros|treasury|d[oó]lar|dxy|petr[oó]leo|guerra|elei[cç]\w*|governo|tarifa\w*|china|ibovespa|ibov|nasdaq|win|wdo|di\b|meta)\b/i.test(String(q||""));
}
async function aureaWebV1435(rota,q,tk,signal){
  const vazio={texto:"",total:0,fontes:[]},G=window.DiarioInteligenciaGlobal;
  if(!G)return vazio;
  try{if(typeof G.contextoWebParaAgente==="function"){const r=await G.contextoWebParaAgente(rota?.id||"aurea",q,{ativo:tk||null,timeoutMs:9000,signal});if(r)return r;}}catch{}
  try{const t=typeof G.obterResumoFrescoParaAgente==="function"?G.obterResumoFrescoParaAgente(rota?.id||"aurea",tk||null,4):"";return {...vazio,texto:t||""};}catch{return vazio;}
}
/* v1531 — Livermore como especialista técnico INDEPENDENTE e auditoria técnica exclusiva.
 * Livermore (com ticker): candles do dossiê (uma busca, compartilhada) → motor DiarioAnalistaMotor (candidatas por método) →
 * POST /v1/analista-grafico (prompt técnico, sem macro, sem notícias, sem histórico do chat, números conferidos no worker).
 * Sem sessão, sem IA ou limite diário: leitura determinística do motor, rotulada "sem IA". Nunca cai no prompt do economista. */
function aureaTickerBrV1531(rota,q){return (rota?.tickers||aureaRota(q).tickers||[]).find(x=>/^[A-Z]{4}\d{1,2}$/.test(x))||null;}
function aureaEdgeBaseV1531(){try{const o=String(localStorage.getItem("diario.edge.base")||"").trim();if(/^https:\/\/[a-z0-9.-]+\.workers\.dev$/i.test(o))return o;}catch{}return "https://diario-screeners-quant.lucianosilva43567.workers.dev";}
function aureaLivermoreBaseV1531(ticker,dossie){
  const L=window.DiarioLivermoreTecnico1531,IC=window.DiarioIndicadoresCentrais,AM=window.DiarioAnalistaMotor,ENG=window.DiarioTecnicoEngine;
  const pk=dossie?.pacote_v1531,rows=dossie?._candles;
  if(!L||!IC||!AM||!pk||!Array.isArray(rows)||rows.length<30)return {erro:"Sem candles diários de "+ticker+" no aparelho (ou módulo técnico indisponível)."};
  const fonte=dossie.fonte||"histórico diário do app";
  const fechadas=L.candlesFechados(rows,{ativo:ticker,fonte,IC,mercadoAberto:dossie.candle_parcial===true});
  const ctx=AM.preparar({candles:fechadas,ticker,mercado:"BR",bolsa:"B3",tf:"1d",fonte,agora:Date.now(),tendenciaCentral:{diaria:pk.tendencias?.diaria?.tendencia||null,criterio:pk.tendencias?.diaria?.regra||null}});
  if(!ctx?.ok)return {erro:ctx?.erro||"Poucos candles para analisar."};
  let snapshot=null;try{snapshot=window.DiarioAnalisesPlus?.rowsMap?.()?.get?.(ticker)?.raw||null;}catch{}
  return {L,IC,AM,ENG,pk,fechadas,ctx,snapshot,fonte,indMotor:{...ctx.indicadores},dataMotor:new Date(ctx.dados.ate).toISOString().slice(0,10)};
}
function aureaConferirV1531(ticker,B,usuario){
  return B.L.conferir({ticker,pacote:B.pk,rows:B.fechadas,IC:B.IC,ENG:B.ENG,AM:B.AM,indicadoresMotor:B.indMotor,dataMotor:B.dataMotor,tendenciaMotor:B.ctx.tendencia?.estrutura,ctxMotor:B.ctx,verificarFonte:true,snapshot:B.snapshot,usuario:usuario||[]});
}
function aureaSemDadosV1531(ticker,motivo){
  return {titulo:"Livermore · leitura técnica",confianca:"baixa",resumo:"Livermore só lê o gráfico e não encontrou dados para "+ticker+": "+motivo+" Nada foi inventado e a análise não foi enviada ao prompt do economista.",explicacao:[],fatos:[],o_que_observar:[],lacunas:[motivo],
    livermore_v1531:{fonte:"analista-grafico",assinatura:null,soMotor:true,ia_usada:false,sem_dados:true,candidatas:{total:0,usadas:[]},sem_historico:true,sem_noticias:true}};
}
async function aureaLivermoreV1531(ticker,dossie,q,signal,titular){
  const B=aureaLivermoreBaseV1531(ticker,dossie);
  if(B.erro)return aureaSemDadosV1531(ticker,B.erro);
  const {L,AM,pk,ctx}=B,r=(v,n)=>Number.isFinite(v)?Math.round(v*10**n)/10**n:null;
  const conf=aureaConferirV1531(ticker,B,[]);
  /* A IA recebe os números da definição central (os mesmos do dossiê); divergências do motor ficam na conferência. */
  const ind=ctx.indicadores,central={preco:pk.preco?.valor,rsi14:r(pk.ifr?.valor,1),atr14:pk.atr?.valor,sma20:pk.mm20?.valor,sma50:pk.mm50?.valor,sma200:pk.mm200?.valor,volRel:pk.rvol?.valor};
  const trocados=[];for(const [k,v] of Object.entries(central)){const x=r(v,k==="rsi14"?1:2);if(Number.isFinite(x)&&x!==ind[k]){ind[k]=x;trocados.push(k);}}
  const cand=AM.candidatasDaAcao(ctx,"completa","livermore");
  const leit=AM.leitura(ctx,"livermore");
  let ia=null,aviso="",restantes=null,modelo="",ids=cand.map(m=>m.id);
  if(!cand.length)aviso="o motor técnico não encontrou marcações pelo método de Livermore neste período";
  else{
    let tk="";try{if(SESS){await tok();tk=String(SESS.at||"");}}catch{}
    if(signal?.aborted||syncOwner()!==titular)throw Error("Consulta cancelada.");
    if(tk.length<20)aviso="entre na sua conta para receber a interpretação da IA";
    else try{
      const corpo=AM.resumoParaIA(ctx,"completa","livermore");
      const rs=await fetch(aureaEdgeBaseV1531()+"/v1/analista-grafico",{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),headers:{"Content-Type":"application/json",Authorization:"Bearer "+tk},body:JSON.stringify(corpo)});
      const j=await rs.json().catch(()=>({}));
      restantes=Number.isFinite(j?.restantes)?j.restantes:null;
      if(rs.ok&&j?.ok&&j.resultado){ia=j.resultado;modelo=String(j.modelo||"");const v=AM.validarAcoes(ia,ctx,"completa","livermore");ids=v.ids;}
      else aviso=rs.status===401?"sua sessão expirou":String(j?.erro||"a IA não respondeu agora").slice(0,200);
    }catch(x){if(signal?.aborted||syncOwner()!==titular)throw x;aviso="sem conexão com a IA agora";}
  }
  const resp=L.respostaLivermore({pacote:pk,ia,leitura:leit,validacao:L.validacaoCompacta(conf),conferencia:conf,aviso,restantes,modelo,totalCandidatas:cand.length,idsUsados:ia?ids:cand.map(m=>m.id),
    lacunas:[...(trocados.length?["Indicadores enviados à IA vieram da definição central ("+trocados.join(", ")+"); o motor do Livermore calculou valores ligeiramente diferentes."]:[]),...(pk.parcial?["Candle do dia aberto: a leitura usa só candles fechados até "+pk.candle_referencia.data+"."]:[])]});
  resp.livermore_v1531.indicadores_substituidos=trocados;
  return resp;
}
/* Auditoria exclusiva: só números, sem relatório técnico, sem IA. */
async function aureaAuditoriaV1531(e,opt){
  const q=opt.pergunta||e,rota=aureaRota(q),ticker=aureaTickerBrV1531(rota,q),
    geracao=ECO.geracao,titular=syncOwner(),controller=new AbortController(),ativo=()=>ECO.geracao===geracao&&syncOwner()===titular&&!controller.signal.aborted;
  ECO.controller=controller;ECO.busy=1;ECO.err="";ECO.rascunho="";ECO.rota={id:"livermore",tickers:[ticker],motivo:"auditoria dos números (sem análise)"};ecoPaint();
  try{
    const dossie=await aureaDossieV1048(ticker,controller.signal);
    if(!ativo())return;
    const B=aureaLivermoreBaseV1531(ticker,dossie);
    let resposta;
    if(B.erro)resposta={titulo:"Auditoria técnica · "+ticker,confianca:"baixa",resumo:"Modo auditoria exclusivo: "+B.erro+" Nada pôde ser conferido e nenhuma análise foi feita.",explicacao:[],fatos:[],o_que_observar:[],lacunas:[B.erro],auditoria_v1531:{versao:"livermore-tecnico-1531",ticker,referencia:{},modulos:[],resumo:{"CONFIRMADO":0,"DIVERGENTE":0,"NÃO VERIFICÁVEL":1,"DADO PARCIAL":0,"DADO DESATUALIZADO":0},itens:[],usuario:[],naoVerificaveis:[B.erro],limitacoes:["Sem candles, nenhum dado pôde ser recalculado."],nenhumRelatorio:true,nenhumaIA:true}};
    else{
      const conf=aureaConferirV1531(ticker,B,B.L.extrairValores(q));
      resposta=B.L.respostaAuditoria(B.L.auditar({conferencia:conf,pacote:B.pk}));
    }
    if(!ativo())return;
    ECO.l.push({id:Date.now().toString(36),q,em:new Date().toISOString(),r:resposta,por:"auditoria",modo:"objetivo",motivo:"auditoria dos números",tickers:[ticker],privado:false,livros:false});
    ECO.l=ECO.l.slice(-20);
  }catch(o){if(ECO.geracao===geracao&&syncOwner()===titular){ECO.err=String(o?.message||o);ECO.rascunho=q;}}
  finally{if(ECO.geracao===geracao&&syncOwner()===titular){ECO.busy=0;ECO.rota=null;ECO.controller=null;ecoPaint();}}
}
/* v1530 — Conselho com vários especialistas: UMA chamada independente por especialista pedido, em paralelo,
 * cada uma pelo mesmo caminho e com a mesma lente que ela teria sozinha (Graham pelo protocolo de fundamentos,
 * os demais pela análise do economista com aureaTexto(rota do especialista)). Espera todas (tempo limite próprio),
 * guarda todas — falhas também — e só depois a Áurea consolida (2ª rodada do debate, só com os pareceres recebidos).
 * Sem histórico do chat nas chamadas individuais, para que um especialista não leia a resposta de outro. */
async function aureaConselhoMultiV1530(e,opt,ids){
  const MV=window.DiarioConselhoMultiV1530;
  const q=opt.pergunta||e,t=e.match(/https?:\/\/\S+/),a=t?t[0]:"",
    rotaBase=aureaRota(q),geracao=ECO.geracao,titular=syncOwner(),controller=new AbortController(),
    ativo=()=>ECO.geracao===geracao&&syncOwner()===titular&&!controller.signal.aborted;
  ECO.controller=controller;
  ECO.busy=1;ECO.err="";ECO.rascunho="";ECO.rota={id:"conselho",tickers:rotaBase.tickers,motivo:"pedido a "+ids.length+" especialistas"};ecoPaint();
  const timer=setTimeout(()=>controller.abort(),240000);
  try{
    const tk1048=(rotaBase.tickers||[]).find(x=>/^[A-Z]{4}\d{1,2}$/.test(x));
    const tkDossie1542=tk1048||(rotaBase.tickers||[])[0]||null;
    const dossie=tkDossie1542?await aureaDossieV1048(tkDossie1542,controller.signal):null;
    const pk1531=dossie?.pacote_v1531||null,ref1531=pk1531?{assinatura:pk1531.assinatura,data_referencia:pk1531.candle_referencia?.data||null,fonte:pk1531.fonte||null,timeframe:pk1531.timeframe||"1d"}:null;
    /* v1531: UMA referência de dados para todos os especialistas (mesmo pacote central, mesma assinatura, mesma data). */
    const refTxt=ref1531?"\n[REFERÊNCIA DE DADOS COMUM A TODOS OS ESPECIALISTAS · série "+ref1531.assinatura+" · último candle fechado "+ref1531.data_referencia+" · fonte "+(ref1531.fonte||"N/D")+"]":"";
    /* v1550: hierarquia única dos 3 graus de reversão para Livermore, Dow e Consolidação (nunca critérios concorrentes). */
    const hierarquiaTxt1550=(()=>{
      if(!dossie)return "";
      const f2=v=>Number.isFinite(Number(v))?Number(v).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}):null;
      const baixa=String(dossie.tendencia_primaria||"").toLowerCase().includes("baixa");
      const n1=baixa?f2(dossie.resistencias?.[0]):f2(dossie.suportes?.[0]);
      const fibC=dossie.fibonacci?.ancoras?.C?.preco;
      const pivoRev=Number.isFinite(Number(fibC))?f2(fibC):f2(dossie.ultimos_pivos?.find(p=>baixa?p.tipo==="topo":p.tipo==="fundo")?.preco);
      const macro=baixa?f2(dossie.max_52s):f2(dossie.min_52s);
      const pts=[];
      if(n1)pts.push("Nível 1 (polaridade/repique de curto prazo): "+n1);
      if(pivoRev)pts.push("Nível 2 (pivô de reversão da estrutura diária): "+pivoRev);
      if(macro)pts.push("Nível 3 ("+(baixa?"topo":"fundo")+" macro de 52 semanas): "+macro);
      return pts.length?"\n[HIERARQUIA TÉCNICA DE REVERSÃO · "+dossie.ticker+": "+pts.join(" | ")+". Preserve esta classificação em todas as etapas.]":"";
    })();
    const F1767=await aureaFichasV1767(rotaBase.tickers||[],q,controller.signal); // v1767: a mesma ficha para todos os especialistas
    const tec1845=aureaTecnicaV1845(dossie,F1767.fotos);
    const dossieTxt=(F1767.texto?F1767.texto+"\n":"")+(tec1845?window.DiarioLeituraTecnica.texto(tec1845.l,tec1845.j)+"\n":"")+aureaDossieTextoV1048(dossie)+hierarquiaTxt1550+refTxt;
    if(!ativo())return;
    const qWeb1767=F1767.fotos[0]?.empresa?(F1767.fotos[0].empresa+" "+F1767.fotos[0].ticker+" notícias "+q).slice(0,600):q;
    const web1435=!a&&aureaPrecisaWebV1435(q,rotaBase)?await aureaWebV1435(rotaBase,qWeb1767,tk1048||rotaBase.tickers?.[0],controller.signal):{texto:"",total:0,fontes:[]};
    if(!ativo())return;
    const app1796=await Promise.resolve(window.DiarioAureaDadosApp?.contexto?.(q,{signal:controller.signal})).catch(()=>null)||null; // v1796: dados das telas do app
    if(!ativo())return;
    const ctxPub=((app1796?.texto?app1796.texto+"\n":"")+(e===q?"":e.slice(q.length))+(dossieTxt?"\n"+dossieTxt:"")+(web1435.texto||"")).trim();
    const rodarUm=async(id)=>{
      const rota={id,tickers:rotaBase.tickers,motivo:"pedido junto com outros especialistas"};
      const sinal=AbortSignal.any([controller.signal,AbortSignal.timeout(95000)]);
      if(id==="livermore"&&tk1048&&!rotaBase.tema&&!a)return aureaLivermoreV1531(tk1048,dossie,q,sinal,titular);
      if(id==="graham"&&!a){
        const refPJ=aureaRefPrecoJustoV1539(rota.tickers);
        const chamarGraham=async(leve)=>{
          const j=await aureaDebateCallV1013({fase:"graham",pergunta:q,contexto_publico:(leve&&F1767.curto?F1767.curto:((refTxt?refTxt.trim()+"\n":"")+(F1767.texto?ctxPub.replace(F1767.texto,F1767.curto):ctxPub))).slice(0,5000),biblioteca:[],...(refPJ.length?{referencia_preco_justo:refPJ}:{}),...(F1767.servidor.length?{ficha_app:F1767.servidor}:{})},sinal,titular);
          return {...j.resultado,modelo:j.modelo||"",fundamentos_v1014:j.fundamentos_v1014?.length?aureaCalcularGrahamV1014(j.fundamentos_v1014,F1767.fotos):[]};
        };
        try{return await chamarGraham();}
        catch(eg){
          /* v1771: o servidor responde "Rodada indisponível" quando a IA passa do tempo; tenta de novo com a ficha curta. */
          if(!controller.signal.aborted&&/indispon|load failed|failed to fetch|network|timeout|timed out|502|503|504|incompat/i.test(String(eg?.message||eg)))return chamarGraham(true);
          throw eg;
        }
      }
      const seg1534=aureaMontarTextoSeguroV1534(q+(refTxt||""),"","",4500);
      const ctx1539=aureaMontarContextoV1539((app1796?.texto?app1796.texto+"\n":"")+dossieTxt,web1435.texto||"",12000);
      const nomeEsp1545=MV.NOMES[rota.id]||rota.id;
      const macroEsp1545=aureaBlocoMacroV1548(q,rota);
      const textoEsp1545="A Áurea encaminhou esta pergunta ao especialista "+nomeEsp1545+" no Debate do Conselho. Responda EXCLUSIVAMENTE dentro da sua especialidade metodológica, sem invadir outros papéis nem inventar números."+macroEsp1545+"\n\n"+seg1534.texto;
      const o=await anxCall({modo:"economista",especialista:rota.id,texto:textoEsp1545,contexto:ctx1539,link:a,...(F1767.servidor.length?{ficha_app:F1767.servidor}:{}),hist:[]},{signal:sinal});
      if(seg1534.truncada&&o?.resposta)o.resposta.aviso_truncamento=seg1534.aviso;
      if(!o?.resposta)throw new Error(o?.erro||"Sem resposta.");
      return o.resposta;
    };
    const {pareceres,registro}=await MV.executar(ids,rodarUm,{timeoutMs:100000});
    if(!ativo())return;
    const recebidos=pareceres.filter(p=>p.status==="ok");
    const modoCons1544=(q.length>300||/an[aá]lise completa|investiga[cç][aã]o completa/i.test(q))?"completo":(window.DiarioAureaUI?.modoConselho?.()||"objetivo");
    let consolidacao;
    if(recebidos.length>=2){
      const rodada1544=MV.rodada(pareceres,ref1531);
      const chamarConsolidacao=async(limCtx,ms)=>{
        const j=await aureaDebateCallV1013({fase:"debate",modo:modoCons1544,pergunta:q.slice(0,3000),contexto_publico:ctxPub.slice(0,limCtx),biblioteca:[],rodada:rodada1544},AbortSignal.any([controller.signal,AbortSignal.timeout(ms)]),titular);
        return {status:"ok",...j.resultado,modelo:j.modelo||""};
      };
      try{
        consolidacao=await chamarConsolidacao(3000,80000);
      }catch(x1){
        const msg1=String(x1?.message||x1);
        if(!controller.signal.aborted&&/indispon|load failed|failed to fetch|network|timeout|timed out|abort|502|503|504/i.test(msg1)){
          try{consolidacao=await chamarConsolidacao(1500,80000);}
          catch(x2){consolidacao={status:"falhou",motivo:"A consolidação da Áurea não foi concluída ("+String(x2?.message||x2).slice(0,160)+"). Os pareceres individuais completos estão preservados abaixo."};}
        }else{
          consolidacao={status:"falhou",motivo:"A consolidação da Áurea não foi concluída ("+msg1.slice(0,160)+"). Os pareceres individuais completos estão preservados abaixo."};
        }
      }
    }else consolidacao={status:"falhou",motivo:recebidos.length?"Só um especialista respondeu; não há o que consolidar.":"Nenhum especialista respondeu."};
    if(!ativo())return;
    const nomes=ids.map(id=>MV.NOMES[id]).join(", ");
    /* v1531: conferência dos dados antes de publicar — a do Livermore (motor + central + tecnico-engine + screener) ou, sem ela, a do pacote central. */
    let val1531=pareceres.find(p=>p.id==="livermore"&&p.status==="ok")?.resposta?.validacao_v1531||null;
    if(!val1531&&dossie&&tk1048){try{const B=aureaLivermoreBaseV1531(tk1048,dossie);if(!B.erro)val1531=B.L.validacaoCompacta(aureaConferirV1531(tk1048,B,[]));}catch{}}
    const aviso1531=val1531?window.DiarioLivermoreTecnico1531?.avisoCritico?.(val1531)||"":"";
    const corteLimpo1545=(txt,lim)=>{
      if(txt.length<=lim)return txt;
      const c=txt.slice(0,lim),k=c.lastIndexOf(" ");
      return (k>lim*0.7?c.slice(0,k):c).replace(/[,;:.\s-]+$/,"")+"…";
    };
    const fmtParecer1544=(r)=>{
      const partes=[];
      const res=String(r?.resumo||r?.veredito?.resumo||r?.veredito||"").trim();
      if(res)partes.push(res);
      const exp=(Array.isArray(r?.explicacao)?r.explicacao:[]).map(x=>String(x||"").trim()).filter(Boolean).slice(0,8);
      if(exp.length)partes.push(exp.map(x=>"• "+x).join("\n"));
      const obs=(Array.isArray(r?.o_que_observar)?r.o_que_observar:[]).map(x=>String(x||"").trim()).filter(Boolean).slice(0,5);
      if(obs.length)partes.push("Observar: "+obs.join(" | "));
      const lac=(Array.isArray(r?.lacunas)?r.lacunas:[]).map(x=>String(x||"").trim()).filter(Boolean).slice(0,4);
      if(lac.length)partes.push("Lacunas: "+lac.join(" | "));
      return corteLimpo1545(partes.join("\n\n"),4500);
    };
    const expCons1544=[];
    const obsCons1544=[];
    const lacCons1544=[];
    if(consolidacao.status==="ok"){
      for(const cv of (consolidacao.convergencias||[]))if(cv?.texto)expCons1544.push("Convergência ("+(cv.ids||[]).join(", ")+"): "+cv.texto);
      for(const dv of (consolidacao.divergencias||[]))if(dv?.replica)expCons1544.push("Divergência ("+dv.a+" × "+dv.b+"): "+dv.tese_a+" vs. "+dv.tese_b+" — Réplica: "+dv.replica);
      if(consolidacao.alternativo)expCons1544.push("Contraponto / Cenário alternativo: "+consolidacao.alternativo);
      if(consolidacao.confirmacao)obsCons1544.push("Confirmação: "+consolidacao.confirmacao);
      if(consolidacao.invalidacao)obsCons1544.push("Invalidação: "+consolidacao.invalidacao);
      for(const lc of (consolidacao.lacunas||[]))if(lc)lacCons1544.push(lc);
    }
    const avisoParcial1550=recebidos.length<ids.length?"("+recebidos.length+" de "+ids.length+" pareceres recebidos; especialistas sem resposta exibidos como indisponíveis abaixo.) ":"";
    const resposta={titulo:"Conselho · "+nomes,confianca:recebidos.length===ids.length&&!aviso1531?"média":"baixa",
      resumo:(aviso1531?aviso1531+" ":"")+avisoParcial1550+(consolidacao.status==="ok"?consolidacao.sintese:(recebidos.length+" de "+ids.length+" pareceres recebidos. "+consolidacao.motivo)),
      ...(expCons1544.length?{explicacao:expCons1544}:{}),
      ...(obsCons1544.length?{o_que_observar:obsCons1544}:{}),
      ...(lacCons1544.length?{lacunas:lacCons1544}:{}),
      visoes:pareceres.map(p=>p.status==="ok"
        ?{escola:p.nome+" · "+p.papel,argumento:fmtParecer1544(p.resposta)}
        :{escola:p.nome+" · "+p.papel+" (indisponível)",argumento:"Parecer indisponível nesta rodada ("+String(p.motivo||"falha na consulta").slice(0,140)+"). Não contabilizado como parecer recebido."}),
      multi_v1530:{pareceres,registro:{...registro,armazenadas:pareceres.map(p=>p.id)},consolidacao,referencia:ref1531}};
    if(val1531)resposta.validacao_v1531=val1531;
    if(tec1845)resposta.leitura_tecnica_v1845=[tec1845];
    if(dossie)resposta.dossie_v1048=dossie;
    if(web1435.fontes?.length)resposta.web_v1435={total:web1435.total,consultado_em:web1435.consultado_em,fontes:web1435.fontes};
    aureaFinalizarV1767(resposta,F1767,"conselho");
    window.DiarioAureaDadosApp?.aplicar?.(resposta,app1796);
    ECO.l.push({id:Date.now().toString(36),q,em:new Date().toISOString(),r:resposta,por:"conselho",
      modo:modoCons1544,motivo:"debate com "+ids.length+" especialistas",tickers:rotaBase.tickers,privado:false,livros:false});
    ECO.l=ECO.l.slice(-20);
  }catch(o){
    if(ECO.geracao===geracao&&syncOwner()===titular){ECO.err=controller.signal.aborted?"A análise demorou demais. Tente novamente.":String(o.message||o);ECO.rascunho=q;}
  }finally{
    clearTimeout(timer);
    if(ECO.geracao===geracao&&syncOwner()===titular){ECO.busy=0;ECO.rota=null;ECO.controller=null;ecoPaint();}
  }
}
/* v1843 — o que as leituras da Áurea (chat, Revisão da semana e opção aberta) usam do diário: só no aparelho. */
function aureaLinhasV1843(){
  return tradesTodos().filter(t=>!isOpen(t)).map(t=>{const c=calc(t);return c.pl==null?null:{dt:String(t.dt||""),dtx:String(t.dtx||""),d:String(t.dtx||t.dt||"").slice(0,10),at:raizAtivo(t.ativo)||"?",ativo:String(t.ativo||"").toUpperCase(),tipo:t.forex?"F":t.tipo||"T",side:t.side,setup:t.setup||"",err:t.err||"",pl:emBRL(c.pl,moedaT(t)),q:numN(t.qty)||0,ent:numN(t.entry)||0,st:/^Stop estimado/.test(t.nota||"")?0:numN(t.stop)||0,reg:fiscalRegistro(t)};}).filter(Boolean);
}
function aureaPlanoV1843(){const c=trCfg();return{pctr:+c.pctr||0,qn:+c.qn||0,qs:+c.qs||0,slWIN:+c.slWIN||0,slWDO:+c.slWDO||0,semAum:+c.semAum?1:0,maxTr:+c.maxTr||0,pausaMin:c.on?+c.pausaMin||0:0};}
function aureaSemanaV1843(de,ate){const R=window.DiarioRevisaoSemana;return R?R.analisar({L:aureaLinhasV1843(),K:aureaPlanoV1843(),de,ate}):null;}
/* v1838 — pergunta sobre os trades do dono ou checagem de risco: resposta calculada no aparelho, sem IA e sem rede.
 * Fica marcada como privada: não entra no histórico que vai junto com a próxima pergunta. */
function aureaMeusTradesV1838(q){
  const M=window.DiarioMeusTrades;if(!M)return null;
  const linhas=aureaLinhasV1843,meuPlano=aureaPlanoV1843;
  return M.responder(q,{hoje:loc().slice(0,10),meuPlano,planoSemana:meuPlano,opcoes:()=>S.trades.filter(t=>(t.tipo||"D")==="O"&&isOpen(t)).map(t=>({nome:String(t.ativo||t.estr||"opção").toUpperCase(),ativo:op43Sub(t),x:op43(t)})),gravarPlano:m=>trMuda(m),trades:linhas,fiscal:()=>linhas().filter(x=>x.reg),risco:()=>{
    const e=travaEstado(),a=riscoAberto(),nota=(()=>{try{aghGrava();const r=Date.now(),L=Object.values(aghLe().ev||{}),n=noticiaPerto(r,30,10,L);return{n:n?{t:n.t,min:-n.d}:null,ok:Object.values(AG.v||{}).some(v=>v&&Array.isArray(v.eventos)&&v.eventos.length)||(AL.ev||[]).length>0};}catch{return{n:null,ok:false};}})();
    const pl=meuPlano(),fut=t=>/^(WIN|WDO)$/.test(raizAtivo(t.ativo)),plano={...pl,perdaCtr:Math.max(0,-sum(pHoje().hj.filter(t=>fut(t)&&+t.qty>0).map(t=>t.c.pl/+t.qty))),abertos:S.trades.filter(t=>isOpen(t)).map(t=>raizAtivo(t.ativo))};
    return{plano,limDono:+e.cf.perdaDia>0||limPerda(S.days[loc().slice(0,10)]||{})>0,cap:+gv("ct","cap",0)||0,pct:+gv("ct","pct",0)||0,risco:riscoTrade(),lim:(riscoTrade()>0||+e.cf.perdaDia>0||limPerda(S.days[loc().slice(0,10)]||{})>0||+(S.prop||{}).perdaDia>0||pl.pctr>0)?e.c.lim:0,perda:e.c.perda,aberto:sum(a.itens.map(x=>x.r||0)),semStop:a.sem.length,ntr:e.c.ntr,nd:e.c.nd,motivos:e.c.mot,pausaMin:e.pausaAte?Math.ceil((e.pausaAte-Date.now())/6e4):0,noticia:nota.n,agendaOk:nota.ok};
  }});
}
async function ecoPergunta(e, opt) {
  e=String(e||"").trim();opt=opt||{};
  if(ECO.owner!==syncOwner())ecoLimpa();
  if(e.length<3||ECO.busy)return;
  if(!opt.imagem&&!opt.rota&&opt.debate!==true){
    const salvas=window.DiarioAnalisesSalvas?.interpretar?.(opt.pergunta||e);if(salvas){ECO.rascunho="";window.DiarioAnalisesSalvas.abrir(salvas.tk,opt.pergunta||e);return;} // v1846
    if(window.DiarioMeusTrades?.interpretar?.(opt.pergunta||e)?.tipo==="opcao")await op43Espera();
    let meu=null;try{meu=aureaMeusTradesV1838(opt.pergunta||e);}catch(x){console.error(x);}
    if(meu){ECO.err="";ECO.rascunho="";ECO.l.push({id:Date.now().toString(36),q:opt.pergunta||e,em:new Date().toISOString(),r:meu,por:"meus-trades",modo:"objetivo",motivo:"calculado no aparelho",tickers:[],privado:true,livros:false});ECO.l=ECO.l.slice(-20);ecoPaint();return;}
  }
  const debate=opt.debate===true&&!opt.dadosPrivados;
  /* v1531: pedido de AUDITORIA dos números (com ativo da B3) é exclusivo: nada de relatório técnico, economista ou especialistas. */
  if(!opt.imagem&&!debate&&!opt.dadosPrivados&&window.DiarioLivermoreTecnico1531?.detectarAuditoria?.(opt.pergunta||e)&&aureaTickerBrV1531(opt.rota||null,opt.pergunta||e))return aureaAuditoriaV1531(e,opt);
  /* v1530: dois ou mais especialistas pedidos → uma chamada por especialista. Um ou nenhum: caminho de sempre. */
  if(!opt.imagem&&!debate&&!opt.rota&&!opt.dadosPrivados){const ids1530=window.DiarioConselhoMultiV1530?.detectar?.(opt.pergunta||e)||[];if(ids1530.length>=2)return aureaConselhoMultiV1530(e,opt,ids1530);}
  const rota=opt.imagem||debate?{id:"conselho",tickers:aureaRota(opt.pergunta||e).tickers,motivo:debate?"debate solicitado":"análise visual anexada"}:(opt.rota||aureaRota(opt.pergunta||e)),
    q=opt.pergunta||e,t=e.match(/https?:\/\/\S+/),a=t?t[0]:"",
    geracao=ECO.geracao,titular=syncOwner(),controller=new AbortController(),
    ativo=()=>ECO.geracao===geracao&&syncOwner()===titular&&!controller.signal.aborted;
  ECO.controller=controller;
  ECO.busy=1;ECO.err="";ECO.rascunho="";ECO.rota=rota;ecoPaint();
  const timer=opt.imagem||debate?setTimeout(()=>controller.abort(),debate?(opt.imagem?170000:125000):opt.imagem?150000:115000):null;
  try {
    let resposta=null,livros=[];
    const gradeOpcoes=aureaTemaOpcoesV1017(q)?aureaGradeAtualV1017(q):null;
    const gradeAutorizada=opt.contextoPublico===true?gradeOpcoes:null;
    // v1048: dados reais do ativo citado (histórico diário do Terminal), calculados no aparelho.
    const tk1048=opt.imagem?null:(rota.tickers||[]).find(x=>/^[A-Z]{4}\d{1,2}$/.test(x));
    const dossie=tk1048?await aureaDossieV1048(tk1048,controller.signal):null;
    if(dossie)try{window.DiarioPlacarAurea?.avaliar?.(tk1048,window.TRM?.TR?.dados?.["cd|"+tk1048+"|1d"]?.v?.candles);}catch{}
    // v1767: a mesma ficha que o app mostra (preço único, CVM, preço justo) e o que mudou desde o último relatório.
    const F1767=opt.imagem||opt.dadosPrivados?{fotos:[],cmp:{},texto:"",servidor:[],pede:false}:await aureaFichasV1767(rota.tickers||[],q,controller.signal);
    const tec1845=aureaTecnicaV1845(dossie,F1767.fotos);
    const dossieTxt=(tec1845?window.DiarioLeituraTecnica.texto(tec1845.l,tec1845.j)+"\n":"")+aureaDossieTextoV1048(dossie);
    // v1332: injeta universo real da Mesa Quant (localStorage, zero rede/Supabase) quando Markowitz/seleção de carteira é acionado.
    let quantCtx1332="";
    if(rota.id==="markowitz"||/\b(selecion\w*|mont\w*|escolh\w*|sugir\w*|melhores?\s+\d*\s*a[çc][oõ]es|carteira inicial|iniciar uma carteira)\b/i.test(q)){
      try{
        const rdLs=k=>{try{return JSON.parse(localStorage.getItem(k)||"null");}catch{return null;}};
        const br=rdLs("diario-carteira-mensal-v1122")?.posicoes||[];
        const us=rdLs("diario-carteira-us-v1149")?.posicoes||[];
        const fi=rdLs("diario-carteira-fiis-v1149")?.posicoes||[];
        const fmtP=p=>`${p.ticker}${p.setor?` (${p.setor})`:""}${p.saude5!=null?` · Saúde ${p.saude5}/5`:""}${p.precoAtual||p.precoEntrada?` · Px ${p.precoAtual||p.precoEntrada}`:""}${p.dy!=null?` · DY ${Number(p.dy).toFixed(1)}%`:""}`;
        const bl=[];
        if(br.length)bl.push("UNIVERSO MESA QUANT BR (Top 12 atual): "+br.slice(0,12).map(fmtP).join(" | "));
        if(us.length)bl.push("UNIVERSO MESA QUANT EUA (Top 10 atual): "+us.slice(0,10).map(fmtP).join(" | "));
        if(fi.length)bl.push("UNIVERSO MESA QUANT FIIS: "+fi.slice(0,8).map(fmtP).join(" | "));
        if(bl.length)quantCtx1332="\n\nDADOS REAIS DA MESA QUANT DO APP (use estes ativos para responder seleções/carteiras modelo sem inventar tickers ou preços):\n"+bl.join("\n");
      }catch{}
    }
    const ctxPub0=((F1767.texto?F1767.texto+"\n":"")+(e===q?"":e.slice(q.length))+(dossieTxt?"\n"+dossieTxt:"")+quantCtx1332).trim();
    if(!ativo())return;
    // v1435: pesquisa na hora (no máximo 9 s); sem dado privado, sem imagem e sem link colado.
    const livTec1531=rota.id==="livermore"&&!!tk1048&&!rota.tema&&!opt.dadosPrivados&&!a&&!opt.imagem&&!debate;
    if(livTec1531)rota.semWeb=true;/* v1531: Livermore técnico não recebe notícias */
    const qWeb1767=F1767.fotos[0]?.empresa?(F1767.fotos[0].empresa+" "+F1767.fotos[0].ticker+" notícias "+q).slice(0,600):q; // v1767: busca pelo nome da empresa, não só pela frase
    const web1435=!opt.imagem&&!opt.dadosPrivados&&!a&&aureaPrecisaWebV1435(q,rota)?await aureaWebV1435(rota,qWeb1767,tk1048||rota.tickers?.[0],controller.signal):{texto:"",total:0,fontes:[]};
    if(!ativo())return;
    const ctxPub=(ctxPub0+(web1435.texto||"")).trim();
    if(opt.livros===true){
      try{livros=await window.DiarioCerebroIA?.contextoConselho?.(rota.id,q,true,controller.signal)||[];}catch{}
    }
    if(!ativo())return;
    const bloco=window.DiarioCerebroIA?.blocoConselho?.(livros)||"";
    if(opt.imagem)resposta=await aureaImagemCall(e,opt.imagem,controller.signal,titular,livros,q,debate,gradeAutorizada);
    else if(debate)resposta=await aureaDeliberarV1013(null,q,ctxPub,livros,controller.signal,titular,gradeAutorizada);
    else if(rota.tema==="opcoes"&&!opt.dadosPrivados&&!a){
      const j=await aureaDebateCallV1013({fase:"opcoes",lente:rota.id,pergunta:q,contexto_publico:ctxPub,biblioteca:livros,simulacao_opcoes:aureaOpcoesLocalV1017(q),grade_opcoes:gradeAutorizada},AbortSignal.any([controller.signal,AbortSignal.timeout(50000)]),titular);
      resposta={...j.resultado,modelo:j.modelo||""};
    }
    else if(rota.tema==="renda_fixa"&&!opt.dadosPrivados&&!a){
      const rf=aureaRendaFixaLocalV1016(q);
      const j=await aureaDebateCallV1013({fase:"renda_fixa",lente:rota.id,pergunta:q,contexto_publico:((e===q?"":e.slice(q.length))+(web1435.texto||"")).trim(),biblioteca:livros,simulacao_rf:rf},AbortSignal.any([controller.signal,AbortSignal.timeout(50000)]),titular);
      resposta={...j.resultado,modelo:j.modelo||"",renda_fixa_v1016:j.renda_fixa_v1016||null};
    }
    else if(rota.tema==="commodities"&&!opt.dadosPrivados&&!a){
      const j=await aureaDebateCallV1013({fase:"commodities",lente:rota.id,pergunta:q,contexto_publico:((e===q?"":e.slice(q.length))+(web1435.texto||"")).trim(),biblioteca:livros},AbortSignal.any([controller.signal,AbortSignal.timeout(50000)]),titular);
      resposta={...j.resultado,modelo:j.modelo||"",commodities_v1015:j.commodities_v1015||[]};
    }
    else if(rota.id==="graham"&&!opt.dadosPrivados&&!a){
      const refPJ=aureaRefPrecoJustoV1539(rota.tickers);
      const ctxGraham1769=F1767.texto?ctxPub.replace(F1767.texto,F1767.curto):ctxPub;
      const corpoGraham1771=c=>({fase:"graham",pergunta:q,contexto_publico:c,biblioteca:livros,...(refPJ.length?{referencia_preco_justo:refPJ}:{}),...(F1767.servidor.length?{ficha_app:F1767.servidor}:{})});
      let j;
      try{j=await aureaDebateCallV1013(corpoGraham1771(ctxGraham1769),AbortSignal.any([controller.signal,AbortSignal.timeout(38000)]),titular);}
      catch(eg1771){
        /* v1771: a IA gratuita às vezes passa do tempo ("Rodada indisponível"); uma nova tentativa com a ficha curta. */
        if(controller.signal.aborted||!/indispon|load failed|failed to fetch|network|timeout|timed out|502|503|504|incompat/i.test(String(eg1771?.message||eg1771)))throw eg1771;
        j=await aureaDebateCallV1013(corpoGraham1771(F1767.curto||ctxGraham1769),AbortSignal.any([controller.signal,AbortSignal.timeout(38000)]),titular);
      }
      resposta={...j.resultado,modelo:j.modelo||"",fundamentos_v1014:j.fundamentos_v1014||[]};
    }
    else if(livTec1531){
      /* v1531: Livermore técnico independente (sem histórico do chat, sem notícias, sem prompt do economista). */
      resposta=await aureaLivermoreV1531(tk1048,dossie,q,controller.signal,titular);
    }
    else {
      const agregado=opt.dadosPrivados?window.DiarioContextoConselhoV1008?.(rota.id)||"":"";
      let aoVivo1247="";
      try{
        const precisaVivo=(rota&&(rota.id==="schwartz"||rota.id==="dalio"||rota.id==="graham"||rota.id==="conselho"))||/\b(payroll|nonfarm|caged|ipca|igp|pib|copom|selic|fed|fomc|cpi|pce|pmi|juros|treasury|us10y|dxy|infla|emprego|desemprego|resultado|saiu|divulgad|not[ií]cia|hoje|agora|agenda|fala|discurso|confer[eê]ncia|entrevista|trabuco|gal[ií]polo|haddad|powell|mercado|d[oó]lar|ibov|bolsa|nasdaq|win|wdo|di\b|transmiss|capex|valuation|meta)\b/i.test(String(q||e||""));
        if(precisaVivo&&typeof window.DiarioMesaTV?.contextoAoVivo==="function"){
          const cv=await window.DiarioMesaTV.contextoAoVivo(controller.signal);
          if(cv)aoVivo1247="\n"+cv;
        }
      }catch{}
      // Dow também respeita o consentimento e o mesmo limite de trechos das demais lentes.
      if(!ativo())return;
      /* v1796: Pulso, sazonalidade (Brasil e EUA), Fluxo, Tempo e cotações do Terminal entram com os números da tela; a conta da sazonalidade vem pronta do código. */
      let app1796=null;
      try{app1796=await window.DiarioAureaDadosApp?.contexto?.(q,{signal:controller.signal,semAgenda:!!aoVivo1247})||null;}catch{}
      if(!ativo())return;
      if(!resposta){
        const webGil1421=web1435.texto||((typeof window.DiarioInteligenciaGlobal?.obterResumoFrescoParaAgente==='function')?window.DiarioInteligenciaGlobal.obterResumoFrescoParaAgente(rota?.id||'aurea',tk1048||rota?.tickers?.[0]||null,4):'');
        const extra1247=agregado+bloco+aoVivo1247+webGil1421;
        const seg1534=aureaMontarTextoSeguroV1534(e,"","",4200);
        const ctx1539=aureaMontarContextoV1539((app1796?.texto?app1796.texto+"\n":"")+(F1767.texto?F1767.texto+"\n":"")+dossieTxt,extra1247,12000);
        const histFiltrado=aureaFiltrarHistV1534(ECO.l,rota.tickers,opt).slice(-4).map(s=>({p:s.q,r:[s.r.resumo,...(s.r.explicacao||[]).slice(0,2),...(s.por==="conselho"?(s.r.visoes||[]).map(v=>v.escola+": "+v.argumento):[])].join(" ").slice(0,3500)}));
        let o;
        try{
          o=await anxCall({modo:"economista",especialista:rota.id,texto:aureaTexto(seg1534.texto,rota),contexto:ctx1539,link:a,...(F1767.servidor.length?{ficha_app:F1767.servidor}:{}),
            hist:histFiltrado
          },{signal:controller.signal});
          if(!o?.resposta)throw new Error(o?.erro||"A Áurea está temporariamente indisponível.");
        }catch(eIa1796){
          /* v1796: sem a IA, a conta do app ainda responde. */
          const so=!controller.signal.aborted&&window.DiarioAureaDadosApp?.respostaSemIA?.(app1796,eIa1796?.message||eIa1796);
          if(!so)throw eIa1796;
          o={resposta:so};
        }
        resposta=window.DiarioAureaDadosApp?.aplicar?.(o.resposta,app1796)||o.resposta;
        if(seg1534.truncada){
          resposta.aviso_truncamento=seg1534.aviso;
          resposta.explicacao=[seg1534.aviso,...(Array.isArray(resposta.explicacao)?resposta.explicacao:resposta.explicacao?[resposta.explicacao]:[])];
        }
      }
    }
    if(!ativo())return;
    if(debate&&opt.imagem)resposta=await aureaDeliberarV1013(resposta,q,e===q?"":e.slice(q.length),livros,controller.signal,titular,gradeAutorizada);
    if(!ativo())return;
    if(resposta.fundamentos_v1014?.length)resposta.fundamentos_v1014=aureaCalcularGrahamV1014(resposta.fundamentos_v1014,F1767.fotos);
    if(aureaTemaOpcoesV1017(q))resposta.opcoes_v1017={...aureaOpcoesLocalV1017(q),grade:gradeOpcoes};
    // v1049: no print, o raio-x usa o ativo reconhecido na imagem (histórico já carregado pelo Terminal).
    const tkImg=opt.imagem&&!dossie?(resposta.identificacao_visual||resposta.graficos?.[0]?.identificacao_visual)?.ticker:null;
    if(tkImg&&/^[A-Z]{4}\d{1,2}$/.test(tkImg)){const di=await aureaDossieV1048(tkImg,controller.signal);if(di&&ativo()){resposta.dossie_v1048=di;
      // v1050: com o histórico real em mãos, Livermore reescreve a leitura e o veredito só com números conferidos.
      const g0=resposta.graficos?.length===1?resposta.graficos[0]:resposta,vo=g0.validacao_ohlc;
      {const homolog=vo?.recorte_homologado||vo?.status==="conferido";
        const piv=(homolog&&g0.pivos?.length?g0.pivos:homolog?g0.extremos_ohlc||[]:(di.ultimos_pivos||[]).map(p=>({...p,obv_txt:p.obv}))).map(p=>p.tipo+" "+String(p.preco).replace(".",",")+" em "+String(p.data).slice(0,10)+(p.obv_txt?" (OBV: "+p.obv_txt+")":"")).join("; ");
        const ctx1050=aureaDossieTextoV1048(di)+"\n[PIVÔS DA ESTRUTURA NO HISTÓRICO"+(homolog?" · recorte "+vo.desde+" a "+vo.ate:"")+"] "+piv+"\n[LEITURA VISUAL ANTERIOR, sem números] "+String(resposta.resumo||"").replace(/~?\d+(?:[.,]\d+)?/g,"").slice(0,500);
        try{const rv=await aureaDebateCallV1013({fase:"grafico",lente:"livermore",pergunta:(q||"Análise técnica do gráfico enviado").slice(0,1500),contexto_publico:ctx1050.slice(0,5000)},controller.signal,titular);
          if(rv?.resultado&&ativo()){resposta.revisao_v1050=rv.resultado;if(rv.resultado.veredito)resposta.veredito=rv.resultado.veredito;}}catch{}
      }
      try{window.DiarioPlacarAurea?.registrar?.(resposta,"conselho",di);}catch{}}}
    if(tec1845&&aureaPedeTecnicaV1845(q,rota))resposta.leitura_tecnica_v1845=[tec1845];
    if(dossie){resposta.dossie_v1048=dossie;try{window.DiarioPlacarAurea?.registrar?.(resposta,rota.id,dossie);}catch{}}
    if(aureaRendaFixaTemaV1016(q))resposta.renda_fixa_v1016={...(resposta.renda_fixa_v1016||{}),simulacao:aureaRendaFixaLocalV1016(q)};
    if(web1435.fontes?.length&&resposta&&typeof resposta==="object"){
      // v1435: mostra o que foi lido na internet, com fonte e data.
      const dt=d=>d?String(d).slice(8,10)+"/"+String(d).slice(5,7):"";
      const lw="Pesquisado na internet agora: "+web1435.fontes.length+(web1435.fontes.length===1?" notícia · ":" notícias · ")+web1435.fontes.slice(0,6).map(f=>f.fonte+(f.data?" ("+dt(f.data)+")":"")+": "+f.titulo).join(" · "); // v1767: mostra quantas achou
      resposta.web_v1435={total:web1435.total,consultado_em:web1435.consultado_em,fontes:web1435.fontes};
      resposta.explicacao=[...(Array.isArray(resposta.explicacao)?resposta.explicacao:resposta.explicacao?[resposta.explicacao]:[]),lw];
    }
    else if(web1435.aviso_sem_noticia&&resposta&&typeof resposta==="object")resposta.explicacao=[...(Array.isArray(resposta.explicacao)?resposta.explicacao:resposta.explicacao?[resposta.explicacao]:[]),"Pesquisa na internet agora: "+web1435.aviso_sem_noticia]; // v1767: diz quando não achou nada
    // v1663: "Ver conhecimento utilizado" — trechos da biblioteca que entraram nesta resposta (só na conversa aberta).
    resposta=aureaFinalizarV1767(resposta,F1767,rota.id); // v1767: mostra a ficha usada e guarda o retrato para a próxima comparação
    if(opt.livros===true&&resposta&&typeof resposta==="object")resposta.conhecimento_v1663=(livros||[]).slice(0,6).map(t=>({obra:String(t?.obra||"").slice(0,90),trecho:String(t?.trecho||"").slice(0,320)})).filter(t=>t.obra);
    ECO.l=ECO.l.filter(m=>!(m.falhou&&m.q===q)); // v1806: respondida, a tentativa que falhou sai do histórico
    ECO.l.push({id:Date.now().toString(36),q,em:new Date().toISOString(),r:resposta,por:rota.id,
      modo:window.DiarioAureaUI?.modoConselho?.()||"objetivo",
      motivo:rota.motivo,tickers:rota.tickers,privado:!!opt.dadosPrivados,livros:livros.length>0,...(opt.imagem?{imagens:(Array.isArray(opt.imagem)?opt.imagem:[opt.imagem]).map(x=>x.url)}:{})});
    ECO.l=ECO.l.slice(-20);
    let imagens=0;
    for(let i=ECO.l.length-1;i>=0;i--){const m=ECO.l[i],n=m.imagens?.length||(m.imagem?1:0);if(n&&(imagens+=n)>6){delete m.imagens;delete m.imagem;}}
  }catch(o){
    if(ECO.geracao===geracao&&syncOwner()===titular){
      ECO.err=controller.signal.aborted?"A análise demorou demais. Tente novamente.":String(o.message||o);
      ECO.rascunho=q;
      /* v1806: a pergunta não some do histórico quando a IA falha; fica marcada como sem resposta e fora do contexto da IA. */
      ECO.l=ECO.l.filter(m=>!(m.falhou&&m.q===q));
      ECO.l.push({id:Date.now().toString(36),q,em:new Date().toISOString(),r:{titulo:"Sem resposta",resumo:ECO.err},por:rota.id,falhou:1,tickers:rota.tickers,privado:!!opt.dadosPrivados,livros:false});
      ECO.l=ECO.l.slice(-20);
    }
  }finally{
    if(timer)clearTimeout(timer);
    if(ECO.geracao===geracao&&syncOwner()===titular){
      ECO.busy=0;ECO.rota=null;ECO.controller=null;ecoPaint();
      if(!ECO.err)setTimeout(()=>{if(ECO.geracao===geracao)document.querySelector(".eco-it")?.scrollIntoView({behavior:"smooth",block:"start"})},60);
    }
  }
}
function ecoPaint() {
  if (tab !== "mercado" || MKT.tab !== "eco") return;
  const e = document.getElementById("eco_tx"),
    t = e ? e.value : null,
    a = window.scrollY;
  render();
  const o = document.getElementById("eco_tx");
  (o && t != null && !ECO.busy && !ECO.rascunho && (o.value = t),
    window.scrollTo(0, a));
}
const ECO_DIR = {
  alta: ["▲", "g", "alta"],
  baixa: ["▼", "r", "baixa"],
  neutro: ["●", "mut", "neutro"],
  incerto: ["?", "am", "incerto"],
};
function ecoResp(e) {
  if (e.falhou) return `<div class="card eco-it" data-eco-id="${esc(e.id)}" data-eco-falhou="1"><div class="eco-q">${esc(e.q.length > 400 ? e.q.slice(0, 400) + "…" : e.q)}</div><p class="eco-p" role="note"><b>Sem resposta:</b> ${esc(e.r?.resumo || "a IA não respondeu.")} Envie de novo para tentar.</p><div class="eco-ac"><span class="sm mut">${esc(new Date(e.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</span><span><button class="btn s" data-eco="del" data-v="${esc(e.id)}" aria-label="Apagar">🗑</button></span></div></div>`; // v1806
  if (e.r && e.r.multi_v1530 && window.DiarioConselhoMultiV1530) return `<div class="card eco-it" data-eco-id="${esc(e.id)}"><div class="eco-q">${esc(e.q.length > 400 ? e.q.slice(0, 400) + "…" : e.q)}</div><div class="top" style="margin-top:8px"><b style="font-size:18px">${esc(e.r.titulo || "Conselho")}</b></div>${e.r.leitura_tecnica_v1845 && window.DiarioLeituraTecnica ? window.DiarioLeituraTecnica.html(e.r.leitura_tecnica_v1845, e.r) : ""}${window.DiarioConselhoMultiV1530.html(e.r, esc)}</div>`;
  const t = e.r || {},
    a = (o) =>
      o && o.length
        ? `<ul class="eco-ul">${o.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
        : "";
  return `<div class="card eco-it" data-eco-id="${esc(e.id)}">
  <div class="eco-q">${esc(e.q.length > 400 ? e.q.slice(0, 400) + "…" : e.q)}</div>
  <div class="top" style="margin-top:8px"><b style="font-size:18px">${esc(t.titulo || "Resposta")}</b><span class="eco-cf ${t.confianca === "alta" ? "g" : t.confianca === "média" ? "am" : "r"}">confiança ${esc(t.confianca || "–")}</span></div>
  ${t.analises_salvas_v1846 && window.DiarioAnalisesSalvas ? window.DiarioAnalisesSalvas.htmlLista(t.analises_salvas_v1846.tk) : ""}
  ${t.resposta_direta ? `<div class="eco-direta" role="note" style="margin:8px 0;padding:10px 12px;border-radius:12px;background:rgba(251,191,36,.10);border:1px solid rgba(251,191,36,.35)"><b class="sm" style="letter-spacing:.04em;text-transform:uppercase">Resposta direta</b><div style="margin-top:4px">${esc(t.resposta_direta)}</div></div>` : ""}
  ${t.leitura_tecnica_v1845 && window.DiarioLeituraTecnica ? window.DiarioLeituraTecnica.html(t.leitura_tecnica_v1845, t) : ""}
  ${t.resumo ? `<div class="eco-res">${esc(t.resumo)}</div>` : ""}
  ${(t.explicacao || []).map((o) => `<p class="eco-p">${esc(o)}</p>`).join("")}
  ${t.fatos && t.fatos.length ? `<h3>Fatos confirmados</h3>${a(t.fatos)}` : ""}
  ${
    t.impactos && t.impactos.length
      ? `<h3>Efeito nos mercados</h3><div class="eco-imp">${t.impactos
          .map((o) => {
            const s = ECO_DIR[o.direcao] || ECO_DIR.incerto;
            return `<div><b>${esc(o.mercado)}</b><span class="${s[1]}">${s[0]} ${s[2]}</span><div class="sm mut">${esc(o.porque)}</div></div>`;
          })
          .join("")}</div>`
      : ""
  }
  ${t.cenarios && t.cenarios.length ? `<h3>Cenários</h3>${t.cenarios.map((o) => `<div class="eco-cen"><div class="top"><b>${esc(o.nome)}</b>${o.probabilidade_pct!=null?`<b>${o.probabilidade_pct}%</b></div><div class="eco-pb"><i style="width:${o.probabilidade_pct}%"></i></div>`:"</div>"}<div class="sm">${esc(o.descricao)}</div>${o.gatilhos ? `<div class="sm mut">Confirma se: ${esc(o.gatilhos)}</div>` : ""}</div>`).join("")}` : ""}
  ${t.o_que_observar && t.o_que_observar.length ? `<h3>O que observar</h3>${a(t.o_que_observar)}` : ""}
  ${t.visoes && t.visoes.length ? `<h3>Como as escolas leem</h3>${t.visoes.map((o) => `<div class="sm" style="margin:4px 0"><b>${esc(o.escola)}:</b> ${esc(o.argumento)}</div>`).join("")}` : ""}
  ${t.contraponto ? `<div class="eco-ctr"><b>Contraponto</b><div class="sm">${esc(t.contraponto)}</div></div>` : ""}
  ${t.lacunas && t.lacunas.length && (t.livermore_v1531 || t.auditoria_v1531) ? `<h3>Lacunas</h3>${a(t.lacunas)}` : ""}
  ${window.DiarioLivermoreTecnico1531 ? window.DiarioLivermoreTecnico1531.blocoHtml(t, esc) : ""}
  ${t.glossario && t.glossario.length ? `<details class="eco-gl"><summary>Glossário (${t.glossario.length})</summary>${t.glossario.map((o) => `<div class="sm"><b>${esc(o.termo)}:</b> ${esc(o.significado)}</div>`).join("")}</details>` : ""}
  <div class="eco-ac"><span class="sm mut">${esc(new Date(e.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</span><span><button class="btn s" data-eco="pdf" data-v="${esc(e.id)}">📄 PDF</button> <button class="btn s" data-eco="del" data-v="${esc(e.id)}" aria-label="Apagar">🗑</button></span></div></div>`;
}
