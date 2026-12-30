/* v1818 — Data de todo número macro, num lugar só.
 * Cada número macro mostra "referente a <mês/ano ou dia>" e "atualizado em <data>". Passou do prazo normal da série
 * (diária, semanal, mensal, trimestral, decisão de juros), ganha o selo VELHO. Sem data conhecida: "data a conferir",
 * nunca a data de hoje.
 * Prazo: o mesmo `idade` do registro de taxas (taxas-registro-v1699.js) quando a série está lá; as outras, abaixo.
 * A conta é a do registro: dias corridos desde a data de referência (mês = dia 1 do mês; trimestre = dia 1 do trimestre).
 * Sem rede, sem timer. Roda no app, no Terminal e no node (testes). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DiarioMacroData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const VERSAO = 1818;
  const DIA = 864e5;
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  /* Prazo normal de cada frequência, em dias corridos desde a referência. Mensal = o do IPCA no registro (78). */
  /* Trimestral: o 3º trimestre (julho) só fica velho quando o 4º já devia ter saído (início de março no IBGE). */
  const PRAZO_FREQ = Object.freeze({ diaria: 8, semanal: 16, mensal: 78, trimestral: 250, anual: 500, reuniao: 60 });
  const NOME_FREQ = Object.freeze({ diaria: 'diária', semanal: 'semanal', mensal: 'mensal', trimestral: 'trimestral', anual: 'anual', reuniao: 'por reunião' });
  /* Séries que não estão no registro de taxas (ou que têm prazo próprio). idade em dias. */
  const SERIES = Object.freeze({
    selic: { freq: 'diaria' }, cdi: { freq: 'diaria' }, ipca12: { freq: 'mensal' }, focus12m: { freq: 'semanal' }, juroReal: { freq: 'mensal' },
    ntnb: { freq: 'diaria' }, fed: { freq: 'diaria' }, us10y: { freq: 'diaria' }, us2y: { freq: 'diaria' }, igpm12: { freq: 'mensal' }, ptax: { freq: 'diaria' },
    ipca_mes: { freq: 'mensal', idade: 78 },
    cdi_mensal: { freq: 'mensal', idade: 78 },
    juro_real_exante: { freq: 'semanal', idade: 16 },
    desemprego: { freq: 'mensal', idade: 78 },
    reservas: { freq: 'mensal', idade: 78 },
    /* O Banco Central publica a dívida e o IBC-Br cerca de 6 semanas depois do mês: o mês de outubro sai no fim de dezembro. */
    divida_bruta: { freq: 'mensal', idade: 105 }, divida_liquida: { freq: 'mensal', idade: 105 }, ibc_br: { freq: 'mensal', idade: 105 },
    di1a: { freq: 'diaria' }, dolar: { freq: 'diaria' },
    politica: { freq: 'reuniao', idade: 60 },
    pib: { freq: 'trimestral', idade: 250 },
  });
  const TX = () => root.DiarioTaxas || (typeof require === 'function' ? (() => { try { return require('./taxas-registro-v1699.js'); } catch { return null; } })() : null);
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const pad = (n) => String(n).padStart(2, '0');

  /** Prazo (dias) da série: registro de taxas → catálogo daqui → frequência. */
  function prazo(id, freq) {
    const R = TX()?.REGISTRO?.[id];
    if (R && fin(R.idade)) return R.idade;
    const s = SERIES[id];
    if (s && fin(s.idade)) return s.idade;
    return PRAZO_FREQ[freq || s?.freq || 'mensal'] ?? PRAZO_FREQ.mensal;
  }
  const freqDe = (id, freq) => freq || SERIES[id]?.freq || 'mensal';

  /** Data de referência em AAAA-MM-DD. Mês vira dia 1; trimestre, o dia 1 do trimestre. Aceita 01/10/2026, 2026-10,
   * 10/2026, out/2026, out/26, outubro de 2026, 3º tri/2026, 2026-Q3, T3 2026, 2026, ISO com hora e milissegundos. */
  function refIso(d, freq) {
    if (d == null || d === '' || d === true || d === false) return null;
    let a = null, m = null, di = null;
    if (typeof d === 'number') {
      if (!Number.isFinite(d)) return null;
      const t = new Date(d > 1e12 ? d : d * 1000); if (!Number.isFinite(+t)) return null;
      [a, m, di] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
    } else {
      const s = String(d).trim().toLowerCase();
      let x;
      if ((x = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s))) [di, m, a] = [+x[1], +x[2], +x[3]];
      else if ((x = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [a, m, di] = [+x[1], +x[2], +x[3]];
      else if ((x = /^(\d{4})-(\d{2})$/.exec(s))) [a, m] = [+x[1], +x[2]];
      else if ((x = /^(\d{2})\/(\d{4})$/.exec(s))) [m, a] = [+x[1], +x[2]];
      else if ((x = /^([1-4])\s*[ºo°]?\s*(?:tri(?:mestre)?|t)\s*[/ de]*\s*(\d{2,4})$/.exec(s)) || (x = /^t([1-4])\s*[/ -]?\s*(\d{2,4})$/.exec(s))) { a = +x[2] < 100 ? 2000 + +x[2] : +x[2]; m = (+x[1] - 1) * 3 + 1; }
      else if ((x = /^(\d{4})\s*[-/ ]?\s*q([1-4])$/.exec(s))) { a = +x[1]; m = (+x[2] - 1) * 3 + 1; }
      else if ((x = /^([a-zç]{3,9})\.?\s*(?:\/|de\s+|\s)\s*(\d{2,4})$/.exec(s))) {
        const k = MES.indexOf(x[1].slice(0, 3)); if (k < 0 || (x[1].length > 3 && MES_LONGO[k] !== x[1])) return null;
        m = k + 1; a = +x[2] < 100 ? 2000 + +x[2] : +x[2];
      } else if ((x = /^(\d{4})$/.exec(s))) { a = +x[1]; m = 1; }
      else return null;
    }
    if (!(a > 1900 && a < 2200 && m >= 1 && m <= 12)) return null;
    const f = freq || 'diaria';
    if (f === 'mensal' || di == null) di = 1;
    if (f === 'trimestral') { m = Math.floor((m - 1) / 3) * 3 + 1; di = 1; }
    if (f === 'anual') { m = 1; di = 1; }
    return a + '-' + pad(m) + '-' + pad(di);
  }
  /** "Atualizado em": dia no fuso de São Paulo, de um ISO com hora, de milissegundos ou de uma data simples. */
  function diaSp(x) {
    if (x == null || x === '') return null;
    if (typeof x === 'string' && !/T\d{2}:/.test(x)) return refIso(x, 'diaria');
    const t = typeof x === 'number' ? (x > 1e12 ? x : x * 1000) : Date.parse(x);
    if (!Number.isFinite(t)) return null;
    return new Date(t - 3 * 3600e3).toISOString().slice(0, 10);
  }
  const br = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
  /** Referência por extenso, do jeito da frequência. */
  function refTexto(iso, freq, curto = false) {
    if (!iso) return '';
    const a = iso.slice(0, 4), m = +iso.slice(5, 7);
    if (freq === 'mensal') return MES[m - 1] + '/' + (curto ? a.slice(2) : a);
    if (freq === 'trimestral') return Math.floor((m - 1) / 3) + 1 + (curto ? 'T' + a.slice(2) : 'º tri/' + a);
    if (freq === 'anual') return a;
    return curto ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + a.slice(2) : br(iso);
  }

  /**
   * Rótulo de data de um número macro.
   * o = { id, freq, ref | data, atualizado, idade } (idade sobrepõe o prazo).
   * Volta { st: 'ok' | 'velho' | 'sem_data', ref, refTxt, refCurto, atualizado, atualizadoTxt, idadeDias, prazo, freq, texto, selo }.
   */
  function rotulo(o = {}, agora = Date.now()) {
    const freq = freqDe(o.id, o.freq), ref = refIso(o.ref !== undefined ? o.ref : o.data, freq), at = diaSp(o.atualizado);
    const p = fin(o.idade) ? o.idade : prazo(o.id, freq);
    const atTxt = at ? 'atualizado em ' + br(at) : '';
    if (!ref) return { st: 'sem_data', ref: null, refTxt: '', refCurto: '', atualizado: at, atualizadoTxt: atTxt, idadeDias: null, prazo: p, freq, velho: false, texto: 'data a conferir' + (atTxt ? ' · ' + atTxt : ''), selo: 'data a conferir' };
    const idadeDias = Math.floor((agora - Date.parse(ref)) / DIA);
    const velho = agora - Date.parse(ref) > p * DIA;
    const refTxt = refTexto(ref, freq);
    const texto = 'referente a ' + refTxt + (atTxt ? ' · ' + atTxt : '');
    return { st: velho ? 'velho' : 'ok', ref, refTxt, refCurto: refTexto(ref, freq, true), atualizado: at, atualizadoTxt: atTxt, idadeDias, prazo: p, freq, velho, texto, selo: velho ? 'VELHO' : '',
      motivo: velho ? 'Passou do prazo normal da série ' + (NOME_FREQ[freq] || freq) + ' (' + p + ' dias depois da referência). Último dado: ' + refTxt + '.' : '' };
  }
  /** Taxa do registro (DiarioDados.macro.*() ou DiarioTaxas.ler) → rótulo. */
  const daTaxa = (t, atualizado, agora) => rotulo({ id: t?.id, ref: t?.data ?? null, atualizado }, agora);
  /** Item do macro-fiscal.json ({valor, data}) → rótulo. */
  const doItem = (id, o, atualizado, agora) => rotulo({ id, ref: o && typeof o === 'object' ? o.data ?? null : null, atualizado }, agora);

  /* Frequência pelo nome do indicador, para tabelas que só têm nome e período (Economia e Juros). */
  const PELO_NOME = [
    [/selic|cdi|ptax|c[aâ]mbio|d[oó]lar|treasury|juros? (de )?\d+ ?anos|10 ?anos|2 ?anos|t[ií]tulo|taxa b[aá]sica|fed funds|policy rate|deposit rate|bank rate/i, 'diaria'],
    [/d[ií]vida|resultado (prim|nomin)|\/ ?pib|% do pib|ibc-?br/i, 'mensal'], // razão sobre o PIB sai todo mês
    [/pib|gdp|trimestr/i, 'trimestral'],
    [/focus|seguro-desemprego|pedidos iniciais|jobless/i, 'semanal'],
  ];
  const freqPeloNome = (nome) => { for (const [re, f] of PELO_NOME) if (re.test(String(nome || ''))) return f; return 'mensal'; };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** HTML do rótulo. opts: { curto: só a referência curta (tabela densa), sem: texto quando não há data }. */
  function html(r, opts = {}) {
    css();
    if (!r || r.st === 'sem_data') return '<span class="md1818 md1818-conferir" title="Sem a data de referência da fonte: confira antes de usar.">data a conferir</span>';
    const corpo = opts.curto ? r.refCurto : r.texto;
    const selo = r.velho ? ' <b class="md1818-velho" title="' + esc(r.motivo) + '">VELHO</b>' : '';
    return '<span class="md1818" data-md1818="' + r.st + '" title="' + esc(r.texto + (r.motivo ? '. ' + r.motivo : '')) + '">' + esc(corpo) + '</span>' + selo;
  }
  /** Texto puro (IA, PDF, Telegram): "referente a out/2026 · atualizado em 30/12/2026 · VELHO". */
  const texto = (r) => (!r || r.st === 'sem_data' ? 'data a conferir' : r.texto + (r.velho ? ' · VELHO' : ''));

  const ESTILO = '.md1818{color:var(--gf-tx2,inherit);font-variant-numeric:tabular-nums}.md1818-conferir{font-style:italic}'
    + '.md1818-velho{display:inline-block;margin-left:4px;padding:0 5px;border:1px solid var(--gf-amb-tx,#D97706);border-radius:6px;color:var(--gf-tx,inherit);font-size:11px;font-weight:800;letter-spacing:.04em;line-height:16px;vertical-align:1px}';
  function css() {
    const d = root.document; if (!d?.head || d.getElementById('md1818')) return;
    const s = d.createElement('style'); s.id = 'md1818'; s.textContent = ESTILO; d.head.appendChild(s);
  }

  return Object.freeze({ VERSAO, PRAZO_FREQ, SERIES, prazo, freqDe, refIso, refTexto, diaSp, rotulo, daTaxa, doItem, freqPeloNome, html, texto, css, ESTILO });
});
