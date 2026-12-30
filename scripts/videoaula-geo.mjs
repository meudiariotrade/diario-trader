/* v1808 — Aula de geopolítica em vídeo: o texto da aula (GET /v1/aulas-geo?id=) vira roteiro de videoaula, sem IA nova.
 * A voz lê o próprio texto da aula, seção por seção; a tela mostra o título e a lista do que está sendo falado.
 * A tabela de preços fica só no texto: o vídeo não fala número de mercado, que envelhece em minutos.
 * O roteiro é feito uma única vez e guardado no ramo aulas-voz (geo/<id>.json), para a voz nunca mudar depois de gravada. */
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), { falar, LIMITE } = req('./gerar-videoaula.cjs');

export const VERSAO_VIDEO_GEO = 1808, ITENS_TELA = 6;
const limpo = (t) => String(t ?? '').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
const ponto = (t) => (/[.!?…:]$/.test(t) ? t : t + '.');
/** Linha curta para a tela: a primeira frase, cortada numa palavra. */
export function curto(t, n = 80) { const s = limpo(t).split(/(?<=[.!?])\s/)[0].replace(/[.:;,]$/, ''); if (s.length <= n) return s; const c = s.slice(0, n), i = c.lastIndexOf(' '); return (i > n * 0.5 ? c.slice(0, i) : c).replace(/[,;:]$/, '') + '…'; }
/** Divide um parágrafo longo demais para um áudio, nas frases. */
function partes(t, max) { if (t.length <= max) return [t]; const o = []; let c = ''; for (const f of t.split(/(?<=[.!?])\s+/)) { if (c && (c + ' ' + f).length > max) { o.push(c); c = f; } else c = c ? c + ' ' + f : f; } if (c) o.push(c); return o.flatMap((x) => (x.length > max ? x.match(new RegExp('.{1,' + max + '}(\\s|$)', 'g')).map((y) => y.trim()) : [x])); }

/** Uma linha de tabela vira uma fala. A tabela de preços não entra. */
function linhaTabela(cab, l) {
  const c = cab.map((x) => limpo(x).toLowerCase()), v = l.map(limpo), tem = (x) => x && x !== '—';
  if (c.includes('último preço')) return null;
  if (c[1] === 'o que diz querer') return { item: v[0], d: [ponto(v[0]), tem(v[1]) && ponto('O que diz querer: ' + v[1]), tem(v[2]) && ponto('O que tem em jogo: ' + v[2])].filter(Boolean).join(' ') };
  if (c[1] === 'efeito') { const e = v[1].toLowerCase() === 'incerto' ? 'efeito incerto' : v[1].toLowerCase(); return { item: v[0] + ': ' + v[1].toLowerCase(), d: v[0] + ': ' + e + '.' + (tem(v[2]) ? ' ' + ponto(v[2]) : '') }; }
  if (c[1] === 'por onde o fato chega') return { item: v[0], d: [ponto(v[0]), tem(v[1]) && ponto('Por onde o fato chega: ' + v[1]), tem(v[2]) && ponto('O que pode acontecer: ' + v[2])].filter(Boolean).join(' ') };
  return { item: v[0], d: v.filter(tem).map(ponto).join(' ') };
}

/** Seção do capítulo → grupos de tela: { titulo, itens: [{ item, d }] }. */
function grupos(sec) {
  const nome = limpo(sec.t).replace(/^\d+\.\s*/, ''), gs = [{ h: null, itens: [] }]; let pular = false;
  const poe = (item, d) => { d = limpo(d); if (d.length > 1 && !pular) gs.at(-1).itens.push({ item: limpo(item), d }); };
  for (const b of sec.b || []) {
    if (b.h) { pular = /^como os mercados estavam/i.test(limpo(b.h)); if (!pular) gs.push({ h: limpo(b.h), itens: [] }); continue; }
    if (b.p) poe(curto(b.p), b.p);
    else if (b.ul) for (const x of b.ul) { const m = /^\*\*([^*]+?):?\*\*:?\s*/.exec(String(x)); poe(m ? m[1] : curto(x), x); }
    else if (b.ol) for (const x of b.ol) poe(curto(x), x);
    else if (b.tb) { const [cab, ...ls] = b.tb; for (const l of ls) { const r = linhaTabela(cab, l); if (r) poe(r.item, r.d); } }
    else if (b.av) { if (!/\d/.test(b.av)) poe(curto(b.av), b.av); } // aviso com data ou preço fica só no texto
    else if (b.q) poe(curto(b.q), 'Pergunta: ' + ponto(limpo(b.q)) + ' Resposta: ' + ponto(limpo(b.a)));
  }
  /* Cabeçalho seguido de um só parágrafo (os períodos da história): vira um item da lista da seção. */
  const o = []; let solto = null;
  for (const g of gs) {
    if (!g.itens.length) continue;
    if (g.h && g.itens.length === 1) { if (!solto) o.push((solto = { titulo: nome, itens: [] })); solto.itens.push({ item: g.h, d: ponto(g.h) + ' ' + g.itens[0].d }); continue; }
    solto = null; const it = g.itens.map((x, i) => (i === 0 && g.h ? { ...x, d: ponto(g.h) + ' ' + x.d } : x)); o.push({ titulo: g.h || nome, itens: it });
  }
  return { nome, o };
}

/** Roteiro no formato de src/studies/videoaulas/<id>.json (o mesmo player e a mesma voz das videoaulas). */
export function roteiroGeo(aula) {
  const cap = aula?.cap; if (!cap?.secoes?.length || !/^geo-\d{8}-[a-z0-9-]+$/.test(aula.id || '')) throw Error('aula sem capítulo');
  const max = LIMITE - 60, blocos = [], fala = (d, t) => { const f = falar(d); return f === d ? { d, t } : { d, f, t }; }, n = (b) => b.f.reduce((s, x) => s + (x.f || x.d).length + 1, 0);
  const ev = aula.evento || {}, jn = ev.n || (ev.fontes || []).length;
  blocos.push({ t: 'Abertura', f: [fala(ponto('Aula de geopolítica: ' + limpo(aula.titulo)) + (aula.subtitulo ? ' ' + ponto(limpo(aula.subtitulo)) : ''), { k: 'tit', t: limpo(aula.titulo), s: limpo(aula.subtitulo || '') }),
    fala('Esta aula foi escrita por inteligência artificial' + (ev.n ? ', a partir de ' + ev.n + ' jornais' : jn ? ', a partir de ' + jn + ' fontes de notícias e de análise' : '') + '. Ela separa o que é fato, o que é interpretação e o que ainda não se sabe, e não diz qual lado está certo.', {})] });
  for (const sec of cap.secoes) {
    if (/^fontes$/i.test(limpo(sec.t))) continue;
    const { nome, o } = grupos(sec); let b = null, tela = null, naTela = 0;
    const novo = (cont) => { b = { t: nome + (cont ? ' (continuação)' : ''), f: [] }; blocos.push(b); tela = null; };
    novo(false);
    for (const g of o) {
      tela = null;
      for (const x of g.itens) for (const [k, d] of partes(x.d, max - 40).entries()) {
        const item = k ? x.item + ' (cont.)' : x.item, tam = (falar(d)).length + 1;
        if (b.f.length && n(b) + tam > max) novo(true);
        if (!tela || naTela >= ITENS_TELA) { tela = g.titulo; naTela = 1; b.f.push(fala(d, { k: 'lis', t: g.titulo, i: [item] })); }
        else { naTela++; b.f.push(fala(d, { i: [item] })); }
      }
    }
    if (!b.f.length) blocos.pop();
  }
  const ult = blocos.at(-1); if (ult && n(ult) + 80 < max) ult.f.push(fala('Fim da aula. As fontes estão no texto, logo abaixo do vídeo.', {})); else blocos.push({ t: 'Fim', f: [fala('Fim da aula. As fontes estão no texto, logo abaixo do vídeo.', { k: 'tit', t: 'Fim da aula', s: 'As fontes estão no texto, logo abaixo do vídeo.' })] });
  for (const b of blocos) { if (!b.f[0]?.t?.k) throw Error('bloco sem tela: ' + b.t); if (n(b) > LIMITE) throw Error('bloco longo demais: ' + b.t); }
  const fontes = [...new Set((ev.fontes || []).map((f) => limpo(f.nome)).filter(Boolean))].slice(0, 8);
  return { v: 1, id: aula.id, titulo: limpo(aula.titulo), curso: 'geopolitica', capitulo: aula.id, geo: VERSAO_VIDEO_GEO, fontes: fontes.length ? fontes : ['Jornais citados no texto da aula'], blocos, velas: {} };
}

/** Busca as aulas novas na rota e guarda o roteiro de cada uma em <pasta>/geo/. Nunca reescreve um roteiro já guardado. */
export async function guardarGeo(pasta, { fs, path, fetch = globalThis.fetch, url = 'https://diario-trader.lucianosilva43567.workers.dev/v1/aulas-geo', log = () => {} }) {
  const dir = path.join(pasta, 'geo'); fs.mkdirSync(dir, { recursive: true }); let novos = 0;
  try {
    const l = await fetch(url, { signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : null));
    for (const a of (l?.aulas || []).slice(0, 30)) {
      if (!/^geo-\d{8}-[a-z0-9-]+$/.test(a?.id || '') || fs.existsSync(path.join(dir, a.id + '.json'))) continue;
      try { const j = await fetch(url + '?id=' + encodeURIComponent(a.id), { signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : null)); if (!j?.aula) continue; fs.writeFileSync(path.join(dir, a.id + '.json'), JSON.stringify(roteiroGeo(j.aula))); novos++; log('roteiro novo', a.id); }
      catch (e) { log('roteiro', a.id, e.message); }
    }
  } catch (e) { log('aulas de geopolítica fora do ar:', e.message); }
  const aulas = {}; for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) try { aulas[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch {}
  return { aulas, novos };
}
