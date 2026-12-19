#!/usr/bin/env node
// v1628: Jornal em imagem do Trend Template de Minervini (S&P 500) para o Telegram.
// Lê dados-publicos/minervini-sp500.json (varredura do GitHub Actions), monta a página e tira a foto com o Chromium.
// --arquivo=saida.png só gera a imagem; --enviar manda ao grupo do Telegram (TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID).
// Zero Supabase.
import fs from 'node:fs';
import path from 'node:path';

const ARG = Object.fromEntries(process.argv.slice(2).map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const URL_DADOS = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/minervini-sp500.json';
const MARCA = (process.env.PUB_MARCA || 'Diário de Trader').trim();

export const NOMES = { AAPL: 'Apple', MSFT: 'Microsoft', NVDA: 'Nvidia', GOOGL: 'Google', AMZN: 'Amazon', META: 'Meta', TSLA: 'Tesla' };
export const LINHAS = [
  ['Preço acima da MM50', 'o preço manda nas médias'],
  ['MM50 acima da MM150', 'curta acima da média'],
  ['MM150 acima da MM200', 'média acima da longa'],
  ['Preço acima da MM200', 'tendência longa de alta'],
  ['MM200 subindo há 1 mês', '21 pregões ou mais'],
  ['30% ou mais acima da mínima de 52 semanas', 'saiu do fundo'],
  ['No máximo 25% abaixo da máxima de 52 semanas', 'perto do topo'],
  ['Força relativa 70+ no S&P 500', 'sobe mais que 70% das ações']
];
const CURTO = ['o preço acima da MM50', 'a MM50 acima da MM150', 'a MM150 acima da MM200', 'o preço acima da MM200', 'a MM200 subindo', 'a distância da mínima', 'a distância da máxima', 'a força relativa'];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n2 = v => Number.isFinite(Number(v)) && v !== null ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
const n1 = v => Number.isFinite(Number(v)) && v !== null ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—';
const dataBr = iso => /^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) : '—';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function detalhe(a, i) {
  if (i === 5) return a.acimaMin != null ? '+' + n1(a.acimaMin) + '%' : '';
  if (i === 6) return a.abaixoMax != null ? '−' + n1(a.abaixoMax) + '%' : '';
  if (i === 7) return a.rs != null ? 'FR ' + a.rs : '';
  return '';
}
const nomesFalta = a => (a.c || []).map((ok, i) => ok ? null : LINHAS[i][0]).filter(Boolean);

export function manchetes(mag) {
  const v = mag.filter(a => a.score != null);
  const melhor = [...v].sort((x, y) => y.score - x.score || (y.rs ?? 0) - (x.rs ?? 0))[0];
  const pior = [...v].sort((x, y) => x.score - y.score || (y.abaixoMax ?? 0) - (x.abaixoMax ?? 0))[0];
  const tit = a => {
    const nm = NOMES[a.t] || a.t, f = nomesFalta(a);
    if (a.score === 8) return nm + ' passa nas 8';
    if (f.length === 1) return nm + ': falta só ' + CURTO[(a.c || []).findIndex(x => !x)];
    if (a.preco < a.mm50 && a.preco < a.mm150 && a.preco < a.mm200) return nm + ': as três médias acima do preço';
    return nm + ': ' + a.score + ' de 8';
  };
  const nota = a => {
    const f = nomesFalta(a);
    if (f.length === 1 && f[0] === 'Preço acima da MM50') return 'Fechar acima de ' + n2(a.mm50) + ' completa as 8';
    if (f.length === 1 && !a.c?.[7] && a.rs != null) return 'Força relativa ' + a.rs + ', precisa de 70';
    if (a.abaixoMax != null && a.abaixoMax > 25) return n1(a.abaixoMax) + '% abaixo da máxima de 52 semanas';
    return a.score + ' de 8 condições';
  };
  return { melhor, pior, tit, nota };
}

export function svgGrafico(g, nota) {
  if (!g || !Array.isArray(g.c) || g.c.length < 20) return '<div class="semgraf">Sem velas suficientes</div>';
  const W = 400, H = 210, PL = 6, PR = 56, PT = 10, PB = 22;
  const vals = [...g.h, ...g.l, ...g.m50, ...g.m150, ...g.m200].filter(Number.isFinite);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * .06; lo -= pad; hi += pad;
  const n = g.c.length, bw = (W - PL - PR) / n;
  const x = i => PL + bw * (i + .5), y = v => PT + (hi - v) / (hi - lo) * (H - PT - PB);
  let velas = '';
  for (let i = 0; i < n; i++) {
    const up = g.c[i] >= g.o[i], cor = up ? '#3f8f5f' : '#c0504d';
    const yo = y(g.o[i]), yc = y(g.c[i]);
    velas += `<line x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${y(g.h[i]).toFixed(1)}" y2="${y(g.l[i]).toFixed(1)}" stroke="${cor}" stroke-width="0.7"/>`;
    velas += `<rect x="${(x(i) - bw * .35).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${Math.max(.8, bw * .7).toFixed(1)}" height="${Math.max(.6, Math.abs(yc - yo)).toFixed(1)}" fill="${up ? '#f4efe3' : cor}" stroke="${cor}" stroke-width="0.6"/>`;
  }
  const linha = (arr, cor) => { const pts = arr.map((v, i) => Number.isFinite(v) ? x(i).toFixed(1) + ',' + y(v).toFixed(1) : null).filter(Boolean); return pts.length > 1 ? `<polyline points="${pts.join(' ')}" fill="none" stroke="${cor}" stroke-width="1.6"/>` : ''; };
  // eixo de meses
  let meses = '', ult = '';
  g.d.forEach((d, i) => { const m = d.slice(5, 7); if (m !== ult) { ult = m; if (i > 2) meses += `<text x="${x(i).toFixed(1)}" y="${H - 6}" font-size="9" fill="#8a8476" text-anchor="middle">${MESES[Number(m) - 1]}</text>`; } });
  const ultimo = g.c.at(-1);
  // rótulos das médias sem sobreposição
  const labs = [[g.m50, '#d98c2b', 'MM50'], [g.m150, '#3c6fb4', 'MM150'], [g.m200, '#7a4fa3', 'MM200']].map(([a, c, t]) => ({ a, c, t, yy: y(a.at(-1)) })).sort((p, q) => p.yy - q.yy);
  for (let i = 1; i < labs.length; i++) if (labs[i].yy - labs[i - 1].yy < 22) labs[i].yy = labs[i - 1].yy + 22;
  const excesso = labs.length ? labs.at(-1).yy + 14 - (H - PB) : 0;
  if (excesso > 0) labs.forEach(l => { l.yy -= excesso; });
  const rots = labs.map(l => Number.isFinite(l.a.at(-1)) ? `<text x="${W - PR + 3}" y="${(l.yy + 3).toFixed(1)}" font-size="8.5" fill="${l.c}" font-weight="700">${l.t}</text><text x="${W - PR + 3}" y="${(l.yy + 12).toFixed(1)}" font-size="8.5" fill="${l.c}">${n2(l.a.at(-1))}</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg">
    ${velas}${linha(g.m200, '#7a4fa3')}${linha(g.m150, '#3c6fb4')}${linha(g.m50, '#d98c2b')}
    <circle cx="${x(n - 1).toFixed(1)}" cy="${y(ultimo).toFixed(1)}" r="4" fill="none" stroke="#c0504d" stroke-width="1.5"/>
    ${rots}${meses}
    ${nota ? `<text x="${PL + 8}" y="${PT + 12}" font-size="10.5" fill="#c0504d" font-weight="700">${esc(nota)}</text>` : ''}
  </svg>`;
}

export function htmlJornal(d) {
  const mag = Object.keys(NOMES).map(t => d.ativos.find(a => a.t === t)).filter(Boolean).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const { melhor, pior, tit, nota } = manchetes(mag);
  const oito = d.ativos.filter(a => a.score === 8);
  const grupos = (d.setores || []).map(s => ({ ...s, itens: s.tickers.map(t => oito.find(a => a.t === t)).filter(Boolean).sort((a, b) => (a.abaixoMax ?? 99) - (b.abaixoMax ?? 99)) }));
  const principais = grupos.slice(0, 4), resto = grupos.slice(4);
  const fech = dataBr(d.fechamento);
  const cel = (a, i) => { const ok = !!a.c?.[i]; return `<td><span class="b ${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'}</span><small>${esc(detalhe(a, i))}</small></td>`; };
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;background:#f4efe3;font-family:"Noto Sans","DejaVu Sans",Arial,sans-serif;color:#3b372f}
.pg{width:900px;padding:30px 34px 26px;background:#f4efe3}
.top{display:flex;justify-content:space-between;gap:18px;align-items:flex-start}
h1{margin:0;font-size:52px;line-height:1;color:#2f6b4f;font-weight:900;letter-spacing:-.5px}
.sub{color:#b5533c;font-size:19px;margin:4px 0 10px;font-weight:700}
.lead{font-size:16px;margin:0 0 4px;font-weight:600}.lead2{font-size:13.5px;margin:0;border-left:3px solid #b5533c;padding-left:8px;color:#5b554a}
.nota{background:#dfe9d9;border:1px solid #c5d6bd;padding:10px 14px;width:250px;font-size:13px;box-shadow:2px 3px 0 rgba(0,0,0,.06);transform:rotate(1deg)}
.nota b{color:#2f6b4f;display:block;margin-bottom:4px;font-size:14px}
.sec{display:inline-block;background:#dfe9d9;color:#2f6b4f;font-weight:800;font-size:16px;padding:4px 10px;margin:22px 0 8px;border-radius:2px}
.sec.r{background:#f2d9cf;color:#9b3f2b}
table{width:100%;border-collapse:collapse;background:#fbf8f1;font-size:13px}
thead th{font-weight:800;font-size:14px;padding:8px 2px 6px;border-bottom:2px solid #2f6b4f;text-align:center}
thead th small{display:block;color:#8a8476;font-weight:500;font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap}
thead th.l{text-align:left;font-size:11px;color:#8a8476;font-weight:500;vertical-align:bottom}
tbody tr:nth-child(odd){background:#eef2e6}
td{padding:6px 2px;text-align:center;vertical-align:middle}
td.l{text-align:left;padding-left:8px;font-weight:700;font-size:13px}td.l small{display:block;font-weight:400;color:#8a8476;font-size:10.5px}
td.l i{display:inline-flex;width:18px;height:18px;border-radius:50%;background:#2f6b4f;color:#fff;font-style:normal;font-size:11px;align-items:center;justify-content:center;margin-right:6px}
.b{display:inline-flex;width:22px;height:22px;border-radius:50%;align-items:center;justify-content:center;font-weight:900;font-size:13px}
.b.ok{background:#2f6b4f;color:#fff}.b.no{background:#f2d9cf;color:#b5533c;font-size:12px}
td small{display:block;font-size:10px;color:#8a8476;font-variant-numeric:tabular-nums;margin-top:1px}
tfoot td{border-top:2px solid #2f6b4f;font-size:24px;font-weight:800;color:#b5533c;padding:8px 2px}
tfoot td.l{font-size:14px;color:#3b372f}
.gr{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.gr .cx{background:#fbf8f1;padding:6px 6px 2px}
.gr .leg{font-size:10px;color:#8a8476;margin-top:2px}
.st{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.st .cx{background:#fbf8f1;padding:8px 10px}
.st h4{margin:0 0 6px;font-size:13.5px;color:#2f6b4f}
.st div.it{display:flex;justify-content:space-between;font-size:12px;border-bottom:1px dotted #d8d1c2;padding:2px 0;font-variant-numeric:tabular-nums}
.st div.it span:last-child{color:#8a8476}
.resto{font-size:12px;margin-top:8px;color:#5b554a}
ol{margin:0;padding-left:20px;font-size:13px;line-height:1.55}
.fn{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}
.fn div{background:#fbf8f1;padding:8px 10px;border-top:3px solid #2f6b4f}
.fn div.r{border-top-color:#b5533c}
.fn b{display:block;font-size:26px;color:#2f6b4f;font-variant-numeric:tabular-nums}.fn div.r b{color:#b5533c}
.fn span{font-size:12px;font-weight:700}.fn small{display:block;font-size:10.5px;color:#8a8476;margin-top:2px}
table.sp{font-size:12.5px}table.sp th{font-size:11px;color:#8a8476;font-weight:700;padding:6px 4px;border-bottom:2px solid #2f6b4f;text-align:right}
table.sp th:first-child,table.sp td:first-child{text-align:left;padding-left:8px}
table.sp td{text-align:right;padding:5px 4px;font-variant-numeric:tabular-nums}
table.sp td:first-child b{display:block;font-size:13px}table.sp td:first-child small{color:#8a8476;font-size:10.5px}
table.sp td.ok{color:#2f6b4f;font-weight:700}table.sp td.no{color:#b5533c}
.rod{margin-top:16px;font-size:11px;color:#8a8476;display:flex;justify-content:space-between}
</style></head><body><div class="pg">
<div class="top"><div>
<h1>Modelo de Tendência</h1>
<div class="sub">Trend Template de Mark Minervini · S&amp;P 500</div>
<p class="lead">Antes de comprar, a ação passa por 8 condições de preço. Faltou uma, ele não olha.</p>
<p class="lead2">Ele escreve que, se a ação não cumpre as 8, nem um ótimo balanço salva.</p>
</div><div class="nota"><b>Mark Minervini</b>· Campeão do US Investing Championship<br>· 1997: +155%<br>· 2021: +334,8%</div></div>

<div class="sec">As Sete Magníficas nas 8 condições</div>
<table><thead><tr><th class="l">Fechamento de ${esc(fech)}</th>${mag.map(a => `<th>${esc(NOMES[a.t])}<small>US$ ${n2(a.preco)}</small></th>`).join('')}</tr></thead>
<tbody>${LINHAS.map((l, i) => `<tr><td class="l"><i>${i + 1}</i>${esc(l[0])}<small>${esc(l[1])}</small></td>${mag.map(a => cel(a, i)).join('')}</tr>`).join('')}</tbody>
<tfoot><tr><td class="l">Passa em quantas</td>${mag.map(a => `<td>${a.score ?? '—'}</td>`).join('')}</tr></tfoot></table>

<div class="gr">
<div><div class="sec">${esc(tit(melhor))}</div><div class="cx">${svgGrafico(melhor.graf, nota(melhor))}<div class="leg">${esc(NOMES[melhor.t])} diário · velas com MM50 (laranja), MM150 (azul) e MM200 (roxo)</div></div></div>
<div><div class="sec r">${esc(tit(pior))}</div><div class="cx">${svgGrafico(pior.graf, nota(pior))}<div class="leg">${esc(NOMES[pior.t])} diário · velas com MM50 (laranja), MM150 (azul) e MM200 (roxo)</div></div></div>
</div>

<div class="sec">No S&amp;P 500, ${Number(d.passam8)} ações passam nas 8</div>
<p class="lead2" style="margin-bottom:8px">Fechamento de ${esc(fech)}, ${Number(d.comDados)} ações lidas. O número ao lado é quanto falta para a máxima de 52 semanas.</p>
<div class="st">${principais.map(g => `<div class="cx"><h4>${esc(g.setor)} · ${g.n}</h4>${g.itens.slice(0, 7).map(a => `<div class="it"><span>${esc(a.t)}</span><span>${n1(a.abaixoMax)}%</span></div>`).join('')}${g.itens.length > 7 ? `<div class="it"><span>+${g.itens.length - 7}</span><span></span></div>` : ''}</div>`).join('')}</div>
${resto.length ? `<div class="resto"><b>Outros setores:</b> ${resto.map(g => esc(g.setor) + ' (' + g.itens.map(a => esc(a.t)).join(', ') + ')').join(' · ')}</div>` : ''}

${d.sepa ? blocoSepa(d) : `<div class="sec r">A segunda etapa corta quase todas</div>
<ol><li>Minervini escreve que cerca de 95% das ações que passam nas 8 caem na etapa seguinte: lucro, receita e margens.</li>
<li>A lista serve para separar candidatas. Nenhuma delas passou ainda pela segunda etapa.</li>
<li>A condição 8 usa aqui a força relativa de 12 meses contra o próprio S&amp;P 500 (40% 3 meses, 20% 6, 9 e 12), não a nota do Investor's Business Daily.</li></ol>`}
<div class="rod"><span>${esc(MARCA)} · dados diários do Yahoo Finance, sujeitos a atraso</span><span>Não é recomendação de compra</span></div>
</div></body></html>`;
}

const pct = v => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v)) + '%';
function lucroTxt(f) { return f?.lucroStatus === 'virou_lucro' ? 'virou lucro' : pct(f?.lucro); }
// v1629: as etapas do SEPA depois das 8 condições (lucro e receita, ponto de compra, mercado).
export function blocoSepa(d) {
  const sp = d.sepa, fu = sp.funil, m = sp.mercado || {};
  const oito = d.ativos.filter(a => a.score === 8 && a.sepa);
  const completas = oito.filter(a => a.sepa.completo).sort((a, b) => (b.sepa.fund.lucro ?? 0) - (a.sepa.fund.lucro ?? 0));
  const perto = oito.filter(a => !a.sepa.completo && a.sepa.etapas[1]).sort((a, b) => Math.abs(a.sepa.entrada.distPivo ?? 99) - Math.abs(b.sepa.entrada.distPivo ?? 99));
  const linhas = (completas.length ? completas : perto).slice(0, 8);
  const titulo = completas.length ? `Passam no SEPA completo: ${completas.length}` : 'Ninguém passa em tudo hoje. Lucro e receita bons, esperando o ponto de compra:';
  const mTxt = m.ok == null ? 'sem dados do índice' : m.ok ? 'S&P 500 acima das MM50 e MM200' : m.motivo;
  return `<div class="sec">O SEPA completo: de ${fu.trendTemplate} para ${fu.completo}</div>
<div class="fn">
<div><span>1 · Trend Template</span><b>${fu.trendTemplate}</b><small>as 8 condições de preço</small></div>
<div><span>2 · Lucro e receita</span><b>${fu.fundamentos}</b><small>último trimestre na SEC${fu.semFundamentos ? ' · ' + fu.semFundamentos + ' sem balanço' : ''}</small></div>
<div><span>3 · Ponto de compra</span><b>${fu.pontoCompra}</b><small>base apertando, perto do pivô</small></div>
<div class="${m.ok ? '' : 'r'}"><span>4 · Mercado</span><b>${fu.completo}</b><small>${esc(mTxt)}</small></div>
</div>
${linhas.length ? `<p class="lead2" style="margin-bottom:6px">${esc(titulo)}</p>
<table class="sp"><thead><tr><th>Ação</th><th>Lucro</th><th>Receita</th><th>Contrações</th><th>Pivô</th>${completas.length ? '<th>Entrada</th><th>Stop</th><th>Alvo</th>' : ''}</tr></thead><tbody>
${linhas.map(a => { const f = a.sepa.fund, e = a.sepa.entrada, p = a.plano || {}; return `<tr><td><b>${esc(a.t)}${a.sepa.setorLider ? ' ★' : ''}</b><small>${esc(a.setor)}${a.sepa.completo ? '' : ' · ' + esc(a.sepa.motivo)}</small></td>
<td class="ok">${esc(lucroTxt(f))}</td><td class="ok">${esc(pct(f.receita))}</td><td class="${e.vcp ? 'ok' : 'no'}" style="white-space:nowrap">${esc((e.contracoes || []).slice(-3).map(x => n1(x)).join(' › ') || '—')}</td><td class="${e.naZona ? 'ok' : 'no'}">${esc(pct(e.distPivo))}</td>
${completas.length ? `<td>${n2(p.entrada)}</td><td>${n2(p.stop)}</td><td>${n2(p.alvo)}</td>` : ''}</tr>`; }).join('')}
</tbody></table>` : `<p class="lead2">Nenhuma das ${fu.trendTemplate} tem lucro e receita no ritmo que ele pede neste trimestre.</p>`}
<ol style="margin-top:10px"><li>Lucro por ação pelo menos +${sp.regras.lucroMin}% e receita +${sp.regras.receitaMin}% no último trimestre, contra o mesmo trimestre do ano anterior, com o lucro acelerando ou a margem melhorando. Dados da SEC.</li>
<li>Base com 2 a 6 contrações cada vez menores (a última até ${sp.regras.vcpUltimaMax}%), volume secando e preço até ${sp.regras.pivoMax}% do pivô, que é a máxima de onde partiu a última contração. Stop no máximo 8% abaixo da entrada e alvo em 2,5 vezes o risco.</li>
<li>Só com o S&amp;P 500 em alta. ★ = setor entre os ${sp.regras.setoresLideres} mais fortes. Catalisador, surpresa de lucro e compra de fundos não são verificados aqui.</li></ol>`;
}

export function legenda(d) {
  const mag = Object.keys(NOMES).map(t => d.ativos.find(a => a.t === t)).filter(Boolean).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const top = (d.setores || []).slice(0, 3).map(s => s.setor + ' ' + s.n).join(', ');
  return `<b>Modelo de Tendência de Minervini · S&amp;P 500</b>\nFechamento de ${dataBr(d.fechamento)}: <b>${Number(d.passam8)}</b> de ${Number(d.comDados)} ações passam nas 8 condições (${esc(top)}).${d.sepa ? `\nSEPA completo: <b>${Number(d.sepa.funil.completo)}</b>${d.sepa.funil.completo ? ' (' + esc(d.ativos.filter(a => a.sepa?.completo).map(a => a.t).slice(0, 8).join(', ')) + ')' : ''}. Lucro e receita no ritmo: ${Number(d.sepa.funil.fundamentos)}.` : ''}\nSete Magníficas: ${mag.map(a => esc(NOMES[a.t]) + ' ' + (a.score ?? '—')).join(', ')}.\nNão é recomendação de compra.`;
}

async function renderPng(html) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: 'load' });
    const alt = await page.evaluate(() => document.querySelector('.pg').getBoundingClientRect().height);
    await page.setViewportSize({ width: 900, height: Math.ceil(alt) });
    return await page.screenshot({ type: 'png', fullPage: true });
  } finally { await browser.close(); }
}

async function enviar(png, caption) {
  const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim(), CHAT = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!TOKEN || !CHAT) throw new Error('TELEGRAM_BOT_TOKEN ou TELEGRAM_CHAT_ID ausentes.');
  const fd = new FormData();
  fd.append('chat_id', CHAT); fd.append('caption', caption.slice(0, 1024)); fd.append('parse_mode', 'HTML');
  fd.append('photo', new Blob([png], { type: 'image/png' }), 'minervini-sp500.png');
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.ok) throw new Error(`Telegram sendPhoto falhou (${r.status}): ${j?.description || 'erro'}`);
  return j;
}

async function main() {
  const local = path.resolve(ARG.dados || 'dados-publicos/minervini-sp500.json');
  const d = fs.existsSync(local) ? JSON.parse(fs.readFileSync(local, 'utf8')) : await (await fetch(URL_DADOS, { signal: AbortSignal.timeout(20000) })).json();
  if (!d?.ativos?.length || !Number.isFinite(Number(d.passam8))) throw new Error('Varredura do S&P 500 indisponível.');
  const png = await renderPng(htmlJornal(d));
  if (ARG.arquivo) { fs.writeFileSync(ARG.arquivo, png); console.log('Imagem gravada em ' + ARG.arquivo); }
  if (ARG.enviar) { await enviar(png, legenda(d)); console.log('Enviado ao Telegram.'); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main().catch(e => { console.error(e.message || e); process.exit(1); });
