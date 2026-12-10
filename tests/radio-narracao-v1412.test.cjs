'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const etapa1Src = fs.readFileSync(path.join(raiz, 'src/intelligence/etapa1.js'), 'utf8');
const radioWorkerSrc = fs.readFileSync(path.join(raiz, 'cloudflare/diario-screeners/aurea-radio-v1406.mjs'), 'utf8');
const workerIndex = () => import(path.join(raiz, 'cloudflare/diario-screeners/index.mjs'));

function extrairFuncao(src, nome) {
  const idx = src.indexOf('function ' + nome + '(');
  assert.ok(idx >= 0, 'Função ausente: ' + nome);
  let depth = 0, start = -1, end = -1;
  for (let i = idx; i < src.length; i++) {
    if (src[i] === '{') { if (start < 0) start = i; depth++; }
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  assert.ok(end > start, 'Bloco inválido: ' + nome);
  return src.slice(idx, end);
}

function carregarFuncoesRadio() {
  const fnSil = extrairFuncao(etapa1Src, 'compactarSilenciosPcm16Radio');
  const fnNorm = extrairFuncao(etapa1Src, 'normalizarTextoRadio');
  const fnMontar = extrairFuncao(etapa1Src, 'montarRoteiroLocalRadio');
  const RADIO_PROGRAMAS = {
    abertura: { nome: 'Abertura do Pregão' },
    boletim: { nome: 'Boletim do Pregão' },
    plantao: { nome: 'Plantão de Notícias' },
    fechamento: { nome: 'Fechamento do Mercado' },
  };
  const ctx = { RADIO_PROGRAMAS, Date, Number, String, Array, Set, Map, Math, Uint8Array, DataView };
  vm.runInNewContext(
    fnSil + '\n' + fnNorm + '\n' + fnMontar +
    '\nthis.compactarSilenciosPcm16Radio=compactarSilenciosPcm16Radio;this.normalizarTextoRadio=normalizarTextoRadio;this.montarRoteiroLocalRadio=montarRoteiroLocalRadio;',
    ctx
  );
  return ctx;
}

/** Cria PCM16 sintético (24 kHz) com blocos de fala (onda senoidal) separados por silêncio exato em ms. */
function criarPcmComSilencio(rate, bordaIniMs, fala1Ms, silencioMs, fala2Ms, bordaFimMs) {
  const msToSamples = (ms) => Math.round((rate * ms) / 1000);
  const s0 = msToSamples(bordaIniMs);
  const s1 = msToSamples(fala1Ms);
  const s2 = msToSamples(silencioMs);
  const s3 = msToSamples(fala2Ms);
  const s4 = msToSamples(bordaFimMs);
  const total = s0 + s1 + s2 + s3 + s4;
  const buf = new Uint8Array(total * 2);
  const dv = new DataView(buf.buffer);
  for (let i = 0; i < total; i++) {
    const emFala = (i >= s0 && i < s0 + s1) || (i >= s0 + s1 + s2 && i < s0 + s1 + s2 + s3);
    const val = emFala ? Math.round(Math.sin(i * 0.15) * 9000) : 0;
    dv.setInt16(i * 2, val, true);
  }
  return buf;
}

function medirMaiorSilencioMs(pcm, rate = 24000, limiar = 260) {
  const total = Math.floor(pcm.length / 2);
  const dv = new DataView(pcm.buffer, pcm.byteOffset, total * 2);
  const jan = Math.round(rate * 0.02);
  let maxRun = 0, cur = 0;
  for (let i = 0; i < total; i += jan) {
    const fim = Math.min(total, i + jan);
    let s = 0;
    for (let j = i; j < fim; j++) s += Math.abs(dv.getInt16(j * 2, true));
    if (s / Math.max(1, fim - i) < limiar) { cur++; if (cur > maxRun) maxRun = cur; }
    else cur = 0;
  }
  return maxRun * 20;
}

test('v1412: Medição técnica de continuidade — pausa artificial de 4500ms entre blocos é compactada para <=360ms (Worker + App)', async () => {
  const { compactarSilenciosPcm16 } = await workerIndex();
  const { compactarSilenciosPcm16Radio } = carregarFuncoesRadio();
  const rate = 24000;
  const bruto = criarPcmComSilencio(rate, 800, 600, 4500, 600, 900);
  assert.ok(medirMaiorSilencioMs(bruto, rate) >= 4400, 'fixture deve ter pausa longa real');

  const limpoWorker = compactarSilenciosPcm16(bruto, rate);
  const limpoApp = compactarSilenciosPcm16Radio(bruto, rate);

  assert.ok(medirMaiorSilencioMs(limpoWorker, rate) <= 360, 'Worker deve eliminar pausas >360ms');
  assert.ok(medirMaiorSilencioMs(limpoApp, rate) <= 360, 'App deve eliminar pausas >360ms');
  assert.ok(limpoWorker.length > rate * 2 * 1.1, 'fala real (1,2s) preservada integralmente');
});

test('v1412: Normalização PT-BR — projeção (nunca projeto), horários (10:12, 10:30, 14:00), percentuais e glossário financeiro', () => {
  const { normalizarTextoRadio } = carregarFuncoesRadio();

  const outProj = normalizarTextoRadio('Núcleo da inflação CPI mensal (proj. 0,2%)');
  assert.match(outProj, /projeção de zero vírgula (?:2|dois) por cento/i);
  assert.doesNotMatch(outProj, /projeto/i);

  assert.match(normalizarTextoRadio('Às 10:12 sai o dado'), /dez horas e doze minutos/i);
  assert.match(normalizarTextoRadio('Às 10:30 sai o CPI'), /dez e meia/i);
  assert.match(normalizarTextoRadio('Às 14:00 fala do Fed'), /quatorze horas/i);
  assert.match(normalizarTextoRadio('Selic em 13,75% e Fed em 4,25%'), /(?:13|treze) vírgula (?:75|setenta e cinco) por cento.*(?:4|quatro) vírgula (?:25|vinte e cinco) por cento/i);
  assert.match(normalizarTextoRadio('10/12 às 10:30 [US] S&P 500, Nasdaq, Dow Jones, Treasury, DXY, CPI, PCE e Fed'), /dia 10 de dezembro.*S&P quinhentos.*Tesouro americano.*índice dólar D X Y.*C P I.*P C E.*Federal Reserve/i);

  // Glossário extensível
  assert.match(normalizarTextoRadio('Taxa IORB hoje', [[/\bIORB\b/g, 'taxa de reservas bancárias']]), /taxa de reservas bancárias/i);
});

test('v1412: Futuros americanos, Fed, Copom, Agenda agrupada e filtro de notícias em inglês/duplicadas', () => {
  const { montarRoteiroLocalRadio } = carregarFuncoesRadio();

  const pulso = {
    riskLabel: 'Neutro misto', riskScore: 10,
    br: [{ n: 'IBOV', d1: 0.23 }, { n: 'USD/BRL', d1: -0.02 }],
    us: [{ n: 'S&P 500', d1: 0.01 }, { n: 'Nasdaq', d1: 0.16 }, { n: 'Brent', d1: -1.16 }],
    futuros: [{ n: 'S&P fut.', d1: 0.26 }, { n: 'Nasdaq fut.', d1: 0.27 }, { n: 'Dow fut.', d1: 0.06 }],
    cripto: [{ n: 'BTC', d1: 5.19 }, { n: 'ETH', d1: 4.47 }],
    abertos: { b3Aberto: false, usAberto: false, futurosAberto: true },
  };
  const agenda = {
    proximos: [
      '10/12 10:30 [US] Núcleo da inflação (CPI) mensal · projeção de 0,2%',
      '10/12 10:30 [US] Núcleo da inflação (CPI) anual · projeção de 2,9%',
      '10/12 10:30 [US] Inflação ao consumidor (CPI) anual · projeção de 3,7%',
      '10/12 18:30 [BR] Decisão do Copom (Taxa Selic) · projeção de 13,75%',
    ],
    divulgados: [],
  };
  const swFed = [{
    indicador: 'Decisão de juros do Fed', hora_brasilia: '16:00',
    fato: 'Decisão de juros do Fed veio em 4,25%; anterior em 4,00%.',
    expectativa: 'Consenso esperado de 4,25%.',
    surpresa: '0,00 p.p. (em linha)',
    mudanca_economica: { mudanca_efetiva: { resumo: 'Surpresa zero frente ao consenso, mas houve aperto monetário efetivo de +0,25 p.p.' } },
    reacao_atual: 'DXY +0,30%; Treasury 2 anos +5,0 pb',
    classificacao: { codigo: 'CONFIRMAÇÃO' },
    interpretacao: 'Aperto monetário em linha com o consenso.',
    conclusao: 'Juros mais altos sustentam o dólar.',
    munger: { premissa_mais_fragil: 'Parte do aperto já podia estar precificada antes da decisão.' },
  }];
  const topNews = [
    'Broadcom beats on earnings and revenue, issues strong guidance',
    'BC mantém Selic em 13,75% e defende serenidade e cautela',
    'BC mantém Selic em 13,75% e defende serenidade e cautela',
    'Copom cita cautela, mas parte dos economistas vê cortes em 2027',
  ].join('. ');

  const roteiro = montarRoteiroLocalRadio(
    'fechamento', pulso, { nome: 'Viés comprador' }, {}, {}, agenda,
    topNews, '', '', null, '21:42', 'boletim', 'fechamento', swFed
  );

  // Sem "projeto", sem inglês cru, sem repetição de "dia 10 de dezembro" 3x para o mesmo horário do CPI
  assert.doesNotMatch(roteiro, /\bprojeto\b/i);
  assert.doesNotMatch(roteiro, /Broadcom beats/i);
  const ocorrencias1030 = (roteiro.match(/dez e meia/gi) || []).length;
  assert.equal(ocorrencias1030, 1, 'itens do CPI às 10:30 devem ser agrupados em uma única fala');
  assert.match(roteiro, /liderados pelo futuro da Nasdaq/i);
  assert.match(roteiro, /aperto monetário efetivo/i);
  assert.match(roteiro, /Munger alerta/i);
  assert.match(roteiro, /Copom|Selic/i);
  assert.match(roteiro, /pressão inflacionária/i);

  // Worker da Rádio contém arquitetura de 6 blocos e hierarquia de notícias
  assert.match(radioWorkerSrc, /ARQUITETURA EDITORIAL DE COMENTARISTA DE MERCADO/);
  assert.match(radioWorkerSrc, /HIERARQUIA DE NOTÍCIAS/);
  assert.match(radioWorkerSrc, /mudanca_economica/);
});
