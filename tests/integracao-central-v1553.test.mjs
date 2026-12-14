import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  montarPulsoConselhoV1553,
  rotaPulsoConselhoV1553,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';
import {
  linhasExtremosEMarcosV1553,
  blocosContexto,
} from '../cloudflare/diario-noticias/editorial-contexto-v1493.mjs';
import {
  montarFatiaMacroEspecialistaV1551,
} from '../cloudflare/diario-screeners/central-macro-v1551.mjs';

const dossie10 = JSON.parse(fs.readFileSync(path.resolve('dados-publicos/dossie-macro-10.json'), 'utf8'));
const macroGlobal = JSON.parse(fs.readFileSync(path.resolve('dados-publicos/macro-global.json'), 'utf8'));
const marcos20a = JSON.parse(fs.readFileSync(path.resolve('dados-publicos/marcos-historicos.json'), 'utf8'));

const FAKE_EXT = {
  indices: [
    { id: 'btc_cap', titulo: 'Capitulation BTC', categoria: 'Cripto', valor: 82.4, percentil: 91, status: { rot: 'Estresse alto' } },
    { id: 'ws', titulo: 'Wall Street', categoria: 'EUA', valor: 45.0, percentil: 50, status: { rot: 'Neutro' } },
  ],
  anomalias: [
    { nome: 'Minério de Ferro', grupo: 'Commodities', px: 86.4, cur: 'US$', z: -2.1, percentil: 8, dd52: -24.5, extremo: true },
  ],
  maquina: {
    hojeVsPassado: [{ d: '2022-10-14', sim: 88, depois: { ibov: { n: 'Ibov', s4: 4.2 } } }],
    ciclos: { selic: { nome: 'Selic', taxaAtual: '14,75%', statusAtual: 'Pausa' }, fed: { nome: 'Fed', taxaAtual: '4,25%', statusAtual: 'Estável' } },
  },
};
const FAKE_SENT = {
  b3: { valor: 22, rotulo: 'Medo', data: '2026-12-13' },
  eua: { valor: 68, rotulo: 'Ganância', data: '2026-12-13' },
};
const FAKE_EWZ = [{ d: '2026-12-13', iv30: 31.4, rv: 24.1, skew: 4.8 }];

test('v1553: montarPulsoConselhoV1553 e rotaPulsoConselhoV1553 agregam KVs existentes sem recálculo', async () => {
  const agora = Date.UTC(2026, 11, 14, 12, 0, 0);
  const kvMap = new Map([
    ['diario:extremos:v1350', FAKE_EXT],
    ['diario:sentimento:v1', FAKE_SENT],
    ['diario:ewz:iv30:v1311', FAKE_EWZ],
    ['diario:dados-saiu:v1', [{ p: 'JP', t: 'Tankan', em: '2026-12-13T23:50:00Z', atual: 27, proj: 26, ant: 24, est: { z: 0.4 } }]],
    ['diario:placar-conselho:v1', { schwartz: { n: 12, acertos: 8 } }],
    ['diario:surpresa-pais:v1', { pontos: Array.from({ length: 6 }, (_, i) => ({ p: 'US', orig: 'CPI', em: new Date(agora - (i + 1) * 86400e3).toISOString(), z: 0.8 })) }],
  ]);
  const env = { NEWS_CACHE: { get: async (k) => kvMap.get(k) ?? null } };
  const resp = await rotaPulsoConselhoV1553(new Request('https://x/v1/pulso-conselho'), env, {});
  assert.equal(resp.status, 200);
  const j = await resp.json();
  assert.equal(j.versao, 'v1553');
  assert.equal(j.termometros.length, 2);
  assert.equal(j.anomalias_extremas.length, 1);
  assert.equal(j.hoje_vs_passado[0].semana, '2022-10-14');
  assert.equal(j.sentimento.b3.valor, 22);
  assert.equal(j.ewz_opcoes.iv30, 31.4);
  assert.equal(j.surpresa_90d.US.v, 0.8);
  assert.equal(j.ultimos_dados[0].titulo, 'Tankan');
});

test('v1553: distribuição fatiada conecta todos os motores sem misturar metodologias', () => {
  const pulso = montarPulsoConselhoV1553({ ext: FAKE_EXT, sent: FAKE_SENT, ewz: FAKE_EWZ, regs: [{ p: 'JP', t: 'Tankan', atual: 27, proj: 26, est: { z: 0.4 } }] });
  const sch = montarFatiaMacroEspecialistaV1551('schwartz', dossie10, macroGlobal, 'Cenário macro', pulso, marcos20a);
  const dal = montarFatiaMacroEspecialistaV1551('dalio', dossie10, macroGlobal, 'Ciclo global', pulso, marcos20a);
  const mrk = montarFatiaMacroEspecialistaV1551('markowitz', dossie10, macroGlobal, 'Risco da carteira', pulso, marcos20a);
  const mng = montarFatiaMacroEspecialistaV1551('munger', dossie10, macroGlobal, 'Riscos do consenso', pulso, marcos20a);
  const liv = montarFatiaMacroEspecialistaV1551('livermore', dossie10, macroGlobal, 'Fluxo e preço', pulso, marcos20a);
  const dow = montarFatiaMacroEspecialistaV1551('dow', dossie10, macroGlobal, 'Tendência', pulso, marcos20a);

  assert.match(sch, /Termômetro Cripto: 82\.4/);
  assert.match(sch, /Tankan veio 27/);
  assert.match(dal, /Máquina do Tempo — semana parecida 2022-10-14/);
  assert.match(dal, /Valuation relativo 20a/);
  assert.match(mrk, /Volatilidade EWZ \(NY\): IV30 31\.4%/);
  assert.match(mrk, /Anomalia Z-Score \(Minério de Ferro\)/);
  assert.match(mng, /Medo & Ganância: B3 22 \(Medo\)/);
  assert.match(liv, /FATIA TÉCNICA\/FLUXO LIVERMORE/);
  assert.match(liv, /EWZ Opções \(NY\)/);
  assert.doesNotMatch(liv, /dívida\/PIB|inflação 12m/i, 'Livermore não pode receber fundamentos');
  assert.equal(dow, '');
});

test('v1553: editorial-contexto-v1493 injeta Extremos & Marcos Históricos no Bom Dia, Fechamento e Revista', () => {
  const linhas = linhasExtremosEMarcosV1553(FAKE_EXT, marcos20a, { US: { v: 0.72, n: 9 } });
  assert.ok(linhas.length >= 3);
  assert.ok(linhas.some((l) => /Capitulation BTC/.test(l)));
  assert.ok(linhas.some((l) => /Valuation relativo 20a/.test(l)));
  assert.ok(linhas.some((l) => /Surpresa macro 90d/.test(l)));

  const blocos = blocosContexto('bomdia', { extremos: FAKE_EXT, marcos: marcos20a }, '2026-12-14');
  assert.ok(blocos.some(([tit]) => /Extremos & Marcos Históricos/.test(tit)));
});
