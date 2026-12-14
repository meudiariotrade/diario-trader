'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const INST = require(path.join(ROOT, 'src/analysis/institutional-v781.js'));

function extractBalanced(src, signature) {
  const start = src.indexOf(signature);
  assert.ok(start >= 0, `Assinatura não encontrada: ${signature}`);
  const openBrace = src.indexOf('{', start);
  let depth = 0;
  for (let i = openBrace; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Bloco desbalanceado para: ${signature}`);
}

/* ==================== J4-A (M-061): Pring KST propagado + cruzamento + filtro MACD ==================== */
test('J4-A (M-061): analyze() propaga horizonte/tf para kst() e valida cruzamento altista/baixista + filtro MACD', () => {
  const baseBars = Array.from({ length: 240 }, (_, i) => {
    const px = 50 + Math.sin(i / 8) * 6 + i * 0.12;
    return { t: i, o: px - 0.2, h: px + 0.5, l: px - 0.5, c: px, v: 1e5 };
  });

  // 1) Propagação explícita de horizonte e inferência por tf mantendo padrão diário
  const rDef = INST.analyze(baseBars, 1);
  const rSem = INST.analyze(baseBars, 1, { horizonte: 'semanal' });
  const rTfW = INST.analyze(baseBars, 1, { tf: '1w' });
  const rMen = INST.analyze(baseBars, 1, { horizonte: 'mensal' });
  const rTfM = INST.analyze(baseBars, 1, { tf: '1mo' });

  assert.equal(rDef.pring.kst.horizonte, 'diario');
  assert.equal(rSem.pring.kst.horizonte, 'semanal');
  assert.equal(rTfW.pring.kst.horizonte, 'semanal');
  assert.equal(rSem.pring.kst.value, rTfW.pring.kst.value);
  assert.equal(rMen.pring.kst.horizonte, 'mensal');
  assert.equal(rTfM.pring.kst.horizonte, 'mensal');
  assert.notEqual(rDef.pring.kst.value, rMen.pring.kst.value);

  // 2) Cruzamento altista de KST + histograma MACD em aceleração -> pring.armed === true
  const bullBars = [];
  for (let i = 0; i < 210; i++) {
    const px = 150 - i * 0.25; // queda prolongada
    bullBars.push({ t: i, o: px + 0.1, h: px + 0.4, l: px - 0.4, c: px, v: 1e5 });
  }
  const fundo = bullBars.at(-1).c;
  for (let j = 1; j <= 35; j++) {
    const px = fundo + j * 0.9; // reversão forte para cima
    bullBars.push({ t: 210 + j, o: px - 0.3, h: px + 0.5, l: px - 0.5, c: px, v: 1.5e5 });
  }
  // Localiza ponto de cruzamento altista (ou confirma que ocorre ao longo da reversão com MACD subindo)
  let sawBullArmed = false;
  for (let len = 211; len <= bullBars.length; len++) {
    const res = INST.analyze(bullBars.slice(0, len), 1);
    if (res.pring.kst.bullish && res.pring.armed) {
      sawBullArmed = true;
      break;
    }
  }
  assert.equal(sawBullArmed, true, 'Reversão altista deve acionar Pring KST + MACD (armed: true)');

  // 3) Cruzamento baixista (dir = -1) + histograma MACD caindo -> pring.armed === true
  const bearBars = [];
  for (let i = 0; i < 210; i++) {
    const px = 40 * Math.pow(1.0035, i) + (i > 180 ? (i - 180) * 0.4 : 0);
    bearBars.push({ t: i, o: px - 0.1, h: px + 0.4, l: px - 0.4, c: px, v: 1e5 });
  }
  const topo = bearBars.at(-1).c;
  for (let j = 1; j <= 35; j++) {
    const px = topo - j * 0.6 - j * j * 0.05;
    bearBars.push({ t: 210 + j, o: px + 0.3, h: px + 0.5, l: px - 0.5, c: px, v: 1.5e5 });
  }
  let sawBearArmed = false;
  for (let len = 211; len <= bearBars.length; len++) {
    const res = INST.analyze(bearBars.slice(0, len), -1);
    if (res.pring.kst.bearish && res.pring.armed) {
      sawBearArmed = true;
      break;
    }
  }
  assert.equal(sawBearArmed, true, 'Reversão baixista deve acionar Pring KST + MACD para venda (armed: true)');

  // 4) Filtro MACD: em tendência de alta estável onde KST não cruza ou MACD desacelera, não pode armar falso positivo
  const flatTop = bullBars.slice(0, 240);
  const topPx = flatTop.at(-1).c;
  for (let j = 1; j <= 10; j++) {
    const px = topPx - j * 0.4; // desaceleração no MACD
    flatTop.push({ t: 240 + j, o: px + 0.1, h: px + 0.2, l: px - 0.2, c: px, v: 1e5 });
  }
  const resBlocked = INST.analyze(flatTop, 1);
  assert.equal(resBlocked.pring.armed, false, 'Com histograma MACD desacelerando, Pring compra não deve armar');
});

/* ==================== J4-B (M-015): Rótulo explícito na UI de SETUPS_PADRAO ==================== */
test('J4-B (M-015): setupsAplica exibe rótulo visível "Etiquetas de Diário (sem sinal automático)" e não duplica ao reexecutar', () => {
  const src15 = fs.readFileSync(path.join(ROOT, 'src/domains/core/15-jornal-e-agenda.js'), 'utf8');
  const mArr = src15.match(/const SETUPS_PADRAO = \[[\s\S]*?\];/);
  assert.ok(mArr, 'SETUPS_PADRAO deve existir');
  const fnCode = extractBalanced(src15, 'function setupsAplica()');

  const inserted = [];
  function makeEl(tag) {
    return {
      tag,
      className: '',
      style: {},
      dataset: {},
      textContent: '',
      innerHTML: '',
      children: [],
      appendChild(child) {
        this.children.push(child);
      },
    };
  }

  const labelEl = {
    insertAdjacentElement(pos, el) {
      inserted.push({ pos, el });
    },
  };
  const inputEl = { closest: () => labelEl };
  const sheetEl = {
    querySelector(sel) {
      if (sel === 'input[name="setup"]') return inputEl;
      if (sel === '[data-setup-pick]') return inserted.length > 0 ? {} : null;
      return null;
    },
  };

  const sb = {
    Set,
    T: { setup: 'Halt na média' },
    esc: (s) => String(s),
    document: {
      getElementById: (id) => (id === 'sh' ? sheetEl : null),
      createElement: makeEl,
    },
  };
  vm.runInNewContext(`${mArr[0]}\n${fnCode}\nthis.__setupsAplica = setupsAplica;`, sb);

  sb.__setupsAplica();
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].pos, 'afterend');
  const wrap = inserted[0].el;
  assert.equal(wrap.children.length, 2);
  assert.equal(wrap.children[0].dataset.setupLabel, '1');
  assert.equal(wrap.children[0].textContent, 'Etiquetas de Diário (sem sinal automático)');
  assert.match(wrap.children[1].innerHTML, /data-setup-pick="Halt na média"/);
  assert.match(wrap.children[1].innerHTML, /data-setup-pick="Setup Michael Jackson"/);

  // Reexecução não duplica o bloco
  sb.__setupsAplica();
  assert.equal(inserted.length, 1);
});
