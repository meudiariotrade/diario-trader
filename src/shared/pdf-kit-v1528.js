/* v1528 — Kit visual único dos PDFs do Diário de Trader (o mesmo desenho do PDF comparativo de ativos).
 * Cabeçalho escuro com "DIÁRIO DE TRADER" em dourado e o nome do relatório à direita, filete dourado,
 * títulos em serifa, seções com rótulo dourado, tabelas com cabeçalho escuro e linhas alternadas,
 * números alinhados à direita, quadros de destaque e rodapé numerado em todas as páginas.
 * Também converte o texto Markdown dos estudos (títulos, listas, tabelas "| a | b |", negrito) nesse desenho,
 * para que nenhuma tabela saia como texto cru ("--- ---"). Funciona com pdf-lib (P = window.PDFLib). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioPDFKit = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const CORES = {
    ink: '#151922', inkDeep: '#11151c', gold: '#B08D3C', goldSoft: '#F3EBDA', white: '#FFFFFF', paper: '#FAFAF7',
    panel: '#F1F1EC', rule: '#D9D9D2', muted: '#5F6673', text: '#1F2430', green: '#2E7D4F', greenBg: '#EAF4EE',
    red: '#A33A35', redBg: '#F9ECEB'
  };
  const W = 595.28, H = 841.89, M = 43, CW = W - 2 * M, TOPO = 65, BASE = 780;

  /* Texto simples do Markdown: tira negrito, itálico, código e links, mantendo o conteúdo. */
  function limpar(s) {
    return String(s ?? '')
      .replace(/<[^>]+>/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*|__|`/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
  }
  const ehSeparador = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
  const celulas = (l) => { let t = String(l).trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|')) t = t.slice(0, -1); return t.split('|').map(limpar); };
  const numerico = (s) => /^[\s(+−-]*(R\$|US\$|\$)?\s*[+−-]?\d[\d.,]*\s*(%|x|p\.p\.|pp|bi|mi|tri|mil)?[\s)]*$/i.test(String(s || '')) || /^(N\/D|—|-|n\/d)$/i.test(String(s || '').trim());

  /* Divide o Markdown em blocos: título, parágrafo, lista, tabela, citação, régua. */
  function blocos(md) {
    const linhas = String(md || '').replace(/\r/g, '').split('\n');
    const out = []; let par = [];
    const fechaPar = () => { if (par.length) { out.push({ t: 'p', txt: limpar(par.join(' ')) }); par = []; } };
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i], tl = l.trim();
      if (!tl) { fechaPar(); continue; }
      const h = /^(#{1,6})\s+(.*)$/.exec(tl);
      if (h) { fechaPar(); out.push({ t: 'h', nivel: h[1].length, txt: limpar(h[2]) }); continue; }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(tl)) { fechaPar(); out.push({ t: 'hr' }); continue; }
      if (tl.includes('|') && i + 1 < linhas.length && ehSeparador(linhas[i + 1])) {
        fechaPar();
        const cab = celulas(tl), rows = []; i += 2;
        while (i < linhas.length && linhas[i].trim().includes('|') && !ehSeparador(linhas[i])) { rows.push(celulas(linhas[i])); i++; }
        i--; out.push({ t: 'tab', cab, rows }); continue;
      }
      /* Tabela que já chegou sem barras ("Fundamentos Valor" + "--- ---"): cabeçalho + linhas "rótulo  valor". */
      if (i + 1 < linhas.length && /^-{3}(\s+-{3})+$/.test(linhas[i + 1].trim())) {
        fechaPar();
        const n = linhas[i + 1].trim().split(/\s+/).length, cab = tl.split(/\s{2,}|\t/).length === n ? tl.split(/\s{2,}|\t/) : [tl.split(/\s+/).slice(0, -1).join(' '), tl.split(/\s+/).pop()];
        const rows = []; i += 2;
        while (i < linhas.length && linhas[i].trim() && !/^#{1,6}\s/.test(linhas[i].trim())) {
          const s = linhas[i].trim(), m = /^(.*?)\s{2,}(.*)$/.exec(s) || /^(.*?[A-Za-zÀ-ú)])\s+((?:R\$|US\$|[+−-]?\d|N\/D|n\/d|—).*)$/.exec(s);
          rows.push(m ? [limpar(m[1]), limpar(m[2])] : [limpar(s), '']); i++;
        }
        i--; out.push({ t: 'tab', cab: cab.map(limpar), rows }); continue;
      }
      const li = /^([-*•]|\d+[.)])\s+(.*)$/.exec(tl);
      if (li) {
        fechaPar(); const itens = [limpar(li[2])], ord = /\d/.test(li[1]);
        while (i + 1 < linhas.length && /^\s*([-*•]|\d+[.)])\s+/.test(linhas[i + 1])) { i++; itens.push(limpar(linhas[i].trim().replace(/^([-*•]|\d+[.)])\s+/, ''))); }
        out.push({ t: 'ul', itens, ord }); continue;
      }
      if (/^>\s?/.test(tl)) { fechaPar(); out.push({ t: 'q', txt: limpar(tl.replace(/^>\s?/, '')) }); continue; }
      par.push(tl);
    }
    fechaPar();
    return out;
  }

  function criar(doc, P, fonts, opts = {}) {
    const C = Object.fromEntries(Object.entries(CORES).map(([k, h]) => { const n = parseInt(h.slice(1), 16); return [k, P.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255)]; }));
    const F = { sans: fonts.sans, bold: fonts.bold || fonts.sans, serif: fonts.serif || fonts.bold || fonts.sans };
    const kicker = String(opts.kicker || 'RELATÓRIO').toUpperCase();
    const rodape = opts.rodape || 'Diário de Trader  •  Estudo educacional, não recomendação de investimento';
    let pg = null, y = 0;
    const fonte = (o) => (o.font === 'bold' ? F.bold : o.font === 'serif' ? F.serif : F.sans);
    /* Só caracteres que a fonte desenha; o resto vira espaço (evita erro do pdf-lib com emoji). */
    const seguro = (s, f) => { const raw = String(s ?? '').replace(/\s+/g, ' ').trim(); try { f.encodeText(raw); return raw; } catch { return [...raw].map((ch) => { try { f.encodeText(ch); return ch; } catch { return ''; } }).join('').replace(/\s+/g, ' ').trim(); } };
    function rect(x, t, w, h, color, border) { const o = { x, y: H - t - h, width: w, height: h, color }; if (border) { o.borderColor = border; o.borderWidth = 0.7; } pg.drawRectangle(o); }
    function regua(x, t, x2, cor = C.rule, esp = 0.7) { pg.drawLine({ start: { x, y: H - t }, end: { x: x2, y: H - t }, thickness: esp, color: cor }); }
    function escrever(s, x, t, o = {}) {
      const f = fonte(o), sz = o.size || 9, raw = seguro(s, f), w = f.widthOfTextAtSize(raw, sz);
      const left = o.center ? x - w / 2 : o.right ? x - w : x;
      pg.drawText(raw, { x: left, y: H - t - sz, size: sz, font: f, color: o.color || C.text });
      return w;
    }
    function quebrar(s, maxW, o = {}) {
      const f = fonte(o), sz = o.size || 9, words = seguro(s, f).split(' ').filter(Boolean), lines = []; let acc = '';
      for (let word of words) {
        if (f.widthOfTextAtSize((acc ? acc + ' ' : '') + word, sz) > maxW) {
          if (acc) lines.push(acc); acc = '';
          while (f.widthOfTextAtSize(word, sz) > maxW && word.length > 1) { let n = word.length - 1; while (n > 1 && f.widthOfTextAtSize(word.slice(0, n), sz) > maxW) n--; lines.push(word.slice(0, n)); word = word.slice(n); }
        }
        acc = acc ? acc + ' ' + word : word;
      }
      if (acc) lines.push(acc);
      return lines;
    }
    function pagina(titulo, subtitulo) {
      pg = doc.addPage([W, H]);
      rect(0, 0, W, TOPO, C.inkDeep);
      escrever('DIÁRIO DE TRADER', M, 19, { font: 'bold', size: 9, color: C.gold });
      escrever(kicker, W - M, 19, { size: 7.6, color: C.white, right: true });
      rect(M, TOPO - 4, 46, 2.5, C.gold);
      y = TOPO + 22;
      if (titulo) {
        for (const l of quebrar(titulo, CW, { font: 'serif', size: 17 }).slice(0, 2)) { escrever(l, M, y, { font: 'serif', size: 17 }); y += 21; }
        if (subtitulo) { y += 1; for (const l of quebrar(subtitulo, CW, { size: 9 }).slice(0, 3)) { escrever(l, M, y, { size: 9, color: C.muted }); y += 13; } }
        y += 12;
      }
      return pg;
    }
    function garantir(h) { if (!pg || y + h > BASE) pagina(); }
    function secao(titulo, nivel = 2) {
      const t = limpar(titulo); if (!t) return;
      if (nivel <= 1) { garantir(60); y += 4; for (const l of quebrar(t, CW, { font: 'serif', size: 15 }).slice(0, 2)) { escrever(l, M, y, { font: 'serif', size: 15 }); y += 19; } rect(M, y + 1, 36, 2, C.gold); y += 14; return; }
      if (nivel === 2) { garantir(44); y += 6; escrever(t.toUpperCase(), M, y, { font: 'bold', size: 9, color: C.gold }); y += 13; regua(M, y, W - M, C.rule); y += 9; return; }
      garantir(30); y += 3; escrever(t, M, y, { font: 'bold', size: 9.6, color: C.ink }); y += 15;
    }
    function paragrafo(txt, o = {}) {
      const sz = o.size || 9, lead = o.leading || 13, x = M + (o.recuo || 0), larg = CW - (o.recuo || 0);
      for (const l of quebrar(txt, larg, { size: sz, font: o.font })) { garantir(lead); escrever(l, x, y, { size: sz, font: o.font, color: o.color }); y += lead; }
      y += o.depois ?? 5;
    }
    function lista(itens, ordenada = false) {
      itens.forEach((it, i) => {
        const linhas = quebrar(it, CW - 16, { size: 9 }); garantir(13 * Math.min(linhas.length, 2));
        if (ordenada) escrever(String(i + 1) + '.', M, y, { font: 'bold', size: 8.6, color: C.gold }); else rect(M + 2, y + 3.6, 3.4, 3.4, C.gold);
        linhas.forEach((l, k) => { if (k) garantir(13); escrever(l, M + 14, y, { size: 9 }); y += 13; });
        y += 2;
      });
      y += 4;
    }
    function destaque(titulo, txt, tom = 'gold') {
      const bg = tom === 'green' ? C.greenBg : tom === 'red' ? C.redBg : C.goldSoft, cor = tom === 'green' ? C.green : tom === 'red' ? C.red : C.gold;
      const linhas = quebrar(txt, CW - 28, { size: 8.8 }), h = 20 + (titulo ? 14 : 0) + linhas.length * 12.5;
      garantir(h + 8);
      rect(M, y, CW, h, bg, C.rule); rect(M, y, 3, h, cor);
      let t = y + 10; if (titulo) { escrever(limpar(titulo).toUpperCase(), M + 14, t, { font: 'bold', size: 8.2, color: cor }); t += 14; }
      for (const l of linhas) { escrever(l, M + 14, t, { size: 8.8 }); t += 12.5; }
      y += h + 10;
    }
    /* Tabela com cabeçalho escuro, linhas alternadas e números à direita; quebra de página repete o cabeçalho. */
    function tabela(cab, rows, o = {}) {
      const n = Math.max(cab.length, ...rows.map((r) => r.length)); if (!n) return;
      const sz = o.size || 8.2, pad = 7;
      const larg = Array.from({ length: n }, (_, j) => Math.max(F.bold.widthOfTextAtSize(seguro(cab[j] || '', F.bold), sz), ...rows.map((r) => F.sans.widthOfTextAtSize(seguro(r[j] || '', F.sans), sz))) + pad * 2);
      const soma = larg.reduce((a, b) => a + b, 0);
      let cols = larg.map((w) => (w / soma) * CW);
      if (soma < CW) cols = larg.map((w, j) => (j === 0 ? w + (CW - soma) : w));
      const minimo = 52; cols = cols.map((w) => Math.max(minimo, w));
      /* O excesso criado pelo mínimo das colunas numéricas sai primeiro da coluna de rótulos (evita "107,0 / bi" quebrado). */
      { const ex = cols.reduce((a, b) => a + b, 0) - CW; if (ex > 0 && cols[0] > minimo) cols[0] -= Math.min(ex, cols[0] - minimo); }
      const k = CW / cols.reduce((a, b) => a + b, 0); cols = cols.map((w) => w * k);
      /* o.larg = pesos relativos das colunas (opcional), para tabelas com rótulo curto na primeira coluna. */
      if (Array.isArray(o.larg) && o.larg.length >= n) { const t = o.larg.slice(0, n).reduce((a, b) => a + b, 0); cols = o.larg.slice(0, n).map((v) => (v / t) * CW); }
      const dir = Array.from({ length: n }, (_, j) => j > 0 && rows.length && rows.every((r) => !r[j] || numerico(r[j])));
      const desenhaCab = () => {
        rect(M, y, CW, 22, C.ink); let x = M;
        for (let j = 0; j < n; j++) { const txt = quebrar(cab[j] || '', cols[j] - pad * 2, { font: 'bold', size: sz - 0.4 })[0] || ''; escrever(txt.toUpperCase(), dir[j] ? x + cols[j] - pad : x + pad, y + 7, { font: 'bold', size: sz - 0.6, color: j ? C.gold : C.white, right: dir[j] }); x += cols[j]; }
        y += 22;
      };
      garantir(22 + 20); desenhaCab();
      rows.forEach((r, i) => {
        const partes = r.map((c, j) => quebrar(c || '', cols[j] - pad * 2, { size: sz }).slice(0, 4));
        const h = Math.max(1, ...partes.map((p) => p.length)) * (sz + 3.6) + 9;
        if (y + h > BASE) { pagina(); desenhaCab(); }
        rect(M, y, CW, h, i % 2 ? C.paper : C.panel);
        let x = M;
        for (let j = 0; j < n; j++) {
          (partes[j] || []).forEach((l, q) => escrever(l, dir[j] ? x + cols[j] - pad : x + pad, y + 5 + q * (sz + 3.6), { size: sz, font: j === 0 ? 'bold' : undefined, right: dir[j], color: j === 0 ? C.ink : C.text }));
          x += cols[j];
        }
        regua(M, y + h, W - M, C.rule, 0.4); y += h;
      });
      y += 12;
    }
    function kv(pares) { tabela(['Indicador', 'Valor'], pares.map(([a, b]) => [limpar(a), limpar(b)])); }
    function imagem(img, largura, altura, legenda) {
      const w = Math.min(largura, CW), h = altura * (w / largura);
      garantir(h + (legenda ? 20 : 8));
      rect(M - 1, y - 1, w + 2, h + 2, C.white, C.rule);
      pg.drawImage(img, { x: M, y: H - y - h, width: w, height: h }); y += h + 6;
      if (legenda) { for (const l of quebrar(legenda, CW, { size: 7.6 }).slice(0, 3)) { escrever(l, M, y, { size: 7.6, color: C.muted }); y += 11; } }
      y += 6;
    }
    function markdown(md, o = {}) {
      for (const b of blocos(md)) {
        if (b.t === 'h') secao(b.txt, Math.max(1, b.nivel - (o.nivelBase || 0)));
        else if (b.t === 'p') paragrafo(b.txt);
        else if (b.t === 'ul') lista(b.itens, b.ord);
        else if (b.t === 'q') destaque('', b.txt);
        else if (b.t === 'tab') tabela(b.cab, b.rows);
        else if (b.t === 'hr') { garantir(14); regua(M, y + 4, W - M); y += 14; }
      }
    }
    /* Rodapé numerado em todas as páginas do documento (chamar uma vez, no fim). */
    function rodapes(desde = 0) {
      const pages = doc.getPages(), total = pages.length;
      pages.forEach((p, i) => {
        if (i < desde) return;
        const prev = pg; pg = p;
        regua(M, 793, W - M);
        escrever(rodape, M, 805, { size: 7, color: C.muted });
        escrever(String(i + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0'), W - M, 805, { size: 8, color: C.muted, right: true });
        pg = prev;
      });
    }
    return {
      W, H, M, CW, C, pagina, garantir, secao, paragrafo, lista, destaque, tabela, kv, imagem, markdown, rodapes, escrever, quebrar, rect, regua,
      get pg() { return pg; }, get y() { return y; }, set y(t) { y = t; }
    };
  }
  return { criar, blocos, limpar, CORES };
});
