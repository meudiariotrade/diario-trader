import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JSON_PATH = path.resolve(__dirname, '../dados-publicos/bancos-centrais-scorecard.json');

export function normBcTxt(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function pontuarBcPorCodigo(prev, real) {
  const tPrev = Date.parse(prev?.travadoEm || '');
  const tReal = Date.parse(real?.divulgadoEm || '');
  const valido = Number.isFinite(tPrev) && Number.isFinite(tReal) ? tPrev < tReal : false;
  const decPrev = normBcTxt(prev?.decisao);
  const decReal = normBcTxt(real?.decisao);
  const plcPrev = String(prev?.placar || '').replace(/\s+/g, '');
  const plcReal = String(real?.placar || '').replace(/\s+/g, '');
  const decisaoScore = (!decPrev || !decReal) ? 'pend' : (decPrev === decReal ? 'right' : 'wrong');
  const placarScore = (!plcPrev || !plcReal) ? 'pend' : (plcPrev === plcReal ? 'right' : 'wrong');
  return { valido, decisaoScore, placarScore };
}

/**
 * Pontuação determinística de texto (argumentos, gatilhos e tom) sem IA se auto-elogiando.
 * Compara palavras-chave relevantes (>= 4 letras) do previsto contra o texto oficial realizado.
 */
export function pontuarTextoPorPalavrasChave(prevTxt, realTxt) {
  const a = normBcTxt(prevTxt);
  const b = normBcTxt(realTxt);
  if (!a || !b) return 'pend';
  const stop = new Set(['para', 'com', 'que', 'uma', 'mais', 'menos', 'como', 'sobre', 'entre', 'apos', 'após', 'ante', 'pelo', 'pela', 'sendo', 'esta', 'está', 'esse', 'essa', 'isso']);
  const tokens = [...new Set(a.replace(/[^a-z0-9áéíóúâêôãõç\s-]/gi, ' ').split(/\s+/).filter((t) => t.length >= 4 && !stop.has(t)))];
  if (!tokens.length) return a === b ? 'right' : 'partly';
  const hits = tokens.filter((t) => b.includes(t)).length;
  const ratio = hits / tokens.length;
  if (ratio >= 0.6) return 'right';
  if (ratio >= 0.25) return 'partly';
  return 'wrong';
}

export function avaliarReuniaoAuto(rec) {
  if (!rec?.prev || !rec?.real) return rec;
  const sc = pontuarBcPorCodigo(rec.prev, rec.real);
  return {
    ...rec,
    valido: sc.valido,
    decisaoScore: sc.decisaoScore,
    placarScore: sc.placarScore,
    argScore: rec.argScore || pontuarTextoPorPalavrasChave(rec.prev?.argumentos, rec.real?.argumentos),
    gatScore: rec.gatScore || pontuarTextoPorPalavrasChave(rec.prev?.gatilhos, rec.real?.gatilhos || rec.real?.argumentos),
    tomScore: rec.tomScore || pontuarTextoPorPalavrasChave(rec.prev?.tom, rec.real?.tom),
    pontuadoPor: 'codigo-v1678',
  };
}

async function fetchSelicAtual() {
  try {
    const r = await fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/2?formato=json', { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    const ult = Array.isArray(j) && j.length ? j[j.length - 1] : null;
    if (!ult?.valor) return null;
    return { valor: Number(String(ult.valor).replace(',', '.')), data: ult.data };
  } catch { return null; }
}

async function fetchFredUltimo(seriesId) {
  try {
    const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const txt = await r.text();
    const lines = txt.trim().split('\n').slice(1).filter((l) => l && !l.endsWith(',.'));
    if (!lines.length) return null;
    const [data, val] = lines[lines.length - 1].split(',');
    const num = Number(val);
    return Number.isFinite(num) ? { valor: num, data } : null;
  } catch { return null; }
}

async function main() {
  const doc = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  const antes = JSON.stringify(doc.reunioes);

  // Atualiza taxas oficiais de referência (COPOM/FOMC) e extras da Cadeia Macro (SLOOS / JGB 10Y)
  const [selic, fedHi, fedLo, sloos, jgb10y] = await Promise.all([
    fetchSelicAtual(),
    fetchFredUltimo('DFEDTARU'),
    fetchFredUltimo('DFEDTARL'),
    fetchFredUltimo('DRTSCILM'),
    fetchFredUltimo('IRLTLT01JPM156N'),
  ]);

  const taxas = { ...(doc.taxas_ref || {}) };
  if (selic) taxas.COPOM = { taxa: `${selic.valor.toFixed(2)}%`, data: selic.data, fonte: 'BCB SGS 432' };
  if (fedHi && fedLo) taxas.FOMC = { taxa: `${fedLo.valor.toFixed(2)}%–${fedHi.valor.toFixed(2)}%`, data: fedHi.data, fonte: 'FRED DFEDTARL/DFEDTARU' };
  if (Object.keys(taxas).length) doc.taxas_ref = taxas;

  const extras = { ...(doc.macro_extras || {}) };
  if (sloos) extras.sloos = { valor: sloos.valor, data: sloos.data, fonte: 'FRED DRTSCILM' };
  if (jgb10y) extras.jgb10y = { valor: jgb10y.valor, data: jgb10y.data, fonte: 'FRED IRLTLT01JPM156N' };
  if (Object.keys(extras).length) doc.macro_extras = extras;

  // Recalcula pontuação determinística de todas as reuniões com prev + real
  doc.reunioes = (Array.isArray(doc.reunioes) ? doc.reunioes : []).map((rec) => avaliarReuniaoAuto(rec));

  const mudou = antes !== JSON.stringify(doc.reunioes) || Object.keys(taxas).length > 0 || Object.keys(extras).length > 0;
  if (mudou) {
    doc.atualizado_em = new Date().toISOString();
    fs.writeFileSync(JSON_PATH, JSON.stringify(doc, null, 2) + '\n', 'utf8');
    console.log(`Scorecard atualizado (${doc.bancos.length} BCs, ${doc.reunioes.length} reuniões).`);
  } else {
    console.log('Sem alterações no scorecard.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Erro ao atualizar scorecard de BCs:', err);
    process.exit(1);
  });
}
