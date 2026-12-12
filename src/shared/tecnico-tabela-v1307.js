/* v1307 — Técnico em modo tabela: colunas ordenáveis (toque no cabeçalho) e escolha Cartões | Tabela
 * guardada no aparelho. Só ordena o que o motor técnico já calculou; não calcula sinal nenhum. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioTecTabela = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
'use strict';

const LS_MODO = 'tech1307.modo', LS_ORD = 'tech1307.ord';
/** Colunas ordenáveis: chave, rótulo e como ler o valor da linha (r = ativo, x = lado escolhido, k = 'buy'|'sell'). */
const COLS = Object.freeze([
  ['ativo', 'Ativo', (r) => String(r.ticker || '')],
  ['dir', 'Direção', (r, x, k) => (k === 'buy' ? 0 : 1)],
  ['estagio', 'Estágio', (r, x, k, st) => st || ''],
  ['nota', 'Nota / 10', (r, x) => x?.score],
  ['rs', 'RS', (r, x) => x?.metrics?.rs],
  ['rr', 'Retorno/risco', (r, x) => x?.plan?.rr],
  ['rvol', 'Vol. rel.', (r, x) => x?.metrics?.rvol],
  ['gatilho', 'Gatilho', (r, x) => x?.plan?.entry],
  ['stop', 'Stop', (r, x) => x?.plan?.stop],
  ['alvo', 'Alvo 1', (r, x) => x?.plan?.target1],
]);
const PADRAO = Object.freeze({ k: 'nota', dir: -1 });

/** Ordena cópia da lista. Valores ausentes vão sempre para o fim; empate desfeito pelo ticker. */
function ordenar(linhas, ord, ladoDe, estagioDe) {
  const col = COLS.find((c) => c[0] === ord?.k) || COLS.find((c) => c[0] === PADRAO.k);
  const dir = ord?.dir === 1 ? 1 : -1;
  const ler = (r) => { const [k, x] = ladoDe(r); return col[2](r, x, k, estagioDe ? estagioDe(x) : ''); };
  const vazio = (v) => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v));
  return linhas.map((r) => ({ r, v: ler(r) })).sort((a, b) => {
    const va = vazio(a.v), vb = vazio(b.v);
    if (va || vb) return va === vb ? String(a.r.ticker).localeCompare(String(b.r.ticker)) : va ? 1 : -1;
    const c = typeof a.v === 'string' ? a.v.localeCompare(b.v, 'pt-BR') : a.v - b.v;
    return c * dir || String(a.r.ticker).localeCompare(String(b.r.ticker));
  }).map((x) => x.r);
}

/** Próxima ordem ao tocar numa coluna: mesma coluna inverte; outra começa do maior (texto: A→Z). */
function proxima(ord, k) {
  if (ord?.k === k) return { k, dir: ord.dir === 1 ? -1 : 1 };
  return { k, dir: ['ativo', 'estagio', 'dir'].includes(k) ? 1 : -1 };
}

const ls = (f) => { try { return f(w.localStorage); } catch (e) { return null; } };
/** Modo escolhido no aparelho. v1507: sem escolha gravada vale o padrão da tela (PC tabela, celular cartões). */
function lerModo(padrao) { const v = ls((s) => s.getItem(LS_MODO)); if (v === 'tabela' || v === 'cards') return v; return padrao === 'tabela' ? 'tabela' : 'cards'; }
function gravarModo(m) { ls((s) => s.setItem(LS_MODO, m === 'tabela' ? 'tabela' : 'cards')); }
function lerOrd() { const v = ls((s) => JSON.parse(s.getItem(LS_ORD) || 'null')); return v && COLS.some((c) => c[0] === v.k) && (v.dir === 1 || v.dir === -1) ? v : { ...PADRAO }; }
function gravarOrd(o) { ls((s) => s.setItem(LS_ORD, JSON.stringify(o))); }

/** Cabeçalho com botões de ordenação e aria-sort. */
function cabecalho(ord, extra) {
  return '<tr>' + COLS.map(([k, rot]) => {
    const on = ord?.k === k, sort = on ? (ord.dir === 1 ? 'ascending' : 'descending') : 'none';
    return '<th scope="col" aria-sort="' + sort + '"><button type="button" class="tech1307-ord' + (on ? ' on' : '') + '" data-tech-ord="' + k + '">' + rot + (on ? (ord.dir === 1 ? ' ▲' : ' ▼') : '') + '</button></th>';
  }).join('') + (extra || '') + '</tr>';
}

function alternador(modo) {
  const b = (m, r) => '<button type="button"' + (modo === m ? ' class="on"' : '') + ' data-tech-modo="' + m + '" aria-pressed="' + (modo === m) + '">' + r + '</button>';
  return '<div class="tech1307-modo" role="group" aria-label="Exibição das oportunidades">' + b('cards', 'Cartões') + b('tabela', 'Tabela') + '</div>';
}

return Object.freeze({ versao: 1307, COLS, PADRAO, ordenar, proxima, lerModo, gravarModo, lerOrd, gravarOrd, cabecalho, alternador });
});
