'use strict';
/* v1736 — O vigia não depende do horário marcado do GitHub. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), W = path.join(__dirname, '../.github/workflows'), { devido, AVI, TV } = require('../scripts/vigia.cjs');
const nome = (s) => /^name:\s*(.+)$/m.exec(s)[1].trim().replace(/^['"]|['"]$/g, '');
test('começa quando qualquer rotina com horário termina, um por vez, sem chamar a si mesmo', () => {
  const v = fs.readFileSync(path.join(W, 'vigia.yml'), 'utf8'), l = [...v.split('workflows:\n')[1].split('  workflow_dispatch')[0].matchAll(/- '(.+)'$/gm)].map((x) => x[1].replace(/''/g, "'"));
  const com = fs.readdirSync(W).filter((f) => f !== 'vigia.yml').map((f) => fs.readFileSync(path.join(W, f), 'utf8')).filter((s) => /^ {2}schedule:/m.test(s)).map(nome); assert.deepEqual([...l].sort(), [...com].sort(), 'rotina nova com horário entra na lista'); assert.ok(!l.includes(nome(v))); assert.match(v, /cancel-in-progress: false/); assert.match(v, /branches: \[main\]/);
});
test('ritmo: aviões a cada 8 min, TV a cada 40', () => { const t = 1e12; assert.deepEqual(devido(t, { avioes: 0, tv: 0 }), { avioes: true, cuba: true, tv: true }); assert.deepEqual(devido(t, { avioes: t - AVI / 2, cuba: t - AVI / 2, tv: t - TV / 2 }), { avioes: false, cuba: false, tv: false }); assert.deepEqual(devido(t, { avioes: t - AVI, cuba: t - AVI, tv: t - AVI }), { avioes: true, cuba: true, tv: false }); });
