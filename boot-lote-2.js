/* Lote de boot (15 módulos) · SHA256 b01972ba58bcdb7062d664af90b709586a1be60b30331a05d682a728a99f17cc */
/* === src/shared/confluencia-inicio.js === */
/* v1269 — Alerta de confluência no Início.
 * Acompanha os ativos da carteira que têm par (ações com ADR, ações dos EUA) e os futuros que você operou
 * nos últimos 90 dias. O cálculo é o mesmo da ficha do ativo (motor central + candles diários da Cloudflare),
 * feito no aparelho e guardado por 6 h. Sem polling: só recalcula quando o Início é desenhado e o cache venceu. */
;(function(w,d){
'use strict';
if(!d||w.DiarioConfluenciaInicio)return;
const KEY='dt-confluencia-inicio-v1269',TTL=6*3600e3,MAX=8;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let rodando=null,aviso=null;
function ler(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch{return null}}
function gravar(v){try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}}
/* Lista acompanhada: carteira com par + futuros operados (90 dias). */
function lista(){
 const F=w.DiarioFicha,out=[];if(!F?.temPar)return out;
 const add=t=>{t=String(t||'').toUpperCase().replace(/\.SA$/,'').trim();if(!t)return;const k=F.futuro?.(t)||t;if(!out.includes(k)&&F.temPar(k))out.push(k)};
 try{(w.pfCalc?.().pos||[]).sort((a,b)=>(b.v||0)-(a.v||0)).forEach(p=>add(p.tk))}catch{}
 try{const lim=Date.now()-90*864e5;(typeof S!=='undefined'&&Array.isArray(S.trades)?S.trades:[]).forEach(t=>{const dt=Date.parse(String(t.dtx||t.dt||'').slice(0,10));if(dt>=lim&&F.futuro?.(t.ativo))add(t.ativo)})}catch{}
 return out.slice(0,MAX);
}
function sinalDe(r){
 if(!r?.valido)return null;
 if(r.tipo==='confluencia')return {sinal:r.sinal,leitura:r.leitura,par:r.parNome||r.parTicker};
 const s=r.b3?.emSuporte&&r.ny?.emSuporte?'suporte_confirmado':r.b3?.emSuporte?'suporte_sozinho':'neutro';
 return {sinal:s,leitura:r.leitura,par:r.adrTicker};
}
/* Dispara o cálculo se o cache venceu ou a lista mudou; ao terminar chama onPronto (redesenho síncrono do card). */
function atualizar(onPronto){
 if(onPronto)aviso=onPronto;
 const L=lista(),c=ler(),chave=L.join(',');
 if(!L.length||rodando||(c&&c.chave===chave&&Date.now()-c.em<TTL))return;
 const ctrl=new AbortController();
 rodando=(async()=>{
  const itens=[];
  for(const tk of L){
   if(ctrl.signal.aborted)break;
   try{const r=await w.DiarioFicha.confluenciaDe(tk,ctrl.signal);const s=sinalDe(r);if(s)itens.push({tk,...s})}catch{}
  }
  gravar({em:Date.now(),chave,itens});
 })().finally(()=>{rodando=null;w.removeEventListener('diario:render',sair);if(!ctrl.signal.aborted){try{aviso?.()}catch{}}});
 /* Sair do Início cancela o que estiver em andamento. */
 const sair=()=>{if(d.body?.dataset?.v4route&&d.body.dataset.v4route!=='home'){ctrl.abort();w.removeEventListener('diario:render',sair)}};
 w.addEventListener('diario:render',sair);
}
function html(){
 const c=ler();if(!c||!Array.isArray(c.itens))return '';
 const ok=c.itens.filter(x=>x.sinal==='suporte_confirmado'||x.sinal==='resistencia_confirmada');
 if(!ok.length)return '';
 const hora=new Date(c.em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 return '<header><h2>Confluência nos seus ativos</h2><span class="ui-badge">diário · '+E(hora)+'</span></header>'+
  '<ul class="i1269-lista">'+ok.map(x=>'<li><button type="button" class="i1269-it" data-fa-abrir="'+E(x.tk)+'"><b>'+E(x.tk)+'</b><span class="i1269-tag '+(x.sinal==='suporte_confirmado'?'s':'r')+'">'+(x.sinal==='suporte_confirmado'?'Suporte confirmado':'Resistência confirmada')+'</span><small>'+E(x.leitura)+'</small></button></li>').join('')+'</ul>'+
  '<p class="mut sm">Mesmo cálculo da ficha do ativo (suporte/resistência com 2+ toques, par de outro mercado no nível que confirma). Toque para abrir a ficha com o histórico e a amostra. Não é recomendação.</p>';
}
const css=d.createElement('style');css.textContent=
 '.i1269-lista{list-style:none;margin:0;padding:0;display:grid;gap:6px}'+
 '.i1269-it{width:100%;display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:center;text-align:left;min-height:44px;padding:10px 12px;border-radius:12px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.06));background:var(--lg-l2,rgba(255,255,255,.035));color:inherit;font:inherit;cursor:pointer}'+
 '.i1269-it b{font-variant-numeric:tabular-nums;white-space:nowrap}.i1269-it small{grid-column:1/-1;color:#94A3B8;font-size:12px;line-height:1.35}'+
 '.i1269-tag{justify-self:start;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap}.i1269-tag.s{background:rgba(16,185,129,.14);color:#10B981}.i1269-tag.r{background:rgba(239,68,68,.14);color:#EF4444}';
d.head.appendChild(css);
w.DiarioConfluenciaInicio=Object.freeze({atualizar,html,lista,_ler:ler});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
;
/* === src/shared/agenda-ativos.js === */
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
;
/* === src/shared/cvm-carteira-v1308.js === */
/* v1308 — Fatos relevantes e comunicados ao mercado (CVM) das empresas da carteira, no Início.
 * Fonte: Worker /v1/cvm-docs (RAD da CVM com cache compartilhado na borda). O aparelho manda só as raízes
 * dos tickers brasileiros (PETR, VALE…), nunca valores ou quantidades. Sem Supabase e sem timers:
 * um pedido a cada 30 min no máximo, guardado no aparelho, cancelado ao sair do Início.
 * "Novo" = entregue depois da última vez que você marcou como lidos. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCvmCarteira = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
'use strict';

const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
const LS_DADOS = 'cvm1308:dados', LS_VISTO = 'cvm1308:visto';
const TTL = 30 * 60e3, MIN_MANUAL = 60e3, MAX_ITENS = 8;
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = (f) => { try { return f(w.localStorage); } catch (e) { return null; } };

/** Tickers da carteira → raízes brasileiras únicas e ordenadas (PETR4, PETR3 → PETR). */
function raizes(lista) {
  return [...new Set((lista || []).map((t) => String(t || '').toUpperCase().replace(/\.SA$/, '').match(/^([A-Z][A-Z0-9]{3})\d{1,2}$/)?.[1]).filter(Boolean))].sort();
}

/** Ticker da carteira que representa a raiz (o de maior valor), para abrir a ficha. */
function tickerDaRaiz(raiz, pos) {
  const c = (pos || []).filter((p) => String(p.tk || '').toUpperCase().startsWith(raiz)).sort((a, b) => (b.v || 0) - (a.v || 0));
  return c[0]?.tk || raiz + '3';
}

/** Marca "novo" o que foi entregue depois do último "marcar como lidos". */
function marcarNovos(itens, visto) {
  return (itens || []).map((x) => ({ ...x, novo: !visto || String(x.entrega) > String(visto) }));
}

const quando = (iso) => {
  const d = new Date(iso);
  if (!Number.isFinite(+d)) return '';
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
};

/* ---------- dados ---------- */
let estado = ls((s) => JSON.parse(s.getItem(LS_DADOS) || 'null')) || null; // {em, chave, j} | {em, chave, erro}
let ctl = null, carregando = false, ultimoManual = 0;

function precisa(chave) { return !estado || estado.chave !== chave || Date.now() - (estado.em || 0) > TTL; }

async function buscar(chave) {
  if (carregando) return;
  carregando = true; ctl?.abort(); ctl = new AbortController();
  pintar();
  try {
    const r = await fetch(PUB + '/v1/cvm-docs?r=' + encodeURIComponent(chave), { credentials: 'omit', signal: ctl.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !Array.isArray(j.itens)) throw Error(j?.error || 'HTTP ' + r.status);
    estado = { em: Date.now(), chave, j };
  } catch (e) {
    if (e?.name === 'AbortError') { carregando = false; return; }
    estado = { em: Date.now(), chave, erro: 'CVM indisponível agora', j: estado?.chave === chave ? estado.j : null };
  }
  carregando = false;
  ls((s) => s.setItem(LS_DADOS, JSON.stringify(estado)));
  pintar();
  try { w.document?.dispatchEvent?.(new CustomEvent('diario:cvm', { detail: { em: estado.em } })); } catch (e) { /* v1441: avisa o radar de eventos */ }
}

/* ---------- tela ---------- */
let ultimoPos = [];
function corpo(pos) {
  const rz = raizes(pos.map((p) => p.tk));
  const chave = rz.join(',');
  const j = estado?.chave === chave ? estado.j : null;
  if (!j) {
    if (estado?.erro && estado.chave === chave) return `<p class="pc-mut">A CVM não respondeu agora; os comunicados das ${rz.length} empresas da carteira aparecem aqui quando ela voltar.</p>` + rodape(null, rz);
    return `<p class="pc-mut">Buscando fatos relevantes e comunicados das ${rz.length} empresas da carteira na CVM…</p>`;
  }
  const visto = ls((s) => s.getItem(LS_VISTO));
  const itens = marcarNovos(j.itens, visto);
  const novos = itens.filter((x) => x.novo).length;
  const lista = itens.length
    ? `<ul class="cvm1308-l">${itens.slice(0, MAX_ITENS).map((x) => {
        const tk = tickerDaRaiz(x.raiz, pos), fato = /fato/i.test(x.categoria);
        return `<li><button type="button" class="cvm1308-tk" data-fa-abrir="${E(tk)}" aria-label="Abrir a ficha de ${E(tk)}">${E(tk)}</button>` +
          `<div class="cvm1308-t"><span class="cvm1308-meta"><span class="cvm1308-cat${fato ? ' fato' : ''}">${fato ? 'FATO RELEVANTE' : 'COMUNICADO'}</span>${x.novo ? '<span class="cvm1308-novo">NOVO</span>' : ''}<time datetime="${E(x.entrega)}">${E(quando(x.entrega))}</time></span>` +
          `<a href="${E(x.link)}" target="_blank" rel="noopener noreferrer">${E(x.assunto)}<span class="sr-only"> (abre o documento na CVM)</span></a></div></li>`;
      }).join('')}</ul>` + (itens.length > MAX_ITENS ? `<p class="pc-mut">Mais ${itens.length - MAX_ITENS} documentos no período; os ${MAX_ITENS} mais recentes estão acima.</p>` : '')
    : `<p class="pc-mut">Nenhum fato relevante ou comunicado das ${rz.length} empresas da carteira nos últimos ${j.dias || 7} dias.</p>`;
  return `<div class="cvm1308-top"><span class="pc-mut">${itens.length} documento${itens.length === 1 ? '' : 's'} em ${j.dias || 7} dias${novos ? ` · ${novos} novo${novos === 1 ? '' : 's'}` : ''}</span>` +
    (novos ? '<button type="button" class="cvm1308-b" data-cvm-lido>Marcar como lidos</button>' : '') + '</div>' + lista + rodape(j, rz);
}
function rodape(j, rz) {
  const sem = j?.semCodigo?.length ? ` Fora da lista de empresas da B3 (fundos e BDRs não entram): ${E(j.semCodigo.join(', '))}.` : '';
  const ts = j?.consultadoEm || (estado?.em ? new Date(estado.em).toISOString() : '');
  const em = ts ? ' CVM lida em ' + E(quando(ts)) + '.' : '';
  return `<p class="pc-mut cvm1308-f">Fonte: CVM · RAD (Fato Relevante e Comunicado ao Mercado), ${rz.length} empresas da carteira${j ? `, entre ${Number(j.totalMercado || 0).toLocaleString('pt-BR')} documentos do mercado no período` : ''}.${em}${sem} ` +
    `<button type="button" class="cvm1308-b" data-cvm-atualizar${carregando ? ' disabled' : ''}>${carregando ? 'Atualizando…' : 'Atualizar'}</button></p>`;
}

/** Bloco do painel da carteira (chamado no render do Início). */
function html(pos) {
  const L = (pos || []).filter((p) => /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(String(p.tk || '')) && (!p.mk || /BR|B3/i.test(p.mk)));
  ultimoPos = L;
  if (!L.length) return '';
  const chave = raizes(L.map((p) => p.tk)).join(',');
  if (precisa(chave) && !carregando) void buscar(chave);
  return `<h3 class="pc-h3">Comunicados da CVM</h3><div id="cvm1308" class="cvm1308">${corpo(L)}</div>`;
}
function pintar() {
  const el = w.document?.getElementById('cvm1308');
  if (el && ultimoPos.length) { w.DiarioScrollAbas?.capture?.(el); el.innerHTML = corpo(ultimoPos); w.DiarioScrollAbas?.restore?.(el); }
}

w.document?.addEventListener?.('click', (e) => {
  if (e.target.closest?.('[data-cvm-lido]')) {
    const top = (estado?.j?.itens || []).reduce((m, x) => (String(x.entrega) > m ? String(x.entrega) : m), '');
    if (top) ls((s) => s.setItem(LS_VISTO, top));
    pintar();
    return;
  }
  if (e.target.closest?.('[data-cvm-atualizar]')) {
    if (carregando || Date.now() - ultimoManual < MIN_MANUAL || !ultimoPos.length) return;
    ultimoManual = Date.now();
    void buscar(raizes(ultimoPos.map((p) => p.tk)).join(','));
  }
});
/* Sair do Início cancela o pedido pendente. */
w.document?.addEventListener?.('diario:render', (ev) => {
  const r = ev?.detail?.route;
  if (r && r !== 'home' && !String(r).startsWith('home') && ctl && carregando) { ctl.abort(); ctl = null; carregando = false; }
});

return Object.freeze({ versao: 1308, raizes, tickerDaRaiz, marcarNovos, html });
});
;
/* === src/shared/raio-x-v1737.js === */
/* v1737 — Raio-X da carteira e dos trades, e a conta única de Sharpe da conta. Só leitura e só no aparelho.
 * As definições de retorno, volatilidade, beta e maior queda são as do gs-quant (Goldman Sachs, Apache 2.0); tests/v1737-raio-x.test.cjs compara
 * as contas do app com números gerados por ele. Aqui não há código copiado. */
;(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioRaioX = api; })(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const fin = (x) => typeof x === 'number' && Number.isFinite(x), soma = (a) => a.reduce((s, x) => s + x, 0), media = (a) => soma(a) / a.length, DIA = /^\d{4}-\d{2}-\d{2}$/;
  const desvio = (a) => { if (a.length < 2) return NaN; const m = media(a); return Math.sqrt(soma(a.map((x) => (x - m) ** 2)) / (a.length - 1)); }, entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  /** Dias de segunda a sexta entre duas datas. Feriado conta como dia parado: a diferença é pequena e puxa o número para baixo, nunca para cima. */
  function uteis(de, ate) { const o = []; for (let t = Date.parse(de + 'T12:00:00Z'), f = Date.parse(ate + 'T12:00:00Z'); t <= f && o.length < 8000; t += 864e5) { const x = new Date(t), s = x.getUTCDay(); if (s && s < 6) o.push(x.toISOString().slice(0, 10)); } return o; }
  /** Sharpe e Sortino da conta. dias: [[data, retorno]]. Dia sem operar entra como zero: contar só os dias operados e multiplicar por √252 infla o número
   *  de quem opera poucos dias. Com menos de 20 dias úteis não há conta. */
  function sharpeConta(dias, { rfDia = 0 } = {}) {
    const m = new Map(); for (const [d, r] of dias || []) if (DIA.test(d) && fin(r)) m.set(d, (m.get(d) || 0) + r); const ks = [...m.keys()].sort(); if (ks.length < 5) return { sharpe: null, sortino: null, n: ks.length };
    const todos = [...new Set([...uteis(ks[0], ks.at(-1)), ...ks])], ex = todos.map((d) => (m.has(d) ? m.get(d) - rfDia : 0)); if (ex.length < 20) return { sharpe: null, sortino: null, n: ex.length };
    const me = media(ex), s = desvio(ex), q = Math.sqrt(soma(ex.map((x) => Math.min(0, x) ** 2)) / ex.length), R = Math.sqrt(252); return { sharpe: s > 1e-12 ? (me / s) * R : null, sortino: q > 1e-12 ? (me / q) * R : null, n: ex.length };
  }
  /** Fases ruins: do topo até voltar ao topo. pontos: [[data, valor]]; rel = queda em % do topo; senão, em dinheiro. */
  function fases(pontos, rel) {
    const o = []; let pico = null, a = null; for (const [d, v] of pontos) { if (pico == null || v >= pico.v) { if (a) { a.fim = d; o.push(a); a = null; } pico = { d, v }; continue; } const q = rel ? v / pico.v - 1 : v - pico.v; if (!a) a = { de: pico.d, vale: d, fundo: q, fim: null }; else if (q < a.fundo) { a.fundo = q; a.vale = d; } a.ate = d; }
    if (a) o.push(a); return o.map((x) => ({ ...x, dias: entre(x.de, x.fim || x.ate) }));
  }
  /** port e ibov: retornos diários alinhados; dias: a data de partida e a de cada retorno. */
  function carteira(port, ibov, dias) {
    const n = port?.length || 0; if (n < 60 || ibov?.length !== n || dias?.length !== n + 1) return null; const mp = media(port), mi = media(ibov); let c = 0, vi = 0, vp = 0; for (let i = 0; i < n; i++) { c += (port[i] - mp) * (ibov[i] - mi); vi += (ibov[i] - mi) ** 2; vp += (port[i] - mp) ** 2; } if (!(vi > 0) || !(vp > 0)) return null;
    const beta = c / vi, acum = (r) => { let x = 1; return [[dias[0], 1], ...r.map((y, i) => [dias[i + 1], (x *= 1 + y)])]; }, tot = (r) => (acum(r).at(-1)[1] - 1) * 100, sobra = port.map((r, i) => r - beta * ibov[i]), s = desvio(sobra), sobe = ibov.map((r, i) => (r > 0 ? i : -1)).filter((i) => i >= 0), cai = ibov.map((r, i) => (r < 0 ? i : -1)).filter((i) => i >= 0);
    const cap = (l) => (l.length >= 20 ? (soma(l.map((i) => port[i])) / soma(l.map((i) => ibov[i]))) * 100 : null), pior = (r) => { const f = fases(acum(r), true); return f.length ? { ...f.reduce((a, b) => (b.fundo < a.fundo ? b : a)), agora: f.at(-1).fim ? null : f.at(-1) } : null; }, ret = tot(port), bolsa = tot(ibov.map((x) => beta * x));
    return { n, de: dias[0], ate: dias.at(-1), ret, ibov: tot(ibov), beta, r2: (c * c) / (vi * vp), daBolsa: bolsa, escolhas: ret - bolsa, t: s > 1e-12 ? media(sobra) / (s / Math.sqrt(n)) : null, alta: cap(sobe), baixa: cap(cai), nAlta: sobe.length, nBaixa: cai.length, queda: pior(port), quedaIbov: pior(ibov) };
  }
  /** Histórico de verdade (perfCalc da Carteira): D datas, I cota, ib Ibovespa. Período escolhido se tiver 60 pregões; senão, tudo. */
  function daCota(h, i0 = 0) {
    const faz = (k) => { const D = [], I = [], B = []; for (let i = k; i < (h?.D?.length || 0); i++) if (h.I?.[i] > 0 && h.ib?.[i] > 0) { D.push(h.D[i]); I.push(h.I[i]); B.push(h.ib[i]); } const r = (v) => v.slice(1).map((x, i) => x / v[i] - 1); return carteira(r(I), r(B), D); }, x = faz(i0) || (i0 ? faz(0) : null); return x ? { ...x, real: true } : null;
  }
  /** regs: {d: data, v: resultado em R$}. */
  function trades(regs) {
    const L = (regs || []).filter((x) => x && DIA.test(x.d || '') && fin(+x.v)).map((x) => ({ d: x.d, v: +x.v })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)); if (L.length < 10) return null;
    const m = new Map(); for (const x of L) m.set(x.d, (m.get(x.d) || 0) + x.v); const D = [...m.entries()], vs = D.map((x) => x[1]), total = soma(vs), ord = [...vs].sort((a, b) => b - a), k = Math.max(1, Math.round(D.length / 10)), topo = soma(ord.slice(0, k).filter((x) => x > 0)); if (D.length < 5) return null;
    let depende = null; if (total > 0) { let s = total; depende = 0; for (const x of ord) { if (s <= 0) break; s -= x; depende++; } } let seq = 0, atual = 0; for (const x of L) { if (x.v < 0) seq = Math.max(seq, ++atual); else if (x.v > 0) atual = 0; }
    let s = 0; const f = fases([[D[0][0], 0], ...D.map(([d, v]) => [d, (s += v)])], false), fech = f.filter((x) => x.fim).map((x) => x.dias).sort((a, b) => a - b), dp = desvio(vs), t = dp > 1e-9 ? media(vs) / (dp / Math.sqrt(vs.length)) : null;
    return { n: L.length, dias: D.length, de: D[0][0], ate: D.at(-1)[0], total, k, topo, semTopo: total - topo, depende, bons: vs.filter((x) => x > 0).length, seq, atual, funda: f.length ? f.reduce((a, b) => (b.fundo < a.fundo ? b : a)) : null, longa: f.length ? f.reduce((a, b) => (b.dias > a.dias ? b : a)) : null, tipica: fech.length >= 3 ? fech[fech.length >> 1] : null, aberta: f.length && !f.at(-1).fim ? f.at(-1) : null, t, faltam: t > 0 && t < 2 ? Math.ceil(D.length * (2 / t) ** 2) - D.length : null };
  }

  /* ---------- texto e tela ---------- */
  const N = (v, c = 0) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—'), P = (v, c = 1) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), c) + '%' : '—'), RS = (v) => (v < 0 ? '−' : '') + 'R$ ' + N(Math.abs(v)), dt = (d) => String(d || '').split('-').reverse().join('/'), du = (n) => n + (n === 1 ? ' dia' : ' dias');
  /** Linhas prontas: [rótulo, valor, explicação, sinal]. As mesmas no Início e no Terminal. */
  function linhasCarteira(x) {
    if (!x) return []; const q = x.queda; return [
      ['Quando o Ibovespa sobe', x.alta == null ? '—' : x.alta < 0 ? 'cai, em média' : 'pega ' + N(x.alta) + '% da alta', x.nAlta + ' dias de alta', 0], ['Quando o Ibovespa cai', x.baixa == null ? '—' : x.baixa < 0 ? 'sobe, em média' : 'pega ' + N(x.baixa) + '% da queda', x.nBaixa + ' dias de queda', 0],
      ['Resultado no período', P(x.ret), 'Ibovespa: ' + P(x.ibov), x.ret], ['Veio da bolsa', P(x.daBolsa), 'o que o Ibovespa explica', x.daBolsa], ['Veio das suas escolhas', P(x.escolhas), Math.abs(x.t ?? 0) >= 2 ? 'difícil de explicar só por sorte' : 'ainda pode ser sorte ou azar', x.escolhas],
      ['Para se recuperar', !q ? 'sem queda' : q.fim ? du(entre(q.vale, q.fim)) + ' do fundo ao topo' : 'ainda não voltou', q ? 'queda de ' + N(Math.abs(q.fundo) * 100, 1) + '%, fundo em ' + dt(q.vale) : '', 0]];
  }
  const notaCarteira = (x) => (x ? (x.real ? `É a sua carteira de verdade, com aportes, trocas e proventos, de ${dt(x.de)} a ${dt(x.ate)} (${x.n} pregões).` : `Usa a carteira de hoje, com os pesos de hoje, de ${dt(x.de)} a ${dt(x.ate)} (${x.n} pregões), sem dividendos. Não é o que você ganhou de verdade: quem compra o que já subiu aparece bem aqui.`) + `${x.r2 < 0.2 ? ' Sua carteira anda pouco com o Ibovespa, então a divisão entre bolsa e escolhas é fraca.' : ''}` : '');
  const CSS = `:is(#app,#fx) .rx37{margin-top:12px}:is(#app,#fx) .rx37 h2{margin:0 0 2px!important;font-size:16px}:is(#app,#fx) .rx37>small{display:block;margin-bottom:10px;color:var(--gf-tx2)}:is(#app,#fx) .rx37-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(min-width:901px){:is(#app,#fx) .rx37-g{grid-template-columns:repeat(3,minmax(0,1fr))}#app .pc868 .rx37-g{grid-template-columns:repeat(2,minmax(0,1fr))}}:is(#app,#fx) .rx37-g div{min-width:0;padding:10px 12px;border-radius:12px;background:var(--gf-l2);border:1px solid var(--gf-bd)}:is(#app,#fx) .rx37-g span{display:block;font-size:12px;color:var(--gf-tx2)}:is(#app,#fx) .rx37-g b{display:block;margin:2px 0;font:600 17px/1.35 var(--gf-mono);font-variant-numeric:tabular-nums;color:var(--gf-tx)}:is(#app,#fx) .rx37-g b.g{color:var(--gf-ganho,#3fb97c)}:is(#app,#fx) .rx37-g b.r{color:var(--gf-perda,#f87171)}:is(#app,#fx) .rx37-g small{display:block;font-size:12px;line-height:1.4;color:var(--gf-tx2)}:is(#app,#fx) .rx37 p{margin:10px 0 0;font-size:13px;line-height:1.5;color:var(--gf-tx2)}:is(#app,#fx) .rx37 p.f{font-size:14px;color:var(--gf-tx)}`;
  const estilo = () => { const d = w.document; if (!d || d.getElementById('rx37-css')) return; const s = d.createElement('style'); s.id = 'rx37-css'; s.textContent = CSS; d.head.appendChild(s); };
  const grade = (l) => `<div class="rx37-g">${l.map(([a, b, c, s]) => `<div><span>${a}</span><b class="${s > 0 ? 'g' : s < 0 ? 'r' : ''}">${b}</b><small>${c}</small></div>`).join('')}</div>`;
  function htmlCarteira(x) { if (!x) return ''; estilo(); return `<div class="rx37">${grade(linhasCarteira(x))}<p>${notaCarteira(x)}</p></div>`; }
  function frase(x) {
    if (x.total <= 0) return `Seus ${x.n} trades somam ${RS(x.total)}. Mesmo com os ${x.k === 1 ? 'ganhos do melhor dia' : 'ganhos dos ' + x.k + ' melhores dias'}, o saldo ficou negativo.`;
    return x.depende <= Math.max(2, x.dias * 0.05) ? `Sem ${x.depende === 1 ? 'o melhor dia' : 'os ' + x.depende + ' melhores dias'}, o resultado some. Ele depende de poucos dias bons.` : `O resultado não depende de um dia só: seria preciso tirar os ${x.depende} melhores dias, de ${x.dias}, para ele sumir.`;
  }
  function htmlTrades(regs) {
    const x = trades(regs); if (!x) return ''; estilo(); const fa = x.funda, lo = x.longa;
    const l = [[x.k === 1 ? 'Melhor dia' : 'Os ' + x.k + ' melhores dias', RS(x.topo), 'de ' + x.dias + ' dias operados', x.topo], ['Sem ' + (x.k === 1 ? 'ele' : 'eles'), RS(x.semTopo), 'o que sobra do total de ' + RS(x.total), x.semTopo], ['Pior sequência', x.seq + (x.seq === 1 ? ' perda' : ' perdas seguidas'), x.atual ? 'agora: ' + x.atual + (x.atual === 1 ? ' perda' : ' seguidas') : 'agora: nenhuma', 0],
      ['Fase ruim mais funda', fa ? RS(fa.fundo) : 'nenhuma', fa ? `de ${dt(fa.de)} a ${dt(fa.vale)}` + (fa.fim ? '' : ', ainda não voltou') : '', fa ? -1 : 0], ['Fase ruim mais longa', lo ? du(lo.dias) : 'nenhuma', lo ? (lo.fim ? 'até voltar ao topo' : 'e ainda aberta') + (x.tipica != null ? '; a do meio durou ' + du(x.tipica) : '') : '', 0], ['Onde você está', x.aberta ? 'abaixo do topo há ' + du(x.aberta.dias) : 'no topo', x.aberta ? 'topo em ' + dt(x.aberta.de) : 'resultado acumulado na máxima', 0]];
    const so = x.dias < 20 || x.t == null ? `Com ${x.dias} dias operados, ainda é cedo para separar método de sorte.` : x.t >= 2 ? `Em ${x.dias} dias operados, o ganho médio é grande demais para ser explicado só pela sorte. Isso não garante os próximos.` : x.t <= -2 ? `Em ${x.dias} dias operados, a perda se repete demais para ser só azar. Vale rever o que você faz antes de aumentar a mão.` : x.t > 0 && x.faltam <= 1000 ? `Em ${x.dias} dias operados, ainda não dá para separar método de sorte. No mesmo ritmo, faltariam uns ${N(x.faltam)} dias.` : `Em ${x.dias} dias operados, o resultado médio ainda se confunde com sorte ou azar.`;
    return `<section class="v4-card rx37" aria-label="Raio-X dos seus trades"><h2>Raio-X dos seus trades</h2><small>${x.n} trades, de ${dt(x.de)} a ${dt(x.ate)}, em reais</small>${grade(l)}<p class="f">${frase(x)}</p><p>${so}</p></section>`;
  }
  return Object.freeze({ sharpeConta, fases, carteira, daCota, trades, linhasCarteira, notaCarteira, htmlCarteira, htmlTrades, frase, uteis, estilo });
});
;
/* === src/portfolio/risco-carteira.js === */
/* v1434 — Motor único de risco da carteira (Central de Risco, etapa 1).
 * Uma só fonte de cálculo para o Início (painel da carteira), o Laboratório Quant (estresse) e o
 * Comitê de Risco do Conselho. Regra §9: o código calcula, a IA só interpreta.
 *
 * O que calcula (tudo no aparelho, nada vai ao Supabase):
 *  - exposição por ativo, setor, país, moeda econômica e classe (sem rede);
 *  - com candles diários públicos (Yahoo via Cloudflare, cache de borda): volatilidade de cada ativo
 *    e da carteira, perda provável em 1 dia (95%) e perda média nos 5% piores dias, maior queda
 *    (drawdown) da carteira de hoje, correlação entre ativos, quanto cada ativo pesa no RISCO
 *    (e não só no valor), sensibilidade ao dólar, aos juros (IRFM11) e à inflação/juro real (IMAB11),
 *    liquidez (dias para zerar usando 20% do volume médio);
 *  - estresse com preços REAIS de crises (2008, Joesley Day, Covid, fim de 2024): só entra quem tinha
 *    preço na época; o resto aparece como "sem dado", nunca estimado.
 * Ativos cotados em dólar viram retornos em reais com o USDBRL do mesmo dia.
 * Sem timers, sem polling: só calcula quando a pessoa toca em "Calcular". */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioRiscoCarteira = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1434';
  const BASE = 'https://diario-trader.lucianosilva43567.workers.dev/v1/candles';
  const LIMITES = Object.freeze({
    ativo: w.DiarioRiskHub?.LIMITES?.ativo ?? 20,
    top3: w.DiarioRiskHub?.LIMITES?.top3 ?? 60,
    setor: w.DiarioRiskHub?.LIMITES?.setor ?? 35, // v1520: limites unificados com o Motor Central de Risco
    corrAlta: 0.7, // correlação a partir da qual dois ativos "andam juntos"
    minRetornos: 120, // amostra mínima de retornos diários alinhados
    janela: 252, // até 1 ano de pregões
    r2Min: 0.1, // abaixo disso a sensibilidade é tratada como relação fraca
    participacao: 0.2, // fração do volume diário usada para medir liquidez
    liquidezDias: 1, // alerta quando zerar a posição levaria mais que isso
    riscoExtra: 10, // alerta quando a fatia no risco passa a fatia no valor em 10 pontos ou mais
    maxAtivos: 15,
  });
  /* Janelas reais de crise (do pico ao fundo do Ibovespa). Ids iguais aos do Laboratório Quant. */
  const CENARIOS = Object.freeze([
    { id: 'subprime', nome: 'Crise global (set–out/2008)', de: '2008-09-12', ate: '2008-10-27' },
    { id: 'joesley', nome: 'Joesley Day (17–18/mai/2017)', de: '2017-05-17', ate: '2017-05-18' },
    { id: 'covid', nome: 'Covid (fev–mar/2020)', de: '2020-02-19', ate: '2020-03-23' },
    { id: 'juros', nome: 'Estresse fiscal e juros (nov–dez/2024)', de: '2024-11-26', ate: '2024-12-18' },
  ]);
  /* Fatores de sensibilidade: preços de mercado usados como termômetro (não são a taxa em si). */
  const FATORES = Object.freeze([
    { id: 'dolar', tk: 'USDBRL', nome: 'Dólar (USDBRL)', leitura: 'quando o dólar sobe 1%' },
    { id: 'juros', tk: 'IRFM11', nome: 'Juros prefixados (IRFM11)', leitura: 'quando o IRFM11 sobe 1% (juros futuros caindo)' },
    { id: 'inflacao', tk: 'IMAB11', nome: 'Juro real e inflação (IMAB11)', leitura: 'quando o IMAB11 sobe 1% (juro real caindo)' },
    { id: 'juros_eua', tk: 'TLT', nome: 'Juros dos EUA (TLT)', leitura: 'quando o TLT sobe 1% (Treasuries longas com juros caindo)', soComUsd: 10 },
  ]);
  const CRIPTO_OK = /^(BTC|ETH|SOL|XRP)/;

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const r4 = (x) => (fin(x) ? Math.round(x * 10000) / 10000 : null);
  const soma = (a) => a.reduce((s, x) => s + x, 0);
  const media = (a) => (a.length ? soma(a) / a.length : NaN);
  const tkNorm = (t) => String(t || '').trim().toUpperCase().replace(/\.SA$/, '');

  /* ---------------- classificação e exposição (sem rede) ---------------- */
  function classificar(p) {
    const cl = String(p?.cl || '').toLowerCase(), mk = String(p?.mk || '').toUpperCase(), tk = tkNorm(p?.tk);
    if (cl === 'cripto' || mk === 'CR') return { classe: 'Cripto', pais: 'Global (cripto)', moeda: 'USD', converte: true, serie: CRIPTO_OK.test(tk) };
    if (cl === 'bdr') return { classe: 'BDR', pais: 'Exterior (via BDR)', moeda: 'USD', converte: false, serie: true };
    if (cl === 'acao_ext' || cl === 'etf_ext' || mk === 'US') return { classe: cl === 'etf_ext' ? 'ETF exterior' : 'Ação exterior', pais: 'EUA', moeda: 'USD', converte: true, serie: true };
    if (cl === 'tesouro' || cl === 'rf') return { classe: 'Renda fixa', pais: 'Brasil', moeda: 'BRL', converte: false, serie: false };
    if (cl === 'fii') return { classe: 'FII', pais: 'Brasil', moeda: 'BRL', converte: false, serie: true };
    if (cl === 'etf') return { classe: 'ETF Brasil', pais: 'Brasil', moeda: 'BRL', converte: false, serie: true };
    if (cl === 'acao' || /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(tk)) return { classe: 'Ação Brasil', pais: 'Brasil', moeda: 'BRL', converte: false, serie: true };
    return { classe: 'Não classificado', pais: 'Não classificado', moeda: 'BRL', converte: false, serie: false };
  }
  function normalizar(pos) {
    const L = (Array.isArray(pos) ? pos : []).map((p) => ({ ...p, tk: tkNorm(p?.tk), v: Number(p?.v ?? p?.val ?? p?.valor) }))
      .filter((p) => p.tk && fin(p.v) && p.v > 0);
    const tot = soma(L.map((p) => p.v));
    return L.map((p) => ({ ...p, peso: tot > 0 ? (p.v / tot) * 100 : 0, setor: p.setor || 'Sem setor', info: classificar(p) })).sort((a, b) => b.v - a.v);
  }
  function agrupa(L, f) {
    const m = new Map();
    for (const p of L) m.set(f(p), (m.get(f(p)) || 0) + p.peso);
    return [...m.entries()].map(([k, v]) => [k, r2(v)]).sort((a, b) => b[1] - a[1]);
  }
  function exposicao(pos) {
    const L = normalizar(pos);
    const total = soma(L.map((p) => p.v));
    if (!L.length) return { total: 0, n: 0, porAtivo: [], porSetor: [], porPais: [], porMoeda: [], porClasse: [], top1: null, top3: 0, usdPct: 0, alertas: [] };
    const porSetor = agrupa(L, (p) => p.setor), porMoeda = agrupa(L, (p) => p.info.moeda);
    const top3 = r2(soma(L.slice(0, 3).map((p) => p.peso)));
    const alertas = [];
    if (L[0].peso > LIMITES.ativo) alertas.push({ tipo: 'concentracao', nivel: 'alto', texto: `${L[0].tk} é ${r2(L[0].peso)}% da carteira (limite prudente: ${LIMITES.ativo}%).` });
    if (L.length > 3 && top3 > LIMITES.top3) alertas.push({ tipo: 'concentracao', nivel: 'medio', texto: `As 3 maiores posições somam ${top3}% (limite prudente: ${LIMITES.top3}%).` });
    const setorTop = porSetor.find(([k]) => k !== 'Sem setor');
    if (setorTop && setorTop[1] > LIMITES.setor) alertas.push({ tipo: 'setor', nivel: 'medio', texto: `O setor ${setorTop[0]} é ${setorTop[1]}% da carteira (limite prudente: ${LIMITES.setor}%).` });
    return {
      total, n: L.length,
      porAtivo: L.map((p) => ({ tk: p.tk, peso: r2(p.peso), classe: p.info.classe })),
      porSetor, porPais: agrupa(L, (p) => p.info.pais), porMoeda, porClasse: agrupa(L, (p) => p.info.classe),
      top1: { tk: L[0].tk, peso: r2(L[0].peso) }, top3,
      usdPct: r2((porMoeda.find(([k]) => k === 'USD') || [0, 0])[1]),
      alertas,
    };
  }

  /* ---------------- séries ---------------- */
  /* Dia do pregão em UTC somando 3 h: ações BR/EUA, cripto (00:00 UTC) e câmbio (23:00/00:00 UTC) caem no dia certo. */
  const diaDe = (t) => new Date((Number(t) < 1e12 ? Number(t) * 1000 : Number(t)) + 3 * 3600e3).toISOString().slice(0, 10);
  function porDia(candles) {
    const m = new Map();
    for (const b of Array.isArray(candles) ? candles : []) {
      const t = Array.isArray(b) ? b[0] : (b?.t ?? b?.time), c = Number(Array.isArray(b) ? b[4] : (b?.c ?? b?.close)), v = Number(Array.isArray(b) ? b[5] : (b?.v ?? b?.volume));
      if (t == null || !(c > 0)) continue;
      m.set(diaDe(t), { c, v: fin(v) ? v : 0 });
    }
    return m;
  }
  const retornos = (m, dias) => dias.slice(1).map((d, i) => m.get(d).c / m.get(dias[i]).c - 1);
  function estat(a, b) {
    const ma = media(a), mb = media(b);
    let c = 0, va = 0, vb = 0;
    for (let i = 0; i < a.length; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
    const n = a.length;
    return { cov: n > 1 ? c / (n - 1) : NaN, varA: n > 1 ? va / (n - 1) : NaN, varB: n > 1 ? vb / (n - 1) : NaN, corr: va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : NaN };
  }
  const desvio = (a) => { const m = media(a); return a.length > 1 ? Math.sqrt(soma(a.map((x) => (x - m) ** 2)) / (a.length - 1)) : NaN; };

  /* ---------------- métricas com séries ---------------- */
  /* entrada: { pos, series: {TK: candles}, fx: candles USDBRL, fatores: {IRFM11: candles, ...} } */
  function metricas({ pos, series = {}, fx = null, fatores = {}, ibov = null } = {}) {
    const L = normalizar(pos);
    const totalCarteira = soma(L.map((p) => p.v));
    const fxM = fx ? porDia(fx) : null;
    const semSerie = [], semCambio = [], curtas = [];
    let cand = [];
    for (const p of L.slice(0, LIMITES.maxAtivos)) {
      if (!p.info.serie) { semSerie.push(p.tk); continue; }
      const m = porDia(series[p.tk]);
      if (m.size < LIMITES.minRetornos + 1) { curtas.push(p.tk); continue; }
      if (p.info.converte && !(fxM && fxM.size)) { semCambio.push(p.tk); continue; }
      cand.push({ p, m });
    }
    for (const p of L.slice(LIMITES.maxAtivos)) semSerie.push(p.tk);
    /* Datas comuns; se um ativo recente encurta demais a amostra, ele sai (e aparece como "histórico curto"). */
    let dias = [];
    for (;;) {
      const mapas = cand.map((x) => x.m).concat(cand.some((x) => x.p.info.converte) ? [fxM] : []);
      dias = mapas.length ? [...mapas[0].keys()].filter((d) => mapas.every((m) => m.has(d))).sort().slice(-(LIMITES.janela + 1)) : [];
      if (dias.length >= LIMITES.minRetornos + 1 || cand.length <= 2) break;
      cand.sort((a, b) => b.m.size - a.m.size);
      curtas.push(cand.pop().p.tk);
    }
    const base = { versao: VERSAO, totalCarteira, semSerie, semCambio, curtas, limites: LIMITES };
    if (cand.length < 1 || dias.length < LIMITES.minRetornos + 1) return { ...base, erro: `Amostra insuficiente: preciso de pelo menos ${LIMITES.minRetornos} retornos diários alinhados.` };
    const fxR = fxM && dias.every((d) => fxM.has(d)) ? retornos(fxM, dias) : null;
    const R = cand.map((x) => {
      const r = retornos(x.m, dias);
      return x.p.info.converte ? r.map((ri, t) => (1 + ri) * (1 + fxR[t]) - 1) : r;
    });
    const valorIncl = soma(cand.map((x) => x.p.v));
    const wts = cand.map((x) => x.p.v / valorIncl);
    const port = R[0].map((_, t) => soma(R.map((r, i) => r[t] * wts[i])));
    const n = port.length;
    /* perda provável e perda média nos piores dias */
    const ord = port.slice().sort((a, b) => a - b), k = Math.max(1, Math.floor(n * 0.05));
    const var95 = -ord[k - 1], cvar95 = -media(ord.slice(0, k));
    /* maior queda da carteira de hoje (pesos atuais) */
    let idx = 1, pico = 1, picoDia = dias[0], dd = 0, ddPico = dias[0], ddVale = dias[0];
    port.forEach((r, t) => { idx *= 1 + r; if (idx > pico) { pico = idx; picoDia = dias[t + 1]; } const q = idx / pico - 1; if (q < dd) { dd = q; ddPico = picoDia; ddVale = dias[t + 1]; } });
    /* volatilidade e quanto cada ativo pesa no risco */
    const sdP = desvio(port), varP = sdP ** 2;
    const ativos = cand.map((x, i) => {
      const e = estat(R[i], port), sd = desvio(R[i]);
      const contrib = varP > 0 ? (wts[i] * e.cov) / varP : NaN;
      return { tk: x.p.tk, classe: x.p.info.classe, pesoValor: r2(wts[i] * 100), pesoRisco: r2(contrib * 100), volAnual: r2(sd * Math.sqrt(252) * 100) };
    });
    const somaWsd = soma(ativos.map((a, i) => wts[i] * desvio(R[i])));
    /* correlação */
    const pares = [];
    let somaC = 0, pesoC = 0;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const c = estat(R[i], R[j]).corr;
      if (!fin(c)) continue;
      somaC += c * wts[i] * wts[j]; pesoC += wts[i] * wts[j];
      if (c >= LIMITES.corrAlta) pares.push([cand[i].p.tk, cand[j].p.tk, r2(c)]);
    }
    pares.sort((a, b) => b[2] - a[2]);
    /* sensibilidade a fatores (beta da carteira no mesmo dia) */
    const usdPct = soma(L.filter((p) => p.info.moeda === 'USD').map((p) => p.peso));
    const sens = [];
    for (const f of FATORES) {
      if (f.soComUsd && usdPct < f.soComUsd) continue;
      const m = f.tk === 'USDBRL' ? fxM : (fatores[f.tk] ? porDia(fatores[f.tk]) : null);
      if (!m || !m.size) { sens.push({ id: f.id, nome: f.nome, erro: 'sem dados do fator agora' }); continue; }
      const pares2 = [];
      for (let t = 1; t < dias.length; t++) if (m.has(dias[t]) && m.has(dias[t - 1])) pares2.push([port[t - 1], m.get(dias[t]).c / m.get(dias[t - 1]).c - 1]);
      if (pares2.length < LIMITES.minRetornos) { sens.push({ id: f.id, nome: f.nome, erro: `amostra curta (${pares2.length} dias)` }); continue; }
      const e = estat(pares2.map((x) => x[0]), pares2.map((x) => x[1]));
      const beta = e.varB > 0 ? e.cov / e.varB : NaN, rq = fin(e.corr) ? e.corr ** 2 : NaN;
      sens.push({ id: f.id, nome: f.nome, leitura: f.leitura, beta: r2(beta), r2: r2(rq), n: pares2.length, fraca: !(rq >= LIMITES.r2Min) });
    }
    /* v1737: raio-X contra o Ibovespa, só nos dias em que os dois têm preço */
    let raioX = null; const ibM = ibov ? porDia(ibov) : null;
    if (ibM?.size) { const idxs = dias.map((d, i) => i).filter((i) => ibM.has(dias[i])), pr = [], ir = []; for (let k = 1; k < idxs.length; k++) { let v = 1; for (let t = idxs[k - 1]; t < idxs[k]; t++) v *= 1 + port[t]; pr.push(v - 1); ir.push(ibM.get(dias[idxs[k]]).c / ibM.get(dias[idxs[k - 1]]).c - 1); } raioX = (w.DiarioRaioX || (typeof require === 'function' ? require('../shared/raio-x-v1737.js') : null))?.carteira(pr, ir, idxs.map((i) => dias[i])) || null; }
    /* liquidez: 20% do volume financeiro médio dos últimos 60 pregões */
    const fxUlt = fxM && fxM.size ? [...fxM.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).at(-1)[1].c : null;
    const liquidez = cand.map((x) => {
      if (x.p.info.classe === 'Cripto') return { tk: x.p.tk, erro: 'volume da fonte não é comparável para cripto' };
      const ult = [...x.m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-60).map(([, b]) => b).filter((b) => b.v > 0);
      if (ult.length < 20) return { tk: x.p.tk, erro: 'sem volume na fonte' };
      const mult = x.p.info.converte ? fxUlt : 1;
      if (!(mult > 0)) return { tk: x.p.tk, erro: 'sem câmbio' };
      const adv = media(ult.map((b) => b.c * b.v)) * mult;
      return { tk: x.p.tk, volumeMedioBRL: Math.round(adv), dias: r2(x.p.v / (LIMITES.participacao * adv)), amostra: ult.length };
    }).sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1));
    /* alertas de risco que não aparecem na distribuição percentual */
    const alertas = [];
    for (const a of ativos) if (fin(a.pesoRisco) && a.pesoRisco - a.pesoValor >= LIMITES.riscoExtra) alertas.push({ tipo: 'risco_oculto', nivel: 'medio', texto: `${a.tk} é ${a.pesoValor}% do valor, mas responde por ${a.pesoRisco}% do risco da carteira.` });
    for (const [a, b, c] of pares.slice(0, 3)) alertas.push({ tipo: 'correlacao', nivel: 'medio', texto: `${a} e ${b} andam juntos (correlação ${String(c).replace('.', ',')} em ${n} pregões): na prática é a mesma aposta.` });
    for (const l of liquidez) if (fin(l.dias) && l.dias > LIMITES.liquidezDias) alertas.push({ tipo: 'liquidez', nivel: l.dias > 5 ? 'alto' : 'medio', texto: `Zerar ${l.tk} levaria cerca de ${String(r2(l.dias)).replace('.', ',')} pregões usando 20% do volume médio.` });
    return {
      ...base,
      em: Date.now(), ate: dias.at(-1), de: dias[0], amostra: n,
      n: cand.length, incluidos: cand.map((x) => x.p.tk),
      valorIncluido: valorIncl, coberturaPct: r2((valorIncl / totalCarteira) * 100),
      volCarteira: r2(sdP * Math.sqrt(252) * 100),
      var95Pct: r2(var95 * 100), var95: Math.round(var95 * valorIncl),
      cvar95Pct: r2(cvar95 * 100), cvar95: Math.round(cvar95 * valorIncl),
      drawdown: { pct: r2(dd * 100), pico: ddPico, vale: ddVale },
      diversificacaoPct: somaWsd > 0 ? r2((1 - sdP / somaWsd) * 100) : null,
      correlacaoMedia: pesoC > 0 ? r2(somaC / pesoC) : null,
      ativos, pares, sens, liquidez, alertas,
      retornos: port.map(r4), raioX,
      usdPct: r2(usdPct),
      base: 'Retornos diários em reais (ativos em dólar convertidos pelo USDBRL do dia); pesos atuais da carteira; fechamentos do Yahoo Finance via Cloudflare, sem ajuste por proventos.',
    };
  }

  /* ---------------- estresse com preços reais ---------------- */
  function precoAte(m, dia) {
    let melhor = null;
    for (const [d, b] of m) if (d <= dia && (!melhor || d > melhor[0])) melhor = [d, b.c];
    return melhor;
  }
  function variacao(m, c) {
    if (!m || !m.size) return null;
    const a = precoAte(m, c.de), b = precoAte(m, c.ate);
    if (!a || !b || a[0] === b[0] && c.de !== c.ate) return null;
    /* o preço de partida precisa estar perto do início (até 7 dias antes), senão o ativo não existia */
    if ((Date.parse(c.de) - Date.parse(a[0])) / 864e5 > 7) return null;
    return b[1] / a[1] - 1;
  }
  /* entrada: { pos, janelas: { [cenarioId]: { series: {TK: candles}, fx: candles, ibov: candles } } } */
  function estresse({ pos, janelas = {} } = {}) {
    const L = normalizar(pos);
    const total = soma(L.map((p) => p.v));
    return CENARIOS.map((c) => {
      const j = janelas[c.id] || {}, fxM = j.fx ? porDia(j.fx) : null, fxVar = variacao(fxM, c);
      let perda = 0, coberto = 0;
      const semDado = [], itens = [];
      for (const p of L) {
        if (!p.info.serie) { semDado.push(p.tk); continue; }
        let r = variacao(j.series?.[p.tk] ? porDia(j.series[p.tk]) : null, c);
        if (r != null && p.info.converte) r = fxVar == null ? null : (1 + r) * (1 + fxVar) - 1;
        if (r == null) { semDado.push(p.tk); continue; }
        perda += p.v * r; coberto += p.v;
        itens.push({ tk: p.tk, pct: r2(r * 100) });
      }
      const ibov = variacao(j.ibov ? porDia(j.ibov) : null, c);
      return {
        id: c.id, nome: c.nome, de: c.de, ate: c.ate,
        pct: coberto > 0 ? r2((perda / coberto) * 100) : null,
        valor: Math.round(perda),
        coberturaPct: total > 0 ? r2((coberto / total) * 100) : 0,
        ibovPct: ibov == null ? null : r2(ibov * 100),
        dolarPct: fxVar == null ? null : r2(fxVar * 100),
        itens: itens.sort((a, b) => a.pct - b.pct), semDado,
      };
    });
  }

  /* ---------------- mudanças desde o último cálculo ---------------- */
  function resumo(m, exp) {
    return { em: m.em, ate: m.ate, volCarteira: m.volCarteira, var95Pct: m.var95Pct, pares: (m.pares || []).map((p) => p[0] + '|' + p[1]), usdPct: exp?.usdPct ?? m.usdPct, top1: exp?.top1 || null };
  }
  function compararSnapshot(atual, anterior) {
    if (!atual || !anterior || anterior.ate === atual.ate && anterior.em === atual.em) return [];
    const out = [], data = anterior.ate ? anterior.ate.split('-').reverse().join('/') : 'o último cálculo';
    if (fin(atual.volCarteira) && fin(anterior.volCarteira) && anterior.volCarteira > 0) {
      const v = atual.volCarteira / anterior.volCarteira - 1;
      if (Math.abs(v) >= 0.25) out.push({ tipo: 'mudanca', nivel: v > 0 ? 'alto' : 'info', texto: `A volatilidade da carteira foi de ${String(anterior.volCarteira).replace('.', ',')}% para ${String(atual.volCarteira).replace('.', ',')}% ao ano desde ${data}.` });
    }
    const novos = (atual.pares || []).filter((p) => !(anterior.pares || []).includes(p));
    if (novos.length) out.push({ tipo: 'mudanca', nivel: 'medio', texto: `Novo par andando junto desde ${data}: ${novos.slice(0, 3).map((p) => p.replace('|', ' e ')).join(' · ')}.` });
    if (fin(atual.usdPct) && fin(anterior.usdPct) && Math.abs(atual.usdPct - anterior.usdPct) >= 10) out.push({ tipo: 'mudanca', nivel: 'info', texto: `A exposição ao dólar foi de ${String(anterior.usdPct).replace('.', ',')}% para ${String(atual.usdPct).replace('.', ',')}% desde ${data}.` });
    return out;
  }

  /* ---------------- camada do aparelho: busca, cache em memória e último resultado ---------------- */
  const cache = new Map();
  let ultimoCalc = null, ultimoEst = null;
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const identidade = (pos) => JSON.stringify([dono(), normalizar(pos).map((p) => [p.tk, Math.round(p.v)]).sort()]);
  const SNAP = () => 'risco-carteira-v1434:' + dono();
  function posAtual() {
    try {
      if (typeof w.pfCalc === 'function') return (w.pfCalc().pos || []).filter((p) => +p.q > 0 && +p.v > 0);
    } catch {}
    return [];
  }
  async function buscar(ativo, q, signal) {
    const url = BASE + '?ativo=' + encodeURIComponent(ativo) + q;
    const hit = cache.get(url);
    if (hit && Date.now() - hit.em < 6 * 3600e3) return hit.c;
    const r = await fetch(url, { credentials: 'omit', mode: 'cors', signal, headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    const d = await r.json().catch(() => null);
    const c = Array.isArray(d?.candles) ? d.candles : null;
    if (c) cache.set(url, { em: Date.now(), c });
    return c;
  }
  async function emLotes(tarefas, n = 4) {
    const out = new Array(tarefas.length);
    for (let i = 0; i < tarefas.length; i += n) {
      const parte = await Promise.all(tarefas.slice(i, i + n).map((f) => f().catch(() => null)));
      parte.forEach((v, k) => { out[i + k] = v; });
    }
    return out;
  }
  async function calcular(pos = posAtual(), { signal } = {}) {
    const L = normalizar(pos);
    if (L.length < 1) return { erro: 'Cadastre posições na Carteira para calcular o risco.' };
    const id = identidade(pos);
    const alvo = L.slice(0, LIMITES.maxAtivos).filter((p) => p.info.serie);
    const usd = soma(L.filter((p) => p.info.moeda === 'USD').map((p) => p.peso));
    const fat = FATORES.filter((f) => f.tk !== 'USDBRL' && !(f.soComUsd && usd < f.soComUsd));
    const q = '&intervalo=1d';
    const res = await emLotes([...alvo.map((p) => () => buscar(p.tk, q, signal)), () => buscar('USDBRL', q, signal), ...fat.map((f) => () => buscar(f.tk, q, signal)), () => buscar('IBOV', q, signal)]);
    const series = {};
    alvo.forEach((p, i) => { if (res[i]) series[p.tk] = res[i]; });
    const fx = res[alvo.length], fatores = {};
    fat.forEach((f, i) => { if (res[alvo.length + 1 + i]) fatores[f.tk] = res[alvo.length + 1 + i]; });
    const m = metricas({ pos, series, fx, fatores, ibov: res[alvo.length + 1 + fat.length] });
    const exp = exposicao(pos);
    if (!m.erro) {
      const atual = resumo(m, exp);
      let ant = null;
      try { ant = JSON.parse(w.localStorage?.getItem(SNAP()) || 'null'); } catch {}
      m.mudancas = compararSnapshot(atual, ant);
      try { w.localStorage?.setItem(SNAP(), JSON.stringify(atual)); } catch {}
    }
    m.exposicao = exp;
    m.identidade = id;
    ultimoCalc = m;
    return m;
  }
  async function testarCrises(pos = posAtual(), { signal } = {}) {
    const L = normalizar(pos).filter((p) => p.info.serie);
    const janelas = {};
    for (const c of CENARIOS) {
      const q = '&de=' + c.de + '&ate=' + c.ate;
      const res = await emLotes([...L.map((p) => () => buscar(p.tk, q, signal)), () => buscar('USDBRL', q, signal), () => buscar('IBOV', q, signal)]);
      const series = {};
      L.forEach((p, i) => { if (res[i]) series[p.tk] = res[i]; });
      janelas[c.id] = { series, fx: res[L.length], ibov: res[L.length + 1] };
    }
    ultimoEst = { em: Date.now(), identidade: identidade(pos), cenarios: estresse({ pos, janelas }) };
    return ultimoEst;
  }
  const valido = (x) => x && !x.erro && x.identidade === identidade(posAtual()) && Date.now() - x.em < 864e5;
  const ultimo = () => (valido(ultimoCalc) ? ultimoCalc : null);
  const ultimoEstresse = () => (ultimoEst && ultimoEst.identidade === identidade(posAtual()) && Date.now() - ultimoEst.em < 864e5 ? ultimoEst : null);

  return Object.freeze({ VERSAO, LIMITES, CENARIOS, FATORES, classificar, exposicao, metricas, estresse, compararSnapshot, resumo, diaDe, calcular, testarCrises, ultimo, ultimoEstresse, posAtual });
});
;
/* === src/portfolio/teses-monitor.js === */
/* v1437 — Monitor de Teses de Investimento (etapa 2 da inteligência de carteira).
 * Você escreve a tese (motivo, indicadores, vantagens, crescimento, valuation, riscos, o que confirma e o que
 * invalida). O app guarda os números da empresa no dia da revisão e, a cada conferência, compara com o último
 * balanço anual (CVM ou SEC, via Cloudflare), os fatos relevantes da CVM e a data do próximo balanço.
 * Mudou algo importante → pede uma nova avaliação da tese. Nunca recomenda compra ou venda.
 * As teses ficam em S.cart.teses (sincronizadas com a carteira). O resultado da conferência fica só no aparelho.
 * Sem Supabase, sem timers: confere ao abrir (no máximo a cada 12 h) ou quando você toca em "Conferir agora". */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioTeses = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1437';
  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const SCREENERS = 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
  const DIAS_REVISAO = 180, DIAS_BALANCO = 14, TTL_CONFERENCIA = 12 * 3600e3;
  /* Quanto um número precisa piorar desde a última revisão para pedir atenção. */
  const LIMIARES = Object.freeze({ roePP: 5, margemPP: 3, lucroQueda: 0.25, receitaQueda: 0.1, alavancagemSobe: 1, dlplSobe: 0.3, dyCorte: 0.3, caixaMin: 0.6 });
  /* Campos de texto da tese, na ordem do formulário. */
  const CAMPOS = Object.freeze([
    ['motivo', 'Motivo do investimento', 'Por que essa empresa, em uma ou duas frases.'],
    ['indicadores', 'Indicadores que sustentam a tese', 'Ex.: ROE acima de 15%, dívida baixa, margem estável.'],
    ['vantagens', 'Vantagens competitivas', 'Marca, escala, custo, rede, regulação…'],
    ['crescimento', 'Perspectiva de crescimento', 'De onde vem o crescimento e em quanto tempo.'],
    ['valuation', 'Valuation e margem de segurança', 'Quanto acha que vale e com que folga comprou.'],
    ['riscos', 'Principais riscos', 'O que pode dar errado.'],
    ['confirma', 'Condições que confirmam a tese', 'O que você espera ver se estiver certo.'],
    ['invalida', 'Condições que invalidam a tese', 'O que faria você admitir que errou.'],
  ]);
  /* Métricas que podem virar gatilho numérico (valor digitado em % quando a métrica é percentual). */
  const METRICAS = Object.freeze({
    roe: { nome: 'ROE', pct: true },
    margem: { nome: 'Margem líquida', pct: true },
    alavancagem: { nome: 'Dívida líquida / EBITDA', pct: false, suf: 'x' },
    dlpl: { nome: 'Dívida líquida / patrimônio', pct: false, suf: 'x' },
    dy: { nome: 'Dividendos dos últimos 12 meses (DY)', pct: true },
    descontoGraham: { nome: 'Preço acima (+) ou abaixo (−) do valor de Graham', pct: true },
    conversaoCaixa: { nome: 'Lucro convertido em caixa (5 anos)', pct: true },
  });

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const tkNorm = (t) => String(t || '').trim().toUpperCase().replace(/\.SA$/, '');
  const ehBR = (tk) => /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(tk);
  const raiz = (tk) => (ehBR(tk) ? tk.slice(0, 4) : null);
  const hoje = (agora = Date.now()) => new Date(agora - 3 * 3600e3).toISOString().slice(0, 10);
  const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const num = (v, c = 1) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const fmtM = (m, v) => (v == null || !fin(v) ? '—' : METRICAS[m]?.pct ? num(v * 100, 1) + '%' : num(v, 2) + (METRICAS[m]?.suf || ''));
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- dados da tese ---------------- */
  function limpaTexto(s, max = 1200) { return String(s ?? '').replace(/\r/g, '').trim().slice(0, max); }
  function normalizarGatilhos(lista) {
    return (Array.isArray(lista) ? lista : []).map((g) => ({ m: String(g?.m || ''), op: g?.op === '>' ? '>' : '<', v: String(g?.v ?? '').trim() === '' ? NaN : Number(String(g.v).replace(',', '.')), tipo: g?.tipo === 'confirma' ? 'confirma' : 'invalida' }))
      .filter((g) => METRICAS[g.m] && fin(g.v)).slice(0, 6);
  }
  /* Monta (ou atualiza) o registro guardado. Nada aqui busca dados nem decide compra ou venda. */
  function montarTese(dados, anterior = null, agora = Date.now()) {
    const tk = tkNorm(dados?.tk || anterior?.tk);
    if (!/^[A-Z0-9.-]{1,12}$/.test(tk)) throw Error('Informe o ativo (ex.: WEGE3 ou AAPL).');
    const t = {
      id: anterior?.id || 'ts-' + agora.toString(36) + Math.random().toString(36).slice(2, 6),
      tk, empresa: limpaTexto(dados?.empresa ?? anterior?.empresa, 120),
      criada: anterior?.criada || hoje(agora), revisada: anterior?.revisada || hoje(agora), u: agora,
      status: anterior?.status === 'arquivada' ? 'arquivada' : 'ativa',
      gatilhos: normalizarGatilhos(dados?.gatilhos ?? anterior?.gatilhos),
      base: anterior?.base || null,
      conselho: anterior?.conselho || null,
    };
    for (const [k] of CAMPOS) t[k] = limpaTexto(dados?.[k] ?? anterior?.[k]);
    if (!t.motivo) throw Error('Escreva o motivo do investimento.');
    if (!t.invalida && !t.gatilhos.some((g) => g.tipo === 'invalida')) throw Error('Diga o que invalidaria a tese (em texto ou num gatilho numérico).');
    return t;
  }
  /* Lista ativa a partir do mapa guardado (excluídas ficam só como marca para a sincronização não ressuscitar). */
  function listar(mapa, { arquivadas = false } = {}) {
    return Object.values(mapa && typeof mapa === 'object' ? mapa : {}).filter((t) => t && t.id && !t.excluida && (arquivadas || t.status !== 'arquivada'))
      .sort((a, b) => String(a.tk).localeCompare(String(b.tk)));
  }

  /* ---------------- números da empresa ---------------- */
  /* Recebe o resultado de DiarioHistoricoFundamentos.carregar(tk) e devolve só o que a tese acompanha. */
  function extrair(carga) {
    const c = carga?.c, meta = carga?.meta || {};
    const s = Array.isArray(c?.serie) ? c.serie : [];
    const u = s[s.length - 1];
    if (!u) return null;
    const ant = s[s.length - 2] || null;
    const alav = (x) => (x && fin(x.dl) && x.ebitda > 0 ? x.dl / x.ebitda : null);
    return {
      ano: u.ano, roe: u.roe ?? null, margem: u.margem ?? null, dlpl: u.dlpl ?? null, alavancagem: alav(u),
      receita: u.rec ?? null, lucro: u.luc ?? null, receitaAnt: ant?.rec ?? null, lucroAnt: ant?.luc ?? null,
      dy: c.atual?.dy ?? null, preco: c.atual?.preco ?? null,
      descontoGraham: fin(c.descontoMedio) ? c.descontoMedio : fin(c.desconto) ? c.desconto : null,
      conversaoCaixa: c.qualidade?.conversaoCaixa ?? null,
      dividaTendencia: c.qualidade?.divida?.tendencia || null,
      nome: meta.nome || null, setor: meta.setor || null,
      fonte: carga?.us ? 'SEC (10-K), via Cloudflare' : 'CVM (DFP), via Cloudflare', geradoEm: meta.gerado_em || null,
      em: Date.now(),
    };
  }

  /* ---------------- avaliação (puro) ---------------- */
  function compara(m, a, op, v) {
    if (!fin(a)) return null;
    const x = METRICAS[m]?.pct ? a * 100 : a;
    return op === '>' ? x > v : x < v;
  }
  /* tese + { atual (extrair), fatos [{categoria, assunto, entrega, link}], balanco {data,dias}, agora } */
  function avaliar(tese, { atual = null, fatos = [], balanco = null, erro = null, agora = Date.now() } = {}) {
    const itens = [], b = tese?.base || null;
    const add = (tipo, nivel, texto, extra = {}) => itens.push({ tipo, nivel, texto, ...extra });
    if (erro) add('dados', 'info', erro);
    if (atual && b) {
      if (fin(atual.ano) && fin(b.ano) && atual.ano > b.ano) add('balanco', 'info', `Saiu o balanço anual de ${atual.ano} desde a última revisão (a tese foi revisada com o de ${b.ano}).`);
      const pp = (x) => num(x * 100, 1) + '%';
      if (fin(atual.roe) && fin(b.roe) && (b.roe - atual.roe) * 100 >= LIMIARES.roePP) add('fundamento', 'medio', `ROE caiu de ${pp(b.roe)} para ${pp(atual.roe)}.`);
      if (fin(atual.margem) && fin(b.margem) && (b.margem - atual.margem) * 100 >= LIMIARES.margemPP) add('fundamento', 'medio', `Margem líquida caiu de ${pp(b.margem)} para ${pp(atual.margem)}.`);
      if (fin(atual.lucro) && fin(b.lucro)) {
        if (b.lucro > 0 && atual.lucro <= 0) add('fundamento', 'alto', `A empresa passou a ter prejuízo no exercício de ${atual.ano}.`);
        else if (b.lucro > 0 && atual.lucro / b.lucro - 1 <= -LIMIARES.lucroQueda) add('fundamento', 'medio', `Lucro anual caiu ${num((1 - atual.lucro / b.lucro) * 100, 0)}% desde a última revisão.`);
      }
      if (fin(atual.receita) && fin(b.receita) && b.receita > 0 && atual.receita / b.receita - 1 <= -LIMIARES.receitaQueda) add('fundamento', 'medio', `Receita anual caiu ${num((1 - atual.receita / b.receita) * 100, 0)}% desde a última revisão.`);
      if (fin(atual.alavancagem) && fin(b.alavancagem) && atual.alavancagem - b.alavancagem >= LIMIARES.alavancagemSobe) add('endividamento', 'medio', `Dívida líquida subiu de ${num(b.alavancagem, 1)} para ${num(atual.alavancagem, 1)} vezes o EBITDA.`);
      else if (fin(atual.dlpl) && fin(b.dlpl) && atual.dlpl - b.dlpl >= LIMIARES.dlplSobe) add('endividamento', 'medio', `Dívida líquida subiu de ${num(b.dlpl, 2)} para ${num(atual.dlpl, 2)} vezes o patrimônio.`);
      if (fin(atual.dy) && fin(b.dy) && b.dy >= 0.01 && atual.dy / b.dy - 1 <= -LIMIARES.dyCorte) add('proventos', 'medio', `Dividendos dos últimos 12 meses caíram de ${pp(b.dy)} para ${pp(atual.dy)} do preço.`);
      if (fin(atual.conversaoCaixa) && fin(b.conversaoCaixa) && b.conversaoCaixa >= 0.9 && atual.conversaoCaixa < LIMIARES.caixaMin) add('fundamento', 'medio', `Só ${num(atual.conversaoCaixa * 100, 0)}% do lucro virou caixa nos últimos 5 anos (era ${num(b.conversaoCaixa * 100, 0)}%).`);
      if (fin(atual.descontoGraham) && fin(b.descontoGraham) && b.descontoGraham < 0 && atual.descontoGraham >= 0.1) add('valuation', 'medio', `A margem de segurança pelo valor de Graham acabou: o preço está ${num(atual.descontoGraham * 100, 0)}% acima do valor calculado (estava ${num(-b.descontoGraham * 100, 0)}% abaixo).`);
    }
    if (atual) for (const g of tese?.gatilhos || []) {
      const hit = compara(g.m, atual[g.m], g.op, g.v);
      const alvo = num(g.v, METRICAS[g.m].pct ? 1 : 2) + (METRICAS[g.m].pct ? '%' : METRICAS[g.m].suf || '');
      if (hit === true) add(g.tipo === 'invalida' ? 'invalida' : 'confirma', g.tipo === 'invalida' ? 'alto' : 'info',
        `${g.tipo === 'invalida' ? 'Condição de invalidação atingida' : 'Condição de confirmação atingida'}: ${METRICAS[g.m].nome} ${g.op === '<' ? 'abaixo de' : 'acima de'} ${alvo} (agora ${fmtM(g.m, atual[g.m])}).`);
      else if (hit === null) add('dados', 'info', `Sem dado de ${METRICAS[g.m].nome} na fonte para conferir o gatilho.`);
    }
    const desde = String(tese?.revisada || '');
    for (const f of Array.isArray(fatos) ? fatos : []) {
      if (desde && String(f.entrega || '').slice(0, 10) < desde) continue;
      const fato = /fato/i.test(f.categoria || '');
      add('evento', fato ? 'alto' : 'info', `${fato ? 'Fato relevante' : 'Comunicado ao mercado'} em ${dataBR(f.entrega)}: ${String(f.assunto || '').slice(0, 160)}`, { link: f.link || null });
    }
    const dias = tese?.revisada ? Math.floor((agora - Date.parse(tese.revisada + 'T12:00:00-03:00')) / 864e5) : null;
    if (fin(dias) && dias >= DIAS_REVISAO) add('prazo', 'medio', `A tese não é revisada há ${dias} dias.`);
    if (balanco && fin(balanco.dias) && balanco.dias <= DIAS_BALANCO) add('agenda', 'info', `Próximo balanço em ${dataBR(balanco.data)}${balanco.dias === 0 ? ' (hoje)' : ` (em ${balanco.dias} dia${balanco.dias === 1 ? '' : 's'})`}.`);
    const altos = itens.filter((x) => x.nivel === 'alto').length, medios = itens.filter((x) => x.nivel === 'medio').length;
    const status = altos || medios >= 2 ? 'revisar' : medios ? 'atencao' : 'ok';
    const ordem = { alto: 0, medio: 1, info: 2 };
    itens.sort((x, y) => ordem[x.nivel] - ordem[y.nivel]);
    return { id: tese?.id, tk: tese?.tk, status, itens, atual, em: agora };
  }
  const ROTULO = { revisar: 'Reavaliar a tese', atencao: 'Atenção', ok: 'Sem mudança importante', sem: 'Ainda não conferida' };

  /* Linhas para o Conselho (debate e comitê): só o que você escreveu e o que mudou, sem recomendação. */
  function paraConselho(tese, res) {
    if (!tese) return [];
    const L = [`Tese registrada por mim em ${tese.tk}${tese.empresa ? ' (' + tese.empresa + ')' : ''}, revisada em ${dataBR(tese.revisada)}.`];
    for (const [k, rot] of CAMPOS) if (tese[k]) L.push(`${rot}: ${tese[k].replace(/\s+/g, ' ').slice(0, 400)}`);
    for (const g of tese.gatilhos || []) L.push(`Gatilho (${g.tipo === 'invalida' ? 'invalida' : 'confirma'}): ${METRICAS[g.m].nome} ${g.op === '<' ? 'abaixo de' : 'acima de'} ${num(g.v, METRICAS[g.m].pct ? 1 : 2)}${METRICAS[g.m].pct ? '%' : METRICAS[g.m].suf || ''}.`);
    if (res?.itens?.length) L.push(`Mudanças detectadas pelo monitor (${dataBR(new Date(res.em).toISOString())}): ${res.itens.map((x) => x.texto).join(' | ')}`);
    return L;
  }

  /* ---------------- camada do aparelho ---------------- */
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = () => 'teses-monitor-v1437:' + dono();
  const ls = (f) => { try { return f(w.localStorage); } catch { return null; } };
  const estadoS = () => (typeof S !== 'undefined' && S && typeof S === 'object' ? S : w.S || null);
  function mapa() { const st = estadoS(); return st?.cart?.teses && typeof st.cart.teses === 'object' ? st.cart.teses : {}; }
  function gravar(t) {
    const st = estadoS();
    if (!st) throw Error('A carteira ainda não carregou.');
    st.cart ??= { lanc: [], px: {}, snap: {} };
    st.cart.teses = { ...(st.cart.teses && typeof st.cart.teses === 'object' ? st.cart.teses : {}), [t.id]: t };
    try { if (typeof save === 'function') save(); else w.save?.(); } catch {}
  }
  let resultados = ls((s) => JSON.parse(s.getItem(LS()) || 'null')) || { em: 0, porId: {} };
  const guardarRes = () => ls((s) => s.setItem(LS(), JSON.stringify(resultados)));
  let conferindo = false, ctrl = null;

  async function buscarFatos(rz, signal) {
    if (!rz.length) return [];
    const r = await fetch(PUB + '/v1/cvm-docs?r=' + encodeURIComponent(rz.join(',')), { credentials: 'omit', signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j?.itens)) throw Error('CVM indisponível');
    return j.itens;
  }
  async function numeros(tk) {
    const H = w.DiarioHistoricoFundamentos;
    if (!H?.carregar) throw Error('Histórico de balanços indisponível');
    return extrair(await H.carregar(tk, ehBR(tk) ? 'BR' : 'US'));
  }
  /* Confere todas as teses ativas. Grava a base de uma tese que ainda não tem (primeira leitura após o cadastro). */
  async function conferir({ forcar = false } = {}) {
    const lista = listar(mapa());
    if (!lista.length || conferindo) return resultados;
    if (!forcar && Date.now() - (resultados.em || 0) < TTL_CONFERENCIA && lista.every((t) => resultados.porId?.[t.id])) return resultados;
    conferindo = true; ctrl?.abort(); ctrl = new AbortController(); const sig = ctrl.signal;
    pintar();
    try {
      let fatos = [], erroFatos = null;
      try { fatos = await buscarFatos([...new Set(lista.map((t) => raiz(t.tk)).filter(Boolean))], sig); } catch (e) { if (sig.aborted) return resultados; erroFatos = 'Fatos relevantes da CVM indisponíveis agora.'; }
      const porId = {};
      for (let i = 0; i < lista.length; i += 3) {
        const parte = await Promise.all(lista.slice(i, i + 3).map((t) => numeros(t.tk).then((a) => ({ t, a }), (e) => ({ t, e }))));
        if (sig.aborted) return resultados;
        for (const { t, a, e } of parte) {
          let tese = t;
          if (a && !t.base) { tese = { ...t, base: a, u: Date.now() }; try { gravar(tese); } catch {} }
          const rz = raiz(t.tk);
          const res = avaliar(tese, {
            atual: a || null,
            fatos: rz ? fatos.filter((f) => f.raiz === rz) : [],
            balanco: w.DiarioAgendaAtivos?.proxBalanco?.(t.tk) || null,
            erro: e ? `Não consegui os balanços de ${t.tk} agora (${String(e.message || e).slice(0, 80)}).` : null,
          });
          if (erroFatos && rz) res.itens.push({ tipo: 'dados', nivel: 'info', texto: erroFatos });
          res.fonte = a ? `${a.fonte}${a.geradoEm ? ', arquivo de ' + dataBR(a.geradoEm) : ''}; exercício ${a.ano}` : null;
          porId[t.id] = res;
        }
      }
      resultados = { em: Date.now(), porId };
      guardarRes();
      return resultados;
    } finally { conferindo = false; pintar(); w.document?.dispatchEvent?.(new CustomEvent('diario:teses', { detail: { em: resultados.em } })); }
  }
  const resultado = (id) => resultados.porId?.[id] || null;
  function pendentes() {
    return listar(mapa()).map((t) => ({ t, r: resultado(t.id) })).filter((x) => x.r && x.r.status !== 'ok');
  }
  /* Marca a tese como revisada hoje: os números atuais viram a nova base. Só por toque seu. */
  async function marcarRevisada(id) {
    const t = mapa()[id];
    if (!t) return;
    let base = t.base;
    try { base = (await numeros(t.tk)) || base; } catch {}
    gravar({ ...t, revisada: hoje(), base, u: Date.now() });
    if (resultados.porId) delete resultados.porId[id];
    guardarRes();
  }
  function paraConselhoTk(tk) {
    const t = listar(mapa()).find((x) => x.tk === tkNorm(tk));
    return t ? paraConselho(t, resultado(t.id)) : [];
  }


  /* ---------------- v1439: revisão da tese pelo Conselho (sete lentes) ---------------- */
  const LENTES = Object.freeze([
    ['graham', 'Graham', 'Fundamentos e valuation'], ['helmer', 'Helmer', 'Vantagem competitiva'], ['munger', 'Munger', 'Riscos'],
    ['markowitz', 'Markowitz', 'Risco e alocação'], ['livermore', 'Livermore', 'Técnico e fluxo'], ['schwartz', 'Schwartz', 'Macro'], ['dalio', 'Dalio', 'Geopolítica'],
  ]);
  const SITUACAO = Object.freeze({ confirma: 'Confirma', mantem: 'Sem mudança', enfraquece: 'Enfraquece', invalida: 'Invalida', sem_dados: 'Faltam dados' });
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  /* Carteira para Markowitz e Dalio: pesos atuais (sem buscar nada) e o último cálculo de risco, se ainda vale. */
  function contextoCarteira(tk) {
    const RC = w.DiarioRiscoCarteira;
    if (!RC?.posAtual || !RC?.exposicao) return null;
    const pos = RC.posAtual() || [];
    const exp = RC.exposicao(pos);
    if (!exp?.n) return null;
    const p = pos.find((x) => tkNorm(x.tk) === tk);
    const peso = exp.porAtivo.find((x) => tkNorm(x.tk) === tk)?.peso ?? 0;
    const setor = p?.setor || '';
    const ult = RC.ultimo?.() || null;
    const a = ult?.ativos?.find((x) => tkNorm(x.tk) === tk) || null;
    const alertas = [...(exp.alertas || []), ...(ult?.alertas || [])].map((x) => x.texto).filter((t) => t && (t.includes(tk) || /setor|3 maiores/.test(t)));
    if (!p) alertas.unshift(`${tk} não está na carteira hoje.`);
    return {
      peso: r2(peso), setor, pesoSetor: r2(exp.porSetor.find(([k]) => k === setor)?.[1] ?? null), posicoes: exp.n, usdPct: r2(exp.usdPct),
      pesoRisco: r2(a?.pesoRisco), volAnual: r2(a?.volAnual),
      pares: (ult?.pares || []).filter(([x, y]) => tkNorm(x) === tk || tkNorm(y) === tk).map(([x, y, c]) => `${x} e ${y}: correlação ${num(c, 2)}`),
      alertas: [...new Set(alertas)].slice(0, 5), porPais: (exp.porPais || []).map(([k, v]) => `${k}: ${num(v, 1)}%`),
      fonte: 'Carteira do app' + (ult ? `; risco calculado em ${dataBR(new Date(ult.em - 3 * 3600e3).toISOString())}` : '; risco ainda não calculado hoje'),
    };
  }
  function contextoTecnico(tk) {
    try {
      const av = w.DiarioAnalisesPlus?.avaliarAtivo?.(tk);
      const fatos = (av?.livermore?.fatos || []).map(String).filter(Boolean);
      return fatos.length || fin(av?.preco) ? { preco: fin(av?.preco) ? av.preco : null, fatos, fonte: 'Análises do app (dados já carregados no aparelho)' } : null;
    } catch { return null; }
  }
  const MACRO = Object.freeze([['^BVSP', 'Ibovespa'], ['BRL=X', 'Dólar (R$)'], ['DX-Y.NYB', 'Índice do dólar (DXY)'], ['^GSPC', 'S&P 500'], ['^VIX', 'VIX'], ['BZ=F', 'Petróleo Brent'], ['GC=F', 'Ouro']]);
  function contextoMacro(agora = Date.now()) {
    const itens = [];
    for (const [k, nome] of MACRO) {
      try { const q = w.DiarioMarketData?.get?.(k); if (q && fin(q.px)) itens.push({ nome, valor: q.px, variacaoPct: fin(q.d1) ? q.d1 : null, data: q.priceAt || '' }); } catch {}
    }
    let agenda = [];
    try {
      const ev = w.DiarioPublico?.peek?.('/v1/agenda?semana=0')?.eventos || [];
      agenda = ev.filter((e) => { const ms = Date.parse(e?.em || ''); return fin(ms) && ms > agora && ms - agora <= 7 * 864e5 && Number(e?.imp || 0) >= 1; })
        .slice(0, 8).map((e) => `${dataBR(new Date(Date.parse(e.em) - 3 * 3600e3).toISOString())}: ${String(e.t || e.orig || '').slice(0, 120)}`);
    } catch {}
    return itens.length || agenda.length ? { itens, agenda, fonte: 'Cotações e agenda já carregadas no app' } : null;
  }
  /* Pedido enviado ao Conselho: a tese como você escreveu, os números da revisão e de hoje, o que mudou e o contexto. */
  function montarPedidoConselho(tese, res, ctx = {}) {
    const g = (tese.gatilhos || []).map((x) => `${x.tipo === 'invalida' ? 'Invalida' : 'Confirma'} se ${METRICAS[x.m]?.nome || x.m} ${x.op === '<' ? 'abaixo de' : 'acima de'} ${num(x.v, METRICAS[x.m]?.pct ? 1 : 2)}${METRICAS[x.m]?.pct ? '%' : METRICAS[x.m]?.suf || ''}`);
    const t = { tk: tese.tk, empresa: tese.empresa || res?.atual?.nome || '', setor: res?.atual?.setor || '', revisada: tese.revisada, gatilhos: g };
    for (const [k] of CAMPOS) t[k] = tese[k] || '';
    const pick = (o) => (o ? Object.fromEntries(['ano', 'roe', 'margem', 'dlpl', 'alavancagem', 'receita', 'lucro', 'dy', 'preco', 'descontoGraham', 'conversaoCaixa'].filter((k) => fin(o[k])).map((k) => [k, o[k]])) : null);
    return {
      tese: t,
      fundamentos: { base: pick(tese.base), atual: pick(res?.atual), fonte: res?.fonte || tese.base?.fonte || '' },
      mudancas: (res?.itens || []).filter((i) => i.tipo !== 'dados').map((i) => ({ texto: i.texto, nivel: i.nivel, tipo: i.tipo })),
      carteira: ctx.carteira || null, tecnico: ctx.tecnico || null, macro: ctx.macro || null,
      ...(ctx.central ? { central: ctx.central } : {}),
    };
  }
  /* v1446: campos extras do parecer (a favor, contra, riscos, impacto, horizontes, confiança, o que muda a opinião), só se vierem. */
  function extrasParecer(p, lim) {
    const o = {};
    for (const k of ['favoraveis', 'contrarios', 'riscos', 'muda_se']) { const v = lim(p[k], 3, 200); if (v.length) o[k] = v; }
    if (p.impacto) o.impacto = String(p.impacto).slice(0, 240);
    if (p.horizontes && typeof p.horizontes === 'object') { const h = {}; for (const k of ['curto', 'medio', 'longo']) if (['positivo', 'neutro', 'negativo', 'sem_dados'].includes(p.horizontes[k])) h[k] = p.horizontes[k]; if (Object.keys(h).length) o.horizontes = h; }
    if (['alta', 'media', 'baixa'].includes(p.confianca)) o.confianca = p.confianca;
    return o;
  }
  /* Guarda só o necessário da resposta na própria tese (sincroniza com a carteira). */
  function compactarRevisao(out, agora = Date.now()) {
    const r = out?.resultado;
    if (!r || !Array.isArray(r.pareceres)) return null;
    const lim = (a, n, m) => (Array.isArray(a) ? a : []).slice(0, n).map((x) => String(x).slice(0, m));
    return {
      em: agora, modelo: String(out.modelo || '').slice(0, 60), ia: out.fallback_deterministico !== true, rotulo: String(r.rotulo || '').slice(0, 60),
      sintese: String(r.sintese_aurea || '').slice(0, 1400),
      pareceres: r.pareceres.filter((p) => LENTES.some(([id]) => id === p.id)).map((p) => ({ id: p.id, situacao: SITUACAO[p.situacao] ? p.situacao : 'sem_dados', leitura: String(p.leitura || '').slice(0, 800), evidencias: lim(p.evidencias, 4, 220), lacunas: lim(p.lacunas, 3, 200), ...extrasParecer(p, lim) })),
      divergencias: (r.divergencias || []).slice(0, 4).map((x) => ({ a: x.a, b: x.b, tema: String(x.tema || '').slice(0, 120), posicao_a: String(x.posicao_a || '').slice(0, 360), posicao_b: String(x.posicao_b || '').slice(0, 360), por_que: String(x.por_que || '').slice(0, 360) })),
      concordancias: lim(r.concordancias, 4, 300),
      munger: { premissa: String(r.contestacao_munger?.premissa_mais_fragil || '').slice(0, 400), pior: String(r.contestacao_munger?.pior_cenario || '').slice(0, 400) },
      acompanhar: lim(r.o_que_acompanhar, 5, 220), perguntas: lim(r.perguntas_para_voce, 4, 200),
    };
  }
  /* v1446: mesmo pacote do cérebro central para os 7 especialistas (sem rede; vazio se o cérebro não carregou). */
  function contextoCentral(tk) {
    try { return w.DiarioCentralModulos?.pacoteConselho?.(tk) || null; } catch { return null; }
  }
  function token() {
    try { const s = (typeof SESS !== 'undefined' && SESS) || w.SESS; return String(s?.at || s?.access_token || ''); } catch { return ''; }
  }
  let ctrlConselho = null, revisando = null;
  /* Só por toque seu: envia a tese ao Conselho e guarda a revisão nela. */
  async function revisarNoConselho(id) {
    const t = mapa()[id];
    if (!t) return null;
    const tk = token();
    if (!tk) throw Error('Entre na sua conta para pedir a revisão do Conselho.');
    let res = resultado(id);
    if (!res?.atual) {
      let atual = null, erro = null;
      try { atual = await numeros(t.tk); } catch (e) { erro = `Não consegui os balanços de ${t.tk} agora.`; }
      res = avaliar(t, { atual, erro, balanco: w.DiarioAgendaAtivos?.proxBalanco?.(t.tk) || null });
    }
    const pedido = montarPedidoConselho(t, res, { carteira: contextoCarteira(t.tk), tecnico: contextoTecnico(t.tk), macro: contextoMacro(), central: contextoCentral(t.tk) });
    ctrlConselho?.abort(); ctrlConselho = new AbortController();
    const tempo = setTimeout(() => ctrlConselho?.abort(), 90000);
    let r, out;
    try {
      r = await fetch(SCREENERS + '/v1/aurea-tese', { method: 'POST', credentials: 'omit', signal: ctrlConselho.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(pedido) });
      out = await r.json().catch(() => null);
    } finally { clearTimeout(tempo); }
    if (!r.ok || !out?.ok) throw Error(out?.erro || 'O Conselho não respondeu agora. Tente de novo em instantes.');
    const conselho = compactarRevisao(out);
    if (!conselho) throw Error('A resposta do Conselho veio incompleta.');
    gravar({ ...mapa()[id], conselho, u: Date.now() });
    return conselho;
  }
  function revisaoHtml(t) {
    const c = t.conselho;
    if (!c) return '';
    const nome = (id) => LENTES.find(([k]) => k === id)?.[1] || id;
    const chips = LENTES.map(([id, n, foco]) => { const p = c.pareceres.find((x) => x.id === id); const st = p?.situacao || 'sem_dados'; return `<span class="ts-chip ts-s-${st}" title="${E(foco)}">${E(n)}: ${E(SITUACAO[st])}</span>`; }).join('');
    const par = LENTES.map(([id, n, foco]) => { const p = c.pareceres.find((x) => x.id === id); if (!p) return ''; return `<div class="ts-par ts-s-${p.situacao}"><b>${E(n)}</b> <span class="ts-mut">${E(foco)} · ${E(SITUACAO[p.situacao])}</span><p>${E(p.leitura)}</p>${p.evidencias.length ? `<small class="ts-mut">Dados citados: ${E(p.evidencias.join(' · '))}</small>` : ''}${p.lacunas.length ? `<small class="ts-mut">Faltou: ${E(p.lacunas.join(' · '))}</small>` : ''}</div>`; }).join('');
    const div = c.divergencias.length ? `<h4>Onde o Conselho diverge</h4>${c.divergencias.map((x) => `<div class="ts-div"><b>${E(x.tema)}</b><p><b>${E(nome(x.a))}:</b> ${E(x.posicao_a)}</p><p><b>${E(nome(x.b))}:</b> ${E(x.posicao_b)}</p>${x.por_que ? `<small class="ts-mut">${E(x.por_que)}</small>` : ''}</div>`).join('')}` : '<p class="ts-mut">Sem divergência material entre os especialistas que tinham dados.</p>';
    const mg = c.munger.premissa || c.munger.pior ? `<h4>Munger contesta</h4>${c.munger.premissa ? `<p>Premissa mais frágil: ${E(c.munger.premissa)}</p>` : ''}${c.munger.pior ? `<p>Pior cenário: ${E(c.munger.pior)}</p>` : ''}` : '';
    const lst = (tit, a) => (a.length ? `<h4>${tit}</h4><ul>${a.map((x) => `<li>${E(x)}</li>`).join('')}</ul>` : '');
    return `<details class="ts-cons"><summary>Revisão do Conselho em ${dataBR(new Date(c.em - 3 * 3600e3).toISOString())}${c.ia ? '' : ' (só com os dados, sem IA)'}</summary>` +
      `<p class="ts-sint">${E(c.sintese)}</p><div class="ts-chips">${chips}</div>${par}${div}${mg}${lst('Pontos em comum', c.concordancias)}${lst('Para você responder ao revisar a tese', c.perguntas)}${lst('O que acompanhar', c.acompanhar)}` +
      `<small class="ts-mut">${E(c.rotulo || '')}. Cada especialista lê só os dados enviados: tese, balanços da CVM ou SEC, carteira, cotações e agenda já carregadas. Não é recomendação de compra ou venda.</small></details>`;
  }

  /* ---------------- tela ---------------- */
  const d = w.document;
  let vista = 'lista', editando = null, gatTmp = [], msg = '', excluir = null;
  function itemHtml(it) {
    const cor = it.nivel === 'alto' ? 'ts-alto' : it.nivel === 'medio' ? 'ts-medio' : 'ts-info';
    return `<li class="${cor}">${E(it.texto)}${it.link && /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(it.link) ? ` <a href="${E(it.link)}" target="_blank" rel="noopener noreferrer">abrir na CVM</a>` : ''}</li>`;
  }
  function cartao(t) {
    const r = resultado(t.id), st = r ? r.status : 'sem';
    return `<article class="ts-card ts-${st}"><header><b>${E(t.tk)}</b>${t.empresa ? `<span>${E(t.empresa)}</span>` : ''}<em class="ts-badge">${E(ROTULO[st])}</em></header>` +
      `<p class="ts-mot">${E(t.motivo.slice(0, 220))}${t.motivo.length > 220 ? '…' : ''}</p>` +
      (r?.itens?.length ? `<ul class="ts-itens">${r.itens.map(itemHtml).join('')}</ul>` : '') +
      `<small class="ts-mut">Revisada em ${dataBR(t.revisada)}${t.base ? ` com o balanço de ${t.base.ano}` : ' · números de base ainda não lidos'}${r?.fonte ? ` · Fonte: ${E(r.fonte)}` : ''}${r ? ` · conferida em ${dataBR(new Date(r.em - 3 * 3600e3).toISOString())}` : ''}.</small>` +
      `<div class="ts-acoes"><button type="button" class="btn s" data-ts="revisada" data-id="${E(t.id)}">Marquei como revisada</button>` +
      `<button type="button" class="btn s" data-ts="editar" data-id="${E(t.id)}">Editar</button>` +
      `<button type="button" class="btn s" data-ts="revisao" data-id="${E(t.id)}"${revisando === t.id ? ' disabled' : ''}>${revisando === t.id ? 'O Conselho está revisando…' : t.conselho ? 'Nova revisão do Conselho' : 'Revisão do Conselho'}</button>` +
      (w.DiarioConselhoDebate?.dispararDebate ? `<button type="button" class="btn s" data-ts="conselho" data-id="${E(t.id)}">Debater no chat</button>` : '') +
      (excluir === t.id ? `<button type="button" class="btn s ts-perigo" data-ts="excluir-ok" data-id="${E(t.id)}">Confirmar exclusão</button>` : `<button type="button" class="btn s" data-ts="arquivar" data-id="${E(t.id)}">Arquivar</button><button type="button" class="btn s" data-ts="excluir" data-id="${E(t.id)}">Excluir</button>`) +
      `</div>${w.DiarioRadarEventos?.htmlAtivo?.(t.tk) || ''}${revisaoHtml(t)}</article>`;
  }
  function listaHtml() {
    const L = listar(mapa()), arq = listar(mapa(), { arquivadas: true }).filter((t) => t.status === 'arquivada');
    const pend = pendentes();
    return `<p class="ts-mut">${L.length ? `${L.length} tese${L.length === 1 ? '' : 's'} ativa${L.length === 1 ? '' : 's'}${pend.length ? ` · ${pend.length} pede${pend.length === 1 ? '' : 'm'} atenção` : ''}${resultados.em ? ` · última conferência em ${new Date(resultados.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}.` : 'Nenhuma tese registrada ainda. Registre por que você tem cada empresa e o que faria você mudar de ideia.'}</p>` +
      `<div class="ts-acoes"><button type="button" class="btn" data-ts="nova">Nova tese</button>${L.length ? `<button type="button" class="btn s" data-ts="conferir"${conferindo ? ' disabled' : ''}>${conferindo ? 'Conferindo…' : 'Conferir agora'}</button>` : ''}</div>` +
      (msg ? `<p class="ts-msg">${E(msg)}</p>` : '') +
      L.map(cartao).join('') +
      (arq.length ? `<details class="ts-arq"><summary>Arquivadas (${arq.length})</summary>${arq.map((t) => `<div class="ts-arq-l"><b>${E(t.tk)}</b> <span class="ts-mut">revisada em ${dataBR(t.revisada)}</span> <button type="button" class="btn s" data-ts="reativar" data-id="${E(t.id)}">Reativar</button></div>`).join('')}</details>` : '') +
      `<p class="ts-mut ts-rodape">O monitor compara o último balanço anual (CVM ou SEC), os fatos relevantes da CVM dos últimos 7 dias e a data do próximo balanço com os números do dia da sua revisão. Ele avisa quando algo muda; quem decide se a tese continua de pé é você. Nenhum aviso é recomendação de compra ou venda.</p>`;
  }
  function gatilhoLinha(g, i) {
    return `<div class="ts-gat" data-gat="${i}"><select data-g="tipo" aria-label="Tipo do gatilho"><option value="invalida"${g.tipo !== 'confirma' ? ' selected' : ''}>Invalida se</option><option value="confirma"${g.tipo === 'confirma' ? ' selected' : ''}>Confirma se</option></select>` +
      `<select data-g="m" aria-label="Indicador">${Object.entries(METRICAS).map(([k, m]) => `<option value="${k}"${g.m === k ? ' selected' : ''}>${E(m.nome)}</option>`).join('')}</select>` +
      `<select data-g="op" aria-label="Comparação"><option value="<"${g.op !== '>' ? ' selected' : ''}>abaixo de</option><option value=">"${g.op === '>' ? ' selected' : ''}>acima de</option></select>` +
      `<input data-g="v" inputmode="decimal" value="${fin(g.v) ? String(g.v).replace('.', ',') : typeof g.v === 'string' ? E(g.v) : ''}" placeholder="valor (% ou vezes)" aria-label="Valor">` +
      `<button type="button" class="btn s" data-ts="rm-gat" data-i="${i}" aria-label="Remover gatilho">✕</button></div>`;
  }
  function formHtml() {
    const t = editando ? mapa()[editando] : null;
    return `<form class="ts-form" data-ts-form onsubmit="return false">` +
      `<div class="ts-2"><label>Ativo<input name="tk" value="${E(t?.tk || '')}" placeholder="WEGE3" autocapitalize="characters" required${t ? ' readonly' : ''}></label>` +
      `<label>Empresa<input name="empresa" value="${E(t?.empresa || '')}" placeholder="WEG"></label></div>` +
      CAMPOS.map(([k, rot, dica]) => `<label>${E(rot)}<textarea name="${k}" rows="${k === 'motivo' || k === 'invalida' ? 3 : 2}" placeholder="${E(dica)}">${E(t?.[k] || '')}</textarea></label>`).join('') +
      `<fieldset><legend>Gatilhos numéricos (opcional)</legend><p class="ts-mut">Conferidos com o último balanço. Percentuais em % (ex.: 12 para ROE de 12%); dívida em vezes.</p><div data-ts-gats>${gatTmp.map(gatilhoLinha).join('')}</div>` +
      `${gatTmp.length < 6 ? '<button type="button" class="btn s" data-ts="add-gat">Adicionar gatilho</button>' : ''}</fieldset>` +
      (msg ? `<p class="ts-msg">${E(msg)}</p>` : '') +
      `<div class="ts-acoes"><button type="button" class="btn" data-ts="salvar">Salvar tese</button><button type="button" class="btn s" data-ts="cancelar">Cancelar</button></div>` +
      `<p class="ts-mut">Data da última revisão: ${t ? dataBR(t.revisada) + ' (use "Marquei como revisada" na lista para atualizar)' : 'hoje'}.</p></form>`;
  }
  function pintar() {
    const el = d?.getElementById('ts1437-corpo');
    if (el) el.innerHTML = vista === 'form' ? formHtml() : listaHtml();
    const b = d?.querySelector?.('[data-open-ts1437]');
    if (b) b.textContent = rotuloBotao();
    const ini = d?.getElementById('ts1437-inicio');
    if (ini) ini.innerHTML = inicioCorpo();
  }
  function lerGatilhos() {
    const f = d.querySelector('[data-ts-form]');
    gatTmp = [...(f?.querySelectorAll('[data-gat]') || [])].map((el) => ({ tipo: el.querySelector('[data-g="tipo"]').value, m: el.querySelector('[data-g="m"]').value, op: el.querySelector('[data-g="op"]').value, v: el.querySelector('[data-g="v"]').value }));
  }
  function abrir(id = null) {
    if (!d) return;
    d.getElementById('ts1437')?.remove();
    const ov = d.createElement('div');
    ov.id = 'ts1437'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Monitor de teses de investimento');
    ov.innerHTML = '<div class="ts-wrap"><div class="ts-topo"><b>Teses de investimento</b><button type="button" class="btn s" data-ts="fechar" aria-label="Fechar">✕</button></div><div id="ts1437-corpo"></div></div>';
    d.body.appendChild(ov);
    vista = 'lista'; msg = ''; excluir = null;
    if (id && mapa()[id]) { vista = 'form'; editando = id; gatTmp = [...(mapa()[id].gatilhos || [])]; }
    pintar();
    void conferir().catch(() => {});
  }
  function fechar() { ctrl?.abort(); ctrlConselho?.abort(); d?.getElementById('ts1437')?.remove(); }

  async function salvar() {
    const f = d.querySelector('[data-ts-form]');
    if (!f) return;
    lerGatilhos();
    const dados = Object.fromEntries([...f.querySelectorAll('input[name],textarea[name]')].map((el) => [el.name, el.value]));
    dados.gatilhos = gatTmp;
    const ant = editando ? mapa()[editando] : null;
    let t;
    try { t = montarTese(dados, ant); } catch (e) { msg = e.message; pintar(); return; }
    if (!ant) { try { t.base = await numeros(t.tk); } catch { t.base = null; } }
    try { gravar(t); } catch (e) { msg = e.message; pintar(); return; }
    msg = ant ? `Tese de ${t.tk} atualizada.` : `Tese de ${t.tk} registrada${t.base ? ` com os números do balanço de ${t.base.ano}` : '; os números de base entram na próxima conferência'}.`;
    vista = 'lista'; editando = null; gatTmp = [];
    if (resultados.porId) delete resultados.porId[t.id];
    pintar();
    void conferir({ forcar: true }).catch(() => {});
  }

  function rotuloBotao() {
    const n = pendentes().filter((x) => x.r.status === 'revisar').length;
    return '📌 Teses de investimento' + (n ? ` · ${n} para reavaliar` : '');
  }
  /* Linha do Início (painel da carteira): só lê a última conferência; confere sozinho no máximo a cada 12 h. */
  function inicioCorpo() {
    const L = listar(mapa());
    if (!L.length) return '';
    const p = pendentes(), rev = p.filter((x) => x.r.status === 'revisar');
    const txt = conferindo ? 'Conferindo as teses…' : !resultados.em ? `${L.length} tese${L.length === 1 ? '' : 's'} registrada${L.length === 1 ? '' : 's'}, ainda não conferida${L.length === 1 ? '' : 's'}.`
      : rev.length ? `${rev.length} tese${rev.length === 1 ? '' : 's'} pede${rev.length === 1 ? '' : 'm'} nova avaliação: ${rev.map((x) => E(x.t.tk)).join(', ')}.`
      : p.length ? `${p.length} tese${p.length === 1 ? '' : 's'} com ponto de atenção: ${p.map((x) => E(x.t.tk)).join(', ')}.` : `${L.length} tese${L.length === 1 ? '' : 's'} sem mudança importante.`;
    return `<p class="ts-ini${rev.length ? ' ts-ini-alto' : ''}">${txt} <button type="button" class="pc-btn ts-ini-b" data-open-ts1437-ini>Abrir teses</button></p>`;
  }
  function htmlInicio() {
    if (!listar(mapa()).length) return '';
    if (!conferindo && Date.now() - (resultados.em || 0) >= TTL_CONFERENCIA) setTimeout(() => { void conferir().catch(() => {}); }, 0);
    return `<h3 class="pc-h3">Teses de investimento</h3><div id="ts1437-inicio">${inicioCorpo()}</div>`;
  }

  if (d && d.addEventListener) {
    d.addEventListener('click', (e) => {
      if (e.target.closest?.('[data-open-ts1437],[data-open-ts1437-ini]')) { e.preventDefault(); abrir(); return; }
      const ov = d.getElementById('ts1437');
      if (!ov || !ov.contains(e.target)) return;
      if (e.target === ov) { fechar(); return; }
      const b = e.target.closest?.('[data-ts]');
      if (!b) return;
      const a = b.dataset.ts, id = b.dataset.id, t = id ? mapa()[id] : null;
      msg = '';
      if (a === 'fechar') return fechar();
      if (a === 'nova') { vista = 'form'; editando = null; gatTmp = []; return pintar(); }
      if (a === 'editar' && t) { vista = 'form'; editando = id; gatTmp = [...(t.gatilhos || [])]; return pintar(); }
      if (a === 'cancelar') { vista = 'lista'; editando = null; return pintar(); }
      if (a === 'add-gat') { lerGatilhos(); gatTmp.push({ tipo: 'invalida', m: 'roe', op: '<', v: NaN }); return pintar(); }
      if (a === 'rm-gat') { lerGatilhos(); gatTmp.splice(Number(b.dataset.i), 1); return pintar(); }
      if (a === 'salvar') { b.disabled = true; void salvar(); return; }
      if (a === 'conferir') { void conferir({ forcar: true }).catch(() => {}); return; }
      if (a === 'revisada' && t) { b.disabled = true; b.textContent = 'Lendo os números atuais…'; marcarRevisada(id).then(() => { msg = `Tese de ${t.tk} marcada como revisada hoje; os números atuais viraram a nova base.`; pintar(); }); return; }
      if (a === 'arquivar' && t) { gravar({ ...t, status: 'arquivada', u: Date.now() }); msg = `Tese de ${t.tk} arquivada.`; return pintar(); }
      if (a === 'reativar' && t) { gravar({ ...t, status: 'ativa', u: Date.now() }); msg = `Tese de ${t.tk} reativada.`; return pintar(); }
      if (a === 'excluir' && t) { excluir = id; return pintar(); }
      if (a === 'excluir-ok' && t) { gravar({ id, tk: t.tk, excluida: true, u: Date.now() }); excluir = null; msg = `Tese de ${t.tk} excluída.`; if (resultados.porId) delete resultados.porId[id]; guardarRes(); return pintar(); }
      if (a === 'conselho' && t) { fechar(); w.DiarioConselhoDebate?.dispararDebate?.(t.tk); }
      if (a === 'revisao' && t && !revisando) {
        revisando = id; pintar();
        revisarNoConselho(id).then((c) => { msg = c ? `Revisão do Conselho para ${t.tk} pronta${c.ia ? '' : ', só com os dados (a IA não respondeu agora)'}. Abra "Revisão do Conselho" no cartão.` : ''; })
          .catch((e) => { msg = e?.name === 'AbortError' ? 'Revisão do Conselho cancelada.' : String(e?.message || e); })
          .finally(() => { revisando = null; pintar(); });
      }
    });
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && d.getElementById('ts1437')) fechar(); });
    /* Botão na Carteira, ao lado das abas. Sair da Carteira e do Início cancela a conferência pendente. */
    const montarBotao = () => {
      const app = d.querySelector('#app:not(.v503-fantasma)');
      const alvo = app?.querySelector('.pf .pftabs');
      if (!alvo || app.querySelector('[data-open-ts1437]')) return;
      const bt = d.createElement('button');
      bt.type = 'button'; bt.className = 'btn s ts-botao'; bt.dataset.openTs1437 = '1'; bt.textContent = rotuloBotao();
      (app.querySelector('[data-open-ql1363]') || alvo).insertAdjacentElement('afterend', bt);
    };
    d.addEventListener('diario:render', () => {
      try { if (typeof tab !== 'undefined' && !['home', 'op', 'carteira', 'carteiras'].includes(tab) && !d.getElementById('ts1437')) ctrl?.abort(); } catch {}
      montarBotao(); /* v1723: no mesmo desenho; um quadro depois, o botão nascia preto no tema claro */
    });
    const css = d.createElement('style');
    css.textContent = `
#ts1437{position:fixed;inset:0;z-index:9620;background:rgba(4,7,13,.84);display:grid;place-items:center;padding:12px}
#ts1437 .ts-wrap{width:min(760px,100%);max-height:92vh;overflow:auto;background:#0F1420;border:1px solid #1E232E;border-radius:12px;padding:14px;color:#F8FAFC;font-variant-numeric:tabular-nums}
#ts1437 .ts-topo{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}#ts1437 .ts-topo b{font-size:16px}
#ts1437 .btn{min-height:40px}#ts1437 .ts-acoes{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.ts-mut{display:block;color:#94A3B8;font-size:12px;margin:6px 0}.ts-msg{color:#FDE68A;font-size:13px}
.ts-card{border:1px solid #1E232E;border-left:3px solid #64748B;border-radius:8px;padding:10px;margin:10px 0;background:#11141C}
.ts-card.ts-revisar{border-left-color:#EF4444}.ts-card.ts-atencao{border-left-color:#F59E0B}.ts-card.ts-ok{border-left-color:#10B981}
.ts-card header{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}.ts-card header span{color:#94A3B8;font-size:13px}
.ts-badge{margin-left:auto;font-style:normal;font-size:12px;padding:2px 8px;border-radius:10px;background:#1E232E}
.ts-revisar .ts-badge{background:rgba(239,68,68,.18);color:#FCA5A5}.ts-atencao .ts-badge{background:rgba(245,158,11,.18);color:#FDE68A}.ts-ok .ts-badge{background:rgba(16,185,129,.16);color:#6EE7B7}
.ts-mot{font-size:13px;margin:6px 0}.ts-itens{list-style:none;padding:0;margin:6px 0;font-size:13px}.ts-itens li{padding:4px 8px;border-left:3px solid #64748B;margin:4px 0}
.ts-itens .ts-alto{border-color:#EF4444}.ts-itens .ts-medio{border-color:#F59E0B}.ts-itens a{color:#93C5FD}
.ts-perigo{border-color:#EF4444!important;color:#FCA5A5!important}
.ts-form label{display:block;font-size:12px;color:#94A3B8;margin:8px 0}.ts-form input,.ts-form textarea,.ts-form select{width:100%;margin-top:4px;font-size:16px;min-height:40px;box-sizing:border-box;background:#0B0F17;color:#F8FAFC;border:1px solid #1E232E;border-radius:6px;padding:6px 8px}
.ts-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ts-form fieldset{border:1px solid #1E232E;border-radius:8px;padding:8px;margin:10px 0}.ts-form legend{font-size:12px;color:#94A3B8}
.ts-gat{display:grid;grid-template-columns:1fr 1.6fr 1fr 1fr auto;gap:6px;margin:6px 0;align-items:center}.ts-gat select,.ts-gat input{margin-top:0}
@media (max-width:640px){.ts-gat{grid-template-columns:1fr 1fr}.ts-gat [data-g="m"]{grid-column:1/-1}.ts-2{grid-template-columns:1fr}#ts1437{padding:0}#ts1437 .ts-wrap{max-height:100vh;height:100%;border-radius:0}}
.ts-arq summary{cursor:pointer;min-height:40px;line-height:40px;color:#94A3B8}.ts-arq-l{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 0}
.ts-botao{margin:6px 0 10px 6px;font-size:12px;min-height:40px;padding:4px 12px}
.ts-cons{margin-top:8px;border-top:1px solid #1E232E;padding-top:6px}.ts-cons summary{cursor:pointer;min-height:40px;line-height:40px;color:#93C5FD;font-size:13px}
.ts-cons h4{font-size:13px;margin:10px 0 4px}.ts-cons p{font-size:13px;margin:4px 0}.ts-cons ul{font-size:13px;margin:4px 0;padding-left:18px}.ts-sint{color:#E2E8F0}
.ts-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.ts-chip{font-size:12px;padding:3px 8px;border-radius:10px;background:#1E232E;color:#CBD5E1}
.ts-par{border-left:3px solid #64748B;padding:4px 8px;margin:6px 0}.ts-div{border:1px solid #1E232E;border-radius:6px;padding:6px 8px;margin:6px 0}
.ts-s-confirma{border-color:#10B981}.ts-chip.ts-s-confirma{background:rgba(16,185,129,.16);color:#6EE7B7}.ts-s-enfraquece{border-color:#F59E0B}.ts-chip.ts-s-enfraquece{background:rgba(245,158,11,.18);color:#FDE68A}
.ts-s-invalida{border-color:#EF4444}.ts-chip.ts-s-invalida{background:rgba(239,68,68,.18);color:#FCA5A5}.ts-chip.ts-s-sem_dados{color:#94A3B8}
.ts-ini{font-size:13px;margin:6px 0}.ts-ini-alto{color:#FCA5A5}.pc868 .ts-ini-b{margin-top:4px}`;
    d.head?.appendChild(css);
  }

  const ativas = () => listar(mapa());
  return Object.freeze({ VERSAO, LIMIARES, CAMPOS, METRICAS, montarTese, listar, ativas, extrair, avaliar, paraConselho, paraConselhoTk, montarPedidoConselho, compactarRevisao, contextoCarteira, contextoMacro, revisarNoConselho, conferir, pendentes, resultado, marcarRevisada, abrir, fechar, htmlInicio });
});
;
/* === src/portfolio/radar-eventos.js === */
/* v1441 — Radar de eventos e catalisadores (etapa 4 da inteligência de carteira).
 * Junta, num contrato único, o que o app JÁ guarda no aparelho e liga cada evento aos ativos da carteira
 * e às empresas com tese registrada:
 *  - agenda econômica (DiarioAgendaAtivos: decisões de juros e indicadores, ligados por tema);
 *  - balanço trimestral previsto (consenso público já baixado pela Carteira/Research);
 *  - fatos relevantes e comunicados da CVM (bloco do Início, cache "cvm1308:dados");
 *  - linha do tempo de notícias (/v2/eventos, já carregada pela Inteligência).
 * Classifica cada um (resultado, proventos, fato relevante, guidance, fusões e aquisições, regulação, juros,
 * indicador) e ordena por impacto potencial, confiabilidade da fonte, peso na carteira e proximidade.
 * Sem rede, sem timers, sem Supabase: só lê e organiza. Não recomenda compra nem venda. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioRadarEventos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 'v1441';
  const LS_CVM = 'cvm1308:dados';
  const DIA = 864e5, HORIZONTE = 14, PASSADO_NOTICIA = 3, PASSADO_CVM = 7, MAX_INICIO = 6, MAX_LISTA = 20;

  const TIPOS = Object.freeze({
    resultado: 'Resultado trimestral', provento: 'Dividendos e JCP', fato: 'Fato relevante', comunicado: 'Comunicado ao mercado',
    guidance: 'Guidance', fusao: 'Fusões e aquisições', regulacao: 'Regulação', juros: 'Decisão de juros', indicador: 'Indicador macro', noticia: 'Notícia',
  });
  /* Impacto potencial de cada tipo (3 alto, 2 médio, 1 baixo); a agenda ajusta pela importância do evento. */
  const IMPACTO = Object.freeze({ resultado: 3, fato: 3, guidance: 3, fusao: 3, juros: 3, provento: 2, regulacao: 2, indicador: 2, comunicado: 1, noticia: 1 });
  /* Confiabilidade da fonte (3 oficial, 2 agenda/previsão/2+ veículos, 1 um veículo ou ligação hipotética). */
  const CONF = Object.freeze({
    oficial: { n: 3, nome: 'Oficial' }, agenda: { n: 2, nome: 'Agenda pública' }, previsao: { n: 2, nome: 'Previsão (pode mudar)' },
    imprensa2: { n: 2, nome: 'Imprensa, 2 ou mais fontes' }, imprensa: { n: 1, nome: 'Imprensa, 1 fonte' }, hipotese: { n: 1, nome: 'Ligação por tema (hipótese)' },
  });
  const NIVEL = Object.freeze({ alta: 'Alta prioridade', media: 'Média', baixa: 'Baixa' });
  const LIMITES = Object.freeze([
    'Data-com de dividendos e JCP futuros não tem fonte aberta confiável: só entram proventos anunciados à CVM ou na imprensa.',
    'Ligações da agenda são por tema (juros, inflação, petróleo, China), não estatística de reação.',
  ]);

  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (tk) => String(tk || '').trim().toUpperCase().replace(/\.SA$/, '').replace(/[^A-Z0-9.\-]/g, '').slice(0, 12);
  const raiz = (tk) => norm(tk).match(/^([A-Z][A-Z0-9]{3})\d{1,2}$/)?.[1] || null;
  const ts = (v) => { const n = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(n) ? n : NaN; };
  const httpsOk = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null);
  const r1 = (x) => Math.round(x * 10) / 10;

  /* ---------- classificação ---------- */
  const RX = [
    ['fusao', /fus[aã]o|aquisi[cç][aã]o|incorpora[cç][aã]o|\bmerger|acquisi|takeover|\bOPA\b|aliena[cç][aã]o de|combina[cç][aã]o de neg|compra d[ao] (?:empresa|companhia|controle|participa)|venda d[ae] (?:participa|ativos?|controle|subsidi)/i],
    ['guidance', /guidance|proje[cç][oõ]es|\boutlook\b|estimativas? (?:de|para) (?:produ|capex|vendas|receita|lucro)|revis[aã]o (?:das|de) (?:metas|proje)/i],
    ['provento', /dividend|\bJCP\b|juros sobre (?:o )?capital|provento|bonifica[cç]|recompra de a[cç][oõ]es|buyback/i],
    ['regulacao', /regula[cç]|regulat|\bANEEL\b|\bANP\b|\bANATEL\b|\bANS\b|\bANVISA\b|\bCADE\b|\bSEC charges|tarif[aá]|concess[aã]o|marco legal|tributa[cç]|imposto|reforma tribut/i],
    ['resultado', /resultado|balan[cç]o|earnings|\bITR\b|\bDFP\b|trimestr|\b[1-4]T\d{2}\b|quarterly|\bQ[1-4]\b/i],
  ];
  const JUROS = /copom|selic|\bFOMC\b|\bFed\b|fed funds|interest rate|juros|\bBCE\b|\bECB\b|Powell|ata do/i;
  function classificar(texto) {
    const t = String(texto || '');
    for (const [tipo, re] of RX) if (re.test(t)) return tipo;
    return null;
  }

  /* ---------- quem é acompanhado ---------- */
  /* {tk: {tk, peso, carteira, tese, empresa}} a partir do motor de risco e do Monitor de Teses. */
  function acompanhados() {
    const m = {};
    try {
      const R = w.DiarioRiscoCarteira;
      const pos = R?.posAtual?.() || [];
      const ex = pos.length && R?.exposicao ? R.exposicao(pos) : null;
      (ex?.porAtivo || []).forEach((p) => { const t = norm(p.tk); if (t) m[t] = { tk: t, peso: Number(p.peso) || 0, carteira: true, tese: false }; });
    } catch { /* segue sem carteira */ }
    try {
      (w.DiarioTeses?.ativas?.() || []).forEach((x) => {
        const t = norm(x.tk); if (!t) return;
        m[t] = { ...(m[t] || { tk: t, peso: 0, carteira: false }), tese: true, empresa: x.empresa || m[t]?.empresa || '' };
      });
    } catch { /* segue sem teses */ }
    return m;
  }

  /* ---------- fontes (só leitura do aparelho) ---------- */
  function deAgenda(ativos, agora, horizonte) {
    const A = w.DiarioAgendaAtivos;
    if (!A?.eventos || !A?.regra || !A?.grupos) return { itens: [], estado: 'indisponível' };
    const lista = A.eventos(agora) || [];
    const ini = agora - 12 * 3600e3, fim = agora + horizonte * DIA, out = [], grupo = new Map();
    const tks = Object.keys(ativos);
    for (const e of lista) {
      const at = ts(e.em);
      if (!(at >= ini && at <= fim)) continue;
      const r = A.regra(e);
      if (!r) continue;
      const af = tks.filter((tk) => (A.grupos(tk) || []).some((g) => r.g.includes(g)));
      if (!af.length) continue;
      const juros = JUROS.test(String(e.t || ''));
      const imp = juros ? (e.imp >= 1 ? 3 : 2) : (e.imp >= 1 ? 2 : 1);
      /* Vários números no mesmo minuto e país viram um item só. */
      const k = at + '|' + e.p;
      const ja = grupo.get(k);
      if (ja) { if (ja.partes.length < 3) ja.partes.push(String(e.t)); ja.impacto = Math.max(ja.impacto, imp); if (juros) ja.tipo = 'juros'; continue; }
      const it = {
        id: 'ag:' + k, origem: 'agenda', tipo: juros ? 'juros' : 'indicador', partes: [String(e.t)], quando: new Date(at).toISOString(),
        ativos: af.map((tk) => ({ tk, ligacao: 'tema' })), impacto: imp, conf: 'agenda',
        fonte: 'Agenda econômica pública', nota: 'Tema: ' + r.tema + '.', pais: e.p,
      };
      grupo.set(k, it); out.push(it);
    }
    out.forEach((it) => { it.titulo = (PAIS[it.pais] ? PAIS[it.pais] + ': ' : '') + it.partes.join(' · '); delete it.partes; delete it.pais; });
    return { itens: out, estado: lista.length ? 'ok' : 'sem dados' };
  }
  const PAIS = { BR: 'Brasil', US: 'EUA', CN: 'China', EU: 'Zona do Euro' };

  function deBalancos(ativos, agora, horizonte) {
    const A = w.DiarioAgendaAtivos;
    if (!A?.proxBalanco) return { itens: [], estado: 'indisponível' };
    const out = [];
    for (const tk of Object.keys(ativos)) {
      if (!/^[A-Z]{4}\d{1,2}$|^[A-Z]{1,5}$/.test(tk)) continue;
      const b = A.proxBalanco(tk);
      if (!b || !(b.dias >= 0) || b.dias > horizonte) continue;
      out.push({
        id: 'bal:' + tk + ':' + b.data, origem: 'balanco', tipo: 'resultado', titulo: 'Divulgação do resultado de ' + tk,
        quando: b.data + 'T12:00:00-03:00', soData: true, ativos: [{ tk, ligacao: 'direta' }], impacto: 3, conf: 'previsao',
        fonte: 'Consenso público de analistas', nota: 'Data prevista pelo consenso; a empresa pode confirmar outra.',
      });
    }
    return { itens: out, estado: w.DiarioConsensoBtc ? 'ok' : 'sem dados' };
  }

  function lerCvm() { try { return JSON.parse(w.localStorage?.getItem(LS_CVM) || 'null'); } catch { return null; } }
  function deCvm(ativos, agora, dados) {
    const st = dados === undefined ? lerCvm() : dados;
    const itensCvm = Array.isArray(st?.j?.itens) ? st.j.itens : null;
    if (!itensCvm) return { itens: [], estado: st?.erro ? 'indisponível' : 'sem dados', em: st?.em || null };
    const porRaiz = {};
    Object.keys(ativos).forEach((tk) => { const r = raiz(tk); if (r) (porRaiz[r] = porRaiz[r] || []).push(tk); });
    const out = [];
    for (const x of itensCvm) {
      const tks = porRaiz[String(x.raiz || '').toUpperCase()];
      const at = ts(x.entrega);
      if (!tks || !Number.isFinite(at) || at < agora - PASSADO_CVM * DIA || at > agora + 3600e3) continue;
      const fato = /fato/i.test(String(x.categoria || ''));
      const tipo = classificar(x.assunto) || (fato ? 'fato' : 'comunicado');
      out.push({
        id: 'cvm:' + (x.link || x.raiz + at), origem: 'cvm', tipo, titulo: String(x.assunto || (fato ? 'Fato relevante' : 'Comunicado')).slice(0, 200),
        quando: new Date(at).toISOString(), ativos: tks.map((tk) => ({ tk, ligacao: 'direta' })),
        impacto: Math.max(IMPACTO[tipo] || 1, fato ? 3 : 1), conf: 'oficial', fonte: 'CVM · ' + (fato ? 'Fato relevante' : 'Comunicado ao mercado'),
        link: httpsOk(x.link),
      });
    }
    return { itens: out, estado: 'ok', em: st?.j?.consultadoEm || (st?.em ? new Date(st.em).toISOString() : null) };
  }

  function deNoticias(ativos, agora, eventos) {
    let lista = eventos;
    if (lista === undefined) { try { lista = w.DiarioInteligenciaEtapa1?.todosEventos?.(); } catch { lista = null; } }
    if (!Array.isArray(lista)) return { itens: [], estado: 'sem dados' };
    const out = [];
    for (const e of lista) {
      const at = ts(e?.ultimaAtualizacao);
      if (!e?.titulo || !Number.isFinite(at) || at < agora - PASSADO_NOTICIA * DIA || at > agora + 3600e3) continue;
      const dir = new Set((e.relacoes?.diretos || []).map(norm)), hip = new Set((e.relacoes?.hipoteses || []).map(norm));
      const af = [];
      for (const tk of Object.keys(ativos)) {
        if (dir.has(tk)) af.push({ tk, ligacao: 'direta' });
        else if (hip.has(tk) && e.prioridade === 'alta') af.push({ tk, ligacao: 'hipotese' });
      }
      if (!af.length) continue;
      const direta = af.some((a) => a.ligacao === 'direta');
      let tipo = classificar(e.titulo);
      if (!tipo && e.tema === 'politica_economica' && JUROS.test(e.titulo)) tipo = 'juros';
      tipo = tipo || 'noticia';
      const nf = Number(e.quantidadeFontes) || (Array.isArray(e.fontes) ? e.fontes.length : 1);
      const fontes = (Array.isArray(e.fontes) ? e.fontes : []).filter((f) => f?.nome);
      const ult = fontes[fontes.length - 1];
      const base = IMPACTO[tipo] || 1;
      out.push({
        id: 'nt:' + (e.id || at), origem: 'noticia', tipo, titulo: String(e.titulo).slice(0, 200), quando: new Date(at).toISOString(),
        ativos: af, impacto: direta ? Math.max(base, e.prioridade === 'alta' ? 2 : 1) : Math.min(base, 2),
        conf: direta ? (nf >= 2 ? 'imprensa2' : 'imprensa') : 'hipotese',
        fonte: fontes.length ? [...new Set(fontes.map((f) => String(f.nome).slice(0, 40)))].slice(-3).join(', ') : 'Imprensa',
        link: httpsOk(ult?.url),
        nota: direta ? null : 'Canal de impacto é hipótese, não causalidade demonstrada.',
      });
    }
    return { itens: out, estado: 'ok' };
  }

  /* ---------- prioridade ---------- */
  function pontuar(it, ativos, agora) {
    const c = CONF[it.conf]?.n || 1;
    const pesos = it.ativos.map((a) => ativos[a.tk]?.peso || 0);
    const tese = it.ativos.some((a) => ativos[a.tk]?.tese && a.ligacao !== 'tema');
    const at = ts(it.quando), dt = (at - agora) / DIA;
    let tempo = 0;
    if (dt >= 0) tempo = dt <= 2 ? 4 : dt <= 7 ? 2 : 0;
    else tempo = dt >= -1 ? 3 : dt >= -3 ? 1 : 0;
    const relev = Math.min(6, Math.max(0, ...pesos) / 5) + (tese ? 4 : 0);
    const score = r1(it.impacto * 10 + c * 5 + relev + tempo);
    const nivel = it.impacto >= 3 && c >= 2 ? 'alta' : it.impacto >= 2 ? 'media' : 'baixa';
    return { score, nivel };
  }

  /* Junta tudo. Parâmetros de teste: dados {ativos, cvm, noticias} substituem a leitura do aparelho. */
  function coletar({ agora = Date.now(), horizonte = HORIZONTE, ativos = null, cvm, noticias } = {}) {
    const at = ativos || acompanhados();
    if (!Object.keys(at).length) return { em: new Date(agora).toISOString(), itens: [], fontes: [], limites: LIMITES, vazio: true };
    const ag = deAgenda(at, agora, horizonte), bl = deBalancos(at, agora, horizonte), cv = deCvm(at, agora, cvm), nt = deNoticias(at, agora, noticias);
    const vistos = new Set(), itens = [];
    for (const it of [...cv.itens, ...bl.itens, ...ag.itens, ...nt.itens]) {
      const k = it.tipo + '|' + it.ativos.map((a) => a.tk).sort().join(',') + '|' + String(it.quando).slice(0, 10) + '|' + (it.origem === 'noticia' ? it.titulo.slice(0, 40) : it.origem);
      if (vistos.has(k) || vistos.has(it.id)) continue;
      vistos.add(k); vistos.add(it.id);
      const p = pontuar(it, at, agora);
      itens.push({
        ...it, tipoNome: TIPOS[it.tipo] || it.tipo, confNome: CONF[it.conf]?.nome || '', futuro: ts(it.quando) >= agora,
        ativos: it.ativos.map((a) => ({ ...a, peso: at[a.tk]?.peso || 0, tese: !!at[a.tk]?.tese, carteira: !!at[a.tk]?.carteira })),
        score: p.score, nivel: p.nivel,
      });
    }
    itens.sort((a, b) => b.score - a.score || ts(a.quando) - ts(b.quando));
    return {
      em: new Date(agora).toISOString(), itens, limites: LIMITES, acompanhados: Object.keys(at).length,
      fontes: [
        { nome: 'CVM (fatos relevantes e comunicados)', estado: cv.estado, em: cv.em || null },
        { nome: 'Consenso público (balanço previsto)', estado: bl.estado },
        { nome: 'Agenda econômica pública', estado: ag.estado },
        { nome: 'Linha do tempo de notícias', estado: nt.estado },
      ],
    };
  }
  function doAtivo(tk, o = {}) {
    const t = norm(tk);
    return coletar(o).itens.filter((it) => it.ativos.some((a) => a.tk === t));
  }
  /* Resumo para outras camadas (painel executivo da etapa 6, Conselho): só os itens, sem HTML. */
  function resumo(o = {}) {
    const r = coletar(o);
    return { em: r.em, alta: r.itens.filter((i) => i.nivel === 'alta').length, total: r.itens.length, proximos: r.itens.slice(0, 5).map((i) => ({ tipo: i.tipoNome, titulo: i.titulo, quando: i.quando, ativos: i.ativos.map((a) => a.tk), nivel: i.nivel, conf: i.confNome })) };
  }

  /* ---------- tela ---------- */
  const fmtQuando = (it) => {
    const d = new Date(it.quando);
    if (!Number.isFinite(+d)) return '';
    const o = it.soData ? { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' } : { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' };
    return d.toLocaleString('pt-BR', o).replace(',', '');
  };
  function linha(it) {
    const tks = it.ativos.slice(0, 4).map((a) => `<button type="button" class="rd-tk${a.tese ? ' rd-tese' : ''}" data-fa-abrir="${E(a.tk)}" aria-label="Abrir a ficha de ${E(a.tk)}">${E(a.tk)}${a.peso ? ` <small>${String(r1(a.peso)).replace('.', ',')}%</small>` : ''}${a.ligacao === 'tema' || a.ligacao === 'hipotese' ? ' <small>tema</small>' : ''}</button>`).join('') + (it.ativos.length > 4 ? `<span class="rd-mais">+${it.ativos.length - 4}</span>` : '');
    const tit = it.link ? `<a href="${E(it.link)}" target="_blank" rel="noopener noreferrer">${E(it.titulo)}<span class="sr-only"> (abre a fonte)</span></a>` : E(it.titulo);
    return `<li class="rd-it rd-${it.nivel}"><div class="rd-meta"><span class="rd-niv">${E(NIVEL[it.nivel])}</span><span class="rd-tipo">${E(it.tipoNome)}</span><time datetime="${E(it.quando)}">${E(fmtQuando(it))}${it.futuro ? '' : ' · saiu'}</time></div>` +
      `<div class="rd-tit">${tit}</div><div class="rd-tks">${tks}</div><small class="rd-fonte">Fonte: ${E(it.fonte)} · confiabilidade: ${E(it.confNome)}${it.nota ? ' · ' + E(it.nota) : ''}</small></li>`;
  }
  function corpo(r) {
    if (!r.itens.length) return `<p class="pc-mut">Nenhum evento ligado ${r.acompanhados === 1 ? 'ao ativo acompanhado' : `aos ${r.acompanhados} ativos acompanhados`} nos próximos ${HORIZONTE} dias nem nos últimos dias.</p>` + rodape(r);
    const top = r.itens.slice(0, MAX_INICIO), resto = r.itens.slice(MAX_INICIO, MAX_LISTA);
    const alta = r.itens.filter((i) => i.nivel === 'alta').length;
    return `<p class="pc-mut">${r.itens.length} evento${r.itens.length === 1 ? '' : 's'} ligado${r.itens.length === 1 ? '' : 's'} ${r.acompanhados === 1 ? 'ao ativo acompanhado' : `aos ${r.acompanhados} ativos acompanhados`}${alta ? `, ${alta} de alta prioridade` : ''}. Ordem: impacto, confiabilidade da fonte, peso na carteira e proximidade.</p>` +
      `<ul class="rd-l">${top.map(linha).join('')}</ul>` +
      (resto.length ? `<details class="rd-more"><summary>Ver mais ${resto.length}</summary><ul class="rd-l">${resto.map(linha).join('')}</ul></details>` : '') + rodape(r);
  }
  function rodape(r) {
    const f = r.fontes.map((x) => `${x.nome}: ${x.estado}${x.em ? ' (lida em ' + new Date(x.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', '') + ')' : ''}`).join(' · ');
    return `<p class="pc-mut rd-f">Fontes: ${E(f)}. ${E(r.limites.join(' '))} Não é recomendação de compra ou venda.</p>`;
  }
  function htmlInicio(o = {}) {
    const r = coletar();
    if (r.vazio) return '';
    css();
    /* v1452: precedente próprio do Radar — os ativos com evento, na ordem de prioridade do radar.
     * Quem já aparece no bloco da Carteira (o.excluir) não se repete aqui. */
    const fora = new Set((o.excluir || []).map((t) => String(t || '').toUpperCase()));
    const tks = []; for (const it of r.itens) for (const x of it.ativos || []) { const tk = String(x.tk || '').toUpperCase(); if (tk && !fora.has(tk) && !tks.includes(tk)) tks.push(tk); }
    const prec = tks.length ? (w.DiarioCentralUI?.htmlPrecedentes?.(tks.slice(0, 8), { modulo: 'radar', titulo: 'Já aconteceu antes? (ativos do radar)', vazio: 'Nenhum ativo com evento no radar foi investigado na Máquina do Tempo ainda.' }) || '') : '';
    return `<h3 class="pc-h3">Radar de eventos</h3><div id="rd1441" class="rd1441">${corpo(r)}</div>${prec}`;
  }
  /* Bloco curto para o cartão da tese no Monitor de Teses. */
  function htmlAtivo(tk) {
    const L = doAtivo(tk).slice(0, 3);
    if (!L.length) return '';
    css();
    return `<div class="rd-ativo"><b>Eventos de ${E(norm(tk))}</b><ul class="rd-l">${L.map(linha).join('')}</ul></div>`;
  }
  function pintar() {
    const el = w.document?.getElementById?.('rd1441');
    if (!el) return;
    const r = coletar();
    w.DiarioScrollAbas?.capture?.(el); el.innerHTML = corpo(r); w.DiarioScrollAbas?.restore?.(el);
  }
  let cssOk = false;
  function css() {
    const d = w.document;
    if (cssOk || !d?.createElement || !d.head) return;
    cssOk = true;
    const s = d.createElement('style');
    s.textContent = `
.rd1441,.rd-ativo{font-variant-numeric:tabular-nums}.rd-l{list-style:none;margin:6px 0;padding:0}
.rd-it{border:1px solid #1E232E;border-left:3px solid #64748B;border-radius:8px;padding:8px 10px;margin:6px 0;background:#11141C}
.rd-it.rd-alta{border-left-color:#EF4444}.rd-it.rd-media{border-left-color:#F59E0B}
.rd-meta{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:12px;color:#94A3B8}
.rd-niv{font-weight:600;color:#CBD5E1}.rd-alta .rd-niv{color:#FCA5A5}.rd-media .rd-niv{color:#FDE68A}.rd-tipo{color:#93C5FD}
.rd-tit{font-size:13px;margin:4px 0;color:#E2E8F0;overflow-wrap:anywhere}.rd-tit a{color:inherit}
.rd-tks{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.rd-tk{min-height:40px;min-width:40px;padding:4px 10px;border-radius:8px;border:1px solid #1E232E;background:#0F1420;color:#F8FAFC;font-size:12px;cursor:pointer}
.rd-tk.rd-tese{border-color:#C9A66B}.rd-tk small{color:#94A3B8}.rd-mais{align-self:center;color:#94A3B8;font-size:12px}
.rd-fonte{display:block;color:#64748B;font-size:11px}.rd-more summary{cursor:pointer;min-height:40px;line-height:40px;color:#93C5FD;font-size:13px}
.rd-ativo{margin-top:8px;border-top:1px solid #1E232E;padding-top:6px;font-size:13px}`;
    d.head.appendChild(s);
  }
  /* Repinta quando a CVM ou as teses terminam de carregar (eventos já disparados por esses módulos). */
  if (w.document?.addEventListener) {
    w.document.addEventListener('diario:cvm', pintar);
    w.document.addEventListener('diario:teses', pintar);
  }

  return Object.freeze({ VERSAO, TIPOS, CONF, NIVEL, LIMITES, classificar, acompanhados, coletar, doAtivo, resumo, pontuar, htmlInicio, htmlAtivo });
});
;
/* === src/shared/painel-carteira.js === */
/* v1434: o risco agora vem do motor único DiarioRiscoCarteira (câmbio, vol, CVaR, drawdown, sensibilidade, liquidez, crises reais).
 * v868 — Início: abertura do dia (mapa de calor da carteira, maiores altas/baixas, referências)
 * e risco da carteira (concentração, setores, correlação e perda provável em um dia).
 * Lê preços já na memória do app (TRM.melhorPx). Correlação e perda provável só com toque em "Calcular",
 * usando candles diários servidos pela Cloudflare; cálculo no aparelho. Nenhuma consulta ao Supabase. */
;(function(w,d){
'use strict';
if(!d)return;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=(v,c=2)=>v==null||!Number.isFinite(+v)?'—':(+v).toLocaleString('pt-BR',{minimumFractionDigits:c,maximumFractionDigits:c});
const P=(v,c=1)=>v==null||!Number.isFinite(+v)?'—':((v>0?'+':'')+N(v,c))+'%';
const ehBR=tk=>/^[A-Z]{4}\d{1,2}$/.test(tk);
const RC=()=>w.DiarioRiscoCarteira;/* v1434: motor único de risco (src/portfolio/risco-carteira.js) */
let risco=null,calculando=false,riscoIdentidade=null,estresse=null,estressando=false,ctrl=null;
const riscoKey=()=>JSON.stringify([typeof SESS!=='undefined'?SESS?.uid||'local':'local',pos().map(p=>[p.tk,p.mk,p.v]).sort()]);
function riscoConselho(){return risco&&!risco.erro&&riscoIdentidade===riscoKey()&&Date.now()-risco.em<86400000?{pares:risco.pares,n:risco.n,amostra:risco.amostra,ate:risco.ate,base:risco.base,coberturaPct:risco.coberturaPct,volCarteiraAnualPct:risco.volCarteira,perdaProvavel1dPct:risco.var95Pct,perdaMediaPioresDiasPct:risco.cvar95Pct,maiorQuedaPct:risco.drawdown?.pct,dolarPct:risco.usdPct,maisPesamNoRisco:(risco.ativos||[]).slice().sort((x,y)=>(y.pesoRisco??0)-(x.pesoRisco??0)).slice(0,5).map(x=>[x.tk,x.pesoValor,x.pesoRisco]),sensibilidade:(risco.sens||[]).filter(x=>!x.erro).map(x=>[x.nome,x.beta,x.r2,x.fraca?'fraca':'ok']),alertas:(risco.alertas||[]).map(x=>x.texto).slice(0,6)}:null;}
// v1652: TRM.melhorPx já devolve o preço único (DiarioPreco) para ações; sem TRM, o próprio DiarioPreco.
const px=tk=>{try{const q=w.TRM?.melhorPx?.(tk);if(q&&q.px>0)return q}catch{}try{const q=w.DiarioPreco?.get?.(tk);return q&&q.px>0?q:null}catch{return null}};
function pos(){try{return (w.pfCalc?.().pos||[]).filter(p=>+p.q>0&&+p.v>0).map(p=>({tk:String(p.tk||'').toUpperCase().replace(/\.SA$/,''),v:+p.v,peso:+p.peso||0,setor:p.setor||'Sem setor',mk:p.mk,cl:p.cl,moeda:p.moeda,q:+p.q}))}catch{return []}}
const cor=pct=>pct<=50?'#10B981':pct<=80?'#F59E0B':'#EF4444';
function calor(L){
 if(!L.length)return '<p class="pc-mut">Cadastre posições na Carteira para ver o mapa.</p>';
 const tot=L.reduce((s,p)=>s+p.v,0)||1;
 return '<div class="pc-heat">'+L.slice().sort((a,b)=>b.v-a.v).slice(0,16).map(p=>{const q=px(p.tk),d1=q?.d1;const a=Math.min(1,Math.abs(d1||0)/3);
  const bg=d1==null?'#181C28':d1>=0?'rgba(16,185,129,'+(.18+a*.6)+')':'rgba(239,68,68,'+(.18+a*.6)+')';
  return '<button type="button" class="pc-tile" data-fa-abrir="'+E(p.tk)+'" style="flex:'+Math.max(1,p.v/tot*100).toFixed(1)+' 1 '+Math.max(64,p.v/tot*600).toFixed(0)+'px;background:'+bg+'"><b>'+E(p.tk)+'</b><span>'+(d1==null?'sem preço':P(d1,2))+'</span></button>'}).join('')+'</div>';
}
function movers(L){
 // v1805: sem posição na Carteira não há "sua carteira" para listar; alta só com % positivo e baixa só com % negativo.
 if(!L.length)return '';
 let obs=[];try{obs=JSON.parse(localStorage.getItem('dt-observar-v847')||'[]')}catch{}
 const tks=[...new Set([...L.map(p=>p.tk),...obs,...(()=>{try{return w.TRM?.TS?.().mon||[]}catch{return []}})()].map(x=>String(x).toUpperCase()))];
 const q=tks.map(tk=>({tk,q:px(tk)})).filter(x=>x.q&&Number.isFinite(x.q.d1)).sort((a,b)=>b.q.d1-a.q.d1);
 if(q.length<2)return '';
 const altas=q.filter(x=>x.q.d1>0).slice(0,3),baixas=q.filter(x=>x.q.d1<0).slice(-3).reverse();
 if(!altas.length&&!baixas.length)return '';
 const li=x=>'<li><button type="button" data-fa-abrir="'+E(x.tk)+'"><span>'+E(x.tk)+'</span><b class="'+(x.q.d1>=0?'pc-pos':'pc-neg')+'">'+P(x.q.d1,2)+'</b></button></li>';
 const lista=(t,a,vazio)=>'<div><small>'+t+'</small>'+(a.length?'<ul>'+a.map(li).join('')+'</ul>':'<p class="pc-mut">'+vazio+'</p>')+'</div>';
 return '<div class="pc-mov">'+lista('Maiores altas',altas,'Nenhuma em alta agora.')+lista('Maiores baixas',baixas,'Nenhuma em queda agora.')+'</div>';
}
function refs(){
 const L=[['IBOV','Ibovespa'],['USDBRL','Dólar'],['WIN','Mini índice'],['WDO','Mini dólar'],['SPX','S&P 500']].map(([k,n])=>({n,q:px(k)})).filter(x=>x.q);
 return L.length?'<div class="pc-refs">'+L.map(x=>'<span>'+E(x.n)+' <b>'+N(x.q.px,x.q.px>1000?0:2)+'</b> <i class="'+((x.q.d1||0)>=0?'pc-pos':'pc-neg')+'">'+P(x.q.d1,2)+'</i></span>').join('')+'</div>':'';
}
function concentracao(L){
 if(!L.length)return '';
 const s=L.slice().sort((a,b)=>b.peso-a.peso),top=s[0],top3=s.slice(0,3).reduce((a,p)=>a+p.peso,0);
 const setores={};for(const p of L)setores[p.setor]=(setores[p.setor]||0)+p.peso;
 const st=Object.entries(setores).sort((a,b)=>b[1]-a[1]).slice(0,5);
 const barra=(l,v,ref)=>{const pct=Math.min(100,v/ref*100);return '<div class="pc-bar"><span>'+E(l)+'</span><i><em style="width:'+pct.toFixed(0)+'%;background:'+cor(pct)+'"></em></i><b>'+N(v,1)+'%</b></div>'};
 return barra('Maior posição ('+top.tk+')',top.peso,25)+barra('3 maiores juntas',top3,60)+'<small class="pc-mut">Barras em relação a limites prudentes: 25% numa ação, 60% nas três maiores, 40% num setor.</small>'+
  '<div class="pc-set">'+st.map(([k,v])=>barra(k,v,40)).join('')+'</div>'+distribuicao(L);
}
/* v1434: país e moeda da exposição econômica (BDR conta como dólar, mesmo cotado em reais) */
function distribuicao(L){
 const ex=RC()?.exposicao?.(L);if(!ex||!ex.n)return '';
 const linha=(l,v)=>'<div class="pc-bar"><span>'+E(l)+'</span><i><em style="width:'+Math.min(100,v).toFixed(0)+'%;background:#64748B"></em></i><b>'+N(v,1)+'%</b></div>';
 return '<div class="pc-set"><small class="pc-mut">Por país</small>'+ex.porPais.slice(0,5).map(([k,v])=>linha(k,v)).join('')+'<small class="pc-mut">Por moeda (exposição econômica: BDR conta como dólar)</small>'+ex.porMoeda.map(([k,v])=>linha(k==='USD'?'Dólar (USD)':'Real (BRL)',v)).join('')+'</div>';
}
const dataBR=x=>x?String(x).split('-').reverse().join('/'):'—';
const RS=v=>v==null||!Number.isFinite(+v)?'—':'R$ '+N(v,0);
function sensTexto(x){
 if(x.erro)return E(x.nome)+': '+E(x.erro)+'.';
 const b=x.beta,dir=b>=0?'subir':'cair';
 return E(x.nome)+': '+(x.fraca?'relação fraca, a carteira não segue esse fator de forma consistente':'a carteira costuma '+dir+' '+N(Math.abs(b),2)+'% '+E(x.leitura))+' (R² '+N(x.r2,2)+', '+x.n+' pregões).';
}
function riscoHtml(){
 if(riscoIdentidade!==riscoKey()){risco=null;estresse=null}
 if(calculando)return '<p class="pc-mut">Calculando com candles diários…</p>';
 if(!RC())return '<p class="pc-mut">O cálculo de risco ainda está carregando. Tente de novo em instantes.</p>';
 if(!risco)return '<button type="button" class="pc-btn" data-pc-risco="1">Calcular risco da carteira</button><p class="pc-mut">Usa 1 ano de fechamentos diários das suas 15 maiores posições. Ativos em dólar entram convertidos pelo câmbio de cada dia.</p>';
 if(risco.erro)return '<p class="pc-mut">'+E(risco.erro)+'</p><button type="button" class="pc-btn" data-pc-risco="1">Tentar de novo</button>';
 const r=risco,alertas=[...(r.exposicao?.alertas||[]),...(r.alertas||[]),...(r.mudancas||[])];
 const fora=[[r.semSerie,'sem histórico de preço (renda fixa ou fora da cobertura)'],[r.curtas,'histórico curto'],[r.semCambio,'sem câmbio agora']].filter(([l])=>l&&l.length).map(([l,t])=>E(l.slice(0,6).join(', '))+(l.length>6?' e mais '+(l.length-6):'')+' ('+t+')');
 const top=(r.ativos||[]).slice().sort((a,b)=>(b.pesoRisco??0)-(a.pesoRisco??0)).slice(0,5);
 const liq=(r.liquidez||[]).filter(x=>Number.isFinite(x.dias)).slice(0,3);
 return '<div class="pc-kvs">'+
   '<div><span>Perda provável em 1 dia (95%)</span><b class="pc-neg">'+RS(r.var95)+'</b><small>'+N(r.var95Pct,2)+'% do valor calculado</small></div>'+
   '<div><span>Perda média nos 5% piores dias</span><b class="pc-neg">'+RS(r.cvar95)+'</b><small>'+N(r.cvar95Pct,2)+'%</small></div>'+
   '<div><span>Oscilação anual (volatilidade)</span><b>'+N(r.volCarteira,1)+'%</b><small>'+(r.diversificacaoPct!=null?'diversificação reduz '+N(r.diversificacaoPct,0)+'% do risco somado':'')+'</small></div>'+
   '<div><span>Maior queda no período</span><b class="pc-neg">'+N(r.drawdown?.pct,1)+'%</b><small>'+dataBR(r.drawdown?.pico)+' a '+dataBR(r.drawdown?.vale)+'</small></div></div>'+
  (alertas.length?'<ul class="pc-alertas">'+alertas.slice(0,6).map(x=>'<li class="pc-al-'+E(x.nivel)+'">'+E(x.texto)+'</li>').join('')+'</ul>':'<small class="pc-mut">Nenhum alerta de risco com os limites atuais.</small>')+
  (r.raioX?'<h4 class="pc-h4">Raio-X contra o Ibovespa</h4>'+(w.DiarioRaioX?.htmlCarteira(r.raioX)||''):'')+
  '<h4 class="pc-h4">Quem mais pesa no risco</h4>'+top.map(x=>'<div class="pc-bar"><span>'+E(x.tk)+'</span><i><em style="width:'+Math.max(0,Math.min(100,x.pesoRisco||0)).toFixed(0)+'%;background:'+((x.pesoRisco??0)-(x.pesoValor??0)>=10?'#EF4444':'#F59E0B')+'"></em></i><b>'+N(x.pesoRisco,1)+'%</b></div>').join('')+
  '<small class="pc-mut">Fatia de cada ativo no risco da carteira, comparada à fatia no valor ('+top.map(x=>E(x.tk)+' '+N(x.pesoValor,1)+'% do valor').join(' · ')+').</small>'+
  (r.pares.length?'<small class="pc-mut">Andam muito juntos (correlação ≥ 0,7): '+r.pares.slice(0,4).map(p=>E(p[0])+' e '+E(p[1])+' ('+N(p[2],2)+')').join(' · ')+'</small>':'<small class="pc-mut">Nenhum par com correlação alta entre as posições calculadas.</small>')+
  '<h4 class="pc-h4">Sensibilidade a dólar, juros e inflação</h4>'+(r.sens||[]).map(x=>'<small class="pc-mut">'+sensTexto(x)+'</small>').join('')+
  (liq.length?'<h4 class="pc-h4">Liquidez</h4>'+liq.map(x=>'<small class="pc-mut">'+E(x.tk)+': cerca de '+N(x.dias,1)+' pregões para zerar usando 20% do volume médio de '+RS(x.volumeMedioBRL)+' por dia.</small>').join(''):'')+
  '<small class="pc-mut pc-fonte">Base: '+r.amostra+' pregões, de '+dataBR(r.de)+' a '+dataBR(r.ate)+'. Cobre '+N(r.coberturaPct,1)+'% do valor da carteira ('+r.n+' ativos).'+(fora.length?' Fora do cálculo: '+fora.join('; ')+'.':'')+' '+E(r.base)+' Perda provável: em 95% dos dias do período, a carteira de hoje teria perdido menos que isso. Não é garantia.</small>'+
  '<div data-pc-estresse-box>'+estresseHtml()+'</div>';
}
function estresseHtml(){
 if(estressando)return '<p class="pc-mut">Buscando os preços das crises…</p>';
 if(!estresse)return '<button type="button" class="pc-btn" data-pc-estresse="1">Testar crises reais</button><p class="pc-mut">Aplica à carteira de hoje a queda que cada ativo teve de verdade em 2008, no Joesley Day, na Covid e no estresse de juros do fim de 2024.</p>';
 if(estresse.erro)return '<p class="pc-mut">'+E(estresse.erro)+'</p><button type="button" class="pc-btn" data-pc-estresse="1">Tentar de novo</button>';
 return '<h4 class="pc-h4">Crises reais com a carteira de hoje</h4>'+estresse.cenarios.map(c=>'<div class="pc-crise"><span>'+E(c.nome)+'</span>'+(c.pct==null?'<b class="pc-mut">sem preço histórico dos seus ativos</b>':'<b class="'+(c.pct<0?'pc-neg':'pc-pos')+'">'+P(c.pct,1)+' ('+RS(c.valor)+')</b>')+'<small>'+(c.ibovPct!=null?'Ibovespa '+P(c.ibovPct,1)+' · ':'')+'cobre '+N(c.coberturaPct,0)+'% do valor'+(c.itens.length?' · pior: '+E(c.itens[0].tk)+' '+P(c.itens[0].pct,1):'')+'</small></div>').join('')+
  '<small class="pc-mut">Preços reais de fechamento (Yahoo Finance via Cloudflare). Só entram ativos que já tinham preço na época; os demais ficam de fora, sem estimativa. O valor em reais vale para a parte coberta.</small>';
}
async function calcularRisco(){
 const identidade=riscoKey();riscoIdentidade=identidade;
 if(!RC()){risco={erro:'O cálculo de risco ainda está carregando. Tente de novo em instantes.'};return}
 ctrl?.abort();ctrl=new AbortController();const sig=ctrl.signal;
 const r=await RC().calcular(pos(),{signal:sig});
 if(sig.aborted||identidade!==riscoKey())return;
 risco=r.erro&&!r.semSerie&&!r.curtas?{erro:r.erro}:r;
}
async function testarEstresse(){
 const identidade=riscoKey();
 ctrl?.abort();ctrl=new AbortController();const sig=ctrl.signal;
 const r=await RC().testarCrises(pos(),{signal:sig});
 if(sig.aborted||identidade!==riscoKey())return;
 estresse=r.cenarios.every(c=>c.pct==null)?{erro:'Não consegui os preços históricos agora. Tente de novo em instantes.'}:r;
}
function html(){
 const L=pos(),h=new Date().getHours();
 return '<header><h2>'+(h<10?'Abertura do dia':'Sua carteira hoje')+'</h2><span class="ui-badge">toque num ativo para a ficha</span></header>'+refs()+(w.DiarioCentralUI?.htmlPainel?.()||'')/* v1446: resumo executivo do cérebro central */+calor(L)+movers(L)+
  (L.length?'<h3 class="pc-h3">Risco da carteira</h3>'+concentracao(L)+'<div data-pc-risco-box>'+riscoHtml()+'</div>'+(w.DiarioCentralUI?.htmlPrecedentes?.(L.slice().sort((a,b)=>b.v-a.v).map(p=>p.tk).slice(0,10),{modulo:'carteira',titulo:'Já aconteceu antes? (sua carteira)',vazio:'Nenhum ativo da sua carteira foi investigado na Máquina do Tempo ainda.'})||''):'')+(w.DiarioCvmCarteira?.html?.(L)||'')+(w.DiarioTeses?.htmlInicio?.()||'')+(w.DiarioRadarEventos?.htmlInicio?.({excluir:L.map(p=>p.tk)})||'');/* v1308: comunicados da CVM · v1437: teses que pedem nova avaliação */
}
/* v1308: o Início é redesenhado sem evento (laço inicial do layout troca o conteúdo do .v4-panel); vigia só os filhos diretos do painel. */
const vigiados=new WeakSet();
function vigiar(alvo){if(vigiados.has(alvo))return;vigiados.add(alvo);new MutationObserver(()=>{if(typeof tab!=='undefined'&&tab==='home'&&alvo.isConnected&&!d.getElementById('pc868'))montar()}).observe(alvo,{childList:true})}
function montar(){
 try{if(typeof tab==='undefined'||tab!=='home')return;const alvo=d.querySelector('#app .v829-home .v829-split>.ui-main');if(!alvo)return;
  let el=d.getElementById('pc868');if(!el){el=d.createElement('section');el.id='pc868';el.className='ui-card pc868';alvo.insertBefore(el,alvo.firstChild?.nextSibling||null)}
  vigiar(alvo.closest('.v4-panel')||alvo);
  el.innerHTML=html();
 }catch{}
}
d.addEventListener('click',e=>{const b=e.target.closest?.('[data-pc-risco]');if(!b)return;e.preventDefault();if(calculando)return;calculando=true;risco=null;
 const box=()=>d.querySelector('[data-pc-risco-box]');if(box())box().innerHTML=riscoHtml();
 calcularRisco().catch(()=>{risco={erro:'Falha ao calcular agora.'}}).finally(()=>{calculando=false;if(box())box().innerHTML=riscoHtml()})});
d.addEventListener('click',e=>{const b=e.target.closest?.('[data-pc-estresse]');if(!b||!RC())return;e.preventDefault();if(estressando)return;estressando=true;estresse=null;
 const box=()=>d.querySelector('[data-pc-estresse-box]');if(box())box().innerHTML=estresseHtml();
 testarEstresse().catch(()=>{estresse={erro:'Falha ao buscar as crises agora.'}}).finally(()=>{estressando=false;if(box())box().innerHTML=estresseHtml()})});
const agenda=()=>{if(typeof tab!=='undefined'&&tab!=='home'&&ctrl){ctrl.abort();ctrl=null}setTimeout(montar,350);setTimeout(montar,1500)};
w.addEventListener('diario:render',agenda);d.addEventListener('diario:render',agenda);
// O Início é redesenhado pelo painel de sessão sem evento: recoloca se o cartão sumir (só observa a raiz do app).
let obsT=0;new MutationObserver(()=>{if(typeof tab!=='undefined'&&tab==='home'&&!d.getElementById('pc868')){clearTimeout(obsT);obsT=setTimeout(montar,200)}}).observe(d.getElementById('app')||d.body,{childList:true,subtree:false});
const css=d.createElement('style');css.textContent=`
.pc868{font-variant-numeric:tabular-nums}.pc868 header{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.pc868 h2{margin:0;font-size:16px}
.pc-h3{font-size:13px;margin:14px 0 6px;color:var(--ui-tx-2,#E2E8F0)}
.pc-refs{display:flex;flex-wrap:wrap;gap:6px 14px;margin:8px 0;font-size:13px;color:#64748B}.pc-refs b{color:var(--ui-tx-1,#fff)}.pc-refs i{font-style:normal}
.pc-heat{display:flex;flex-wrap:wrap;gap:3px;margin:8px 0}.pc868 .pc-tile{min-height:52px;padding:6px;border-radius:4px;border:0;color:#fff;text-align:left;display:flex;flex-direction:column;justify-content:space-between;min-width:0}.pc-tile b{font-size:13px;white-space:nowrap}.pc-tile span{font-size:12px}
.pc-mov{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:6px 0}.pc-mov small{color:#64748B}.pc-mov ul{list-style:none;margin:4px 0 0;padding:0}.pc868 .pc-mov button{width:100%;display:flex;justify-content:space-between;min-height:40px;background:transparent;border:0;border-bottom:1px solid #1E232E;color:inherit;padding:4px 0}
.pc-pos{color:#10B981}.pc-neg{color:#EF4444}.pc-mut{display:block;color:#64748B;font-size:12px;margin:6px 0}
.pc-bar{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto;gap:8px;align-items:center;font-size:13px;margin:4px 0}.pc-bar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pc-bar i{height:6px;background:#181C28;border-radius:3px;overflow:hidden}.pc-bar em{display:block;height:100%}.pc-bar b{text-align:right;min-width:52px}
.pc-set{margin-top:6px}.pc-kvs{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:8px 0}.pc-kvs span{display:block;color:#64748B;font-size:12px}.pc-kvs b{font-size:16px}.pc-kvs small{display:block;color:#64748B;font-size:11px}
.pc-h4{font-size:12px;margin:12px 0 4px;color:var(--ui-tx-2,#E2E8F0)}.pc-alertas{list-style:none;margin:8px 0;padding:0;font-size:13px}.pc-alertas li{padding:6px 8px;border-left:3px solid #64748B;margin:4px 0;background:#11141C}.pc-alertas .pc-al-alto{border-color:#EF4444}.pc-alertas .pc-al-medio{border-color:#F59E0B}
.pc-crise{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;font-size:13px;padding:6px 0;border-bottom:1px solid #1E232E}.pc-crise small{grid-column:1/-1;color:#64748B;font-size:11px}
.pc868 .pc-btn{min-height:44px;padding:8px 14px;border-radius:4px;border:1px solid #F59E0B;background:transparent;color:#F59E0B;margin-top:8px}`;
d.head.appendChild(css);
w.DiarioPainelCarteira=Object.freeze({montar,riscoConselho});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
;
/* === src/intelligence/estudos-contrato.js === */
/* v1491 — Estudos do Terminal em um formato só (Fase 3 do Projeto Master).
 * Os motores já existentes continuam calculando (sazonalidade, memória 1/5/30 pregões, estudos de evento,
 * volatilidade por hora, ciclos da Selic, surpresa de dado). Aqui o resultado ganha a mesma forma:
 *   {estudo, ativo, janela, amostra, media, mediana, frequencia, desvio, melhor, pior, confianca, calculadoEm, fonte}
 * e fica numa camada única que Terminal, Rádio, Bom Dia, Fechamento, Jornal e Revista consultam.
 * Regras: amostra sempre junto; abaixo de 5 casos não vira frase (omitir em vez de estimar);
 * frequência do passado não é probabilidade do futuro; correlação não é causa.
 * Só memória do aparelho (sem rede, sem KV, sem Supabase).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioEstudos) root.DiarioEstudos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1491;
  const AMOSTRA_MIN = 5;
  const AVISO = 'Frequência do passado não é probabilidade do futuro.';
  const ESTUDOS = Object.freeze({
    sazonalidade: 'Sazonalidade do mês',
    sazonalidade_eua: 'Sazonalidade dos EUA',
    memoria: 'Reação depois de acontecimentos parecidos',
    evento: 'Estudo de evento',
    copom: 'Dia de Copom',
    fed: 'Dia de Fed',
    payroll: 'Dia de Payroll',
    surpresa: 'Surpresa de dado econômico',
    vol_hora: 'Volatilidade por hora',
    ciclo_selic: 'Ciclos da Selic',
    correlacao: 'Correlação entre ativos',
    setup: 'Setup técnico',
  });

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const num = (x) => (x == null || x === '' || typeof x === 'boolean' ? null : fin(+x) ? +x : null);
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const iso = (x) => { const t = typeof x === 'number' ? x : Date.parse(x || ''); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
  const txt = (s, n = 160) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  /** Confiança pelo tamanho da amostra (e dispersão, quando houver). */
  function confianca(n, desvio = null, media = null) {
    if (!(n >= AMOSTRA_MIN)) return 'insuficiente';
    let c = n >= 20 ? 'alta' : n >= 10 ? 'media' : 'baixa';
    // Dispersão muito maior que o efeito médio derruba um degrau.
    if (fin(desvio) && fin(media) && Math.abs(media) > 0 && desvio / Math.abs(media) > 4) c = c === 'alta' ? 'media' : 'baixa';
    return c;
  }
  const ROT_CONF = { alta: 'confiança alta', media: 'confiança média', baixa: 'confiança baixa', insuficiente: 'amostra insuficiente' };

  function estatDe(valores) {
    const v = (valores || []).map(num).filter(fin);
    const n = v.length;
    if (!n) return { amostra: 0 };
    const o = [...v].sort((a, b) => a - b);
    const media = v.reduce((a, b) => a + b, 0) / n;
    const mediana = n % 2 ? o[(n - 1) / 2] : (o[n / 2 - 1] + o[n / 2]) / 2;
    const desvio = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - media) ** 2, 0) / (n - 1)) : null;
    return { amostra: n, media, mediana, desvio, frequencia: (v.filter((x) => x > 0).length / n) * 100, melhor: o[n - 1], pior: o[0] };
  }

  /** Normaliza um resultado. Devolve null se faltar o mínimo (estudo e amostra). */
  function resultado(o = {}) {
    const estudo = ESTUDOS[o.estudo] ? o.estudo : null;
    const amostra = Number.isInteger(o.amostra) && o.amostra >= 0 ? o.amostra : null;
    if (!estudo || amostra == null) return null;
    const media = num(o.media), desvio = num(o.desvio);
    const out = {
      estudo,
      nome: txt(o.nome || ESTUDOS[estudo], 80),
      ativo: txt(o.ativo || '', 20).toUpperCase() || null,
      janela: o.janela == null ? null : txt(o.janela, 40),
      unidade: ['pontos', 'variacao_abs', 'pb'].includes(o.unidade) ? o.unidade : 'pct',
      amostra,
      media: r2(media),
      mediana: r2(num(o.mediana)),
      frequencia: r2(num(o.frequencia)),
      desvio: r2(desvio),
      melhor: r2(num(o.melhor)),
      pior: r2(num(o.pior)),
      periodo: o.periodo ? txt(o.periodo, 40) : null,
      confianca: confianca(amostra, desvio, media),
      calculadoEm: iso(o.calculadoEm) || new Date().toISOString(),
      fonte: txt(o.fonte || 'Terminal', 120),
      natureza: 'evidencia_historica',
      aviso: AVISO,
    };
    if (o.extra && typeof o.extra === 'object') out.extra = JSON.parse(JSON.stringify(o.extra));
    out.id = [estudo, out.ativo || '-', out.janela || '-'].join('|');
    return Object.freeze(out);
  }

  /* ---------- Adaptadores dos motores que já existem ---------- */
  /** DiarioSazonalidadeMotor.estat → {n, media, mediana, dp, pctPos, melhor:{v}, pior:{v}} */
  const deSazonalidade = (e, meta = {}) => e && resultado({ estudo: meta.eua ? 'sazonalidade_eua' : 'sazonalidade', ...meta, amostra: e.n | 0, media: e.media, mediana: e.mediana, desvio: e.dp, frequencia: e.pctPos, melhor: e.melhor?.v, pior: e.pior?.v });
  /** Mercados americanos (para separar sazonalidade Brasil × EUA). */
  const EUA = new Set(['SPX', 'US10Y', 'DXY', 'VIX', 'NDX', 'DJI', 'SP500']);
  /** DiarioSazonalidade (contexto do motor da aba Sazonalidade): mês alvo, janela, unidade ('%' em fração ou 'pb'). */
  function deContextoSazonal(c, meta = {}) {
    if (!c || !c.mes) return null;
    const pb = c.unidade === 'pb', k = pb ? 1 : 100, m = c.mes, mul = (x) => (fin(x) ? x * k : null);
    return resultado({
      estudo: EUA.has(String(c.tk || '').toUpperCase()) ? 'sazonalidade_eua' : 'sazonalidade', ativo: c.tk, janela: m.nome, unidade: pb ? 'pb' : 'pct',
      amostra: m.n | 0, media: mul(m.media), mediana: mul(m.mediana), frequencia: m.pctAlta, melhor: mul(m.melhor?.v), pior: mul(m.pior?.v),
      periodo: c.janela?.de && c.janela?.ate ? String(c.janela.de).slice(0, 4) + ' a ' + String(c.janela.ate).slice(0, 4) : null,
      calculadoEm: c.atualizadoEm, fonte: (c.fonte || 'Yahoo Finance') + ' · ' + (c.serie || 'preço'), ...meta,
    });
  }
  /** DiarioHistoricoMotor.estatistica → {n, janela, mediana, pctPositivos, pior, melhor} */
  const deMemoria = (e, meta = {}) => e && resultado({ estudo: 'memoria', ...meta, janela: meta.janela || (e.janela ? e.janela + ' pregões' : null), amostra: e.n | 0, media: e.media, mediana: e.mediana, frequencia: e.pctPositivos, melhor: e.melhor, pior: e.pior });
  /** DiarioEvidenciasEngine horizonte → {amostra, retornoMedioPct, retornoMedianoPct, positivosPct, dispersaoPct} */
  const deEvidencias = (h, meta = {}) => h && resultado({ estudo: 'setup', ...meta, amostra: h.amostra | 0, media: h.retornoMedioPct, mediana: h.retornoMedianoPct, frequencia: h.positivosPct, desvio: h.dispersaoPct });
  /** dado-saiu → {amostra, sobe, mediana} (sobe = casos em alta) */
  const deSurpresa = (d, meta = {}) => d && resultado({ estudo: 'surpresa', ...meta, amostra: d.amostra | 0, mediana: d.mediana, frequencia: d.amostra ? (d.sobe / d.amostra) * 100 : null });
  /** DiarioBibliotecaHist.volHora → um resultado por hora (variação absoluta, sem sinal) */
  function deVolHora(r, meta = {}) {
    if (!r || !Array.isArray(r.horas)) return [];
    return r.horas.map((h) => resultado({ estudo: 'vol_hora', ativo: r.tk, janela: String(h.h).padStart(2, '0') + 'h', unidade: 'variacao_abs', amostra: h.n | 0, media: h.media, mediana: h.mediana, periodo: r.de && r.ate ? r.de + ' a ' + r.ate : null, ...meta })).filter(Boolean);
  }
  /** DiarioBibliotecaHist.ciclosSelic → resumo por direção (alta/queda), retorno do Ibovespa no ciclo */
  function deCiclosSelic(ciclos, meta = {}) {
    const out = [];
    for (const dir of ['alta', 'queda']) {
      const fech = (ciclos || []).filter((c) => c && c.dir === dir && !c.emCurso && fin(c.ibov));
      const e = estatDe(fech.map((c) => c.ibov));
      const r = resultado({ estudo: 'ciclo_selic', ativo: 'IBOV', janela: 'ciclo de ' + dir, ...e, amostra: e.amostra, periodo: fech.length ? fech[0].ini.slice(0, 4) + ' a ' + String(fech[fech.length - 1].fimPer || '').slice(0, 4) : null, ...meta });
      if (r) out.push(r);
    }
    return out;
  }
  /** Estudo de evento (Copom, Fed, Payroll…) a partir dos retornos de cada ocorrência. */
  const deEvento = (estudo, valores, meta = {}) => resultado({ estudo: ESTUDOS[estudo] ? estudo : 'evento', ...estatDe(valores), ...meta });

  /* ---------- Camada única de consulta ---------- */
  const MAX = 400;
  const reg = new Map();
  /** Guarda (ou troca) um resultado. Aceita um resultado ou uma lista. Devolve quantos entraram. */
  function publicar(r) {
    const L = (Array.isArray(r) ? r : [r]).filter((x) => x && x.estudo && Number.isInteger(x.amostra));
    for (const x of L) {
      reg.delete(x.id);
      reg.set(x.id, Object.isFrozen(x) ? x : resultado(x));
    }
    while (reg.size > MAX) reg.delete(reg.keys().next().value);
    if (L.length) { try { w.DiarioInteligencia?.publicar?.('estudos', { n: L.length }); } catch {} }
    return L.length;
  }
  /** Consulta. filtro: {estudo, ativo, janela, minConfianca:'baixa'|'media'|'alta', maxIdadeMs}. */
  function consultar(f = {}, agora = Date.now()) {
    const ord = { insuficiente: 0, baixa: 1, media: 2, alta: 3 };
    const min = ord[f.minConfianca] ?? 0;
    return [...reg.values()].filter((r) =>
      (!f.estudo || r.estudo === f.estudo) &&
      (!f.ativo || r.ativo === String(f.ativo).toUpperCase()) &&
      (!f.janela || r.janela === f.janela) &&
      ord[r.confianca] >= min &&
      (!f.maxIdadeMs || agora - Date.parse(r.calculadoEm) <= f.maxIdadeMs)).reverse();
  }

  /* ---------- Frase padrão para os produtos ---------- */
  const fmt = (x, u) => {
    if (!fin(x)) return '—';
    const s = (Math.abs(x) >= 100 ? Math.round(x) : x.toFixed(2)).toString().replace('.', ',');
    if (u === 'pontos') return (x > 0 ? '+' : '') + s + ' pontos';
    if (u === 'variacao_abs') return s + '%';
    if (u === 'pb') return (x > 0 ? '+' : '') + Math.round(x) + ' pb';
    return (x > 0 ? '+' : '') + s + '%';
  };
  const dataBR = (s) => { const d = String(s || '').slice(0, 10); return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };
  /**
   * Frase curta com amostra, mediana, média, frequência, confiança e data. Abaixo da amostra mínima devolve null:
   * o produto omite em vez de estimar.
   */
  function texto(r, o = {}) {
    if (!r || r.confianca === 'insuficiente') return null;
    const sujeito = (r.ativo ? r.ativo + ', ' : '') + r.nome.toLowerCase() + (r.janela ? ' (' + r.janela + ')' : '');
    const partes = [];
    if (fin(r.mediana)) partes.push('mediana de ' + fmt(r.mediana, r.unidade));
    if (fin(r.media)) partes.push('média de ' + fmt(r.media, r.unidade));
    if (fin(r.frequencia) && r.unidade !== 'variacao_abs') partes.push('alta em ' + Math.round(r.frequencia) + '% dos casos');
    if (!partes.length) return null;
    let s = sujeito.charAt(0).toUpperCase() + sujeito.slice(1) + ': ' + partes.join(', ') + ', em ' + r.amostra + ' casos' + (r.periodo ? ' de ' + r.periodo : '') + ' (' + ROT_CONF[r.confianca] + '; calculado em ' + dataBR(r.calculadoEm) + ').';
    if (o.aviso !== false) s += ' ' + AVISO;
    return s;
  }

  return Object.freeze({
    versao: VERSAO, AMOSTRA_MIN, AVISO, ESTUDOS,
    confianca, estatDe, resultado,
    deSazonalidade, deContextoSazonal, deMemoria, deEvidencias, deSurpresa, deVolHora, deCiclosSelic, deEvento,
    publicar, consultar, texto,
    _limpar: () => reg.clear(),
  });
});
;
/* === src/intelligence/relacoes.js === */
/* v1491 — Relações entre itens (Fase 3 do Projeto Master): ativo, empresa, setor, conceito, acontecimento, livro, indicador.
 * Não substitui nenhum motor: junta as ligações que o app já calcula em lugares diferentes
 *   - mesma empresa em vários códigos (DiarioCentralAtivos)
 *   - correlação medida entre ativos da carteira e beta com fatores (DiarioRiscoCarteira)
 *   - conceitos ligados entre si (DiarioHistoricoConceitos.RELACOES)
 *   - quem a mudança de juros/dólar afeta (central-modulos, via registrar)
 *   - livro → conceito → acontecimento → ativo (DiarioHistoricoMotor.ligacoes, via registrar)
 * e guarda tudo num formato só, com a NATUREZA de cada ligação para não confundir correlação com causa.
 * Guarda só no aparelho, separado por usuário (sem rede, sem KV, sem Supabase).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioRelacoes) root.DiarioRelacoes = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1491;
  const MAX = 500;
  const NATUREZAS = Object.freeze({
    identidade: 'mesmo item',
    causal: 'efeito direto conhecido',
    correlacao_medida: 'andam juntos (medido), sem indicar causa',
    evidencia_historica: 'aconteceu junto no passado',
    citacao: 'princípio do livro',
    hipotese: 'hipótese, não medida',
  });
  const TIPOS = new Set(['ativo', 'empresa', 'setor', 'conceito', 'evento', 'livro', 'indicador', 'fator', 'carteira']);
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const txt = (s, n = 160) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  function dono() {
    try { return (typeof w.syncOwner === 'function' && w.syncOwner()) || w.SESS?.uid || 'local'; } catch { return 'local'; }
  }
  const chaveLS = (u) => 'relacoes-v1491:' + (u || dono());
  const mem = new Map(); // dono → Map(chave → relação)

  /** Nó: "tipo:id" (ex.: ativo:PETR4, conceito:juros, fator:dolar). Aceita {tipo,id} ou texto. */
  function no(x) {
    if (!x) return null;
    if (typeof x === 'string') {
      const [t, ...r] = x.split(':');
      if (r.length && TIPOS.has(t)) return t + ':' + txt(r.join(':'), 80);
      return 'ativo:' + txt(x, 20).toUpperCase();
    }
    const t = TIPOS.has(x.tipo) ? x.tipo : null;
    const id = txt(x.id, 80);
    if (!t || !id) return null;
    return t + ':' + (t === 'ativo' ? id.toUpperCase() : id);
  }
  const rotulo = (n) => { const i = String(n).indexOf(':'); return i < 0 ? n : n.slice(i + 1); };

  function carregar(u = dono()) {
    if (mem.has(u)) return mem.get(u);
    const m = new Map();
    try {
      const L = JSON.parse(w.localStorage?.getItem(chaveLS(u)) || '[]');
      if (Array.isArray(L)) for (const r of L) if (r && r.k) m.set(r.k, r);
    } catch {}
    mem.set(u, m);
    return m;
  }
  const pendentes = new Map(); // dono → timer
  function gravar(u) { pendentes.delete(u); try { w.localStorage?.setItem(chaveLS(u), JSON.stringify([...carregar(u).values()])); } catch {} }
  function salvar(u = dono()) {
    // agrupa as gravações (no máximo uma a cada 2 s por usuário), para não escrever no aparelho a cada ligação
    if (pendentes.has(u)) return;
    if (typeof setTimeout === 'function' && !salvar.sincrono) pendentes.set(u, setTimeout(() => gravar(u), 2000)); else gravar(u);
  }

  /**
   * Registra (ou atualiza) uma ligação. {a, b, natureza, porque, forca, n, fonte, em, tipo}
   * - correlacao_medida exige força (−1..1) e amostra n; sem isso vira hipótese.
   * - a ordem a/b não importa (a ligação é a mesma), exceto em "causal" (a afeta b).
   */
  function registrar(o = {}, opts = {}) {
    const a = no(o.a), b = no(o.b);
    if (!a || !b || a === b) return null;
    let nat = NATUREZAS[o.natureza] ? o.natureza : 'hipotese';
    const forca = fin(o.forca) ? Math.max(-1, Math.min(1, Math.round(o.forca * 100) / 100)) : null;
    const n = Number.isInteger(o.n) && o.n > 0 ? o.n : null;
    if (nat === 'correlacao_medida' && (forca == null || n == null)) nat = 'hipotese';
    const [x, y] = nat === 'causal' ? [a, b] : [a, b].sort();
    const k = x + '|' + y + '|' + nat;
    const u = opts.dono || dono(), m = carregar(u);
    const r = {
      k, a: x, b: y, natureza: nat, porque: txt(o.porque, 200), forca, n,
      fonte: txt(o.fonte || 'app', 100), em: fin(o.em) ? o.em : Date.parse(o.em || '') || Date.now(),
    };
    m.delete(k);
    m.set(k, r);
    while (m.size > MAX) m.delete(m.keys().next().value);
    salvar(u);
    return r;
  }

  /** Ligações vindas do que o app já calculou (só lê; nada de rede). */
  function coletar(o = {}) {
    let n = 0;
    const reg = (x) => { if (registrar(x, o)) n++; };
    // correlação medida e beta da carteira
    try {
      const R = o.risco !== undefined ? o.risco : w.DiarioRiscoCarteira?.ultimo?.();
      const dias = R?.n || R?.dias || null;
      for (const [a, b, c] of R?.pares || []) reg({ a, b, natureza: 'correlacao_medida', forca: c, n: Number.isInteger(dias) ? dias : null, fonte: 'Risco da carteira (retornos diários)', em: R?.em || R?.calculadoEm });
      for (const s of R?.sens || []) if (fin(s.beta) && !s.fraca && Number.isInteger(s.n)) reg({ a: 'carteira:minha', b: 'fator:' + s.id, natureza: 'correlacao_medida', forca: fin(s.r2) ? Math.sign(s.beta) * Math.sqrt(s.r2) : null, n: s.n, porque: 'beta ' + s.beta + ' com ' + s.nome, fonte: 'Risco da carteira (beta por fator)' });
    } catch {}
    // mesma empresa em vários códigos
    try {
      const CA = w.DiarioCentralAtivos;
      for (const tk of o.tickers || []) {
        const L = CA?.tickersDe?.(tk) || [];
        for (const i of L) if (i?.tk && i.tk !== String(tk).toUpperCase()) reg({ a: tk, b: i.tk, natureza: 'identidade', porque: 'mesma empresa', fonte: 'Cadastro de ativos do app' });
      }
    } catch {}
    // conceitos ligados entre si (texto curado no app)
    try {
      const HC = w.DiarioHistoricoConceitos;
      if (o.conceitos !== false) for (const [a, b, porque] of HC?.RELACOES || []) reg({ a: 'conceito:' + a, b: 'conceito:' + b, natureza: 'causal', porque, fonte: 'Conceitos do Histórico do app' });
    } catch {}
    return n;
  }

  /** Ligações de um resultado do Histórico (livro → conceito → acontecimento → ativo). */
  function deLigacoes(lig = []) {
    let n = 0;
    for (const l of lig || []) {
      const ev = l?.evento?.id ? 'evento:' + l.evento.id : null;
      if (!ev) continue;
      if (l.obra_id || l.obra) if (registrar({ a: 'livro:' + (l.obra_id || l.obra), b: ev, natureza: 'citacao', porque: l.porque || 'o livro explica o princípio; não previu o acontecimento', fonte: l.obra || 'livro' })) n++;
      for (const tk of l.ativos || []) if (registrar({ a: ev, b: tk, natureza: 'evidencia_historica', porque: l.resultado || 'ativo afetado no acontecimento', fonte: (l.evento.fontes || [])[0] || 'Catálogo de acontecimentos' , em: l.evento.data })) n++;
      for (const c of l.conceitos || []) if (registrar({ a: 'conceito:' + c, b: ev, natureza: 'evidencia_historica', porque: 'conceito presente no acontecimento', fonte: 'Histórico do app' })) n++;
    }
    return n;
  }

  /** Quem a mudança macro afeta (afetadosMacro). natureza: causal / correlacao / hipotese. */
  function deMacro(mud, afetados = [], meta = {}) {
    let n = 0;
    for (const x of afetados || []) {
      const nat = x.natureza === 'correlacao' ? 'hipotese' /* beta sem amostra aqui */ : x.natureza;
      const b = x.tk ? x.tk : 'carteira:minha';
      if (registrar({ a: 'fator:' + (mud?.fator || mud?.k || 'macro'), b, natureza: nat, porque: x.texto, fonte: meta.fonte || 'Leitura macro do app', em: mud?.data })) n++;
    }
    return n;
  }

  /** Todas as ligações de um nó, mais fortes e mais recentes primeiro. */
  function de(x, o = {}) {
    const k = no(x);
    if (!k) return [];
    const ord = { identidade: 6, causal: 5, correlacao_medida: 4, evidencia_historica: 3, citacao: 2, hipotese: 1 };
    return [...carregar(o.dono).values()].filter((r) => r.a === k || r.b === k)
      .filter((r) => !o.natureza || r.natureza === o.natureza)
      .sort((p, q) => ord[q.natureza] - ord[p.natureza] || Math.abs(q.forca || 0) - Math.abs(p.forca || 0) || q.em - p.em)
      .slice(0, o.limite || 30)
      .map((r) => ({ ...r, outro: r.a === k ? r.b : r.a }));
  }

  /** Grafo de vizinhança (até 2 saltos). {nos:[{id,rotulo,tipo,nivel}], arestas:[{a,b,natureza,forca}]} */
  function grafo(x, o = {}) {
    const c = no(x);
    if (!c) return { nos: [], arestas: [] };
    const nos = new Map([[c, 0]]), arestas = new Map();
    const fila = [c], saltos = o.saltos || 1, lim = o.limite || 14;
    while (fila.length) {
      const atual = fila.shift(), nv = nos.get(atual);
      if (nv >= saltos) continue;
      for (const r of de(atual, { dono: o.dono, limite: lim })) {
        if (nos.size >= lim && !nos.has(r.outro)) continue;
        if (!nos.has(r.outro)) { nos.set(r.outro, nv + 1); fila.push(r.outro); }
        arestas.set(r.k, { a: r.a, b: r.b, natureza: r.natureza, forca: r.forca, n: r.n, porque: r.porque });
      }
    }
    return {
      centro: c,
      nos: [...nos].map(([id, nivel]) => ({ id, rotulo: rotulo(id), tipo: id.split(':')[0], nivel })),
      arestas: [...arestas.values()],
    };
  }

  /** Frase de uma ligação, sem transformar correlação em causa. */
  function texto(r) {
    if (!r) return '';
    const a = rotulo(r.a), b = rotulo(r.b);
    if (r.natureza === 'correlacao_medida') return `${a} e ${b} andam juntos (correlação ${String(r.forca).replace('.', ',')} em ${r.n} pregões), sem indicar causa.`;
    if (r.natureza === 'causal') return `${a} afeta ${b}${r.porque ? ': ' + r.porque : ''}.`;
    if (r.natureza === 'identidade') return `${a} e ${b} são a mesma empresa.`;
    if (r.natureza === 'evidencia_historica') return `${a} e ${b} aconteceram juntos no passado${r.porque ? ' (' + r.porque + ')' : ''}. Não é previsão.`;
    if (r.natureza === 'citacao') return `${a} explica o princípio por trás de ${b}; o livro não previu o acontecimento.`;
    return `${a} e ${b}: hipótese, não medida${r.porque ? ' (' + r.porque + ')' : ''}.`;
  }

  /* ---------- Desenho do grafo (SVG simples, sem biblioteca) ---------- */
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const COR = { identidade: '#7c8aa0', causal: '#2f8f5b', correlacao_medida: '#3b6fd4', evidencia_historica: '#b07a1f', citacao: '#8a5cc2', hipotese: '#9aa3ad' };
  function svg(x, o = {}) {
    const g = grafo(x, o);
    if (g.arestas.length === 0) return '';
    const W = o.largura || 340, H = o.altura || 260, cx = W / 2, cy = H / 2;
    const pos = new Map();
    const n1 = g.nos.filter((n) => n.nivel === 1), n2 = g.nos.filter((n) => n.nivel >= 2);
    pos.set(g.centro, [cx, cy]);
    n1.forEach((n, i) => { const t = (2 * Math.PI * i) / Math.max(1, n1.length) - Math.PI / 2; pos.set(n.id, [cx + Math.cos(t) * W * 0.32, cy + Math.sin(t) * H * 0.34]); });
    n2.forEach((n, i) => { const t = (2 * Math.PI * i) / Math.max(1, n2.length); pos.set(n.id, [cx + Math.cos(t) * W * 0.46, cy + Math.sin(t) * H * 0.46]); });
    const linhas = g.arestas.map((e) => {
      const [x1, y1] = pos.get(e.a) || [cx, cy], [x2, y2] = pos.get(e.b) || [cx, cy];
      const tr = e.natureza === 'hipotese' ? ' stroke-dasharray="4 3"' : '';
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${COR[e.natureza]}" stroke-width="${e.forca != null ? 1 + Math.abs(e.forca) * 2 : 1.5}"${tr}><title>${esc(texto(e))}</title></line>`;
    }).join('');
    const pontos = g.nos.map((n) => {
      const [px, py] = pos.get(n.id) || [cx, cy];
      const r = n.nivel === 0 ? 7 : 5, lab = esc(n.rotulo.length > 14 ? n.rotulo.slice(0, 13) + '…' : n.rotulo);
      return `<g><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r}" fill="currentColor"/><text x="${px.toFixed(1)}" y="${(py - r - 3).toFixed(1)}" font-size="10" text-anchor="middle" fill="currentColor">${lab}</text></g>`;
    }).join('');
    const leg = [...new Set(g.arestas.map((e) => e.natureza))].map((k) => `<span style="color:${COR[k]}">━</span> ${esc(NATUREZAS[k])}`).join(' · ');
    return `<figure class="rel-grafo" style="margin:0;max-width:100%"><svg viewBox="0 0 ${W} ${H}" width="100%" style="color:inherit" role="img" aria-label="Ligações de ${esc(rotulo(g.centro))}">${linhas}${pontos}</svg><figcaption style="font-size:11px;opacity:.8">${leg}</figcaption></figure>`;
  }

  return Object.freeze({
    VERSAO, NATUREZAS, MAX, no, registrar, coletar, deLigacoes, deMacro, de, grafo, texto, svg,
    _limpar: (u) => { mem.delete(u || dono()); try { w.localStorage?.removeItem(chaveLS(u)); } catch {} },
    _salvarAgora: (u = dono()) => { const t = pendentes.get(u); t && clearTimeout(t); gravar(u); },
    _sincrono: (v) => { salvar.sincrono = !!v; },
  });
});
;
/* === src/intelligence/central-ativos.js === */
/* v1446 — Cérebro central, fase 2: identidade única por empresa/ativo.
 * Uma empresa = um id. Liga ON/PN/units, ADR (mapa oficial do motor de evidências), BDR (ligação inferida, marcada assim),
 * posições, teses, eventos e o preço justo oficial. Não cria cadastro paralelo: só lê o que os módulos já têm.
 * Zero rede, zero Supabase. Registro de tickers vistos fica no aparelho, por dono, com teto. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralAtivos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const MAX_REG = 600;
  const CLASSES_B3 = { 3: 'ON', 4: 'PN', 5: 'PNA', 6: 'PNB', 7: 'PNC', 8: 'PND', 11: 'Unit ou fundo' };
  const BDR = new Set([32, 33, 34, 35, 39]);
  const CRIPTO = /^(BTC|ETH|SOL|XRP|ADA|BNB|DOGE|LTC|DOT|AVAX|LINK|MATIC|TRX|USDT|USDC)(USDT|USD|BRL)?$/;

  const norm = (tk) => String(tk == null ? '' : tk).trim().toUpperCase().replace(/\.SA$/, '').replace(/\s+/g, '');
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = () => 'central-ativos-v1446:' + dono();
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };

  function paresAdr(o) {
    const m = o?.adr || w.DiarioEvidenciasEngine?.PARES_ADR || {};
    const br = {}, us = {};
    for (const [k, v] of Object.entries(m)) { const a = norm(v?.adr || v); if (!a) continue; br[norm(k)] = a; (us[a] = us[a] || []).push(norm(k)); }
    return { br, us };
  }

  /* Classifica um ticker e devolve o id da empresa. ligacao: oficial (raiz B3), mapa (ADR conhecido), inferida (BDR pela raiz). */
  function identificar(tk, o = {}) {
    const t = norm(tk);
    if (!t) return null;
    const { br, us } = paresAdr(o);
    if (/^\^/.test(t) || /=X$|=F$/.test(t)) return { tk: t, id: 'IDX:' + t, tipo: 'indice', classe: 'Índice ou macro', ligacao: 'oficial', mercado: 'GLOBAL' };
    const c = CRIPTO.exec(t);
    if (c) return { tk: t, id: 'CR:' + c[1], tipo: 'cripto', classe: 'Cripto', ligacao: 'oficial', mercado: 'CR' };
    const b3 = /^([A-Z][A-Z0-9]{3})(\d{1,2})F?$/.exec(t);
    if (b3) {
      const raiz = b3[1], n = +b3[2];
      if (BDR.has(n)) return { tk: t, id: 'BDR:' + raiz, tipo: 'bdr', classe: 'BDR', ligacao: 'inferida', mercado: 'BR', raiz, eua: raiz };
      return { tk: t, id: 'BR:' + raiz, tipo: 'acao_br', classe: CLASSES_B3[n] || 'Classe ' + n, ligacao: 'oficial', mercado: 'BR', raiz, adr: br[t] || null };
    }
    if (us[t]) {
      const raiz = us[t][0].replace(/\d+$/, '');
      return { tk: t, id: 'BR:' + raiz, tipo: 'adr', classe: 'ADR', ligacao: 'mapa', mercado: 'US', raiz, origem: us[t].slice() };
    }
    if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(t)) return { tk: t, id: 'US:' + t, tipo: 'acao_us', classe: 'Ação EUA', ligacao: 'oficial', mercado: 'US' };
    return { tk: t, id: 'OUT:' + t, tipo: 'outro', classe: 'Não classificado', ligacao: 'oficial', mercado: '?' };
  }
  const idDe = (tk, o) => identificar(tk, o)?.id || null;

  /* ---------- registro de tickers vistos (sem duplicar: chave = ticker) ---------- */
  function lerReg() { try { const v = JSON.parse(ls()?.getItem(LS()) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
  function gravarReg(r) {
    try {
      const ks = Object.keys(r);
      if (ks.length > MAX_REG) ks.sort((a, b) => (r[a].visto || 0) - (r[b].visto || 0)).slice(0, ks.length - MAX_REG).forEach((k) => delete r[k]);
      ls()?.setItem(LS(), JSON.stringify(r));
    } catch {}
  }
  function registrar(tk, extra = {}, o = {}) {
    const i = identificar(tk, o);
    if (!i) return null;
    const r = lerReg(), at = r[i.tk] || {};
    r[i.tk] = { id: i.id, nome: extra.nome || at.nome || null, setor: extra.setor || at.setor || null, visto: o.agora || Date.now() };
    gravarReg(r);
    return i;
  }

  /* Tickers conhecidos da mesma empresa: registro + posições + teses + mapa ADR. */
  function tickersDe(idOuTk, o = {}) {
    const id = String(idOuTk || '').includes(':') ? idOuTk : idDe(idOuTk, o);
    if (!id) return [];
    const set = new Map();
    const add = (tk) => { const i = identificar(tk, o); if (i && i.id === id && !set.has(i.tk)) set.set(i.tk, i); };
    if (!String(idOuTk).includes(':')) add(idOuTk);
    for (const [tk, v] of Object.entries(lerReg())) if (v.id === id) add(tk);
    for (const p of posicoes(o)) add(p.tk);
    for (const t of teses(o)) add(t.tk);
    const { br, us } = paresAdr(o);
    for (const [b, a] of Object.entries(br)) { if (idDe(b, o) === id) { add(b); add(a); } }
    void us;
    return [...set.values()].sort((a, b) => a.tk.localeCompare(b.tk));
  }

  /* ---------- ligações com os módulos existentes (somente leitura) ---------- */
  function posicoes(o = {}) {
    if (Array.isArray(o.pos)) return o.pos;
    try { return (typeof w.pfCalc === 'function' ? w.pfCalc().pos || [] : []).filter((p) => p && p.tk && +p.q > 0); } catch { return []; }
  }
  function teses(o = {}) {
    if (Array.isArray(o.teses)) return o.teses;
    try { const T = w.DiarioTeses; const m = typeof S !== 'undefined' ? S?.cart?.teses : null; return T?.listar ? T.listar(m) : []; } catch { return []; }
  }

  /* Perfil único da empresa: o que cada módulo já sabe, sem recalcular nada. */
  function perfil(tk, o = {}) {
    const i = identificar(tk, o);
    if (!i) return null;
    const tks = tickersDe(i.tk, o);
    const ids = new Set(tks.map((x) => x.tk));
    const pos = posicoes(o).filter((p) => ids.has(norm(p.tk))).map((p) => ({ tk: norm(p.tk), q: +p.q || 0, pm: Number.isFinite(+p.pm) ? +p.pm : null, v: +p.v || 0, peso: Number.isFinite(+p.peso) ? +p.peso : null }));
    const ts = teses(o).filter((t) => ids.has(norm(t.tk))).map((t) => ({ id: t.id, tk: norm(t.tk), status: t.status || 'ativa', revisada: t.revisada || null }));
    const reg = lerReg()[i.tk] || {};
    return { id: i.id, tk: i.tk, tipo: i.tipo, classe: i.classe, mercado: i.mercado, ligacao: i.ligacao, nome: reg.nome || null, setor: reg.setor || null, tickers: tks.map((x) => ({ tk: x.tk, classe: x.classe, ligacao: x.ligacao })), posicoes: pos, teses: ts };
  }

  /* Detecta registros que deveriam ser a mesma empresa (auditoria de duplicidade). */
  function duplicados(lista, o = {}) {
    const g = new Map();
    for (const tk of lista || []) { const i = identificar(tk, o); if (!i) continue; if (!g.has(i.id)) g.set(i.id, new Set()); g.get(i.id).add(i.tk); }
    return [...g.entries()].filter(([, s]) => s.size > 1).map(([id, s]) => ({ id, tickers: [...s].sort() }));
  }

  return Object.freeze({ VERSAO, norm, identificar, idDe, registrar, tickersDe, perfil, duplicados, posicoes, teses, _lerReg: lerReg });
});
;
/* === src/intelligence/central-conhecimento.js === */
/* v1446 — Cérebro central, fase 3: base de conhecimento compartilhada por empresa.
 * Linha do tempo versionada. Cada item guarda fonte, datas (publicação, coleta, atualização), tipo, natureza
 * (dado real, estimativa, projeção ou interpretação de IA), confiabilidade e validação.
 * Nada é apagado ao atualizar: a versão anterior vai para o histórico do item. No aparelho, por dono, com teto. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralConhecimento = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  const TIPOS = ['analise', 'preco_justo', 'indicador', 'conselho', 'aurea', 'tese', 'evento', 'alerta', 'risco', 'cenario', 'decisao', 'resultado', 'macro'];
  const NATUREZA = { dado_real: 'Dado real', estimativa: 'Estimativa', projecao: 'Projeção', interpretacao_ia: 'Interpretação de IA' };
  const VALIDACAO = { verificado: 'Verificado na fonte oficial', corroborado: 'Confirmado por duas fontes', fonte_unica: 'Fonte única, não confirmado', contraditorio: 'Fontes se contradizem', hipotese: 'Hipótese', nao_verificado: 'Não verificado' };
  const CONF = ['alta', 'media', 'baixa'];
  const LIM = { porEmpresa: 120, empresas: 80, historico: 10, resumo: 500 };
  const MODULOS_IA = new Set(['aurea_ia', 'conselho', 'ia']);

  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = () => 'central-conhecimento-v1446:' + dono();
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const A = () => w.DiarioCentralAtivos || (typeof require === 'function' ? require('./central-ativos.js') : null);
  /* FNV-1a 32 bits: chave estável e barata (não é segurança). */
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
  const iso = (x) => { const t = typeof x === 'number' ? x : Date.parse(x || ''); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
  const txt = (s, n = LIM.resumo) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  let cache = null, cacheDono = null;
  function ler() {
    if (cache && cacheDono === dono()) return cache;
    try { const v = JSON.parse(ls()?.getItem(LS()) || '{}'); cache = v && typeof v === 'object' ? v : {}; } catch { cache = {}; }
    cacheDono = dono();
    return cache;
  }
  function gravar() {
    const b = ler(), ks = Object.keys(b);
    if (ks.length > LIM.empresas) {
      const ult = (k) => Math.max(0, ...b[k].map((i) => Date.parse(i.atualizadoEm) || 0));
      ks.sort((x, y) => ult(x) - ult(y)).slice(0, ks.length - LIM.empresas).forEach((k) => delete b[k]);
    }
    try { ls()?.setItem(LS(), JSON.stringify(b)); return true; } catch { return false; }
  }

  /* Valida e normaliza um item. Devolve {erro} quando faltar o mínimo para rastrear a conclusão. */
  function normalizar(it, agora) {
    if (!it || typeof it !== 'object') return { erro: 'item vazio' };
    const tipo = TIPOS.includes(it.tipo) ? it.tipo : null;
    if (!tipo) return { erro: 'tipo inválido' };
    const id = it.empresa || A()?.idDe(it.tk);
    if (!id) return { erro: 'ativo sem identificação' };
    if (!txt(it.fonte, 160)) return { erro: 'sem fonte' };
    let natureza = NATUREZA[it.natureza] ? it.natureza : null;
    if (!natureza) return { erro: 'natureza não informada' };
    if ((it.ia || MODULOS_IA.has(it.modulo)) && natureza !== 'interpretacao_ia') natureza = 'interpretacao_ia';
    const validacao = VALIDACAO[it.validacao] ? it.validacao : 'nao_verificado';
    const conf = CONF.includes(it.confiabilidade) ? it.confiabilidade : (validacao === 'verificado' ? 'alta' : validacao === 'corroborado' ? 'media' : 'baixa');
    const coletadoEm = iso(it.coletadoEm) || iso(agora);
    const publicadoEm = iso(it.publicadoEm);
    const titulo = txt(it.titulo, 160), resumo = txt(it.resumo);
    const valor = it.valor && typeof it.valor === 'object' ? JSON.parse(JSON.stringify(it.valor)) : (it.valor == null ? null : it.valor);
    const chave = String(it.chave || hash([it.modulo || '', tipo, id, publicadoEm || '', titulo].join('|')));
    return { chave, empresa: id, tk: A()?.norm(it.tk) || null, tipo, modulo: txt(it.modulo || 'manual', 30), titulo, resumo, valor, natureza, validacao, confiabilidade: conf, fonte: txt(it.fonte, 160), link: /^https:\/\//.test(it.link || '') ? String(it.link).slice(0, 300) : null, publicadoEm, coletadoEm, evidencias: (Array.isArray(it.evidencias) ? it.evidencias : []).slice(0, 8).map((e) => txt(e, 200)) };
  }
  const conteudo = (x) => hash(JSON.stringify([x.titulo, x.resumo, x.valor, x.natureza, x.validacao, x.confiabilidade, x.evidencias]));

  /* Registra ou atualiza. Mesmo conteúdo = nada muda (idempotente). Conteúdo novo = nova versão, antiga vai ao histórico. */
  function registrar(it, o = {}) {
    const agora = o.agora || Date.now();
    const n = normalizar(it, agora);
    if (n.erro) return { ok: false, erro: n.erro };
    const b = ler(), L = (b[n.empresa] = b[n.empresa] || []);
    const at = L.find((x) => x.chave === n.chave);
    const h = conteudo(n);
    if (at && at.h === h) return { ok: true, novo: false, mudou: false, item: at };
    if (at) {
      at.historico = [{ versao: at.versao, em: at.atualizadoEm, titulo: at.titulo, resumo: at.resumo, valor: at.valor, natureza: at.natureza, validacao: at.validacao, confiabilidade: at.confiabilidade }, ...(at.historico || [])].slice(0, LIM.historico);
      Object.assign(at, n, { versao: at.versao + 1, h, atualizadoEm: iso(agora), criadoEm: at.criadoEm });
      gravar();
      return { ok: true, novo: false, mudou: true, item: at };
    }
    const novo = { ...n, versao: 1, h, criadoEm: iso(agora), atualizadoEm: iso(agora), historico: [] };
    L.push(novo);
    if (L.length > LIM.porEmpresa) {
      const fixos = new Set(['decisao', 'resultado', 'tese']);
      L.sort((x, y) => (Date.parse(x.atualizadoEm) || 0) - (Date.parse(y.atualizadoEm) || 0));
      const i = L.findIndex((x) => !fixos.has(x.tipo));
      L.splice(i >= 0 ? i : 0, 1);
    }
    gravar();
    return { ok: true, novo: true, mudou: true, item: novo };
  }

  function linha(tk, { tipo = null, desde = null, limite = 50 } = {}) {
    const id = String(tk || '').includes(':') ? tk : A()?.idDe(tk);
    const L = (ler()[id] || []).filter((x) => (!tipo || (Array.isArray(tipo) ? tipo.includes(x.tipo) : x.tipo === tipo)) && (!desde || (x.atualizadoEm || '') >= iso(desde)));
    return L.slice().sort((a, b) => String(b.publicadoEm || b.atualizadoEm).localeCompare(String(a.publicadoEm || a.atualizadoEm))).slice(0, limite);
  }
  const ultimo = (tk, tipo) => linha(tk, { tipo, limite: 1 })[0] || null;
  function versoes(tk, chave) { const id = String(tk).includes(':') ? tk : A()?.idDe(tk); const x = (ler()[id] || []).find((i) => i.chave === chave); return x ? [{ versao: x.versao, em: x.atualizadoEm, titulo: x.titulo, resumo: x.resumo, valor: x.valor }, ...(x.historico || [])] : []; }
  function empresas() { return Object.keys(ler()); }
  function limparCache() { cache = null; }

  return Object.freeze({ VERSAO, TIPOS, NATUREZA, VALIDACAO, LIM, hash, normalizar, registrar, linha, ultimo, versoes, empresas, limparCache });
});
;
/* === src/intelligence/central-eventos.js === */
/* v1446 — Cérebro central, fase 4: motor central de eventos.
 * Classifica a relevância, identifica as empresas afetadas, descarta duplicados (chave idempotente),
 * aciona só os módulos necessários, registra cada processamento e permite reanálise quando chega evidência nova.
 * Fila local sem timers: processa na hora em que um evento entra (nada de polling). Falha de um módulo não para os outros.
 * Módulos de IA (Áurea e Conselho) nunca são chamados daqui: viram pedidos deduplicados que você dispara com um toque. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralEventos = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1446;
  /* Rotas pedidas no projeto, mais as dos tipos que o radar já produz. */
  const ROTAS = Object.freeze({
    resultado: ['research', 'aurea', 'conselho', 'teses'],
    divida: ['research', 'quant', 'conselho', 'teses'],
    gestao: ['aurea', 'research', 'conselho'],
    queda_preco: ['quant', 'teses'],
    macro: ['macro', 'quant', 'conselho'],
    ameaca_tese: ['radar', 'teses', 'research', 'conselho'],
    fato: ['aurea', 'research', 'teses'],
    guidance: ['research', 'aurea', 'conselho'],
    fusao: ['aurea', 'research', 'conselho'],
    regulacao: ['aurea', 'research', 'conselho'],
    provento: ['research', 'carteira'],
    noticia: ['aurea'],
    valuation: ['research', 'teses', 'carteira'],
  });
  const NOMES = { resultado: 'Resultado trimestral', divida: 'Mudança na dívida', gestao: 'Mudança na gestão', queda_preco: 'Queda forte de preço', macro: 'Mudança macroeconômica', ameaca_tese: 'Evento que ameaça a tese', fato: 'Fato relevante', guidance: 'Projeção da empresa', fusao: 'Fusão ou aquisição', regulacao: 'Regulação', provento: 'Provento', noticia: 'Notícia', valuation: 'Mudança no preço justo' };
  const MODULOS_IA = new Set(['aurea', 'conselho']);
  const LIM = { log: 300, feitos: 2000, diasFeito: 30, tentativas: 3, pedidos: 60 };
  const RX = {
    divida: /d[ií]vida|endividament|deb[eê]nture|alavancag|covenant|rating|rebaixament|emiss[aã]o de notas/i,
    gestao: /\bCEO\b|diretor[a]? (presidente|financeir)|\bCFO\b|presidente da (companhia|empresa)|ren[uú]ncia|conselho de administra|nova gest[aã]o|sucess[aã]o/i,
    resultado: /resultado|balan[cç]o|\bITR\b|\bDFP\b|lucro (l[ií]quido|trimestral)|earnings|trimestre/i,
    fusao: /fus[aã]o|aquisi[cç][aã]o|incorpora[cç][aã]o|\bOPA\b|merger/i,
  };

  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const K = (n) => 'central-eventos-' + n + '-v1446:' + dono();
  const lerJ = (k, d) => { try { const v = JSON.parse(ls()?.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } };
  const gravJ = (k, v) => { try { ls()?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const A = () => w.DiarioCentralAtivos || (typeof require === 'function' ? require('./central-ativos.js') : null);
  const C = () => w.DiarioCentralConhecimento || (typeof require === 'function' ? require('./central-conhecimento.js') : null);
  const hash = (s) => C()?.hash(s) || String(s).length.toString(36);
  const dia = (t) => { const x = typeof t === 'number' ? t : Date.parse(t || ''); return Number.isFinite(x) ? new Date(x - 3 * 3600e3).toISOString().slice(0, 10) : 'sem-data'; };
  const normTit = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

  const assinantes = new Map();
  const fila = [];
  let rodando = false;

  /* Tipo central a partir do tipo do radar e do texto. Só reclassifica com palavra explícita no título. */
  function tipoCentral(ev) {
    if (ROTAS[ev.tipoCentral]) return ev.tipoCentral;
    const t = String(ev.titulo || '') + ' ' + String(ev.nota || '');
    if (ev.tipo === 'juros' || ev.tipo === 'indicador') return 'macro';
    if (RX.divida.test(t)) return 'divida';
    if (RX.gestao.test(t)) return 'gestao';
    if (ev.tipo === 'resultado' || (ev.tipo !== 'provento' && RX.resultado.test(t))) return 'resultado';
    if (ev.tipo === 'fusao' || RX.fusao.test(t)) return 'fusao';
    if (ev.tipo === 'comunicado') return 'fato';
    return ROTAS[ev.tipo] ? ev.tipo : 'noticia';
  }

  /* Relevância: confiabilidade da fonte × impacto × exposição (posição e tese). Notícia de fonte única nunca passa de média. */
  const PESO_CONF = { oficial: 3, agenda: 3, calculo: 2, previsao: 2, imprensa2: 2, imprensa: 1, hipotese: 1 };
  function relevancia(ev, ativos) {
    const conf = PESO_CONF[ev.conf] || 1, imp = Math.max(1, Math.min(3, +ev.impacto || 1));
    const exp = Math.max(0, ...ativos.map((a) => (a.tese ? 2 : 0) + (a.carteira ? 1 + Math.min(2, (+a.peso || 0) / 10) : 0) + (a.ligacao === 'direta' ? 0.5 : 0)));
    const s = conf * imp + exp * 2;
    let nivel = s >= 10 ? 'alta' : s >= 5 ? 'media' : 'baixa';
    if ((ev.conf === 'imprensa' || ev.conf === 'hipotese') && nivel === 'alta') nivel = 'media';
    return { score: Math.round(s * 10) / 10, nivel };
  }

  /* Normaliza um evento de qualquer origem (radar, macro, preço, teses) num formato só. */
  function normalizar(ev, o = {}) {
    if (!ev || typeof ev !== 'object') return null;
    const tipo = tipoCentral(ev);
    const ativos = (Array.isArray(ev.ativos) ? ev.ativos : []).map((a) => (typeof a === 'string' ? { tk: a } : a)).filter((a) => a && a.tk)
      .map((a) => ({ tk: A()?.norm(a.tk) || String(a.tk).toUpperCase(), empresa: A()?.idDe(a.tk) || null, ligacao: a.ligacao || 'direta', carteira: !!a.carteira, tese: !!a.tese, peso: +a.peso || 0 }));
    const empresas = [...new Set(ativos.map((a) => a.empresa).filter(Boolean))].sort();
    const quando = ev.quando || ev.em || o.agora || Date.now();
    const chave = String(ev.chaveCentral || hash([tipo, empresas.join(','), dia(quando), normTit(ev.titulo)].join('|')));
    const evid = hash(JSON.stringify([ev.conf, ev.fonte, ev.link, ev.nota, ev.valor, ev.evidencia]));
    const rel = relevancia(ev, ativos);
    let modulos = (ROTAS[tipo] || ['aurea']).slice();
    if (ativos.some((a) => a.tese) && !modulos.includes('teses')) modulos.push('teses');
    if (ativos.some((a) => a.carteira) && !modulos.includes('carteira')) modulos.push('carteira');
    if (rel.nivel === 'baixa') modulos = modulos.filter((m) => !MODULOS_IA.has(m));
    return { chave, evid, tipo, tipoNome: NOMES[tipo] || tipo, titulo: String(ev.titulo || '').slice(0, 200), quando: typeof quando === 'number' ? new Date(quando).toISOString() : String(quando), origem: ev.origem || 'externo', conf: ev.conf || 'hipotese', fonte: ev.fonte || null, link: /^https:\/\//.test(ev.link || '') ? ev.link : null, ativos, empresas, relevancia: rel.nivel, score: rel.score, modulos, valor: ev.valor ?? null, nota: ev.nota || null };
  }

  /* ---------- assinaturas dos módulos ---------- */
  function assinar(modulo, fn) { if (typeof fn === 'function') assinantes.set(String(modulo), fn); return () => assinantes.delete(String(modulo)); }
  function modulosAssinados() { return [...assinantes.keys()]; }

  /* ---------- idempotência ---------- */
  function feitos(agora) {
    const m = lerJ(K('feitos'), {}), lim = agora - LIM.diasFeito * 864e5;
    for (const k of Object.keys(m)) if ((m[k].em || 0) < lim) delete m[k];
    return m;
  }

  /* Põe na fila. Mesmo evento com a mesma evidência é ignorado; evidência nova reabre a análise. */
  async function publicar(ev, o = {}) {
    const agora = o.agora || Date.now();
    const n = normalizar(ev, { agora });
    if (!n) return { aceito: false, motivo: 'evento inválido' };
    if (!n.empresas.length && n.tipo !== 'macro') return { aceito: false, motivo: 'nenhum ativo identificado' };
    const f = feitos(agora), at = f[n.chave];
    if (!o.forcar && at && at.evid === n.evid && !at.falhas) return { aceito: false, motivo: 'duplicado', chave: n.chave };
    if (fila.some((x) => x.chave === n.chave && x.evid === n.evid)) return { aceito: false, motivo: 'já na fila', chave: n.chave };
    n.reanalise = !!(at && at.evid !== n.evid);
    n.versao = at ? (at.versao || 1) + (n.reanalise ? 1 : 0) : 1;
    fila.push(n);
    if (o.processar !== false) await processar({ agora });
    return { aceito: true, chave: n.chave, reanalise: n.reanalise };
  }

  async function chamar(mod, ev, ctx) {
    const fn = assinantes.get(mod);
    if (!fn) return { ok: false, erro: 'módulo não conectado', tentativas: 0 };
    let ultimoErro = null;
    for (let t = 1; t <= LIM.tentativas; t++) {
      try {
        const r = await fn(ev, ctx);
        return { ok: true, tentativas: t, resumo: r?.resumo ? String(r.resumo).slice(0, 240) : null, pedido: r?.pedido || null };
      } catch (e) { ultimoErro = String(e?.message || e).slice(0, 160); }
    }
    return { ok: false, erro: ultimoErro, tentativas: LIM.tentativas };
  }

  /* Processa a fila em ordem. Cada módulo isolado: erro de um não interrompe os outros nem o próximo evento. */
  async function processar(o = {}) {
    if (rodando) return { pendentes: fila.length };
    rodando = true;
    const agora = o.agora || Date.now();
    let feitosN = 0;
    try {
      while (fila.length) {
        const ev = fila.shift();
        const resultados = {};
        for (const mod of ev.modulos) {
          if (MODULOS_IA.has(mod)) { resultados[mod] = { ok: true, tentativas: 0, pedido: pedir(mod, ev, agora) }; continue; }
          resultados[mod] = await chamar(mod, ev, { agora });
        }
        for (const [mod, r] of Object.entries(resultados)) if (r.ok && r.pedido && !MODULOS_IA.has(mod)) pedir(r.pedido.modulo || mod, { ...ev, motivoPedido: r.pedido.motivo }, agora);
        const falhas = Object.entries(resultados).filter(([, r]) => !r.ok && r.erro !== 'módulo não conectado').map(([m]) => m);
        const f = feitos(agora);
        f[ev.chave] = { evid: ev.evid, em: agora, versao: ev.versao, falhas: falhas.length ? falhas : null };
        const ks = Object.keys(f); if (ks.length > LIM.feitos) ks.sort((a, b) => f[a].em - f[b].em).slice(0, ks.length - LIM.feitos).forEach((k) => delete f[k]);
        gravJ(K('feitos'), f);
        const log = lerJ(K('log'), []);
        log.unshift({ chave: ev.chave, versao: ev.versao, reanalise: ev.reanalise, tipo: ev.tipo, tipoNome: ev.tipoNome, titulo: ev.titulo, quando: ev.quando, relevancia: ev.relevancia, empresas: ev.empresas, conf: ev.conf, fonte: ev.fonte, modulos: ev.modulos, resultados, em: agora });
        gravJ(K('log'), log.slice(0, LIM.log));
        registrarConhecimento(ev, agora);
        feitosN++;
      }
    } finally { rodando = false; }
    try { w.document?.dispatchEvent?.(new w.CustomEvent('diario:central', { detail: { processados: feitosN } })); } catch {}
    return { processados: feitosN, pendentes: fila.length };
  }

  /* O evento entra na base de conhecimento de cada empresa como dado real (oficial) ou notícia não confirmada. */
  function registrarConhecimento(ev, agora) {
    const KB = C(); if (!KB) return;
    const validacao = ev.conf === 'oficial' || ev.conf === 'agenda' || ev.conf === 'calculo' ? 'verificado' : ev.conf === 'imprensa2' ? 'corroborado' : ev.conf === 'imprensa' ? 'fonte_unica' : 'hipotese';
    const natureza = ev.conf === 'previsao' ? 'projecao' : ev.conf === 'hipotese' || ev.conf === 'calculo' ? 'estimativa' : 'dado_real';
    for (const id of ev.empresas) KB.registrar({ empresa: id, tipo: 'evento', modulo: 'eventos', chave: 'ev:' + ev.chave, titulo: ev.tipoNome + ': ' + ev.titulo, resumo: ev.nota || '', natureza, validacao, fonte: ev.fonte || ev.origem, link: ev.link, publicadoEm: ev.quando, valor: { relevancia: ev.relevancia, modulos: ev.modulos } }, { agora });
  }

  /* ---------- pedidos de análise por IA (deduplicados por empresa e módulo) ---------- */
  function pedir(modulo, ev, agora) {
    const p = lerJ(K('pedidos'), []);
    const out = [];
    for (const id of ev.empresas.length ? ev.empresas : ['MACRO']) {
      const at = p.find((x) => x.modulo === modulo && x.empresa === id && !x.feito);
      if (at) { if (!at.eventos.includes(ev.chave)) at.eventos = [ev.chave, ...at.eventos].slice(0, 8); at.motivos = [ev.motivoPedido || ev.tipoNome + ': ' + ev.titulo, ...at.motivos].slice(0, 5); at.em = agora; out.push(at); continue; }
      const novo = { id: hash(modulo + id + agora), modulo, empresa: id, tk: (ev.ativos.find((a) => a.empresa === id) || {}).tk || null, eventos: [ev.chave], motivos: [ev.motivoPedido || ev.tipoNome + ': ' + ev.titulo], relevancia: ev.relevancia, criado: agora, em: agora, feito: null };
      p.unshift(novo); out.push(novo);
    }
    gravJ(K('pedidos'), p.slice(0, LIM.pedidos));
    return out.map((x) => ({ id: x.id, empresa: x.empresa }));
  }
  const pedidos = ({ modulo = null, empresa = null, abertos = true } = {}) => lerJ(K('pedidos'), []).filter((x) => (!modulo || x.modulo === modulo) && (!empresa || x.empresa === empresa) && (!abertos || !x.feito));
  function concluirPedido(id, agora = Date.now()) { const p = lerJ(K('pedidos'), []); const x = p.find((i) => i.id === id); if (x) { x.feito = agora; gravJ(K('pedidos'), p); } return !!x; }
  const log = ({ empresa = null, limite = 50 } = {}) => lerJ(K('log'), []).filter((x) => !empresa || x.empresa === empresa || (x.empresas || []).includes(empresa)).slice(0, limite);
  /* Reprocessa só os eventos que tiveram módulo com falha (por toque ou no próximo evento, nunca por timer). */
  async function reprocessarFalhas(o = {}) {
    const agora = o.agora || Date.now(), f = feitos(agora), L = lerJ(K('log'), []);
    let n = 0;
    for (const [chave, v] of Object.entries(f)) {
      if (!v.falhas) continue;
      const e = L.find((x) => x.chave === chave); if (!e) continue;
      const res = e.resultados || {};
      for (const mod of v.falhas) { res[mod] = await chamar(mod, { ...e, ativos: (e.empresas || []).map((id) => ({ empresa: id })) }, { agora }); }
      const resta = v.falhas.filter((m) => !res[m].ok);
      v.falhas = resta.length ? resta : null; e.resultados = res; n++;
    }
    gravJ(K('feitos'), f); gravJ(K('log'), L);
    return { reprocessados: n };
  }
  function _limpar() { fila.length = 0; assinantes.clear(); ['feitos', 'log', 'pedidos'].forEach((n) => { try { ls()?.removeItem(K(n)); } catch {} }); }

  return Object.freeze({ VERSAO, ROTAS, NOMES, LIM, tipoCentral, relevancia, normalizar, assinar, modulosAssinados, publicar, processar, pedidos, concluirPedido, log, reprocessarFalhas, _limpar });
});
;
/* === src/intelligence/central-memoria.js === */
/* v1446 — Cérebro central, fase 14: memória histórica e aprendizado.
 * Livro de registros só de acréscimo, encadeado por hash: previsões e resultados nunca são editados nem apagados.
 * A avaliação usa apenas dados com data posterior ao registro (sem olhar o futuro) e a referência tem de ser anterior.
 * Previsão sem dado para conferir vira "inconclusiva" e continua na conta (sem viés de sobrevivência).
 * O aprendizado só informa métricas; não altera nenhuma regra financeira homologada.
 * v1492 (Fase 4): cenários congelados e versionados, avaliados por horizonte (1, 5 e 30 pregões); uma revisão vira
 * versão nova com "substitui", nunca edita a anterior. O selo deixa de recalcular a corrente (guarda o hash do último
 * registro que saiu), então uma edição antiga continua aparecendo como quebra. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioCentralMemoria = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1492;
  const CATEGORIAS = Object.freeze({ preco: 'Direção do preço', tese: 'Rumo da tese', antecipa: 'Alerta antecipou evento', evento: 'Evento previsto', cenario: 'Cenário registrado' });
  const LIM = { registros: 1500, toleranciaDias: 10, amostraMin: 10 };
  const HORIZONTES = Object.freeze([1, 5, 30]);
  const DIRECOES_CENARIO = Object.freeze(['alta', 'queda', 'lateral']);
  const req = (g, f) => w[g] || (typeof require === 'function' ? require(f) : null);
  const A = () => req('DiarioCentralAtivos', './central-ativos.js');
  function dono() { try { return (typeof syncOwner === 'function' && syncOwner()) || (typeof SESS !== 'undefined' && SESS?.uid) || 'local'; } catch { return 'local'; } }
  const LS = (u) => 'central-memoria-v1446:' + (u || dono());
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const corpo = (r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'h').sort(([a], [b]) => a.localeCompare(b))));

  function ler(u) { try { const v = JSON.parse(ls()?.getItem(LS(u)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  /* Acrescenta e encadeia. Ao passar do teto, os mais antigos vão para um "selo" que guarda as contagens (nada some das métricas). */
  let gravou = true;
  function anexar(rec, u) {
    const L = ler(u);
    const ant = L[L.length - 1];
    const r = { ...rec, seq: (ant?.seq || 0) + 1, prev: ant?.h || '0' };
    r.h = hash(corpo(r));
    L.push(r);
    if (L.length > LIM.registros) {
      const sai = L.splice(0, L.length - LIM.registros);
      const selo = L[0]?.tipo === 'selo' ? L.shift() : null;
      const acum = { ...(selo?.contagens || {}) };
      for (const x of sai) if (x.tipo === 'resultado') { const k = x.origem + '|' + x.categoria + '|' + x.status + (x.horizonte ? '|' + x.horizonte : ''); acum[k] = (acum[k] || 0) + 1; } else if (x.tipo === 'selo') for (const [k, v] of Object.entries(x.contagens || {})) acum[k] = (acum[k] || 0) + v;
      // v1492: o selo guarda o hash do último registro que saiu; os seguintes ficam intactos (nada é recalculado).
      const s = { tipo: 'selo', seq: 0, contagens: acum, ate: sai[sai.length - 1].seq, ultimoH: sai[sai.length - 1].h, prev: '0' };
      s.h = hash(corpo(s));
      L.unshift(s);
    }
    // v1501: guarda se o aparelho conseguiu gravar (a migração não apaga a origem quando falha).
    gravou = false;
    try { const a = ls(); if (a) { a.setItem(LS(u), JSON.stringify(L)); gravou = true; } } catch {}
    return r;
  }
  /* Confere a corrente: qualquer edição manual de uma previsão ou resultado quebra os hashes seguintes. */
  function verificar() {
    const L = ler();
    for (let i = 0; i < L.length; i++) {
      const r = L[i];
      if (hash(corpo(r)) !== r.h) return { ok: false, quebra: r.seq, motivo: 'registro alterado' };
      const okSelo = i === 1 && L[0].tipo === 'selo' && L[0].ultimoH && r.prev === L[0].ultimoH;
      if (i > 0 && r.prev !== L[i - 1].h && !okSelo) return { ok: false, quebra: r.seq, motivo: 'ordem alterada' };
    }
    return { ok: true, registros: L.length };
  }

  /* Previsão: precisa de origem, categoria, empresa, direção, horizonte e, para preço, referência anterior ao registro. */
  /* v1450: confiança original e tipo de acontecimento ficam gravados junto (campos novos, opcionais; registros antigos seguem válidos). */
  const CONFIANCAS = ['alta', 'media', 'baixa'];
  function registrarPrevisao(p, o = {}) {
    const agora = o.agora || Date.now();
    if (!p || !CATEGORIAS[p.categoria]) return { ok: false, erro: 'categoria inválida' };
    const tk = A().norm(p.tk), empresa = A().idDe(tk);
    if (!empresa || !p.origem || !p.direcao || !(+p.horizonteDias > 0)) return { ok: false, erro: 'previsão incompleta' };
    if (p.categoria === 'preco') {
      const ref = p.referencia;
      if (!ref || !fin(ref.preco) || !(ref.preco > 0)) return { ok: false, erro: 'sem preço de referência' };
      if (!(Date.parse(ref.data) <= agora)) return { ok: false, erro: 'referência posterior ao registro' };
    }
    const L = ler();
    const aberta = L.find((x) => x.tipo === 'previsao' && x.origem === p.origem && x.categoria === p.categoria && x.empresa === empresa && x.direcao === p.direcao && x.fim > agora && !L.some((y) => y.tipo === 'resultado' && y.ref === x.id));
    if (aberta) return { ok: true, nova: false, previsao: aberta };
    const rec = anexar({ tipo: 'previsao', id: hash(p.origem + empresa + agora + Math.random()), origem: String(p.origem).slice(0, 40), categoria: p.categoria, tk, empresa, direcao: p.direcao, afirmacao: String(p.afirmacao || '').slice(0, 240), horizonteDias: +p.horizonteDias, limiarPct: fin(p.limiarPct) ? p.limiarPct : 0, referencia: p.referencia || null, em: agora, fim: agora + p.horizonteDias * 864e5, ...(CONFIANCAS.includes(p.confianca) ? { confianca: p.confianca } : {}), ...(p.tipoEvento ? { tipoEvento: String(p.tipoEvento).slice(0, 20) } : {}) });
    return { ok: true, nova: true, previsao: rec };
  }

  /* v1492: soma pregões (dias úteis; feriado só empurra a conferência para o pregão seguinte). */
  function maisPregoes(t, n) { const d = new Date(t); let k = 0; while (k < n) { d.setUTCDate(d.getUTCDate() + 1); const wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) k++; } return d.getTime(); }
  const toleranciaCenario = (h) => (h <= 1 ? 3 : h <= 5 ? 5 : LIM.toleranciaDias);
  /* v1492 (Fase 4): cenário congelado. Uma previsão por horizonte (1, 5 e 30 pregões), com a mesma referência.
   * Revisar o cenário de uma mesma chave cria a versão seguinte, que aponta para a anterior em "substitui". */
  function registrarCenario(c, o = {}) {
    const agora = o.agora || Date.now();
    if (!c || !DIRECOES_CENARIO.includes(c.direcao)) return { ok: false, erro: 'direção inválida' };
    const tk = A().norm(c.tk), empresa = A().idDe(tk);
    if (!empresa || !c.origem) return { ok: false, erro: 'cenário incompleto' };
    const ref = c.referencia;
    if (!ref || !fin(ref.preco) || !(ref.preco > 0)) return { ok: false, erro: 'sem preço de referência' };
    if (!(Date.parse(ref.data) <= agora)) return { ok: false, erro: 'referência posterior ao registro' };
    const hs = [...new Set((Array.isArray(c.horizontes) && c.horizontes.length ? c.horizontes : HORIZONTES).map(Number).filter((h) => Number.isInteger(h) && h >= 1 && h <= 252))].sort((a, b) => a - b);
    if (!hs.length) return { ok: false, erro: 'horizonte inválido' };
    const origem = String(c.origem).slice(0, 40), chave = String(c.chave || empresa).slice(0, 80);
    const lim = fin(c.limiarPct) && c.limiarPct >= 0 && c.limiarPct <= 50 ? c.limiarPct : 0, afirmacao = String(c.afirmacao || '').slice(0, 240);
    const L = ler(), mesmos = L.filter((x) => x.tipo === 'previsao' && x.categoria === 'cenario' && x.origem === origem && x.empresa === empresa && x.chave === chave);
    const ult = mesmos.reduce((m, x) => (!m || x.versao > m.versao ? x : m), null);
    if (ult && mesmos.some((x) => x.cenarioId === ult.cenarioId && x.fim > agora) && ult.direcao === c.direcao && ult.limiarPct === lim && ult.afirmacao === afirmacao) return { ok: true, nova: false, cenarioId: ult.cenarioId, versao: ult.versao };
    const versao = (ult?.versao || 0) + 1, cenarioId = 'cn_' + hash(origem + empresa + chave + versao + agora);
    const base = { tipo: 'previsao', categoria: 'cenario', origem, tk, empresa, chave, cenarioId, versao, ...(ult ? { substitui: ult.cenarioId } : {}), direcao: c.direcao, afirmacao, limiarPct: lim, referencia: { preco: ref.preco, data: new Date(Date.parse(ref.data)).toISOString(), ...(ref.fonte ? { fonte: String(ref.fonte).slice(0, 40) } : {}) }, em: agora, ...(CONFIANCAS.includes(c.confianca) ? { confianca: c.confianca } : {}) };
    const previsoes = hs.map((h) => { const fim = maisPregoes(agora, h); return Object.freeze(anexar({ ...base, id: hash(cenarioId + '|' + h), horizonte: h, horizonteDias: Math.ceil((fim - agora) / 864e5), fim })); });
    return { ok: true, nova: true, cenarioId, versao, previsoes };
  }
  /* Cenários de uma chave, todas as versões, com o resultado de cada horizonte (só leitura). */
  function cenarios(f = {}) {
    const L = ler(), res = new Map(L.filter((x) => x.tipo === 'resultado' && x.categoria === 'cenario').map((x) => [x.ref, x]));
    const g = new Map();
    for (const p of L.filter((x) => x.tipo === 'previsao' && x.categoria === 'cenario' && (!f.tk || x.tk === A().norm(f.tk)) && (!f.chave || x.chave === f.chave))) {
      const c = g.get(p.cenarioId) || { cenarioId: p.cenarioId, versao: p.versao, substitui: p.substitui || null, origem: p.origem, tk: p.tk, chave: p.chave, direcao: p.direcao, afirmacao: p.afirmacao, referencia: p.referencia, em: p.em, horizontes: [] };
      const r = res.get(p.id);
      c.horizontes.push({ horizonte: p.horizonte, fim: p.fim, status: r ? r.status : 'aberto', retornoPct: r?.valor?.retornoPct ?? null, dadoEm: r?.dadoEm || null });
      g.set(p.cenarioId, c);
    }
    return [...g.values()].map((c) => Object.freeze({ ...c, horizontes: c.horizontes.sort((a, b) => a.horizonte - b.horizonte) })).sort((a, b) => b.em - a.em);
  }

  /* Avalia previsões vencidas com dados posteriores ao registro.
   * dados: { series: {TK:[{t,c}]}, estados: {TK:'estado da tese conferido em', estadosEm}, eventos: [{empresa, quando, relevancia, origem}] } */
  function avaliar(dados = {}, o = {}) {
    const agora = o.agora || Date.now(), L = ler();
    // v1492: um resultado com dado anterior ao registro não vale e não bloqueia uma nova conferência.
    const emDe = new Map(L.filter((x) => x.tipo === 'previsao').map((x) => [x.id, x.em]));
    const feitos = new Set(L.filter((x) => x.tipo === 'resultado' && !(x.dadoEm && Date.parse(x.dadoEm) <= (emDe.get(x.ref) || 0))).map((x) => x.ref));
    const novos = [];
    for (const p of L.filter((x) => x.tipo === 'previsao' && !feitos.has(x.id))) {
      const limite = p.fim + (p.categoria === 'cenario' ? toleranciaCenario(p.horizonte) : LIM.toleranciaDias) * 864e5;
      let status = null, valor = null, dadoEm = null;
      if (p.categoria === 'preco' || p.categoria === 'antecipa' || p.categoria === 'cenario') {
        const s = (dados.series?.[p.tk] || []).filter((x) => fin(x.c) && x.t > p.em).sort((a, b) => a.t - b.t);
        if (p.categoria === 'antecipa') {
          const ev = (dados.eventos || []).find((e) => e.empresa === p.empresa && e.relevancia === 'alta' && Date.parse(e.quando) > p.em && Date.parse(e.quando) <= p.fim && e.origem !== p.origem);
          const ref = p.referencia?.preco, min = s.filter((x) => x.t <= p.fim).reduce((m, x) => Math.min(m, x.c), Infinity);
          const caiu = fin(ref) && fin(min) && min !== Infinity && (min / ref - 1) * 100 <= -(p.limiarPct || 10);
          if (ev || caiu) { status = 'acerto'; valor = ev ? { evento: String(ev.titulo || ev.tipo || '').slice(0, 120) } : { quedaPct: Math.round((min / ref - 1) * 1000) / 10 }; dadoEm = ev ? ev.quando : null; }
          // v1492: só é erro quando os preços cobrem o prazo inteiro; lista de eventos sozinha não prova que não caiu.
          else if (agora > p.fim) status = s.some((x) => x.t >= p.fim) ? 'erro' : agora > limite ? 'inconclusivo' : null;
        } else if (agora >= p.fim) {
          const pt = s.find((x) => x.t >= p.fim && x.t <= limite);
          if (pt) {
            const ret = (pt.c / p.referencia.preco - 1) * 100, lim = p.limiarPct || 0;
            if (p.categoria === 'cenario') status = p.direcao === 'lateral' ? (Math.abs(ret) <= (lim || 1) ? 'acerto' : 'erro') : p.direcao === 'alta' ? (ret > lim ? 'acerto' : ret < -lim ? 'erro' : 'neutro') : (ret < -lim ? 'acerto' : ret > lim ? 'erro' : 'neutro');
            else status = p.direcao === 'alta' ? (ret > lim ? 'acerto' : ret < -lim ? 'erro' : 'neutro') : (ret < -lim ? 'acerto' : ret > lim ? 'erro' : 'neutro');
            valor = { retornoPct: Math.round(ret * 10) / 10, preco: pt.c }; dadoEm = new Date(pt.t).toISOString();
          } else if (agora > limite) status = 'inconclusivo';
        }
      } else if (p.categoria === 'tese' && agora >= p.fim) {
        const e = dados.estados?.[p.tk], em = dados.estadosEm?.[p.tk]; // v1492: sem data da conferência não conta (antes usava "agora")
        if (e && fin(em) && em > p.em && em >= p.fim && em <= limite) {
          const piorou = ['enfraquecida', 'potencialmente_invalidada'].includes(e), melhorou = ['fortalecida', 'inalterada'].includes(e);
          status = p.direcao === 'piora' ? (piorou ? 'acerto' : melhorou ? 'erro' : 'neutro') : (melhorou ? 'acerto' : piorou ? 'erro' : 'neutro');
          valor = { estado: e }; dadoEm = new Date(em).toISOString();
        } else if (agora > limite) status = 'inconclusivo';
      } else if (p.categoria === 'evento' && agora >= p.fim) {
        // v1492: sem lista de eventos não há como dizer que não aconteceu; vira inconclusivo depois da tolerância.
        const ev = Array.isArray(dados.eventos) ? dados.eventos.find((e) => e.empresa === p.empresa && Date.parse(e.quando) > p.em && Date.parse(e.quando) <= p.fim) : null;
        if (ev) { status = 'acerto'; valor = { evento: String(ev.titulo || '').slice(0, 120) }; dadoEm = ev.quando; }
        else if (Array.isArray(dados.eventos)) status = 'erro';
        else if (agora > limite) status = 'inconclusivo';
      }
      if (status) novos.push(anexar({ tipo: 'resultado', ref: p.id, origem: p.origem, categoria: p.categoria, tk: p.tk, status, valor, dadoEm, em: agora, ...(p.categoria === 'cenario' ? { horizonte: p.horizonte, cenarioId: p.cenarioId, versao: p.versao } : {}) }));
    }
    return { avaliadas: novos.length, novos };
  }

  /* Métricas objetivas com o tamanho da amostra. Taxa só aparece com amostra mínima. */
  function metricas({ por = 'origem' } = {}) {
    const L = ler(), g = new Map();
    const add = (k, st, n = 1) => { const x = g.get(k) || { chave: k, acerto: 0, erro: 0, neutro: 0, inconclusivo: 0, abertas: 0 }; x[st] = (x[st] || 0) + n; g.set(k, x); };
    // v1492: por 'horizonte' agrupa só os cenários, em "1 pregão", "5 pregões", "30 pregões".
    const rotH = (h) => (h ? h + (h === 1 ? ' pregão' : ' pregões') : null);
    const sel = (o, c, h) => (por === 'categoria' ? c : por === 'horizonte' ? (c === 'cenario' ? rotH(+h) : null) : o);
    for (const r of L) {
      if (r.tipo === 'resultado') { const k = sel(r.origem, r.categoria, r.horizonte); if (k) add(k, r.status); }
      if (r.tipo === 'selo') for (const [kk, v] of Object.entries(r.contagens || {})) { const [o, c, st, h] = kk.split('|'); const k = sel(o, c, h); if (k) add(k, st, v); }
    }
    const res = new Set(L.filter((x) => x.tipo === 'resultado').map((x) => x.ref));
    for (const p of L.filter((x) => x.tipo === 'previsao' && !res.has(x.id))) { const k = sel(p.origem, p.categoria, p.horizonte); if (k) add(k, 'abertas'); }
    return [...g.values()].map((x) => { const n = x.acerto + x.erro; return { ...x, avaliadas: n + x.neutro + x.inconclusivo, taxa: n >= LIM.amostraMin ? Math.round((x.acerto / n) * 1000) / 10 : null, aviso: n < LIM.amostraMin ? `Amostra pequena (${n} de ${LIM.amostraMin} necessárias)` : null }; }).sort((a, b) => b.avaliadas - a.avaliadas);
  }
  /* Leitura do aprendizado: o que acertou mais, o que falhou, alertas que anteciparam e riscos subestimados. Só informa. */
  function aprendizado() {
    const m = metricas(), c = metricas({ por: 'categoria' }), hz = metricas({ por: 'horizonte' }), L = ler();
    const comTaxa = m.filter((x) => x.taxa != null);
    const subestimados = L.filter((x) => x.tipo === 'resultado' && x.categoria === 'preco' && x.status === 'erro' && fin(x.valor?.retornoPct) && x.valor.retornoPct <= -15).map((x) => `${x.tk}: caiu ${Math.abs(x.valor.retornoPct)}% contra a previsão de ${x.origem}.`).slice(0, 5);
    const anteciparam = L.filter((x) => x.tipo === 'resultado' && x.categoria === 'antecipa' && x.status === 'acerto').map((x) => `${x.tk} (${x.origem})`).slice(0, 5);
    let placarAurea = null; try { placarAurea = w.DiarioPlacarAurea?.resumo?.() || null; } catch {}
    return { porOrigem: m, porCategoria: c, porHorizonte: hz, melhores: comTaxa.slice().sort((a, b) => b.taxa - a.taxa).slice(0, 3), piores: comTaxa.slice().sort((a, b) => a.taxa - b.taxa).slice(0, 3), anteciparam, subestimados, placarAurea, integridade: verificar(), regra: 'Métricas apenas informam; nenhuma regra financeira é alterada automaticamente.' };
  }
  const registros = () => ler().slice();

  /* v1501: previsões feitas antes do login ficam na área comum do aparelho ('local'). Ao entrar na conta, vão uma vez
   * para a área do dono: cada registro é acrescentado de novo na corrente da conta (com o hash e a ordem de origem em
   * "migrado"), sem duplicar (confere o hash de origem e o id) e sem perder (a área comum só é apagada depois que a
   * conta gravou tudo). O selo da área comum entra como registro "selo" encadeado, e as métricas já somam selos. */
  function migrarDeLocal(uid) {
    if (!uid || uid === 'local') return { ok: false, motivo: 'sem_conta' };
    const origem = ler('local');
    if (!origem.length) return { ok: true, movidos: 0, ignorados: 0 };
    const destino = ler(uid);
    const jaH = new Set(destino.map((x) => x.migrado?.h).filter(Boolean));
    const chaveDe = (x) => (x.tipo === 'previsao' ? 'p:' + x.id : x.tipo === 'resultado' ? 'r:' + x.ref + ':' + x.em + ':' + (x.horizonte || '') : null);
    const jaK = new Set(destino.map(chaveDe).filter(Boolean));
    let movidos = 0, ignorados = 0;
    for (const x of origem) {
      const k = chaveDe(x);
      if (jaH.has(x.h) || (k && jaK.has(k))) { ignorados++; continue; }
      const { seq, prev, h, ...corpoOrig } = x;
      const r = anexar({ ...corpoOrig, migrado: { de: 'local', seq: seq ?? null, h: h || null, em: Date.now() } }, uid);
      if (!gravou) return { ok: false, motivo: 'sem_espaco', movidos, ignorados };
      jaH.add(x.h); if (k) jaK.add(k); movidos++;
    }
    try { ls()?.removeItem(LS('local')); } catch {}
    return { ok: true, movidos, ignorados };
  }

  return Object.freeze({ VERSAO, CATEGORIAS, LIM, HORIZONTES, registrarPrevisao, registrarCenario, cenarios, avaliar, metricas, aprendizado, verificar, registros, migrarDeLocal });
});
;
/* === src/intelligence/radio-hipoteses.js === */
/* v1492 — Registro das hipóteses da Rádio do Pregão (Fase 4 do Projeto Master).
 * Cada hipótese falada numa edição (Abertura, Boletim, Plantão, Fechamento) fica registrada com:
 *   id, edição e horário, ativo, hipótese, condição que confirma, condição que invalida, prazo e preço de referência.
 * Regras:
 * - a hipótese nunca é editada nem apagada; cada conferência é um registro novo (livro só de acréscimo, com hash encadeado);
 * - conferência só com preço de horário POSTERIOR ao registro e até o prazo (sem olhar o futuro, sem usar preço velho);
 * - condição precisa ser medível (direção + variação em %); texto vago não entra;
 * - sem preço para conferir no prazo: "sem dados" (não conta como acerto nem como erro);
 * - placar só mostra taxa com amostra mínima.
 * Guarda só no aparelho, separado por usuário (sem rede, sem KV, sem Supabase).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (!root.DiarioRadioHipoteses) root.DiarioRadioHipoteses = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1492;
  const MAX = 400;
  const AMOSTRA_MIN = 10;
  const EDICOES = Object.freeze({ abertura: 'Abertura', boletim: 'Boletim', plantao: 'Plantão', fechamento: 'Fechamento' });
  const STATUS = Object.freeze({ aberto: 'Em aberto', confirmado: 'Confirmada', parcialmente_confirmado: 'Parcialmente confirmada', invalidado: 'Invalidada', sem_dados: 'Sem dados para conferir' });
  // Nomes dos ativos como a Rádio recebe (Pulso) e os códigos que o resto do app usa.
  const APELIDO = Object.freeze({ IBOVESPA: 'IBOV', '^BVSP': 'IBOV', 'USD/BRL': 'USD/BRL', USDBRL: 'USD/BRL', DOLAR: 'USD/BRL', 'DÓLAR': 'USD/BRL', 'S&P 500': 'S&P 500', SPX: 'S&P 500', 'S&P QUINHENTOS': 'S&P 500', NASDAQ: 'Nasdaq Composite', 'NASDAQ COMPOSITE': 'Nasdaq Composite', DOW: 'Dow', 'DOW JONES': 'Dow', BITCOIN: 'BTC', ETHEREUM: 'ETH', PETROLEO: 'Brent', 'PETRÓLEO': 'Brent' });
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const txt = (s, n = 200) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const corpo = (r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'h').sort(([a], [b]) => a.localeCompare(b))));
  function dono() { try { return (typeof w.syncOwner === 'function' && w.syncOwner()) || w.SESS?.uid || 'local'; } catch { return 'local'; } }
  const chaveLS = (u) => 'radio-hipoteses-v1492:' + (u || dono());

  function ativo(x) {
    const s = txt(x, 30);
    if (!s) return null;
    const u = s.toUpperCase();
    return APELIDO[u] || (/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(u) ? u : s);
  }
  function ler(u) { try { const v = JSON.parse(w.localStorage?.getItem(chaveLS(u)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  let gravou = true;
  function gravar(L, u) { gravou = false; try { if (!w.localStorage) return false; w.localStorage.setItem(chaveLS(u), JSON.stringify(L)); gravou = true; return true; } catch { return false; } }
  function anexar(rec, u) {
    const L = ler(u), ant = L[L.length - 1];
    const r = { ...rec, seq: (ant?.seq || 0) + 1, prev: ant?.h || '0' };
    r.h = hash(corpo(r));
    L.push(r);
    // Teto: sai a hipótese mais antiga JÁ ENCERRADA com as conferências dela; o selo guarda as contagens e o hash de onde a corrente segue.
    if (L.length > MAX) {
      const sel = L[0]?.tipo === 'selo' ? L.shift() : null;
      const enc = new Set(L.filter((x) => x.tipo === 'conferencia' && x.status !== 'aberto').map((x) => x.ref));
      const idx = L.findIndex((x) => x.tipo === 'hipotese' && enc.has(x.id));
      if (idx >= 0) {
        const id = L[idx].id, sai = L.filter((x) => x.id === id || x.ref === id);
        const resto = L.filter((x) => x.id !== id && x.ref !== id);
        const cont = { ...(sel?.contagens || {}) };
        for (const x of sai) if (x.tipo === 'conferencia' && x.status !== 'aberto') { const k = (x.edicao || '-') + '|' + x.status; cont[k] = (cont[k] || 0) + 1; }
        const selo = { tipo: 'selo', seq: 0, contagens: cont, ate: Math.max(sel?.ate || 0, ...sai.map((x) => x.seq)), prev: '0', saiu: [...(sel?.saiu || []), ...sai.map((x) => x.h)].slice(-MAX) };
        selo.h = hash(corpo(selo));
        L.length = 0; L.push(selo, ...resto);
      } else if (sel) L.unshift(sel);
    }
    gravar(L, u);
    return r;
  }
  /** Confere a corrente. Registros que saíram para o selo ficam listados por hash, então a corrente pode "pular" só para eles. */
  function verificar(u) {
    const L = ler(u), saiu = new Set(L[0]?.tipo === 'selo' ? L[0].saiu || [] : []);
    for (let i = 0; i < L.length; i++) {
      const r = L[i];
      if (hash(corpo(r)) !== r.h) return { ok: false, quebra: r.seq, motivo: 'registro alterado' };
      if (i > 0 && L[i - 1].tipo !== 'selo' && r.prev !== L[i - 1].h && !saiu.has(r.prev)) return { ok: false, quebra: r.seq, motivo: 'ordem alterada' };
    }
    return { ok: true, registros: L.length };
  }

  /** Condição medível: {direcao:'alta'|'queda', pct:0,1..20}. */
  function condicao(c) {
    if (!c || typeof c !== 'object') return null;
    const d = String(c.direcao || '').toLowerCase();
    const pct = +String(c.pct ?? c.limiarPct ?? '').replace(',', '.');
    if (!['alta', 'queda'].includes(d) || !fin(pct) || pct < 0.1 || pct > 20) return null;
    return { direcao: d, pct: Math.round(pct * 100) / 100 };
  }
  function prazoDe(h, edicao, agora) {
    const t = Date.parse(h?.ate || '');
    if (Number.isFinite(t) && t > agora && t - agora <= 3 * 864e5) return t;
    // padrão: fim do pregão de hoje (18h de Brasília = 21h UTC); depois disso, o mesmo horário do dia seguinte
    const d = new Date(agora - 3 * 36e5), base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 21, 0, 0);
    return base > agora ? base : base + 864e5;
  }

  /**
   * Registra as hipóteses de uma edição. hips: [{ativo, hipotese, confirma:{direcao,pct}, invalida:{direcao,pct}, ate?}]
   * meta: {edicao, programaNome, hora:'HH:MM', origem:'ia'|'local', precos:{ATIVO:{px, at}}, agora}
   * Só entra hipótese com ativo que tem preço de referência na hora do registro.
   */
  function registrar(hips, meta = {}) {
    const agora = meta.agora || Date.now(), u = meta.dono || dono();
    const edicao = EDICOES[meta.edicao] ? meta.edicao : 'boletim';
    const precos = meta.precos || {}, out = [], recusadas = [];
    const L = ler(u);
    for (const h of (Array.isArray(hips) ? hips : []).slice(0, 4)) {
      const at = ativo(h?.ativo), conf = condicao(h?.confirma), inv = condicao(h?.invalida), frase = txt(h?.hipotese, 220);
      const ref = at && precos[at];
      const refT = ref ? (fin(ref.at) ? ref.at : Date.parse(ref.at || '')) : NaN;
      if (!at || !frase || frase.length < 12 || !conf || !inv) { recusadas.push({ ativo: at, motivo: 'hipótese ou condição não medível' }); continue; }
      if (conf.direcao === inv.direcao) { recusadas.push({ ativo: at, motivo: 'confirmação e invalidação na mesma direção' }); continue; }
      if (!ref || !(ref.px > 0) || !(refT <= agora)) { recusadas.push({ ativo: at, motivo: 'sem preço de referência' }); continue; }
      const dia = new Date(agora - 3 * 36e5).toISOString().slice(0, 10);
      // mesma hipótese (ativo + direção) da mesma edição no mesmo dia: não duplica
      if (L.some((x) => x.tipo === 'hipotese' && x.dia === dia && x.edicao === edicao && x.ativo === at && x.confirma.direcao === conf.direcao)) continue;
      const rec = anexar({
        tipo: 'hipotese', id: 'rh_' + hash(at + edicao + agora + frase), versao: VERSAO, dia, edicao, programa: txt(meta.programaNome || EDICOES[edicao], 40), hora: txt(meta.hora, 5),
        ativo: at, hipotese: frase, confirma: conf, invalida: inv, prazo: prazoDe(h, edicao, agora),
        referencia: { px: ref.px, em: refT, fonte: txt(ref.fonte || 'Pulso do app', 60) }, origem: meta.origem === 'local' ? 'local' : 'ia', em: agora,
      }, u);
      L.push(rec);
      out.push(rec);
    }
    return { registradas: out, recusadas };
  }

  function estadoDe(L) {
    const st = new Map();
    for (const x of L) if (x.tipo === 'conferencia') st.set(x.ref, x);
    return st;
  }
  /** Hipóteses com o status mais recente. filtro: {dia, edicao, ativo, abertas} */
  function lista(f = {}, u) {
    const L = ler(u), st = estadoDe(L);
    return L.filter((x) => x.tipo === 'hipotese')
      .filter((x) => (!f.dia || x.dia === f.dia) && (!f.edicao || x.edicao === f.edicao) && (!f.ativo || x.ativo === ativo(f.ativo)))
      .map((x) => { const c = st.get(x.id); return { ...x, status: c?.status || 'aberto', conferida: c || null }; })
      .filter((x) => !f.abertas || x.status === 'aberto')
      .sort((a, b) => b.em - a.em);
  }

  /**
   * Confere as hipóteses em aberto com preços novos. precos: {ATIVO:{px, at}}.
   * Confirmada: andou o combinado na direção da confirmação. Invalidada: andou o combinado na direção contrária.
   * No prazo, sem nenhuma das duas: mesma direção da confirmação = parcialmente; direção contrária ou parado = invalidada.
   */
  function conferir(precos = {}, o = {}) {
    const agora = o.agora || Date.now(), u = o.dono || dono();
    const novas = [];
    for (const h of lista({ abertas: true }, u)) {
      const p = precos[h.ativo];
      const t = p ? (fin(p.at) ? p.at : Date.parse(p.at || '')) : NaN;
      const valido = p && p.px > 0 && fin(t) && t > h.referencia.em && t <= Math.min(agora, h.prazo + 15 * 6e4);
      let status = null, ret = null;
      if (valido) {
        ret = (p.px / h.referencia.px - 1) * 100;
        const sinal = (d) => (d === 'alta' ? ret : -ret);
        if (sinal(h.confirma.direcao) >= h.confirma.pct) status = 'confirmado';
        else if (sinal(h.invalida.direcao) >= h.invalida.pct) status = 'invalidado';
        else if (t >= h.prazo - 15 * 6e4) status = sinal(h.confirma.direcao) > 0 ? 'parcialmente_confirmado' : 'invalidado';
      } else if (agora > h.prazo + 864e5) status = 'sem_dados';
      if (status) novas.push(anexar({ tipo: 'conferencia', ref: h.id, edicao: h.edicao, ativo: h.ativo, status, retornoPct: fin(ret) ? Math.round(ret * 100) / 100 : null, preco: valido ? p.px : null, precoEm: valido ? t : null, em: agora }, u));
    }
    return { conferidas: novas.length, novas };
  }

  /** Placar por edição e geral. Taxa só com amostra mínima de hipóteses decididas. */
  function placar(u) {
    const L = ler(u), st = estadoDe(L), g = new Map();
    const add = (k, s, n = 1) => { const x = g.get(k) || { chave: k, confirmado: 0, parcialmente_confirmado: 0, invalidado: 0, sem_dados: 0, aberto: 0 }; x[s] = (x[s] || 0) + n; g.set(k, x); };
    // v1501: contagens que vieram do selo da área comum do aparelho (antes do login) também entram.
    for (const x of L) if ((x.tipo === 'selo' && x === L[0]) || x.tipo === 'contagens_migradas') for (const [k, v] of Object.entries(x.contagens || {})) { const [ed, s] = k.split('|'); add(ed, s, v); add('geral', s, v); }
    for (const h of L.filter((x) => x.tipo === 'hipotese')) { const s = st.get(h.id)?.status || 'aberto'; add(h.edicao, s); add('geral', s); }
    return [...g.values()].map((x) => {
      const n = x.confirmado + x.parcialmente_confirmado + x.invalidado;
      return { ...x, nome: x.chave === 'geral' ? 'Todas as edições' : EDICOES[x.chave] || x.chave, decididas: n, taxa: n >= AMOSTRA_MIN ? Math.round(((x.confirmado + x.parcialmente_confirmado / 2) / n) * 1000) / 10 : null, aviso: n < AMOSTRA_MIN ? `Amostra pequena: ${n} de ${AMOSTRA_MIN} hipóteses conferidas.` : null };
    }).sort((a, b) => (a.chave === 'geral' ? -1 : b.chave === 'geral' ? 1 : b.decididas - a.decididas));
  }

  /** Memória editorial: o que as edições anteriores de hoje disseram e como estão agora (para a próxima edição citar). */
  function memoriaDoDia(dia, u) {
    const d = dia || new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
    return lista({ dia: d }, u).reverse().map((h) => ({ edicao: EDICOES[h.edicao], hora: h.hora, ativo: h.ativo, hipotese: h.hipotese, status: STATUS[h.status], retornoPct: h.conferida?.retornoPct ?? null }));
  }

  /** v1501: hipóteses registradas antes do login (área comum 'local') vão uma vez para a conta que entrou.
   * Sem duplicar (hash de origem e id) e sem perder (a área comum só é apagada depois que a conta gravou tudo). */
  function migrarDeLocal(uid) {
    if (!uid || uid === 'local') return { ok: false, motivo: 'sem_conta' };
    const origem = ler('local');
    if (!origem.length) return { ok: true, movidos: 0, ignorados: 0 };
    const destino = ler(uid);
    const jaH = new Set(destino.map((x) => x.migrado?.h).filter(Boolean));
    const chaveDe = (x) => (x.tipo === 'hipotese' ? 'h:' + x.id : x.tipo === 'conferencia' ? 'c:' + x.ref + ':' + x.em : null);
    const jaK = new Set(destino.map(chaveDe).filter(Boolean));
    let movidos = 0, ignorados = 0;
    for (const x of origem) {
      const k = chaveDe(x);
      if (jaH.has(x.h) || (k && jaK.has(k))) { ignorados++; continue; }
      const { seq, prev, h, ...corpoOrig } = x;
      // o selo da área comum vira um registro de contagens (o selo da conta é sempre o primeiro da lista)
      const rec = x.tipo === 'selo' ? { tipo: 'contagens_migradas', contagens: x.contagens || {} } : corpoOrig;
      anexar({ ...rec, migrado: { de: 'local', seq: seq ?? null, h: h || null, em: Date.now() } }, uid);
      if (!gravou) return { ok: false, motivo: 'sem_espaco', movidos, ignorados };
      jaH.add(x.h); if (k) jaK.add(k); movidos++;
    }
    try { w.localStorage?.removeItem(chaveLS('local')); } catch {}
    return { ok: true, movidos, ignorados };
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pct = (x) => (fin(x) ? (x > 0 ? '+' : '') + String(x.toFixed(2)).replace('.', ',') + '%' : '');
  /** Bloco para a tela da Rádio: hipóteses de hoje e o placar. */
  function html(o = {}) {
    const hoje = lista({ dia: o.dia || new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10) }, o.dono);
    const pl = placar(o.dono).find((x) => x.chave === 'geral');
    if (!hoje.length && !pl) return '';
    const li = hoje.slice(0, 8).map((h) => `<li style="padding:6px 0;border-bottom:1px solid rgba(148,163,184,.18);overflow-wrap:anywhere"><b>${esc(h.programa)} ${esc(h.hora)}</b> · ${esc(h.ativo)}: ${esc(h.hipotese)}<small style="display:block;opacity:.85">Confirma com ${esc(h.confirma.direcao)} de ${esc(String(h.confirma.pct).replace('.', ','))}%; invalida com ${esc(h.invalida.direcao)} de ${esc(String(h.invalida.pct).replace('.', ','))}%. <span class="rh-st rh-${esc(h.status)}">${esc(STATUS[h.status])}${h.conferida?.retornoPct != null ? ' (' + esc(pct(h.conferida.retornoPct)) + ')' : ''}</span></small></li>`).join('');
    const pv = pl ? `<p class="mut sm">Placar da Rádio: ${pl.confirmado} confirmadas, ${pl.parcialmente_confirmado} parciais, ${pl.invalidado} invalidadas, ${pl.sem_dados} sem dados, ${pl.aberto} em aberto. ${pl.taxa != null ? 'Taxa de acerto ' + String(pl.taxa).replace('.', ',') + '%.' : esc(pl.aviso || '')}</p>` : '';
    return `<details class="rh1492" style="margin:8px 0 0"><summary style="cursor:pointer;min-height:40px;line-height:40px">Hipóteses da Rádio (${hoje.length} hoje)</summary>${li ? `<ul style="list-style:none;margin:0;padding:0">${li}</ul>` : '<p class="mut sm">Nenhuma hipótese registrada hoje.</p>'}${pv}<p class="mut sm">Conferidas com preço posterior ao registro. Acerto mostra coincidência, não prova que a análise causou o movimento.</p></details>`;
  }

  return Object.freeze({ VERSAO, EDICOES, STATUS, AMOSTRA_MIN, ativo, condicao, registrar, conferir, lista, placar, memoriaDoDia, verificar, html, migrarDeLocal, _limpar: (u) => { try { w.localStorage?.removeItem(chaveLS(u || dono())); } catch {} } });
});
;
