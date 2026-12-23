/* v1697 — Importar da B3 (Área do Investidor) na Carteira.
 * Lê .xlsx/.csv de Negociação, Posição e Movimentação no próprio aparelho: nada é enviado nem guardado do
 * arquivo além de data, código, tipo, quantidade, preço e valor (nome, CPF, conta e instituição são descartados).
 * Grava igual ao botão "Movimentação" (S.cart.lanc + save()). Só acrescenta; nunca altera lançamento existente.
 */
(function (w) {
  'use strict';
  const NOTA = 'Importado da B3';
  const MAX_ARQUIVO = 15e6, MAX_ABERTO = 80e6;

  /* ───────── leitura de arquivo ───────── */
  async function inflar(bytes, limite) {
    const leitor = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const partes = []; let total = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.length;
      if (total > limite) { leitor.cancel(); throw Error('Arquivo grande demais.'); }
      partes.push(value);
    }
    const out = new Uint8Array(total); let o = 0;
    for (const p of partes) { out.set(p, o); o += p.length; }
    return out;
  }
  async function abrirZip(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let fim = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    if (fim < 0) throw Error('Não é um arquivo .xlsx válido.');
    const n = v.getUint16(fim + 10, true); let p = v.getUint32(fim + 16, true);
    const dir = new Map(), td = new TextDecoder();
    for (let i = 0; i < n; i++) {
      if (p + 46 > u8.length || v.getUint32(p, true) !== 0x02014b50) throw Error('Arquivo .xlsx corrompido.');
      const nomeN = v.getUint16(p + 28, true);
      dir.set(td.decode(u8.subarray(p + 46, p + 46 + nomeN)), { met: v.getUint16(p + 10, true), tam: v.getUint32(p + 20, true), loc: v.getUint32(p + 42, true) });
      p += 46 + nomeN + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    let aberto = 0;
    return async (nome) => {
      const e = dir.get(nome);
      if (!e) return null;
      const ini = e.loc + 30 + v.getUint16(e.loc + 26, true) + v.getUint16(e.loc + 28, true);
      const bruto = u8.subarray(ini, ini + e.tam);
      if (e.met !== 0 && e.met !== 8) throw Error('Compactação não suportada.');
      const d = e.met === 8 ? await inflar(bruto, MAX_ABERTO - aberto) : bruto;
      aberto += d.length;
      return td.decode(d);
    };
  }
  const entidades = (s) => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    if (e[0] !== '#') return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()];
    const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
    return c <= 0x10ffff ? String.fromCodePoint(c) : m;
  });
  const atributo = (attrs, nome) => { const m = attrs.match(new RegExp('(?:^|\\s)' + nome + '="([^"]*)"')); return m ? entidades(m[1]) : ''; };
  const elementos = (xml, tag) => [...xml.matchAll(new RegExp('<(?:\\w+:)?' + tag + '(?![\\w:])([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?' + tag + '>)', 'g'))].map((m) => ({ a: m[1], c: m[2] || '' }));
  const textos = (xml) => elementos(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't').map((t) => entidades(t.c)).join('');
  const coluna = (ref) => [...ref.replace(/\d+$/, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

  async function lerXlsx(buffer) {
    const ler = await abrirZip(new Uint8Array(buffer));
    const livro = await ler('xl/workbook.xml');
    if (!livro) throw Error('Não é uma planilha do Excel.');
    const rels = new Map(elementos((await ler('xl/_rels/workbook.xml.rels')) || '', 'Relationship').map((r) => [atributo(r.a, 'Id'), atributo(r.a, 'Target')]));
    const comuns = elementos((await ler('xl/sharedStrings.xml')) || '', 'si').map((s) => textos(s.c));
    const planilhas = [];
    for (const [i, s] of elementos(livro, 'sheet').entries()) {
      let alvo = rels.get(atributo(s.a, 'r:id')) || `worksheets/sheet${i + 1}.xml`;
      alvo = alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo;
      const xml = await ler(alvo);
      if (!xml) continue;
      const linhas = [];
      for (const r of elementos(xml, 'row')) {
        const linha = []; let prox = 0;
        for (const c of elementos(r.c, 'c')) {
          const ref = atributo(c.a, 'r'), col = ref ? coluna(ref) : prox, t = atributo(c.a, 't');
          prox = col + 1;
          if (col > 200) continue;
          const val = (elementos(c.c, 'v')[0] || {}).c;
          if (t === 'inlineStr') linha[col] = textos(c.c);
          else if (val == null) continue;
          else if (t === 's') linha[col] = comuns[+val] ?? '';
          else if (t === 'str' || t === 'b' || t === 'd') linha[col] = entidades(val);
          else if (t !== 'e') linha[col] = Number(val);
        }
        const nr = +atributo(r.a, 'r') || linhas.length + 1;
        linhas.push({ n: nr, v: linha });
      }
      planilhas.push({ nome: atributo(s.a, 'name'), linhas });
    }
    return planilhas;
  }
  function lerCsv(texto) {
    const t = texto.replace(/^\uFEFF/, '');
    const cab = t.split(/\r?\n/).find((l) => l.trim()) || '';
    const sep = [';', '\t', ','].sort((a, b) => cab.split(b).length - cab.split(a).length)[0];
    const linhas = []; let linha = [], campo = '', aspas = false, n = 1;
    const fecha = () => { linha.push(campo); campo = ''; };
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (aspas) { if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; }
      else if (c === '"' && !campo) aspas = true;
      else if (c === sep) fecha();
      else if (c === '\n') { fecha(); linhas.push({ n: n++, v: linha }); linha = []; }
      else if (c !== '\r') campo += c;
    }
    if (campo || linha.length) { fecha(); linhas.push({ n, v: linha }); }
    return [{ nome: 'CSV', linhas }];
  }
  async function lerArquivo(arq) {
    if (arq.size > MAX_ARQUIVO) throw Error('Arquivo acima de 15 MB.');
    const buf = await arq.arrayBuffer();
    if (/\.csv$/i.test(arq.name)) {
      let txt;
      try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { txt = new TextDecoder('windows-1252').decode(buf); }
      return lerCsv(txt);
    }
    if (!/\.xlsx$/i.test(arq.name)) throw Error('Use um arquivo .xlsx ou .csv.');
    return lerXlsx(buf);
  }

  /* ───────── interpretação ───────── */
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  function numero(x) {
    if (typeof x === 'number') return Number.isFinite(x) ? x : null;
    let s = String(x ?? '').replace(/R\$|\s|\u00a0/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  }
  function dataIso(x) {
    let a, m, d;
    if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(String(x ?? '').trim())) {
      const n = Math.floor(+x);
      if (!(n > 20000 && n < 80000)) return null;
      return new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10);
    }
    const s = String(x ?? '').trim();
    let r = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (r) [, d, m, a] = r;
    else if ((r = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) [, a, m, d] = r;
    else return null;
    const iso = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const t = new Date(iso + 'T12:00:00Z');
    return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === iso ? iso : null;
  }
  /** Código da Carteira: maiúsculas, sem o F do fracionário. */
  function codigo(x) {
    const s = String(x ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
    return s.replace(/^([A-Z][A-Z0-9]{3}\d{1,2})F$/, '$1');
  }
  const ehTicker = (s) => /^[A-Z][A-Z0-9]{3}\d{1,2}B?$/.test(s);

  function interpretar(planilhas, arquivo = '') {
    const out = { negocios: [], proventos: [], posicao: {}, ignorados: [], tipos: [] };
    for (const pl of planilhas) {
      const onde = (arquivo ? arquivo + ' · ' : '') + pl.nome;
      let tipo = '', cab = null, ini = 0;
      for (let i = 0; i < Math.min(pl.linhas.length, 30) && !tipo; i++) {
        const h = Array.from(pl.linhas[i].v, norm), tem = (x) => h.includes(x);
        if (tem('data do negocio') && tem('codigo de negociacao') && tem('quantidade')) tipo = 'negociacao';
        else if (tem('movimentacao') && tem('produto') && tem('data')) tipo = 'movimentacao';
        else if (tem('produto') && tem('quantidade')) tipo = 'posicao';
        if (tipo) { cab = h; ini = i + 1; }
      }
      if (!tipo) {
        if (pl.linhas.some((l) => l.v.some((c) => c != null && c !== ''))) out.ignorados.push({ onde, linha: 0, motivo: 'Aba sem as colunas esperadas da B3.' });
        continue;
      }
      if (tipo === 'posicao' && /emprest/.test(norm(pl.nome))) {
        out.ignorados.push({ onde, linha: 0, motivo: 'Aba de empréstimo (aluguel) não é somada. Confira a quantidade alugada.' });
        continue;
      }
      if (!out.tipos.includes(tipo)) out.tipos.push(tipo);
      for (const l of pl.linhas.slice(ini)) {
        const col = (...nomes) => { for (const nome of nomes) { const i = cab.indexOf(nome); if (i >= 0) return l.v[i]; } };
        if (!l.v.some((c) => c != null && String(c).trim() !== '')) continue;
        const nao = (motivo, item = '') => out.ignorados.push({ onde, linha: l.n, motivo, item });
        if (tipo === 'negociacao') {
          if (!col('data do negocio') && !col('codigo de negociacao')) continue;
          const d = dataIso(col('data do negocio')), tk = codigo(col('codigo de negociacao'));
          const lado = norm(col('tipo de movimentacao')), mercado = norm(col('mercado'));
          const q = numero(col('quantidade')), p = numero(col('preco'));
          if (/opc|termo|futuro/.test(mercado)) nao('Opções, termo e futuro não entram na Carteira.', tk);
          else if (!d) nao('Data não reconhecida.', tk);
          else if (!ehTicker(tk)) nao('Código de negociação não reconhecido.', tk);
          else if (!/^(compra|venda)/.test(lado)) nao('Tipo não é Compra nem Venda.', tk);
          else if (!(q > 0)) nao('Quantidade inválida.', tk);
          else if (!(p > 0)) nao('Preço inválido.', tk);
          else out.negocios.push({ d, tk, tp: lado[0] === 'c' ? 'C' : 'V', q, p, onde, linha: l.n });
        } else if (tipo === 'movimentacao') {
          const mov = norm(col('movimentacao')), produto = String(col('produto') ?? '').trim();
          if (!mov && !produto) continue;
          const tk = codigo(produto.split(' - ')[0]);
          const sub = mov === 'dividendo' ? 'Dividendo' : mov === 'juros sobre capital proprio' ? 'JCP' : mov === 'rendimento' ? 'Rendimento' : '';
          if (!sub) {
            nao(/liquidacao/.test(mov) ? 'Liquidação de compra/venda: use o arquivo Negociação (evita contar duas vezes).'
              : `"${String(col('movimentacao') ?? '').trim()}" não é importado. Se mudou quantidade ou custo, lance à mão.`, tk);
            continue;
          }
          const d = dataIso(col('data')), v = numero(col('valor da operacao'));
          if (norm(col('entrada/saida')).startsWith('deb')) nao('Provento de saída (estorno): confira à mão.', tk);
          else if (!d) nao('Data não reconhecida.', tk);
          else if (!ehTicker(tk)) nao('Código não reconhecido.', tk);
          else if (!(v > 0)) nao('Provento sem valor.', tk);
          else out.proventos.push({ d, tk, tp: 'P', sub, total: v, onde, linha: l.n });
        } else {
          const cod = codigo(col('codigo de negociacao'));
          const tk = cod || codigo(col('produto'));
          const q = numero(col('quantidade'));
          if (!tk || /^total/i.test(tk)) continue;
          if (!(q > 0)) { nao('Posição sem quantidade válida.', tk); continue; }
          const aba = norm(pl.nome);
          const cl = /tesouro/.test(aba) ? 'tesouro' : /renda fixa/.test(aba) ? 'rf' : /bdr/.test(aba) ? 'bdr' : /etf/.test(aba) ? 'etf' : /fundo/.test(aba) ? 'fii' : /acoes/.test(aba) ? 'acao' : '';
          const x = out.posicao[tk] || (out.posicao[tk] = { q: 0, cl });
          x.q += q;
        }
      }
    }
    return out;
  }
  const juntar = (lista) => lista.reduce((a, b) => {
    a.negocios.push(...b.negocios); a.proventos.push(...b.proventos); a.ignorados.push(...b.ignorados);
    for (const t of b.tipos) if (!a.tipos.includes(t)) a.tipos.push(t);
    // Mesma posição em dois arquivos (ex.: escolhido duas vezes ou duas datas): não soma, fica o último.
    Object.assign(a.posicao, b.posicao);
    return a;
  }, { negocios: [], proventos: [], posicao: {}, ignorados: [], tipos: [] });

  /* ───────── comparação com a Carteira (mesma conta do app) ───────── */
  const n6 = (x) => (Math.round(x * 1e6) / 1e6).toString();
  const totalProv = (l) => { const q = numero(l.q), p = numero(l.p) || 0; return (q ? q * p : p) - (numero(l.cs) || 0); };
  const chave = (l) => l.tp === 'P'
    ? `${l.d}|${codigo(l.tk)}|P|${(l.total ?? totalProv(l)).toFixed(2)}`
    : `${l.d}|${codigo(l.tk)}|${l.tp}|${n6(numero(l.q) || 0)}|${n6(numero(l.p) || 0)}`;
  const classePadrao = (tk) => {
    let c = null;
    try { c = w.classificaAtivo && w.classificaAtivo(tk); } catch { /* segue pelo formato */ }
    if (c && c.cl && c.cl !== 'outro' && c.mk === 'BR') return c.cl;
    return /3[2-5]$/.test(tk) ? 'bdr' : /11$/.test(tk) ? 'fii' : 'acao';
  };
  /** Posições (qtde e preço médio) pela regra do app: window.CarteiraCalculo, ordem por data e evento por último. */
  function posicoes(lanc, ate) {
    const pos = {};
    lanc.filter((l) => l && (l.mk || 'BR') !== 'US' && (!ate || l.d <= ate))
      .slice().sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')) || (a.tp === 'E') - (b.tp === 'E'))
      .forEach((l) => w.CarteiraCalculo.apply(pos, { ...l, mk: 'BR', tk: codigo(l.tk) }, 0, () => ({ cl: 'outro' })));
    const out = {};
    for (const x of Object.values(pos)) out[x.tk] = { q: x.q, pm: x.q > 1e-9 ? x.c / x.q : null, cl: x.cl };
    return out;
  }
  function planejar(dados, lanc, hoje) {
    lanc = (lanc || []).filter(Boolean);
    const br = lanc.filter((l) => (l.mk || 'BR') !== 'US');
    const tem = new Map();
    for (const l of br) if (['C', 'V', 'P'].includes(l.tp)) tem.set(chave(l), (tem.get(chave(l)) || 0) + 1);
    const ignorados = dados.ignorados.slice(), existem = [], novos = [];
    const ordem = { C: 0, V: 1, P: 2 };
    for (const x of [...dados.negocios, ...dados.proventos].sort((a, b) => a.d.localeCompare(b.d) || ordem[a.tp] - ordem[b.tp])) {
      if (x.d > hoje) { ignorados.push({ onde: x.onde, linha: x.linha, motivo: 'Data no futuro.', item: x.tk }); continue; }
      const k = chave(x), n = tem.get(k) || 0;
      if (n > 0) { tem.set(k, n - 1); existem.push(x); } else novos.push(x);
    }
    // Venda sem a compra anterior não entra: o app recusa o mesmo no lançamento manual.
    const entram = [];
    for (const x of novos) {
      if (x.tp === 'V') {
        const q = posicoes(br.concat(entram), x.d)[x.tk]?.q || 0;
        if (x.q > q + 1e-8) {
          ignorados.push({ onde: x.onde, linha: x.linha, item: x.tk, motivo: `Venda de ${fmt(x.q)} com só ${fmt(q)} na Carteira nessa data: falta a compra anterior. Baixe um período maior.` });
          continue;
        }
      }
      const parecido = x.tp !== 'P' && br.some((l) => l.d === x.d && l.tp === x.tp && codigo(l.tk) === x.tk);
      entram.push({ ...x, cl: classePadrao(x.tk), parecido });
    }
    const antes = posicoes(br, hoje), depois = posicoes(br.concat(entram), hoje);
    const afetados = [...new Set(entram.filter((x) => x.tp !== 'P').map((x) => x.tk))]
      .map((tk) => ({ tk, qAntes: antes[tk]?.q || 0, q: depois[tk]?.q || 0, pm: depois[tk]?.pm ?? null }));
    const diferencas = [];
    if (dados.tipos.includes('posicao')) {
      const daB3 = dados.posicao;
      const tks = new Set(Object.keys(daB3));
      for (const [tk, x] of Object.entries(depois)) if (x.q > 1e-9 && ehTicker(tk)) tks.add(tk);
      for (const tk of [...tks].sort()) {
        const app = depois[tk]?.q || 0, b3 = daB3[tk]?.q || 0;
        if (Math.abs(app - b3) > 1e-6) diferencas.push({ tk, app, b3, falta: Math.max(0, b3 - app), cl: daB3[tk]?.cl || depois[tk]?.cl || classePadrao(tk) });
      }
    }
    return { entram, existem, ignorados, diferencas, afetados, tipos: dados.tipos };
  }

  /* ───────── gravação e desfazer ───────── */
  function registro(x, id, agora) {
    return {
      id, tp: x.tp, mk: 'BR', cl: x.cl, tk: x.tk, d: x.d,
      q: x.tp === 'P' ? '' : String(x.q), p: String(x.tp === 'P' ? x.total : x.p), cs: '0',
      ...(x.tp === 'P' ? { sub: x.sub } : {}), nota: x.nota || NOTA, u: agora,
    };
  }
  /** Só acrescenta em S.cart.lanc. `manuais` = preço médio informado pelo usuário para o que falta. */
  function aplicar(estado, entram, novoId, agora = Date.now()) {
    const cart = estado.cart ?? (estado.cart = { lanc: [], px: {}, snap: {} });
    const lista = entram.map((x) => registro(x, novoId(), agora));
    if (!lista.length) return lista;
    cart.lanc = (cart.lanc || []).concat(lista);
    cart.importB3 = { ids: lista.map((l) => l.id), em: agora };
    return lista;
  }
  const ultima = (estado) => {
    const ids = new Set(estado?.cart?.importB3?.ids || []);
    return (estado?.cart?.lanc || []).filter((l) => ids.has(l.id));
  };
  function desfazer(estado, agora = Date.now()) {
    const alvo = ultima(estado);
    if (!alvo.length) return 0;
    const ids = new Set(alvo.map((l) => l.id));
    estado.cart.lanc = estado.cart.lanc.filter((l) => !ids.has(l.id));
    // Lápide: sem isto a sincronização traria os lançamentos de volta.
    estado.del = estado.del || {};
    for (const id of ids) estado.del[id] = Math.max(agora, (alvo.find((l) => l.id === id).u || 0) + 1);
    estado.cart.importB3 = { ids: [], em: agora };
    return ids.size;
  }

  const fmt = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 6 });
  const api = { lerXlsx, lerCsv, lerArquivo, interpretar, juntar, planejar, aplicar, desfazer, ultima, numero, dataIso, codigo };
  if (typeof module !== 'undefined' && module.exports) { module.exports = (janela) => { w = janela; return api; }; return; }
  if (!w.document || w.DiarioImportarB3) return;
  w.DiarioImportarB3 = api;

  /* ───────── tela ───────── */
  const d = w.document;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const brl = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dia = (s) => s.split('-').reverse().join('/');
  const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const estado = () => (typeof S !== 'undefined' ? S : w.S);
  const gravarERedesenhar = () => { save(); if (typeof render === 'function') render(); };
  const avisar = (t) => { try { w.toast && w.toast(t); } catch { /* sem toast */ } };
  let plano = null, volta = null;

  function estilo() {
    if (d.getElementById('b3imp-css')) return;
    const s = d.createElement('style');
    s.id = 'b3imp-css';
    s.textContent = `
#b3imp{position:fixed;inset:0;z-index:9630;background:rgba(0,0,0,.72);display:grid;place-items:center;padding:12px}
#b3imp .b3cx{box-sizing:border-box;width:min(720px,100%);max-height:92vh;overflow:auto;overscroll-behavior:contain;background:var(--gf-l1,#17181a);color:var(--gf-tx,#f4f4f5);border:1px solid var(--gf-bd,#2c2e31);border-radius:16px;padding:16px;font-variant-numeric:tabular-nums}
#b3imp h2{margin:0;font-size:18px}#b3imp h3{font-size:14px;margin:16px 0 6px}
#b3imp p,#b3imp li{font-size:13px;line-height:1.45;margin:6px 0}#b3imp ul{padding-left:18px;margin:6px 0}
#b3imp .b3m{color:var(--gf-tx2,#c4c6c9)}
#b3imp .b3topo,#b3imp .b3acoes{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center}
#b3imp .b3acoes{justify-content:flex-start;margin-top:14px}
#b3imp button,#b3imp .b3file{min-height:40px;border-radius:10px;border:1px solid var(--gf-bd,#2c2e31);background:var(--gf-l2,#1f2123);color:var(--gf-tx,#f4f4f5);padding:8px 14px;font:inherit;font-size:14px;cursor:pointer}
#b3imp button.b3ac{background:var(--gf-ac,#f4f4f5);color:var(--gf-ac-ink,#111);border-color:transparent;border-radius:999px}
#b3imp button:disabled{opacity:.55;cursor:default}
#b3imp input{box-sizing:border-box;font-size:16px;min-height:40px;max-width:100%;background:var(--gf-l2,#1f2123);color:var(--gf-tx,#f4f4f5);border:1px solid var(--gf-bd,#2c2e31);border-radius:10px;padding:6px 8px}
#b3imp input[type=file]{width:100%;margin-top:8px}
#b3imp .b3rol{overflow:auto;max-height:260px;border:1px solid var(--gf-bd,#2c2e31);border-radius:12px}
#b3imp table{border-collapse:collapse;width:100%;font-size:13px;margin:0}
#b3imp th,#b3imp td{padding:6px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--gf-bd,#2c2e31)}
#b3imp th:first-child,#b3imp td:first-child{text-align:left}
#b3imp .b3dif{border:1px solid var(--gf-bd,#2c2e31);border-radius:12px;padding:10px;margin:8px 0;background:var(--gf-l2,#1f2123)}
#b3imp .b3dif label{display:inline-flex;flex-direction:column;gap:4px;font-size:12px;margin:4px 8px 0 0}
#b3imp .b3dif input{background:var(--gf-l1,#17181a);width:150px}`;
    d.head.appendChild(s);
  }
  const tabela = (cab, linhas, rotulo) => `<div class="b3rol" tabindex="0" role="region" aria-label="${rotulo}"><table><thead><tr>${cab.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const linhaNeg = (x) => [`${esc(x.tk)}${x.parecido ? ' *' : ''}`, dia(x.d), x.tp === 'C' ? 'Compra' : x.tp === 'V' ? 'Venda' : esc(x.sub), x.tp === 'P' ? '—' : fmt(x.q), x.tp === 'P' ? '—' : brl(x.p), brl(x.tp === 'P' ? x.total : x.q * x.p)];
  const CAB = ['Código', 'Data', 'Tipo', 'Qtde', 'Preço', 'Valor'];

  function fechar() {
    d.getElementById('b3imp')?.remove();
    plano = null;
    const alvo = volta && volta.isConnected ? volta : d.querySelector('[data-b3imp]');
    alvo?.focus();
  }
  function corpo(html) {
    const c = d.querySelector('#b3imp .b3corpo');
    if (c) c.innerHTML = html;
  }
  function inicio() {
    const n = ultima(estado()).length;
    corpo(`<p>Escolha os arquivos <b>.xlsx</b> ou <b>.csv</b> de Negociação, Posição ou Movimentação. Pode marcar mais de um.</p>
<p class="b3m">Onde baixar: entre em <b>investidor.b3.com.br</b> → <b>Extratos</b> → Negociação, Movimentação ou Posição → escolha o período → baixe em <b>Excel</b>. Os nomes dos menus podem mudar. Para o preço médio sair certo, pegue o período desde a primeira compra.</p>
<p class="b3m">O arquivo é lido só neste aparelho. Nome, CPF, conta e corretora não são guardados.</p>
<label for="b3arq">Arquivos da B3</label><input id="b3arq" type="file" multiple accept=".xlsx,.csv">
<p class="b3erro" role="alert"></p>
${n ? `<div class="b3acoes"><button type="button" data-b3="desfazer">Desfazer última importação (${n})</button></div>` : ''}`);
  }
  function previa() {
    const p = plano, grupos = new Map();
    for (const i of p.ignorados) {
      const g = grupos.get(i.motivo) || [];
      g.push([i.item, i.linha ? 'linha ' + i.linha : i.onde].filter(Boolean).join(' '));
      grupos.set(i.motivo, g);
    }
    corpo(`<p><b>${p.entram.length}</b> para entrar · <b>${p.existem.length}</b> já existem · <b>${p.ignorados.length}</b> não entram. Nada foi gravado ainda.</p>
<h3>O que entra</h3>${p.entram.length ? tabela(CAB, p.entram.map(linhaNeg), 'Lançamentos que entram') : '<p class="b3m">Nenhum lançamento novo.</p>'}
${p.entram.some((x) => x.parecido) ? '<p>* Já há lançamento do mesmo código, dia e lado, com outra quantidade ou preço. Confira se não é o mesmo.</p>' : ''}
${p.afetados.length ? `<h3>Como fica a Carteira</h3>${tabela(['Código', 'Qtde antes', 'Qtde depois', 'Preço médio'], p.afetados.map((a) => [esc(a.tk), fmt(a.qAntes), fmt(a.q), a.pm == null ? '—' : brl(a.pm)]), 'Quantidade e preço médio')}<p class="b3m">Preço médio pela regra da Carteira. A Negociação não traz corretagem e emolumentos.</p>` : ''}
${p.existem.length ? `<h3>Já existem (não duplicam)</h3>${tabela(CAB, p.existem.map(linhaNeg), 'Lançamentos que já existem')}` : ''}
${grupos.size ? `<h3>Não entram</h3><ul>${[...grupos].map(([m, l]) => `<li>${esc(m)} <span class="b3m">(${l.length}: ${esc(l.slice(0, 4).join(', '))}${l.length > 4 ? '…' : ''})</span></li>`).join('')}</ul>` : ''}
${p.tipos.includes('posicao') ? `<h3>Carteira × Posição da B3</h3>${p.diferencas.length ? '<p class="b3m">A Posição não traz preço de compra. Para incluir o que falta, informe o preço médio; em branco, nada é lançado.</p>' + p.diferencas.map((x, i) => `<div class="b3dif"><b>${esc(x.tk)}</b> · Carteira ${fmt(x.app)} · B3 ${fmt(x.b3)}<br>${x.falta ? `<label>Preço médio das ${fmt(x.falta)} que faltam (R$)<input data-b3pm="${i}" inputmode="decimal" autocomplete="off"></label><label>Data da compra<input data-b3d="${i}" type="date" max="${hoje()}" value="${hoje()}"></label>` : '<span class="b3m">A Carteira tem mais que a B3: confira se falta lançar venda. Nada é apagado.</span>'}</div>`).join('') : '<p>As quantidades batem.</p>'}` : ''}
<p class="b3erro" role="alert"></p>
<div class="b3acoes"><button type="button" class="b3ac" data-b3="confirmar"${p.entram.length || p.diferencas.some((x) => x.falta) ? '' : ' disabled'}>Confirmar importação</button><button type="button" data-b3="voltar">Escolher outro arquivo</button></div>`);
  }
  const erro = (t) => { const e = d.querySelector('#b3imp .b3erro'); if (e) e.textContent = t; };
  async function escolher(input) {
    const arqs = [...input.files];
    if (!arqs.length) return;
    erro('Lendo…');
    try {
      const partes = [];
      for (const a of arqs) {
        const r = interpretar(await lerArquivo(a), arqs.length > 1 ? 'arquivo ' + (partes.length + 1) : '');
        partes.push(r);
      }
      const dados = juntar(partes);
      if (!dados.tipos.length) throw Error('Não reconheci as colunas de Negociação, Posição ou Movimentação da B3.');
      if (!d.getElementById('b3imp')) return;
      plano = planejar(dados, estado().cart?.lanc, hoje());
      plano.dados = dados;
      previa();
      d.querySelector('#b3imp .b3cx').focus();
    } catch (e) {
      input.value = '';
      erro(e && e.message ? e.message : 'Não consegui ler o arquivo.');
    }
  }
  function confirmar() {
    const manuais = [];
    for (const [i, x] of plano.diferencas.entries()) {
      const campo = d.querySelector(`[data-b3pm="${i}"]`);
      if (!campo || !campo.value.trim()) continue;
      const p = numero(campo.value), data = dataIso(d.querySelector(`[data-b3d="${i}"]`).value);
      if (!(p > 0) || !data || data > hoje()) { erro(`${x.tk}: informe preço médio e data válidos.`); campo.focus(); return; }
      manuais.push({ tp: 'C', tk: x.tk, cl: x.cl, d: data, q: Math.round(x.falta * 1e8) / 1e8, p, nota: NOTA + ' (preço médio informado)' });
    }
    // Refaz a comparação na hora de gravar: a sincronização pode ter trazido lançamentos nesse meio-tempo.
    const agora = planejar(plano.dados, estado().cart?.lanc, hoje());
    const lista = aplicar(estado(), agora.entram.concat(manuais), uid);
    if (!lista.length) return erro('Nada novo para gravar.');
    fechar();
    gravarERedesenhar();
    avisar(lista.length + ' lançamento(s) importado(s) da B3.');
  }
  function abrir(botao) {
    estilo();
    volta = botao;
    d.getElementById('b3imp')?.remove();
    const el = d.createElement('div');
    el.id = 'b3imp';
    el.innerHTML = '<div class="b3cx" role="dialog" aria-modal="true" aria-labelledby="b3tit" tabindex="-1"><div class="b3topo"><h2 id="b3tit">Importar da B3</h2><button type="button" data-b3="fechar">Fechar</button></div><div class="b3corpo"></div></div>';
    d.body.appendChild(el);
    el.addEventListener('change', (e) => { if (e.target.id === 'b3arq') escolher(e.target); });
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-b3]')?.dataset.b3;
      if (a === 'fechar') fechar();
      else if (a === 'voltar') { plano = null; inicio(); d.getElementById('b3arq').focus(); }
      else if (a === 'confirmar') confirmar();
      else if (a === 'desfazer') {
        const n = ultima(estado()).length;
        if (!n || !w.confirm(`Remover os ${n} lançamentos da última importação? Os demais ficam como estão.`)) return;
        desfazer(estado());
        fechar();
        gravarERedesenhar();
        avisar('Importação desfeita.');
      }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll('button:not(:disabled),input,[tabindex="0"]')];
      if (e.shiftKey && (d.activeElement === f[0] || d.activeElement === el.firstChild)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    inicio();
    el.firstChild.focus();
  }
  function montarBotao() {
    for (const alvo of d.querySelectorAll('#app:not(.v503-fantasma) .pf .pfacts, #app:not(.v503-fantasma) .pf .pfvazia .pfrow')) {
      if (alvo.querySelector('[data-b3imp]')) continue;
      const b = d.createElement('button');
      b.type = 'button'; b.className = 'pfbt'; b.dataset.b3imp = '1'; b.textContent = 'Importar da B3';
      b.style.minHeight = '40px';
      b.addEventListener('click', () => abrir(b));
      alvo.appendChild(b);
    }
  }
  w.addEventListener('diario:render', montarBotao);
  d.addEventListener('diario:render', montarBotao);
  montarBotao();
})(typeof window !== 'undefined' ? window : globalThis);
