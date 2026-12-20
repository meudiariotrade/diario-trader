/* v1657 — Configurações organizadas por tema (pedido do dono do app).
   A tela "mais" é montada por vários módulos (vMais embrulhada, #dt414-settings, Atalhos do iPhone, Modo do
   aplicativo, backups, diagnóstico). Este módulo não muda nenhum deles: só agrupa o que já foi desenhado em
   sub-abas internas (div role="tablist", §10.4) e esconde o que ficou repetido. Nada é apagado.
   Roda de forma síncrona no fim do desenho (diario:render / TraderUI.onRender) e num MutationObserver para os
   blocos que chegam depois (Atalhos, backups). Sem timers. */
(function (w, d) {
  "use strict";
  if (!d || w.DiarioConfigAbas) return;

  const ABAS = [
    ["conta", "Conta e sincronização", "Login, sincronização entre aparelhos e backups."],
    ["alertas", "Alertas e atalhos", "Avisos de preço e eventos, notificações e atalhos do iPhone."],
    ["preferencias", "Aparência", "Modo do aplicativo, tema, cores, tela inicial e densidade."],
    ["seguranca", "Segurança e privacidade", "Bloqueio do app, privacidade e termos."],
    ["sistema", "Status do sistema", "Fontes de dados, IA, avisos e diagnóstico deste aparelho."],
    ["gestao", "Gestão e plano", "Mesa proprietária, plano de transição e quem acompanha você."],
  ];
  // Atalhos para as ferramentas internas (o clique é tratado pelo ouvinte data-dt414-go de recuperacao-v414).
  const LINKS = {
    conta: [["conta", "Conta e sincronização", "Entrar, sincronizar e restaurar backup"]],
    seguranca: [["termos", "Privacidade e termos", "Seus dados, termos de uso e privacidade"]],
    sistema: [["status", "Status do sistema", "Fontes de dados, IA e avisos"]],
    gestao: [
      ["mesa", "Mesa proprietária e regras", "Regras da mesa, metas e limites"],
      ["carreira", "Plano de transição", "Plano para sair da CLT com segurança"],
    ],
  };
  // Ao voltar de uma ferramenta interna, abre a sub-aba de onde ela saiu.
  const VOLTA = { conta: "conta", import: "conta", status: "sistema", termos: "seguranca", mesa: "gestao", carreira: "gestao", "mercado:al": "alertas" };
  // Blocos que vêm com título (h2): o título decide a sub-aba do grupo inteiro.
  const POR_TITULO = [
    [/^apar[eê]ncia/i, "preferencias"],
    [/^no computador/i, "preferencias"],
    [/^densidade/i, "preferencias"],
    [/^bloqueio/i, "seguranca"],
    [/atalhos da siri/i, "alertas"],
    [/^parceiro/i, "gestao"],
    [/^modo fam[ií]lia/i, "gestao"],
  ];
  // Blocos soltos reconhecidos pelo id/classe.
  const POR_ELEMENTO = [
    ["#ms-modo", "preferencias"],
    ["#inicard", "preferencias"],
    [".m355-alerts-link", "alertas"],
    ["#atl842", "alertas"],
    ["#v512-bk", "conta"],
    ["#diagnostico-contexto", "sistema"],
    ["#lkc", "seguranca"],
  ];
  // Fica fora das sub-abas (escondido, nunca apagado): o cartão antigo de atalhos (vira os botões das sub-abas),
  // o título "Preferências" (cada sub-aba tem o seu) e a Máquina do Tempo (é do Mercado: Mercado › Tempo).
  const FORA = ["#dt414-settings", ".mt1341-mais-link", ".platform-area"];
  // Ordem dentro de cada sub-aba, mesmo quando um bloco chega depois (Atalhos do iPhone, backups).
  const ORDEM = ["#ms-modo", '[data-cfg-bloco^="Aparência"]', '[data-cfg-bloco^="No computador"]', "#inicard", '[data-cfg-bloco^="Densidade"]',
    ".m355-alerts-link", "#atl842", '[data-cfg-bloco^="Atalhos da Siri"]', '[data-cfg-bloco^="Parceiro"]', '[data-cfg-bloco^="Modo fam"]'];
  const posicao = (el) => { const i = ORDEM.findIndex((sel) => el.matches(sel)); return i < 0 ? ORDEM.length : i; };
  function coloca(alvo, el) {
    const k = posicao(el);
    const depois = [...alvo.children].find((n) => n !== el && posicao(n) > k);
    depois ? alvo.insertBefore(el, depois) : alvo.appendChild(el);
  }

  let abaAtual = "conta";
  let ultimaRota = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function rotaAtual() {
    try {
      if (typeof tab !== "string") return "";
      return tab === "mercado" ? "mercado:" + (typeof MKT === "object" && MKT ? MKT.tab : "") : tab;
    } catch {
      return "";
    }
  }
  const appVivo = () => d.querySelector("#app:not(.v503-fantasma)");
  const container = () => appVivo()?.querySelector(".dt395-native-mais") || null;

  function abaDoElemento(el) {
    for (const [sel, aba] of POR_ELEMENTO) if (el.matches(sel) || el.querySelector(sel)) return aba;
    return null;
  }
  function abaDoTitulo(h2) {
    const t = (h2.textContent || "").replace(/\s+/g, " ").trim();
    for (const [re, aba] of POR_TITULO) if (re.test(t)) return aba;
    return "preferencias"; // título novo e desconhecido: fica em Aparência (nada some)
  }
  const ehFora = (el) => FORA.some((sel) => el.matches(sel));
  // Grupos fechados do Modo simples não se aplicam dentro das sub-abas.
  function limpaSimples(el) {
    for (const n of [el, ...el.querySelectorAll("[data-ms-fechado],[data-ms-grupo]")]) {
      if (n.dataset?.msFechado) delete n.dataset.msFechado;
      if (n.dataset?.msGrupo) {
        delete n.dataset.msGrupo;
        n.removeAttribute("role");
        n.removeAttribute("tabindex");
        n.removeAttribute("aria-expanded");
      }
    }
  }

  function montaCabecalho() {
    const box = d.createElement("div");
    box.id = "cfg1657";
    box.className = "cfg1657";
    const abas = ABAS.map(
      ([id, nome]) =>
        `<button type="button" role="tab" id="cfg1657-t-${id}" data-cfg-aba="${id}" aria-controls="cfg1657-p-${id}" aria-selected="false" tabindex="-1">${esc(nome)}</button>`,
    ).join("");
    const paineis = ABAS.map(([id, nome, sub]) => {
      const links = (LINKS[id] || [])
        .map(
          ([rota, t, s]) =>
            `<button type="button" class="cfg1657-link" data-dt414-go="${rota}"><span><b>${esc(t)}</b><small>${esc(s)}</small></span><span aria-hidden="true">›</span></button>`,
        )
        .join("");
      return `<div role="tabpanel" id="cfg1657-p-${id}" class="cfg1657-painel" aria-labelledby="cfg1657-t-${id}" tabindex="0" hidden><p class="cfg1657-ph">${esc(sub)}</p>${links ? `<div class="cfg1657-links">${links}</div>` : ""}<div class="cfg1657-blocos"></div></div>`;
    }).join("");
    box.innerHTML = `<header class="cfg1657-head"><h1>Configurações</h1><p>Escolha um tema. Cada parte do aplicativo fica no seu lugar.</p></header><div class="cfg1657-tabs" role="tablist" aria-label="Temas de Configurações">${abas}</div>${paineis}`;
    return box;
  }

  function mostra(aba, foco) {
    const box = d.getElementById("cfg1657");
    if (!box || !ABAS.some(([id]) => id === aba)) return;
    abaAtual = aba;
    box.dataset.aba = aba;
    for (const b of box.querySelectorAll('[role="tab"]')) {
      const on = b.dataset.cfgAba === aba;
      if (b.getAttribute("aria-selected") !== String(on)) b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle("on", on);
      if (on && foco) b.focus();
    }
    for (const p of box.querySelectorAll(".cfg1657-painel")) {
      const on = p.id === "cfg1657-p-" + aba;
      if (p.hidden === on) p.hidden = !on;
    }
  }

  let ocupado = false;
  function organiza() {
    if (rotaAtual() !== "mais") return;
    const c = container();
    if (!c || ocupado) return;
    ocupado = true;
    try {
      let box = c.querySelector(":scope > #cfg1657");
      if (!box) {
        box = montaCabecalho();
        c.prepend(box);
      } else if (c.firstElementChild !== box) c.prepend(box);
      c.classList.add("cfg1657-on");
      const destino = (aba) => box.querySelector("#cfg1657-p-" + aba + " .cfg1657-blocos");
      const filhos = [...c.children];
      for (let i = 0; i < filhos.length; i++) {
        const el = filhos[i];
        if (el === box || el.parentElement !== c || el.hasAttribute("data-cfg1657-fora")) continue;
        if (ehFora(el)) {
          el.setAttribute("data-cfg1657-fora", "");
          el.hidden = true;
          continue;
        }
        // Título "Preferências" + a frase logo abaixo: cada sub-aba já tem o seu título.
        if (el.tagName === "H1") {
          el.setAttribute("data-cfg1657-fora", "");
          el.hidden = true;
          const p = el.nextElementSibling;
          if (p && p.tagName === "P" && p.classList.contains("mut")) {
            p.setAttribute("data-cfg1657-fora", "");
            p.hidden = true;
          }
          continue;
        }
        if (el.tagName === "H2") {
          const sec = d.createElement("section");
          sec.className = "cfg1657-bloco";
          const grupo = [el];
          let j = i + 1;
          for (; j < filhos.length; j++) {
            const n = filhos[j];
            if (n.tagName === "H2" || n.tagName === "H1" || n === box || ehFora(n) || (abaDoElemento(n) && !n.matches("#lkc"))) break;
            grupo.push(n);
          }
          i = j - 1;
          const aba = abaDoTitulo(el);
          sec.dataset.cfgBloco = (el.textContent || "").trim().slice(0, 40);
          for (const n of grupo) {
            limpaSimples(n);
            sec.appendChild(n);
          }
          coloca(destino(aba), sec);
          continue;
        }
        const aba = abaDoElemento(el) || "preferencias";
        limpaSimples(el);
        coloca(destino(aba), el);
      }
      // O diagnóstico de fontes é posto no fim do #app (fora da lista): vai para Status do sistema.
      const diag = appVivo()?.querySelector("#diagnostico-contexto");
      if (diag && !box.contains(diag)) coloca(destino("sistema"), diag);
      // Quantos blocos cada sub-aba tem: com 3 ou mais o PC usa duas colunas corridas (sem buraco ao lado de um bloco alto).
      for (const b of box.querySelectorAll(".cfg1657-blocos")) {
        const n = String(b.children.length);
        if (b.dataset.n !== n) b.dataset.n = n;
      }
      mostra(abaAtual, false);
    } finally {
      ocupado = false;
    }
  }

  function aoDesenhar() {
    const r = rotaAtual();
    if (r === "mais" && ultimaRota !== "mais") abaAtual = VOLTA[ultimaRota] || "conta";
    if (r) ultimaRota = r;
    organiza();
  }

  d.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest?.("#cfg1657 [data-cfg-aba]");
      if (!b) return;
      e.preventDefault();
      mostra(b.dataset.cfgAba, false);
    },
    false,
  );
  d.addEventListener("keydown", (e) => {
    const b = e.target.closest?.("#cfg1657 [role=tab]");
    if (!b) return;
    const ids = ABAS.map(([id]) => id);
    let k = ids.indexOf(b.dataset.cfgAba);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") k = (k + 1) % ids.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") k = (k - 1 + ids.length) % ids.length;
    else if (e.key === "Home") k = 0;
    else if (e.key === "End") k = ids.length - 1;
    else return;
    e.preventDefault();
    mostra(ids[k], true);
  });

  // Blocos que chegam depois do desenho (Atalhos do iPhone, backups, diagnóstico).
  let marcado = false;
  const obs = typeof MutationObserver === "function"
    ? new MutationObserver(() => {
        if (marcado || ocupado || rotaAtual() !== "mais") return;
        marcado = true;
        queueMicrotask(() => {
          marcado = false;
          organiza();
        });
      })
    : null;
  let observado = null;
  function liga() {
    const app = d.getElementById("app");
    if (obs && app && app !== observado) {
      obs.disconnect();
      obs.observe(app, { childList: true, subtree: true });
      observado = app;
    }
  }

  w.addEventListener("diario:render", () => {
    liga();
    aoDesenhar();
  });
  d.addEventListener("diario:render", aoDesenhar);
  if (w.TraderUI?.onRender) w.TraderUI.onRender("config-abas-v1657", () => aoDesenhar());
  d.readyState === "loading" ? d.addEventListener("DOMContentLoaded", () => { liga(); aoDesenhar(); }, { once: true }) : (liga(), aoDesenhar());

  w.DiarioConfigAbas = Object.freeze({ organiza, mostra, abas: ABAS.map(([id, nome]) => ({ id, nome })), atual: () => abaAtual });
})(typeof window !== "undefined" ? window : globalThis, typeof document !== "undefined" ? document : null);
