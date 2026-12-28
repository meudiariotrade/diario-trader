#!/usr/bin/env node
/* v1699 — Ronda do Fiscal dos Dados. Roda no GitHub Actions nos dias úteis, sem Supabase e sem Cloudflare.
 * Lê os arquivos oficiais já publicados, monta a ficha única de cada ação do ranking, roda as provas e grava
 * dados-publicos/fiscal-dados.json: { taxas, br: {ticker: ficha}, resumo, falhas }. O app usa essa ficha e refaz os
 * múltiplos com o preço do momento. Falha de uma empresa não derruba a ronda; falha geral (menos de 70% com ficha) derruba. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const Fiscal = req('../src/shared/dados-certificados-v1699.js'), Taxas = req('../src/shared/taxas-registro-v1699.js'), SI = req('../src/analysis/screeners-inteligencia.js');
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ler = (f) => { try { return JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos', f), 'utf8')); } catch { return null; } };
/* Códigos novos que a CVM ainda não liga ao CNPJ no cadastro. */
export const { CNPJ_EXTRA } = req('./fichas-completas-br.cjs');

export function lerFontes() {
  return { cvm12: ler('cvm-12m.json'), completas: ler('fichas-completas-br.json'), extras: ler('fichas-extras-br.json'), hist: ler('cvm-historico.json'), sec: ler('sec-fundamentos.json'), sec12: ler('sec-12m.json'), macroFiscal: ler('macro-fiscal.json'), fred: ler('fred-eua.json'), ntnb: ler('ntnb-tesouro.json') };
}
export const cnpjDe = (row, f) => row.emissor_cnpj || f.hist?.tickers?.[row.ticker] || CNPJ_EXTRA[row.ticker] || null;
export function fichaDe(row, f, hoje) {
  const c = cnpjDe(row, f); if (!c || !f.cvm12?.empresas?.[c]) return null;
  let fin = false; try { fin = SI.sectorProfile(row)?.id === 'bancos_seguros'; } catch { /* sem setor */ }
  return Fiscal.fichaBR(row.ticker, { cnpj: c, cvm12: f.cvm12.empresas[c], completa: f.completas?.empresas?.[c], extra: f.extras?.empresas?.[c], anual: f.hist?.empresas?.[c]?.a }, { financeiro: fin, hoje });
}
export function ronda(rowsBR, rowsUS, f, agora = Date.now()) {
  const hoje = new Date(agora).toISOString().slice(0, 10), br = {}, falhas = [], prova = {}, st = { ok: 0, na: 0, conf: 0, cob: 0 };
  const conta = (tk, mk, res) => {
    for (const x of Object.values(res.I)) st[x.st] = (st[x.st] || 0) + 1;
    for (const p of res.provas) { const q = prova[p.id] = prova[p.id] || { nome: p.nome, grupo: p.grupo, ok: 0, falha: 0, nt: 0 }; if (p.ok === null) q.nt++; else if (p.ok) q.ok++; else { q.falha++; falhas.push({ tk, mk, id: p.id, nome: p.nome, d: p.detalhe, grave: p.grave ? 1 : 0 }); } }
  };
  let comFicha = 0; const sem = [];
  for (const row of rowsBR) {
    const F = fichaDe(row, f, hoje); if (!F) { sem.push(row.ticker); continue; }
    comFicha++; br[row.ticker] = F;
    if (Number(row.preco_referencia) > 0) conta(row.ticker, 'BR', Fiscal.provar(F, Number(row.preco_referencia), Fiscal.segundaFonte(row), { hoje }));
  }
  let usFicha = 0; for (const r of rowsUS) { const row = Fiscal.desfazer(r), R = Fiscal.provarUS(row, f.sec?.tickers?.[row.ticker], Fiscal.fichaUS(row.ticker, f.sec12?.empresas?.[row.ticker]), null, { hoje }); if (R.ficha) usFicha++; conta(row.ticker, 'US', R); }
  const taxas = Taxas.ler({ macroFiscal: f.macroFiscal, fred: f.fred, ntnb: f.ntnb }, agora);
  return { versao: 1699, formulas: Fiscal.FORMULAS_VERSAO, gerado_em: new Date(agora).toISOString(), fontes: { cvm12: f.cvm12?.gerado_em || null, sec12: f.sec12?.gerado_em || null, trimestres: f.completas?.gerado_em || null, acoes: f.extras?.gerado_em || null, macro: f.macroFiscal?.gerado_em || null },
    taxas, resumo: { br: rowsBR.length, com_ficha: comFicha, us: rowsUS.length, us_com_ficha: usFicha, indicadores: st, provas: prova, taxas: Taxas.resumo(taxas) }, sem_ficha: sem, falhas, br };
}
/* v1751: a coleta dos Rankings tem 174 ações; a do Terminal, umas 380. As que só existem lá também precisam da ficha oficial. */
export function fichasExtras(br, linhas, f, hoje) { const o = {}; for (const row of linhas || []) if (row?.ticker && !br[row.ticker] && !o[row.ticker]) { const F = fichaDe(row, f, hoje); if (F) o[row.ticker] = F; } return o; }
/** v1758: quem ficou sem o lucro do controlador. Sem ele o app usa a segunda fonte, que já deu um número para cada código da mesma empresa (Klabin). */
export const semControlador = (br) => Object.entries(br).filter(([, F]) => F.luc != null && F.lucc == null).map(([t]) => t);
/* Só o que o app precisa: tira o que é nulo para o arquivo ficar leve. */
export const enxuta = (F) => Object.fromEntries(Object.entries(F).filter(([k, v]) => v !== null && k !== 'fontes' && k !== 'link'));

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const dir = process.env.SCREENERS_DIR || '/tmp/screeners', linhas = (m) => { const j = JSON.parse(fs.readFileSync(path.join(dir, m + '.json'), 'utf8')); return j.universe_rows || j.rows || []; };
  const f = lerFontes(), R = ronda(linhas('BR'), linhas('US'), f);
  console.log(JSON.stringify(R.resumo.indicadores), 'com ficha', R.resumo.com_ficha + '/' + R.resumo.br, 'EUA', R.resumo.us_com_ficha + '/' + R.resumo.us, 'sem', R.sem_ficha.join(' '));
  for (const [k, p] of Object.entries(R.resumo.provas)) console.log(k, p.nome, 'ok', p.ok, 'falha', p.falha, 'não testada', p.nt);
  for (const t of Object.values(R.taxas)) console.log('taxa', t.id, t.v, t.data, t.st, t.motivo);
  if (R.resumo.com_ficha < R.resumo.br * 0.7) throw Error('Menos de 70% das ações com ficha oficial');
  const ext = fichasExtras(R.br, ler('fundamentos-complemento-br.json')?.rows, f, new Date().toISOString().slice(0, 10)); Object.assign(R.br, ext); R.resumo.extras = Object.keys(ext).length; R.resumo.sem_controlador = semControlador(R.br); if (R.resumo.sem_controlador.length) console.warn('AVISO: falta o lucro do controlador em', R.resumo.sem_controlador.join(' ')); console.log('fichas só do Terminal', R.resumo.extras);
  R.br = Object.fromEntries(Object.entries(R.br).map(([k, v]) => [k, enxuta(v)]));
  fs.writeFileSync(path.join(RAIZ, 'dados-publicos', 'fiscal-dados.json'), JSON.stringify(R) + '\n');
}
