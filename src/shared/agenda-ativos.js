/* v1271 — Agenda ligada aos seus ativos.
 * Liga cada evento da agenda econômica (já guardada no aparelho) aos instrumentos por TEMA
 * (emprego, inflação e juros dos EUA → USTEC, ouro, ações dos EUA, dólar; Copom/IPCA/PIB → WIN, WDO,
 * ações da B3; petróleo → petroleiras; China → mineradoras e siderúrgicas). É uma ligação temática,
 * não uma estatística de reação. Também junta o próximo balanço previsto (arquivo público de consenso,
 * já baixado pela Carteira/Research) das ações que você tem. Sem timers e sem Supabase. */
;(function (w) {
'use strict';
const AG_KEY = 'diario-agenda';
const PETRO = ['PETR3', 'PETR4', 'PRIO3', 'RECV3', 'BRAV3', 'CSAN3', 'UGPA3', 'VBBR3', 'XOM', 'CVX', 'OXY', 'COP', 'SLB'];
const MINERIO = ['VALE3', 'CMIN3', 'CSNA3', 'GGBR4', 'GOAU4', 'USIM5', 'BRAP4', 'VALE'];
/* Grupos de instrumento. */
const NOMES = { IDX_BR: 'WIN/IND', FX_BR: 'WDO/DOL', NQ: 'USTEC', OURO: 'Ouro', ACAO_BR: 'ações B3', ACAO_US: 'ações EUA', PETRO: 'petroleiras', MINERIO: 'mineradoras' };
/* Ruído de rotina que não entra na ligação (leilões de títulos, hipotecas, grãos, sondas). */
const ROTINA = /auction|\bMBA\b|USDA|rig count|ethanol|car sales|truck sales|mortgage|pork|beef|corn|wheat|soybean/i;
const REGRAS = [
  { p: 'US', re: /payroll|nonfarm|desemprego|unemployment|\bCPI\b|infla[cç][aã]o ao consumidor|\bPCE\b|FOMC|\bFed\b|Powell|juros|interest rate|fed funds/i,
    tema: 'emprego, inflação e juros dos EUA', g: ['NQ', 'OURO', 'ACAO_US', 'FX_BR', 'IDX_BR'] },
  { p: 'US', re: /\bPIB\b|\bGDP\b|\bISM\b|varejo|retail sales|\bPPI\b|pre[cç]os ao produtor|Michigan|JOLT|\bADP\b|aux[ií]lio-desemprego|jobless|PMI|bens dur[aá]veis|durable/i,
    tema: 'atividade dos EUA', g: ['NQ', 'OURO', 'ACAO_US', 'FX_BR'] },
  { p: 'US', re: /petr[oó]leo|crude|\boil\b|\bEIA\b|OPEP|OPEC|gasoline/i, tema: 'petróleo', g: ['PETRO'] },
  { p: 'BR', re: /copom|selic|\bIPCA\b|IPCA-15|\bPIB\b|caged|desemprego|varejo|produ[cç][aã]o industrial|focus|balan[cç]a comercial|balance of trade|\bIGP|IBC-Br|prim[aá]rio|fiscal|ata do/i,
    tema: 'juros, inflação e atividade do Brasil', g: ['IDX_BR', 'FX_BR', 'ACAO_BR'] },
  { p: 'CN', re: /\bPIB\b|\bGDP\b|PMI|industrial|varejo|retail|infla|CPI/i, tema: 'China', g: ['MINERIO'] },
  { p: 'EU', re: /\bBCE\b|\bECB\b|juros|interest rate|\bCPI\b|infla/i, tema: 'juros da Europa', g: ['FX_BR', 'OURO'] }
];

const FUT_GRUPO = { WIN: 'IDX_BR', IND: 'IDX_BR', WDO: 'FX_BR', DOL: 'FX_BR', USTEC: 'NQ', XAUUSD: 'OURO' };
function norm(tk) { return String(tk || '').trim().toUpperCase().replace(/\.SA$/, '').replace(/[^A-Z0-9.\-/]/g, '').slice(0, 12); }
function futuro(tk) { try { return w.DiarioFicha?.futuro?.(tk) || null; } catch (e) { return null; } }
/* Grupos de um ticker: futuro → seu grupo; ação → B3/EUA (+ petróleo/minério quando for o caso). */
function grupos(tk) {
  const t = norm(tk), f = futuro(t);
  if (f) return FUT_GRUPO[f] ? [FUT_GRUPO[f]] : [];
  const g = [];
  if (/^[A-Z]{4}\d{1,2}$/.test(t)) g.push('ACAO_BR'); else if (/^[A-Z]{1,5}$/.test(t)) g.push('ACAO_US');
  if (PETRO.includes(t)) g.push('PETRO');
  if (MINERIO.includes(t)) g.push('MINERIO');
  return g;
}
/* Regra que liga o evento; null se for rotina ou sem tema. Eventos de baixa importância (-1) ficam fora. */
function regra(ev) {
  /* v1805: o título chega traduzido ("Produção de etanol (EIA)"); a rotina é reconhecida pelo nome original. */
  if (!ev || !ev.t || !(ev.imp >= 0) || ROTINA.test(ev.t + ' ' + (ev.orig || ''))) return null;
  for (const r of REGRAS) {
    if (r.p !== ev.p || !r.re.test(ev.t)) continue;
    /* WIN só entra pelos EUA quando o evento é de alta importância (Payroll, CPI, FOMC). */
    const g = r.g.filter((x) => !(x === 'IDX_BR' && r.p === 'US' && ev.imp < 1));
    return { tema: r.tema, g };
  }
  return null;
}
function liga(ev, tk) { const r = regra(ev); if (!r) return false; const g = grupos(tk); return g.some((x) => r.g.includes(x)); }

let memo = null, memoEm = 0;
function eventos(now) {
  now = now || Date.now();
  if (memo && now - memoEm < 60000) return memo;
  let out = [];
  try {
    const raw = JSON.parse(localStorage.getItem(AG_KEY) || 'null'), v = raw && (raw.v || raw);
    [0, 1].forEach((k) => { const e = v && v[k] && v[k].eventos; if (Array.isArray(e)) out = out.concat(e); });
  } catch (e) { out = []; }
  const vistos = new Set();
  memo = out.filter((e) => e && e.em && isFinite(Date.parse(e.em)))
    .filter((e) => { const k = e.p + '|' + e.em + '|' + e.t; if (vistos.has(k)) return false; vistos.add(k); return true; })
    .sort((a, b) => Date.parse(a.em) - Date.parse(b.em));
  memoEm = now;
  return memo;
}
function limpar() { memo = null; meusMemo = null; }

/* Próximo balanço previsto (consenso público já baixado; sem rede). */
function proxBalanco(tk) {
  const t = norm(tk), c = w.DiarioConsensoBtc;
  if (!c) return null;
  const r = (c.consenso && c.consenso[t]) || (c.consenso_us && c.consenso_us[t]);
  const dt = r && r.proxBalanco;
  if (!dt || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return null;
  const dias = Math.ceil((Date.parse(dt + 'T12:00:00-03:00') - Date.now()) / 864e5);
  return dias >= 0 ? { data: dt, dias } : null;
}

/* Próximos eventos ligados a um ticker (padrão: 7 dias, até 4). */
function proximos(tk, o) {
  o = o || {};
  const now = o.now || Date.now(), dias = o.dias || 7, max = o.max || 4;
  const ini = now - 30 * 60000, fim = now + dias * 864e5;
  const L = [];
  eventos(now).forEach((e) => {
    const at = Date.parse(e.em);
    if (at < ini || at > fim) return;
    const r = regra(e);
    if (!r || !grupos(tk).some((x) => r.g.includes(x))) return;
    /* Vários números no mesmo minuto (Payroll + desemprego) viram uma linha. */
    const ult = L[L.length - 1];
    if (ult && ult.at === at && ult.p === e.p) { if (ult.titulos.length < 3) ult.titulos.push(String(e.t)); ult.imp = Math.max(ult.imp, e.imp); return; }
    L.push({ at, p: e.p, imp: e.imp, titulos: [String(e.t)], tema: r.tema });
  });
  /* Alta importância primeiro dentro do limite, mantendo a ordem do tempo. */
  const alta = L.filter((x) => x.imp >= 1), resto = L.filter((x) => x.imp < 1);
  return alta.concat(resto).slice(0, max).sort((a, b) => a.at - b.at);
}

/* Seus ativos: carteira + futuros operados nos últimos 90 dias + ativo em foco. */
let meusMemo = null, meusEm = 0;
function meus() {
  const now = Date.now();
  if (meusMemo && now - meusEm < 60000) return meusMemo;
  const s = new Set();
  try { (w.pfCalc?.().pos || []).forEach((p) => { const t = norm(p.tk); if (t) s.add(t); }); } catch (e) { /* segue */ }
  try {
    const lim = Date.now() - 90 * 864e5, T = (typeof S !== 'undefined' && Array.isArray(S.trades)) ? S.trades : [];
    T.forEach((t) => { const dt = Date.parse(String(t.dtx || t.dt || '').slice(0, 10)); const f = futuro(t.ativo); if (dt >= lim && f) s.add(f); });
  } catch (e) { /* segue */ }
  try { const f = w.DiarioBarraContexto?.focoAtual?.(); if (f) { const k = futuro(f); s.add(k || norm(f)); } } catch (e) { /* segue */ }
  meusMemo = Array.from(s).slice(0, 40); meusEm = now;
  return meusMemo;
}
/* Quais dos seus ativos o evento afeta (até 6). */
function afetaMeus(ev, lista) {
  const r = regra(ev); if (!r) return [];
  return (lista || meus()).filter((tk) => grupos(tk).some((x) => r.g.includes(x))).slice(0, 6);
}
/* Balanços previstos dos seus ativos entre duas datas (YYYY-MM-DD). */
function balancos(de, ate, lista) {
  const out = [];
  (lista || meus()).forEach((tk) => { const b = proxBalanco(tk); if (b && b.data >= de && b.data <= ate) out.push({ tk, data: b.data }); });
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.tk.localeCompare(b.tk));
}

/* Mesma chave do Worker (cloudflare/diario-noticias/extras.mjs) para achar o histórico de cada evento. */
function chaveEvento(t) { return String(t || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/\b(nov|dez|jan|fev|mar|abr|mai|jun|jul|ago|set|out)\.?\s*\d{4}\b/g, '').replace(/[^a-z0-9à-ú ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }

w.DiarioAgendaAtivos = Object.freeze({ versao: 1272, chaveEvento, regra, grupos, liga, proximos, proxBalanco, meus, afetaMeus, balancos, eventos, limpar, NOMES });
})(typeof window !== 'undefined' ? window : globalThis);
