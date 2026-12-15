/**
 * DiarioTerminalSnapshot (v1571)
 * Camada compartilhada única de dados de mercado (Workers + dados-publicos).
 * Não depende de terminal.html, iframe ou DOM.
 * Regra de ouro: dado ausente NUNCA vira 0; dado vencido é marcado explicitamente.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.DiarioTerminalSnapshot = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const CF_V1 = 'https://diario-trader.lucianosilva43567.workers.dev/v1/';
  const CACHE_TTL_MS = 60 * 1000;

  const TTL = {
    AO_VIVO: 20 * 60 * 1000,       // 20 min para cotações / sentimento intradia
    DIARIO: 36 * 3600 * 1000,      // 36h para DI, fluxo B3, EWZ
    OFICIAL: 45 * 86400 * 1000     // 45d para Focus, IPCA, Arcabouço Fiscal
  };

  let memCache = null;
  let memCacheAt = 0;
  let inflight = null;

  function toNum(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function parseTsMs(ts) {
    if (ts == null || ts === '') return null;
    if (typeof ts === 'number' && Number.isFinite(ts)) {
      return ts > 1e12 ? ts : ts * 1000;
    }
    const s = String(ts).trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Date.parse(s + 'T18:00:00-03:00');
    if (/^\d{4}-\d{2}$/.test(s)) return Date.parse(s + '-15T18:00:00-03:00');
    const p = Date.parse(s);
    return Number.isFinite(p) ? p : null;
  }

  function avaliarSinal(valor, opts) {
    const o = opts || {};
    const agoraMs = Number.isFinite(o.agoraMs) ? o.agoraMs : Date.now();
    const ttlMs = Number.isFinite(o.ttlMs) ? o.ttlMs : TTL.AO_VIVO;
    const num = toNum(valor);
    const tsMs = parseTsMs(o.ts);
    const tsIso = tsMs ? new Date(tsMs).toISOString() : (o.ts ? String(o.ts) : null);

    if (num === null) {
      return {
        disponivel: false,
        valido: false,
        vencido: false,
        divergente: false,
        valor: null,
        varPct: toNum(o.varPct),
        fonte: o.fonte || null,
        ts: tsIso,
        idadeSeg: tsMs ? Math.max(0, Math.round((agoraMs - tsMs) / 1000)) : null,
        motivo: 'indisponivel'
      };
    }

    const idadeMs = tsMs ? Math.max(0, agoraMs - tsMs) : null;
    const vencido = idadeMs !== null ? idadeMs > ttlMs : false;

    return {
      disponivel: true,
      valido: !vencido,
      vencido,
      divergente: false,
      valor: num,
      varPct: toNum(o.varPct),
      fonte: o.fonte || null,
      ts: tsIso,
      idadeSeg: idadeMs !== null ? Math.round(idadeMs / 1000) : null,
      motivo: vencido ? 'vencido' : 'ok'
    };
  }

  function reconciliarFontes(primaria, secundaria, opts) {
    const o = opts || {};
    const tol = Number.isFinite(o.tolerancia) ? o.tolerancia : 0.05;
    const a = primaria && typeof primaria === 'object' ? primaria : avaliarSinal(null);
    const b = secundaria && typeof secundaria === 'object' ? secundaria : avaliarSinal(null);

    if (!a.disponivel && !b.disponivel) return a;
    if (a.disponivel && !b.disponivel) return a;
    if (!a.disponivel && b.disponivel) return b;

    const tsA = parseTsMs(a.ts) || 0;
    const tsB = parseTsMs(b.ts) || 0;
    const diff = Math.abs(a.valor - b.valor);
    const rel = Math.max(Math.abs(a.valor), Math.abs(b.valor), 1);
    const divergente = (diff / rel) > tol && diff > 1e-4;

    const vencedor = (b.valido && !a.valido) || (tsB > tsA && b.valido) ? b : a;
    return Object.assign({}, vencedor, {
      divergente,
      divergencia: divergente ? {
        valorA: a.valor, fonteA: a.fonte, tsA: a.ts,
        valorB: b.valor, fonteB: b.fonte, tsB: b.ts,
        diferenca: Number(diff.toFixed(4))
      } : null
    });
  }

  function acharCotacao(lista, nomes) {
    if (!Array.isArray(lista)) return null;
    const alvos = nomes.map((n) => String(n).toUpperCase());
    return lista.find((it) => {
      const s = String(it?.s || it?.simbolo || it?.ticker || '').toUpperCase();
      const n = String(it?.n || it?.nome || '').toUpperCase();
      return alvos.includes(s) || alvos.includes(n);
    }) || null;
  }

  function normalizarSnapshot(raw, agoraMs) {
    const now = Number.isFinite(agoraMs) ? agoraMs : Date.now();
    const r = raw || {};
    const cotIdx = r.cotIdx?.itens || r.cotIdx?.dados || r.cotIdx || [];
    const cotFx = r.cotFx?.itens || r.cotFx?.dados || r.cotFx || [];
    const cotCmd = r.cotCmd?.itens || r.cotCmd?.dados || r.cotCmd || [];
    const cotJur = r.cotJur?.itens || r.cotJur?.dados || r.cotJur || [];
    const cotCri = r.cotCri?.itens || r.cotCri?.dados || r.cotCri || [];

    const tsMacro = r.cotFx?.consultadoEm || r.cotIdx?.consultadoEm || r.cotCmd?.consultadoEm || null;

    const pick = (arr, nomes, fonte, ttlMs, tsFallback) => {
      const it = acharCotacao(arr, nomes);
      if (!it) return avaliarSinal(null, { agoraMs: now, fonte, ttlMs });
      return avaliarSinal(it.p ?? it.preco ?? it.valor ?? it.ultimo, {
        agoraMs: now,
        ttlMs,
        varPct: it.v ?? it.var_pct ?? it.varPct,
        fonte: it.fonte || fonte,
        ts: it.ts || it.consultadoEm || tsFallback || tsMacro
      });
    };

    // Macro Global
    const dxy = pick(cotFx, ['DXY', 'DX-Y.NYB'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const us10yLive = pick(cotJur, ['US10Y', 'US10A', '^TNX'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const sp500 = pick(cotIdx, ['SPX', 'S&P 500', '^GSPC'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const vix = pick(cotIdx, ['VIX', '^VIX'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const ibov = pick(cotIdx, ['IBOV', '^BVSP'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const usdbrl = pick(cotFx, ['USD/BRL', 'USDBRL', 'BRL=X'], 'Cloudflare /v1/macro', TTL.AO_VIVO);

    // Brasil: Selic, DI, NTN-B, IPCA, Focus
    const juros = r.juros || {};
    const mfBr = r.macroFiscal?.brasil || {};
    const selicJuros = avaliarSinal(juros.selic?.v ?? juros.selic?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'Cloudflare /v1/juros', ts: juros.selic?.data || juros.consultadoEm
    });
    const selicMf = avaliarSinal(mfBr.selic_meta?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-fiscal.json', ts: mfBr.selic_meta?.data || r.macroFiscal?.gerado_em
    });
    if (mfBr.selic_meta?.vigente_ate) selicMf.vigenteAte = mfBr.selic_meta.vigente_ate;
    const selic = reconciliarFontes(selicJuros, selicMf, { tolerancia: 0.01 });

    const ipcaBcb = avaliarSinal(mfBr.ipca_12m?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-fiscal.json (BCB)', ts: mfBr.ipca_12m?.data || r.macroFiscal?.gerado_em
    });
    const brMg = r.macroGlobal?.paises?.['076'] || null;
    const ipcaBis = brMg?.infl ? avaliarSinal(brMg.infl.v, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-global.json (BIS)', ts: brMg.infl.per
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'macro-global.json (BIS)' });
    const ipca12 = reconciliarFontes(ipcaBcb, ipcaBis, { tolerancia: 0.01 });

    const jrExPostBcb = avaliarSinal(mfBr.juro_real_expost, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'Fisher (BCB Selic/IPCA)', ts: mfBr.ipca_12m?.data || r.macroFiscal?.gerado_em
    });
    const jrExPostBis = brMg?.juroReal ? avaliarSinal(brMg.juroReal.v, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: brMg.juroReal.fonte || 'macro-global.json (BIS)', ts: brMg.juroReal.per
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'macro-global.json (BIS)' });
    const juroRealExPost = reconciliarFontes(jrExPostBcb, jrExPostBis, { tolerancia: 0.01 });

    const exAnteRaw = mfBr.juro_real_exante;
    const juroRealExAnte = (exAnteRaw && exAnteRaw.disponivel && exAnteRaw.valor != null)
      ? avaliarSinal(exAnteRaw.valor, {
          agoraMs: now, ttlMs: TTL.OFICIAL, fonte: exAnteRaw.fonte || 'Focus 12m (Fisher)', ts: exAnteRaw.data_expectativa || r.macroFiscal?.gerado_em
        })
      : avaliarSinal(null, { agoraMs: now, fonte: 'Focus 12m (Fisher)' });
    const ntnb = avaliarSinal(mfBr.ntnb_real?.valor, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'macro-fiscal.json', ts: mfBr.ntnb_real?.data || r.macroFiscal?.gerado_em
    });

    const curva = Array.isArray(juros.curva) ? juros.curva : [];
    const diCurto = curva[0] ? avaliarSinal(curva[0].taxa, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/juros', ts: juros.consultadoEm
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'Cloudflare /v1/juros' });
    const diLongo = curva.length > 1 ? avaliarSinal(curva[curva.length - 1].taxa, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/juros', ts: juros.consultadoEm
    }) : avaliarSinal(null, { agoraMs: now, fonte: 'Cloudflare /v1/juros' });
    const inclinacaoPb = (diCurto.disponivel && diLongo.disponivel)
      ? avaliarSinal(Math.round((diLongo.valor - diCurto.valor) * 100), {
          agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Curva DI', ts: juros.consultadoEm
        })
      : avaliarSinal(null, { agoraMs: now, fonte: 'Curva DI' });

    const focusSeries = r.focusIpca?.series || {};
    const focusLast = (yr) => {
      const arr = Array.isArray(focusSeries[yr]) ? focusSeries[yr] : [];
      const u = arr[arr.length - 1];
      return u ? avaliarSinal(u.v ?? u.valor ?? u[1], {
        agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'focus-ipca.json', ts: u.d || u.data || r.focusIpca?.gerado
      }) : avaliarSinal(null, { agoraMs: now, fonte: 'focus-ipca.json' });
    };

    // Commodities
    const brent = pick(cotCmd, ['BRENT', 'BZ=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const wti = pick(cotCmd, ['WTI', 'CL=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const minerio = pick(cotCmd, ['FEF', 'MINERIO', 'MINÉRIO'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const ouro = pick(cotCmd, ['OURO', 'GOLD', 'GC=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);
    const cobre = pick(cotCmd, ['COBRE', 'COPPER', 'HG=F'], 'Cloudflare /v1/macro', TTL.AO_VIVO);

    // Fiscal (5 pilares)
    const arc = r.arcabouco || {};
    const tf = arc.termometro_fiscal || {};
    const fiscalScore = avaliarSinal(tf.score, {
      agoraMs: now, ttlMs: TTL.OFICIAL, fonte: 'arcabouco-fiscal.json', ts: arc.gerado_em || arc.atualizado_em
    });
    const fiscalPilares = Array.isArray(tf.componentes) ? tf.componentes.map((p) => ({
      nome: p.nome || '',
      dado: p.dado || '',
      score: toNum(p.score),
      faixa: p.faixa_pilar || ''
    })) : [];

    // Sentimento & Extremos
    const snt = r.sentimento || {};
    const tsSnt = snt.consultadoEm || snt.atualizado_em || null;
    const sentB3 = avaliarSinal(snt.b3?.score ?? snt.b3, { agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/sentimento', ts: tsSnt });
    const sentEua = avaliarSinal(snt.eua?.score ?? snt.eua, { agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/sentimento', ts: tsSnt });
    const sentCripto = avaliarSinal(snt.cripto?.score ?? snt.cripto, { agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/sentimento', ts: tsSnt });

    // Fluxo Estrangeiro B3 & EWZ
    const fl = r.fluxo || {};
    const flUlt = fl.ultimo || {};
    const flEstDia = avaliarSinal(flUlt.est, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/fluxo', ts: flUlt.data || fl.consultadoEm
    });
    const flEstMes = avaliarSinal(fl.mes, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/fluxo', ts: flUlt.data || fl.consultadoEm
    });
    const ewz = r.ewz || {};
    const ewzSpot = avaliarSinal(ewz.spot ?? ewz.preco, {
      agoraMs: now, ttlMs: TTL.AO_VIVO, fonte: 'Cloudflare /v1/ewz', ts: ewz.consultadoEm
    });
    const ewzIv30 = avaliarSinal(ewz.vol?.iv30 != null ? Number(ewz.vol.iv30) * 100 : null, {
      agoraMs: now, ttlMs: TTL.DIARIO, fonte: 'Cloudflare /v1/ewz', ts: ewz.consultadoEm
    });

    // Eventos (Agenda)
    const agEvs = Array.isArray(r.agenda?.eventos) ? r.agenda.eventos.slice(0, 12) : [];

    const sinaisMonitorados = [
      dxy, us10yLive, sp500, vix, ibov, usdbrl,
      selic, ipca12, diCurto, diLongo, ntnb,
      brent, minerio, ouro,
      fiscalScore, sentB3, sentEua, sentCripto,
      flEstDia, ewzSpot
    ];
    const sinaisDisponiveis = sinaisMonitorados.filter((s) => s.disponivel).length;
    const sinaisVencidos = sinaisMonitorados.filter((s) => s.vencido).length;
    const sinaisDivergentes = sinaisMonitorados.filter((s) => s.divergente).length;
    const coberturaPct = Math.round((sinaisDisponiveis / sinaisMonitorados.length) * 100);
    const confianca = coberturaPct >= 75 && sinaisVencidos === 0 ? 'alta' : (coberturaPct >= 45 ? 'media' : 'baixa');

    const snap = {
      versao: 'v1571',
      geradoEm: new Date(now).toISOString(),
      qualidade: {
        coberturaPct,
        sinaisDisponiveis,
        sinaisEsperados: sinaisMonitorados.length,
        sinaisVencidos,
        sinaisDivergentes,
        confianca
      },
      macroGlobal: { dxy, us10y: us10yLive, sp500, vix, ibov, usdbrl },
      brasil: {
        selic, ipca12, ntnb,
        juroRealExPost,
        juroRealExAnte,
        diCurto: Object.assign({}, diCurto, { vertice: curva[0]?.rotulo || curva[0]?.contrato || null }),
        diLongo: Object.assign({}, diLongo, { vertice: curva[curva.length - 1]?.rotulo || curva[curva.length - 1]?.contrato || null }),
        inclinacaoPb,
        focusIpca: { y2026: focusLast('2026'), y2027: focusLast('2027'), y2028: focusLast('2028') }
      },
      commodities: { brent, wti, minerio, ouro, cobre },
      fiscal: {
        score: fiscalScore,
        faixa: tf.faixa || null,
        rtnMudou: Boolean(arc.rtn_mudou),
        pilares: fiscalPilares
      },
      sentimento: {
        b3: Object.assign({}, sentB3, { label: snt.b3?.label || null }),
        eua: Object.assign({}, sentEua, { label: snt.eua?.label || null }),
        cripto: Object.assign({}, sentCripto, { label: snt.cripto?.label || null }),
        extremos: Array.isArray(r.extremos?.indices) ? r.extremos.indices : []
      },
      fluxo: {
        estrangeiroUltimo: flEstDia,
        estrangeiroMes: flEstMes,
        diasSeguidos: toNum(fl.dias_seguidos),
        sentido: fl.sentido || null,
        ewzSpot,
        ewzIv30
      },
      eventos: {
        disponivel: Array.isArray(r.agenda?.eventos),
        ts: r.agenda?.consultadoEm || null,
        proximos: agEvs
      },
      bruto: {
        sentimento: r.sentimento || null,
        agenda: r.agenda || null,
        juros: r.juros || null,
        fluxo: r.fluxo || null,
        ewz: r.ewz || null,
        arcabouco: r.arcabouco || null
      }
    };

    snap.resumoCompacto = function () {
      const fmtS = (lbl, s, suf) => {
        if (!s || !s.disponivel) return `${lbl}: INDISPONÍVEL`;
        const tag = s.vencido ? ' [VENCIDO]' : (s.divergente ? ' [DIVERGENTE]' : '');
        const vp = s.varPct != null ? ` (${s.varPct >= 0 ? '+' : ''}${s.varPct.toFixed(2)}%)` : '';
        return `${lbl}: ${s.valor}${suf || ''}${vp}${tag}`;
      };
      return {
        geradoEm: snap.geradoEm,
        confianca: snap.qualidade.confianca,
        coberturaPct: snap.qualidade.coberturaPct,
        linhas: [
          [fmtS('DXY', dxy, ''), fmtS('US10Y', us10yLive, '%'), fmtS('S&P 500', sp500, ''), fmtS('VIX', vix, '')].join(' | '),
          [fmtS('IBOV', ibov, ''), fmtS('USD/BRL', usdbrl, ''), fmtS('Selic', selic, '%'), fmtS('DI Curto', diCurto, '%'), fmtS('DI Longo', diLongo, '%')].join(' | '),
          [fmtS('Brent', brent, ''), fmtS('Minério', minerio, ''), fmtS('Ouro', ouro, '')].join(' | '),
          `Fiscal: ${fiscalScore.disponivel ? `${fiscalScore.valor}/100 (${snap.fiscal.faixa || 'N/D'}${snap.fiscal.rtnMudou ? ' · NOVIDADE RTN' : ''})` : 'INDISPONÍVEL'} | Sentimento B3=${sentB3.disponivel ? sentB3.valor : 'N/D'} EUA=${sentEua.disponivel ? sentEua.valor : 'N/D'} Cripto=${sentCripto.disponivel ? sentCripto.valor : 'N/D'}`,
          `Fluxo Estrangeiro B3: ${flEstDia.disponivel ? `${flEstDia.valor} mi (mês ${flEstMes.disponivel ? flEstMes.valor + ' mi' : 'N/D'}, ${snap.fluxo.diasSeguidos ?? '?'}d ${snap.fluxo.sentido || ''})` : 'INDISPONÍVEL'} | ${fmtS('EWZ', ewzSpot, ' USD')}`
        ]
      };
    };

    return snap;
  }

  async function safeFetchJson(url, timeoutMs) {
    if (typeof fetch !== 'function') return null;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 9000) : null;
    try {
      const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      if (t) clearTimeout(t);
    }
  }

  async function carregar(opts) {
    const force = Boolean(opts && opts.force);
    const now = Date.now();
    if (!force && memCache && (now - memCacheAt) < CACHE_TTL_MS) return memCache;
    if (!force && inflight) return inflight;

    inflight = (async () => {
      const [cotIdx, cotFx, cotCmd, cotJur, juros, sentimento, extremos, fluxo, ewz, agenda, arcabouco, focusIpca, macroFiscal] = await Promise.all([
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=idx', 9000),
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=fx', 9000),
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=cmd', 9000),
        safeFetchJson(CF_V1 + 'macro?modo=cotacoes&aba=jur', 9000),
        safeFetchJson(CF_V1 + 'juros', 9000),
        safeFetchJson(CF_V1 + 'sentimento', 9000),
        safeFetchJson(CF_V1 + 'extremos', 9000),
        safeFetchJson(CF_V1 + 'fluxo', 9000),
        safeFetchJson(CF_V1 + 'ewz', 9000),
        safeFetchJson(CF_V1 + 'agenda?semana=0', 9000),
        safeFetchJson('dados-publicos/arcabouco-fiscal.json', 6000),
        safeFetchJson('dados-publicos/focus-ipca.json', 6000),
        safeFetchJson('dados-publicos/macro-fiscal.json', 6000)
      ]);
      const snap = normalizarSnapshot({
        cotIdx, cotFx, cotCmd, cotJur, juros, sentimento, extremos, fluxo, ewz, agenda, arcabouco, focusIpca, macroFiscal
      }, Date.now());
      memCache = snap;
      memCacheAt = Date.now();
      return snap;
    })();

    try {
      return await inflight;
    } finally {
      inflight = null;
    }
  }

  function peek() {
    return memCache;
  }

  return Object.freeze({
    VERSION: 'v1571',
    TTL,
    avaliarSinal,
    reconciliarFontes,
    normalizarSnapshot,
    carregar,
    peek
  });
});
