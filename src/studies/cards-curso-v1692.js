/* v1692 — mapa mental e cards dos cursos. Tudo é um SVG só: na tela usa as cores do tema; para compartilhar vira PNG no aparelho.
 * O texto vem de cursos/<id>/cards.md. O desenho aumenta a letra e estica as caixas até ocupar a folha: card não sai vazio. */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; else root.DiarioCardsCurso = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const FONTE = "-apple-system,system-ui,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", CORES = ['#3b82f6', '#a855f7', '#10b981', '#ec4899', '#0ea5b7', '#ef4444'];
  const FUNDO = ['#2563eb', '#9333ea', '#047857', '#be185d', '#0e7490', '#b91c1c']; // mesma ordem, escuro o bastante para letra branca (4,5:1)
  const vivas = (C) => (/^#[0-7]/.test(C.tx) ? FUNDO : CORES);
  const FORMATOS = { retrato: ['Card 4:5', 1080, 1350], quad: ['Card 1:1', 1080, 1080], story: ['Stories 9:16', 1080, 1920] };
  const TELA = { bg: 'var(--gf-l1)', l1: 'var(--gf-l2)', l2: 'var(--gf-l3)', bd: 'var(--gf-bd)', tx: 'var(--gf-tx)', tx2: 'var(--gf-tx2)', ac: 'var(--gf-ac)', ink: 'var(--gf-ac-ink)' };
  const ESCURO = { bg: '#1b1c1f', l1: '#24262b', l2: '#2f3238', bd: '#3a3d44', tx: '#f3f2ee', tx2: '#b8b8b4', ac: '#f3f2ee', ink: '#17181b' };
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), n1 = (v) => (+v).toFixed(1);
  /* ---------- medida e quebra de texto ---------- */
  let ctx = null, fam = FONTE, fator = 1; const memo = new Map();
  function largura(t, s, p = 400) {
    t = t.replace(/\d/g, '0'); // algarismo tabular: todo dígito tem a largura do zero
    // Mede no tamanho real: em tela sem subpixel a letra pequena arredonda para mais larga do que a mesma letra a 100 px.
    const z = Math.round(s * 10) / 10 || 1, k = p + '|' + z + fam + t; let v = memo.get(k);
    if (v === undefined) {
      if (!ctx && w.document?.createElement) try { ctx = w.document.createElement('canvas').getContext('2d'); } catch {}
      if (ctx) { const q = z < 6 ? 100 : z; ctx.font = p + ' ' + q + 'px ' + fam; v = (ctx.measureText(t).width / q) * 1.012; } else v = [...t].reduce((a, c) => a + (/[ilj.,:;'|!()ftr ]/.test(c) ? 0.31 : /[mwMW@%]/.test(c) ? 0.86 : /[A-ZÀ-Ú0-9]/.test(c) ? 0.63 : 0.54), 0) * (p > 500 ? 1.05 : 1);
      if (memo.size > 6000) memo.clear(); memo.set(k, v);
    }
    return v * s * fator;
  }
  /** A medida do canvas nem sempre bate com a letra que o navegador desenha (fonte do sistema trocada). Compara uma frase dos dois jeitos e corrige. */
  const AMOSTRA = 'Estrutura: sobe, corrige e supera o topo anterior em 120,06';
  function calibra(onde, fixa) {
    const d = w.document; if (!onde || !d?.createElementNS) return 1; let f = 1;
    try {
      const v = d.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.setAttribute('width', 10); v.setAttribute('height', 10); v.style.cssText = 'position:absolute;visibility:hidden;font-variant-numeric:tabular-nums'; onde.appendChild(v); fator = 1;
      for (const p of [400, 700]) { const t = d.createElementNS('http://www.w3.org/2000/svg', 'text'); t.setAttribute('font-size', 16); t.setAttribute('font-weight', p); if (fixa) t.style.setProperty('font-family', FONTE, 'important'); t.textContent = AMOSTRA; v.appendChild(t); f = Math.max(f, t.getComputedTextLength() / largura(AMOSTRA, 16, p)); }
      v.remove();
    } catch {} return f > 1 && f < 2 ? f : 1;
  }
  function quebra(t, lim, s, p) {
    const o = ['']; for (const q of String(t).replace(/R\$ (?=\d)/g, 'R$\u00a0').replace(/ ([−=÷×+]) /g, ' $1\u00a0').split(' ')) { const j = (o.at(-1) + ' ' + q).trim(); if (o.at(-1) && largura(j, s, p) > lim) o.push(q); else o[o.length - 1] = j; }
    // última linha com uma palavra só: puxa a anterior, se couber
    if (o.length > 1 && !o.at(-1).includes(' ') && o.at(-2).split(' ').length > 2) { const a = o.at(-2).split(' '), x = a.pop() + ' ' + o.at(-1); if (largura(x, s, p) <= lim) { o[o.length - 2] = a.join(' '); o[o.length - 1] = x; } }
    return o;
  }
  /** Texto com quebra: devolve altura e o desenho a partir do topo. */
  function texto(t, lim, s, p, cor, { ent = 1.32, meio = false } = {}) {
    const l = quebra(t, lim, s, p), mx = Math.max(...l.map((q) => largura(q, s, p))); if (mx > lim) s *= lim / mx; /* palavra que não quebra: diminui a letra */ const a = s * ent;
    return { h: l.length * a, n: l.length, svg: (x, y) => '<text font-size="' + n1(s) + '" font-weight="' + p + '" fill="' + cor + '" style="fill:' + cor + '!important;-webkit-text-fill-color:' + cor + '"' + (meio ? ' text-anchor="middle"' : '') + '>' + l.map((q, i) => '<tspan x="' + n1(x) + '" y="' + n1(y + a * i + a / 2 + s * 0.35) + '">' + esc(q) + '</tspan>').join('') + '</text>' };
  }
  const caixa = (x, y, l, h, r, cor, bd) => '<rect x="' + n1(x) + '" y="' + n1(y) + '" width="' + n1(l) + '" height="' + n1(h) + '" rx="' + r + '" fill="' + cor + '"' + (bd ? ' stroke="' + bd + '"' : '') + '/>';
  const folha = (W, H, C, dentro, rot) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n1(W) + ' ' + n1(H) + '" width="' + n1(W) + '" height="' + n1(H) + '" font-family="' + FONTE.replace(/'/g, '') + '" style="font-variant-numeric:tabular-nums" role="img" aria-label="' + esc(rot) + '">' + dentro + '</svg>';

  /* ---------- mapa mental ---------- */
  const falado = (a) => 'Mapa mental de ' + a.titulo + '. ' + a.card.ramos.map(([t, ...f]) => t + ': ' + f.join('; ')).join('. ');
  function ramo(r, L, s, C, cor) {
    const t = texto(r[0], L - s * 1.5, s * 1.08, 700, '#fff', { ent: 1.25 }), hT = t.h + s * 0.8, fs = r.slice(1).map((f) => texto(f, L - s * 1.75, s, 400, C.tx, { ent: 1.28 })), gap = s * 0.5;
    return { hT, h: hT + s * 0.55 + fs.reduce((a, f) => a + f.h + gap, 0) - gap, svg: (x, y) => {
      let o = '', yy = y + hT + s * 0.55; const tx = x + s * 0.55; let ult = yy;
      for (const f of fs) { const m = yy + s * 0.64; o += '<path d="M' + n1(tx) + ' ' + n1(m) + 'h' + n1(s * 0.55) + '" stroke="' + cor + '" stroke-width="2" fill="none"/>' + f.svg(x + s * 1.45, yy); ult = m; yy += f.h + gap; }
      return '<path d="M' + n1(tx) + ' ' + n1(y + hT) + 'V' + n1(ult) + '" stroke="' + cor + '" stroke-width="2" fill="none"/>' + o + caixa(x, y, L, hT, s * 0.5, cor) + t.svg(x + s * 0.75, y + s * 0.4);
    } };
  }
  /** Celular: tronco à esquerda, ramos descendo. */
  function mapaAlto(a, W, C) {
    const s = 15.5, x = 26, L = W - x - 2, c = texto(a.titulo, W - 36, 18, 700, C.ink, { meio: true, ent: 1.25 }), hc = c.h + 22; let y = hc + 20, o = '', tr = '';
    a.card.ramos.forEach((r, i) => { const b = ramo(r, L, s, C, FUNDO[i]), m = y + b.hT / 2; tr += '<path d="M9 ' + n1(hc - 4) + 'V' + n1(m - 12) + 'Q9 ' + n1(m) + ' ' + n1(x) + ' ' + n1(m) + '" stroke="' + FUNDO[i] + '" stroke-width="2.5" fill="none"/>'; o = b.svg(x, y) + o; y += b.h + 22; });
    tr = tr.match(/<path[^>]+>/g).reverse().join('');
    return folha(W, y - 16, C, tr + caixa(1, 0, W - 2, hc, 12, C.ac) + c.svg(W / 2, 11) + o, falado(a));
  }
  /** Folha larga ou imagem: centro no meio, três ramos de cada lado. Devolve altura natural para a letra pedida. */
  function mapaLargo(a, W, C, s, H) {
    const cen = W * 0.2, vao = W * 0.045, L = (W - cen - 2 * vao) / 2, lados = [[0, 1, 2], [3, 4, 5]].map((ix) => ix.map((i) => [i, ramo(a.card.ramos[i], L, s, C, FUNDO[i])])), alt = lados.map((l) => l.reduce((q, [, b]) => q + b.h, 0)), min = Math.max(...alt) + 2 * s * 1.4;
    const lc = cen - s * 1.2, sc = Math.min(s * 1.25, ...a.titulo.split(' ').map((q) => lc / largura(q, 1, 700))), c = texto(a.titulo, lc, sc, 700, C.ink, { meio: true, ent: 1.22 }), hc = c.h + s * 1.8;
    return { min, svg: (x0, y0, HH = H || min) => {
      const cx = x0 + W / 2, cy = y0 + HH / 2; let li = '', o = '';
      lados.forEach((l, k) => { const g = (HH - alt[k]) / 2; let y = y0; if (g > s * 5) { y += (g - s * 5); } const gg = Math.min(g, s * 5); l.forEach(([i, b]) => { const x = k ? x0 + W - L : x0, bx = k ? x : x + L, ex = k ? cx + cen / 2 - 6 : cx - cen / 2 + 6, m = y + b.hT / 2; li += '<path d="M' + n1(ex) + ' ' + n1(cy) + 'C' + n1((ex + bx) / 2) + ' ' + n1(cy) + ' ' + n1((ex + bx) / 2) + ' ' + n1(m) + ' ' + n1(bx) + ' ' + n1(m) + '" stroke="' + FUNDO[i] + '" stroke-width="' + n1(s * 0.16) + '" fill="none"/>'; o += b.svg(x, y); y += b.h + gg; }); });
      return li + caixa(cx - cen / 2, cy - hc / 2, cen, hc, s * 0.8, C.ac) + c.svg(cx, cy - hc / 2 + s * 0.9) + o;
    } };
  }
  function mapaTela(a, W) { if (W < 700) return mapaAlto(a, W, TELA); const m = mapaLargo(a, W, TELA, Math.min(17, 12.5 + W / 260)); return folha(W, m.min, TELA, m.svg(0, 0), falado(a)); }

  /* ---------- blocos do card: cada um mede e desenha para uma letra s; "estica" aceita altura extra ---------- */
  const X = 56, LG = 1080 - 2 * X;
  const topo = (a, g) => (s, C) => { const o = texto((g.curso + ' · capítulo ' + a.n).toUpperCase(), LG, s * 0.72, 600, C.tx2), t = texto(a.titulo, LG, s * g.t, 800, C.tx, { ent: 1.12 }), i = g.ideia && texto(a.card.ideia, LG, s * 1.08, 400, C.tx); const h = o.h + t.h + s * 0.5 + (i ? i.h + s * 0.5 : 0); return { h, svg: (y) => o.svg(X, y) + t.svg(X, y + o.h + s * 0.3) + (i ? i.svg(X, y + o.h + t.h + s * 0.8) : '') }; };
  const rotulo = (t) => (s, C) => { const o = texto(t, LG, s * 1.3, 800, C.tx, { ent: 1.2 }); return { h: o.h, svg: (y) => o.svg(X, y) }; };
  const numeros = (a) => (s, C) => {
    const g = 18, l = (LG - 2 * g) / 3, q = a.card.numeros.map(([v, d], i) => { let z = s * 1.85; const lv = largura(v, z, 800); if (lv > l - s * 1.4) z *= (l - s * 1.4) / lv; return [texto(v, l * 2, z, 800, vivas(C)[i]), texto(d, l - s * 1.4, s * 0.82, 400, C.tx)]; }), hn = Math.max(...q.map(([v]) => v.h)), hd = Math.max(...q.map(([, d]) => d.h)), h = hn + hd + s * 1.5;
    return { h, estica: 0.5, svg: (y, H) => q.map(([v, d], i) => { const x = X + i * (l + g), e = (H - h) / 2; return caixa(x, y, l, H, 18, C.l1, C.bd) + v.svg(x + s * 0.7, y + e + s * 0.6) + d.svg(x + s * 0.7, y + e + s * 0.75 + hn); }).join('') };
  };
  const passos = (a) => (s, C) => {
    const q = a.card.passos.map((p) => texto(p, LG - s * 4.1, s, 400, C.tx)), g = s * 0.5, hs = q.map((t) => Math.max(t.h, s * 1.9) + s * 0.9), h = hs.reduce((x, y) => x + y, 0) + g * 3;
    return { h, estica: 1, svg: (y, H) => { const e = (H - h) / 4; return q.map((t, i) => { const hh = hs[i] + e, m = y + hh / 2, o = caixa(X, y, LG, hh, 18, C.l1, C.bd) + '<circle cx="' + n1(X + s * 1.65) + '" cy="' + n1(m) + '" r="' + n1(s * 0.92) + '" fill="' + FUNDO[i] + '"/>' + texto(String(i + 1), 99, s, 800, '#fff', { meio: true }).svg(X + s * 1.65, m - s * 0.66) + t.svg(X + s * 3.2, m - t.h / 2); y += hh + g; return o; }).join(''); } };
  };
  const exemplo = (a) => (s, C) => {
    const [t, ...r] = a.card.exemplo, fim = r.pop(), T = texto(t, LG - s * 1.8, s * 1.12, 700, C.tx), q = r.map((x) => texto(x, LG - s * 1.8, s, 400, C.tx)), F = texto(fim, LG - s * 1.8, s * 1.08, 700, C.ink), hf = F.h + s * 1.1, h = s * 0.8 + T.h + q.reduce((x, y) => x + y.h + s * 0.9, 0) + s * 0.7 + hf;
    return { h, estica: 1, svg: (y, H) => { const e = (H - h) / (q.length + 2); let o = caixa(X, y, LG, H, 18, C.l1, C.bd), z = y + s * 0.8 + e / 2; o += T.svg(X + s * 0.9, z); z += T.h + s * 0.45 + e / 2; for (const l of q) { o += '<path d="M' + n1(X + s * 0.9) + ' ' + n1(z) + 'H' + n1(X + LG - s * 0.9) + '" stroke="' + C.bd + '"/>' + l.svg(X + s * 0.9, z + s * 0.45 + e / 2); z += l.h + s * 0.9 + e; } return o + '<path d="M' + X + ' ' + n1(y + H - hf) + 'H' + (X + LG) + 'V' + n1(y + H - 18) + 'a18 18 0 0 1 -18 18H' + (X + 18) + 'a18 18 0 0 1 -18 -18Z" fill="' + C.ac + '"/>' + F.svg(X + s * 0.9, y + H - hf + s * 0.55); } };
  };
  const erros = (a, n = 3) => (s, C) => {
    const q = a.card.erros.slice(0, n).map(([e, c]) => [texto(e, LG - s * 3.4, s, 700, C.tx), texto(c, LG - s * 3.4, s, 400, C.tx)]), g = s * 0.5, hs = q.map(([e, c]) => e.h + c.h + s * 1.45), h = hs.reduce((x, y) => x + y, 0) + g * (n - 1);
    return { h, estica: 1, svg: (y, H) => { const ex = (H - h) / n; return q.map(([e, c], i) => { const hh = hs[i] + ex, z = y + s * 0.55 + ex / 2, u = s * 0.34, ix = X + s * 1.3, m1 = z + s * 0.66, m2 = z + e.h + s * 0.35 + s * 0.66, o = caixa(X, y, LG, hh, 18, C.l1, C.bd) + '<path d="M' + n1(ix - u) + ' ' + n1(m1 - u) + 'l' + n1(2 * u) + ' ' + n1(2 * u) + 'm0 ' + n1(-2 * u) + 'l' + n1(-2 * u) + ' ' + n1(2 * u) + '" stroke="#ef4444" stroke-width="' + n1(s * 0.15) + '" stroke-linecap="round" fill="none"/><path d="M' + n1(ix - u * 1.2) + ' ' + n1(m2) + 'l' + n1(u * 0.9) + ' ' + n1(u) + 'l' + n1(u * 1.5) + ' ' + n1(-u * 1.9) + '" stroke="#10b981" stroke-width="' + n1(s * 0.15) + '" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' + e.svg(X + s * 2.5, z) + c.svg(X + s * 2.5, z + e.h + s * 0.35); y += hh + g; return o; }).join(''); } };
  };
  const faixa = (rot, t, cheia = true, resp = '') => (s, C) => { const r = texto(rot, LG, s * 0.78, 700, cheia ? C.ink : C.tx2), q = texto(t, LG - s * 1.8, s * 1.06, cheia || resp ? 700 : 400, cheia ? C.ink : C.tx), a = resp && texto(resp, LG - s * 1.8, s, 400, C.tx), h = r.h + q.h + s * 1.35 + (a ? a.h + s * 0.35 : 0); return { h, estica: 0.4, svg: (y, H) => caixa(X, y, LG, H, 18, cheia ? C.ac : C.l1, cheia ? '' : C.bd) + r.svg(X + s * 0.9, y + (H - h) / 2 + s * 0.55) + q.svg(X + s * 0.9, y + (H - h) / 2 + s * 0.7 + r.h) + (a ? a.svg(X + s * 0.9, y + (H - h) / 2 + s * 1.05 + r.h + q.h) : '') }; };
  const CSSG = (C) => '.cg-a line,.cg-b line{stroke-width:1.2}.cg-a line{stroke:#10b981}.cg-a rect{fill:#10b981}.cg-b line{stroke:#ef4444}.cg-b rect{fill:#ef4444}.cg-n{stroke:' + C.tx2 + ';stroke-dasharray:4 4;stroke-width:1}.cg-e{stroke:' + C.bd + '}.cg-z{fill:' + C.tx2 + ';opacity:.16}.cg-t{font-size:16px;font-weight:700;fill:' + C.tx + ';paint-order:stroke;stroke:' + C.l1 + ';stroke-width:4px;stroke-linejoin:round}.cg-nt,.cg-x{font-size:15.5px;fill:' + C.tx2 + '}.cg-p{fill:' + C.ac + '}.cg-m{fill:none;stroke-width:2.4}.cg-m0{stroke:#3b82f6}.cg-m1{stroke:#a855f7}.cg-m2{stroke:#8d8f94}.cg-f0{fill:#3b82f6}.cg-f1{fill:#a855f7}.cg-f2{fill:#8d8f94}.cg-zero{stroke:' + C.tx2 + ';stroke-width:1.2}';
  const grafico = (g, max = 1) => (s, C) => {
    const m = /<svg viewBox="0 0 ([\d.]+) ([\d.]+)"[^>]*>([\s\S]*?)<\/svg>/.exec(w.DiarioCursos.svg(g)), esc1 = (LG - 48) / m[1], hg = m[2] * esc1, nomes = g.tipo ? (g.s.length > 1 ? g.s.map((q) => q[0]) : []) : Object.keys(g.mm || {}).map((p) => 'Média de ' + p), cl = ['#3b82f6', '#a855f7', '#8d8f94'];
    const cap = texto(g.t + '. ' + (g.tipo ? (g.nota ? g.nota + '.' : g.fonte ? 'Dados reais: ' + g.fonte + '.' : 'Números do exemplo, não são dados reais.') : g.real ? 'Pregões reais da B3, sem ajuste de proventos.' : 'Desenho didático, não é um ativo real.'), LG - 48, s * 0.74, 400, C.tx2), hl = nomes.length ? s * 1.3 : 0, h = hg * max + cap.h + hl + 44;
    return { h, estica: 0.2, svg: (y, H) => { const e = (H - h) / 2, z = max < 1 ? (LG - 48) * (1 - max) / 2 : 0; let x = X + 24, leg = ''; nomes.forEach((q, i) => { leg += caixa(x, y + e + 20 + hg * max + hl * 0.45, 26, 5, 2, cl[i]) + texto(q, 900, s * 0.78, 500, C.tx).svg(x + 34, y + e + 20 + hg * max + hl * 0.45 - s * 0.45); x += 34 + largura(q, s * 0.78, 500) + 32; }); return caixa(X, y, LG, H, 18, C.l1, C.bd) + '<svg x="' + n1(X + 24 + z) + '" y="' + n1(y + e + 18) + '" width="' + n1((LG - 48) * max) + '" height="' + n1(hg * max) + '" viewBox="0 0 ' + m[1] + ' ' + m[2] + '" overflow="visible">' + m[3] + '</svg>' + leg + cap.svg(X + 24, y + e + 26 + hg * max + hl); } };
  };
  /** Junta os blocos: maior letra que cabe; o que sobra vira altura das caixas e respiro. */
  function pagina(W, H, C, blocos, rot, rodape, { cima = X, baixo = X, max = 46 } = {}) {
    const alto = H - cima - baixo - 46, mede = (s) => { const b = blocos.map((f) => f(s, C)); return { b, h: b.reduce((a, q) => a + q.h, 0) + (b.length - 1) * s * 0.75 }; };
    let lo = 18, hi = max; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (mede(m).h <= alto) lo = m; else hi = m; }
    const { b, h } = mede(lo), sobra = Math.max(0, alto - h), gap = lo * 0.75 + Math.min(sobra * 0.25, lo * 1.6 * (b.length - 1)) / Math.max(1, b.length - 1), resto = alto - b.reduce((a, q) => a + q.h, 0) - gap * (b.length - 1), peso = b.reduce((a, q) => a + (q.estica || 0), 0);
    let y = cima, o = caixa(0, 0, W, H, 0, C.bg) + '<style>' + CSSG(C) + '</style>'; for (const q of b) { const hh = q.h + (peso ? resto * (q.estica || 0) / peso : 0); o += q.svg(y, hh); y += hh + gap; }
    const r = texto(rodape, LG, 22, 600, C.tx2); o += '<path d="M' + X + ' ' + (H - baixo - 34) + 'H' + (W - X) + '" stroke="' + C.bd + '"/>' + r.svg(X, H - baixo - 26);
    return { svg: folha(W, H, C, o, rot), W, H, letra: lo, sobra: alto - h, cabe: h <= alto + 0.5 };
  }
  const pe = (a) => 'Diário de Trader · Conteúdo educativo, não é recomendação de investimento';
  function card(a, graf, fmt, C = ESCURO) {
    const [, W, H] = FORMATOS[fmt], c = a.card, g = graf && w.DiarioCursos ? [grafico(graf, fmt === 'quad' ? 0.72 : 1)] : null, tp = topo(a, { t: 1.85, curso: a.curso, ideia: fmt !== 'quad' || !g }), regra = faixa('REGRA PRÁTICA', c.regra), rot = a.titulo + '. ' + c.ideia + ' ' + c.regra;
    if (fmt === 'story') return pagina(W, H, C, g ? [tp, ...g, numeros(a), passos(a), regra] : [tp, numeros(a), passos(a), erros(a, 2), regra], rot, pe(a), { cima: 130, baixo: 130 });
    if (fmt === 'quad') return pagina(W, H, C, g ? [tp, ...g, numeros(a), regra] : [tp, numeros(a), erros(a, 2), regra], rot, pe(a), { cima: 46, baixo: 40 });
    const cheio = pagina(W, H, C, g ? [tp, ...g, numeros(a), erros(a, 1), regra] : [tp, numeros(a), passos(a), regra], rot, pe(a)); if (!g || cheio.letra >= 23) return cheio;
    return pagina(W, H, C, [tp, ...g, numeros(a), regra], rot, pe(a)); // gráfico alto: tira o erro comum para a letra não encolher
  }
  function mapaCard(a, C = ESCURO, n = '') {
    const W = 1080, H = 1350; let lo = 16, hi = 30; const alto = H - 2 * X - 46 - 120; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (mapaLargo(a, LG + 56, C, m).min <= alto) lo = m; else hi = m; }
    const t = texto((a.curso + ' · capítulo ' + a.n).toUpperCase(), LG, 22, 600, C.tx2), k = texto('Mapa mental', LG, 44, 800, C.tx), r = texto(pe(a) + n, LG, 22, 600, C.tx2), m = mapaLargo(a, LG + 56, C, lo);
    return { svg: folha(W, H, C, caixa(0, 0, W, H, 0, C.bg) + t.svg(X, X - 8) + k.svg(X, X + 22) + m.svg(X - 28, X + 112, alto) + '<path d="M' + X + ' ' + (H - X - 34) + 'H' + (W - X) + '" stroke="' + C.bd + '"/>' + r.svg(X, H - X - 26), falado(a)), W, H, letra: lo, sobra: alto - m.min, cabe: m.min <= alto + 0.5 };
  }
  /** Seis cards em sequência, 4:5. */
  function carrossel(a, graf, C = ESCURO) {
    const c = a.card, W = 1080, H = 1350, p = (i, t, bl) => pagina(W, H, C, [topo(a, { t: 1.2, curso: a.curso }), rotulo(t), ...bl], a.titulo + '. ' + t, pe(a) + ' · ' + i + '/6', { max: 44 }), g = graf && w.DiarioCursos;
    return [
      pagina(W, H, C, [topo(a, { t: 2.3, curso: a.curso, ideia: true }), numeros(a), faixa('REGRA PRÁTICA', c.regra)], a.titulo + '. ' + c.ideia, pe(a) + ' · 1/6', { max: 52 }),
      g ? p(2, 'Veja no gráfico', [grafico(graf), faixa('O QUE LEMBRAR', c.ideia, false)]) : p(2, 'O que os números mostram', [numeros(a), faixa('O QUE LEMBRAR', c.ideia, false)]),
      mapaCard(a, C, ' · 3/6'), p(4, 'Passo a passo', [passos(a)]), p(5, 'Exemplo com conta', [exemplo(a)]), p(6, 'Erros comuns', [erros(a), faixa('PERGUNTA', c.pergunta[0], false, c.pergunta[1])]),
    ];
  }

  /* ---------- tela ---------- */
  function temaAtual() { try { const e = w.getComputedStyle(w.document.getElementById('app') || w.document.body), v = (k) => e.getPropertyValue('--gf-' + k).trim(), o = { bg: v('bg'), l1: v('l1'), l2: v('l2'), bd: v('bd'), tx: v('tx'), tx2: v('tx2'), ac: v('ac'), ink: v('ac-ink') }; return Object.values(o).every(Boolean) ? o : ESCURO; } catch { return ESCURO; } }
  const BT = 'type="button"';
  /* v1710: a tela se redesenha quando a conta entra; o último mapa volta já pronto, sem o quadro vazio que piscava. */
  let ultimoMapa = null;
  /** Bloco do capítulo: mapa desenhado na largura da tela e os botões de compartilhar. */
  function secao(id) {
    css(); const W = w.document ? Math.min(1100, Math.max(280, (w.DiarioTela?.largura?.() || w.innerWidth) - 1)) : 360;
    w.setTimeout?.(monta, 0);
    return '<section class="cm-sec" data-mapa-cap="' + esc(id) + '"><h3 tabindex="-1">Mapa mental</h3><div class="cm-mapa" data-mapa-w="' + W + '"' + (ultimoMapa?.id === id && ultimoMapa.w === W ? ' data-feito="' + ultimoMapa.larg + '">' + ultimoMapa.html : '>') + '</div><h4>Compartilhar este capítulo</h4><div class="cm-bts"><button ' + BT + ' data-cm-img="carrossel" class="pr" style="background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;-webkit-text-fill-color:var(--gf-ac-ink)!important">Carrossel com 6 cards</button><button ' + BT + ' data-cm-img="mapa">Mapa mental</button>' + Object.entries(FORMATOS).map(([k, [n]]) => '<button ' + BT + ' data-cm-img="' + k + '">' + n + '</button>').join('') + '</div><p class="cm-st" role="status"></p></section>';
  }
  const dadosDe = (id) => w.DiarioCursos?.paraCard?.(id);
  /** Quanto o texto mais largo passou da folha (0 se nenhum passou). */
  const passa = (q) => { const v = q.firstElementChild?.getBoundingClientRect(); let e = 0; if (v?.width) for (const t of q.querySelectorAll('text')) { const b = t.getBoundingClientRect(), x = Math.max(b.right - v.right, v.left - b.left); if (b.width && x > -1) e = Math.max(e, 1.02 + (x + 1) / b.width); } return e; }; // mede a letra já desenhada na tela, que pode ser mais larga que a do canvas
  function monta() {
    const s = [...(w.document?.querySelectorAll('.cm-sec') || [])], larg = s.map((e) => Math.floor(e.querySelector('.cm-mapa').clientWidth));
    if (w.document?.fonts?.status === 'loading') { w.document.fonts.ready.then(monta); return; }
    s.forEach((e, i) => { const a = dadosDe(e.dataset.mapaCap), q = e.querySelector('.cm-mapa'); if (!a || !larg[i] || q.dataset.feito === String(larg[i])) return; q.dataset.feito = larg[i]; fam = w.getComputedStyle(q).fontFamily || FONTE; fator = calibra(q, false); try { for (let v = 0; v < 6; v++) { q.innerHTML = mapaTela(a.cap, larg[i]); const e = passa(q); if (!e) break; fator *= e; } if (q.firstElementChild) ultimoMapa = { id: e.dataset.mapaCap, w: Number(q.dataset.mapaW), larg: larg[i], html: q.innerHTML }; } finally { fam = FONTE; fator = 1; } });
  }
  async function paraPng({ svg, W, H }) {
    const im = new w.Image(); im.width = W; im.height = H; const u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(Error('Não consegui desenhar o card.')); im.src = u; }); try { await im.decode(); } catch {}
    const c = w.document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(im, 0, 0, W, H); const b = await new Promise((r) => c.toBlob(r, 'image/png')); c.width = c.height = 1; if (!b) throw Error('Não consegui gerar a imagem.'); return b;
  }
  /** Prévia: uma imagem ou o carrossel inteiro, com as imagens soltas (não ZIP) na folha de compartilhar. */
  function previa(blobs, nome) {
    const d = w.document, fs = blobs.map((b, i) => new w.File([b], nome + (blobs.length > 1 ? '-' + (i + 1) : '') + '.png', { type: 'image/png' })), us = blobs.map((b) => w.URL.createObjectURL(b)), antes = d.activeElement, m = d.createElement('div'); d.getElementById('cm-previa')?.remove();
    m.id = 'cm-previa'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Prévia para compartilhar');
    m.innerHTML = '<div class="cm-topo"><button ' + BT + ' data-x="v">Voltar</button><button ' + BT + ' data-x="s" class="pr">Compartilhar' + (blobs.length > 1 ? ' os ' + blobs.length : '') + '</button></div><div class="cm-fila" tabindex="0" role="group" aria-label="' + (blobs.length > 1 ? blobs.length + ' cards, deslize para o lado' : 'Imagem') + '">' + us.map((u, i) => '<img src="' + u + '" alt="Card ' + (i + 1) + ' de ' + us.length + '">').join('') + '</div><p role="status" style="color:#d6d5d0!important;-webkit-text-fill-color:#d6d5d0!important">' + (blobs.length > 1 ? 'Deslize para ver os ' + blobs.length + ' cards.' : '') + '</p>';
    d.body.appendChild(m); const [v, s] = m.querySelectorAll('button'), st = m.querySelector('p'), fila = m.querySelector('.cm-fila'), sai = () => { m.remove(); us.forEach((u) => w.URL.revokeObjectURL(u)); antes?.focus?.(); };
    v.onclick = sai; m.addEventListener('keydown', (e) => { if (e.key === 'Escape') sai(); if (e.key === 'Tab') { e.preventDefault(); const q = [v, s, fila]; q[(q.indexOf(d.activeElement) + (e.shiftKey ? 2 : 1)) % 3].focus(); } });
    s.onclick = async () => { try { if (w.navigator.canShare?.({ files: fs })) { await w.navigator.share({ files: fs }); return; } us.forEach((u, i) => { const a = d.createElement('a'); a.href = u; a.download = fs[i].name; d.body.appendChild(a); a.click(); a.remove(); }); st.textContent = 'Imagens baixadas.'; } catch (e) { if (e?.name !== 'AbortError') st.textContent = 'Não consegui compartilhar. Mantenha o dedo na imagem para salvar.'; } }; v.focus();
  }
  /** Monta as páginas pedidas com a letra calibrada para a imagem. */
  function paginas(a, k, C) { fator = calibra(w.document?.body, true); try { return k === 'mapa' ? [mapaCard(a.cap, C)] : k === 'carrossel' ? carrossel(a.cap, a.graf, C) : [card(a.cap, a.graf, k, C)]; } finally { fator = 1; } }
  async function gerar(b) {
    const s = b.closest('.cm-sec'), id = s.dataset.mapaCap, k = b.dataset.cmImg, st = s.querySelector('.cm-st'), a = dadosDe(id); if (!a) return; b.disabled = true; st.textContent = 'Desenhando…';
    try { const l = paginas(a, k, temaAtual()), o = []; for (const q of l) o.push(await paraPng(q)); st.textContent = ''; /* a tela pode ter se redesenhado no meio: vale o capítulo ainda aberto, não o mesmo elemento */ if (w.document.querySelector('.cm-sec[data-mapa-cap="' + id + '"]')) previa(o, 'diario-trader-' + id + '-' + k); } catch (e) { st.textContent = e.message || 'Não consegui gerar agora.'; } finally { b.disabled = false; }
  }
  const E1 = 'html:root:root:root body #app#app .cm-sec';
  const ESTILO = `${E1}{min-width:0;border:1px solid var(--gf-bd)!important;border-radius:16px!important;background:var(--gf-l1)!important;padding:16px!important;margin:0!important}${E1} .cm-mapa{min-width:0;min-height:240px}${E1} .cm-mapa[data-feito]{min-height:0}${E1} .cm-mapa svg{display:block;width:100%;height:auto}${E1} h3{margin:0 0 14px!important;font-size:18px!important;line-height:1.35!important}${E1} h4{margin:20px 0 10px!important}${E1} .cm-bts{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px!important;overflow:visible!important;padding:0!important}${E1} .cm-bts button{width:100%!important;max-width:none!important;margin:0!important;white-space:normal!important;justify-content:center!important;text-align:center!important}${E1} .cm-bts button{min-height:48px!important;padding:8px 12px!important;border:1px solid var(--gf-bd)!important;border-radius:10px!important;background:none!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;font-size:15.5px!important;font-weight:600!important}${E1} .cm-bts .pr{grid-column:1/-1;background:var(--gf-ac)!important;border-color:var(--gf-ac)!important;color:var(--gf-ac-ink)!important}${E1} .cm-st{min-height:20px;margin:8px 0 0!important;font-size:14px}@media(min-width:800px){${E1} .cm-bts{grid-template-columns:repeat(5,minmax(0,1fr))}${E1} .cm-bts .pr{grid-column:auto}}
#cm-previa#cm-previa{position:fixed;inset:0;z-index:2147483000;display:grid;grid-template-rows:auto minmax(0,1fr) auto;background:#17181b;color:#f3f2ee;padding:calc(12px + env(safe-area-inset-top)) 0 calc(12px + env(safe-area-inset-bottom))}#cm-previa .cm-topo{display:flex;justify-content:space-between;gap:12px;padding:0 14px 12px}#cm-previa#cm-previa button{min-height:46px;padding:0 18px;border-radius:10px;border:1px solid #3a3d44;background:#24262b;color:#f3f2ee;-webkit-text-fill-color:currentColor;font-size:16px;font-weight:600}#cm-previa#cm-previa button.pr{background:#f3f2ee;color:#17181b}#cm-previa .cm-fila{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;align-items:center;padding:0 14px;min-height:0}#cm-previa img{flex:0 0 auto;max-width:calc(100vw - 28px);max-height:100%;border-radius:12px;scroll-snap-align:center;margin:0 auto}#cm-previa p{margin:10px 14px 0;text-align:center;min-height:20px;font-size:14px}#cm-previa#cm-previa#cm-previa p{color:#d6d5d0!important;-webkit-text-fill-color:#d6d5d0!important}
`;
  function css() { const d = w.document; if (!d || d.getElementById('cm1692')) return; const s = d.createElement('style'); s.id = 'cm1692'; s.textContent = ESTILO; d.head.appendChild(s); }
  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-cm-img]'); if (b) gerar(b); });
    let t = 0; w.addEventListener('resize', () => { w.clearTimeout(t); t = w.setTimeout(monta, 150); });
  }
  return Object.freeze({ secao, monta, mapaTela, mapaCard, card, carrossel, paginas, FORMATOS, ESCURO, quebra });
});
