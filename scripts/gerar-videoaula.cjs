'use strict';
/* v1718 — Videoaulas: cursos/videoaulas/<id>.cjs → src/studies/videoaulas/<id>.json.
 * Confere todo preço marcado contra o pregão da B3 (dados-publicos/curso-casos-b3.json) e leva junto só os dias usados.
 * Uso: node scripts/gerar-videoaula.cjs [id] | --check */
const fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '..'), DE = path.join(RAIZ, 'cursos/videoaulas'), PARA = path.join(RAIZ, 'src/studies/videoaulas');
const B3 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos, LIMITE = 1750;
/** O que a voz lê quando a sigla soaria errado. A legenda mostra o texto original. */
const FALA = [[/BOVA11/g, 'Bova onze'], [/\bWIN\b/g, 'mini-índice'], [/\bWDO\b/g, 'mini-dólar'], [/\bWEG\b/g, 'Végui'], [/Dow Jones/g, 'Dáu Djônes'], [/\bDow\b/g, 'Dáu'], [/Wall Street Journal/g, 'Uól Strít Djôrnal'], [/Pring/g, 'Príng'], [/Rhea/g, 'Rêi'], [/\bR([12])\b/g, 'érre $1'], [/\bS([12])\b/g, 'ésse $1'], [/\bGann\b/g, 'Guén'], [/Coulling/g, 'Cúlin'], [/Osler/g, 'Ósler'], [/\bMIT\b/g, 'ême i tê'], [/Jegadeesh/g, 'Djegadíxi']];
const falar = (t) => FALA.reduce((s, [a, b]) => s.replace(a, b), t);
/** Série de demonstração, em base 100: com semente 0 é o ativo de verdade; com outra, os mesmos dias em ordem sorteada. */
function serie({ origem, semente }) {
  const L = B3[origem], b = L.slice(1).map((x, i) => [1, 2, 3, 4].map((j) => x[j] / L[i][4])); let s = semente >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  if (semente) for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  let p = 100; return b.map((v, i) => { const x = [L[i + 1][0], ...v.map((r) => Math.round(p * r * 100) / 100), 0]; p *= v[3]; return x; });
}
let extra = {};
const dia = (a, d, onde) => { const x = (B3[a] || extra[a])?.find((q) => q[0] === d); if (!x) throw Error(`${onde}: ${a} não tem pregão em ${d}`); return x; };
function montar(id) {
  const v = require(path.join(DE, id + '.cjs')), uso = {}, junta = (a, de, ate) => { const u = (uso[a] ||= [de, ate]); if (de < u[0]) u[0] = de; if (ate > u[1]) u[1] = ate; };
  extra = Object.fromEntries(Object.entries(v.series || {}).map(([k, x]) => [k, serie(x)]));
  const blocos = v.blocos.map((b, n) => {
    let tela = null; const onde = (i) => `${id}, bloco ${n + 1} (${b.t}), fala ${i + 1}`;
    const falas = b.f.map(([d, t], i) => {
      if (!d.trim()) throw Error(onde(i) + ': fala vazia'); if (!tela && !t.k) { const ant = v.blocos[n - 1]?.f.map((x) => x[1]); tela = ant ? ant.reduce((s, x) => (x.k ? { ...x } : { ...s, ...x }), null) : null; if (!tela) throw Error(onde(i) + ': sem desenho'); }
      if (!t.k && ((t.ate || t.l || t.x || t.m) && tela.k !== 'graf' || (t.i && tela.k !== 'lis'))) throw Error(onde(i) + ': a mudança não combina com a tela anterior (' + tela.k + ')');
      tela = t.k ? { ...t } : { ...tela, ...t };
      const marcas = (a, m) => { for (const q of m || []) { const x = dia(a, q.d, onde(i)); if (![1, 2, 3, 4].some((j) => Math.abs(x[j] - q.p) < 0.006)) throw Error(`${onde(i)}: ${a} ${q.d} não negociou ${q.p} na abertura, máxima, mínima ou fechamento (${x.slice(1, 5)})`); } };
      if (tela.k === 'graf') { dia(tela.a, tela.ate, onde(i)); marcas(tela.a, t.m); for (const z of t.l || []) if (z.a) marcas(tela.a, [z.a, z.b].map(([d, p]) => ({ d, p }))); junta(tela.a, tela.de, tela.ate); for (const f of t.x || []) { dia(tela.a, f.de, onde(i)); dia(tela.a, f.ate, onde(i)); } }
      if (tela.k === 'duo') { marcas(tela.a, t.ma); marcas(tela.b, t.mb); junta(tela.a, tela.de, tela.ate); junta(tela.b, tela.de, tela.ate); }
      const f = falar(d); return f === d ? { d, t } : { d, f, t };
    }), n1 = falas.reduce((s, f) => s + (f.f || f.d).length + 1, 0);
    if (n1 > LIMITE) throw Error(`${id}: o bloco "${b.t}" tem ${n1} letras; o limite por áudio é ${LIMITE}`);
    if (b.q && (b.q.o.length < 2 || !b.q.o[b.q.c] || !b.q.e)) throw Error(id + ': pergunta incompleta em ' + b.t);
    return { t: b.t, f: falas, ...(b.q ? { q: b.q } : {}) };
  });
  const velas = Object.fromEntries(Object.entries(uso).map(([a, [de, ate]]) => [a, (B3[a] || extra[a]).filter((x) => x[0] >= de && x[0] <= ate)]));
  return JSON.stringify({ v: 1, id: v.id, titulo: v.titulo, curso: v.curso, capitulo: v.capitulo, fontes: v.fontes, blocos, velas });
}
if (require.main === module) {
  const arg = process.argv.slice(2), check = arg.includes('--check'), ids = arg.filter((x) => !x.startsWith('--')), todos = ids.length ? ids : fs.readdirSync(DE).filter((f) => f.endsWith('.cjs')).map((f) => f.slice(0, -4)); let velho = 0;
  fs.mkdirSync(PARA, { recursive: true });
  for (const id of todos) { const s = montar(id), arq = path.join(PARA, id + '.json'), tem = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : ''; if (check) { if (tem !== s) { velho++; console.error(id + ': rode node scripts/gerar-videoaula.cjs'); } } else { fs.writeFileSync(arq, s); console.log(id, Math.round(s.length / 1024) + ' KB'); } }
  if (velho) process.exit(1);
}
module.exports = { montar, falar, serie, LIMITE };
