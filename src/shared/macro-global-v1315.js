/* v1315 — Macro global por país no mapa do Terminal (WMAP).
 * Dados: dados-publicos/macro-global.json, gerado no GitHub Actions (BIS, Eurostat, FMI; OCDE quando responde).
 * Cada valor traz fonte e período. Sem Supabase e sem timers: um pedido ao abrir o mapa, cache de 6 h no aparelho.
 * Também completa indicadores que a fonte principal do Terminal não devolveu (ex.: desemprego da zona do euro). */
;(function (w) {
'use strict';

const URLS = [
  'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-global.json',
  './dados-publicos/macro-global.json',
];
const CHAVE = 'diario-macro-global-v1315';
const TTL = 6 * 3600e3;

/* Modos novos do mapa: chave do indicador e rótulos. */
const MODOS = Object.freeze({
  jreal: { n: 'Juro real', k: 'juroReal', un: '%', baixo: 'juro real menor', alto: 'juro real maior' },
  infl: { n: 'Inflação', k: 'infl', un: '%', baixo: 'inflação menor', alto: 'inflação maior' },
  des: { n: 'Desemprego', k: 'des', un: '%', baixo: 'desemprego menor', alto: 'desemprego maior' },
  pib: { n: 'PIB', k: 'pib', un: '%', baixo: 'cresce menos', alto: 'cresce mais' },
  ciclo: { n: 'Ciclo de juros' },
  surp: { n: 'Surpresa' },
});
/* Cores neutras (não são ganho/perda): índigo em escala para níveis; ciclo em três tons com rótulo escrito. */
const COR_CICLO = Object.freeze({ cortando: 'rgba(45,212,191,0.72)', subindo: 'rgba(129,140,248,0.85)', parado: 'rgba(100,116,139,0.6)' });
const NOME_FASE = Object.freeze({ cortando: 'cortando', subindo: 'subindo', parado: 'parado' });
/* v1317: índice de surpresa (Worker /v1/dados-saiu). Acima do consenso em verde-azulado, abaixo em índigo; sempre com número. */
const COR_SURP = Object.freeze({ acima: '45,212,191', abaixo: '129,140,248', neutro: 'rgba(100,116,139,0.55)' });
const surpDe = (d) => d?.surpresa || w.DiarioDadosSaiu?._estado?.()?.dados?.surpresa || null;
/* Países do euro usam o BCE para os juros. */
const EURO = new Set(['276', '250', '380', '724', '528', '620']);
/* Códigos da fonte principal do Terminal (função macro) → código numérico do mapa. */
const MAC_PARA_NUM = Object.freeze({ BR: '076', US: '840', XM: 'XM', GB: '826', JP: '392', CN: '156' });

const nf = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), c);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "2026-10" → "out/2026"; "2026-Q3" → "3º tri/2026"; "2025" → "2025". */
function periodo(p) {
  const s = String(p || '');
  let m = /^(\d{4})-(\d{2})$/.exec(s); if (m) return MESES[+m[2] - 1] + '/' + m[1];
  m = /^(\d{4})-Q(\d)$/.exec(s); if (m) return m[2] + 'º tri/' + m[1];
  return s;
}

/* ---------- conta pura (testada) ---------- */
/* v1652: os Estados Unidos usam o Fed do módulo central (DiarioDados.macro.fed(): faixa do FOMC no FRED),
 * o mesmo das outras telas, em vez do valor mensal do BIS: ponto médio nas contas, faixa no texto.
 * O juro real dos EUA é refeito por Fisher com esse ponto médio. Os outros países seguem o BIS. */
let pediuFed = false;
function fedCentral(D) {
  try { const f = (D || w.DiarioDados)?.macro?.fed?.(); const m = Number(f?.meio ?? f?.v); return f && Number.isFinite(m) ? { ...f, meio: m } : null; } catch (e) { return null; }
}
function comFed(num, p, D) {
  if (num !== '840' || !p) return p;
  const f = fedCentral(D);
  if (!f) return p;
  const out = { ...p, juros: { ...(p.juros || {}), v: f.meio, texto: f.texto, per: String(f.data || '').slice(0, 7) || p.juros?.per, fonte: 'Fed (FRED), faixa ' + f.texto + ' · contas pelo ponto médio', antigo: false } };
  if (p.infl && Number.isFinite(p.infl.v)) out.juroReal = { ...(p.juroReal || {}), v: Math.round(((1 + f.meio / 100) / (1 + p.infl.v / 100) - 1) * 10000) / 100, per: p.infl.per, fonte: 'cálculo Fisher: Fed (ponto médio) vs inflação 12 meses' };
  return out;
}
/** Valor do indicador do modo para o país. */
function valor(d, num, modo) {
  const p = comFed(num, d?.paises?.[num]), m = MODOS[modo]; // v1652: EUA com o Fed central
  if (!p || !m) return null;
  if (modo === 'ciclo') return p.ciclo || null;
  if (modo === 'surp') {
    const s = surpDe(d); if (!s) return null;
    const x = s[p.iso2] || (EURO.has(num) && num !== '276' ? s.EU : null) || (num === 'XM' ? s.EU : null);
    return x && Number.isFinite(x.v) ? { ...x, ze: !s[p.iso2] } : null;
  }
  const x = p[m.k];
  return x && Number.isFinite(x.v) ? x.v : null;
}
/** Posição relativa (0 a 1) do valor entre os países com dado no mesmo modo. */
function escala(d, modo) {
  const vs = Object.keys(d?.paises || {}).filter((k) => k !== 'XM').map((k) => valor(d, k, modo)).filter((v) => typeof v === 'number');
  if (!vs.length) return null;
  vs.sort((a, b) => a - b);
  return { min: vs[0], max: vs[vs.length - 1], n: vs.length, ord: vs };
}
/** Cor e texto do país no modo pedido. Retorna null se o modo não é deste módulo. */
function cor(d, num, modo, esc0) {
  if (!MODOS[modo]) return null;
  const v = valor(d, num, modo);
  if (v == null) return { c: '#262626', v: null, txt: 'sem dado', curto: '—' };
  if (modo === 'ciclo') { const f = v.movimento_atual || v.fase; return { c: COR_CICLO[f] || COR_CICLO.parado, v: null, txt: (NOME_FASE[f] || f) + (v.m6 ? ` (${sinal(v.m6.pb, 0)} pb em 6 meses)` : ''), curto: v.m6 ? sinal(v.m6.pb, 0) : '0' }; }
  if (modo === 'surp') {
    const lado = v.v >= 0.25 ? 'acima' : v.v <= -0.25 ? 'abaixo' : null;
    const c = lado ? `rgba(${COR_SURP[lado]},${(0.3 + 0.6 * Math.min(1, Math.abs(v.v) / 1.5)).toFixed(2)})` : COR_SURP.neutro;
    return { c, v: v.v, txt: `${sinal(v.v)} (${lado ? 'dados ' + lado + ' do consenso' : 'perto do consenso'}; ${v.n} divulgações em 90 dias${v.ze ? ', Zona do Euro' : ''})`, curto: sinal(v.v, 1) };
  }
  const e = esc0 || escala(d, modo);
  // posição pelo ranking (não pela distância), para a Turquia ou a Argentina não apagarem o resto
  const idx = e ? e.ord.findIndex((x) => x >= v) : 0, t = e && e.n > 1 ? Math.max(0, idx) / (e.n - 1) : 0.5;
  return { c: `rgba(129,140,248,${(0.16 + 0.74 * t).toFixed(2)})`, v, txt: nf(v, 1) + '%', curto: nf(v, 1) };
}
/** Placar do ciclo de juros (exclui a zona do euro como agregado para não contar o BCE várias vezes). */
function placarCiclo(d) {
  const out = { cortando: [], subindo: [], parado: [], total: 0, ate: '' };
  const vistos = new Set();
  for (const [k, p] of Object.entries(d?.paises || {})) {
    if (!p.ciclo) continue;
    const chave = EURO.has(k) ? 'XM' : k;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const nome = EURO.has(k) || k === 'XM' ? 'Zona do Euro' : p.n;
    const fCiclo = p.ciclo.movimento_atual || p.ciclo.fase;
    (out[fCiclo] || out.parado).push({ num: chave, n: nome, pb: p.ciclo.m6?.pb ?? 0 });
    out.total++;
    if (p.ciclo.ate > out.ate) out.ate = p.ciclo.ate;
  }
  for (const f of ['cortando', 'subindo', 'parado']) out[f].sort((a, b) => Math.abs(b.pb) - Math.abs(a.pb));
  return out;
}
/** Ranking do juro real (juros básicos − inflação 12 meses), do maior para o menor. */
function rankingJuroReal(d, D) {
  return Object.entries(d?.paises || {})
    .map(([k, p]) => [k, comFed(k, p, D)]) // v1652: EUA com o Fed central
    .filter(([k, p]) => !EURO.has(k) && p.juroReal && Number.isFinite(p.juroReal.v))
    .map(([k, p]) => ({ num: k, n: p.n, v: p.juroReal.v, juros: p.juros?.v, jurosTxt: p.juros?.texto || null, infl: p.infl?.v, per: p.infl?.per }))
    .sort((a, b) => b.v - a.v);
}
/** Linhas do país para a tabela: [nome, atual, anterior, período, fonte]. */
function linhasPais(d, num) {
  const p = comFed(num, d?.paises?.[num]); // v1652: EUA com o Fed central
  if (!p) return [];
  const L = [];
  const add = (nome, x, extra = '') => { if (x && Number.isFinite(x.v)) L.push([nome, nf(x.v) + '%' + extra, x.ant != null ? nf(x.ant) : '—', periodo(x.per), x.fonte || '']); };
  if (p.juros?.texto && Number.isFinite(p.juros.v)) L.push(['Juros básicos', p.juros.texto, p.juros.ant != null ? nf(p.juros.ant) : '—', periodo(p.juros.per), p.juros.fonte || '']); // v1652: faixa do Fed
  else add(EURO.has(num) ? 'Juros do BCE' : 'Juros básicos', p.juros, p.juros?.antigo ? ' (série parada)' : '');
  if (p.ciclo) {
    const fCiclo = p.ciclo.movimento_atual || p.ciclo.fase;
    const fonteCiclo = p.ciclo.tendencia_6m ? ('6m: ' + p.ciclo.tendencia_6m + ' · BIS') : 'saldo dos movimentos, série do BIS';
    L.push(['Ciclo: ' + (NOME_FASE[fCiclo] || fCiclo), p.ciclo.m6 ? sinal(p.ciclo.m6.pb, 0) + ' pb (6m)' : '—', p.ciclo.m12 ? sinal(p.ciclo.m12.pb, 0) + ' pb (12m)' : '—', periodo(p.ciclo.ate), fonteCiclo]);
  }
  add('Inflação (12 meses)', p.infl);
  if (p.juroReal && Number.isFinite(p.juroReal.v)) {
    L.push(['Juro real', sinal(p.juroReal.v) + '%', p.juroReal.ant != null ? sinal(p.juroReal.ant) : '—', periodo(p.juroReal.per), p.juroReal.fonte || 'juros − inflação 12 meses']);
  }
  if (p.juroRealExAnte?.disponivel && Number.isFinite(p.juroRealExAnte.v)) {
    L.push(['Juro real Ex-Ante (12m)', sinal(p.juroRealExAnte.v) + '%', '—', periodo(p.juroRealExAnte.per), p.juroRealExAnte.fonte || 'Expectativa 12m']);
  }
  add('Desemprego', p.des);
  add('PIB (crescimento)', p.pib);
  add('Dívida bruta / PIB', p.divida);
  return L;
}
/** Completa os itens sem valor da fonte principal do Terminal (função macro) com o macro global. */
function hidratar(E, d) {
  if (!E || !Array.isArray(E.paises) || !d?.paises) return E;
  const resolvidos = new Set();
  const qual = (nome) => { const s = String(nome || '').toLowerCase(); return /desemprego/.test(s) ? 'des' : /infla/.test(s) && !/n[uú]cleo/.test(s) ? 'infl' : /^pib/.test(s) ? 'pib' : /^juros (do|b[aá]sicos)/.test(s) ? 'juros' : null; };
  for (const G of E.paises) {
    const p = d.paises[MAC_PARA_NUM[G.id]];
    if (!p) continue;
    for (const it of G.itens || []) {
      if (it.atual != null) continue;
      const k = qual(it.nome), x = k && p[k];
      if (!x || !Number.isFinite(x.v)) continue;
      it.atual = x.v; if (it.anterior == null) it.anterior = x.ant; it.periodo = it.periodo || periodo(x.per);
      it.fonte = x.fonte + ' (reserva)'; it.erro = null;
      resolvidos.add(G.nome + '|' + it.nome);
    }
  }
  if (resolvidos.size && Array.isArray(E.falhas)) E.falhas = E.falhas.filter((f) => !resolvidos.has(f.pais + '|' + f.nome));
  return E;
}
/** Legenda do modo (cor nunca sozinha: sempre com texto). */
function legenda(d, modo) {
  const m = MODOS[modo];
  if (!m) return '';
  if (modo === 'ciclo') {
    const pl = placarCiclo(d);
    return ['cortando', 'subindo', 'parado'].map((f) => `<i style="background:${COR_CICLO[f]}"></i>${NOME_FASE[f]} (${pl[f].length})`).join(' ') + ' · saldo dos últimos 6 meses · toque num país';
  }
  if (modo === 'surp') {
    const s = surpDe(d);
    if (!s) return 'Carregando o índice de surpresa…';
    return `<i style="background:rgba(${COR_SURP.abaixo},0.85)"></i>abaixo do consenso <i style="background:${COR_SURP.neutro}"></i>perto (±0,25) <i style="background:rgba(${COR_SURP.acima},0.85)"></i>acima · média das surpresas em desvios, 90 dias, peso maior às recentes; mín. 5 divulgações · países do euro sem dado próprio usam a Zona do Euro`;
  }
  const e = escala(d, modo);
  return `<i style="background:rgba(129,140,248,0.2)"></i>${m.baixo}${e ? ' (' + nf(e.min, 1) + '%)' : ''} <i style="background:rgba(129,140,248,0.9)"></i>${m.alto}${e ? ' (' + nf(e.max, 1) + '%)' : ''} · toque num país`;
}
/** Bloco "Juros no mundo": placar do ciclo + ranking do juro real com o Brasil sempre visível. */
function resumoJuros(d, sel) {
  if (!d?.paises) return '';
  // v1652: sem o Fed central na memória, pede uma vez ao módulo central (sem timer); a tela do mapa também
  // o carrega ao abrir. Até lá, os EUA seguem com o BIS.
  try { const D = w.DiarioDados; if (D && !fedCentral(D) && typeof D.carregar === 'function' && !pediuFed) { pediuFed = true; D.carregar().catch(() => {}); } } catch (e) { /* segue com o BIS */ }
  const pl = placarCiclo(d), rk = rankingJuroReal(d);
  if (!pl.total && !rk.length) return '';
  const lista = (arr) => arr.slice(0, 6).map((x) => `${esc(x.n)} <span class="mg-num">${sinal(x.pb, 0)} pb</span>`).join(' · ');
  const posBr = rk.findIndex((x) => x.num === '076');
  const top = rk.slice(0, 8);
  if (posBr >= 8) top.push(rk[posBr]);
  const linhas = top.map((x) => {
    const pos = rk.indexOf(x) + 1;
    return `<tr class="${x.num === sel ? 'mg-sel' : ''}${x.num === '076' ? ' mg-br' : ''}"><td class="mg-num">${pos}º</td><td>${esc(x.n)}</td><td class="num mg-num">${sinal(x.v)}%</td><td class="num mg-num mut">${x.jurosTxt ? esc(x.jurosTxt) : x.juros != null ? nf(x.juros) : '—'}</td><td class="num mg-num mut">${x.infl != null ? nf(x.infl) : '—'}</td></tr>`;
  }).join('');
  return `<div class="mg1315" aria-label="Juros no mundo">
  <div class="trsec">Ciclo de juros no mundo</div>
  <p class="mg-placar"><b class="mg-num">${pl.cortando.length}</b> cortando · <b class="mg-num">${pl.subindo.length}</b> subindo · <b class="mg-num">${pl.parado.length}</b> parados <span class="mut">(de ${pl.total} bancos centrais; saldo dos últimos 6 meses até ${esc(periodo(pl.ate))}; BIS)</span></p>
  ${pl.cortando.length ? `<p class="mg-lin"><b>Cortando:</b> ${lista(pl.cortando)}</p>` : ''}
  ${pl.subindo.length ? `<p class="mg-lin"><b>Subindo:</b> ${lista(pl.subindo)}</p>` : ''}
  ${rk.length ? `<div class="trsec">Juro real comparado</div>
  <div class="mg-tab"><table class="mg-t"><thead><tr><th>#</th><th>País</th><th class="num">Juro real</th><th class="num">Juros</th><th class="num">Inflação</th></tr></thead><tbody>${linhas}</tbody></table></div>
  <p class="mg-nota mut">Juro real Ex-Post (Fisher) entre juros básicos e inflação observada em 12 meses (inflação passada, não a esperada). ${rk.length} economias${posBr >= 0 ? `; o Brasil está em ${posBr + 1}º` : ''}. Países do euro aparecem uma vez, como Zona do Euro.</p>` : ''}
</div>`;
}

/* ---------- carga (navegador) ---------- */
let dados = null, carregando = null;
function lerCache() {
  try { const j = JSON.parse(w.localStorage?.getItem(CHAVE) || 'null'); if (j?.d?.paises) return j; } catch (e) { /* sem armazenamento */ }
  return null;
}
function carregar(f = w.fetch) {
  if (dados && Date.now() - (dados._em || 0) < TTL) return Promise.resolve(dados);
  const c = lerCache();
  if (c) { dados = c.d; dados._em = c.em; if (Date.now() - c.em < TTL) return Promise.resolve(dados); }
  if (carregando || typeof f !== 'function') return carregando || Promise.resolve(dados);
  carregando = (async () => {
    for (const u of URLS) {
      try {
        const r = await f(u, { cache: 'no-cache' });
        if (!r.ok) continue;
        const j = await r.json();
        if (!j?.paises) continue;
        const em = Date.now();
        dados = j; dados._em = em;
        try { w.localStorage?.setItem(CHAVE, JSON.stringify({ em, d: j })); } catch (e) { /* cheio ou bloqueado */ }
        try { w.dispatchEvent?.(new CustomEvent('diario:macro-global')); } catch (e) { /* sem DOM */ }
        return dados;
      } catch (e) { /* tenta a próxima */ }
    }
    return dados;
  })().finally(() => { carregando = null; });
  return carregando;
}

const api = {
  versao: 1315, MODOS, EURO, URLS, periodo, valor, escala, cor, placarCiclo, rankingJuroReal, linhasPais, hidratar, legenda, resumoJuros, carregar, comFed,
  dados: () => dados,
};
if (typeof module === 'object' && module.exports) module.exports = api;
if (w && typeof w === 'object') w.DiarioMacroGlobal = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
