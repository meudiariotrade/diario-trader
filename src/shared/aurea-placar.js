/* v1048 — Placar da Áurea: guarda no aparelho o gatilho e a invalidação de cada veredito
 * e confere depois, com o histórico diário já carregado, qual dos dois o preço atingiu primeiro.
 * Nada vai para o servidor; não há polling (só confere quando o ativo é consultado de novo). */
(function () {
  "use strict";
  const LIMITE = 120, PRAZO_DIAS = 60;
  const chave = (u) => {
    let dono = u || "anon";
    if (!u) try { dono = (typeof syncOwner === "function" && syncOwner()) || "anon"; } catch {}
    return "aurea_placar_v1048:" + dono;
  };
  const ler = (u) => { try { const v = JSON.parse(localStorage.getItem(chave(u)) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const salvar = (l, u) => { try { localStorage.setItem(chave(u), JSON.stringify(l.slice(-LIMITE))); return true; } catch { return false; } };

  function registrar(resposta, lente, dossie) {
    const v = resposta && resposta.veredito;
    if (!v || !dossie || !["alta", "baixa"].includes(v.direcao)) return;
    const g = Number(v.gatilho_preco), inv = Number(v.invalidacao_preco), p = Number(dossie.fechamento);
    if (!(g > 0 && inv > 0 && p > 0)) return;
    // Gatilho e invalidação precisam estar em lados opostos coerentes com a direção.
    if (v.direcao === "alta" ? !(g > inv) : !(g < inv)) return;
    const l = ler();
    if (l.some((x) => x.ticker === dossie.ticker && x.lente === lente && x.em === dossie.data && x.status === "aberto")) return;
    // v1492: id com sufixo aleatório (dois vereditos no mesmo milissegundo tinham o mesmo id).
    l.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ticker: dossie.ticker, lente: lente || "conselho", em: dossie.data, preco: p, direcao: v.direcao, gatilho: g, invalidacao: inv, status: "aberto" });
    salvar(l);
    // v1492 (Fase 4): cópia congelada no registro de cenários (1, 5 e 30 pregões). Este placar continua como estava.
    try {
      window.DiarioCentralMemoria?.registrarCenario?.({ origem: "aurea:" + (lente || "conselho"), tk: dossie.ticker, chave: "aurea:" + (lente || "conselho"), direcao: v.direcao === "alta" ? "alta" : "queda", referencia: { preco: p, data: dossie.data, fonte: "dossiê da Áurea" }, afirmacao: (v.direcao === "alta" ? "Alta" : "Queda") + " com gatilho em " + g + " e invalidação em " + inv });
    } catch {}
  }

  function avaliar(ticker, rows) {
    if (!Array.isArray(rows) || !rows.length) return;
    const l = ler();
    let mudou = false;
    const hoje = Date.now();
    for (const x of l) {
      if (x.status !== "aberto" || x.ticker !== ticker) continue;
      const desde = Date.parse(x.em + "T23:59:59Z");
      for (const r of rows) {
        if (!Array.isArray(r) || r[0] * 1000 <= desde) continue;
        const h = r[2], lo = r[3];
        const bateu = x.direcao === "alta" ? h >= x.gatilho : lo <= x.gatilho;
        const invalidou = x.direcao === "alta" ? lo <= x.invalidacao : h >= x.invalidacao;
        // Barra que toca os dois lados não define quem veio primeiro.
        if (bateu && invalidou) { x.status = "indefinido"; x.ate = new Date(r[0] * 1000).toISOString().slice(0, 10); mudou = true; break; }
        if (bateu || invalidou) { x.status = bateu ? "acerto" : "erro"; x.ate = new Date(r[0] * 1000).toISOString().slice(0, 10); mudou = true; break; }
      }
      if (x.status === "aberto" && hoje - desde > PRAZO_DIAS * 864e5) { x.status = "sem_desfecho"; mudou = true; }
    }
    if (mudou) salvar(l);
  }

  function resumo(lente) {
    const l = ler().filter((x) => !lente || x.lente === lente);
    const ac = l.filter((x) => x.status === "acerto").length, er = l.filter((x) => x.status === "erro").length;
    return { acertos: ac, erros: er, abertos: l.filter((x) => x.status === "aberto").length, total: l.length };
  }

  /* v1501: vereditos registrados antes do login (área comum "anon") vão uma vez para a conta que entrou.
   * Sem duplicar (mesmo id, ou mesmo ativo + lente + data) e sem perder: a área comum só é apagada depois que a conta
   * gravou. Com mais de 120 vereditos somados, ficam os 120 mais recentes, como já acontecia numa conta só. */
  function migrarDeLocal(uid) {
    if (!uid || uid === "anon" || uid === "local") return { ok: false, motivo: "sem_conta" };
    const origem = ler("anon");
    if (!origem.length) return { ok: true, movidos: 0, ignorados: 0 };
    const destino = ler(uid);
    const k = (x) => x.ticker + "|" + x.lente + "|" + x.em;
    const ids = new Set(destino.map((x) => x.id)), chaves = new Set(destino.map(k));
    const novos = origem.filter((x) => x && !ids.has(x.id) && !chaves.has(k(x))).map((x) => ({ ...x, migrado: "local" }));
    const junto = [...destino, ...novos].sort((a, b) => String(a.em).localeCompare(String(b.em)));
    if (!salvar(junto, uid)) return { ok: false, motivo: "sem_espaco" };
    try { localStorage.removeItem(chave("anon")); } catch {}
    return { ok: true, movidos: novos.length, ignorados: origem.length - novos.length };
  }

  window.DiarioPlacarAurea = Object.freeze({ registrar, avaliar, resumo, migrarDeLocal });
})();
