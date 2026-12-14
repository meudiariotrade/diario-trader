/**
 * v1324 — Alertas inteligentes automáticos no Telegram (Cloudflare Worker, zero Supabase):
 *  1) Plantão de Notícia Urgente (Breaking News do /v1/mesa com nota >= 85, máx. 4/dia)
 *  2) Lembrete Pré-Dado Macro (8–20 min antes de indicadores relevantes BR/EUA na agenda)
 *  3) Alerta de Volatilidade Intraday (Dólar, EWZ, WIN, S&P 500, Bitcoin fora do padrão)
 *  4) Fatos Relevantes CVM / Comunicados dos ativos monitorados (/v1/cvm-docs)
 *
 * Todas as mensagens usam deduplicação estrita no KV (env.NEWS_CACHE) e limites diários anti-spam.
 */

const KV_PREF = 'diario:tg:v1324:';
export const KV_WATCHLIST_CVM = 'diario:tg:cvm:tickers:v1';
const DEFAULT_RAIZES_CVM = ['PETR', 'VALE', 'ITUB', 'BBDC', 'BBAS', 'WEGE', 'B3SA', 'ABEV', 'PRIO', 'ELET', 'SUZB', 'RENT', 'SBSP', 'BPAC', 'RDOR'];
const MAX_PLANTAO_DIA = 4;
const MAX_CVM_DIA = 6;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const lista = (v) => (Array.isArray(v) ? v : []);
const diaSp = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const horaSp = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const minSp = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return +p.hour * 60 + +p.minute;
};

/* ---------- 1) Plantão de Notícia Urgente ---------- */
export function detectarPlantoes(mesa, agora = Date.now(), minNota = 85) {
  const corte = agora - 45 * 60e3;
  return lista(mesa?.itens)
    .filter((x) => {
      if (!x) return false;
      const nota = Number(x.nota || 0);
      const ts = Date.parse(x.ultima || x.primeira || '');
      const tit = String(x.ia?.titulo_pt || x.titulo || '').trim();
      return nota >= minNota && Number.isFinite(ts) && ts >= corte && tit.length >= 12;
    })
    .sort((a, b) => (Number(b.nota) || 0) - (Number(a.nota) || 0))
    .slice(0, 3)
    .map((x) => ({
      id: String(x.id || x.titulo || '').slice(0, 80),
      nota: Number(x.nota || 0),
      titulo: String(x.ia?.titulo_pt || x.titulo || '').trim(),
      resumo: String(x.ia?.resumo_pt || x.resumo || '').trim().slice(0, 260),
      fonte: String(x.fonte || (Array.isArray(x.fontes) && x.fontes[0]?.nome) || '').trim(),
      ts: Date.parse(x.ultima || x.primeira || agora),
    }));
}

export function formatarPlantao(p) {
  const L = [
    `🚨 <b>Plantão de Mercado · Urgente (Nota ${esc(p.nota)})</b>`,
    '',
    `<b>${esc(p.titulo)}</b>`,
  ];
  if (p.resumo && p.resumo !== p.titulo) L.push(esc(p.resumo));
  L.push('', `<i>${p.fonte ? esc(p.fonte) + ' · ' : ''}${esc(horaSp(p.ts))} (Brasília) · Radar Diário de Trader</i>`);
  return L.join('\n');
}

/* ---------- 2) Lembrete Pré-Dado Macro (8–20 min antes) ---------- */
const RE_MACRO_FORTE = /\b(payroll|cpi|pce|ppi|fomc|fed|copom|selic|ipca|ibc-br|pib|gdp|juros|infla[çc][aã]o|desemprego|ism|pmi)\b/i;

const BANDEIRA_PRE = Object.freeze({ BR: '🇧🇷', US: '🇺🇸', EU: '🇪🇺', DE: '🇩🇪', CN: '🇨🇳', GB: '🇬🇧', JP: '🇯🇵', CA: '🇨🇦' });

function extrairBandeira(ev) {
  if (ev?.bandeira) return ev.bandeira;
  const p = String(ev?.p || ev?.pais || '');
  if (/🇧🇷|BR|Brasil/i.test(p)) return '🇧🇷';
  if (/🇺🇸|US|EUA/i.test(p)) return '🇺🇸';
  const cod = p.trim().toUpperCase();
  return BANDEIRA_PRE[cod] || '🌐';
}

function setaVarPct(v, c = 1) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const seta = n > 0 ? '↑' : n < 0 ? '↓' : '=';
  return `${seta} ${nBr(Math.abs(n), c)}%`;
}

export function detectarPreDados(agenda, agora = Date.now()) {
  return lista(agenda?.eventos)
    .filter((e) => {
      if (!e || !e.em || e.rotina || !/^(BR|US)$/.test(String(e.p || ''))) return false;
      const t = Date.parse(e.em);
      if (!Number.isFinite(t)) return false;
      const faltam = (t - agora) / 60e3;
      if (faltam < 8 || faltam > 20) return false;
      return Number(e.imp || 0) >= 1 || RE_MACRO_FORTE.test(String(e.t || '') + ' ' + String(e.orig || ''));
    })
    .slice(0, 3)
    .map((e) => ({
      id: String(e.id || `${e.p}-${e.t}-${e.em}`).slice(0, 80),
      p: String(e.p || '').toUpperCase(),
      bandeira: BANDEIRA_PRE[String(e.p || '').toUpperCase()] || (e.p === 'BR' ? '🇧🇷' : '🇺🇸'),
      pais: e.p === 'BR' ? '🇧🇷 Brasil' : '🇺🇸 EUA',
      titulo: String(e.t || e.orig || 'Indicador').trim(),
      per: String(e.per || e.periodo || '').trim(),
      hora: horaSp(Date.parse(e.em)),
      faltam: Math.max(1, Math.round((Date.parse(e.em) - agora) / 60e3)),
      proj: e.proj != null && e.proj !== '' ? String(e.proj) : null,
      ant: e.ant != null && e.ant !== '' ? String(e.ant) : null,
    }));
}

export function contextoHistoricoPreDado(titulo, extremos, pais = '') {
  const itens = lista(extremos?.maquina?.ultimaVez);
  if (!itens.length) return '';
  const t = String(titulo || '').toLowerCase();
  const p = String(pais || '').toLowerCase();
  const ehBr = /brasil|🇧🇷|\bbr\b|copom|selic|ipca|igp-?m|ibc-?br/.test(`${t} ${p}`);
  const ehEua = /eua|🇺🇸|\bus\b|united states|u\.s\.|fed\b|fomc|payroll|non[- ]?farm|cpi|pce|ppi/.test(`${t} ${p}`);
  let alvo = null;
  if (/payroll|non[- ]?farm/.test(t) && !ehBr) alvo = itens.find((x) => /payroll/i.test(x.id || x.titulo || ''));
  else if (/\bcpi\b|\bpce\b|infla(?:tion|[çc][aã]o)/i.test(t) && !ehBr) alvo = itens.find((x) => /cpi|infla/i.test(x.id || x.titulo || ''));
  else if (/copom|selic/.test(t) && !ehEua) alvo = itens.find((x) => /copom|selic/i.test(x.id || x.titulo || ''));
  else if (/\bfomc\b|fed\b.*(rate|juros|decis)/i.test(t) && !ehBr) alvo = itens.find((x) => /\bfed\b|\bfomc\b/i.test(x.id || x.titulo || ''));
  if (!alvo || !Array.isArray(alvo.linhas) || !alvo.linhas.length) return '';
  const pts = alvo.linhas
    .filter((l) => Number.isFinite(Number(l.s1)))
    .map((l) => `${esc(String(l.ativo || '').replace(/ \(proxy .*\)/, ''))} ${setaVarPct(Number(l.s1), 1)}`);
  if (!pts.length) return '';
  return `↳ Histórico (1 sessão):\n${pts.join(' · ')}`;
}

export function formatarPreDado(ev, extremos = null) {
  const band = extrairBandeira(ev);
  const perTxt = ev.per ? ` · ${esc(ev.per)}` : '';
  const blocos = [
    `⏰ <b>Pré-dado · ${esc(ev.hora)}</b>`,
    `${band} <b>${esc(ev.titulo)}</b>${perTxt}`,
  ];
  const nums = [];
  if (ev.proj) nums.push(`Consenso: <code>${esc(ev.proj)}</code>`);
  if (ev.ant) nums.push(`Anterior: <code>${esc(ev.ant)}</code>`);
  if (nums.length) blocos.push(nums.join('\n'));
  const hist = contextoHistoricoPreDado(ev.titulo, extremos, ev.pais);
  if (hist) blocos.push(hist);
  return blocos.join('\n\n');
}

export function formatarResumoSemanalMaquinaTempo(extremos, diaBrTxt = '') {
  const inds = lista(extremos?.indices).filter((x) => x && Number.isFinite(Number(x.valor)));
  if (!inds.length) return '';
  const L = [`⏳ <b>Máquina do Tempo · Panorama da Semana</b>${diaBrTxt ? ` (${esc(diaBrTxt)})` : ''}`, '', '<b>🌡️ Os 5 Termômetros</b>'];
  for (const idx of inds.slice(0, 5)) {
    L.push(`• <b>${esc(idx.titulo)}</b>: <code>${nBr(Number(idx.valor), 1)}</code> (${esc(idx.status?.rot || 'Neutro')} · P${esc(idx.percentil)}%)`);
  }
  const anas = lista(extremos?.maquina?.hojeVsPassado).slice(0, 2);
  if (anas.length) {
    L.push('', '<b>🧭 Hoje × Passado (semanas mais parecidas)</b>');
    for (const a of anas) {
      const d = a.depois || {};
      const m = [
        Number.isFinite(Number(d.ibov?.s4)) ? `IBOV ${sinal(Number(d.ibov.s4), 1)}%` : '',
        Number.isFinite(Number(d.spx?.s4)) ? `S&amp;P ${sinal(Number(d.spx.s4), 1)}%` : '',
        Number.isFinite(Number(d.brl?.s4)) ? `Dólar ${sinal(Number(d.brl.s4), 1)}%` : '',
      ].filter(Boolean).join(' · ');
      L.push(`• <b>${esc(a.d)}</b> (${esc(a.sim)}%)${m ? `\n  <i>1 mês depois: ${m}</i>` : ''}`);
    }
  }
  L.push('', '<i>Abra Mercado › Tempo no app para explorar a linha do tempo completa e gerar o card PNG.</i>');
  return L.join('\n');
}

/* ---------- 3) Alerta de Volatilidade Intraday ---------- */
export const LIMIARES_VOL = Object.freeze([
  { k: 'dolar', nome: 'Dólar (USDBRL)', re: /^FX_IDC:USDBRL$/, lim: 1.5, casas: 4, pre: 'R$ ' },
  { k: 'ewz', nome: 'EWZ (Brasil em NY)', re: /^AMEX:EWZ$/, lim: 2.2, casas: 2, pre: 'US$ ' },
  { k: 'win', nome: 'Mini-Índice (WIN)', re: /^BMFBOVESPA:WIN1!$/, lim: 2.0, casas: 0, pre: '' },
  { k: 'spx', nome: 'S&P 500', re: /^(SP:SPX|CME_MINI:ES1!)$/, lim: 1.8, casas: 0, pre: '' },
  { k: 'btc', nome: 'Bitcoin (BTC)', re: /^(BINANCE:BTCUSDT|CRYPTO:BTCUSD|COINBASE:BTCUSD)$/, lim: 4.5, casas: 0, pre: 'US$ ' },
]);

export function detectarVolatilidade(mercado, agora = Date.now()) {
  const itens = lista(mercado?.mercados?.grupos).flatMap((g) => lista(g?.itens));
  const out = [];
  for (const cfg of LIMIARES_VOL) {
    const x = itens.find((i) => cfg.re.test(String(i?.s || '')));
    const px = Number(x?.px), d1 = Number(x?.d1);
    if (!(px > 0) || !Number.isFinite(d1) || Math.abs(d1) < cfg.lim) continue;
    // Garante que a cotação é do dia atual (Brasília)
    const ts = Date.parse(x?.horarioPreco || x?.priceAt || '');
    if (Number.isFinite(ts) && diaSp(ts) !== diaSp(agora)) continue;
    out.push({
      k: cfg.k, nome: cfg.nome, px, d1, dir: d1 > 0 ? 'alta' : 'queda',
      casas: cfg.casas, pre: cfg.pre, lim: cfg.lim, hora: horaSp(Number.isFinite(ts) ? ts : agora),
    });
  }
  return out;
}

export function formatarVolatilidade(v) {
  const ic = v.dir === 'alta' ? '📈' : '📉';
  const sentido = v.dir === 'alta' ? 'dispara' : 'recua forte';
  return [
    `${ic} <b>Alerta de Volatilidade · ${esc(v.nome)} ${sentido}</b>`,
    `• Cotação: <code>${v.pre}${nBr(v.px, v.casas)}</code> · Variação: <b>${sinal(v.d1)}%</b> (limiar ±${nBr(v.lim, 1)}%)`,
    `<i>Registrado às ${esc(v.hora)} (Brasília) · Monitor Intraday Diário de Trader</i>`,
  ].join('\n');
}

/* ---------- 4) Fatos Relevantes CVM / Proventos ---------- */
const RE_CVM_RELEVANTE = /\b(fato relevante|provento|dividendo|jcp|juros sobre capital|bonifica[çc][aã]o|desdobramento|grupamento|recompra|resultado|balan[çc]o|guidance|aquisi[çc][aã]o|fus[aã]o)\b/i;

export function detectarCvmDocs(cvmResp, agora = Date.now()) {
  const corte = agora - 18 * 3600e3;
  return lista(cvmResp?.docs)
    .filter((d) => {
      if (!d || !d.protocolo) return false;
      const ts = Date.parse(d.entrega || '');
      if (!Number.isFinite(ts) || ts < corte) return false;
      const texto = `${d.categoria || ''} ${d.tipo || ''} ${d.assunto || ''}`;
      return /fato relevante/i.test(String(d.categoria || '')) || RE_CVM_RELEVANTE.test(texto);
    })
    .slice(0, 6);
}

export function formatarCvmDoc(doc) {
  const tickers = Array.isArray(doc.raizes) && doc.raizes.length ? doc.raizes.join('/') : (doc.raiz || '');
  const hora = Number.isFinite(Date.parse(doc.entrega || '')) ? horaSp(Date.parse(doc.entrega)) : '';
  return [
    `🏛️ <b>CVM · ${esc(doc.categoria || 'Comunicado')}</b>${tickers ? ` · <code>${esc(tickers)}</code>` : ''}`,
    `<b>${esc(doc.empresa || 'Empresa')}</b>`,
    `• ${esc(String(doc.assunto || doc.tipo || 'Documento publicado no RAD/CVM').slice(0, 260))}`,
    `<i>Protocolo ${esc(doc.protocolo)}${hora ? ' · ' + esc(hora) + ' (Brasília)' : ''} · RAD/CVM</i>`,
  ].join('\n');
}

/* ---------- Envio ao Telegram (com dedup no KV) ---------- */
async function tgSend(env, html, buscar = fetch) {
  const token = env?.TELEGRAM_BOT_TOKEN, chat = env?.TELEGRAM_CHAT_ID;
  if (!token || !chat) return { ok: false, motivo: 'telegram_nao_configurado' };
  const r = await buscar(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: html.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true }),
    signal: AbortSignal.timeout(10000),
  });
  return { ok: r.ok, status: r.status };
}

async function lerJsonLocal(buscarLocal, rota) {
  try {
    const r = await buscarLocal(rota);
    return r && r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** Rotina principal chamada no cron do Worker (a cada 2 min). Executa checks leves com frequência controlada. */
export async function cronAlertasTelegramV1324(ms, env, buscar = fetch, buscarLocal) {
  if (!env?.NEWS_CACHE || !env?.TELEGRAM_BOT_TOKEN || !env?.TELEGRAM_CHAT_ID || typeof buscarLocal !== 'function') return { pulado: true };
  const m = minSp(ms);
  const dia = diaSp(ms);
  const dow = new Date(dia + 'T12:00:00Z').getUTCDay();
  const enviados = [];

  // 1) Pré-dado macro (roda a cada 4 min nos dias úteis entre 07h e 20h) — agora com histórico "Da última vez que..."
  if (m % 4 === 0 && m >= 420 && m <= 1200) {
    const agenda = await lerJsonLocal(buscarLocal, '/v1/agenda?semana=0');
    const preDados = detectarPreDados(agenda, ms);
    const extPre = preDados.length ? await lerJsonLocal(buscarLocal, '/v1/extremos') : null;
    for (const ev of preDados) {
      const k = `${KV_PREF}predado:${dia}:${ev.id}`;
      if (await env.NEWS_CACHE.get(k)) continue;
      const r = await tgSend(env, formatarPreDado(ev, extPre), buscar);
      if (r.ok) {
        await env.NEWS_CACHE.put(k, '1', { expirationTtl: 2 * 86400 });
        enviados.push('predado:' + ev.titulo);
      }
    }
  }

  // 2) Plantão de notícia urgente + Volatilidade intraday (a cada 6 min entre 07h30 e 21h30)
  if (m % 6 === 0 && m >= 450 && m <= 1290) {
    const kCount = `${KV_PREF}plantao:n:${dia}`;
    let countP = Number(await env.NEWS_CACHE.get(kCount) || 0);
    if (countP < MAX_PLANTAO_DIA) {
      const mesa = await lerJsonLocal(buscarLocal, '/v1/mesa');
      for (const p of detectarPlantoes(mesa, ms)) {
        if (countP >= MAX_PLANTAO_DIA) break;
        const k = `${KV_PREF}plantao:id:${p.id}`;
        if (await env.NEWS_CACHE.get(k)) continue;
        const r = await tgSend(env, formatarPlantao(p), buscar);
        if (r.ok) {
          countP++;
          await env.NEWS_CACHE.put(k, '1', { expirationTtl: 7 * 86400 });
          await env.NEWS_CACHE.put(kCount, String(countP), { expirationTtl: 2 * 86400 });
          enviados.push('plantao:' + p.nota);
        }
      }
    }

    const mercado = await lerJsonLocal(buscarLocal, '/v1/mercado');
    for (const v of detectarVolatilidade(mercado, ms)) {
      const k = `${KV_PREF}vol:${dia}:${v.k}:${v.dir}`;
      if (await env.NEWS_CACHE.get(k)) continue;
      const r = await tgSend(env, formatarVolatilidade(v), buscar);
      if (r.ok) {
        await env.NEWS_CACHE.put(k, '1', { expirationTtl: 86400 });
        enviados.push('vol:' + v.k);
      }
    }
  }

  // 3) Fatos Relevantes CVM dos ativos da carteira (a cada 20 min entre 08h e 21h)
  if (m % 20 === 0 && m >= 480 && m <= 1260) {
    const kCvmN = `${KV_PREF}cvm:n:${dia}`;
    let countC = Number(await env.NEWS_CACHE.get(kCvmN) || 0);
    if (countC < MAX_CVM_DIA) {
      let raizes = DEFAULT_RAIZES_CVM;
      try {
        const saved = await env.NEWS_CACHE.get(KV_WATCHLIST_CVM, 'json');
        if (Array.isArray(saved) && saved.length) raizes = [...new Set([...saved, ...DEFAULT_RAIZES_CVM])].slice(0, 35);
      } catch {}
      const cvm = await lerJsonLocal(buscarLocal, '/v1/cvm-docs?r=' + encodeURIComponent(raizes.join(',')));
      for (const doc of detectarCvmDocs(cvm, ms)) {
        if (countC >= MAX_CVM_DIA) break;
        const k = `${KV_PREF}cvm:p:${doc.protocolo}`;
        if (await env.NEWS_CACHE.get(k)) continue;
        const r = await tgSend(env, formatarCvmDoc(doc), buscar);
        if (r.ok) {
          countC++;
          await env.NEWS_CACHE.put(k, '1', { expirationTtl: 30 * 86400 });
          await env.NEWS_CACHE.put(kCvmN, String(countC), { expirationTtl: 2 * 86400 });
          enviados.push('cvm:' + doc.protocolo);
        }
      }
    }
  }

  // 4) Radar de Extremos Históricos (percentil >= 95% ou mudança de regime >= 80 / <= 20, checado a cada 60 min)
  if (m % 60 === 0 && m >= 480 && m <= 1260) {
    const ext = await lerJsonLocal(buscarLocal, '/v1/extremos');
    for (const idx of lista(ext?.indices)) {
      const pct = Number(idx?.percentil) || 0;
      const val = Number(idx?.valor);
      if (pct >= 95) {
        const k = `${KV_PREF}extremo:${idx.id}`;
        if (!await env.NEWS_CACHE.get(k)) {
          const corpo = [
            `🔥 <b>EXTREMO HISTÓRICO · ${esc(idx.titulo)}</b>`,
            `• Leitura: <b>${esc(idx.valor)}${esc(idx.unidade || '')}</b> · Status: <b>${esc(idx.status?.rot || 'EXTREMO')}</b> (percentil ${esc(idx.percentil)}%)`,
            '',
            ...lista(idx.texto).map((p) => esc(p)),
          ].join('\n');
          const r = await tgSend(env, corpo, buscar);
          if (r.ok) {
            await env.NEWS_CACHE.put(k, '1', { expirationTtl: 7 * 86400 });
            enviados.push('extremo:' + idx.id);
          }
        }
      } else if (Number.isFinite(val) && (val >= 80 || val <= 20)) {
        const zona = val >= 80 ? 'estresse' : 'calmaria';
        const k = `${KV_PREF}regime:${idx.id}:${zona}`;
        if (!await env.NEWS_CACHE.get(k)) {
          const ic = zona === 'estresse' ? '⚠️' : '🟢';
          const rotZona = zona === 'estresse' ? 'Zona de Estresse Alto (≥80)' : 'Zona de Calmaria / Complacência (≤20)';
          const corpo = [
            `${ic} <b>Mudança de Regime · ${esc(idx.titulo)}</b>`,
            `• Leitura: <b>${nBr(val, 1)}</b> · ${rotZona} (P${esc(idx.percentil)}%)`,
            `<i>Monitor da Máquina do Tempo · Diário de Trader</i>`,
          ].join('\n');
          const r = await tgSend(env, corpo, buscar);
          if (r.ok) {
            await env.NEWS_CACHE.put(k, '1', { expirationTtl: 3 * 86400 });
            enviados.push(`regime:${idx.id}:${zona}`);
          }
        }
      }
    }
  }

  // 5) Resumo Semanal da Máquina do Tempo (domingo às 19h20 BRT = min 1160)
  if (dow === 0 && m >= 1160 && m <= 1180 && m % 10 === 0) {
    const k = `${KV_PREF}mt-semanal:${dia}`;
    if (!await env.NEWS_CACHE.get(k)) {
      const ext = await lerJsonLocal(buscarLocal, '/v1/extremos');
      const txt = formatarResumoSemanalMaquinaTempo(ext, dia.slice(8, 10) + '/' + dia.slice(5, 7));
      if (txt) {
        const r = await tgSend(env, txt, buscar);
        if (r.ok) {
          await env.NEWS_CACHE.put(k, '1', { expirationTtl: 8 * 86400 });
          enviados.push('mt-semanal:' + dia);
        }
      }
    }
  }

  // 6) v1554: Fed Watch automático no Telegram próximo às datas do FOMC (<= 7 dias antes, 1x/dia útil às 08h40–09h00 BRT)
  if (dow >= 1 && dow <= 5 && m >= 520 && m <= 540 && m % 10 === 0) {
    const kFw = `${KV_PREF}fedwatch:${dia}`;
    if (!await env.NEWS_CACHE.get(kFw)) {
      const proxFomc = proximaReuniaoFomcV1554(dia);
      if (proxFomc && proxFomc.dias <= 7) {
        const fw = await buscarFedWatchAoVivoV1554(new Date(ms), buscar).catch(() => null);
        const corpo = fw ? formatarAlertaFedWatchV1554(fw, proxFomc.dias) : null;
        if (corpo) {
          const r = await tgSend(env, corpo, buscar);
          if (r.ok) {
            await env.NEWS_CACHE.put(kFw, '1', { expirationTtl: 3 * 86400 });
            enviados.push('fedwatch:' + dia);
          }
        }
      }
    }
  }

  // 7) v1554: Marcos Históricos (>= 18 meses sem visitar o nível) automático no Telegram (dias úteis 08h50 BRT, deduplicado por mês)
  if (dow >= 1 && dow <= 5 && m >= 530 && m <= 550 && m % 10 === 0) {
    const kMhDia = `${KV_PREF}marcos-dia:${dia}`;
    if (!await env.NEWS_CACHE.get(kMhDia)) {
      try {
        const rm = await buscar('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/marcos-historicos.json', { signal: AbortSignal.timeout(7000) });
        if (rm.ok) {
          const mj = await rm.json();
          const mesRef = dia.slice(0, 7);
          const novos = [];
          for (const it of (mj?.itens || []).filter((x) => x?.destaque)) {
            const kAt = `${KV_PREF}marco:${it.k}:${it.tipo_marco}:${mesRef}`;
            if (!await env.NEWS_CACHE.get(kAt)) novos.push({ it, kAt });
          }
          if (novos.length) {
            const corpo = formatarAlertaMarcosV1554(novos.slice(0, 6).map((x) => x.it), mj?.valuation_contexto || []);
            if (corpo) {
              const r = await tgSend(env, corpo, buscar);
              if (r.ok) {
                await env.NEWS_CACHE.put(kMhDia, '1', { expirationTtl: 2 * 86400 });
                for (const x of novos.slice(0, 6)) await env.NEWS_CACHE.put(x.kAt, '1', { expirationTtl: 35 * 86400 });
                enviados.push('marcos:' + dia);
              }
            }
          }
        }
      } catch { /* opcional */ }
    }
  }

  return { ok: true, enviados };
}

/* ---------- v1554: Fed Watch (método CME FedWatch · CBOT ZQ) e Marcos Históricos no Telegram ---------- */
const FOMC_DATAS_V1554 = [
  '2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09',
  '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-12-08',
];
const MES_ZQ = 'FGHJKMNQUVXZ';
const zqSym = (ano, mes0) => `CBOT:ZQ${MES_ZQ[mes0]}${ano}`;
const diasMesUtc = (ano, mes0) => new Date(Date.UTC(ano, mes0 + 1, 0)).getUTCDate();

export function proximaReuniaoFomcV1554(diaIso) {
  const prox = FOMC_DATAS_V1554.find((d) => d >= diaIso);
  if (!prox) return null;
  const dias = Math.max(0, Math.round((Date.parse(prox + 'T18:00:00Z') - Date.parse(diaIso + 'T12:00:00Z')) / 86400e3));
  return { data: prox, dias };
}

export function calcularFedWatchV1554(precos, hoje = new Date()) {
  const hj = hoje.toISOString().slice(0, 10);
  const prox = FOMC_DATAS_V1554.find((d) => d >= hj);
  if (!prox) return null;
  const [a, m] = prox.split('-').map(Number), mes0 = m - 1, dia = +prox.slice(8, 10);
  const temReun = (ano, mm0) => FOMC_DATAS_V1554.some((d) => d.startsWith(`${ano}-${String(mm0 + 1).padStart(2, '0')}`));
  const pa = mes0 === 0 ? [a - 1, 11] : [a, mes0 - 1], pd = mes0 === 11 ? [a + 1, 0] : [a, mes0 + 1];
  const imp = (ano, mm0) => { const p = Number(precos?.[zqSym(ano, mm0)]); return Number.isFinite(p) && p > 0 ? 100 - p : null; };
  const rM = imp(a, mes0); if (rM == null) return null;
  const N = diasMesUtc(a, mes0), antes = dia / N;
  let r0 = null, r1 = null;
  const rAnt = imp(pa[0], pa[1]), rDep = imp(pd[0], pd[1]);
  if (rAnt != null && !temReun(pa[0], pa[1])) { r0 = rAnt; r1 = (rM - r0 * antes) / (1 - antes); }
  else if (rDep != null && !temReun(pd[0], pd[1])) { r1 = rDep; r0 = (rM - r1 * (1 - antes)) / antes; }
  else if (rAnt != null) { r0 = rAnt; r1 = (rM - r0 * antes) / (1 - antes); }
  if (r0 == null || r1 == null || !Number.isFinite(r0) || !Number.isFinite(r1)) return null;
  const piso = Math.floor((r0 + 0.02) / 0.25) * 0.25;
  const passos = (r1 - r0) / 0.25, base = Math.trunc(passos), frac = Math.abs(passos - base), lado = passos >= 0 ? 1 : -1;
  const cenarios = [];
  const add = (mov, p) => { if (p > 0.004) cenarios.push({ mov, p: Math.round(p * 1000) / 10 }); };
  add(base * 25, 1 - frac); add((base + lado) * 25, frac);
  cenarios.sort((x, y) => y.p - x.p);
  return { reuniao: prox, faixa: [piso, piso + 0.25], efetiva: +r0.toFixed(4), implicita: +r1.toFixed(4), cenarios };
}

async function buscarFedWatchAoVivoV1554(hoje, buscar) {
  const hj = hoje.toISOString().slice(0, 10);
  const prox = FOMC_DATAS_V1554.find((d) => d >= hj);
  if (!prox) return null;
  const [a, m] = prox.split('-').map(Number), mes0 = m - 1;
  const pa = mes0 === 0 ? [a - 1, 11] : [a, mes0 - 1], pd = mes0 === 11 ? [a + 1, 0] : [a, mes0 + 1];
  const tickers = [zqSym(a, mes0), zqSym(pa[0], pa[1]), zqSym(pd[0], pd[1])];
  const r = await buscar('https://scanner.tradingview.com/america/scan', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
    body: JSON.stringify({ symbols: { tickers }, columns: ['close'] }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return null;
  const j = await r.json();
  const precos = {};
  for (const row of j?.data || []) { if (row?.s && Number(row?.d?.[0]) > 0) precos[row.s] = Number(row.d[0]); }
  return calcularFedWatchV1554(precos, hoje);
}

export function formatarAlertaFedWatchV1554(fw, dias = null) {
  if (!fw || !Array.isArray(fw.cenarios) || !fw.cenarios.length) return null;
  const [p0, p1] = fw.faixa;
  const diaBr = fw.reuniao.split('-').reverse().slice(0, 2).join('/');
  const falta = dias === 0 ? 'HOJE' : dias === 1 ? 'amanhã' : dias != null ? `em ${dias} dias` : '';
  const L = [
    `🏦 <b>Fed Watch · FOMC ${esc(diaBr)}</b>${falta ? ` <i>(${esc(falta)})</i>` : ''}`,
    `Taxa efetiva implícita: <code>${nBr(fw.efetiva, 2)}%</code>`,
    '',
  ];
  for (const c of fw.cenarios) {
    const a = p0 + c.mov / 100, b = p1 + c.mov / 100;
    const rot = c.mov === 0 ? `Manter ${nBr(a, 2)}–${nBr(b, 2)}%` : `${c.mov < 0 ? 'Cortar −' : 'Subir +'}${Math.abs(c.mov)} bps (${nBr(a, 2)}–${nBr(b, 2)}%)`;
    L.push(`• ${esc(rot)}: <b>${nBr(c.p, 1)}%</b>`);
  }
  L.push('', '<i>Futuros de Fed Funds (CBOT ZQ) via TradingView · método CME FedWatch. Informativo.</i>');
  return L.join('\n');
}

export function formatarAlertaMarcosV1554(itens, vals = []) {
  if (!Array.isArray(itens) || !itens.length) return null;
  const L = ['🚨 <b>Radar de Marcos Históricos · Nível Não Visto Há Anos</b>', ''];
  for (const m of itens.slice(0, 6)) {
    const seta = m.tipo_marco === 'minima' ? '⬇' : '⬆';
    const b3 = Array.isArray(m.b3) && m.b3.length ? ` <i>(B3: ${esc(m.b3.slice(0, 3).join(', '))})</i>` : '';
    L.push(`• ${seta} <b>${esc(m.n)}</b> (<code>${esc(m.cur ? m.cur + ' ' : '')}${nBr(m.preco, m.casas ?? 2)}</code>): ${esc(m.rotulo)} · P${nBr(m.percentil, 0)}${b3}`);
  }
  const vExt = (vals || []).filter((v) => v?.percentil <= 15 || v?.percentil >= 85).slice(0, 2);
  if (vExt.length) {
    L.push('', '<b>Valuation Relativo (20 anos)</b>');
    for (const v of vExt) L.push(`• ${esc(v.titulo)}: <b>P${nBr(v.percentil, 0)}</b> (${v.vs_media_pct > 0 ? '+' : ''}${nBr(v.vs_media_pct, 1)}% vs. média 20a)`);
  }
  L.push('', '<i>Radar de Extremos & Marcos 20a · Diário de Trader. Passado não garante retorno futuro.</i>');
  return L.join('\n');
}
