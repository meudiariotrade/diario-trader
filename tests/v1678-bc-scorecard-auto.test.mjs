import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pontuarBcPorCodigo, pontuarTextoPorPalavrasChave, avaliarReuniaoAuto } from '../scripts/atualizar-bc-scorecard.mjs';

const json = JSON.parse(fs.readFileSync('dados-publicos/bancos-centrais-scorecard.json', 'utf8'));
const src = fs.readFileSync('src/market/extremos-ui-v1329.js', 'utf8');
const wf = fs.readFileSync('.github/workflows/atualizar-bc-scorecard.yml', 'utf8');

test('v1678: scorecard expandido para 5 BCs (COPOM, FOMC, BOJ, BCE, BOE)', () => {
  assert.deepEqual(json.bancos.map((b) => b.id), ['COPOM', 'FOMC', 'BOJ', 'BCE', 'BOE']);
  assert.match(src, /\['BOJ',\s*'BoJ'\]/);
  assert.match(src, /\['BCE',\s*'BCE'\]/);
  assert.match(src, /\['BOE',\s*'BoE'\]/);
  assert.match(wf, /node scripts\/atualizar-bc-scorecard\.mjs/);
});

test('v1678: pontuarTextoPorPalavrasChave classifica right, partly, wrong e pend sem IA', () => {
  assert.equal(pontuarTextoPorPalavrasChave('inflação serviços estável', 'comunicado destacou inflação serviços estável'), 'right');
  assert.equal(pontuarTextoPorPalavrasChave('energia petróleo juros atividade', 'comunicado focou em energia apenas'), 'partly');
  assert.equal(pontuarTextoPorPalavrasChave('recessão severa desemprego', 'economia forte consumo resiliente'), 'wrong');
  assert.equal(pontuarTextoPorPalavrasChave('', 'algo'), 'pend');
});

test('v1678: avaliarReuniaoAuto pontua decisão, placar, argumentos e tom com trava anti-retrospectiva', () => {
  const out = avaliarReuniaoAuto({
    banco: 'BOE',
    dataReuniao: '2026-12-17',
    prev: {
      decisao: 'manter',
      placar: '8-1',
      argumentos: 'efeitos segunda rodada limitados margens comprimidas',
      gatilhos: 'cpi servicos salarios',
      tom: 'neutro energia',
      travadoEm: '2026-12-16T10:00:00Z',
    },
    real: {
      decisao: 'manter',
      placar: '5-4',
      argumentos: 'efeitos segunda rodada limitados margens comprimidas',
      gatilhos: 'cpi servicos salarios',
      tom: 'energia alerta alta fevereiro',
      divulgadoEm: '2026-12-17T12:00:00Z',
    },
  });
  assert.equal(out.valido, true);
  assert.equal(out.decisaoScore, 'right');
  assert.equal(out.placarScore, 'wrong');
  assert.equal(out.argScore, 'right');
  assert.equal(out.gatScore, 'right');
  assert.equal(out.tomScore, 'partly');
  assert.equal(pontuarBcPorCodigo(out.prev, out.real).decisaoScore, 'right');
});
